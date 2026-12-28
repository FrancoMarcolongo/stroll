// The keeper: a small process of its own that the sessions belong to, so restarting Stroll
// doesn't end them. It starts them, keeps what they print, and has the local port they report
// to, which has to stay the same for as long as they run. What they report while Stroll is away
// waits here. It knows nothing else about Stroll, so that it rarely has to change: a session
// only ends with an update when PROTOCOL does.
//
// The app (keeper-client.js) talks to it over a Unix socket in Stroll's private data folder,
// one JSON message per line.
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const net = require('net');
const { Scrollback } = require('./scrollback');
const { parseLoose, readBody, sameToken } = require('./server');

const PROTOCOL = 1;
// Stroll quitting stops the keeper. If it crashed instead, sessions wait this long for it to
// come back: nobody would see them working after that.
const ALONE_MS = 10 * 60 * 1000;
const APP_WAIT_MS = 20 * 1000; // a session's call to Stroll's API, while Stroll restarts
const EXIT_WAIT_MS = 2000;

// Calls `onMessage` for each line that arrives on a socket.
function readLines(socket, onMessage) {
  let parts = []; // of a line that isn't complete: they can be megabytes, so joined only once
  socket.setEncoding('utf8');
  socket.on('data', chunk => {
    const lines = chunk.split('\n');
    for (const end of lines.slice(0, -1)) {
      const line = parts.concat(end).join('');
      parts = [];
      onMessage(JSON.parse(line));
    }
    parts.push(lines[lines.length - 1]);
  });
}

function fileSize(file) {
  try { return fs.statSync(file).size; } catch (_) { return 0; }
}

class Keeper {
  constructor({ spawn, onStopped = () => {}, aloneMs = ALONE_MS }) {
    this.spawn = spawn;
    this.onStopped = onStopped;
    this.aloneMs = aloneMs;
    this.token = crypto.randomBytes(24).toString('hex');
    this.sessions = new Map(); // id -> { proc, scroll, cols, rows, exited }
    this.app = null; // the socket Stroll is on
    this.api = null; // Stroll's own API: { port, token }
    this.held = new Map(); // n -> message Stroll hasn't said it handled and saved (hooks, exits)
    this.n = 0;
  }

  async start(socketPath) {
    this.http = http.createServer((req, res) => this.request(req, res).catch(e => this.reply(res, 500, { error: e.message })));
    await new Promise((ok, no) => this.http.once('error', no).listen(0, '127.0.0.1', ok));
    this.port = this.http.address().port;
    fs.rmSync(socketPath, { force: true }); // left by one that crashed
    this.net = net.createServer(socket => this.connected(socket));
    await new Promise((ok, no) => this.net.once('error', no).listen(socketPath, ok));
    this.waitForApp();
  }

  waitForApp() {
    clearTimeout(this.alone);
    this.alone = setTimeout(() => this.stop(), this.aloneMs);
  }

  connected(socket) {
    this.app?.destroy();
    this.app = socket;
    this.api = null;
    clearTimeout(this.alone);
    socket.on('error', () => { /* 'close' follows */ });
    socket.on('close', () => {
      if (this.app !== socket) return;
      this.app = null;
      this.api = null;
      if (!this.stopping) this.waitForApp();
    });
    readLines(socket, m => this.command(m));
    this.send({
      t: 'hello', v: PROTOCOL, pid: process.pid, port: this.port, token: this.token,
      sessions: [...this.sessions].map(([id, s]) => ({ id, cols: s.cols, rows: s.rows, ...s.scroll.snapshot() })),
    });
    for (const m of this.held.values()) this.send(m);
  }

  send(m) { this.app?.write(`${JSON.stringify(m)}\n`); }

  // For what Stroll can't miss: sent again when it's back, until it says it saved it.
  tell(m) {
    this.n += 1;
    const msg = { ...m, n: this.n };
    this.held.set(this.n, msg);
    this.send(msg);
  }

