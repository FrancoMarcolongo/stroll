// The process sessions belong to, across restarts of Stroll: a real keeper and the app's client
// for it, with stand-in terminals.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Keeper } = require('../src/main/keeper');
const { KeeperClient } = require('../src/main/keeper-client');
const { Server } = require('../src/main/server');
const { Sessions } = require('../src/main/sessions');
const { Store } = require('../src/main/store');

const until = async check => { for (let i = 0; i < 200 && !check(); i += 1) await new Promise(r => setTimeout(r, 10)); assert.ok(check(), String(check)); };

async function setup(t, opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stroll-keeper-'));
  const ptys = [];
  const spawn = (file, args, o) => {
    if (file === '/missing') throw new Error('posix_spawnp failed.');
    const p = { args, ...o, typed: '', killed: false, onData: cb => { p.print = cb; }, onExit: cb => { p.end = code => cb({ exitCode: code }); if (file === '/gone') p.end(127); }, write: d => { p.typed += d; }, resize: (c, r) => { p.cols = c; p.rows = r; }, kill: () => { p.killed = true; p.end(0); } };
    ptys.push(p);
    return p;
  };
  const made = { ptys, stopped: false, socket: path.join(dir, 'keeper.sock') };
  made.keeper = new Keeper({ spawn, onStopped: () => { made.stopped = true; }, ...opts });
  await made.keeper.start(made.socket);
  t.after(() => made.keeper.stop());
  // One start of Stroll, on the same saved state every time.
  made.stroll = async () => {
    const store = new Store(path.join(dir, 'state.json'));
    const client = new KeeperClient(made.socket, { start: () => assert.fail('started a second keeper') });
    const config = { claudePath: '/claude', defaultCwd: dir, envPath: process.env.PATH };
    const sessions = new Sessions({ store, config, paths: { mcpConfig: 'm', hookSettings: 'h' }, keeper: client });
    const events = [];
    sessions.on('attention', (id, message) => events.push(message));
    sessions.on('failed', (id, message) => events.push(message));
    client.on('hook', (id, event, body, about) => sessions.handleHook(id, event, JSON.parse(body), about));
    store.on('saved', () => client.ack());
    sessions.adopt(await client.connect());
    client.listen({ port: 0, token: '' });
    const leave = () => { store.flush(); sessions.stop({ keep: true }); };
    // Gone without saving or saying what it handled.
    const crash = () => { store.flush = () => {}; client.detach(); };
    t.after(leave);
    return { store, client, sessions, events, config, leave, crash };
  };
  made.hook = (id, event, body, token = made.keeper.token) => fetch(`http://127.0.0.1:${made.keeper.port}/hook/${id}/${event}`, { method: 'POST', headers: { 'X-Stroll-Token': token }, body: JSON.stringify(body) });
  return made;
}

test('keeper: a session keeps working while Stroll restarts, and nothing it did is missed', async t => {
  const k = await setup(t);
  const before = await k.stroll();
  const id = await before.sessions.create({ title: 'Work', cwd: '.' });
  const closed = await before.sessions.create({ title: 'Ends meanwhile' });
  assert.equal(k.ptys[0].cwd, process.cwd()); // the keeper runs in another folder
  assert.equal(k.ptys[0].env.STROLL_PORT, String(k.keeper.port));
  k.ptys[0].print('\x1b[?2004hbefore ');
  await k.hook(id, 'UserPromptSubmit', { prompt: 'go' });
  await until(() => before.store.session(id).status === 'working' && before.sessions.buffer(id).data);
  before.sessions.resize(id, 150, 50);
  const transcript = path.join(path.dirname(k.socket), 't.jsonl');
  fs.writeFileSync(transcript, '');
  await k.hook(id, 'SessionStart', { transcript_path: transcript, source: 'compact' });
  await until(() => before.store.session(id).transcriptPath);
  fs.appendFileSync(transcript, `${JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'u1', name: 'Monitor', input: { description: 'Watch' } }] } })}\n`);
  before.sessions.syncBackground(id); // read the call, not its result
  before.leave();
  await until(() => !k.keeper.app);

  k.ptys[0].print('while away');
  await k.hook(id, 'Stop', { last_assistant_message: 'All done' });
  fs.appendFileSync(transcript, `${JSON.stringify({ type: 'user', toolUseResult: { taskId: 'm1' }, message: { content: [{ type: 'tool_result', tool_use_id: 'u1' }] } })}\n`);
  const back = new Date().toISOString();

  const after = await k.stroll();
  await until(() => after.events.length);
  assert.deepEqual(after.events, ['All done']);
  const s = after.store.session(id);
  assert.deepEqual([s.live, s.status, s.restorable], [true, 'idle', false]);
  assert.ok(s.finishedAt <= back); // when it finished, not when Stroll heard
  assert.deepEqual(s.background.map(b => b.label), ['Watch']);
  const { data, modes, cols } = after.sessions.buffer(id);
  assert.deepEqual([data, modes, cols], ['\x1b[?2004hbefore while away', '\x1b[?2004h', 150]);
  assert.equal(after.sessions.buffer(id, 5).data, 'while away'); // a phone still gets only the end
  after.sessions.write(id, 'hi');
  await until(() => k.ptys[0].typed === 'hi');
  after.leave();
  k.ptys[1].end(0);
  const again = await k.stroll();
  await until(() => !again.store.session(closed).live);
  assert.equal(again.store.session(closed).restorable, false); // it ended: nothing to reopen
  assert.ok(!again.events.includes('All done')); // what was handled isn't told again
});

