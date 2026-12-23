// The local API sessions reach through Stroll's MCP: its token, and the workflow and session
// routes, on a throwaway Server with stand-in handlers.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Server, writeHookSettings } = require('../src/main/server');

test('server: workflow and session routes', async t => {
  const calls = [];
  const server = new Server();
  const port = await server.start({
    listWorkflows: () => [{ id: 'w1' }],
    updateWorkflow: (id, patch) => { calls.push(['update', id, patch]); return id !== 'w1' ? null : patch.mode ? { error: 'mode can only be changed in Stroll\'s window' } : { id, ...patch }; },
    startSession: b => { calls.push(['start', b]); return b.cwd === '/nope' ? { error: 'no' } : { id: 's2', title: b.title || null }; },
    stopSession: id => (id === 's1' ? { id, stopped: true } : null),
    listSessions: () => [{ id: 's1' }],
  });
  t.after(() => server.stop());
  const call = async (method, path, body, token = server.token) => {
    const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { 'X-Stroll-Token': token, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    return [r.status, await r.json()];
  };

  assert.equal((await call('GET', '/api/workflows', null, 'x'.repeat(server.token.length)))[0], 401);
  assert.deepEqual(await call('GET', '/api/workflows'), [200, [{ id: 'w1' }]]);
  assert.deepEqual(await call('PATCH', '/api/workflows/w1', { template: 'Hi' }), [200, { id: 'w1', template: 'Hi' }]);
  assert.equal((await call('PATCH', '/api/workflows/w1', { mode: 'run' }))[0], 400);
  assert.equal((await call('PATCH', '/api/workflows/w9', { template: 'Hi' }))[0], 404);
  assert.deepEqual(await call('GET', '/api/sessions'), [200, [{ id: 's1' }]]);
  assert.deepEqual(await call('POST', '/api/sessions', { prompt: 'Go', title: 'T' }), [200, { id: 's2', title: 'T' }]);
  assert.equal((await call('POST', '/api/sessions', { cwd: '/nope' }))[0], 400);
  assert.deepEqual(await call('POST', '/api/sessions/s1/stop'), [200, { id: 's1', stopped: true }]);
  assert.equal((await call('POST', '/api/sessions/s9/stop'))[0], 404);
  assert.deepEqual(calls.map(c => c[0]), ['update', 'update', 'update', 'start', 'start']);
});

test('server: trail create route', async t => {
  const server = new Server();
  const port = await server.start({ addTrail: b => ({ id: 't1', title: b.title, cwd: b.cwd || null }) });
  t.after(() => server.stop());
  const post = async body => {
    const r = await fetch(`http://127.0.0.1:${port}/api/trails`, { method: 'POST', headers: { 'X-Stroll-Token': server.token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return [r.status, await r.json()];
  };
  assert.deepEqual(await post({ title: 'Tickets', cwd: '/w' }), [200, { id: 't1', title: 'Tickets', cwd: '/w' }]);
  assert.equal((await post({ title: '  ' }))[0], 400);
});

test('hooks: a finished plan is caught without naming its tool, which would turn off the plan sidebar', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'stroll-test-')), 'hooks.json');
  writeHookSettings(file);
  const { matcher } = JSON.parse(fs.readFileSync(file, 'utf8')).hooks.PreToolUse[0];
  assert.ok(!matcher.includes('ExitPlanMode'));
  const caught = ['ExitPlanMode', 'AskUserQuestion', 'Task', 'Agent', 'TaskStop', 'ExitWorktree', 'Bash'].filter(t => new RegExp(matcher).test(t));
  assert.deepEqual(caught, ['ExitPlanMode', 'AskUserQuestion', 'Task', 'Agent']);
});
