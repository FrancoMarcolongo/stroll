const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const { childEnv } = require('./config');
const { summarizeInput, activityOf } = require('./runs');
const { transcriptFor } = require('./recent');
const { BackgroundTracker, endedIds } = require('./background');
const { words } = require('./store');
const { refsNote } = require('./files');
const { Scrollback } = require('./scrollback');
const { previewFromText, lastAssistantText, lastMessageAt } = require('./transcript');

const QUICK_EXIT_MS = 6000;
const SILENT_WORKING_MS = 12000; // Claude's TUI animates while it works; this long without output means it isn't
const INTERRUPT_SETTLE_MS = 2500;
const TRUST_WINDOW_MS = 30000;
const TRUST_QUIET_MS = 700;

const PLAN_READY = 'Plan ready for your approval';
// Where Claude Code has Claude write a plan for its sidebar.
const SIDEBAR_PLAN = /-drafts\/plan-for-review\.md$/;

const oneLine = s => (s ? String(s).replace(/\s+/g, ' ').trim().slice(0, 200) : '');

// Tools that send a subagent out; the session counts them from start to finish.
const SUBAGENT_TOOLS = ['Task', 'Agent'];
const stripAnsi = s => String(s).replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, '').replace(/\x1b[()][0-9A-Za-z]/g, '');

// The TUI draws spaces as cursor moves, so text is compared with whitespace removed. Only the
// options are matched, since the heading changes between versions ("Accessing workspace", then
// "Trust this folder?" in 2.1.353). "No, exit" is selected first and one arrow down is "Yes, I
// trust this folder". The dialog can redraw (resetting the choice) right after it appears, so
// each key waits for the screen to go quiet, and Enter only goes out while "Yes" is the one
// selected; otherwise it gives up and the user answers as usual.
function watchTrustPrompt(entry, data) {
  const tr = entry.trust;
  const send = keys => { try { entry.proc.write(keys); } catch (_) { entry.trust = null; } };
  clearTimeout(tr.timer);
  tr.text = (tr.text + stripAnsi(data).replace(/\s+/g, '')).slice(-4000);
  if (Date.now() - entry.startedAt > TRUST_WINDOW_MS || tr.tries > 3) { entry.trust = null; return; }
  const yes = tr.text.lastIndexOf('❯Yes,Itrustthisfolder');
  const no = tr.text.lastIndexOf('❯No,exit');
  if (tr.moved && yes > no) {
    tr.timer = setTimeout(() => { entry.trust = null; send('\r'); }, TRUST_QUIET_MS);
  } else if (no >= 0 && tr.text.indexOf('Yes,Itrustthisfolder', no) > no) {
    tr.timer = setTimeout(() => { tr.moved = true; tr.tries += 1; tr.text = ''; send('\x1b[B'); }, TRUST_QUIET_MS);
  }
}

const newTrust = () => ({ text: '', moved: false, tries: 0, timer: null });

const THIN_NOTES_WORDS = 15;

// What a session on a trail is told: the trail's notes, and how to keep them useful for the
// next session (suggest, the user accepts; write directly only when the user asks) and short
// (correct a line in place rather than add one). `longWords`: past it the notes are long.
function trailContext(trail, longWords = Infinity) {
  const notes = String(trail.notes || '').trim();
  const count = words(notes);
  const lines = [
    `This session is on the trail "${trail.title}": a line of sessions about the same piece of work that share the trail's notes. The notes as of when this session started (\`trail_get\` returns the latest, plus the trail's to-dos, workflows, sessions and background runs):`,
    notes ? notes.split('\n').map(l => `  ${l}`).join('\n') : '  (empty)',
  ];
  if (count < THIN_NOTES_WORDS) {
    lines.push('The notes are still thin. Early on, ask the user for what a future session would need to know (the goal, the repos and folders involved, the ticket or epic, constraints) and suggest it with `trail_suggest`.');
  }
  lines.push(
    'Keep the notes useful for the next session: when you learn something it would otherwise have to rediscover (a decision and why, where something lives, a gotcha, who owns what), suggest it with `trail_suggest`, one or two lines each, a few per session at most, usually when a piece of work is done. Say in one line what you suggested; the user accepts or dismisses it in Stroll. No progress updates, and nothing the code, git history or tickets already say. Facts about this trail go in the trail rather than in your own memory files.',
    'Every session reads the notes, so they should stay short. When something in them has changed or turned out wrong, suggest the corrected line with `replaces` set to the line it takes the place of, copied from the notes, instead of adding a line that contradicts it.'
      + (count > longWords ? ` They are long now (${count} words): suggest only what a future session can't do without.` : ''),
    'When the user explicitly asks you to add something to the trail\'s notes, use `trail_note_add`, which writes it right away.',
  );
  return lines.join('\n');
}

