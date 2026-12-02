/* global Terminal, FitAddon, WebLinksAddon, Unicode11Addon */
const api = window.stroll;
const $ = sel => document.querySelector(sel);

const IS_MAC = api.platform === 'darwin';
document.documentElement.dataset.platform = api.platform;
// App shortcuts: ⌘ on macOS. Elsewhere plain Ctrl keys belong to Claude Code in the terminal,
// so they take Ctrl+Shift (as in the menu, see main.js).
const appKey = e => (IS_MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && e.shiftKey && !e.metaKey) && !e.altKey;
// The modifier for ⌘-click and ⌘↩ in dialogs: ⌘ on macOS, Ctrl elsewhere.
const cmdKey = e => (IS_MAC ? e.metaKey : e.ctrlKey);
// Keys the terminal leaves to the app: any ⌘ combination on macOS, the app shortcuts elsewhere.
const appOwnsKey = e => (IS_MAC ? e.metaKey : appKey(e));
const APP_KEY = IS_MAC ? '⌘' : 'Ctrl+Shift+';
const SUBMIT_KEY = IS_MAC ? '⌘↩' : 'Ctrl+Enter';
// index.html's shortcut hints are written with ⌘.
if (!IS_MAC) {
  for (const el of document.querySelectorAll('[title*="⌘"]')) el.title = el.title.replaceAll('⌘', APP_KEY);
  for (const el of document.querySelectorAll('kbd')) el.textContent = el.textContent.replaceAll('⌘', APP_KEY);
}

const S = {
  data: null,
  view: { type: 'home', id: null },
  selected: new Set(),
  recent: [],
  recentLoaded: false,
  update: null,
  windowFocused: true,
  query: '', // sidebar search
  searchIdx: 0,
  searchKey: null, // the row the keyboard cursor is on, as kind:id
  elsewhere: [], // Claude Code sessions running outside Stroll, for the Overview
};
const terms = new Map(); // session id -> { term, fit, el, lastSeq, ready, queue }

const THEME = {
  background: '#0e1116', foreground: '#e6edf3', cursor: '#e6edf3', cursorAccent: '#0e1116',
  selectionBackground: '#2f3b4d',
  black: '#484f58', red: '#ff7b72', green: '#3fb950', yellow: '#d29922', blue: '#58a6ff', magenta: '#bc8cff', cyan: '#39c5cf', white: '#b1bac4',
  brightBlack: '#6e7681', brightRed: '#ffa198', brightGreen: '#56d364', brightYellow: '#e3b341', brightBlue: '#79c0ff', brightMagenta: '#d2a8ff', brightCyan: '#56d4dd', brightWhite: '#f0f6fc',
};

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shortDir = d => (d ? d.replace(/^\/(Users|home)\/[^/]+/, '~') : '');
function ago(iso) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}
const agoText = iso => (ago(iso) === 'now' ? 'just now' : `${ago(iso)} ago`);
function fmtDuration(ms) {
  if (!ms) return '';
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}
function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const todo = id => S.data.todos.find(t => t.id === id);
const session = id => S.data.sessions.find(s => s.id === id);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// When you or Claude last did something in a session: a prompt, a finished turn, a question.
// Resuming doesn't count (it moves lastActivityAt), so after a restart sessions keep their place
// and their time. lastTurnAt comes from the hooks and the transcript; sessions not resumed
// since it was kept fall back.
const lastTurn = s => s.lastTurnAt || s.finishedAt || s.lastActivityAt;
const byLastTurn = (a, b) => (lastTurn(b) || '').localeCompare(lastTurn(a) || '');
// Live sessions in sidebar order (latest turn first); ⌘1–9 and Ctrl+Tab follow it.
const liveSessions = () => S.data.sessions.filter(s => s.live).sort(byLastTurn);
const run = id => S.data.runs.find(r => r.id === id);
const workflow = id => (S.data.workflows || []).find(w => w.id === id);
const trail = id => (id ? (S.data.trails || []).find(t => t.id === id) : undefined);
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);
const activeTrails = () => (S.data.trails || []).filter(t => t.status !== 'archived').sort(byOrder);

// Line icons (24px grid, stroked), inlined so the app needs no icon dependency.
const svgIcon = body => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICON = {
  plus: svgIcon('<path d="M12 5v14M5 12h14"/>'),
  play: svgIcon('<path d="M7 5l12 7-12 7z"/>'),
  handoff: svgIcon('<path d="M7 17L17 7"/><path d="M8 7h9v9"/>'),
  check: svgIcon('<path d="M20 6L9 17l-5-5"/>'),
  overview: svgIcon('<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/>'),
  folder: svgIcon('<path d="M3 7.5A2.5 2.5 0 015.5 5H9l2 2.5h7.5A2.5 2.5 0 0121 10v6.5a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 16.5z"/>'),
  bell: svgIcon('<path d="M6 8a6 6 0 1112 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 003.4 0"/>'),
  activity: svgIcon('<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>'),
  list: svgIcon('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>'),
  link: svgIcon('<path d="M10 13a5 5 0 007.07 0l3-3a5 5 0 00-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 00-7.07 0l-3 3a5 5 0 007.07 7.07l1.5-1.5"/>'),
  stop: svgIcon('<rect x="6" y="6" width="12" height="12" rx="2.5"/>'),
  resume: svgIcon('<path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><path d="M3 3v5h5"/>'),
  trash: svgIcon('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>'),
  copy: svgIcon('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 012-2h10"/>'),
  unread: svgIcon('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>'),
  read: svgIcon('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>'),
  clock: svgIcon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  terminal: svgIcon('<path d="M5 17l5-5-5-5"/><path d="M13 19h6"/>'),
  settings: svgIcon('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z"/>'),
  mute: svgIcon('<path d="M13.73 21a2 2 0 01-3.46 0"/><path d="M18.63 13A17.9 17.9 0 0118 8"/><path d="M6.26 6.26A5.86 5.86 0 006 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 00-9.33-5"/><path d="M2 2l20 20"/>'),
  download: svgIcon('<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>'),
  alert: svgIcon('<path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><path d="M12 9v4M12 17h.01"/>'),
  playClock: svgIcon('<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5 3.5-5 3.5z"/>'),
  trail: svgIcon('<circle cx="6" cy="19.5" r="1.8"/><circle cx="6" cy="4.5" r="1.8"/><path d="M6 17.7c0-4.2 12-3.2 12-5.7S6 10.5 6 6.3"/>'),
  note: svgIcon('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  archive: svgIcon('<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 002 2h10a2 2 0 002-2V9"/><path d="M10 13h4"/>'),
  sparkle: svgIcon('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  condense: svgIcon('<path d="M4 6h16M7 12h10M10 18h4"/>'),
  search: svgIcon('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
  x: svgIcon('<path d="M18 6L6 18M6 6l12 12"/>'),
  panelLeft: svgIcon('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/><path d="M15.5 10l-2 2 2 2"/>'),
  panelRight: svgIcon('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M15 4v16"/><path d="M8.5 10l2 2-2 2"/>'),
  map: svgIcon('<path d="M9 4L3 6.5V20l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>'),
  monitor: svgIcon('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  moon: svgIcon('<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>'),
};
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = ICON[el.dataset.icon] || ''; });

const SESSION_LABEL = { working: 'working', waiting: 'needs you', idle: 'your turn', starting: 'starting', closed: 'closed' };
const RUN_LABEL = { running: 'running', ready: 'ready for you', failed: 'failed', reviewed: 'reviewed', cancelled: 'cancelled', interrupted: 'interrupted' };
const sessionState = s => (s.live ? s.status || 'starting' : 'closed');

// Dots only mark what's ongoing or not yet seen: green working, yellow needs you, blue your
// turn (until you open it), violet your turn with something still running in the background (a
// shell, an agent, a monitor…). Everything else, including a turn you've already looked at, has none.
const DOT_LABEL = { working: 'working', waiting: 'needs you', idle: 'your turn', bg: 'running in the background' };
function sessionDot(s) {
  if (!s.live) return 'none';
  if (s.status === 'working') return 'working';
  if (s.status === 'waiting') return 'waiting';
  if (s.status === 'idle' && s.unseen) return 'idle';
  if (s.background?.length) return 'bg';
  return 'none';
}
const BG_NOUN = { shell: ['shell', 'shells'], agent: ['agent', 'agents'], monitor: ['monitor', 'monitors'], workflow: ['workflow', 'workflows'], task: ['task', 'tasks'] };
// "2 agents, 1 shell"
function bgSummary(s) {
  const counts = new Map();
  for (const t of s.background || []) counts.set(t.kind, (counts.get(t.kind) || 0) + 1);
  return [...counts].map(([k, n]) => `${n} ${(BG_NOUN[k] || BG_NOUN.task)[n === 1 ? 0 : 1]}`).join(', ');
}
const bgDetail = s => `Running in the background:\n${(s.background || []).map(t => `• ${t.label} (${(BG_NOUN[t.kind] || BG_NOUN.task)[0]})`).join('\n')}`;
const bgBadge = s => (s.live && s.background?.length
  ? `<span class="bg-badge" title="${esc(bgDetail(s))}">${ICON.activity}${s.background.length}</span>` : '');
function runDot(r) {
  if (r.pendingApproval) return 'waiting';
  if (r.status === 'running') return 'working';
  if (!r.unseen) return 'none';
  return r.status === 'ready' ? 'idle' : 'waiting';
}
const dotHtml = dot => `<span class="dot ${dot}"${DOT_LABEL[dot] ? ` title="${DOT_LABEL[dot]}"` : ''}></span>`;

const plainText = md => md.replace(/^#{1,4} /gm, '').replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim();

function lightMarkdown(text) {
  return esc(text)
    .replace(/^(#{1,4}) (.*)$/gm, '<span class="h">$2</span>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>');
}

// ---------- sidebar search ----------
// Every word of the query must appear somewhere in an item (title, preview, notes, prompt,
// folder…). Matches are marked in what the row shows; a match only in hidden text (a to-do's
// notes, a run's prompt) shows as a snippet under the title.
const searchTerms = () => S.query.toLowerCase().split(/\s+/).filter(Boolean);
const searching = () => searchTerms().length > 0;
// The row helpers also draw the lists of the main panel (Overview, a trail's sessions…), which
// aren't filtered: marks and snippets are for the sidebar, so they're on only while it draws.
let marking = false;
const markTerms = () => (marking ? searchTerms() : []);
function matches(...fields) {
  const words = searchTerms();
  if (!words.length) return true;
  const hay = fields.filter(Boolean).join('\n').toLowerCase();
  return words.every(t => hay.includes(t));
}
// Escaped text with the query's words in <mark>.
function hl(text) {
  const raw = String(text ?? '');
  const words = markTerms();
  if (!words.length || !raw) return esc(raw);
  const lower = raw.toLowerCase();
  const marks = new Array(raw.length).fill(false);
  for (const t of words) for (let i = lower.indexOf(t); i >= 0; i = lower.indexOf(t, i + t.length)) marks.fill(true, i, i + t.length);
  let out = '';
  for (let i = 0; i < raw.length;) {
    let j = i;
    while (j < raw.length && marks[j] === marks[i]) j += 1;
    out += marks[i] ? `<mark>${esc(raw.slice(i, j))}</mark>` : esc(raw.slice(i, j));
    i = j;
  }
  return out;
}
// Where the query matches in text the row doesn't show, as a short highlighted line.
function snippet(shown, ...hidden) {
  const words = markTerms();
  if (!words.length) return '';
  const visible = shown.filter(Boolean).join(' ').toLowerCase();
  const missing = words.filter(t => !visible.includes(t));
  if (!missing.length) return '';
  for (const field of hidden) {
    const flat = String(field || '').replace(/\s+/g, ' ');
    const i = flat.toLowerCase().indexOf(missing[0]);
    if (i < 0) continue;
    const start = Math.max(0, i - 24);
    return `<div class="sub snippet">${start ? '…' : ''}${hl(flat.slice(start, i + 80))}</div>`;
  }
  return '';
}

// ---------- in-place list updates ----------
// Status pushes arrive several times a second while sessions work. Rebuilding a list with
// innerHTML destroyed the row under the mouse on every push (hover and cursor flicker), so
// rows are matched by key and only rows whose markup changed are updated, in place.
const lastHtml = new WeakMap();
const tpl = document.createElement('template');

function rowKey(el, i) {
  if (el.dataset.kind && el.dataset.id) return `${el.dataset.kind}:${el.dataset.id}`;
  return `${el.className}:${el.textContent.trim().slice(0, 40)}:${i}`;
}

function patchList(ul, html) {
  tpl.innerHTML = html;
  const fresh = [...tpl.content.children];
  const current = new Map([...ul.children].map(el => [el.dataset.key, el]));
  const wanted = fresh.map((el, i) => {
    const key = rowKey(el, i);
    const markup = el.outerHTML;
    const node = current.get(key);
    current.delete(key);
    if (!node) {
      el.dataset.key = key;
      lastHtml.set(el, markup);
      return el;
    }
    if (lastHtml.get(node) !== markup) {
      for (const a of [...node.attributes]) if (a.name !== 'data-key' && !el.hasAttribute(a.name)) node.removeAttribute(a.name);
      for (const a of [...el.attributes]) node.setAttribute(a.name, a.value);
      node.innerHTML = el.innerHTML;
      lastHtml.set(node, markup);
    }
    return node;
  });
  for (const stale of current.values()) stale.remove();
  wanted.forEach((node, i) => { if (ul.children[i] !== node) ul.insertBefore(node, ul.children[i] || null); });
}

// Everything waiting on the user: sessions that need them or finished unseen, unseen runs, due reminders.
function needsYou(d) {
  const live = d.sessions.filter(s => s.live);
  return {
    waiting: live.filter(s => sessionDot(s) === 'waiting'),
    yourTurn: live.filter(s => sessionDot(s) === 'idle'),
    runs: d.runs.filter(r => ['idle', 'waiting'].includes(runDot(r))),
    reminders: d.todos.filter(t => t.status === 'open' && t.remindAt && !t.remindAck && new Date(t.remindAt) <= new Date()),
    workflows: (d.workflows || []).filter(w => w.due && !w.due.runId),
    // To-dos whose scheduled start was missed (Stroll closed) or failed. One with a reminder
    // due is already listed for that; it isn't listed, or counted, twice.
    starts: d.todos.filter(t => t.status === 'open' && (t.startMissed || t.startError) && !(t.remindAt && !t.remindAck && new Date(t.remindAt) <= new Date())),
  };
}

// ---------- sidebar ----------
// Folders are matched as they're shown (~/proj): the full path would make "users" match
// everything.
const todoMatches = t => matches(t.title, t.notes, shortDir(t.cwd));
const sessionMatches = s => matches(s.title, s.preview, shortDir(s.cwd), s.firstMessage);
const runMatches = r => matches(r.title, r.prompt, r.lastActivity, r.result, shortDir(r.cwd));
const workflowMatches = w => matches(w.name, w.template, w.prepareTemplate, shortDir(w.cwd));
const trailMatches = tr => matches(tr.title, tr.notes, shortDir(tr.cwd));
const recentMatches = r => matches(r.title, shortDir(r.cwd));

function renderSidebar() {
  marking = true;
  try { drawSidebar(); } finally { marking = false; }
}
function drawSidebar() {
  const d = S.data;
  const q = searching();
  const open = d.todos.filter(t => t.status === 'open' && todoMatches(t)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const done = d.todos.filter(t => t.status === 'done' && todoMatches(t)).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));
  const n = needsYou(d);
  $('#nav-needs').textContent = (n.waiting.length + n.yourTurn.length + n.runs.length + n.reminders.length + n.workflows.length + n.starts.length) || '';
  $('#home-btn').classList.toggle('active', S.view.type === 'home');
  $('#settings-btn').classList.toggle('active', S.view.type === 'settings');
  $('#todo-count').textContent = open.length || '';
  $('#done-count').textContent = done.length || '';
  patchList($('#todo-list'), open.length ? open.map(todoRow).join('') : q ? '' : '<li class="empty">Nothing open. Add one above.</li>');
  // While searching, every match shows: no "first 30", and Done opens if something matched.
  patchList($('#done-list'), (q ? done : done.slice(0, 30)).map(todoRow).join(''));
  const doneWrap = $('#done-wrap');
  if (q) {
    if (doneWrap.dataset.wasOpen == null) doneWrap.dataset.wasOpen = doneWrap.open ? '1' : '';
    doneWrap.open = done.length > 0;
    doneWrap.hidden = !done.length;
  } else {
    if (doneWrap.dataset.wasOpen != null) { doneWrap.open = doneWrap.dataset.wasOpen === '1'; delete doneWrap.dataset.wasOpen; }
    doneWrap.hidden = false;
  }

  const live = liveSessions().filter(sessionMatches);
  const allClosed = d.sessions.filter(s => !s.live && sessionMatches(s));
  const closed = q ? allClosed : allClosed.slice(0, 8);
  const restorable = d.sessions.filter(s => !s.live && s.restorable);
  const restoreBar = restorable.length && !q
    ? `<li class="restore">${restorable.length} session${restorable.length === 1 ? ' was' : 's were'} open when Stroll quit
        <span><button class="btn primary" data-act="restore-all">Resume all</button><button class="btn ghost" data-act="restore-dismiss">Dismiss</button></span></li>`
    : '';
  patchList($('#session-list'), restoreBar
    + (live.length ? live.map(sessionRow).join('') : q ? '' : '<li class="empty">No live sessions.</li>')
    + (closed.length ? closedRows(closed, q ? allClosed.length : d.sessions.filter(s => !s.live).length) : ''));

  const runs = d.runs.filter(runMatches).sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''));
  const activeRuns = runs.filter(r => r.status !== 'reviewed');
  $('#run-count').textContent = activeRuns.length || '';
  const finished = runs.filter(r => r.status !== 'running' && !r.unseen).length;
  const reviewed = runs.filter(r => r.status === 'reviewed');
  patchList($('#run-list'), runs.length
    ? [...activeRuns, ...(q ? reviewed : reviewed.slice(0, 5))].map(runRow).join('')
      + (finished && !q ? `<li class="divider">${finished} finished<button class="link-btn" data-act="clear-runs">Clear</button></li>` : '')
    : q ? '' : '<li class="empty">Hand off a to-do to run it here.</li>');

  const workflows = (d.workflows || []).filter(workflowMatches);
  patchList($('#workflow-list'), workflows.map(workflowRow).join('')
    || (q ? '' : '<li class="empty">Add one with +, or right-click a session and save it as a workflow.</li>'));

  const activeAll = activeTrails();
  const trails = activeAll.filter(trailMatches);
  const archived = (d.trails || []).filter(t => t.status === 'archived' && trailMatches(t)).sort(byOrder);
  patchList($('#trail-list'), (trails.length ? trails.map(trailRow).join('') : q ? '' : '<li class="empty">Add one with + to give related sessions shared notes.</li>')
    + (archived.length ? archivedTrailRows(archived) : ''));

  const recent = S.recent.filter(recentMatches);
  patchList($('#recent-list'), recent.length ? recent.map(recentRow).join('') : q ? '' : `<li class="empty">${S.recentLoaded ? 'Nothing recent.' : 'Loading…'}</li>`);

  const attention = {
    todos: n.reminders.length + n.starts.length, sessions: n.waiting.length + n.yourTurn.length, runs: n.runs.length, workflows: n.workflows.length,
    trails: activeAll.filter(t => ['waiting', 'idle'].includes(trailDot(t))).length,
  };
  for (const [key, count] of Object.entries(attention)) document.querySelector(`section[data-section="${key}"]`)?.toggleAttribute('data-alert', count > 0);

  // Searching hides sections without a match, and says so when nothing matched at all.
  const hits = {
    todos: open.length + done.length, trails: trails.length + archived.length, sessions: live.length + closed.length,
    runs: runs.length, workflows: workflows.length, recent: recent.length,
  };
  for (const [key, count] of Object.entries(hits)) document.querySelector(`section[data-section="${key}"]`).hidden = q && !count;
  const total = Object.values(hits).reduce((a, b) => a + b, 0);
  const none = $('#search-empty');
  none.hidden = !q || total > 0;
  if (q && !total) none.textContent = `Nothing matches “${S.query.trim()}”.`;
  $('#search-count').textContent = q ? String(total) : '';
  markSearchCursor();

  $('#multi-bar').hidden = S.selected.size === 0;
  $('#multi-count').textContent = `${S.selected.size} to-do${S.selected.size === 1 ? '' : 's'} selected`;
}

// Closed sessions fold under their own title (remembered with the sidebar sections). A search
// opens it and hides Clear, which would clear more than the matches.
function closedRows(closed, total) {
  const q = searching();
  const open = q || !sidebarPrefs().collapsed.has('closed');
  return `<li class="divider sub-toggle ${open ? 'open' : ''}" data-sub-toggle="closed" title="Click to ${open ? 'collapse' : 'expand'}">`
    + `<span class="sub-title">Closed <span class="count">${total}</span></span>${q ? '' : '<button class="link-btn" data-act="clear-closed">Clear</button>'}</li>`
    + (open ? closed.map(sessionRow).join('') : '');
}

// Archived trails fold under their own title, closed until opened (remembered with the sections).
function archivedTrailRows(archived) {
  const open = searching() || sidebarPrefs().expanded.has('trails-archived');
  return `<li class="divider sub-toggle ${open ? 'open' : ''}" data-sub-toggle="trails-archived" data-sub-default="closed" title="Click to ${open ? 'collapse' : 'expand'}">`
    + `<span class="sub-title">Archived <span class="count">${archived.length}</span></span></li>`
    + (open ? archived.map(trailRow).join('') : '');
}

// ---------- trails ----------
// A trail's state comes from its live sessions, its background runs and its workflows that are
// due, with the same dots.
const trailSessions = tr => S.data.sessions.filter(s => s.trailId === tr.id);
const trailRuns = tr => S.data.runs.filter(r => r.trailId === tr.id);
const trailTodos = tr => S.data.todos.filter(t => t.trailId === tr.id);
const trailWorkflows = tr => (S.data.workflows || []).filter(w => w.trailId === tr.id);
function trailDot(tr) {
  const dots = [...trailSessions(tr).filter(s => s.live).map(sessionDot), ...trailRuns(tr).map(runDot), ...trailWorkflows(tr).map(workflowDot)];
  return ['waiting', 'idle', 'working', 'bg'].find(d => dots.includes(d)) || 'none';
}
const lastActivity = list => list.map(x => x.lastTurnAt || x.finishedAt || x.lastActivityAt || x.startedAt).filter(Boolean).sort().pop() || null;
function trailSub(tr) {
  const live = trailSessions(tr).filter(s => s.live).length;
  const open = trailTodos(tr).filter(t => t.status === 'open').length;
  const bits = [live && plural(live, 'live session'), open && plural(open, 'open to-do')].filter(Boolean);
  if (bits.length) return bits.join(' · ');
  const last = lastActivity([...trailSessions(tr), ...trailRuns(tr)]);
  return last ? `Last session ${agoText(last)}` : 'No sessions yet';
}
// Where the trail's work is happening now (as for a to-do), for "Go to".
function trailWork(tr) {
  const live = trailSessions(tr).filter(s => s.live);
  if (live.length) {
    const rank = s => ({ waiting: 0, idle: 1, working: 2, bg: 3 }[sessionDot(s)] ?? 4);
    live.sort((a, b) => rank(a) - rank(b) || byLastTurn(a, b));
    return { type: 'session', id: live[0].id };
  }
  const runs = trailRuns(tr);
  const r = runs.find(x => x.pendingApproval) || runs.find(x => x.status === 'running') || runs.find(x => x.unseen && x.status === 'ready');
  return r ? { type: 'run', id: r.id } : null;
}

// "Go to …" for where a trail's work is now (trailWork): its session that most needs you, or a run.
function workLabel(work) {
  const item = work.type === 'session' ? session(work.id) : run(work.id);
  return `Go to ${work.type === 'session' ? '' : 'its background run '}“${(item?.title || 'Untitled session').slice(0, 60)}”`;
}

function trailRow(tr) {
  const isActive = S.view.type === 'trail' && S.view.id === tr.id;
  const work = tr.status === 'archived' ? null : trailWork(tr);
  const n = (tr.suggestions?.length || 0) + (tr.condense?.status === 'ready' ? 1 : 0);
  const badge = n ? `<span class="sugg-badge" title="${plural(n, 'suggestion')} for the notes">${ICON.note}${n}</span>` : '';
  return `<li class="row ${isActive ? 'active' : ''} ${tr.status === 'archived' ? 'dim' : ''}" data-kind="trail" data-id="${esc(tr.id)}" title="${esc(shortDir(tr.cwd || ''))}">
    ${dotHtml(trailDot(tr))}
    <div class="main"><div class="title-line"><span class="title">${hl(tr.title)}</span>${badge}</div>
    ${snippet([tr.title], tr.notes, shortDir(tr.cwd)) || `<div class="sub">${esc(trailSub(tr))}</div>`}</div>
    <span class="row-actions">${work ? `<button class="icon-btn" data-act="trail-goto" title="${esc(workLabel(work))}">${workIcon(work)}</button>` : ''}<button class="icon-btn" data-act="trail-start" title="New session on this trail">${ICON.play}</button></span>
  </li>`;
}

const trailChip = id => {
  const tr = trail(id);
  return tr ? `<span class="chip trail-chip" data-goto-trail="${esc(tr.id)}" title="Open trail: ${esc(tr.title)}">${ICON.trail}${esc(tr.title.slice(0, 40))}</span>` : '';
};

// Every trail, plus the selected one if it's archived, for a trail picker.
function trailOptions(selected) {
  const list = activeTrails();
  const cur = trail(selected);
  if (cur && !list.includes(cur)) list.push(cur);
  return `<option value="">None</option>${list.map(t => `<option value="${esc(t.id)}" ${t.id === selected ? 'selected' : ''}>${esc(t.title)}${t.status === 'archived' ? ' (archived)' : ''}</option>`).join('')}`;
}

// Where an open to-do stands: a live linked session makes it "In progress" (tinted by that
// session's state, "Needs you" when one is waiting), then background runs, else nothing.
function todoState(t) {
  if (t.status !== 'open') return null;
  if (t.startError) return { tone: 'waiting', label: "Didn't start", title: t.startError };
  if (t.startMissed) return { tone: 'waiting', label: 'Missed start', title: `It was set to start ${new Date(t.startMissed).toLocaleString()}, while Stroll was closed` };
  const live = t.sessionIds.map(session).filter(s => s && s.live);
  if (live.length) {
    const dots = live.map(sessionDot);
    const tone = ['waiting', 'idle', 'working', 'bg'].find(d => dots.includes(d)) || 'active';
    return { tone, label: tone === 'waiting' ? 'Needs you' : 'In progress', title: `${live.length} live session${live.length === 1 ? '' : 's'}` };
  }
  const runs = t.runIds.map(run).filter(Boolean);
  if (runs.some(r => r.pendingApproval)) return { tone: 'waiting', label: 'Needs you', title: 'A background run is waiting for your OK' };
  if (runs.some(r => r.status === 'running')) return { tone: 'working', label: 'Handed off', title: 'Background run in progress' };
  if (runs.some(r => r.unseen && r.status === 'ready')) return { tone: 'idle', label: 'Ready', title: 'Background run finished' };
  return null;
}
// Where a to-do's work is happening now, for "Go to": a live session (one that needs you first,
// then the latest), else an active or unread background run. Starting would make a new one.
function activeWork(t) {
  const live = t.sessionIds.map(session).filter(s => s && s.live);
  if (live.length) {
    const rank = s => ({ waiting: 0, idle: 1, working: 2, bg: 3 }[sessionDot(s)] ?? 4);
    live.sort((a, b) => rank(a) - rank(b) || byLastTurn(a, b));
    return { type: 'session', id: live[0].id };
  }
  const runs = t.runIds.map(run).filter(Boolean);
  const r = runs.find(x => x.pendingApproval) || runs.find(x => x.status === 'running') || runs.find(x => x.unseen && x.status === 'ready');
  return r ? { type: 'run', id: r.id } : null;
}
const workIcon = w => (w.type === 'session' ? ICON.terminal : ICON.activity);

const pillHtml = st => (st ? `<span class="pill ${st.tone}" title="${esc(st.title || '')}"><i></i>${esc(st.label)}</span>` : '');

function todoRow(t) {
  const isActive = S.view.type === 'todo' && S.view.id === t.id;
  const done = t.status === 'done';
  const work = done ? null : activeWork(t);
  const reminder = t.remindAt && !t.remindedAt && !done
    ? `<span class="reminder" title="Reminder ${esc(new Date(t.remindAt).toLocaleString())}">${ICON.clock}</span>` : '';
  const starts = t.startAt && !done
    ? `<span class="reminder starts" title="Starts ${esc(slotText(t.startAt))}: ${t.startMode === 'run' ? 'hands off to a background run' : 'opens a session'}">${ICON.playClock}</span>` : '';
  return `<li class="row ${isActive ? 'active' : ''} ${S.selected.has(t.id) ? 'selected' : ''}" data-kind="todo" data-id="${esc(t.id)}">
    <button class="check ${done ? 'done' : ''}" data-act="toggle" title="${done ? 'Reopen' : 'Mark done'}">${ICON.check}</button>
    <div class="main"><div class="title">${hl(t.title)}</div>${snippet([t.title], t.notes, shortDir(t.cwd))}</div>
    <span class="meta">${pillHtml(todoState(t))}${starts}${reminder}</span>
    ${done ? '' : `<span class="row-actions">${work ? `<button class="icon-btn" data-act="goto-work" title="Go to its ${work.type === 'session' ? 'session' : 'background run'}">${workIcon(work)}</button>` : ''}<button class="icon-btn" data-act="start" title="${work ? 'Start another session' : 'Start a session'}">${ICON.play}</button><button class="icon-btn" data-act="handoff" title="Hand off to a background run">${ICON.handoff}</button></span>`}
  </li>`;
}

function sessionRow(s) { return sessionItem(s, ''); }
// A session that was open when Stroll quit, with its own Resume button (the Overview).
function resumeRow(s) { return sessionItem(s, resumeBtn); }
// `when` replaces the time on the right; `context` (a trail or to-do) leads the line under the title.
function sessionItem(s, actions, { when, context } = {}) {
  const st = sessionState(s);
  const isActive = S.view.type === 'session' && S.view.id === s.id;
  const preview = s.preview || (s.live ? SESSION_LABEL[st] || st : 'closed');
  return `<li class="row ${isActive ? 'active' : ''} ${s.live ? '' : 'dim'}" data-kind="session" data-id="${esc(s.id)}" title="${esc(shortDir(s.cwd))}">
    ${dotHtml(sessionDot(s))}
    <div class="main"><div class="title-line"><span class="title">${hl(s.title || 'Untitled session')}</span>${bgBadge(s)}${s.muted ? `<span class="muted-icon" title="Notifications muted">${ICON.mute}</span>` : ''}<span class="when">${esc(when ?? ago(lastTurn(s)))}</span></div>
    ${snippet([s.title, preview], s.firstMessage, shortDir(s.cwd)) || `<div class="sub">${context ? `<span class="ctx">${esc(context)}</span> · ` : ''}${hl(preview)}</div>`}</div>
    ${actions}
  </li>`;
}

// ---------- Overview extras ----------
const HOUR = 60 * 60 * 1000;
const resumeBtn = `<span class="row-actions"><button class="icon-btn" data-act="resume-row" title="Resume it">${ICON.resume}</button></span>`;
// Open sessions untouched for a day: closing one frees its memory, and it stays under Closed to
// resume. Not one that needs you, is working, runs something in the background or is unread.
const idleForADay = s => s.live && s.status === 'idle' && !s.unseen && !s.background?.length
  && Date.now() - new Date(lastTurn(s)).getTime() > 24 * HOUR;
function idleRow(s) {
  return sessionItem(s, `<span class="row-actions"><button class="icon-btn" data-act="close-idle" title="Close it. It stays under Closed, to resume.">${ICON.x}</button></span>`,
    { when: `idle ${ago(lastTurn(s))}`, context: trail(s.trailId)?.title });
}

// Closed sessions worked in during the last two days, on a trail still active or linked to a
// to-do still open: work likely to be picked up again. Not one closed after idling for days
// (by its last turn, not when it closed); the ones open when Stroll quit have their own card.
function pickupSessions(d) {
  const openTodos = new Set(d.todos.filter(t => t.status === 'open').map(t => t.id));
  return d.sessions
    .filter(s => !s.live && !s.restorable && Date.now() - new Date(lastTurn(s)).getTime() < 48 * HOUR
      && ((trail(s.trailId) && trail(s.trailId).status !== 'archived') || s.todoIds.some(id => openTodos.has(id))))
    .sort(byLastTurn)
    .slice(0, 6);
}
function pickupRow(s) {
  return sessionItem(s, resumeBtn, { context: trail(s.trailId)?.title || s.todoIds.map(todo).find(t => t && t.status === 'open')?.title });
}

// What's scheduled in the next day: to-dos that start a session or hand off, reminders, and
// workflows that come due or prepare a run. One row per to-do, at its earliest time.
function upcoming(d) {
  const now = Date.now();
  const soon = iso => { const ms = iso ? new Date(iso).getTime() : NaN; return ms > now && ms <= now + 24 * HOUR; };
  const items = [];
  for (const t of d.todos) {
    if (t.status !== 'open') continue;
    const bits = [];
    if (soon(t.startAt)) bits.push({ at: t.startAt, text: t.startMode === 'run' ? 'Hands off to a background run' : 'Starts a session' });
    if (soon(t.remindAt) && !t.remindedAt) bits.push({ at: t.remindAt, text: 'Reminder' });
    if (bits.length) items.push({ kind: 'todo', id: t.id, title: t.title, bits, at: bits.map(b => b.at).sort()[0], icon: soon(t.startAt) ? ICON.playClock : ICON.clock });
  }
  for (const w of d.workflows || []) {
    if (!soon(w.nextAt)) continue;
    items.push({ kind: 'workflow', id: w.id, title: w.name, at: w.nextAt, icon: ICON.list,
      bits: [{ at: w.nextAt, text: w.schedule?.action === 'prepare' ? 'Prepares a run' : 'Comes due' }] });
  }
  return items.sort((a, b) => a.at.localeCompare(b.at));
}
function inText(iso) {
  const m = Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / 60000));
  return m < 60 ? `in ${m}m` : m < 24 * 60 ? `in ${Math.round(m / 60)}h` : `in ${Math.round(m / 1440)}d`;
}
function upcomingRow(u) {
  return `<li class="row" data-kind="${u.kind}" data-id="${esc(u.id)}">
    <span class="row-icon">${u.icon}</span>
    <div class="main"><div class="title-line"><span class="title">${esc(u.title)}</span><span class="when">${inText(u.at)}</span></div>
    <div class="sub">${u.bits.map(b => esc(`${b.text} ${slotText(b.at)}`)).join(' · ')}</div></div>
  </li>`;
}