  command(m) {
    if (m.op === 'app') { this.api = { port: m.port, token: m.token }; return; }
    if (m.op === 'ack') {
      for (const [n, done] of this.held) {
        if (n > m.n) break;
        this.held.delete(n);
        if (done.t === 'exit' && this.sessions.get(done.id)?.exited) this.sessions.delete(done.id);
      }
      return;
    }
    if (m.op === 'spawn') { this.open(m); return; }
    const s = this.sessions.get(m.id);
    if (!s || s.exited) return;
    try {
      if (m.op === 'write') s.proc.write(m.data);
      if (m.op === 'resize') { s.proc.resize(m.cols, m.rows); s.cols = m.cols; s.rows = m.rows; }
      if (m.op === 'kill') s.proc.kill();
    } catch (_) { /* it just ended: its exit is on the way */ }
  }

  open({ id, file, args, cwd, env, cols, rows }) {
    let proc;
    try {
      proc = this.spawn(file, args, { name: env.TERM, cols, rows, cwd, env });
    } catch (e) {
      this.send({ t: 'started', id, error: e.message });
      return;
    }
    // Stroll knows it ended, since it's starting it again.
    for (const [n, m] of this.held) if (m.t === 'exit' && m.id === id) this.held.delete(n);
    const s = { proc, cols, rows, scroll: new Scrollback(), exited: false };
    this.sessions.set(id, s);
    this.send({ t: 'started', id });
    proc.onData(data => { s.scroll.push(data); this.send({ t: 'data', id, data }); });
    proc.onExit(({ exitCode }) => {
      s.exited = true;
      this.tell({ t: 'exit', id, code: exitCode });
      if (this.stopping) this.finishStop();
    });
  }

  reply(res, code, body) {
    if (res.headersSent) { res.destroy(); return; }
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  }

  // A session's hooks are answered here and passed on. Its calls to Stroll's API go through.
  async request(req, res) {
    if (!sameToken(req.headers['x-stroll-token'], this.token)) { this.reply(res, 401, { error: 'bad token' }); return; }
    const body = await readBody(req);
    const [kind, id, event] = req.url.split('/').filter(Boolean);
    if (req.method === 'POST' && kind === 'hook' && event) {
      const about = { at: new Date().toISOString() };
      if (event === 'SessionStart') about.transcriptSize = fileSize(parseLoose(body).transcript_path);
      this.tell({ t: 'hook', id, event, body, about });
      this.reply(res, 200, { ok: true });
      return;
    }
    for (const end = Date.now() + APP_WAIT_MS; !this.api && Date.now() < end;) await new Promise(r => setTimeout(r, 100));
    if (!this.api) { this.reply(res, 503, { error: 'Stroll is closed' }); return; }
    const { host, connection, 'content-length': _, 'transfer-encoding': __, ...headers } = req.headers;
    const out = http.request({ host: '127.0.0.1', port: this.api.port, method: req.method, path: req.url, headers: { ...headers, 'x-stroll-token': this.api.token, 'content-length': Buffer.byteLength(body) } }, r => {
      res.writeHead(r.statusCode, { 'Content-Type': 'application/json' });
      r.pipe(res);
    });
    out.on('error', e => this.reply(res, 503, { error: e.message }));
    out.end(body);
  }

  stop() {
    if (this.stopping) return;
    this.stopping = true;
    clearTimeout(this.alone);
    // First, so a Stroll that starts now gets a keeper of its own.
    this.net.close();
    this.http.close();
    for (const s of this.sessions.values()) if (!s.exited) try { s.proc.kill(); } catch (_) { /* gone */ }
    this.giveUp = setTimeout(() => this.finishStop(true), EXIT_WAIT_MS);
    this.finishStop();
  }

  finishStop(force = false) {
    if (!force && [...this.sessions.values()].some(s => !s.exited)) return;
    clearTimeout(this.giveUp);
    this.app?.destroy();
    this.onStopped();
  }
}

if (require.main === module) {
  const pty = require('node-pty');
  const keeper = new Keeper({ spawn: pty.spawn, onStopped: () => process.exit(0) });
  process.on('SIGTERM', () => keeper.stop());
  process.on('SIGHUP', () => { /* the terminal Stroll was started from closed */ });
  process.on('uncaughtException', e => console.error(new Date().toISOString(), e));
  keeper.start(process.argv[2]).catch(e => { console.error(e); process.exit(1); });
}

module.exports = { Keeper, PROTOCOL, readLines };