function todoContext(todos) {
  const lines = todos.map(t => `- ${t.title}${t.notes ? `\n  Notes: ${t.notes.replace(/\n/g, '\n  ')}` : ''}`);
  return [
    "It was started for these to-dos from the user's list:",
    ...lines,
    "The `stroll` MCP tools read and update the user's to-do list. When the work is finished, ask the user whether to mark the to-do done; do not mark it done on your own.",
  ].join('\n');
}

// Appended to the system prompt when the session starts (and again on every resume, so a
// resumed session gets the notes as they are now).
// `refs` lists the files the trail's or to-dos' notes reference with @, by absolute path, so
// Claude can read them: Claude Code doesn't expand "@" in a system prompt.
function sessionContext(trail, todos, longWords, refs = '') {
  if (!trail && !todos.length) return null;
  return [
    "This session was started from Stroll, the user's session manager.",
    trail ? trailContext(trail, longWords) : null,
    todos.length ? todoContext(todos) : null,
    refs || null,
  ].filter(Boolean).join('\n\n');
}

// Live Claude Code sessions, each a real `claude` process in a PTY that belongs to the keeper
// (keeper.js), so it outlives a restart of Stroll. Status comes from Claude Code hooks (see
// hook-settings.json), which arrive through the keeper.
class Sessions extends EventEmitter {
  constructor({ store, config, paths, keeper }) {
    super();
    this.store = store;
    this.config = config;
    this.paths = paths;
    this.keeper = keeper;
    this.live = new Map(); // id -> { proc, scroll, cols, rows, startedAt, lastDataAt, lastHookAt, gotHook, bg }
    this.watchdog = setInterval(() => this.settleSilentSessions(), 4000);
  }

  isLive(id) { return this.live.has(id); }