// Claude Code sessions running in a terminal, outside Stroll (from Claude Code's own list of
// its processes; refreshed while the Overview shows).
function elsewhereRow(r) {
  return `<li class="row" data-kind="elsewhere" data-id="${esc(r.id)}" title="${esc(shortDir(r.cwd))}">
    ${dotHtml(r.busy ? 'working' : 'none')}
    <div class="main"><div class="title-line"><span class="title">${esc(r.title)}</span><span class="when">${ago(r.updatedAt)}</span></div>
    <div class="sub">${r.busy ? 'Working' : 'Idle'} in a terminal · ${esc(shortDir(r.cwd))}</div></div>
    <span class="row-actions"><button class="icon-btn" data-act="elsewhere-open" title="Open a copy here">${ICON.resume}</button></span>
  </li>`;
}
async function refreshElsewhere() {
  try { S.elsewhere = await api.invoke('elsewhere:list'); } catch (_) { S.elsewhere = []; }
  if (S.view.type === 'home' && $('#panel').dataset.view === 'home') renderHome($('#view-header'), $('#panel'));
}
async function openElsewhere(id) {
  const r = S.elsewhere.find(x => x.id === id);
  if (!r) return undefined;
  const ok = await confirmModal({
    title: `Open “${r.title}” here too?`,
    body: 'It’s running in a terminal. Opening it here starts a second copy of the conversation, and the two can drift apart. Closing the terminal one first avoids that.',
    confirm: 'Open a copy',
  });
  if (!ok) return undefined;
  S.elsewhere = S.elsewhere.filter(x => x.id !== id);
  return resumeSession(r.id, r.title, r.cwd);
}

// Sessions grouped by trail, for the Overview: a heading per trail (in the sidebar's order,
// sessions on no trail last), then its sessions, latest turn first. With no trail at all
// there are no headings. `headAction` is the headings' hover button.
function sessionsByTrail(list, row, headAction = '') {
  const groups = new Map();
  for (const s of list) {
    const key = trail(s.trailId) ? s.trailId : '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  if (groups.size === 1 && groups.has('')) return groups.get('').sort(byLastTurn).map(row).join('');
  const order = [...activeTrails(), ...(S.data.trails || []).filter(t => t.status === 'archived')].map(t => t.id);
  const keys = [...groups.keys()].sort((a, b) => (a === '') - (b === '') || order.indexOf(a) - order.indexOf(b));
  return keys.map(key => {
    const ss = groups.get(key).sort(byLastTurn);
    const tr = trail(key);
    const sugg = tr ? (tr.suggestions?.length || 0) + (tr.condense?.status === 'ready' ? 1 : 0) : 0;
    const head = tr
      ? `<li class="group" data-kind="trail" data-id="${esc(tr.id)}" title="Open the trail">${ICON.trail}<span class="g-title">${esc(tr.title)}</span><span class="count">${ss.length}</span>${sugg ? `<span class="sugg-badge" title="${plural(sugg, 'suggestion')} for the notes">${ICON.note}${sugg}</span>` : ''}${headAction ? `<span class="row-actions">${headAction}</span>` : ''}</li>`
      : `<li class="group plain"><span class="g-title">No trail</span><span class="count">${ss.length}</span></li>`;
    return head + ss.map(row).join('');
  }).join('');
}

function runRow(r) {
  const isActive = S.view.type === 'run' && S.view.id === r.id;
  const preview = r.pendingApproval ? `Needs your OK: ${r.pendingApproval.detail}`
    : r.status === 'running' ? (r.lastActivity || 'Starting…')
      : `${RUN_LABEL[r.status] || r.status}${r.result ? ` · ${plainText(r.result).slice(0, 120)}` : ''}`;
  return `<li class="row ${isActive ? 'active' : ''} ${r.status === 'reviewed' ? 'dim' : ''}" data-kind="run" data-id="${esc(r.id)}">
    ${dotHtml(runDot(r))}
    <div class="main"><div class="title-line"><span class="title">${hl(r.title)}</span><span class="when">${ago(r.finishedAt || r.startedAt)}</span></div>
    ${snippet([r.title, preview], r.prompt, r.result, r.lastActivity, shortDir(r.cwd)) || `<div class="sub">${hl(preview)}</div>`}</div>
  </li>`;
}

function recentRow(r) {
  const fresh = Date.now() - new Date(r.lastActivityAt).getTime() < 5 * 60 * 1000;
  return `<li class="row" data-kind="recent" data-id="${esc(r.id)}" title="${esc(r.title)}">
    ${dotHtml('none')}
    <div class="main"><div class="title">${hl(r.title)}</div>
    <div class="sub">${fresh ? 'active elsewhere · ' : ''}${hl(shortDir(r.cwd))} · ${ago(r.lastActivityAt)}</div></div>
  </li>`;
}

// ---------- terminals ----------
function ensureTerm(id) {
  if (terms.has(id)) return terms.get(id);
  const el = document.createElement('div');
  el.className = 'term';
  el.dataset.id = id;
  $('#terminals').appendChild(el);
  const cfg = S.data.config.terminal || {};
  const term = new Terminal({
    fontFamily: cfg.fontFamily || 'Menlo, monospace',
    fontSize: cfg.fontSize || 13,
    cursorBlink: true,
    allowProposedApi: true,
    scrollback: 10000,
    theme: THEME,
    macOptionClickForcesSelection: true,
    macOptionIsMeta: cfg.optionIsMeta === true,
    // OSC 8 hyperlinks (Claude's markdown links), including file:// ones.
    linkHandler: { activate: (_e, uri) => api.invoke('open:external', uri), allowNonHttpProtocols: true },
  });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  term.loadAddon(new WebLinksAddon.WebLinksAddon((_e, uri) => api.invoke('open:external', uri)));
  term.loadAddon(new Unicode11Addon.Unicode11Addon());
  term.unicode.activeVersion = '11';
  term.open(el);
  const entry = { term, fit, el, lastSeq: 0, ready: false, queue: [], replaying: false };
  terms.set(id, entry);

  term.onData(d => { if (!entry.replaying) api.send('session:write', id, d); });
  term.onBinary(d => { if (!entry.replaying) api.send('session:write', id, d); });
  term.attachCustomKeyEventHandler(ev => {
    if (ev.type !== 'keydown') return !appOwnsKey(ev);
    // Claude Code sends no hook when a turn is interrupted; tell Stroll so the dot settles.
    if (ev.key === 'Escape') api.send('session:interrupt', id);
    // Shift+Enter → newline in Claude Code's prompt (same sequence /terminal-setup configures).
    if (ev.key === 'Enter' && ev.shiftKey && !ev.metaKey && !ev.ctrlKey && !ev.altKey) { ev.preventDefault(); api.send('session:write', id, '\x1b\r'); return false; }
    if (appOwnsKey(ev) && ev.key.toLowerCase() === 'c' && term.hasSelection()) { navigator.clipboard.writeText(term.getSelection()); return false; }
    // App shortcuts belong to the app and the menu. ⌘V (Ctrl+Shift+V on Linux) still pastes:
    // the browser's paste reaches the terminal. Plain Ctrl+V goes to Claude Code (image paste).
    return !appOwnsKey(ev);
  });
  loadBuffer(id);
  return entry;
}

function loadBuffer(id) {
  const e = terms.get(id);
  e.ready = false;
  api.invoke('session:buffer', id).then(({ data, seq, modes }) => {
    // While replaying, xterm answers the old terminal queries in the history (cursor reports,
    // colours); those answers must not be typed into the live session. `modes` re-applies
    // terminal modes (bracketed paste, focus) whose setup scrolled out of the buffer.
    e.replaying = true;
    e.term.write(`${data || ''}${modes || ''}`, () => {
      e.replaying = false;
      e.lastSeq = seq;
      e.ready = true;
      for (const [s, d] of e.queue) if (s > e.lastSeq) { e.term.write(d); e.lastSeq = s; }
      e.queue = [];
    });
  });
}

// A resumed session is a new process whose output sequence restarts at 1; queue its output
// until loadBuffer() has replayed what the main process already holds.
function resetTerm(id) {
  const e = terms.get(id);
  if (!e) return;
  e.term.reset();
  e.lastSeq = 0;
  e.ready = false;
  e.queue = [];
}

function fitVisible() {
  if (S.view.type !== 'session') return;
  const e = terms.get(S.view.id);
  if (!e || !e.el.classList.contains('visible')) return;
  try {
    e.fit.fit();
    api.send('session:resize', S.view.id, e.term.cols, e.term.rows);
  } catch (_) { /* not laid out yet */ }
}

api.on('session:data', (id, seq, data) => {
  const e = terms.get(id);
  if (!e) return; // replayed from the main-process buffer when first shown
  if (!e.ready) { e.queue.push([seq, data]); return; }
  if (seq <= e.lastSeq) return;
  e.term.write(data);
  e.lastSeq = seq;
});
api.on('session:exit', id => { if (S.view.type === 'session' && S.view.id === id) renderMain(); });

// ---------- main views ----------
// With the journey in the middle, opening anything shows it beside the map; `reveal: false` is
// for falling back to Home when what was open has gone, which leaves the map as it was.
function navigate(view, { reveal = true } = {}) {
  MdEditor.close();
  S.view = view;
  api.send('ui:focus', view);
  renderSidebar();
  renderMain();
  if (reveal && layout().stage === 'map' && !consoleShown) { consoleShown = true; applyLayout(); } else renderDock();
}

// A view can be opened for something created a moment ago (a new session, a hand-off) before
// the state:changed push arrives; fetch fresh state once before giving up on it.
async function ensureKnown(view) {
  const find = { session, run, todo, workflow, trail }[view.type];
  if (!find || find(view.id)) return true;
  const fresh = await api.invoke('state:get');
  S.data = { ...fresh, config: S.data.config };
  renderSidebar();
  return !!find(view.id);
}

// A header that doesn't fit its column (beside the journey it's narrow) shows its buttons as
// icons, with their words as tooltips; still too tight, it drops the folder and chips. Checked
// after every render and when the column changes width.
function fitHeader() {
  const h = $('#view-header');
  h.classList.remove('compact', 'tight');
  const cramped = () => {
    const t = h.querySelector('.h-title');
    return h.scrollWidth > h.clientWidth + 1 || Boolean(t && t.scrollWidth > t.clientWidth + 1 && t.clientWidth < 140);
  };
  if (!cramped()) return;
  for (const b of h.querySelectorAll('.btn')) if (!b.title) b.title = b.textContent.trim();
  h.classList.add('compact');
  if (cramped()) h.classList.add('tight');
}
new ResizeObserver(() => fitHeader()).observe($('#view-header'));

function renderMain() {
  requestAnimationFrame(fitHeader);
  const v = S.view;
  const find = { session, run, todo, workflow, trail }[v.type];
  if (find && !find(v.id)) {
    ensureKnown(v).then(ok => { if (S.view === v) { if (ok) renderMain(); else navigate({ type: 'home' }, { reveal: false }); } });
    return;
  }
  const header = $('#view-header');
  const panel = $('#panel');
  const termsEl = $('#terminals');
  const showTerm = v.type === 'session';
  termsEl.hidden = !showTerm;
  panel.hidden = showTerm;
  for (const [tid, e] of terms) e.el.classList.toggle('visible', showTerm && tid === v.id);
  termsEl.querySelectorAll('.term-ended').forEach(n => n.remove());
  if (v.type !== 'home') panel.dataset.view = ''; // the overview rebuilds its skeleton on return

  if (v.type === 'session') return renderSession(header, termsEl);
  if (v.type === 'run') return renderRun(header, panel);
  if (v.type === 'todo') return renderTodo(header, panel);
  if (v.type === 'workflow') return renderWorkflow(header, panel);
  if (v.type === 'trail') return renderTrail(header, panel);
  if (v.type === 'settings') return renderSettings(header, panel);
  return renderHome(header, panel);
}

function headerChips(todoIds) {
  return (todoIds || []).map(todo).filter(Boolean)
    .map(t => `<span class="chip" data-goto-todo="${esc(t.id)}" title="Open to-do: ${esc(t.title)}">${ICON.read}${esc(t.title.slice(0, 40))}</span>`).join('');
}

function renderSession(header, termsEl) {
  const s = session(S.view.id);
  if (!s) return navigate({ type: 'home' });
  header.dataset.trail = sessionHeaderKey(s);
  header.innerHTML = `
    <span class="h-title" id="session-title" contenteditable="true" spellcheck="false" title="Click to rename">${esc(s.title || 'Untitled session')}</span>
    ${sessionPill(s)}
    <span class="h-path" title="${esc(s.cwd || '')}">${ICON.folder}${esc(shortDir(s.cwd))}</span>
    ${trailChip(s.trailId)}
    ${headerChips(s.todoIds)}
    <span class="spacer"></span>
    ${s.live ? `<button class="btn ghost" data-act="mark-unread" title="Show the blue dot again so you come back to it">${ICON.unread}Mark unread</button>` : ''}
    <button class="btn ghost" data-act="session-trail" title="${s.trailId ? 'Move it to another trail' : 'Put it on a trail: its sessions share the trail’s notes'}">${ICON.trail}${s.trailId ? 'Trail' : 'Add to trail'}</button>
    <button class="btn ghost" data-act="link-todo">${ICON.link}Link to-do</button>
    ${s.live
    ? `<button class="btn danger" data-act="kill-session">${ICON.stop}End session</button>`
    : `<button class="btn primary" data-act="resume-session">${ICON.resume}Resume</button><button class="btn danger" data-act="forget-session">${ICON.trash}Remove</button>`}
  `;
  const titleEl = $('#session-title');
  titleEl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); titleEl.blur(); } });
  titleEl.addEventListener('blur', () => {
    const t = titleEl.textContent.trim();
    if (t && t !== s.title) api.invoke('session:rename', s.id, t);
  });

  if (s.live || terms.has(s.id)) {
    const e = ensureTerm(s.id);
    e.el.classList.add('visible');
    requestAnimationFrame(() => { fitVisible(); if (s.live) e.term.focus(); });
  }
  if (!s.live) {
    const bar = document.createElement('div');
    bar.className = 'term-ended';
    bar.innerHTML = `This session is closed. <button class="btn primary" data-act="resume-session">${ICON.resume}Resume it here</button>`;
    termsEl.appendChild(bar);
  }
}