test('keeper: after a crash, Stroll knows a session it had just started and hears again what it hadn’t saved', async t => {
  const k = await setup(t);
  const before = await k.stroll();
  const todo = before.store.addTodo({ title: 'Later' });
  before.store.setTodoStart(todo.id, { startAt: '2030-01-01T00:00:00.000Z' });
  const starting = before.sessions.create({ title: 'Work', todoIds: [todo.id] });
  before.store.flush = () => {}; // nothing after this is saved
  const id = await starting;
  await k.hook(id, 'Stop', { last_assistant_message: 'All done' });
  await until(() => before.events.length);
  before.crash();
  const transcript = path.join(path.dirname(k.socket), 't.jsonl');
  await k.hook(id, 'SessionStart', { transcript_path: transcript, source: 'startup' });
  const line = o => fs.appendFileSync(transcript, `${JSON.stringify(o)}\n`);
  line({ type: 'user', toolUseResult: { backgroundTaskId: 'b1' }, message: { content: [] } });
  const after = await k.stroll();
  await until(() => after.events.length);
  assert.deepEqual([after.events, after.store.session(id).live, k.ptys[0].killed], [['All done'], true, false]);
  assert.deepEqual([after.store.todo(todo.id).startAt, after.store.todo(todo.id).sessionIds], [null, [id]]); // not started again
  await until(() => after.store.session(id).transcriptPath);
  after.sessions.syncBackground(id);
  assert.deepEqual(after.store.session(id).background.map(b => b.id), ['b1']);
});

test('keeper: a restart at the home folder’s trust prompt still answers it', async t => {
  const k = await setup(t);
  const before = await k.stroll();
  await before.sessions.create({ title: 'Home', cwd: os.homedir() });
  k.ptys[0].print('❯ No, exit\r\n  Yes, I trust this folder');
  before.crash();
  await k.stroll();
  await until(() => k.ptys[0].typed === '\x1b[B');
  k.ptys[0].print('  No, exit\r\n❯ Yes, I trust this folder');
  await until(() => k.ptys[0].typed === '\x1b[B\r');
});

test('keeper: quitting ends the sessions; so does Stroll never coming back', async t => {
  const k = await setup(t, { aloneMs: 50 });
  const app = await k.stroll();
  await app.sessions.create({ title: 'Work' });
  await new Promise(r => setTimeout(r, 80));
  assert.equal(k.ptys[0].killed, false); // only counts while Stroll is away
  app.client.detach();
  await until(() => k.stopped);
  assert.ok(k.ptys[0].killed);
  assert.ok(!fs.existsSync(k.socket));
});

test('keeper: a session that can’t start says why, and one it lost can be resumed', async t => {
  const k = await setup(t);
  const app = await k.stroll();
  app.config.claudePath = '/missing';
  const todo = app.store.addTodo({ title: 'Later' });
  const startAt = '2030-01-01T00:00:00.000Z';
  app.store.setTodoStart(todo.id, { startAt });
  const unchanged = () => assert.deepEqual([app.store.state.sessions, todo.sessionIds, todo.startAt], [[], [], startAt]);
  await assert.rejects(app.sessions.create({ title: 'Bad', todoIds: [todo.id] }), /Couldn't start Claude Code: posix_spawnp failed/);
  unchanged();
  const { flush } = app.store;
  app.store.flush = () => { throw new Error('ENOSPC'); };
  await assert.rejects(app.sessions.create({ title: 'Bad', todoIds: [todo.id] }), /ENOSPC/);
  app.store.flush = flush;
  unchanged();
  app.config.claudePath = '/claude';
  const id = await app.sessions.create({ title: 'Work' });
  assert.equal(k.ptys.length, 1); // the failed ones never ran
  app.config.claudePath = '/gone';
  await app.sessions.create({ title: 'Ends at once' });
  assert.equal(app.events.length, 0); // whoever started it hears that first
  await until(() => app.events.length);
  assert.match(app.events[0], /exited right away \(code 127\)/);
  app.config.claudePath = '/claude';
  k.keeper.app.destroy();
  await until(() => !app.store.session(id).live);
  assert.equal(app.store.session(id).restorable, true);
  await assert.rejects(app.sessions.create({ title: 'Now' }), /Restart Stroll/);
});

test('keeper: a call to Stroll’s API waits for a restart, and needs the token', async t => {
  const k = await setup(t);
  const call = token => fetch(`http://127.0.0.1:${k.keeper.port}/api/todos`, { method: 'POST', headers: { 'X-Stroll-Token': token }, body: JSON.stringify({ title: 'Añadir' }) });
  assert.equal((await call('x'.repeat(k.keeper.token.length))).status, 401);
  assert.equal((await k.hook('s1', 'Stop', {}, 'nope')).status, 401);
  const waiting = call(k.keeper.token);
  const server = new Server();
  const port = await server.start({ addTodo: b => ({ id: 't1', title: b.title }) });
  t.after(() => server.stop());
  const client = new KeeperClient(k.socket);
  await client.connect();
  client.listen({ port, token: server.token });
  t.after(() => client.detach());
  const r = await waiting;
  assert.deepEqual([r.status, await r.json()], [200, { id: 't1', title: 'Añadir' }]);
});