  // trailId: undefined keeps the session's trail (or takes its to-dos'); null means none.
  // Resolves to the session's id once Claude Code runs. If it can't start, nothing changes.
  async create({ cwd, title, todoIds = [], trailId, resumeId = null, firstMessage = null, workflowId = null, cols = 120, rows = 34 }) {
    if (!this.config.claudePath) {
      throw new Error('Claude Code (`claude`) was not found on your PATH. Install it from https://claude.com/claude-code, then restart Stroll.');
    }
    const id = resumeId || crypto.randomUUID();
    if (this.live.has(id)) { await this.live.get(id).proc.ready; return id; }
    const existing = this.store.session(id);
    const before = existing && { ...existing };
    const wasRestorable = Boolean(existing?.restorable);
    const allTodoIds = Array.from(new Set([...(existing?.todoIds || []), ...todoIds]));
    const todos = allTodoIds.map(t => this.store.todo(t)).filter(Boolean);
    // A session keeps its trail; a new one (or one from before trails) takes its to-dos' trail,
    // and a background run continued as a session keeps the run's.
    const wantedTrail = trailId !== undefined ? trailId
      : existing && existing.trailId !== undefined ? existing.trailId
        : (this.store.run(id)?.trailId || todos.map(t => t.trailId).find(Boolean));
    const trail = this.store.trail(wantedTrail) || null;
    const dir = path.resolve(cwd && fs.existsSync(cwd) ? cwd
      : existing?.cwd && fs.existsSync(existing.cwd) ? existing.cwd
        : trail?.cwd && fs.existsSync(trail.cwd) ? trail.cwd : this.config.defaultCwd); // the keeper runs elsewhere

    // After /clear (or /resume inside the TUI) Claude continues under a new session id; resume
    // that one. A session that never got a message has no transcript and starts fresh instead.
    const resumable = resumeId ? [existing?.claudeSessionId, id].filter(Boolean).find(c => transcriptFor(c)) : null;

    // --mcp-config is variadic, so it goes first; `--` keeps a first message that starts with
    // "-" from being parsed as an option.
    const args = ['--mcp-config', this.paths.mcpConfig, '--settings', this.paths.hookSettings];
    args.push(...(resumable ? ['--resume', resumable] : ['--session-id', id]));
    if (!resumable && (title || existing?.title)) args.push('--name', title || existing.title);
    // Notes' references are looked up where their editor checked them, then in this folder.
    const home = this.config.defaultCwd;
    const refs = refsNote([
      { text: trail?.notes, dirs: [trail?.cwd || home, dir] },
      ...todos.map(t => ({ text: t.notes, dirs: [t.cwd || this.store.trail(t.trailId)?.cwd || home, dir] })),
    ]);
    const context = sessionContext(trail, todos, Number(this.config.trails?.condenseAtWords) || undefined, refs);
    if (context) args.push('--append-system-prompt', context);
    if (firstMessage && firstMessage.trim()) args.push('--', firstMessage.trim());

    // Everything that starting it changes is saved before Claude runs, so a crash can't lose the
    // session or start a scheduled to-do twice, and is undone if it can't start.
    const todosBefore = todos.map(t => ({ t, sessionIds: [...t.sessionIds], startAt: t.startAt }));
    this.store.upsertSession({
      id,
      claudeSessionId: resumable || id,
      title: title || existing?.title || (todos[0]?.title) || null,
      cwd: dir,
      live: true,
      status: 'starting',
      statusDetail: null,
      background: [],
      backgroundFrom: null, // not this process's transcript yet
      unseen: false,
      restorable: false,
      lastActivityAt: new Date().toISOString(),
      todoIds: allTodoIds,
      trailId: trail?.id || null,
      firstMessage: existing?.firstMessage || (firstMessage && firstMessage.trim()) || null,
      workflowId: workflowId || existing?.workflowId || null,
    });
    for (const t of allTodoIds) this.store.linkSession(id, t, false);
    // Started before its time, or at it: it doesn't start again.
    for (const t of todoIds) if (this.store.todo(t)?.startAt) this.store.setTodoStart(t, { startAt: null });
    this.store.rememberDir(dir);
    try {
      this.store.flush();
      const proc = this.keeper.spawn(id, this.config.claudePath, args, {
        cols, rows, cwd: dir,
        env: childEnv(this.config, {
          TERM: 'xterm-256color',
          COLORTERM: 'truecolor',
          // xterm.js renders OSC 8 hyperlinks, but Claude can't detect that from TERM alone.
          FORCE_HYPERLINK: '1',
          STROLL_SESSION: id,
          STROLL_PORT: String(this.keeper.port),
          STROLL_TOKEN: this.keeper.token,
        }),
      });
      const entry = this.track(id, proc, { cols, rows, wasRestorable });
      // Claude Code never remembers trust for the home folder ("home trust is session-only"), so
      // every session there, resumed ones too, opens on its trust prompt. Answer
      // it: in HOME, the folder's project settings are the user's own settings.
      if (dir === os.homedir()) entry.trust = newTrust();
      await proc.ready;
    } catch (e) {
      this.live.delete(id);
      if (before) this.store.patchSession(id, before); else this.store.forgetSession(id);
      for (const { t, ...was } of todosBefore) Object.assign(t, was);
      throw new Error(`Couldn't start Claude Code: ${e.message}`);
    }
    return id;
  }