const STATE_TITLE = { working: 'Working', waiting: 'Needs you', idle: 'Your turn', starting: 'Starting', closed: 'Closed' };
function sessionPill(s) {
  const st = sessionState(s);
  const dot = sessionDot(s);
  const bg = s.live && s.background?.length;
  const label = dot === 'bg' ? `Running ${bgSummary(s)}` : STATE_TITLE[st] || st;
  return `<span class="pill ${dot === 'none' ? 'neutral' : dot}" id="session-pill"${bg ? ` title="${esc(bgDetail(s))}"` : ''}><i></i>${esc(label)}</span>`;
}

// The header is rebuilt when the session's trail or to-dos change (from a picker or the MCP tools).
const sessionHeaderKey = s => `${s.trailId || ''}:${trail(s.trailId)?.title || ''}:${(s.todoIds || []).join(',')}`;
function updateSessionHeader() {
  const s = session(S.view.id);
  if (!s) return;
  if ($('#view-header').dataset.trail !== sessionHeaderKey(s)) { renderMain(); return; }
  const pill = $('#session-pill');
  const fresh = sessionPill(s);
  if (pill && pill.outerHTML !== fresh) pill.outerHTML = fresh;
  const liveBtns = !!$('#view-header [data-act="kill-session"]');
  if (liveBtns !== !!s.live) renderMain();
}

const runHeaderKey = r => `${r.status}:${runDot(r)}:${r.allowAll ? 'all' : ''}`;
const ALLOW_ALL_HELP = 'No prompts: it runs scripts, fetches and other tools without asking. Edits, pushes, PRs and sending messages stay blocked, but a script it runs can do anything you can.';

async function renderRun(header, panel) {
  const r = run(S.view.id);
  if (!r) return navigate({ type: 'home' });
  const tone = { running: 'working', failed: 'failed', interrupted: 'failed' }[r.status] || (r.status === 'ready' && r.unseen ? 'idle' : 'neutral');
  header.dataset.status = runHeaderKey(r);
  header.innerHTML = `
    <span class="h-title">${esc(r.title)}</span>
    <span class="pill ${tone}"><i></i>${esc((RUN_LABEL[r.status] || r.status).replace(/^./, c => c.toUpperCase()))}</span>
    <span class="h-meta" id="run-meta"></span>
    ${headerChips(r.todoIds)}
    <span class="spacer"></span>
    ${r.status === 'running' && r.allowAll ? `<span class="pill waiting" title="${esc(ALLOW_ALL_HELP)}"><i></i>Allowing all</span><button class="btn ghost" data-act="run-ask-again">Ask me again</button>` : ''}
    ${r.status === 'running' ? `<button class="btn danger" data-act="cancel-run">${ICON.stop}Cancel</button>` : ''}
    ${r.status !== 'running' ? `<button class="btn primary" data-act="open-run">${ICON.terminal}Continue in a session</button>` : ''}
    ${r.status === 'ready' || r.status === 'failed' ? `<button class="btn ghost" data-act="reviewed-run">${ICON.read}Mark reviewed</button>` : ''}
    ${r.status !== 'running' ? `<button class="btn danger" data-act="forget-run">${ICON.trash}Remove</button>` : ''}
  `;
  updateRunMeta();
  panel.innerHTML = `<div class="run-view">
    <details class="run-prompt-wrap"><summary>Prompt</summary><div class="run-prompt md-view">${MdEditor.render(r.prompt)}</div></details>
    <div id="run-approval"></div>
    <div class="events" id="run-events"></div>
    <div id="run-result"></div>
  </div>`;
  const events = await api.invoke('run:events', r.id);
  if (S.view.type !== 'run' || S.view.id !== r.id) return;
  // The final assistant message is the result; show it once, in the result card.
  const resultText = (run(r.id)?.result || '').trim();
  renderRunApproval();
  $('#run-events').innerHTML = events.filter(e => e.kind !== 'result' && !(e.kind === 'text' && resultText && e.text.trim() === resultText)).map(eventHtml).join('');
  renderRunResult();
  panel.scrollTop = panel.scrollHeight;
}

function updateRunMeta() {
  const r = run(S.view.id);
  const meta = $('#run-meta');
  if (!r || !meta) return;
  const bits = [shortDir(r.cwd), `started ${agoText(r.startedAt)}`];
  if (r.durationMs) bits.push(fmtDuration(r.durationMs));
  if (r.costUsd != null) bits.push(`$${r.costUsd.toFixed(2)}`);
  if (r.writeDirs?.length) bits.push(`may write in ${r.writeDirs.map(shortDir).join(', ')}`);
  meta.textContent = bits.join(' · ');
}

function renderRunApproval() {
  const r = run(S.view.id);
  const box = $('#run-approval');
  if (!r || !box) return;
  const a = r.pendingApproval;
  if ((box.dataset.id || '') === (a?.id || '')) return;
  box.dataset.id = a?.id || '';
  if (!a) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="approval">
    <div class="ap-head">${ICON.alert}<b>This run needs your OK</b><span class="h-meta">${esc(a.summary)} · asked ${agoText(a.requestedAt)}</span></div>
    <pre class="ap-detail">${esc(a.detail)}</pre>
    ${a.rule
    ? `<label class="ap-rule"><span>"Always allow" adds this rule for future runs</span><input type="text" id="ap-rule" value="${esc(a.rule)}" spellcheck="false"></label>`
    : '<p class="help">Commands with pipes, loops or variables can only be allowed once.</p>'}
    <div class="actions">
      <button class="btn primary" data-act="ap-allow">${ICON.check}Allow once</button>
      ${a.rule ? `<button class="btn" data-act="ap-always">${ICON.read}Always allow</button>` : ''}
      <button class="btn" data-act="ap-all" title="${esc(ALLOW_ALL_HELP)}">Allow all for this run</button>
      <button class="btn danger" data-act="ap-deny">Deny</button>
      <span class="help">No answer in 15 minutes counts as Deny.</span>
    </div>
  </div>`;
}

function renderRunResult() {
  const r = run(S.view.id);
  const box = $('#run-result');
  if (!r || !box) return;
  if (r.status === 'running') { box.innerHTML = `<div class="h-meta">${r.pendingApproval ? 'Paused until you answer above.' : `Working… ${esc(r.lastActivity || '')}`}</div>`; return; }
  const failed = r.status === 'failed' || r.status === 'interrupted' || r.status === 'cancelled';
  const body = r.result || r.error || (r.status === 'interrupted' ? 'Stroll was closed while this run was going.' : 'No result.');
  box.innerHTML = `<div class="result ${failed ? 'failed' : ''}">
    <h4><span>${failed ? esc(RUN_LABEL[r.status] || 'Failed') : 'Result'}</span><button class="btn" data-act="copy-result">Copy</button></h4>
    <div class="md">${lightMarkdown(body)}</div>
    ${r.permissionDenials?.length ? `<div class="denials">Blocked tools (needs you): ${esc([...new Set(r.permissionDenials)].join(', '))}</div>` : ''}
  </div>`;
}

function eventHtml(ev) {
  if (ev.kind === 'text') return `<div class="ev-text">${lightMarkdown(ev.text)}</div>`;
  if (ev.kind === 'tool') return `<div class="ev-tool"><b>${esc(ev.name)}</b> ${esc(ev.detail)}</div>`;
  if (ev.kind === 'tool_error') return `<div class="ev-error">✗ ${esc(ev.text)}</div>`;
  return '';
}

api.on('run:event', (id, ev) => {
  if (S.view.type !== 'run' || S.view.id !== id || ev.kind === 'result') return;
  const list = $('#run-events');
  if (!list) return;
  const panel = $('#panel');
  const atBottom = panel.scrollHeight - panel.scrollTop - panel.clientHeight < 60;
  list.insertAdjacentHTML('beforeend', eventHtml(ev));
  if (atBottom) panel.scrollTop = panel.scrollHeight;
});

function renderTodo(header, panel) {
  const t = todo(S.view.id);
  if (!t) return navigate({ type: 'home' });
  const done = t.status === 'done';
  header.innerHTML = `
    <button class="check ${done ? 'done' : ''}" data-act="toggle-current" title="${done ? 'Reopen' : 'Mark done'}">${ICON.check}</button>
    <span class="h-title">${esc(t.title)}</span>
    <span id="todo-pill">${pillHtml(todoState(t))}</span>
    <span id="todo-starts-pill"></span>
    <span class="h-meta">added ${agoText(t.createdAt)}${done ? ` · done ${agoText(t.doneAt)}` : ''}</span>
    <span id="todo-trail-chip">${trailChip(t.trailId)}</span>
    <span class="spacer"></span>
    ${done ? '' : `<span id="todo-start">${todoStartButtons(t)}</span>`}
    <button class="btn ghost" data-act="toggle-current">${done ? `${ICON.resume}Reopen` : `${ICON.check}Mark done`}</button>
    <button class="btn danger" data-act="delete-current">${ICON.trash}Delete</button>
  `;
  panel.innerHTML = `<div class="todo-view">
    <div class="field"><label>Title</label><input type="text" id="todo-title" value="${esc(t.title)}"></div>
    <div class="field"><label>Notes</label><textarea id="todo-notes" placeholder="Context, links, what done looks like… Type @ to reference a file.">${esc(t.notes)}</textarea>
      <p class="help">Claude gets these with the to-do. Files referenced with <code>@</code> are listed for it to read.</p></div>
    ${done ? '' : `<section class="set-group todo-first"><h3>${ICON.play}First message</h3>
      <div class="field"><textarea id="todo-first" placeholder="What to ask Claude when this starts. Optional: empty opens the session for you to type. Type @ to reference a file.">${esc(t.firstMessage || '')}</textarea></div>
      <div class="field"><label>Start it automatically</label>
        <div class="inline"><input type="datetime-local" id="todo-start-at" value="${toLocalInput(t.startAt)}">
          <button class="btn" data-start-at="60">In 1h</button><button class="btn" data-start-at="tomorrow">Tomorrow 9:00</button><button class="btn ghost" data-start-at="clear">Clear</button></div></div>
      <div class="field"><label>As</label><select id="todo-start-mode">
        <option value="session" ${t.startMode !== 'run' ? 'selected' : ''}>A session, with the first message typed for you</option>
        <option value="run" ${t.startMode === 'run' ? 'selected' : ''}>A background run, with the first message as its instructions</option></select></div>
      <div id="todo-start-allow" ${t.startMode === 'run' ? '' : 'hidden'}>${toggle('todo-start-allow-all', t.startAllowAll, 'Allow everything it asks for', ALLOW_ALL_HELP)}</div>
      <p class="help" id="todo-start-help"></p>
      <div id="todo-start-due"></div>
    </section>`}
    <div class="field"><label>Reminder</label><div class="inline"><input type="datetime-local" id="todo-remind" value="${toLocalInput(t.remindAt)}">
      <button class="btn" data-remind="60">In 1h</button><button class="btn" data-remind="tomorrow">Tomorrow 9:00</button><button class="btn ghost" data-remind="clear">Clear</button></div></div>
    <div class="field"><label>Working directory</label><div class="inline"><input type="text" id="todo-cwd" value="${esc(t.cwd || '')}" placeholder="${esc(trail(t.trailId)?.cwd || S.data.config.defaultCwd)}"><button class="btn" data-act="pick-todo-cwd">Browse…</button></div></div>
    <div class="field"><label>Trail</label><select id="todo-trail"></select>
      <p class="help">Sessions and hand-offs started from this to-do get the trail’s notes too.</p></div>
    <div class="field links" id="todo-links"></div>
  </div>`;

  const save = patch => api.invoke('todo:update', t.id, patch);
  // A time that is refused (no working directory, already past) goes back to what is saved.
  const saveStart = patch => api.invoke('todo:setStart', t.id, patch).catch(err => {
    flashError(err);
    if ('startAt' in patch && $('#todo-start-at')) $('#todo-start-at').value = toLocalInput(todo(t.id)?.startAt);
  });
  const cwd = () => $('#todo-cwd')?.value.trim() || trail(todo(t.id)?.trailId)?.cwd || S.data.config.defaultCwd;
  const notesEd = MdEditor.attach($('#todo-notes'), { cwd, rows: 6 });
  const firstEd = $('#todo-first') && MdEditor.attach($('#todo-first'), { cwd, rows: 4 });
  renderTodoLinks();
  $('#todo-title').addEventListener('change', e => { const v = e.target.value.trim(); if (v) save({ title: v }); });
  $('#todo-notes').addEventListener('change', e => save({ notes: e.target.value }));
  $('#todo-cwd').addEventListener('change', e => { save({ cwd: e.target.value.trim() || null }); notesEd.refresh(); firstEd?.refresh(); });
  $('#todo-remind').addEventListener('change', e => save({ remindAt: e.target.value ? new Date(e.target.value).toISOString() : null }));
  $('#todo-trail').addEventListener('change', async e => {
    if (e.target.value !== '__new') return save({ trailId: e.target.value || null });
    const tr = await api.invoke('trail:add', { title: t.title, cwd: t.cwd, todoId: t.id });
    e.target.blur();
    e.target.dataset.markup = '';
    renderTodoLinks();
    return flash(`Started the trail “${tr.title}”. Open it to write its notes.`, { type: 'trail', id: tr.id }, { ms: 6000 });
  });
  if (!firstEd) return;
  $('#todo-first').addEventListener('change', e => saveStart({ firstMessage: e.target.value }));
  $('#todo-start-at').addEventListener('change', e => saveStart({ startAt: e.target.value ? new Date(e.target.value).toISOString() : null }));
  $('#todo-start-mode').addEventListener('change', e => { $('#todo-start-allow').hidden = e.target.value !== 'run'; saveStart({ startMode: e.target.value }); });
  $('#todo-start-allow-all').addEventListener('change', e => saveStart({ startAllowAll: e.target.checked }));
}

// The scheduled start's state in the to-do view: when it fires, or that it was missed.
function renderTodoStart(t) {
  const help = $('#todo-start-help');
  const pill = $('#todo-starts-pill');
  if (pill) {
    const markup = t.startAt && t.status === 'open' ? `<span class="pill active" title="${t.startMode === 'run' ? 'Hands off to a background run' : 'Opens a session'}"><i></i>Starts ${esc(slotText(t.startAt))}</span>` : '';
    if (pill.innerHTML !== markup) pill.innerHTML = markup;
  }
  if (!help) return;
  const startInput = $('#todo-start-at');
  if (startInput && document.activeElement !== startInput && startInput.value !== toLocalInput(t.startAt)) startInput.value = toLocalInput(t.startAt);
  const dir = t.cwd || trail(t.trailId)?.cwd;
  const how = t.startMode === 'run'
    ? 'The background run only reads and drafts, and asks you before anything else.'
    : 'The session opens as if you had pressed Start, with your usual Claude Code permissions and nobody watching it.';
  help.textContent = t.startAt
    ? `Starts ${slotText(t.startAt)} in ${shortDir(dir) || 'its working directory'}${t.firstMessage?.trim() ? '' : ', with no first message'}. ${how} It fires only while Stroll is open and the computer awake: a missed time is reported, never run late. Starting it yourself first cancels it.`
    : `Pick a time to have Stroll start it for you, with the first message above. ${dir ? how : 'It needs a working directory below first: a start on its own never guesses the folder.'}`;
  const box = $('#todo-start-due');
  const markup = !(t.startMissed || t.startError) ? '' : `<div class="approval">
    <div class="ap-head">${ICON.bell}<b>${t.startError ? "It couldn't start" : 'Missed while Stroll was closed or the computer asleep'}</b><span class="h-meta">set for ${esc(slotText(t.startMissed))}</span></div>
    ${t.startError ? `<p class="help">${esc(t.startError)}</p>` : ''}
    <div class="actions"><button class="btn primary" data-act="todo-start-now">${ICON.play}Start now</button><button class="btn ghost" data-act="todo-start-dismiss">Dismiss</button></div></div>`;
  if (box.dataset.markup !== markup) { box.innerHTML = markup; box.dataset.markup = markup; }
}

// With work already going, "Go to" leads and starting another session is the secondary choice.
function todoStartButtons(t) {
  const work = activeWork(t);
  return `${work ? `<button class="btn primary" data-act="goto-work-current">${workIcon(work)}Go to ${work.type === 'session' ? 'session' : 'run'}</button>` : ''}`
    + `<button class="btn ${work ? '' : 'primary'}" data-act="start-current">${ICON.play}${work ? 'New session' : 'Start session'}</button>`
    + `<button class="btn" data-act="handoff-current">${ICON.handoff}Hand off</button>`;
}

function renderTodoLinks() {
  const t = todo(S.view.id);
  const box = $('#todo-links');
  if (!t || !box) return;
  const pill = $('#todo-pill');
  const pillMarkup = pillHtml(todoState(t));
  if (pill && pill.innerHTML !== pillMarkup) pill.innerHTML = pillMarkup;
  renderTodoStart(t);
  const start = $('#todo-start');
  const startMarkup = start && todoStartButtons(t);
  if (start && start.dataset.markup !== startMarkup) { start.innerHTML = startMarkup; start.dataset.markup = startMarkup; }
  const chip = $('#todo-trail-chip');
  const chipMarkup = trailChip(t.trailId);
  if (chip && chip.innerHTML !== chipMarkup) chip.innerHTML = chipMarkup;
  const sel = $('#todo-trail');
  const options = `${trailOptions(t.trailId)}<option value="__new">New trail from this to-do…</option>`;
  if (sel && document.activeElement !== sel && sel.dataset.markup !== options) { sel.innerHTML = options; sel.dataset.markup = options; }
  const sess = t.sessionIds.map(session).filter(Boolean);
  const runs = t.runIds.map(run).filter(Boolean);
  if (!box.querySelector('ul')) box.innerHTML = '<label>Linked work</label><ul class="list"></ul>';
  patchList(box.querySelector('ul'), sess.length + runs.length === 0
    ? '<li class="empty" style="padding-left:0">None yet. Start a session or hand it off.</li>'
    : `${sess.map(sessionRow).join('')}${runs.map(runRow).join('')}`);
}

// ---------- trail view ----------
const longNotesWords = () => Number(S.data.config.trails?.condenseAtWords) || 800;
const MIN_CONDENSE_WORDS = 50; // shorter notes have nothing to condense
const UNDO_CONDENSE_MS = 7 * 24 * 60 * 60 * 1000;
const wordCount = text => (String(text || '').match(/\S+/g) || []).length;
const TRAIL_PILL = { waiting: 'Needs you', idle: 'Your turn', working: 'Working', bg: 'Running in the background' };

function renderTrail(header, panel) {
  const tr = trail(S.view.id);
  if (!tr) return navigate({ type: 'home' });
  const archived = tr.status === 'archived';
  header.dataset.status = tr.status;
  header.innerHTML = `
    <span class="h-title" id="trail-h-title">${esc(tr.title)}</span>
    <span id="trail-pill"></span>
    <span class="h-path" id="trail-path"></span>
    <span class="spacer"></span>
    <span id="trail-start" class="contents"></span>
    <button class="btn" data-act="trail-handoff">${ICON.handoff}Hand off</button>
    <button class="btn ghost" data-act="trail-archive">${archived ? `${ICON.resume}Unarchive` : `${ICON.archive}Archive`}</button>
    <button class="btn danger" data-act="trail-delete">${ICON.trash}Delete</button>`;
  panel.innerHTML = `<div class="todo-view trail-view">
    <div id="trail-suggestions"></div>
    <div id="trail-condensed"></div>
    <div class="field"><div class="label-row"><label>Notes <span class="hint">shared context: every session on this trail starts with them</span></label><span class="spacer"></span><span id="trail-condense" class="contents"></span></div>
      <textarea id="trail-notes" spellcheck="false" placeholder="What every session on this trail should know: the goal, the repos and folders, the ticket or epic, decisions made and why, gotchas, who owns what. Type @ to reference a file.">${esc(tr.notes)}</textarea>
      <p class="help" id="trail-notes-help"></p></div>
    <div class="field"><label>Title</label><input type="text" id="trail-title" value="${esc(tr.title)}"></div>
    <div class="field"><label>Working directory</label><div class="inline"><input type="text" id="trail-cwd" value="${esc(tr.cwd || '')}" placeholder="${esc(S.data.config.defaultCwd)}"><button class="btn" data-act="pick-trail-cwd">Browse…</button></div>
      <p class="help">Where its sessions and hand-offs start, unless a to-do has a folder of its own.</p></div>
    <div class="field links"><label>To-dos</label><ul class="list" id="trail-todos"></ul>
      <form id="trail-add-todo" class="inline-add" autocomplete="off">${ICON.plus}<input placeholder="Add a to-do to this trail" spellcheck="false"></form></div>
    <div class="field links"><label>Workflows <span class="hint">what they start goes on this trail, with its notes</span></label><ul class="list" id="trail-workflows"></ul>
      <select id="trail-add-workflow" aria-label="Connect a workflow to this trail"></select></div>
    <div class="field links"><label>Sessions</label><ul class="list" id="trail-sessions"></ul></div>
    <div class="field links" id="trail-runs-field"><label>Background runs</label><ul class="list" id="trail-runs"></ul></div>
  </div>`;

  const notes = $('#trail-notes');
  notes.dataset.base = tr.notes;
  const notesEd = MdEditor.attach(notes, { cwd: () => $('#trail-cwd')?.value.trim() || S.data.config.defaultCwd, rows: 11 });
  const notesHelp = () => {
    const n = wordCount(notes.value);
    $('#trail-notes-help').innerHTML = `${n ? `${n.toLocaleString()} word${n === 1 ? '' : 's'}. ` : ''}Sessions on this trail suggest additions as they learn things; you accept them above. Ask Claude to “add this to the trail” to write one right away.`
      + (n > longNotesWords() ? ' <span class="warn">Long notes take up context in every session: condense them, or trim them by hand.</span>' : '');
  };
  notes.addEventListener('input', notesHelp);
  // Lines a session added while this was being edited are kept: they're appended after the edit.
  notes.addEventListener('change', () => {
    const cur = trail(tr.id)?.notes ?? '';
    const base = notes.dataset.base;
    let value = notes.value;
    if (cur !== base && cur.startsWith(base)) value = `${value.replace(/\s+$/, '')}\n${cur.slice(base.length).replace(/^\s+/, '')}`;
    notes.dataset.base = value;
    if (value !== notes.value) { notes.value = value; notesEd.refresh(); }
    api.invoke('trail:update', tr.id, { notes: value });
  });
  notesHelp();
  const save = patch => api.invoke('trail:update', tr.id, patch);
  $('#trail-title').addEventListener('change', e => { const v = e.target.value.trim(); if (v) save({ title: v }); });
  $('#trail-cwd').addEventListener('change', e => { save({ cwd: e.target.value.trim() || null }); notesEd.refresh(); });
  $('#trail-add-todo').addEventListener('submit', async e => {
    e.preventDefault();
    const input = e.target.querySelector('input');
    const title = input.value.trim();
    if (!title) return;
    input.value = '';
    await api.invoke('todo:add', { title, trailId: tr.id });
  });
  // Connects a workflow that exists (moving it here if it was on another trail), or a new one.
  $('#trail-add-workflow').addEventListener('change', async e => {
    const pick = e.target.value;
    e.target.value = '';
    e.target.blur();
    if (pick === '__new') {
      const cwd = trail(tr.id)?.cwd;
      const w = await api.invoke('workflow:add', { trailId: tr.id, ...(cwd ? { cwd } : {}) });
      navigate({ type: 'workflow', id: w.id });
      setTimeout(() => { $('#wf-name')?.focus(); $('#wf-name')?.select(); }, 100);
    } else if (pick) {
      await api.invoke('workflow:update', pick, { trailId: tr.id });
      flash(`“${workflow(pick)?.name}” is on this trail now`, null, { ms: 2500 });
    }
  });
  renderTrailLive();
}

// A shorter version of the notes that Claude drafted, for the user to edit and take or dismiss.
// `stale`: the notes changed under it (other than by lines added at the end), so it no longer fits.
function condensedHtml(c, text, stale) {
  const rows = text.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 110)), 1);
  return `<div class="suggestions">
    <div class="ap-head">${ICON.condense}<b>Shorter notes to review</b><span class="h-meta">${c.fromWords.toLocaleString()} → ${c.toWords.toLocaleString()} words · ${c.auto ? 'drafted because the notes got long' : `drafted ${agoText(c.finishedAt)}`}</span></div>
    <div class="sugg"><textarea rows="${Math.min(18, Math.max(5, rows))}" spellcheck="false">${esc(text)}</textarea>
      <div class="sugg-foot"><span class="h-meta">${stale ? '<span class="warn">The notes changed since this was drafted.</span>' : 'Edit it if you like. It replaces the notes below; lines added since are kept.'}</span><span class="spacer"></span>
        ${stale ? `<button class="btn sm primary" data-act="condense-start">${ICON.condense}Condense again</button>` : `<button class="btn sm primary" data-act="condense-apply">${ICON.check}Replace notes</button>`}<button class="btn sm ghost" data-act="condense-dismiss">Dismiss</button></div></div>
  </div>`;
}
const condenseFailedHtml = c => `<div class="suggestions">
    <div class="ap-head">${ICON.alert}<b>The notes weren’t condensed</b><span class="h-meta">${esc(c.error)}</span></div>
    <div class="sugg-foot"><span class="spacer"></span><button class="btn sm" data-act="condense-start">${ICON.resume}Try again</button><button class="btn sm ghost" data-act="condense-dismiss">Dismiss</button></div>
  </div>`;

// The parts of the trail view that follow state pushes. Text being edited (the notes, a
// suggestion, a condensed draft) is never replaced under the cursor.
function renderTrailLive() {
  const tr = trail(S.view.id);
  if (!tr || !$('#trail-notes')) return;
  const setHtml = (el, markup) => { if (el && el.dataset.markup !== markup) { el.innerHTML = markup; el.dataset.markup = markup; } };
  if ($('#view-header').dataset.status !== tr.status) { renderMain(); return; }
  $('#trail-h-title').textContent = tr.title;
  const dot = trailDot(tr);
  setHtml($('#trail-pill'), dot !== 'none' ? `<span class="pill ${dot}"><i></i>${TRAIL_PILL[dot]}</span>`
    : tr.status === 'archived' ? '<span class="pill neutral"><i></i>Archived</span>' : '');
  setHtml($('#trail-path'), `${ICON.folder}${esc(shortDir(tr.cwd || S.data.config.defaultCwd))}`);
  const work = trailWork(tr);
  setHtml($('#trail-start'), `${work ? `<button class="btn primary" data-act="trail-goto-work">${workIcon(work)}Go to ${work.type === 'session' ? 'session' : 'run'}</button>` : ''}`
    + `<button class="btn ${work ? '' : 'primary'}" data-act="trail-start-current">${ICON.play}New session</button>`);

  const notes = $('#trail-notes');
  if (document.activeElement !== notes && notes.value === notes.dataset.base && tr.notes !== notes.dataset.base) {
    notes.value = tr.notes;
    notes.dataset.base = tr.notes;
    notes.dispatchEvent(new Event('input'));
  }

  // Condense: offered once there's something to shorten and no draft is waiting.
  const c = tr.condense;
  const undo = tr.previousNotes && Date.now() - new Date(tr.previousNotes.at).getTime() < UNDO_CONDENSE_MS;
  setHtml($('#trail-condense'),
    (undo ? `<button class="btn sm ghost" data-act="condense-undo" title="Put back the notes from before they were condensed">${ICON.resume}Undo condense</button>` : '')
    + (c?.status === 'running' ? `<button class="btn sm" disabled>${ICON.condense}Condensing…</button>`
      : !c && wordCount(tr.notes) >= MIN_CONDENSE_WORDS ? `<button class="btn sm" data-act="condense-start" title="Claude drafts a shorter version of these notes for you to review">${ICON.condense}Condense</button>` : ''));

  // The condensed draft: rebuilt only when it changes, keeping the user's edits to it.
  const cbox = $('#trail-condensed');
  const stale = c?.status === 'ready' && !tr.notes.startsWith(c.base.replace(/\s+$/, ''));
  const ckey = c && c.status !== 'running' ? `${c.startedAt}:${c.status}:${stale}` : '';
  if (cbox.dataset.key !== ckey) {
    const edited = c && cbox.dataset.draft === c.startedAt ? cbox.querySelector('textarea')?.value : null;
    cbox.dataset.key = ckey;
    cbox.dataset.draft = c?.startedAt || '';
    cbox.innerHTML = !ckey ? '' : c.status === 'failed' ? condenseFailedHtml(c) : condensedHtml(c, edited ?? c.text, stale);
  }

  // Suggestions: rebuilt only when the set changes, keeping any edits in progress. One that
  // replaces lines of the notes shows them, for as long as they're still there.
  const box = $('#trail-suggestions');
  const sugs = tr.suggestions || [];
  const swaps = x => Boolean(x.replaces && tr.notes.includes(x.replaces));
  const key = sugs.map(x => `${x.id}${swaps(x) ? '>' : ''}`).join(',');
  if (box.dataset.key !== key) {
    const edits = new Map([...box.querySelectorAll('[data-sugg]')].map(el => [el.dataset.sugg, el.querySelector('textarea').value]));
    box.dataset.key = key;
    box.innerHTML = !sugs.length ? '' : `<div class="suggestions">
      <div class="ap-head">${ICON.note}<b>Suggested for the notes</b><span class="h-meta">by sessions on this trail · edit before adding if you like</span></div>
      ${sugs.map(x => `<div class="sugg" data-sugg="${esc(x.id)}"${swaps(x) ? ' data-swap' : ''}>
        ${x.replaces ? `<div class="sugg-old">${swaps(x) ? 'Takes the place of' : 'The line it was to replace is gone from the notes, so this adds one. It was'}: <del>${esc(x.replaces)}</del></div>` : ''}
        <textarea rows="${Math.min(6, Math.max(1, Math.ceil(x.text.length / 110)))}" spellcheck="false">${esc(edits.get(x.id) ?? x.text)}</textarea>
        <div class="sugg-foot"><span class="h-meta">${x.sessionTitle ? `From “${esc(x.sessionTitle)}” · ` : ''}${agoText(x.createdAt)}</span><span class="spacer"></span>
          <button class="btn sm primary" data-act="sug-accept">${ICON.check}${swaps(x) ? 'Replace in notes' : 'Add to notes'}</button><button class="btn sm ghost" data-act="sug-dismiss">Dismiss</button></div>
      </div>`).join('')}
    </div>`;
  }

  const todos = trailTodos(tr);
  const open = todos.filter(t => t.status === 'open').sort(byOrder);
  const done = todos.filter(t => t.status === 'done').sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '')).slice(0, 8);
  patchList($('#trail-todos'), [...open, ...done].map(todoRow).join('') || '<li class="empty" style="padding-left:0">No to-dos on this trail yet.</li>');
  patchList($('#trail-workflows'), trailWorkflows(tr).map(workflowRow).join(''));
  const addWf = $('#trail-add-workflow');
  const others = (S.data.workflows || []).filter(w => w.trailId !== tr.id);
  const addWfOptions = `<option value="">Connect a workflow…</option>${others.map(w => `<option value="${esc(w.id)}">${esc(w.name)}${trail(w.trailId) ? ` (now on “${esc(trail(w.trailId).title)}”)` : ''}</option>`).join('')}<option value="__new">New workflow on this trail…</option>`;
  if (document.activeElement !== addWf && addWf.dataset.markup !== addWfOptions) { addWf.innerHTML = addWfOptions; addWf.dataset.markup = addWfOptions; }
  const sess = trailSessions(tr).sort((a, b) => (b.live - a.live) || byLastTurn(a, b));
  patchList($('#trail-sessions'), sess.slice(0, 15).map(sessionRow).join('')
    + (sess.length > 15 ? `<li class="empty" style="padding-left:0">and ${sess.length - 15} older</li>` : '')
    || '<li class="empty" style="padding-left:0">None yet. Start one, or add a session to this trail from its header.</li>');
  const runs = trailRuns(tr).sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''));
  $('#trail-runs-field').hidden = !runs.length;
  patchList($('#trail-runs'), runs.slice(0, 10).map(runRow).join(''));
}

// The Overview. Sessions on the left: what was open when Stroll quit (to resume), what needs you,
// every open session by trail, Claude Code running elsewhere, recently closed work to pick up.
// The rest on the right: what's coming up, background runs at work, to-dos, open sessions idle
// for a day. Narrow, one column in that order. Cards with nothing to show are hidden, except
// Needs you, Open sessions and To-dos.
function renderHome(header, panel) {
  const d = S.data;
  const live = d.sessions.filter(s => s.live);
  const restorable = d.sessions.filter(s => !s.live && s.restorable);
  const pickup = pickupSessions(d);
  const idle = live.filter(idleForADay).sort((a, b) => lastTurn(a).localeCompare(lastTurn(b)));
  const coming = upcoming(d);
  const n = needsYou(d);
  const needs = [
    ...n.waiting.map(sessionRow),
    ...n.runs.map(runRow),
    ...n.reminders.map(todoRow),
    ...n.starts.map(todoRow),
    ...n.workflows.map(workflowRow),
    ...n.yourTurn.map(sessionRow),
  ];
  // A run waiting for an OK is under Needs you.
  const running = d.runs.filter(r => r.status === 'running' && !r.pendingApproval).sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''));
  const open = d.todos.filter(t => t.status === 'open').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  // Built once per visit; later state pushes only patch the counts and lists.
  if (panel.dataset.view !== 'home') {
    header.innerHTML = `<span class="h-title">Overview</span><span class="spacer"></span><button class="btn primary" data-act="new-session">${ICON.plus}New session</button>`;
    const card = (cls, icon, title, id, extra = '') => `<div class="card ${cls}" id="${id}-card"><h3><span class="card-icon">${ICON[icon]}</span>${title}<span class="count" id="${id}-n"></span>${extra}</h3><ul class="list" id="${id}"></ul></div>`;
    panel.innerHTML = `
      <div class="overview-head"><h1>${greeting()}</h1><span class="h-meta" id="ov-meta"></span></div>
      <div class="ov-wrap"><div class="overview">
        <div class="ov-col">
          ${card('resume', 'resume', 'Open when Stroll quit', 'ov-resume', `<span class="card-actions"><button class="btn sm primary" data-act="restore-all">Resume all</button><button class="btn sm ghost" data-act="restore-dismiss" title="Leave them closed. They stay under Closed in the menu.">Dismiss</button></span>`)}
          ${card('needs', 'bell', 'Needs you', 'ov-needs')}
          ${card('open', 'terminal', 'Open sessions', 'ov-open')}
          ${card('elsewhere quiet', 'monitor', 'Running elsewhere', 'ov-elsewhere')}
          ${card('pickup quiet', 'resume', 'Pick up again', 'ov-pickup')}
        </div>
        <div class="ov-col">
          ${card('coming', 'clock', 'Coming up', 'ov-coming')}
          ${card('runs', 'activity', 'Background runs', 'ov-runs')}
          ${card('todos', 'list', 'To-dos', 'ov-todos')}
          ${card('idle quiet', 'moon', 'Idle for a day', 'ov-idle', '<span class="card-actions"><button class="btn sm ghost" data-act="close-idle-all" title="They stay under Closed, to resume">Close all</button></span>')}
        </div>
      </div></div>`;
    panel.dataset.view = 'home';
    refreshElsewhere();
  }
  const empty = text => `<li class="empty">${text}</li>`;
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  $('#ov-meta').textContent = [today, plural(live.length, 'open session'), restorable.length && `${restorable.length} to resume`,
    plural(d.runs.filter(r => r.status === 'running').length, 'background run'), plural(open.length, 'open to-do')].filter(Boolean).join(' · ');

  $('#ov-resume-card').hidden = !restorable.length;
  $('#ov-resume-n').textContent = restorable.length || '';
  patchList($('#ov-resume'), sessionsByTrail(restorable, resumeRow, `<button class="icon-btn" data-act="resume-trail" title="Resume this trail’s sessions">${ICON.resume}</button>`));

  $('#ov-needs-n').textContent = needs.length || '';
  patchList($('#ov-needs'), needs.join('') || empty('All clear.'));

  $('#ov-open-n').textContent = live.length || '';
  patchList($('#ov-open'), sessionsByTrail(live, sessionRow, `<button class="icon-btn" data-act="trail-start" title="New session on this trail">${ICON.play}</button>`)
    || empty(restorable.length ? 'None yet. Resume the ones from before, above.' : 'None open.'));

  // Hidden while empty.
  const fill = (id, rows) => {
    $(`#${id}-card`).hidden = !rows.length;
    $(`#${id}-n`).textContent = rows.length || '';
    patchList($(`#${id}`), rows.join(''));
  };
  fill('ov-elsewhere', (S.elsewhere || []).map(elsewhereRow));
  fill('ov-pickup', pickup.map(pickupRow));
  fill('ov-coming', coming.map(upcomingRow));
  fill('ov-runs', running.map(runRow));
  fill('ov-idle', idle.map(idleRow));
  $('#ov-idle-card .card-actions').hidden = idle.length < 2;

  $('#ov-todos-n').textContent = open.length || '';
  patchList($('#ov-todos'), open.map(todoRow).join('') || empty('Nothing open.'));
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 19 ? 'Good afternoon' : 'Good evening';
}