  // At start: takes back the sessions the keeper kept running. The rest of the ones that were
  // open are gone; they're remembered so they can be resumed in one go.
  adopt(kept) {
    const running = new Set(kept.map(k => k.id));
    for (const s of this.store.state.sessions) {
      if (s.live && !running.has(s.id)) this.store.patchSession(s.id, { live: false, status: 'closed', background: [], restorable: true });
    }
    for (const k of kept) {
      const proc = this.keeper.adopt(k.id);
      const s = this.store.session(k.id);
      if (!s) { proc.kill(); continue; } // nothing would show it
      const entry = this.track(k.id, proc, { cols: k.cols, rows: k.rows, scroll: new Scrollback(k), gotHook: true });
      if (Number.isFinite(s.backgroundFrom)) entry.bg.resume(s.transcriptPath, s.backgroundFrom);
      this.store.patchSession(k.id, { live: true, background: entry.bg.list(), restorable: false });
      // It may be at the trust prompt still, maybe with "Yes" selected already.
      if (s.status === 'starting' && s.cwd === os.homedir()) {
        entry.trust = { ...newTrust(), moved: true };
        watchTrustPrompt(entry, entry.scroll.text());
      }
    }
  }

  // Follows a session's process until it ends.
  track(id, proc, { cols, rows, scroll = new Scrollback(), gotHook = false, wasRestorable = false }) {
    const now = Date.now();
    const entry = { proc, cols, rows, scroll, startedAt: now, lastDataAt: now, lastHookAt: 0, gotHook, bg: new BackgroundTracker() };
    this.live.set(id, entry);
    proc.onData(data => {
      entry.lastDataAt = Date.now();
      entry.scroll.push(data);
      if (entry.trust) watchTrustPrompt(entry, data);
      this.emit('data', id, entry.scroll.seq, data);
    });
    proc.onExit(({ exitCode, lost }) => {
      if (!this.live.delete(id)) return; // it never started: create() says so
      if (entry.trust) clearTimeout(entry.trust.timer);
      let detail = null;
      if (lost) {
        detail = 'The process that keeps sessions running stopped';
        this.store.patchSession(id, { restorable: true });
      // Died before Claude Code even started (bad flags, auth, missing node…): say why.
      } else if (!entry.gotHook && Date.now() - entry.startedAt < QUICK_EXIT_MS) {
        const tail = stripAnsi(entry.scroll.text()).split('\n').map(l => l.trim()).filter(Boolean).slice(-3).join(' · ');
        detail = `Claude Code exited right away (code ${exitCode})${tail ? `: ${tail.slice(0, 300)}` : ''}`;
        // One that was waiting to be resumed after a restart stays on that list.
        if (wasRestorable) this.store.patchSession(id, { restorable: true });
        this.emit('failed', id, detail);
      } else if (exitCode) {
        detail = `exited with code ${exitCode}`;
      }
      this.store.patchSession(id, { live: false, status: 'closed', statusDetail: detail, background: [] });
      this.emit('exit', id, exitCode);
    });
    return entry;
  }

  // `tail`: only about that many chars from the end (whole chunks), for a view that can't take
  // megabytes of scrollback at once (a phone).
  buffer(id, tail = 0) {
    const e = this.live.get(id);
    if (!e) return { data: '', seq: 0, modes: '' };
    return { data: e.scroll.text(tail), seq: e.scroll.seq, modes: e.scroll.modeText(), cols: e.cols, rows: e.rows };
  }

  write(id, data) { this.live.get(id)?.proc.write(data); }

  // Text put in Claude Code's message box: as a paste while the TUI takes bracketed pastes (so
  // its line breaks don't send it), on one line otherwise. Not sent, unless `submit`: then Enter
  // follows a moment later, once the TUI has taken the paste in.
  paste(id, text, { submit = false } = {}) {
    const e = this.live.get(id);
    if (!e) throw new Error('That session isn’t running');
    const body = String(text || '').replace(/\x1b/g, '').replace(/\r\n?/g, '\n');
    e.proc.write(e.scroll.modes.get('2004') === 'h' ? `\x1b[200~${body}\x1b[201~` : body.replace(/\s*\n\s*/g, ' '));
    if (submit) setTimeout(() => { if (this.live.get(id) === e) e.proc.write('\r'); }, 150);
  }

  // A session's terminal has one size, whoever is looking at it. A view that changes it is
  // heard by the others (the window, a phone), which can follow or take it back.
  resize(id, cols, rows) {
    const e = this.live.get(id);
    if (!e || !(cols > 0 && rows > 0)) return;
    e.proc.resize(cols, rows);
    if (e.cols === cols && e.rows === rows) return;
    e.cols = cols;
    e.rows = rows;
    this.emit('size', id, cols, rows);
  }