// ---------- modals ----------
// onGone: called once the modal goes, however it goes (closed, a click outside it, or another
// modal in its place).
let modalGone = null;
function modal(html, onMount, onGone) {
  const root = $('#modal-root');
  const before = modalGone;
  modalGone = null;
  before?.();
  root.innerHTML = `<div class="backdrop"><div class="modal">${html}</div></div>`;
  modalGone = onGone || null;
  const close = () => {
    MdEditor.close();
    root.innerHTML = '';
    const gone = modalGone;
    modalGone = null;
    gone?.();
    if (S.view.type === 'session') terms.get(S.view.id)?.term.focus();
  };
  root.querySelector('.backdrop').addEventListener('mousedown', e => { if (e.target.classList.contains('backdrop')) close(); });
  onMount(root.querySelector('.modal'), close);
}

function dirField(initial) {
  const dirs = S.data.recentDirs.slice(0, 8);
  return `<div class="field"><label>Working directory</label>
    <div class="inline"><input type="text" name="cwd" value="${esc(initial)}"><button type="button" class="btn" data-pick-dir>Browse…</button></div>
    ${dirs.length ? `<div class="dir-chips">${dirs.map(d => `<span class="chip" data-dir="${esc(d)}">${esc(shortDir(d))}</span>`).join('')}</div>` : ''}</div>`;
}

function wireDirField(m) {
  const input = m.querySelector('input[name=cwd]');
  const set = v => { input.value = v; input.dispatchEvent(new Event('change')); };
  m.querySelectorAll('[data-dir]').forEach(c => c.addEventListener('click', () => set(c.dataset.dir)));
  m.querySelector('[data-pick-dir]').addEventListener('click', async () => {
    const d = await api.invoke('dialog:pickDir', input.value);
    if (d) set(d);
  });
  return input;
}

// The trail picker of the start and hand-off dialogs; picking a trail moves the folder to the
// trail's, unless it was changed by hand.
function trailField(selected) {
  if (!(S.data.trails || []).length) return '';
  return `<div class="field"><label>Trail</label><select name="trail">${trailOptions(selected)}</select>
    <p class="help">Claude gets the trail’s notes as context.</p></div>`;
}
function wireTrailField(m, cwdInput, todos) {
  const sel = m.querySelector('select[name=trail]');
  if (!sel) return () => undefined;
  let autoCwd = cwdInput.value;
  sel.addEventListener('change', () => {
    if (cwdInput.value !== autoCwd || todos.some(t => t.cwd)) return;
    autoCwd = trail(sel.value)?.cwd || S.data.recentDirs[0] || S.data.config.defaultCwd;
    cwdInput.value = autoCwd;
    cwdInput.dispatchEvent(new Event('change'));
  });
  return () => sel.value || null;
}

function startModal(todoIds = [], { trailId } = {}) {
  const todos = todoIds.map(todo).filter(Boolean);
  const selected = trailId !== undefined ? trailId : todos.map(t => t.trailId).find(Boolean) || null;
  const tr = trail(selected);
  const title = todos.length === 1 ? todos[0].title : todos.length ? todos.map(t => t.title).join(' + ').slice(0, 80) : '';
  const cwd = todos.find(t => t.cwd)?.cwd || tr?.cwd || S.data.recentDirs[0] || S.data.config.defaultCwd;
  modal(`
    <h2>${todos.length ? 'Start a session' : tr && trailId ? `New session on “${esc(tr.title)}”` : 'New session'}</h2>
    ${todos.length ? `<div class="sub">For: ${todos.map(t => esc(t.title)).join(' · ')}. Claude gets the to-do${todos.length > 1 ? 's' : ''} as context.</div>` : ''}
    <div class="field"><label>Name</label><input type="text" name="title" value="${esc(title)}" placeholder="Optional"></div>
    ${trailField(selected)}
    ${dirField(cwd)}
    <div class="field"><label>First message</label><textarea name="first" placeholder="Optional. Leave empty to start typing in the session. Type @ to reference a file.">${esc(todos.length === 1 ? todos[0].firstMessage || '' : '')}</textarea></div>
    <footer><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-go>${ICON.play}Start <kbd>${SUBMIT_KEY}</kbd></button></footer>
  `, (m, close) => {
    const cwdInput = wireDirField(m);
    const pickedTrail = wireTrailField(m, cwdInput, todos);
    const firstEd = MdEditor.attach(m.querySelector('[name=first]'), { cwd: () => cwdInput.value.trim(), rows: 3 });
    cwdInput.addEventListener('change', firstEd.refresh);
    const go = async () => {
      let id;
      try {
        const opts = {
          cwd: cwdInput.value.trim(), title: m.querySelector('[name=title]').value.trim() || null,
          todoIds, firstMessage: m.querySelector('[name=first]').value,
        };
        if (m.querySelector('select[name=trail]')) opts.trailId = pickedTrail();
        id = await api.invoke('session:create', opts);
      } catch (err) { return flashError(err); }
      close();
      S.selected.clear();
      if (terms.has(id)) resetTerm(id);
      navigate({ type: 'session', id });
    };
    m.querySelector('[data-go]').addEventListener('click', go);
    m.querySelector('[data-close]').addEventListener('click', close);
    m.addEventListener('keydown', e => { if (e.key === 'Enter' && cmdKey(e)) go(); if (e.key === 'Escape') close(); });
    const focusEl = m.querySelector(todos.length ? '[name=first]' : '[name=title]');
    focusEl.focus();
    focusEl.setSelectionRange(focusEl.value.length, focusEl.value.length);
  });
}

// From a trail (no to-dos) the instructions are the task, and the run gets the trail's notes.
function handoffModal(todoIds, { trailId } = {}) {
  const todos = todoIds.map(todo).filter(Boolean);
  const tr = trail(trailId !== undefined ? trailId : todos.map(t => t.trailId).find(Boolean));
  const cwd = todos.find(t => t.cwd)?.cwd || tr?.cwd || S.data.recentDirs[0] || S.data.config.defaultCwd;
  const forTrail = !todos.length && tr;
  modal(`
    <h2>Hand off to a background run</h2>
    <div class="sub">${forTrail ? `For the trail “${esc(tr.title)}”; it gets the trail’s notes.` : `${todos.map(t => esc(t.title)).join(' · ')}${tr ? `<br>On the trail “${esc(tr.title)}”; it gets the trail’s notes too.` : ''}`}<br>It investigates and drafts, never edits, pushes or sends, and asks you before anything else. You'll get a notification when it's ready or needs you.</div>
    <div class="field"><label>${forTrail ? 'What should it do?' : 'Instructions'}</label><textarea name="instructions" placeholder="${forTrail ? 'What to investigate or draft.' : 'Optional. What should it look at, what should the draft be?'} Type @ to reference a file.">${esc(todos.length === 1 ? todos[0].firstMessage || '' : '')}</textarea></div>
    ${dirField(cwd)}
    ${toggle('handoff-allow-all', false, 'Allow everything it asks for', ALLOW_ALL_HELP)}
    <footer><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-go>${ICON.handoff}Hand off <kbd>${SUBMIT_KEY}</kbd></button></footer>
  `, (m, close) => {
    const cwdInput = wireDirField(m);
    const instrEd = MdEditor.attach(m.querySelector('[name=instructions]'), { cwd: () => cwdInput.value.trim(), rows: 5 });
    cwdInput.addEventListener('change', instrEd.refresh);
    const go = async () => {
      let id;
      try {
        id = await api.invoke('todo:handoff', todoIds, {
          instructions: m.querySelector('[name=instructions]').value.trim(),
          cwd: cwdInput.value.trim() || null,
          allowAll: m.querySelector('#handoff-allow-all').checked,
          ...(forTrail ? { trailId: tr.id } : {}),
        });
      } catch (err) { return flashError(err); }
      close();
      S.selected.clear();
      renderSidebar();
      flash(`Handed off: ${forTrail ? tr.title : todos.length === 1 ? todos[0].title : `${todos.length} to-dos`}`, { type: 'run', id });
    };
    m.querySelector('[data-go]').addEventListener('click', go);
    m.querySelector('[data-close]').addEventListener('click', close);
    m.addEventListener('keydown', e => { if (e.key === 'Enter' && cmdKey(e)) go(); if (e.key === 'Escape') close(); });
    m.querySelector('[name=instructions]').focus();
  });
}

function linkTodoModal(sessionId) {
  const s = session(sessionId);
  const open = S.data.todos.filter(t => t.status === 'open' && !s.todoIds.includes(t.id));
  modal(`
    <h2>Link a to-do to this session</h2>
    <ul class="list pick-list" style="padding:0">${open.map(t => `<li class="row" data-pick="${esc(t.id)}"><div class="main"><div class="title">${esc(t.title)}</div></div></li>`).join('') || '<li class="empty">No other open to-dos.</li>'}</ul>
    <footer><button class="btn ghost" data-close>Close</button></footer>
  `, (m, close) => {
    m.querySelectorAll('[data-pick]').forEach(r => r.addEventListener('click', async () => { await api.invoke('session:link', sessionId, r.dataset.pick); close(); }));
    m.querySelector('[data-close]').addEventListener('click', close);
    m.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  });
}

// Put a session on a trail (or a new one, made from it), move it, or take it off.
function trailPickModal(sessionId) {
  const s = session(sessionId);
  if (!s) return;
  const cur = trail(s.trailId);
  const list = activeTrails().filter(t => t.id !== s.trailId);
  modal(`
    <h2>${cur ? 'Move this session to another trail' : 'Add this session to a trail'}</h2>
    <div class="sub">${cur ? `It’s on “${esc(cur.title)}”. ` : ''}${s.live ? 'It gets the trail’s notes the next time it starts or resumes; until then Claude can already read them and suggest additions.' : 'It gets the trail’s notes when you resume it.'}</div>
    ${list.length ? `<ul class="list pick-list" style="padding:0">${list.map(t => `<li class="row" data-pick="${esc(t.id)}">${dotHtml(trailDot(t))}<div class="main"><div class="title">${esc(t.title)}</div><div class="sub">${esc(trailSub(t))}</div></div></li>`).join('')}</ul>` : ''}
    <form class="field" data-new-trail autocomplete="off"><label>New trail</label>
      <div class="inline"><input type="text" name="title" value="${esc(!cur && !list.length ? s.title || '' : '')}" placeholder="Name it after the work, e.g. AP Pool v2" spellcheck="false"><button class="btn" type="submit">${ICON.plus}Create</button></div></form>
    <footer>${cur ? `<button class="btn ghost" data-remove>Take it off “${esc(cur.title.slice(0, 30))}”</button>` : ''}<span class="spacer"></span><button class="btn ghost" data-close>Close</button></footer>
  `, (m, close) => {
    const done = async (trailId, text) => {
      await api.invoke('session:setTrail', sessionId, trailId);
      close();
      flash(text, trailId ? { type: 'trail', id: trailId } : null);
    };
    m.querySelectorAll('[data-pick]').forEach(r => r.addEventListener('click', () => done(r.dataset.pick, `Moved to “${trail(r.dataset.pick)?.title}”`)));
    m.querySelector('[data-new-trail]').addEventListener('submit', async e => {
      e.preventDefault();
      const title = e.target.querySelector('input').value.trim();
      if (!title) return;
      const tr = await api.invoke('trail:add', { title, cwd: s.cwd, sessionId });
      close();
      flash(`Started the trail “${tr.title}”. Open it to write its notes.`, { type: 'trail', id: tr.id }, { ms: 6000 });
    });
    m.querySelector('[data-remove]')?.addEventListener('click', () => done(null, `Taken off “${cur.title}”`));
    m.querySelector('[data-close]').addEventListener('click', close);
    m.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    m.querySelector('[name=title]').focus();
  });
}

// "What's new": the changelog sections since the version last seen. Rendered from a small
// subset of Markdown: ### headings, - bullets, **bold** and `code`.
function changelogHtml(body) {
  const inline = t => esc(t).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/`([^`\n]+)`/g, '<code>$1</code>');
  let html = '';
  let inList = false;
  for (const raw of body.split('\n')) {
    const line = raw.trimEnd();
    const item = line.match(/^\s*[-*] (.*)$/);
    if (item) { html += `${inList ? '' : '<ul>'}<li>${inline(item[1])}</li>`; inList = true; continue; }
    if (inList && /^\s{2,}\S/.test(line)) { html = html.replace(/<\/li>$/, ` ${inline(line.trim())}</li>`); continue; }
    if (inList) { html += '</ul>'; inList = false; }
    const h = line.match(/^#{3,4} (.*)$/);
    if (h) html += `<h4>${inline(h[1])}</h4>`;
    else if (line.trim()) html += `<p>${inline(line)}</p>`;
  }
  return inList ? `${html}</ul>` : html;
}

function whatsNewModal(info, { all = false } = {}) {
  const many = all || info.sections.length > 1;
  modal(`
    <h2>${ICON.sparkle}${all ? 'What’s new in Stroll' : `What’s new in Stroll ${esc(info.version)}`}</h2>
    <div class="whats-new">${info.sections.map(x => `<div class="wn-section">
      ${many ? `<h3>${esc(x.version)}${x.date ? `<span class="h-meta">${esc(x.date)}</span>` : ''}</h3>` : ''}
      <div class="wn-body">${changelogHtml(x.body)}</div></div>`).join('')}</div>
    <footer><button class="btn primary" data-close>Got it</button></footer>
  `, (m, close) => {
    m.classList.add('wide');
    m.querySelector('[data-close]').addEventListener('click', close);
    m.addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'Enter') close(); });
    m.querySelector('[data-close]').focus();
  });
}

let flashTimer = null;
// `action`: [label, fn], a button on it (an Undo).
function flash(text, view, { error = false, ms = 4000, action = null } = {}) {
  let el = $('#flash');
  if (!el) {
    el = document.createElement('div');
    el.id = 'flash';
    document.body.appendChild(el);
  }
  el.className = error ? 'error' : '';
  el.innerHTML = `${error ? ICON.alert : ''}<span></span>`;
  el.querySelector('span').textContent = text;
  if (action) {
    const b = document.createElement('button');
    b.className = 'btn sm';
    b.textContent = action[0];
    b.addEventListener('click', e => { e.stopPropagation(); el.remove(); action[1](); });
    el.append(b);
  }
  el.onclick = () => { if (view) navigate(view); el.remove(); };
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => el.remove(), ms);
}
// IPC errors arrive as "Error invoking remote method 'x': Error: <message>".
const errorText = err => String(err?.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
const flashError = err => flash(errorText(err), null, { error: true, ms: 9000 });

// ---------- actions ----------
// Done with a to-do that still has live sessions: offer to end them (they stay resumable
// under Closed). Reopening never asks. Resolves true once it's changed, false if it wasn't.
function setTodoDone(id, done) {
  const t = todo(id);
  if (!t) return Promise.resolve(false);
  if (!done) return api.invoke('todo:update', id, { status: 'open' }).then(() => true);
  const live = t.sessionIds.map(session).filter(s => s && s.live);
  if (!live.length) return api.invoke('todo:update', id, { status: 'done' }).then(() => true);
  const many = live.length > 1;
  return new Promise(resolve => modal(`
    <h2>Mark “${esc(t.title)}” done?</h2>
    <div class="sub">${many ? `${live.length} sessions are` : 'A session is'} still open for this to-do. End ${many ? 'them' : 'it'} too? You can resume ${many ? 'them' : 'it'} later from Closed.</div>
    <ul class="confirm-list">${live.map(s => `<li>${sessionDot(s) === 'none' ? '' : dotHtml(sessionDot(s))}<div class="main"><div class="title">${esc(s.title || 'Untitled session')}</div><div class="sub">${esc(s.preview || STATE_TITLE[sessionState(s)] || '')}</div></div></li>`).join('')}</ul>
    <footer>
      <button class="btn ghost" data-close>Cancel</button>
      <button class="btn" data-keep>${ICON.check}Done, keep open</button>
      <button class="btn primary" data-end>${ICON.stop}Done and end ${many ? `${live.length} sessions` : 'session'}</button>
    </footer>
  `, (m, close) => {
    const finish = async endSessions => {
      close();
      await api.invoke('todo:update', id, { status: 'done' });
      resolve(true);
      if (endSessions) for (const s of live) await api.invoke('session:kill', s.id);
      flash(endSessions ? `Done · ended ${live.length} session${many ? 's' : ''}` : 'Done');
    };
    m.querySelector('[data-end]').addEventListener('click', () => finish(true));
    m.querySelector('[data-keep]').addEventListener('click', () => finish(false));
    m.querySelector('[data-close]').addEventListener('click', close);
    m.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    m.querySelector('[data-end]').focus();
  }, () => resolve(false)));
}

// Resolves true for the confirm button, false however else it goes (Cancel, Escape, a click
// outside it).
function confirmModal({ title, body, confirm, danger = false }) {
  return new Promise(resolve => {
    modal(`<h2>${esc(title)}</h2>${body ? `<div class="sub">${esc(body)}</div>` : ''}
      <footer><button class="btn ghost" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(confirm)}</button></footer>`, (m, close) => {
      m.querySelector('[data-ok]').addEventListener('click', () => { resolve(true); close(); });
      m.querySelector('[data-close]').addEventListener('click', () => close());
      m.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
      m.querySelector('[data-ok]').focus();
    }, () => resolve(false));
  });
}

// Resumes closed sessions without opening them ("Resume all", the Overview's Resume buttons).
// The first failure is flashed.
async function resumeHere(list) {
  const results = await Promise.allSettled(list.map(s => {
    if (terms.has(s.id)) resetTerm(s.id);
    return api.invoke('session:create', { resumeId: s.id, title: s.title, cwd: s.cwd });
  }));
  for (const s of list) if (terms.has(s.id)) loadBuffer(s.id);
  const failed = results.find(r => r.status === 'rejected');
  if (failed) flashError(failed.reason);
  return { started: results.filter(r => r.status === 'fulfilled').length, failed: Boolean(failed) };
}

async function resumeSession(id, title, cwd) {
  if (terms.has(id)) resetTerm(id);
  try { await api.invoke('session:create', { resumeId: id, title, cwd }); } catch (err) { flashError(err); return false; }
  if (terms.has(id)) loadBuffer(id);
  navigate({ type: 'session', id });
  return true;
}

document.addEventListener('click', async e => {
  const actEl = e.target.closest('[data-act]');
  const rowEl = e.target.closest('[data-kind]');
  const gotoTodo = e.target.closest('[data-goto-todo]');
  if (gotoTodo) return navigate({ type: 'todo', id: gotoTodo.dataset.gotoTodo });
  const gotoTrail = e.target.closest('[data-goto-trail]');
  if (gotoTrail) return navigate({ type: 'trail', id: gotoTrail.dataset.gotoTrail });

  if (actEl) {
    const act = actEl.dataset.act;
    const id = rowEl?.dataset.id;
    switch (act) {
      case 'toggle': return setTodoDone(id, todo(id)?.status !== 'done');
      case 'start': return startModal([id]);
      case 'goto-work': case 'goto-work-current': {
        const t = todo(act === 'goto-work' ? id : S.view.id);
        const work = t && activeWork(t);
        return work ? navigate(work) : undefined;
      }
      case 'handoff': return handoffModal([id]);
      case 'new-session': return startModal([]);
      case 'toggle-current': return setTodoDone(S.view.id, todo(S.view.id)?.status !== 'done');
      case 'start-current': return startModal([S.view.id]);
      case 'handoff-current': return handoffModal([S.view.id]);
      case 'delete-current': {
        const t = todo(S.view.id);
        if (await confirmModal({ title: `Delete “${t.title}”?`, body: 'Its linked sessions and runs stay; only the to-do goes.', confirm: 'Delete', danger: true })) {
          await api.invoke('todo:delete', t.id);
          navigate({ type: 'home' });
        }
        return undefined;
      }
      case 'pick-todo-cwd': {
        const d = await api.invoke('dialog:pickDir', $('#todo-cwd').value);
        if (d) { $('#todo-cwd').value = d; $('#todo-cwd').dispatchEvent(new Event('change')); }
        return undefined;
      }
      case 'link-todo': return linkTodoModal(S.view.id);
      case 'todo-start-now': {
        const first = $('#todo-first');
        try {
          // Unsaved edits to the first message count.
          if (first) await api.invoke('todo:setStart', S.view.id, { firstMessage: first.value });
          const view = await api.invoke('todo:startNow', S.view.id);
          if (view.type === 'session' && terms.has(view.id)) resetTerm(view.id);
          return navigate(view);
        } catch (err) { return flashError(err); }
      }
      case 'todo-start-dismiss': return api.invoke('todo:setStart', S.view.id, { dismissMissed: true });
      case 'session-trail': return trailPickModal(S.view.id);
      case 'trail-start': return startModal([], { trailId: id });
      case 'trail-goto': {
        const work = trail(id) && trailWork(trail(id));
        return work ? navigate(work) : undefined;
      }
      case 'trail-start-current': return startModal([], { trailId: S.view.id });
      case 'trail-goto-work': {
        const work = trail(S.view.id) && trailWork(trail(S.view.id));
        return work ? navigate(work) : undefined;
      }
      case 'trail-handoff': return handoffModal([], { trailId: S.view.id });
      case 'trail-archive': {
        const tr = trail(S.view.id);
        const archive = tr.status !== 'archived';
        await api.invoke('trail:update', tr.id, { status: archive ? 'archived' : 'active' });
        return flash(archive ? `Archived “${tr.title}”. Its sessions and to-dos stay as they are.` : `“${tr.title}” is active again`);
      }
      case 'trail-delete': {
        const tr = trail(S.view.id);
        if (await confirmModal({ title: `Delete “${tr.title}”?`, body: 'Its notes go. Its sessions, to-dos, runs and workflows stay, without a trail. Archive it instead to keep the notes.', confirm: 'Delete', danger: true })) {
          await api.invoke('trail:delete', tr.id);
          navigate({ type: 'home' });
        }
        return undefined;
      }
      case 'pick-trail-cwd': {
        const d = await api.invoke('dialog:pickDir', $('#trail-cwd').value);
        if (d) { $('#trail-cwd').value = d; $('#trail-cwd').dispatchEvent(new Event('change')); }
        return undefined;
      }
      case 'sug-accept': case 'sug-dismiss': {
        const box = actEl.closest('[data-sugg]');
        if (!box) return undefined;
        const accept = act === 'sug-accept';
        // From the trail's own view, or from the side panel next to one of its sessions.
        const trailId = actEl.closest('[data-trail-id]')?.dataset.trailId || S.view.id;
        await api.invoke('trail:suggestion', trailId, box.dataset.sugg, accept, accept ? box.querySelector('textarea').value : null);
        return accept ? flash(box.hasAttribute('data-swap') ? 'Replaced in the notes' : 'Added to the notes', null, { ms: 1800 }) : undefined;
      }
      case 'condense-start': return api.invoke('trail:condense', S.view.id, 'start').catch(flashError);
      case 'condense-dismiss': return api.invoke('trail:condense', S.view.id, 'dismiss');
      case 'condense-apply': {
        try {
          await api.invoke('trail:condense', S.view.id, 'apply', $('#trail-condensed textarea')?.value ?? null);
          flash('Notes replaced. Undo condense puts the old ones back.', null, { ms: 6000 });
        } catch (err) { flashError(err); }
        return undefined;
      }
      case 'condense-undo': {
        if (await confirmModal({ title: 'Put back the notes from before condensing?', body: 'Lines added since then stay. Other edits made to the notes since then are lost.', confirm: 'Put them back' })) {
          await api.invoke('trail:condense', S.view.id, 'undo');
          flash('The notes are back as they were', null, { ms: 2500 });
        }
        return undefined;
      }
      case 'mark-unread': return api.invoke('session:markRead', S.view.id, false);
      case 'restore-all': {
        const { started, failed } = await resumeHere(S.data.sessions.filter(s => !s.live && s.restorable));
        // One that didn't start stays on the list, to try again.
        if (failed) return undefined;
        await api.invoke('session:clearRestorable');
        return flash(`Resumed ${plural(started, 'session')}`);
      }
      case 'resume-row': {
        const s = session(id);
        if (!s || s.live) return undefined;
        const { failed } = await resumeHere([s]);
        return failed ? undefined : flash(`Resumed “${s.title || 'Untitled session'}”`, { type: 'session', id: s.id }, { ms: 2500 });
      }
      case 'close-idle': {
        const s = session(id);
        if (!s?.live) return undefined;
        await api.invoke('session:kill', id);
        return flash(`Closed “${s.title || 'Untitled session'}”. It’s under Closed, to resume.`, { type: 'session', id }, { ms: 3000 });
      }
      case 'close-idle-all': {
        const list = S.data.sessions.filter(idleForADay);
        await Promise.all(list.map(s => api.invoke('session:kill', s.id)));
        return flash(`Closed ${plural(list.length, 'session')}. ${list.length === 1 ? 'It’s' : 'They’re'} under Closed, to resume.`);
      }
      case 'elsewhere-open': return openElsewhere(id);
      case 'resume-trail': {
        const { started, failed } = await resumeHere(S.data.sessions.filter(s => !s.live && s.restorable && s.trailId === id));
        return failed ? undefined : flash(`Resumed ${plural(started, 'session')} on “${trail(id)?.title || 'the trail'}”`, { type: 'trail', id });
      }
      case 'restore-dismiss': return api.invoke('session:clearRestorable');
      case 'clear-closed': {
        const closedIds = S.data.sessions.filter(s => !s.live).map(s => s.id);
        await api.invoke('sessions:clearClosed');
        for (const cid of closedIds) { terms.get(cid)?.term.dispose(); terms.get(cid)?.el.remove(); terms.delete(cid); }
        if (S.view.type === 'session' && closedIds.includes(S.view.id)) navigate({ type: 'home' }, { reveal: false });
        return flash(`Cleared ${closedIds.length} closed session${closedIds.length === 1 ? '' : 's'}`);
      }
      case 'clear-runs': {
        const n = await api.invoke('runs:clearFinished');
        if (S.view.type === 'run' && !run(S.view.id)) navigate({ type: 'home' }, { reveal: false });
        return flash(`Cleared ${n} finished run${n === 1 ? '' : 's'}`);
      }
      case 'ap-allow': case 'ap-always': case 'ap-deny': {
        const a = run(S.view.id)?.pendingApproval;
        if (!a) return undefined;
        const decision = act === 'ap-deny' ? 'deny' : 'allow';
        const rule = act === 'ap-always' ? ($('#ap-rule')?.value.trim() || a.rule) : null;
        await api.invoke('run:decide', a.id, decision, rule);
        return flash(act === 'ap-always' ? `Allowed, and saved “${rule}” for future runs` : decision === 'allow' ? 'Allowed once' : 'Denied');
      }
      case 'ap-all':
        await api.invoke('run:allowAll', S.view.id, true);
        return flash('Allowing everything this run asks for');
      case 'run-ask-again':
        await api.invoke('run:allowAll', S.view.id, false);
        return flash('This run asks you again');
      case 'wf-start': return startWorkflowModal(id);
      case 'wf-start-current': return startWorkflowModal(S.view.id);
      case 'wf-prepare': {
        try { flash('Preparing in the background', await api.invoke('workflow:prepare', S.view.id)); } catch (err) { flashError(err); }
        return undefined;
      }
      case 'wf-dismiss': return api.invoke('workflow:dismiss', S.view.id);
      case 'wf-open-run': return navigate({ type: 'run', id: workflow(S.view.id)?.due?.runId });
      case 'wf-continue': {
        const r = run(workflow(S.view.id)?.due?.runId);
        if (!r) return undefined;
        await api.invoke('run:reviewed', r.id);
        return resumeSession(r.id, r.title, r.cwd);
      }
      case 'wf-delete': {
        const w = workflow(S.view.id);
        if (await confirmModal({ title: `Delete “${w.name}”?`, body: 'Its past sessions and runs stay.', confirm: 'Delete', danger: true })) {
          await api.invoke('workflow:delete', w.id);
          navigate({ type: 'home' });
        }
        return undefined;
      }
      case 'wf-pick-cwd': {
        const d = await api.invoke('dialog:pickDir', $('#wf-cwd').value);
        if (d) { $('#wf-cwd').value = d; $('#wf-cwd').dispatchEvent(new Event('change')); }
        return undefined;
      }
      case 'apply-update': return applyUpdate();
      case 'dismiss-update': S.update = null; return renderBanner();
      case 'open-settings': return navigate({ type: 'settings' });
      case 'kill-session': return api.invoke('session:kill', S.view.id);
      case 'resume-session': {
        const s = session(S.view.id);
        return resumeSession(s.id, s.title, s.cwd);
      }
      case 'forget-session': {
        const s = session(S.view.id);
        await api.invoke('session:forget', s.id);
        terms.get(s.id)?.term.dispose();
        terms.get(s.id)?.el.remove();
        terms.delete(s.id);
        return navigate({ type: 'home' });
      }
      case 'cancel-run': return api.invoke('run:cancel', S.view.id);
      case 'reviewed-run': return api.invoke('run:reviewed', S.view.id);
      case 'forget-run': { await api.invoke('run:forget', S.view.id); return navigate({ type: 'home' }); }
      case 'open-run': {
        const r = run(S.view.id);
        if (r.status === 'ready') api.invoke('run:reviewed', r.id);
        return resumeSession(r.id, r.title, r.cwd).then(ok => { if (ok) for (const t of r.todoIds) api.invoke('session:link', r.id, t); });
      }
      case 'copy-result': {
        const r = run(S.view.id);
        navigator.clipboard.writeText(r.result || r.error || '');
        return flash('Copied');
      }
      default: return undefined;
    }
  }

  if (rowEl) {
    const { kind, id } = rowEl.dataset;
    if (kind === 'todo' && (cmdKey(e) || e.shiftKey)) {
      if (S.selected.has(id)) S.selected.delete(id); else S.selected.add(id);
      return renderSidebar();
    }
    if (kind === 'elsewhere') return openElsewhere(id);
    if (kind === 'recent') {
      const r = S.recent.find(x => x.id === id);
      const fresh = Date.now() - new Date(r.lastActivityAt).getTime() < 5 * 60 * 1000;
      if (fresh && !window.confirm('This session looks active in another terminal. Resuming it here too can make the two copies diverge. Resume anyway?')) return undefined;
      S.recent = S.recent.filter(x => x.id !== id);
      return resumeSession(id, r.title, r.cwd);
    }
    return navigate({ type: kind, id });
  }
  return undefined;
});

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-remind]');
  if (!btn || S.view.type !== 'todo') return;
  const kind = btn.dataset.remind;
  let at = null;
  if (kind === '60') at = new Date(Date.now() + 60 * 60 * 1000);
  if (kind === 'tomorrow') { at = new Date(); at.setDate(at.getDate() + 1); at.setHours(9, 0, 0, 0); }
  api.invoke('todo:update', S.view.id, { remindAt: at ? at.toISOString() : null });
  $('#todo-remind').value = at ? toLocalInput(at.toISOString()) : '';
});
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-start-at]');
  if (!btn || S.view.type !== 'todo') return;
  const kind = btn.dataset.startAt;
  let at = null;
  if (kind === '60') at = new Date(Date.now() + 60 * 60 * 1000);
  if (kind === 'tomorrow') { at = new Date(); at.setDate(at.getDate() + 1); at.setHours(9, 0, 0, 0); }
  const first = $('#todo-first');
  const id = S.view.id;
  $('#todo-start-at').value = at ? toLocalInput(at.toISOString()) : '';
  api.invoke('todo:setStart', id, { startAt: at ? at.toISOString() : null, ...(first ? { firstMessage: first.value } : {}) }).catch(err => {
    flashError(err);
    if (S.view.type === 'todo' && S.view.id === id && $('#todo-start-at')) $('#todo-start-at').value = toLocalInput(todo(id)?.startAt);
  });
});

// Right-click on a session or background run: mark it read (hide its dot) or unread (show it).
function closeMenu() { document.querySelector('.ctx-menu')?.remove(); }
document.addEventListener('contextmenu', e => {
  closeMenu();
  const row = e.target.closest('[data-kind="session"], [data-kind="run"], [data-kind="trail"]');
  if (!row) return;
  const { kind, id } = row.dataset;
  if (kind === 'trail') return trailMenu(e, id);
  const item = kind === 'session' ? session(id) : run(id);
  if (!item) return;
  const dot = kind === 'session' ? sessionDot(item) : runDot(item);
  const items = [];
  if (dot === 'idle' || dot === 'waiting') items.push([`${ICON.read}Mark as read`, () => api.invoke(`${kind}:markRead`, id, true)]);
  else if ((dot === 'none' || dot === 'bg') && (kind === 'session' ? item.live : item.status !== 'running')) items.push([`${ICON.unread}Mark as unread`, () => api.invoke(`${kind}:markRead`, id, false)]);
  if (kind === 'session') items.push([item.muted ? `${ICON.bell}Unmute notifications` : `${ICON.mute}Mute notifications`, () => api.invoke('session:mute', id, !item.muted)]);
  if (kind === 'session') items.push([`${ICON.trail}${item.trailId ? 'Move to another trail…' : 'Add to a trail…'}`, () => trailPickModal(id)]);
  items.push([`${ICON.list}Save as workflow`, async () => {
    const w = await api.invoke(kind === 'session' ? 'workflow:fromSession' : 'workflow:fromRun', id);
    if (!w) return;
    navigate({ type: 'workflow', id: w.id });
    flash('Saved as a workflow. Mark what changes each time with {{name}}.');
  }]);
  if (kind === 'run' && item.status !== 'running') items.push([`${ICON.trash}Remove`, async () => { await api.invoke('run:forget', id); if (S.view.type === 'run' && S.view.id === id) navigate({ type: 'home' }); }]);
  showMenu(e, items);
});

// open: with a way to the trail's own page, for where a click doesn't already go there (the map).
function trailMenu(e, id, { open = false } = {}) {
  const tr = trail(id);
  if (!tr) return;
  const work = trailWork(tr);
  showMenu(e, [
    ...(open ? [[`${ICON.trail}Open the trail`, () => navigate({ type: 'trail', id })]] : []),
    ...(work ? [[`${workIcon(work)}${esc(workLabel(work))}`, () => navigate(work)]] : []),
    [`${ICON.play}New session`, () => startModal([], { trailId: id })],
    [`${ICON.handoff}Hand off…`, () => handoffModal([], { trailId: id })],
    [tr.status === 'archived' ? `${ICON.resume}Unarchive` : `${ICON.archive}Archive`, () => api.invoke('trail:update', id, { status: tr.status === 'archived' ? 'active' : 'archived' })],
  ]);
}

function showMenu(e, items) {
  if (!items.length) return;
  e.preventDefault();
  const menu = document.createElement('div');
  menu.className = 'ctx-menu';
  menu.style.left = `${Math.min(e.clientX, window.innerWidth - 180)}px`;
  menu.style.top = `${Math.min(e.clientY, window.innerHeight - 60)}px`;
  menu.innerHTML = items.map(([label], i) => `<button data-i="${i}">${label}</button>`).join('');
  menu.addEventListener('click', ev => {
    const b = ev.target.closest('[data-i]');
    if (b) items[Number(b.dataset.i)][1]();
    closeMenu();
  });
  document.body.appendChild(menu);
}
document.addEventListener('mousedown', e => { if (!e.target.closest('.ctx-menu')) closeMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

$('#multi-bar').addEventListener('click', e => {
  const b = e.target.closest('[data-multi]');
  if (!b) return;
  const ids = [...S.selected];
  if (b.dataset.multi === 'start') startModal(ids);
  if (b.dataset.multi === 'handoff') handoffModal(ids);
  if (b.dataset.multi === 'clear') { S.selected.clear(); renderSidebar(); }
});

$('#quick-add').addEventListener('submit', async e => {
  e.preventDefault();
  const input = $('#quick-add-input');
  const title = input.value.trim();
  if (!title) return;
  input.value = '';
  await api.invoke('todo:add', { title });
  flash(`Added: ${title}`);
});
$('#quick-add-input').addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.target.value = ''; e.target.blur(); if (S.view.type === 'session') terms.get(S.view.id)?.term.focus(); }
});
$('#home-btn').addEventListener('click', () => navigate({ type: 'home' }));
$('#new-session-btn').addEventListener('click', () => startModal([]));
$('#new-trail-btn').addEventListener('click', async () => {
  const tr = await api.invoke('trail:add', {});
  navigate({ type: 'trail', id: tr.id });
  setTimeout(() => { $('#trail-title')?.focus(); $('#trail-title')?.select(); }, 100);
});
$('#new-workflow-btn').addEventListener('click', async () => {
  const w = await api.invoke('workflow:add', {});
  navigate({ type: 'workflow', id: w.id });
  setTimeout(() => $('#wf-name')?.select(), 100);
});
// ---------- sidebar search: filters every section as you type ----------
// ↑↓ move through the matches, Enter opens one (as a click would), Esc clears.
const searchRows = () => [...$('#sidebar-scroll').querySelectorAll('section:not([hidden]) .row[data-kind]')].filter(el => el.offsetParent);
// The cursor stays on its row, not on its position: live sessions reorder as they work, and
// Enter must open the one that was marked.
const rowKeyOf = el => `${el.dataset.kind}:${el.dataset.id}`;
function markSearchCursor() {
  for (const el of $('#sidebar-scroll').querySelectorAll('.row.kbd')) el.classList.remove('kbd');
  if (!searching()) return; // this runs on every state push
  const rows = searchRows();
  if (!rows.length) return;
  const at = rows.findIndex(el => rowKeyOf(el) === S.searchKey);
  S.searchIdx = Math.max(0, Math.min(at >= 0 ? at : S.searchIdx, rows.length - 1));
  S.searchKey = rowKeyOf(rows[S.searchIdx]);
  rows[S.searchIdx].classList.add('kbd');
}
function setQuery(q) {
  S.query = q;
  S.searchIdx = 0;
  S.searchKey = null;
  $('#search').classList.toggle('has-query', searching());
  if (!S.data) return; // typed before the first state arrived: the first render picks it up
  // Elsewhere is searched too; its list is loaded once, however fast the typing.
  if (searching() && !S.recentLoaded && !S.recentLoading) {
    S.recentLoading = true;
    refreshRecent().finally(() => { S.recentLoading = false; });
  }
  applySidebarLayout();
  renderSidebar();
}
const searchInput = $('#search-input');
searchInput.addEventListener('input', () => setQuery(searchInput.value));
searchInput.addEventListener('keydown', e => {
  if (e.isComposing) return; // Enter that confirms an IME composition isn't "open"
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    S.searchIdx += e.key === 'ArrowDown' ? 1 : -1;
    S.searchKey = null;
    markSearchCursor();
    $('#sidebar-scroll .row.kbd')?.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (!searching()) return; // nothing searched: Enter isn't "open the first thing in the sidebar"
    const row = $('#sidebar-scroll .row.kbd') || searchRows()[0];
    if (!row) return;
    row.querySelector('.main')?.click();
    // Opening a session moves the keyboard to its terminal, where Esc interrupts Claude: the
    // search is over, so it's cleared and Esc can't be meant for it any more.
    searchInput.value = '';
    setQuery('');
  } else if (e.key === 'Escape') {
    e.stopPropagation();
    if (searchInput.value) { searchInput.value = ''; setQuery(''); return; }
    searchInput.blur();
    if (S.view.type === 'session') terms.get(S.view.id)?.term.focus();
  }
});
$('#search-clear').addEventListener('click', () => { searchInput.value = ''; setQuery(''); searchInput.focus(); });

// ---------- sidebar sections: collapse (click the header) and reorder (drag it), kept in config
const SECTION_KEYS = ['todos', 'trails', 'sessions', 'runs', 'workflows', 'recent'];
const SECTION_MIME = 'application/x-stroll-section';
const sectionOpen = key => !sidebarPrefs().collapsed.has(key);

// A section added in a later version goes after the one it follows by default, not at the end.
// `expanded` holds the sub-lists that start closed (archived trails).
function sidebarPrefs() {
  const sb = S.data?.config?.sidebar || {};
  const order = (sb.order || []).filter((k, i, a) => SECTION_KEYS.includes(k) && a.indexOf(k) === i);
  SECTION_KEYS.forEach((k, i) => {
    if (order.includes(k)) return;
    const prev = SECTION_KEYS.slice(0, i).reverse().find(p => order.includes(p));
    order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, k);
  });
  return { order, collapsed: new Set(sb.collapsed || []), expanded: new Set(sb.expanded || []) };
}

function applySidebarLayout() {
  const { order, collapsed } = sidebarPrefs();
  const box = $('#sidebar-scroll');
  for (const k of order) box.appendChild(box.querySelector(`section[data-section="${k}"]`));
  // A search shows its matches in collapsed sections too.
  for (const sec of box.querySelectorAll('section[data-section]')) sec.classList.toggle('collapsed', !searching() && collapsed.has(sec.dataset.section));
}

function saveSidebar(patch) {
  S.data.config.sidebar = { ...(S.data.config.sidebar || {}), ...patch };
  applySidebarLayout();
  api.invoke('config:set', { sidebar: patch });
}

const sidebarBox = $('#sidebar-scroll');
sidebarBox.addEventListener('click', e => {
  const sub = e.target.closest('[data-sub-toggle]');
  if (sub && !e.target.closest('button') && !searching()) {
    const key = sub.dataset.subToggle;
    const field = sub.dataset.subDefault === 'closed' ? 'expanded' : 'collapsed';
    const set = sidebarPrefs()[field];
    if (set.has(key)) set.delete(key); else set.add(key);
    saveSidebar({ [field]: [...set] });
    renderSidebar();
    return;
  }
  const header = e.target.closest('section[data-section] > header');
  if (!header || e.target.closest('button:not([data-sec-toggle])') || searching()) return;
  const key = header.parentElement.dataset.section;
  const { collapsed } = sidebarPrefs();
  if (collapsed.has(key)) collapsed.delete(key); else collapsed.add(key);
  saveSidebar({ collapsed: [...collapsed] });
  if (key === 'recent' && !collapsed.has(key)) refreshRecent();
});

let dragSection = null;
const clearDropMarks = () => sidebarBox.querySelectorAll('.drop-before, .drop-after').forEach(el => el.classList.remove('drop-before', 'drop-after'));
function endSectionDrag() {
  clearDropMarks();
  sidebarBox.querySelector('.dragging')?.classList.remove('dragging');
  dragSection = null;
}
sidebarBox.addEventListener('dragstart', e => {
  const header = e.target.closest?.('section[data-section] > header');
  if (!header) return;
  dragSection = header.parentElement.dataset.section;
  e.dataTransfer.setData(SECTION_MIME, dragSection);
  e.dataTransfer.effectAllowed = 'move';
  header.parentElement.classList.add('dragging');
});
// Handled here, before the document's file-drop handlers see it.
sidebarBox.addEventListener('dragover', e => {
  if (!dragSection) return;
  e.preventDefault();
  e.stopPropagation();
  e.dataTransfer.dropEffect = 'move';
  clearDropMarks();
  const sec = e.target.closest('section[data-section]');
  if (!sec || sec.dataset.section === dragSection) return;
  const r = sec.getBoundingClientRect();
  sec.classList.add(e.clientY < r.top + Math.min(r.height / 2, 40) ? 'drop-before' : 'drop-after');
});
sidebarBox.addEventListener('drop', e => {
  if (!dragSection) return;
  e.preventDefault();
  e.stopPropagation();
  const target = sidebarBox.querySelector('.drop-before, .drop-after');
  if (target) {
    const order = sidebarPrefs().order.filter(k => k !== dragSection);
    order.splice(order.indexOf(target.dataset.section) + (target.classList.contains('drop-before') ? 0 : 1), 0, dragSection);
    saveSidebar({ order });
  }
  endSectionDrag();
});
sidebarBox.addEventListener('dragend', endSectionDrag);

// Ctrl+Tab / Ctrl+Shift+Tab: next / previous live session, in sidebar order. The order is
// frozen while Ctrl is held, so a session changing status mid-cycle doesn't reshuffle it.
let cycleOrder = null;
function cycleSessions(step) {
  cycleOrder = cycleOrder || liveSessions().map(s => s.id);
  const ids = cycleOrder.filter(id => session(id)?.live);
  if (!ids.length) return;
  const i = S.view.type === 'session' ? ids.indexOf(S.view.id) : -1;
  const next = i < 0 ? (step > 0 ? 0 : ids.length - 1) : (i + step + ids.length) % ids.length;
  navigate({ type: 'session', id: ids[next] });
}
window.addEventListener('keyup', e => { if (e.key === 'Control') cycleOrder = null; });
window.addEventListener('blur', () => { cycleOrder = null; });

window.addEventListener('keydown', e => {
  if (e.key === 'Tab' && e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault(); e.stopPropagation();
    if (S.data) cycleSessions(e.shiftKey ? -1 : 1);
    return;
  }
  if (!appKey(e)) return;
  // Off macOS the menu doesn't take its shortcuts (see main.js): run them here.
  const cmd = !IS_MAC && LINUX_SHORTCUTS[e.code];
  if (cmd) { e.preventDefault(); e.stopPropagation(); runCommand(cmd); return; }
  // e.code: with Shift held (Linux), e.key is "!", "@"…
  const digit = IS_MAC ? e.key : e.code.replace(/^Digit/, '');
  if (/^[1-9]$/.test(digit)) {
    const s = liveSessions()[Number(digit) - 1];
    if (s) { e.preventDefault(); e.stopPropagation(); navigate({ type: 'session', id: s.id }); }
  }
}, true);

const LINUX_SHORTCUTS = { KeyN: 'new-session', KeyK: 'quick-add', KeyF: 'search', Digit0: 'home', KeyJ: 'next-needs', Comma: 'settings', Backslash: 'toggle-menu', KeyO: 'toggle-side' };

function runCommand(cmd) {
  if (cmd === 'quick-add') { $('#quick-add-input').focus(); $('#quick-add-input').select(); }
  if (cmd === 'search') { $('#search-input').focus(); $('#search-input').select(); }
  if (cmd === 'new-session') startModal([]);
  if (cmd === 'home') navigate({ type: 'home' });
  if (cmd === 'settings') navigate({ type: 'settings' });
  if (cmd === 'next-needs') nextNeedingYou();
  if (cmd === 'toggle-menu') toggleMenu();
  if (cmd === 'toggle-side') toggleSide();
  if (cmd === 'show-update') renderBanner();
  if (cmd === 'up-to-date') flash('Stroll is up to date');
}
api.on('ui:command', runCommand);
let pendingView = null; // navigation requested (e.g. a notification click) before init finished
api.on('ui:navigate', view => { if (S.data) navigate(view); else pendingView = view; });
// A phone that opens a session gives its terminal the phone's size. Using the window again
// takes it back: bringing it to the front, or a click or a key in it when it never left the
// front (picking up the phone doesn't take focus from the computer).
api.on('ui:window-focus', f => { S.windowFocused = f; if (f) fitVisible(); });
const sessionSize = new Map(); // session id → the size its terminal has now, whoever set it
api.on('session:size', (id, cols, rows) => sessionSize.set(id, { cols, rows }));
function reclaimSize() {
  if (S.view.type !== 'session') return;
  const e = terms.get(S.view.id);
  const size = sessionSize.get(S.view.id);
  if (e && size && (size.cols !== e.term.cols || size.rows !== e.term.rows)) fitVisible();
}
document.addEventListener('pointerdown', reclaimSize, true);
document.addEventListener('keydown', reclaimSize, true);

async function refreshRecent() {
  S.recent = await api.invoke('recent:list');
  S.recentLoaded = true;
  renderSidebar();
}

api.on('state:changed', data => {
  if (!S.data) return; // init's state:get will pick it up
  const keepConfig = S.data.config;
  S.data = { ...data, config: keepConfig };
  for (const id of [...S.selected]) if (!todo(id) || todo(id).status !== 'open') S.selected.delete(id);
  renderSidebar();
  renderDock();
  const v = S.view;
  if (v.type === 'home') renderMain();
  else if (v.type === 'session') updateSessionHeader();
  else if (v.type === 'todo') {
    const t = todo(v.id);
    if (!t) navigate({ type: 'home' });
    else { renderTodoLinks(); const check = $('#view-header .check'); if (check && check.classList.contains('done') !== (t.status === 'done')) renderMain(); }
  } else if (v.type === 'workflow') {
    if (!workflow(v.id)) navigate({ type: 'home' });
    else renderWorkflowLive();
  } else if (v.type === 'trail') {
    if (!trail(v.id)) navigate({ type: 'home' });
    else renderTrailLive();
  } else if (v.type === 'run') {
    const r = run(v.id);
    if (!r) navigate({ type: 'home' });
    else {
      updateRunMeta();
      const headerRunning = !!$('#view-header [data-act="cancel-run"]');
      if (headerRunning !== (r.status === 'running') || $('#view-header').dataset.status !== runHeaderKey(r)) renderMain();
      else { renderRunResult(); renderRunApproval(); }
    }
  }
});

// Dragging a column's border changes the terminal's size continuously, and Claude Code redraws
// for every new size: it's told at most every 120 ms, and once more when the size settles.
let fitTimer = 0;
let fitAt = 0;
function fitSoon() {
  clearTimeout(fitTimer);
  const wait = 120 - (Date.now() - fitAt);
  const fit = () => { fitAt = Date.now(); fitVisible(); };
  if (wait <= 0) fit(); else fitTimer = setTimeout(fit, wait);
}
new ResizeObserver(fitSoon).observe($('#terminals'));
setInterval(() => { renderSidebar(); if (sectionOpen('recent')) refreshRecent(); }, 60 * 1000);
// The Overview's clock-bound cards (coming up, idle for a day) and what runs elsewhere.
setInterval(() => { if (S.view.type === 'home' && !document.hidden) refreshElsewhere(); }, 20 * 1000);

// ---------- banner: Claude Code missing, update available ----------
function renderBanner() {
  const el = $('#banner');
  const c = S.data?.config;
  let html = '';
  if (c?.claudeMissing) {
    html = `<div class="banner error">${ICON.alert}<span><b>Claude Code isn't installed</b>, or it isn't on your PATH. Install it from <a href="https://claude.com/claude-code">claude.com/claude-code</a>, then restart Stroll.</span></div>`;
  } else if (S.update) {
    const n = S.update.behind;
    html = `<div class="banner">${ICON.download}<span><b>Update available</b> · ${n} new change${n === 1 ? '' : 's'}. Updating restarts Stroll; open sessions can be resumed after.</span>
      <button class="btn sm primary" data-act="apply-update">Update and restart</button><button class="btn sm ghost" data-act="dismiss-update">Later</button></div>`;
  }
  el.innerHTML = html;
  el.hidden = !html;
}

async function applyUpdate() {
  const ok = await confirmModal({
    title: 'Update Stroll?',
    body: 'This pulls the latest version and restarts Stroll. Open sessions end and can be resumed after the restart; running background runs stop.',
    confirm: 'Update and restart',
  });
  if (!ok) return;
  flash('Updating… this can take a minute', null, { ms: 120000 });
  const r = await api.invoke('app:applyUpdate');
  if (!r.ok) flashError(r.error);
}

// ⌘J: cycle through what needs you, most urgent first.
function nextNeedingYou() {
  const n = needsYou(S.data);
  const list = [
    ...n.waiting.map(s => ({ type: 'session', id: s.id })),
    ...n.yourTurn.map(s => ({ type: 'session', id: s.id })),
    ...n.runs.map(r => ({ type: 'run', id: r.id })),
    ...n.reminders.map(t => ({ type: 'todo', id: t.id })),
    ...n.starts.map(t => ({ type: 'todo', id: t.id })),
    ...n.workflows.map(w => ({ type: 'workflow', id: w.id })),
  ];
  if (!list.length) return flash('Nothing needs you right now');
  const i = list.findIndex(v => v.type === S.view.type && v.id === S.view.id);
  return navigate(list[(i + 1) % list.length]);
}

// ---------- workflows ----------
// Saved session templates for recurring work (see src/main/workflows.js for the blanks syntax).
const MODE_LABEL = { session: 'Opens a session', run: 'Runs in the background' };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// "today 10:00 AM", "Mon 10:00 AM", or with the date when it's more than a few days away.
function slotText(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const days = Math.round((new Date(iso).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (days === 0) return `today ${time}`;
  if (days === 1) return `tomorrow ${time}`;
  if (days === -1) return `yesterday ${time}`;
  const opts = Math.abs(days) < 7 ? { weekday: 'short' } : { weekday: 'short', month: 'short', day: 'numeric' };
  return `${d.toLocaleDateString(undefined, opts)} ${time}`;
}

// Due is yellow; a workflow prepared in the background follows its run.
function workflowDot(w) {
  if (!w.due) return 'none';
  if (!w.due.runId) return 'waiting';
  const r = run(w.due.runId);
  return r ? runDot(r) : 'none';
}

function workflowStatus(w) {
  const d = w.due;
  if (d?.error) return `Couldn't prepare: ${d.error}`;
  if (d?.missed) return `Missed ${slotText(d.at)}`;
  if (d?.runId) {
    const r = run(d.runId);
    if (!r) return 'Its prepared run was removed';
    if (r.pendingApproval) return 'Preparing · needs your OK';
    if (r.status === 'running') return 'Preparing in the background…';
    return r.status === 'ready' || r.status === 'reviewed' ? 'Prepared · ready to continue' : `Prep ${RUN_LABEL[r.status] || r.status}`;
  }
  if (d) return `Due since ${slotText(d.at)}`;
  if (w.nextAt) return `Next ${slotText(w.nextAt)}`;
  if (w.lastStartedAt) return `Last started ${agoText(w.lastStartedAt)}`;
  return MODE_LABEL[w.mode] || '';
}