  kill(id) { this.live.get(id)?.proc.kill(); }

  // Stroll is going away, with everything saved: ends the sessions, or with `keep` leaves them for its next start.
  // Either way they stay `live` in the saved state, which is how that start knows them.
  stop({ keep = false } = {}) {
    clearInterval(this.watchdog);
    if (!keep) { this.keeper.stop(); return; }
    this.keeper.detach();
  }

  // Working, or running something in the background: quitting would stop it.
  busyCount() {
    return [...this.live.keys()].filter(id => {
      const s = this.store.session(id);
      return s?.status === 'working' || s?.background?.length;
    }).length;
  }

  // Re-reads the transcript's new lines for background work started or finished.
  syncBackground(id) {
    const e = this.live.get(id);
    if (e && e.bg.scan()) this.store.patchSession(id, { background: e.bg.list() });
  }

  // Claude Code sends no hook when a turn is interrupted (Esc), so the user pressing Esc is a
  // hint: if no hook follows shortly, the turn ended and it's the user's turn again.
  interruptHint(id) {
    const e = this.live.get(id);
    const s = this.store.session(id);
    if (!e || !s || !['working', 'waiting'].includes(s.status)) return;
    const hintAt = Date.now();
    setTimeout(() => {
      const cur = this.store.session(id);
      if (this.live.get(id) === e && e.lastHookAt < hintAt && ['working', 'waiting'].includes(cur?.status)) {
        this.store.patchSession(id, { status: 'idle', unseen: false });
      }
    }, INTERRUPT_SETTLE_MS);
  }

  // Runs every few seconds: picks up background work that started or ended (no hook says so),
  // and is the safety net for interrupts the hint misses: "working" with no output and no hooks
  // for a while means the turn is over.
  settleSilentSessions() {
    const t = Date.now();
    for (const [id, e] of this.live) {
      this.syncBackground(id);
      if (this.store.session(id)?.status !== 'working') continue;
      if (t - e.lastDataAt > SILENT_WORKING_MS && t - e.lastHookAt > SILENT_WORKING_MS) {
        this.store.patchSession(id, { status: 'idle', unseen: false });
      }
    }
  }