function workflowRow(w) {
  const isActive = S.view.type === 'workflow' && S.view.id === w.id;
  return `<li class="row ${isActive ? 'active' : ''}" data-kind="workflow" data-id="${esc(w.id)}">
    ${dotHtml(workflowDot(w))}
    <div class="main"><div class="title">${hl(w.name)}</div>${snippet([w.name], w.template, w.prepareTemplate, shortDir(w.cwd)) || `<div class="sub">${esc(workflowStatus(w))}</div>`}</div>
    <span class="row-actions"><button class="icon-btn" data-act="wf-start" title="Start">${ICON.play}</button></span>
  </li>`;
}

function renderWorkflow(header, panel) {
  const w = workflow(S.view.id);
  if (!w) return navigate({ type: 'home' });
  header.innerHTML = `
    <span class="h-title" id="wf-title">${esc(w.name)}</span>
    <span id="wf-pill"></span>
    <span id="wf-trail-chip"></span>
    <span class="h-meta" id="wf-meta"></span>
    <span class="spacer"></span>
    <button class="btn primary" data-act="wf-start-current">${ICON.play}Start</button>
    <button class="btn" data-act="wf-prepare" title="Run the prep message in the background now">${ICON.handoff}Prepare now</button>
    <button class="btn danger" data-act="wf-delete">${ICON.trash}Delete</button>`;
  const sched = w.schedule || { days: [], time: '10:00', action: 'remind' };
  panel.innerHTML = `<div class="todo-view wf-view">
    <div id="wf-due"></div>
    <div class="field links"><label>History</label><ul class="list" id="wf-history"></ul></div>
    <section class="set-group"><h3>Setup</h3>
      <div class="field"><label>Name</label><input type="text" id="wf-name" value="${esc(w.name)}"></div>
      <div class="field"><label>Working directory</label><div class="inline"><input type="text" id="wf-cwd" value="${esc(w.cwd || '')}" placeholder="${esc(trail(w.trailId)?.cwd || S.data.config.defaultCwd)}"><button class="btn" data-act="wf-pick-cwd">Browse…</button></div></div>
      <div class="field"><label>Trail</label><select id="wf-trail"></select>
        <p class="help">What it starts, a scheduled prep included, goes on the trail and gets the trail’s notes. The start form can pick another trail for one start.</p></div>
      <div class="field"><label>Runs as</label><select id="wf-mode">
        <option value="session" ${w.mode !== 'run' ? 'selected' : ''}>A session: you work through it with Claude</option>
        <option value="run" ${w.mode === 'run' ? 'selected' : ''}>A background run: it reports back when done</option></select></div>
      <div class="field"><label>First message</label><textarea id="wf-template" spellcheck="false" placeholder="/plugin:skill {{stories=every story In Development}}">${esc(w.template)}</textarea>
        <p class="help">What Stroll types for you; a skill works as in the terminal. Blanks become the start form: <code>{{name}}</code> a text field, <code>{{name=default}}</code> one with a default, <code>{{name?text}}</code> a switch that adds <code>text</code>.</p></div>
      <div class="field"><label>Prep message (optional)</label><textarea id="wf-prepare" spellcheck="false" placeholder="The read-only half, e.g. a diff-only or report-only variant. Same blanks.">${esc(w.prepareTemplate || '')}</textarea>
        <p class="help">"Prepare now" and a scheduled prep run this in the background with your last values. When it's ready, continue it in a session to do the rest. Empty means the first message.</p></div>
      ${toggle('wf-allow-all', w.runAllowAll, 'Its background runs allow everything they ask for', ALLOW_ALL_HELP)}
      <div class="field"><label>Its background runs may write in</label><textarea id="wf-write-dirs" rows="2" spellcheck="false" placeholder="One folder per line, e.g. ~/.config/tech-digest">${esc((w.writeDirs || []).map(shortDir).join('\n'))}</textarea>
        <p class="help">For work that keeps its own records, such as a saved report or a “last run” file. Its runs create and edit files in these folders without asking, so a scheduled one finishes on its own. Everywhere else, edits stay blocked.</p></div>
    </section>
    <section class="set-group"><h3>Schedule</h3>
      <div class="field"><label>Days</label><div class="day-picks">${DAYS.map((d, i) => `<button type="button" class="chip day ${sched.days.includes(i) ? 'on' : ''}" data-day="${i}">${d}</button>`).join('')}</div></div>
      <div class="field two"><div><label>Time</label><input type="time" id="wf-time" value="${esc(sched.time)}"></div>
        <div><label>When it's due</label><select id="wf-action">
          <option value="remind" ${sched.action !== 'prepare' ? 'selected' : ''}>Remind me</option>
          <option value="prepare" ${sched.action === 'prepare' ? 'selected' : ''}>Prepare in the background, then tell me</option></select></div></div>
      <p class="help" id="wf-sched-help"></p>
    </section>
  </div>`;
  renderWorkflowLive();

  const save = patch => api.invoke('workflow:update', w.id, patch);
  const on = (sel, ev, fn) => panel.querySelector(sel).addEventListener(ev, fn);
  // References are checked where the workflow will run: its folder, else its trail's.
  const cwd = () => $('#wf-cwd')?.value.trim() || trail($('#wf-trail')?.value)?.cwd || S.data.config.defaultCwd;
  const eds = [MdEditor.attach($('#wf-template'), { cwd, blanks: true, rows: 3 }), MdEditor.attach($('#wf-prepare'), { cwd, blanks: true, rows: 2 })];
  on('#wf-name', 'change', e => { const v = e.target.value.trim(); if (v) save({ name: v }); });
  on('#wf-cwd', 'change', e => { save({ cwd: e.target.value.trim() || null }); eds.forEach(ed => ed.refresh()); });
  on('#wf-trail', 'change', async e => {
    if (e.target.value !== '__new') { eds.forEach(ed => ed.refresh()); return save({ trailId: e.target.value || null }); }
    const cur = workflow(w.id) || w;
    const tr = await api.invoke('trail:add', { title: cur.name, cwd: cur.cwd, workflowId: w.id });
    e.target.blur();
    e.target.dataset.markup = '';
    renderWorkflowLive();
    return flash(`Started the trail “${tr.title}”. Open it to write its notes.`, { type: 'trail', id: tr.id }, { ms: 6000 });
  });
  on('#wf-mode', 'change', e => save({ mode: e.target.value }));
  on('#wf-template', 'change', e => save({ template: e.target.value.trim() }));
  on('#wf-prepare', 'change', e => save({ prepareTemplate: e.target.value.trim() }));
  on('#wf-allow-all', 'change', e => save({ runAllowAll: e.target.checked }));
  on('#wf-write-dirs', 'change', async e => {
    const typed = e.target.value.split('\n').map(l => l.trim()).filter(Boolean);
    const kept = (await save({ writeDirs: typed }))?.writeDirs || [];
    e.target.value = kept.map(shortDir).join('\n');
    if (kept.length < new Set(typed).size) flash('A folder has to be a full path, and not your home folder or one above it', null, { error: true, ms: 7000 });
  });
  const saveSchedule = () => {
    const days = [...panel.querySelectorAll('.day.on')].map(b => Number(b.dataset.day));
    save({ schedule: days.length ? { days, time: $('#wf-time').value || '10:00', action: $('#wf-action').value } : null });
  };
  panel.querySelectorAll('.day').forEach(b => b.addEventListener('click', () => { b.classList.toggle('on'); saveSchedule(); }));
  on('#wf-time', 'change', saveSchedule);
  on('#wf-action', 'change', saveSchedule);
}

// The parts of the workflow view that follow state pushes; the setup form is left alone so
// typing isn't interrupted.
function renderWorkflowLive() {
  const w = workflow(S.view.id);
  if (!w || !$('#wf-due')) return;
  const setHtml = (el, markup) => { if (el && el.dataset.markup !== markup) { el.innerHTML = markup; el.dataset.markup = markup; } };
  $('#wf-title').textContent = w.name;
  $('#wf-meta').textContent = `${shortDir(w.cwd || trail(w.trailId)?.cwd || S.data.config.defaultCwd)} · ${MODE_LABEL[w.mode] || ''}`;
  setHtml($('#wf-trail-chip'), trailChip(w.trailId));
  const trailSel = $('#wf-trail');
  const trailOpts = `${trailOptions(w.trailId)}<option value="__new">New trail from this workflow…</option>`;
  if (document.activeElement !== trailSel && trailSel.dataset.markup !== trailOpts) { trailSel.innerHTML = trailOpts; trailSel.dataset.markup = trailOpts; }
  const dot = workflowDot(w);
  setHtml($('#wf-pill'), w.due ? `<span class="pill ${dot === 'none' ? 'neutral' : dot}"><i></i>${esc(workflowStatus(w))}</span>`
    : w.nextAt ? `<span class="pill neutral"><i></i>Next ${esc(slotText(w.nextAt))}</span>` : '');

  const d = w.due;
  const r = d?.runId ? run(d.runId) : null;
  const heading = d?.error ? "Couldn't prepare it" : d?.missed ? 'Missed while Stroll was closed'
    : r?.pendingApproval ? 'Preparing: it needs your OK' : r?.status === 'running' ? 'Preparing in the background'
      : d?.runId ? 'Prepared in the background' : 'Due now';
  setHtml($('#wf-due'), !d ? '' : `<div class="approval">
    <div class="ap-head">${ICON.bell}<b>${heading}</b><span class="h-meta">${d.scheduled === false ? 'started' : 'scheduled'} ${esc(slotText(d.at))}</span></div>
    ${d.error ? `<p class="help">${esc(d.error)}</p>` : ''}
    ${r ? `<ul class="list" style="padding:0">${runRow(r)}</ul>` : ''}
    <div class="actions">
      ${r && r.status !== 'running' ? `<button class="btn primary" data-act="wf-continue">${ICON.terminal}Continue in a session</button>`
    : r ? `<button class="btn ${r.pendingApproval ? 'primary' : ''}" data-act="wf-open-run">${ICON.activity}Open run</button>`
      : `<button class="btn primary" data-act="wf-start-current">${ICON.play}Start</button>`}
      ${d.missed ? `<button class="btn" data-act="wf-prepare">${ICON.handoff}Prepare now</button>` : ''}
      <button class="btn ghost" data-act="wf-dismiss">Dismiss</button>
    </div></div>`);

  const items = [
    ...S.data.sessions.filter(s => s.workflowId === w.id).map(s => ({ at: s.createdAt || s.lastActivityAt, html: sessionRow(s) })),
    ...S.data.runs.filter(x => x.workflowId === w.id).map(x => ({ at: x.startedAt, html: runRow(x) })),
  ].sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, 12);
  patchList($('#wf-history'), items.map(i => i.html).join('') || '<li class="empty" style="padding-left:0">Nothing yet. Its sessions and runs show up here.</li>');
  $('#wf-sched-help').textContent = w.schedule
    ? `Next: ${slotText(w.nextAt)}. It fires only while Stroll is open; a time missed while it was closed shows up as missed, it doesn't run late.`
    : 'Pick one or more days to schedule it.';
}

// The start form: the template's blanks, filled with last time's values, and what will be sent.
async function startWorkflowModal(id) {
  const w = workflow(id);
  if (!w) return;
  const { fields } = await api.invoke('workflow:render', w.template, w.values);
  const values = { ...w.values };
  modal(`
    <h2>Start “${esc(w.name)}”</h2>
    <div class="sub">${esc(MODE_LABEL[w.mode] || '')} in ${esc(shortDir(w.cwd || trail(w.trailId)?.cwd || S.data.config.defaultCwd))}</div>
    ${fields.map(f => (f.kind === 'switch'
    ? toggle(`wf-f-${f.key}`, Boolean(values[f.key]), esc(f.label), `Adds <code>${esc(f.text)}</code>`)
    : `<div class="field"><label>${esc(f.label)}</label><input type="text" data-key="${esc(f.key)}" value="${esc(values[f.key] ?? '')}" placeholder="${esc(f.default)}" spellcheck="false"></div>`)).join('')}
    ${trailField(w.trailId || null)}
    <div class="field"><label>${w.mode === 'run' ? 'Prompt' : 'First message'}</label><pre class="wf-preview" id="wf-preview"></pre></div>
    <footer><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-go>${ICON.play}Start <kbd>↩</kbd></button></footer>
  `, (m, close) => {
    const read = () => {
      for (const f of fields) {
        values[f.key] = f.kind === 'switch'
          ? m.querySelector(`#wf-f-${CSS.escape(f.key)}`).checked
          : m.querySelector(`[data-key="${CSS.escape(f.key)}"]`).value.trim();
      }
      return values;
    };
    const preview = async () => {
      const { text } = await api.invoke('workflow:render', w.template, read());
      m.querySelector('#wf-preview').innerHTML = text ? MdEditor.render(text) : 'Empty. Add a first message under Setup.';
    };
    m.addEventListener('input', preview);
    m.addEventListener('change', preview);
    preview();
    const go = async () => {
      let view;
      // The trail picked here is for this start; the workflow keeps its own (Setup).
      const onTrail = m.querySelector('select[name=trail]');
      try { view = await api.invoke('workflow:start', id, read(), onTrail ? { trailId: onTrail.value || null } : {}); } catch (err) { return flashError(err); }
      close();
      return navigate(view);
    };
    m.querySelector('[data-go]').addEventListener('click', go);
    m.querySelector('[data-close]').addEventListener('click', close);
    m.addEventListener('keydown', e => {
      if (e.key === 'Enter' && (cmdKey(e) || e.target.type === 'text')) { e.preventDefault(); go(); }
      if (e.key === 'Escape') close();
    });
    (m.querySelector('input[type=text]') || m.querySelector('[data-go]')).focus();
  });
}

// ---------- settings ----------
const toggle = (id, on, label, help = '') => `<label class="toggle"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span class="switch"></span>
  <span class="t-text"><span>${label}</span>${help ? `<small>${help}</small>` : ''}</span></label>`;