  // Claude Code hook event → session status and one-line preview.
  // `unseen` marks a finished turn the user hasn't looked at yet; main.js clears it on view.
  // It can be from a while ago, if Stroll was closed: `at` is when it happened, and
  // `transcriptSize` how long the transcript was when the session started.
  handleHook(id, event, payload = {}, { at = new Date().toISOString(), transcriptSize } = {}) {
    const s = this.store.session(id);
    if (!s) return;
    const e = this.live.get(id);
    if (e) { e.lastHookAt = Date.now(); e.gotHook = true; }
    switch (event) {
      case 'SessionStart': {
        const transcriptPath = payload.transcript_path || s.transcriptPath;
        const patch = { transcriptPath, lastActivityAt: at, subagents: 0 };
        if (payload.session_id) patch.claudeSessionId = payload.session_id;
        if (e) {
          if (e.bg.follow(transcriptPath, transcriptSize)) patch.background = [];
          patch.backgroundFrom = e.bg.from;
        }
        // A compaction happens mid-turn: Claude is still working.
        if (payload.source !== 'compact') patch.status = 'idle';
        if (payload.source === 'resume') patch.preview = previewFromText(lastAssistantText(transcriptPath)) || s.preview || null;
        if (payload.source === 'clear') patch.preview = null;
        // lastTurnAt: when you or Claude last did something in it (a prompt, a finished turn, a
        // question), for the order and times of session lists and "idle for a day"; a resume
        // doesn't count. The transcript has it for sessions from before it was kept, or
        // continued outside Stroll.
        const lastMsg = lastMessageAt(transcriptPath);
        if (lastMsg && (!s.lastTurnAt || lastMsg > s.lastTurnAt)) patch.lastTurnAt = lastMsg;
        this.store.patchSession(id, patch);
        break;
      }
      case 'UserPromptSubmit': {
        // A background task that ended (or a monitor event) starts a turn as a "prompt" too.
        const raw = String(payload.prompt || '');
        if (raw.trimStart().startsWith('<task-notification>')) {
          // The hook can run before the transcript has the notification: end it from here too.
          if (e) { for (const t of endedIds(raw)) e.bg.end(t); this.store.patchSession(id, { background: e.bg.list() }); }
          this.syncBackground(id);
          const summary = oneLine(raw.match(/<summary>([\s\S]*?)<\/summary>/)?.[1]).replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
          this.store.patchSession(id, { status: 'working', unseen: false, lastActivityAt: at, lastTurnAt: at, preview: `↻ ${summary || 'Background task finished'}` });
          break;
        }
        const prompt = oneLine(raw);
        const patch = { status: 'working', unseen: false, lastActivityAt: at, lastTurnAt: at, preview: prompt ? `› ${prompt}` : s.preview, activity: 'think', subagents: 0, planWritten: false };
        if (!s.title && prompt) patch.title = prompt.slice(0, 80);
        this.store.patchSession(id, patch);
        break;
      }
      case 'PreToolUse': {
        // Registered for subagents and for tools that stop and wait on the user (see server.js).
        if (SUBAGENT_TOOLS.includes(payload.tool_name)) {
          const step = `${payload.tool_name} ${summarizeInput(payload.tool_input)}`.trim();
          this.store.patchSession(id, { status: 'working', preview: step.slice(0, 160), lastActivityAt: at, activity: 'agent', subagents: (s.subagents || 0) + 1 });
          break;
        }
        const question = payload.tool_name === 'ExitPlanMode'
          ? PLAN_READY
          : oneLine(payload.tool_input?.questions?.[0]?.question) || 'Claude has a question for you';
        this.store.patchSession(id, { status: 'waiting', preview: question, lastActivityAt: at, lastTurnAt: at });
        this.emit('attention', id, question, 'needsYou');
        break;
      }
      case 'PostToolUse': {
        const step = `${payload.tool_name || 'Tool'} ${summarizeInput(payload.tool_input)}`.trim();
        const patch = { status: 'working', preview: step.slice(0, 160), lastActivityAt: at, activity: activityOf(payload.tool_name) };
        if (['Write', 'Edit'].includes(payload.tool_name) && SIDEBAR_PLAN.test(payload.tool_input?.file_path || '')) patch.planWritten = true;
        if (SUBAGENT_TOOLS.includes(payload.tool_name)) patch.subagents = Math.max(0, (s.subagents || 0) - 1);
        this.store.patchSession(id, patch);
        break;
      }
      case 'Notification': {
        // idle_prompt is Claude's "still waiting for your input" nudge after a finished turn,
        // and auth_success is informational: neither is a new request.
        if (payload.notification_type === 'idle_prompt' || payload.notification_type === 'auth_success') break;
        const message = oneLine(payload.message) || 'Needs your input';
        this.store.patchSession(id, { status: 'waiting', preview: message, lastActivityAt: at, lastTurnAt: at });
        this.emit('attention', id, message, 'needsYou');
        break;
      }
      case 'Stop': {
        this.syncBackground(id);
        // A plan in the sidebar doesn't stop to ask: the turn just ends, with the plan waiting.
        if (s.planWritten) {
          this.store.patchSession(id, { status: 'waiting', preview: PLAN_READY, lastActivityAt: at, lastTurnAt: at, finishedAt: at, subagents: 0, planWritten: false });
          this.emit('attention', id, PLAN_READY, 'needsYou');
          break;
        }
        const text = payload.last_assistant_message || lastAssistantText(payload.transcript_path || s.transcriptPath);
        const preview = previewFromText(text);
        // A subagent that never reported back is over when the turn is.
        this.store.patchSession(id, { status: 'idle', unseen: true, preview: preview || s.preview, lastActivityAt: at, lastTurnAt: at, finishedAt: at, subagents: 0 });
        this.emit('attention', id, preview || 'Finished — your turn', 'finishedTurns');
        break;
      }
      case 'SessionEnd':
        this.store.patchSession(id, { status: 'closed', lastActivityAt: at });
        break;
      default:
        break;
    }
  }
}

module.exports = { Sessions, previewFromText, sessionContext };