function renderSettings(header, panel) {
  const c = S.data.config;
  header.innerHTML = `<span class="h-title">Settings</span><span class="h-meta">Stroll ${esc(c.version)}</span>`;
  panel.innerHTML = `<div class="settings-view">
    <section class="set-group"><h3>General</h3>
      <div class="field"><label>Default folder</label>
        <div class="inline"><input type="text" id="set-cwd" value="${esc(c.defaultCwd)}"><button class="btn" data-set="pick-cwd">Browse…</button></div>
        <p class="help">Where sessions and hand-offs start when a to-do has no folder of its own.</p></div>
      <div class="field"><label>Claude Code</label>
        <p class="help">${c.claudeMissing ? '<span class="warn">Not found on your PATH.</span> Install it from claude.com/claude-code, then restart Stroll.' : esc(c.claudePath)}</p></div>
      ${toggle('set-reopen', c.sessions?.reopenOnStart !== false, 'Reopen sessions when Stroll starts', 'The sessions that were open when it quit (a restart, an update, the computer rebooting) start again, on the computer and the phone. Off, the Overview lists them to resume.')}
    </section>
    <section class="set-group"><h3>Terminal</h3>
      <div class="field two">
        <div><label>Font size</label><input type="number" id="set-font-size" min="9" max="24" value="${Number(c.terminal.fontSize) || 13}"></div>
        <div><label>Font</label><input type="text" id="set-font-family" value="${esc(c.terminal.fontFamily)}"></div>
      </div>
      ${IS_MAC ? toggle('set-option-meta', c.terminal.optionIsMeta, 'Use Option as Meta', 'Enables Option+Enter and Option+arrows in Claude Code. Leave it off if you type characters such as @ or # with Option.') : ''}
    </section>
    <section class="set-group"><h3>Layout</h3>
      <div class="field"><label>In the middle</label>
        <select id="set-stage">${[['console', 'Claude Code, with the journey on the side'], ['map', 'The journey: a click on someone opens them beside it']]
    .map(([v, l]) => `<option value="${v}" ${layout().stage === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Side panel</label>
        <select id="set-side">${[['open', 'Open: the journey, and the trail of what’s open'], ['strip', 'Narrow: a strip of who’s at work'], ['off', 'Hidden']]
    .map(([v, l]) => `<option value="${v}" ${layout().side === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <p class="help">With Claude Code in the middle, ${APP_KEY}O opens and narrows the side panel; with the journey in the middle, it shows and puts away what’s open beside it. ${APP_KEY}\\ hides the menu. Drag a column’s border to make it wider or narrower; double-click the border to put it back.</p></div>
    </section>
    <section class="set-group"><h3>Notifications</h3>
      ${toggle('set-n-enabled', c.notifications.enabled, 'Show notifications')}
      ${toggle('set-n-sound', c.notifications.sound, 'Play a sound')}
      ${toggle('set-n-needs', c.notifications.needsYou, 'When a session needs you', 'Permission prompts, questions and plans to approve.')}
      ${toggle('set-n-turns', c.notifications.finishedTurns, 'When a session finishes a turn', 'At most one every 20 seconds per session. Right-click a session to mute it.')}
      ${toggle('set-n-runs', c.notifications.backgroundRuns, 'When a background run finishes')}
    </section>
    <section class="set-group"><h3>Background runs</h3>
      ${toggle('set-connectors', c.background.includeConnectors, 'Let runs read Slack, Gmail and Google Drive', 'Read-only. Off by default: emails and messages are where an agent is most likely to meet planted instructions.')}
      <div class="field"><label>Model</label><input type="text" id="set-model" value="${esc(c.background.model || '')}" placeholder="Default (same as Claude Code)"></div>
      <div class="field"><label>Also allow without asking</label>
        <textarea id="set-extra-rules" rows="4" spellcheck="false" placeholder="One rule per line, e.g. Bash(python3 ~/scripts/read_tickets.py:*)">${esc((c.background.extraAllowedTools || []).join('\n'))}</textarea>
        <p class="help">Claude Code permission rules. Anything a run wants that isn't allowed asks you first; edits, pushes, PRs and sending messages are never allowed.</p></div>
    </section>
    <section class="set-group"><h3>Trails</h3>
      ${toggle('set-auto-condense', c.trails.autoCondense, 'Draft shorter notes when a trail’s notes get long', 'Claude rewrites them shorter, with the model of background runs, and the draft waits on the trail. The notes change only if you take it. <b>Condense</b> on a trail does the same when you ask.')}
      <div class="field"><label>Notes are long past</label><div class="inline"><input type="number" id="set-condense-words" min="200" max="20000" step="100" value="${longNotesWords()}" style="flex:none;width:110px"><span class="help" style="margin:0">words</span></div></div>
    </section>
    <section class="set-group"><h3>Phone access</h3>
      ${toggle('set-remote-enabled', c.remote.enabled, 'Reach Stroll from your phone', 'This is remote access to this computer. A paired phone can do what you do here, typing into sessions and approving what runs ask for included. Nothing runs on the phone, so this computer has to be on and awake: while something is working Stroll keeps it from going to sleep on its own, but closing the lid still stops everything.')}
      <div class="field"><label>Relay</label><input type="text" id="set-remote-relay" value="${esc(c.remote.relayUrl)}" placeholder="wss://…" spellcheck="false">
        <p class="help">Passes messages between this computer and your phones. They’re encrypted between the two, so the relay can’t read them.</p></div>
      <div class="field"><label>Notify phones</label><select id="set-remote-notify">
        ${[['away', 'When I’m not at Stroll on this computer'], ['always', 'Always, even about what I’m looking at here'], ['never', 'Never']].map(([v, text]) => `<option value="${v}" ${c.remote.notify === v ? 'selected' : ''}>${text}</option>`).join('')}</select>
        <p class="help">For phones that turned notifications on. “Not at Stroll” means its window isn’t in front, or this computer hasn’t been touched for a minute and a half. A phone with Stroll on screen isn’t notified in any case. A kind of notification turned off above, under Notifications, doesn’t reach phones either.</p></div>
      <div id="set-remote-live"></div>
    </section>
    <section class="set-group"><h3>Updates</h3>
      ${toggle('set-updates', c.updates.check, 'Check for updates automatically', 'Stroll checks its git repository every few hours.')}
      <div class="actions"><button class="btn" data-set="check-updates">${ICON.download}Check now</button><button class="btn ghost" data-set="whats-new">${ICON.sparkle}What’s new</button></div>
    </section>
  </div>`;

  const save = patch => api.invoke('config:set', patch).then(() => flash('Saved', null, { ms: 1500 })).catch(flashError);
  const bind = (sel, ev, fn) => panel.querySelector(sel).addEventListener(ev, fn);
  bind('#set-cwd', 'change', e => save({ defaultCwd: e.target.value.trim() }));
  bind('[data-set="pick-cwd"]', 'click', async () => {
    const d = await api.invoke('dialog:pickDir', $('#set-cwd').value);
    if (d) { $('#set-cwd').value = d; save({ defaultCwd: d }); }
  });
  bind('#set-font-size', 'change', e => save({ terminal: { fontSize: Math.min(24, Math.max(9, Number(e.target.value) || 13)) } }));
  bind('#set-font-family', 'change', e => save({ terminal: { fontFamily: e.target.value.trim() || 'Menlo, monospace' } }));
  if (IS_MAC) bind('#set-option-meta', 'change', e => save({ terminal: { optionIsMeta: e.target.checked } }));
  bind('#set-side', 'change', e => saveLayout({ side: e.target.value }));
  bind('#set-stage', 'change', e => setStage(e.target.value));
  bind('#set-n-enabled', 'change', e => save({ notifications: { enabled: e.target.checked } }));
  bind('#set-n-sound', 'change', e => save({ notifications: { sound: e.target.checked } }));
  bind('#set-n-needs', 'change', e => save({ notifications: { needsYou: e.target.checked } }));
  bind('#set-reopen', 'change', e => save({ sessions: { reopenOnStart: e.target.checked } }));
  bind('#set-n-turns', 'change', e => save({ notifications: { finishedTurns: e.target.checked } }));
  bind('#set-n-runs', 'change', e => save({ notifications: { backgroundRuns: e.target.checked } }));
  bind('#set-connectors', 'change', e => save({ background: { includeConnectors: e.target.checked } }));
  bind('#set-model', 'change', e => save({ background: { model: e.target.value.trim() || null } }));
  bind('#set-extra-rules', 'change', e => save({ background: { extraAllowedTools: e.target.value.split('\n').map(l => l.trim()).filter(Boolean) } }));
  bind('#set-auto-condense', 'change', e => save({ trails: { autoCondense: e.target.checked } }));
  bind('#set-condense-words', 'change', e => {
    const n = Math.min(20000, Math.max(200, Math.round(Number(e.target.value)) || 800));
    e.target.value = n;
    save({ trails: { condenseAtWords: n } });
  });
  bind('#set-remote-enabled', 'change', e => save({ remote: { enabled: e.target.checked } }));
  bind('#set-remote-relay', 'change', e => save({ remote: { relayUrl: e.target.value.trim() } }));
  bind('#set-remote-notify', 'change', e => save({ remote: { notify: e.target.value } }));
  bind('#set-remote-live', 'click', async e => {
    if (e.target.closest('[data-remote-pair]')) { pairPhoneModal(); return; }
    const test = e.target.closest('[data-remote-test]');
    if (test) { api.invoke('remote:testPush', test.dataset.remoteTest).then(() => flash('Sent. It should be on the phone in a moment.')).catch(flashError); return; }
    const row = e.target.closest('[data-remote-forget]');
    if (row && await confirmModal({ title: `Remove “${row.dataset.name}”?`, body: 'It can no longer reach this computer. Pair it again to bring it back.', confirm: 'Remove', danger: true })) {
      api.invoke('remote:forget', row.dataset.remoteForget);
    }
  });
  api.invoke('remote:get').then(renderRemote).catch(() => {});
  bind('#set-updates', 'change', e => save({ updates: { check: e.target.checked } }));
  bind('[data-set="whats-new"]', 'click', async () => {
    const info = await api.invoke('app:whatsNew', true);
    if (info) whatsNewModal(info, { all: true }); else flash('No release notes found');
  });
  bind('[data-set="check-updates"]', 'click', async () => {
    S.update = await api.invoke('app:checkUpdates');
    renderBanner();
    if (!S.update) flash('Stroll is up to date');
  });
}

// Phone access in Settings: whether this computer is reachable, and the phones paired with it.
function renderRemote(st) {
  S.remote = st;
  const box = $('#set-remote-live');
  if (!box) return;
  const line = !st.enabled ? '' : !st.relayUrl ? 'Set the relay to connect.'
    : st.state === 'online' ? 'Connected to the relay.' : st.state === 'connecting' ? 'Connecting…'
      : `<span class="warn">Not connected.</span> ${esc(st.error || '')}${st.error ? '.' : ''}`;
  box.innerHTML = `${line ? `<p class="help" style="margin:0 0 12px">${line}</p>` : ''}
    <div class="field"><label>Paired phones</label>
      ${st.devices.map(d => `<div class="device"><div class="main"><div class="title">${esc(d.name)}</div>
        <div class="sub">${d.connected ? 'Connected now' : d.lastSeenAt ? `Last here ${agoText(d.lastSeenAt)}` : 'Never connected'} · paired ${agoText(d.pairedAt)} · ${!d.notifies ? 'notifications off on the phone'
    : !d.lastPush ? 'notifications on' : d.lastPush.ok ? `notified ${agoText(d.lastPush.at)}` : `<span class="warn">last notification failed ${agoText(d.lastPush.at)}</span>`}</div></div>
        ${d.notifies ? `<button class="btn sm ghost" data-remote-test="${esc(d.id)}" title="Send this phone a notification now">Test</button>` : ''}
        <button class="btn sm ghost" data-remote-forget="${esc(d.id)}" data-name="${esc(d.name)}">Remove</button></div>`).join('') || '<p class="help" style="margin:0">None yet.</p>'}
    </div>
    <div class="actions" style="margin-top:12px"><button class="btn" data-remote-pair ${st.state === 'online' ? '' : 'disabled title="Connect to the relay first"'}>${ICON.plus}Pair a phone</button></div>`;
}

// The pairing code: scanned by the phone, it opens Stroll there and pairs it. It closes by
// itself when a phone has used it.
let pairingModal = null;
async function pairPhoneModal() {
  let p;
  try { p = await api.invoke('remote:pair'); } catch (err) { flashError(err); return; }
  const known = new Set((S.remote?.devices || []).map(d => d.id));
  modal(`
    <h2>Pair a phone</h2>
    <div class="sub">Scan this with the phone’s camera. It opens Stroll on the phone and pairs it with this computer. The code works once, for five minutes.</div>
    <img class="qr" src="${esc(p.qr)}" alt="Pairing code">
    <div class="field"><label>Or open this link on the phone</label><input type="text" readonly value="${esc(p.link)}" spellcheck="false"></div>
    <footer><button class="btn ghost" data-close>Cancel</button></footer>
  `, (m, close) => {
    const done = () => { pairingModal = null; close(); };
    pairingModal = { known, done };
    const cancel = () => { api.invoke('remote:cancelPair'); done(); };
    m.querySelector('[data-close]').addEventListener('click', cancel);
    m.querySelector('input').addEventListener('focus', e => e.target.select());
    m.addEventListener('keydown', e => { if (e.key === 'Escape') cancel(); });
    setTimeout(() => { if (pairingModal?.done === done && $('#modal-root img.qr')) { done(); flash('The pairing code expired'); } }, Math.max(0, p.expiresAt - Date.now()));
  });
}

api.on('remote:changed', st => {
  renderRemote(st);
  if (pairingModal && !$('#modal-root img.qr')) pairingModal = null; // closed by clicking outside it
  const added = pairingModal && st.devices.find(d => !pairingModal.known.has(d.id));
  if (added) { pairingModal.done(); flash(`Paired with ${added.name}`, null, { ms: 5000 }); }
});

// ---------- drag and drop ----------
// Dropping files on an open session types their paths, shell-quoted, like iTerm or Terminal
// (Claude Code attaches image paths). Drops never navigate the window.
const shellQuote = p => (/^[\w@%+=:,./-]+$/.test(p) ? p : `'${p.replace(/'/g, "'\\''")}'`);
document.addEventListener('dragover', e => {
  if (e.dataTransfer?.types?.includes(SECTION_MIME)) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = S.view.type === 'session' && session(S.view.id)?.live ? 'copy' : 'none';
});
document.addEventListener('drop', e => {
  if (e.dataTransfer?.types?.includes(SECTION_MIME)) return;
  e.preventDefault();
  const s = S.view.type === 'session' ? session(S.view.id) : null;
  if (!s?.live) { flash('Drop files on an open session to paste their paths'); return; }
  const files = [...(e.dataTransfer?.files || [])].map(f => { try { return api.pathForFile(f); } catch (_) { return ''; } }).filter(Boolean);
  const text = files.length
    ? files.map(shellQuote).join(' ')
    : (e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || '').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).join(' ');
  if (!text) return;
  api.send('session:write', s.id, `${text} `);
  terms.get(s.id)?.term.focus();
});

// Links in the UI open in the browser, never in the window.
document.addEventListener('click', e => {
  const a = e.target.closest('a[href]');
  if (!a) return;
  e.preventDefault();
  api.invoke('open:external', a.href);
}, true);

api.on('ui:error', msg => flash(msg, null, { error: true, ms: 10000 }));
api.on('ui:update', info => { S.update = info; if (S.data) renderBanner(); });
api.on('config:changed', cfg => {
  if (!S.data) return;
  S.data.config = cfg;
  applySidebarLayout();
  for (const e of terms.values()) {
    e.term.options.fontSize = Number(cfg.terminal.fontSize) || 13;
    e.term.options.fontFamily = cfg.terminal.fontFamily;
    e.term.options.macOptionIsMeta = cfg.terminal.optionIsMeta === true;
  }
  fitVisible();
  applyLayout();
  renderBanner();
  const rules = $('#set-extra-rules');
  if (rules && document.activeElement !== rules) rules.value = (cfg.background.extraAllowedTools || []).join('\n');
});

$('#settings-btn').addEventListener('click', () => navigate({ type: 'settings' }));

// ---------- layout: the menu, what's open in the middle, the side panel ----------
// Three columns. The menu and the side panel are dragged wider or narrower from their borders
// (a double-click puts a border back) and can be put away: the menu altogether, the side panel
// down to a strip of who's at work. The middle keeps room for Claude Code, whose diffs and
// tables wrap below about 90 columns: a window too narrow for all three shows the strip instead
// of the open panel until it's wider again.
// Or the other way round (`stage: 'map'`): the journey in the middle, and what's opened (by a
// click on someone, or from the menu) on the right, until it's put away again.
const LAYOUT = { menu: 'open', side: 'strip', menuWidth: 296, sideWidth: 380, sideTab: 'journey', stage: 'console', consoleWidth: null };
const MENU_W = [220, 440];
const SIDE_W = [280, 720];
const STRIP_W = 46;
const MAP_MIN = 300; // the journey's least width beside what's open
const CONSOLE_W = [420, 1600];
const clampW = (w, [lo, hi]) => Math.min(hi, Math.max(lo, Number(w) || lo));
const layout = () => ({ ...LAYOUT, ...(S.data?.config?.layout || {}) });
const centerMin = () => Math.round(90 * (Number(S.data?.config?.terminal?.fontSize) || 13) * 0.6) + 24;
let sideSqueezed = false; // the side panel is meant to be open, but the window is too narrow now
let consoleShown = false; // with the journey in the middle: what's open is showing beside it

function columns() {
  const L = layout();
  const menu = L.menu === 'closed' ? 0 : clampW(L.menuWidth, MENU_W);
  if (L.stage === 'map') {
    const want = clampW(L.consoleWidth || centerMin() + 40, CONSOLE_W);
    return { stage: 'map', menu, side: 'map', sideW: consoleShown ? Math.max(0, Math.min(want, innerWidth - menu - MAP_MIN)) : 0 };
  }
  const open = clampW(L.sideWidth, SIDE_W);
  sideSqueezed = L.side === 'open' && innerWidth - menu - open < centerMin();
  const side = sideSqueezed ? 'strip' : ['open', 'strip', 'off'].includes(L.side) ? L.side : 'strip';
  return { stage: 'console', menu, side, sideW: side === 'open' ? open : side === 'strip' ? STRIP_W : 0 };
}

function applyLayout() {
  if (!S.data) return;
  const c = columns();
  const app = $('#app');
  app.style.setProperty('--menu-w', `${c.menu}px`);
  app.style.setProperty('--side-w', `${c.sideW}px`);
  app.dataset.menu = c.menu ? 'open' : 'closed';
  app.dataset.side = c.side;
  app.dataset.stage = c.stage;
  app.dataset.console = c.stage === 'map' && !consoleShown ? 'hidden' : 'shown';
  // Keys typed with what's open put away mustn't land in a terminal nobody sees.
  if (app.dataset.console === 'hidden' && $('#main').contains(document.activeElement)) document.activeElement.blur();
  const stage = $('#stage-btn');
  stage.innerHTML = c.stage === 'map' ? ICON.terminal : ICON.map;
  stage.title = c.stage === 'map' ? 'Put Claude Code back in the middle' : 'Make the journey the main view: what you open shows beside it';
  renderDock();
}

function saveLayout(patch) {
  S.data.config.layout = { ...layout(), ...patch };
  applyLayout();
  api.invoke('config:set', { layout: patch }).catch(flashError);
}

function toggleMenu() { saveLayout({ menu: layout().menu === 'closed' ? 'open' : 'closed' }); }
function showConsole(on) {
  consoleShown = on;
  applyLayout();
  if (on && S.view.type === 'session') requestAnimationFrame(() => terms.get(S.view.id)?.term.focus());
}
function setStage(stage) {
  // Switching to the map shows it whole; switching back puts what was open in the middle again.
  consoleShown = false;
  saveLayout({ stage });
  if (stage === 'console' && S.view.type === 'session') requestAnimationFrame(() => terms.get(S.view.id)?.term.focus());
}
function toggleSide() {
  if (layout().stage === 'map') { showConsole(!consoleShown); return; }
  if (sideSqueezed) {
    flash(`The window is too narrow for the journey next to Claude Code. Make it wider, or hide the menu (${APP_KEY}\\).`, null, { ms: 5000 });
    return;
  }
  saveLayout({ side: layout().side === 'open' ? 'strip' : 'open' });
}

// A border dragged: the column follows the pointer within its limits, leaving the middle its
// room, and the width is kept when the pointer lets go. `which` says, for the columns as they
// are, which width that is: { key, prop, range, w0, room }.
function splitter(el, which, sign) {
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch (_) { /* a pointer that's already gone */ }
    el.classList.add('dragging');
    document.body.classList.add('resizing');
    const { key, prop, range, w0, room } = which(columns());
    const max = Math.max(range[0], Math.min(range[1], room));
    let w = w0;
    const move = ev => {
      w = Math.round(Math.min(max, Math.max(range[0], w0 + sign * (ev.clientX - e.clientX))));
      $('#app').style.setProperty(prop, `${w}px`);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.classList.remove('dragging');
      document.body.classList.remove('resizing');
      if (w !== w0) saveLayout({ [key]: w });
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  });
  el.addEventListener('dblclick', () => { const { key } = which(columns()); saveLayout({ [key]: LAYOUT[key] }); });
}
const middleMin = c => (c.stage === 'map' ? MAP_MIN : centerMin());
splitter($('#split-menu'), c => ({ key: 'menuWidth', prop: '--menu-w', range: MENU_W, w0: c.menu, room: innerWidth - c.sideW - middleMin(c) }), 1);
splitter($('#split-side'), c => (c.stage === 'map'
  ? { key: 'consoleWidth', prop: '--side-w', range: CONSOLE_W, w0: c.sideW, room: innerWidth - c.menu - MAP_MIN }
  : { key: 'sideWidth', prop: '--side-w', range: SIDE_W, w0: c.sideW, room: innerWidth - c.menu - centerMin() }), -1);
let layoutFrame = 0;
addEventListener('resize', () => { cancelAnimationFrame(layoutFrame); layoutFrame = requestAnimationFrame(applyLayout); });
$('#menu-hide').addEventListener('click', toggleMenu);
$('#menu-show').addEventListener('click', toggleMenu);
$('#menu-show-map').addEventListener('click', toggleMenu);
$('#console-hide').addEventListener('click', () => showConsole(false));
$('#stage-btn').addEventListener('click', () => setStage(layout().stage === 'map' ? 'console' : 'map'));
$('#dock-narrow').addEventListener('click', () => saveLayout({ side: 'strip' }));
$('#dock-widen').addEventListener('click', toggleSide);
$('#dock-head .dock-tabs').addEventListener('click', e => {
  const tab = e.target.closest('[data-dock-tab]');
  if (tab) saveLayout({ sideTab: tab.dataset.dockTab });
});

// ---------- the side panel: the journey, and the trail of what's open ----------
const ACTIVITY_LABEL = { read: 'Reading', write: 'Editing files', run: 'Running commands', agent: 'Working with an agent', think: 'Thinking' };
let journeyView = null; // the map, when the panel is open
let stripView = null; // the heads, when it's a strip

// What a walker tells another when they stop to chat: a few words on what their session is at,
// from the step it's on (a tool and what it's used on, or the prompt it was given).
const sayShort = (text, n = 30) => { const t = String(text || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const sayFile = path => String(path || '').replace(/["']/g, '').split(/[\\/]/).filter(Boolean).pop() || 'a file';
const SAY_STEP = [
  [/^(?:Edit|Write|MultiEdit|NotebookEdit)\b\s*(.*)/, m => `Editing ${sayFile(m[1])}`],
  [/^(?:Read|NotebookRead)\b\s*(.*)/, m => `Reading ${sayFile(m[1])}`],
  [/^(?:Grep|Glob|LS)\b\s*(.*)/, m => (m[1] ? `Looking for ${m[1]}` : 'Looking around the code')],
  [/^(?:Bash|BashOutput|Monitor)\b\s*(.*)/, m => (m[1] ? `Running ${m[1].split(' ').slice(0, 3).join(' ')}` : 'Running a command')],
  [/^(?:WebFetch|WebSearch)\b/, () => 'Reading up online'],
  [/^(?:Task|Agent)\b:?\s*(.*)/, m => (m[1] ? `Sent a helper to ${m[1]}` : 'Sent a helper out')],
];
function journeySay({ dot, step, title, run }) {
  if (run === 'done') return 'Left you a bag';
  if (run === 'failed') return 'Hit a snag, left you a note';
  if (dot === 'waiting') { const m = /permission to use (\S+)/.exec(step || ''); return m ? `Need your OK for ${m[1]}` : 'Waiting on you'; }
  if (dot === 'idle') return step ? sayShort(`Done: ${String(step).replace(/^\s*done\b[:.,!]?\s*/i, '')}`) : 'Done, your turn';
  if (dot === 'bg') return 'Waiting on a background job';
  if (dot === 'working') {
    const s = String(step || '').trim();
    if (s.startsWith('›')) return sayShort(`On it: ${s.slice(1)}`);
    for (const [re, f] of SAY_STEP) { const m = re.exec(s); if (m) return sayShort(f(m)); }
    return title ? sayShort(`Thinking about ${title}`) : 'Thinking it over';
  }
  return 'Taking a break';
}

// Who's out: the live sessions, oldest first, each with the trail it walks (none: base camp);
// then the background runs, as wanderers: those still running, and those finished that you
// haven't looked at yet (a bag they left).
function journeyPeople() {
  const here = S.view.type === 'session' ? S.view.id : null;
  return [...journeySessions(here), ...journeyRuns()];
}
function journeyRuns() {
  const open = S.view.type === 'run' ? S.view.id : null;
  return S.data.runs.filter(r => r.status === 'running' || (r.unseen && r.status !== 'reviewed'))
    .sort((a, b) => (a.startedAt || '').localeCompare(b.startedAt || ''))
    .map(r => {
      const tr = trail(r.trailId);
      const running = r.status === 'running';
      const status = r.pendingApproval ? 'Background run · needs your OK'
        : running ? `Background run · ${ACTIVITY_LABEL[r.activity] || 'Working'}`
          : r.status === 'ready' ? 'Finished: left a bag with what they found' : `${RUN_LABEL[r.status] || 'Stopped'}: left a bag with a note`;
      return {
        id: r.id, kind: 'run', title: r.title, dot: runDot(r), activity: r.activity || null, run: running ? 'running' : r.status === 'ready' ? 'done' : 'failed',
        current: r.id === open, status, preview: r.pendingApproval ? r.pendingApproval.detail || '' : running ? r.lastActivity || '' : plainText(r.result || r.error || '').slice(0, 160),
        approval: r.pendingApproval ? { id: r.pendingApproval.id, summary: r.pendingApproval.summary, detail: r.pendingApproval.detail || '', rule: r.pendingApproval.rule || null } : null,
        say: journeySay({ dot: runDot(r), step: r.pendingApproval ? `permission to use ${(r.pendingApproval.detail || '').split(' ')[0]}` : r.lastActivity, title: r.title, run: running ? 'running' : r.status === 'ready' ? 'done' : 'failed' }),
        trailId: tr ? tr.id : null, trailTitle: tr?.title || '', trailOrder: tr?.order ?? 0,
      };
    });
}
function journeySessions(here) {
  return S.data.sessions.filter(s => s.live)
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
    .map(s => {
      const dot = sessionDot(s);
      const out = dot === 'working' ? s.subagents || 0 : 0;
      const status = out ? `Out with ${out} subagent${out === 1 ? '' : 's'}` : dot === 'working' ? ACTIVITY_LABEL[s.activity] || 'Working'
        : dot !== 'none' ? TRAIL_PILL[dot] : s.status === 'starting' ? 'Starting' : 'Nothing to do';
      const tr = trail(s.trailId);
      return {
        id: s.id, title: s.title, dot, activity: s.activity || null, subagents: s.subagents || 0,
        bgAgents: (s.background || []).filter(t => t.kind === 'agent').length, finishedAt: s.finishedAt || null, starting: s.status === 'starting', current: s.id === here, preview: s.preview || '', status,
        say: journeySay({ dot, step: s.preview, title: s.title }),
        trailId: tr ? tr.id : null, trailTitle: tr?.title || '', trailOrder: tr?.order ?? 0,
      };
    });
}

// A trail's camp on the map, with the letters at its sign: the suggestions for its notes (and
// whether shorter notes are drafted).
function journeyCamp(t) {
  return {
    key: t.id, title: t.title, order: t.order ?? 0, condense: t.condense?.status === 'ready',
    letters: (t.suggestions || []).map(x => ({ id: x.id, text: x.text, replaces: x.replaces && t.notes.includes(x.replaces) ? x.replaces : null, from: x.sessionTitle || null })),
  };
}

// The open to-dos, for the boards in the camps: those on an active trail on its board, those on
// none at the base camp.
function journeyTodos() {
  const active = new Set(activeTrails().map(t => t.id));
  const now = Date.now();
  return S.data.todos.filter(t => t.status === 'open' && (!t.trailId || active.has(t.trailId))).sort(byOrder).map(t => {
    const due = Boolean(t.remindAt && !t.remindAck && Date.parse(t.remindAt) <= now);
    const when = t.startAt ? `${t.startMode === 'run' ? 'Hands off to a background run' : 'Starts a session'} ${slotText(t.startAt)}`
      : t.remindAt && !t.remindAck ? `${due ? 'Reminded you' : 'Reminds you'} ${slotText(t.remindAt)}` : '';
    return {
      id: t.id, title: t.title || 'Untitled to-do', trailId: t.trailId || null, preview: plainText(t.notes || '').slice(0, 140), when, due, starts: Boolean(t.startAt),
      takenBy: [...(t.sessionIds || []).filter(id => session(id)?.live), ...(t.runIds || []).filter(id => run(id)?.status === 'running')],
    };
  });
}

// A note dropped on someone on the map: the to-do is linked to their session and put in its message
// box, not sent: you read it there and press Enter.
async function journeyHandTodo(todoId, sessionId) {
  const t = todo(todoId);
  const s = session(sessionId);
  if (!t || !s?.live) return;
  const text = `Here's a to-do for you: “${t.title}”${t.notes?.trim() ? `\n\n${t.notes.trim()}` : ''}`;
  try {
    if (!s.todoIds.includes(todoId)) await api.invoke('session:link', sessionId, todoId);
    await api.invoke('session:paste', sessionId, text);
    navigate({ type: 'session', id: sessionId });
    flash(`Handed “${t.title}” to “${s.title || 'Untitled session'}”: it’s in the message box. Press Enter to send it.`, null, { ms: 6000 });
  } catch (e) { flash(`Couldn’t hand it over: ${e.message || e}`, null, { error: true }); }
}
// A note thrown in the fire: the to-do is done (asking first about its sessions, as anywhere).
// Resolves whether it was, for the note to come back out if not.
async function journeyDoneTodo(todoId) {
  const t = todo(todoId);
  if (!t) return false;
  try {
    const done = await setTodoDone(todoId, true);
    if (done) flash(`Done: “${t.title}”`, null, { ms: 7000, action: ['Undo', () => journeyUndoTodo(todoId)] });
    return done;
  } catch (e) { flashError(e); return false; }
}
async function journeyUndoTodo(todoId) {
  const t = todo(todoId);
  try {
    await api.invoke('todo:update', todoId, { status: 'open' });
    flash(`Back on the board: “${t?.title || 'the to-do'}”`, null, { ms: 3000 });
  } catch (e) { flashError(e); }
}
// Said to someone from their card on the map: pasted in their session's message box and sent.
async function journeyReply(sessionId, text) {
  const s = session(sessionId);
  try {
    await api.invoke('session:paste', sessionId, text, { submit: true });
    flash(`Sent to “${s?.title || 'Untitled session'}”`, { type: 'session', id: sessionId }, { ms: 3000 });
  } catch (e) { flashError(e); }
}
async function journeyLetter(trailId, suggestionId, accept) {
  try {
    await api.invoke('trail:suggestion', trailId, suggestionId, accept, null);
    if (accept) flash('Added to the notes', null, { ms: 1800 });
  } catch (e) { flashError(e); }
}
// The map's own settings (its sounds, its season), kept here at once so a render before the
// save comes back doesn't undo the click.
function journeySetting(patch) {
  S.data.config.journey = { ...S.data.config.journey, ...patch };
  api.invoke('config:set', { journey: patch }).catch(flashError);
}
async function journeyPostcard(dataUrl) {
  try {
    const r = await api.invoke('postcard:save', dataUrl);
    flash(r?.path ? `Postcard saved as ${r.path.split(/[\\/]/).pop()}, and copied` : 'Postcard copied: paste it anywhere', null, { ms: 4500 });
  } catch (e) { flashError(e); }
}
async function journeyMoveTodo(todoId, trailId) {
  const t = todo(todoId);
  if (!t) return;
  try {
    await api.invoke('todo:update', todoId, { trailId });
    flash(trailId ? `Moved “${t.title}” to “${trail(trailId)?.title || 'the trail'}”` : `Took “${t.title}” off its trail`, { type: 'todo', id: todoId });
  } catch (e) { flash(`Couldn’t move it: ${e.message || e}`, null, { error: true }); }
}
async function journeyAddTodo(title, trailId) {
  try {
    const t = await api.invoke('todo:add', { title, trailId });
    flash(`Pinned up “${title}”${trailId ? ` on “${trail(trailId)?.title || 'the trail'}”` : ''}`, t?.id ? { type: 'todo', id: t.id } : null);
  } catch (e) { flash(`Couldn’t add it: ${e.message || e}`, null, { error: true }); }
}
// A wanderer's question, answered at the gate on the map: as on the run's page.
async function journeyAnswer(runId, approvalId, decision, rule) {
  if (run(runId)?.pendingApproval?.id !== approvalId) return;
  try {
    await api.invoke('run:decide', approvalId, decision, rule);
    flash(rule ? `Allowed, and saved “${rule}” for future runs` : decision === 'allow' ? 'Allowed once' : 'Denied', { type: 'run', id: runId });
  } catch (e) { flash(`Couldn’t answer it: ${e.message || e}`, null, { error: true }); }
}

async function journeyMove(id, trailId) {
  const s = session(id);
  if (!s) return;
  const from = trail(s.trailId);
  try {
    await api.invoke('session:setTrail', id, trailId);
    const name = `“${s.title || 'Untitled session'}”`;
    flash(trailId ? `Moved ${name} to “${trail(trailId)?.title || 'the trail'}”` : `Took ${name} off “${from?.title || 'its trail'}”`, trailId ? { type: 'trail', id: trailId } : null);
  } catch (e) { flash(`Couldn’t move it: ${e.message || e}`, null, { error: true }); }
}
// A walker dropped on a tent: asked first. The answer goes back to the journey before the session
// is ended, so the walker goes into the tent it was dropped at.
async function journeyEnd(id) {
  const s = session(id);
  if (!s?.live) return false;
  const name = `“${s.title || 'Untitled session'}”`;
  const busy = sessionDot(s) === 'working';
  const ok = await confirmModal({ title: `End ${name}?`, body: `${busy ? 'It’s in the middle of a turn; ending it stops that. ' : ''}It goes under Closed, to resume.`, confirm: 'End session', danger: true });
  if (!ok || !session(id)?.live) return false;
  api.invoke('session:kill', id).then(
    () => flash(`Ended ${name}. It’s under Closed, to resume.`, { type: 'session', id }, { ms: 3000 }),
    e => flash(`Couldn’t end it: ${e.message || e}`, null, { error: true }),
  );
  return true;
}

function renderDock() {
  if (!S.data || !window.Journey) return;
  const side = $('#app').dataset.side;
  const map = side === 'map'; // the journey is in the middle
  const tab = !map && layout().sideTab === 'trail' ? 'trail' : 'journey';
  for (const b of document.querySelectorAll('[data-dock-tab]')) b.classList.toggle('active', b.dataset.dockTab === tab);
  $('#dock-journey').hidden = tab !== 'journey';
  $('#dock-trail').hidden = tab !== 'trail';
  const open = (id, kind) => navigate({ type: kind === 'run' ? 'run' : 'session', id });
  // A click on a camp's sign opens its trail; a right-click on the camp, the trail's menu.
  // A click on a camp's tent: a new session on its trail (the base camp's: on none). A walker
  // dropped on another trail's camp moves its session there; on any tent, ends it.
  // A note on a board opens its to-do; dropped on a tent, a session for it is filled in; on
  // someone, it's handed to their session; on another camp, it moves there.
  if (!journeyView) {
    journeyView = Journey.create($('#dock-journey'), {
      onOpen: open, onCamp: trailId => startModal([], { trailId }), onMove: journeyMove, onEnd: journeyEnd,
      onTodo: id => navigate({ type: 'todo', id }), onStartTodo: (id, trailId) => startModal([id], { trailId }),
      onHandTodo: journeyHandTodo, onMoveTodo: journeyMoveTodo, onAddTodo: journeyAddTodo,
      onTrail: trailId => navigate(trailId ? { type: 'trail', id: trailId } : { type: 'home' }), onAnswer: journeyAnswer,
      onTrailMenu: (e, trailId) => { closeMenu(); trailMenu(e, trailId, { open: true }); },
      onDoneTodo: journeyDoneTodo, onUndoTodo: journeyUndoTodo, onSendTodo: id => handoffModal([id]),
      onReply: journeyReply, onLastReply: id => api.invoke('session:lastReply', id), onLetter: journeyLetter,
      onSound: on => journeySetting({ sound: on }), onPostcard: journeyPostcard,
      sound: Boolean(S.data.config.journey?.sound),
      onSeason: season => journeySetting({ season }), season: S.data.config.journey?.season || 'auto',
      onTime: time => journeySetting({ time }), time: S.data.config.journey?.time || null,
    });
    // Where the computer is (from its time zone), for sunrise and sunset on the map.
    api.invoke('clock:place').then(p => journeyView?.place(p)).catch(() => {});
  }
  if (!stripView) stripView = Journey.create($('#dock-strip-people'), { mode: 'strip', onOpen: open });
  const people = journeyPeople();
  journeyView.sound(Boolean(S.data.config.journey?.sound));
  journeyView.season(S.data.config.journey?.season || 'auto');
  journeyView.time(S.data.config.journey?.time || null);
  journeyView.update(people, activeTrails().map(journeyCamp), journeyTodos());
  stripView.update(people);
  journeyView.visible(map || (side === 'open' && tab === 'journey'));
  stripView.visible(side === 'strip');
  const tr = dockTrail();
  $('#dock-trail-count').textContent = tr?.suggestions?.length ? String(tr.suggestions.length) : '';
  if (side === 'open' && tab === 'trail') renderDockTrail();
}

// The trail of what's open in the middle: a session's, a run's, a to-do's or a workflow's.
function dockTrail() {
  const v = S.view;
  const item = { session, run, todo, workflow }[v.type]?.(v.id);
  return trail(item?.trailId) || null;
}

// Its suggestions, answered here as on the trail's own page, and its notes to read. Built once
// per trail; state pushes patch it, and a suggestion being touched up is never redrawn.
function renderDockTrail() {
  const box = $('#dock-trail');
  const v = S.view;
  const tr = dockTrail();
  const set = (key, html) => { if (box.dataset.key !== key) { box.dataset.key = key; box.innerHTML = html; } };
  if (v.type === 'trail') { set('here', '<div class="dock-empty">This trail is open in the middle.</div>'); return; }
  if (!tr) {
    set(`none:${v.type}`, v.type === 'session'
      ? `<div class="dock-empty">This session isn’t on a trail. Sessions on a trail start with its notes, and suggest what the next one should know.<button class="btn sm" data-act="session-trail">${ICON.trail}Add to trail</button></div>`
      : '<div class="dock-empty">Open a session that’s on a trail to see the trail’s notes and suggestions here.</div>');
    return;
  }
  set(`trail:${tr.id}`, `<div class="dock-trail" data-trail-id="${esc(tr.id)}">
    <div class="dock-trail-head">${ICON.trail}<b id="dock-trail-title"></b><span class="spacer"></span><button class="btn sm ghost" data-goto-trail="${esc(tr.id)}">Open</button></div>
    <div id="dock-sugs"></div>
    <div><div class="dock-label">Notes</div><div class="dock-notes" id="dock-notes"></div></div>
  </div>`);
  $('#dock-trail-title').textContent = tr.title;
  const notes = $('#dock-notes');
  const shown = tr.notes.trim() ? lightMarkdown(tr.notes) : '<span class="hint">No notes yet. Open the trail to write them.</span>';
  if (notes.dataset.markup !== shown) { notes.innerHTML = shown; notes.dataset.markup = shown; }
  const sbox = $('#dock-sugs');
  const sugs = tr.suggestions || [];
  const swaps = x => Boolean(x.replaces && tr.notes.includes(x.replaces));
  const key = sugs.map(x => `${x.id}${swaps(x) ? '>' : ''}`).join(',');
  if (sbox.dataset.key === key) return;
  const edits = new Map([...sbox.querySelectorAll('[data-sugg]')].map(el => [el.dataset.sugg, el.querySelector('textarea').value]));
  sbox.dataset.key = key;
  sbox.innerHTML = !sugs.length ? '' : `<div class="suggestions"><div class="ap-head">${ICON.note}<b>Suggested for the notes</b></div>
    ${sugs.map(x => `<div class="sugg" data-sugg="${esc(x.id)}"${swaps(x) ? ' data-swap' : ''}>
      ${x.replaces ? `<div class="sugg-old">${swaps(x) ? 'Takes the place of' : 'The line it was to replace is gone, so this adds one. It was'}: <del>${esc(x.replaces)}</del></div>` : ''}
      <textarea rows="${Math.min(6, Math.max(2, Math.ceil(x.text.length / 42)))}" spellcheck="false">${esc(edits.get(x.id) ?? x.text)}</textarea>
      <div class="sugg-foot"><span class="h-meta">${x.sessionTitle ? `From “${esc(x.sessionTitle)}”` : agoText(x.createdAt)}</span><span class="spacer"></span>
        <button class="btn sm primary" data-act="sug-accept">${ICON.check}${swaps(x) ? 'Replace' : 'Add'}</button><button class="btn sm ghost" data-act="sug-dismiss">Dismiss</button></div>
    </div>`).join('')}</div>`;
}

(async () => {
  S.data = await api.invoke('state:get');
  S.update = S.data.update || null;
  applySidebarLayout();
  applyLayout();
  renderSidebar();
  if (sectionOpen('recent')) refreshRecent();
  renderBanner();
  navigate(pendingView || { type: 'home' }, { reveal: !!pendingView });
  // Once per version: what changed since the version this user last saw.
  const news = await api.invoke('app:whatsNew', false).catch(() => null);
  if (news && !$('#modal-root').children.length) whatsNewModal(news);
})();
