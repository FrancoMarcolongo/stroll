// The app's side of the keeper (keeper.js), the process sessions belong to: finds the one that
// is running or starts it, and gives sessions.js processes that look like node-pty's.
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const { PROTOCOL, readLines } = require('./keeper');

const START_MS = 10 * 1000;
const wait = ms => new Promise(r => setTimeout(r, ms));

function launch(socketPath) {
  const log = fs.openSync(path.join(path.dirname(socketPath), 'keeper.log'), 'w', 0o600);
  // `detached`: in a process group of its own, so nothing that ends Stroll reaches it.
  spawn(process.execPath, [path.join(__dirname, 'keeper.js'), socketPath], {
    cwd: os.homedir(), detached: true, stdio: ['ignore', log, log], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  }).unref();
  fs.closeSync(log);
}

// Emits 'hook' (id, event, body, about) and, when the keeper goes away on its own, 'lost'.
class KeeperClient extends EventEmitter {
  constructor(socketPath, { start = launch } = {}) {
    super();
    this.socketPath = socketPath;
    this.startKeeper = start;
    this.procs = new Map();
    this.socket = null;
    this.handled = null; // the last message handled since the last ack()
  }

  get connected() { return Boolean(this.socket); }

  // Resolves to the sessions it already has. Nothing else is delivered until listen().
  async connect() {
    let hello = await this.open().catch(() => null);
    if (hello && hello.v !== PROTOCOL) {
      // From another version of Stroll, and this one can't talk to it: its sessions end here
      // and are reopened, as after quitting.
      this.stop();
      for (const end = Date.now() + START_MS; fs.existsSync(this.socketPath) && Date.now() < end;) await wait(50);
      hello = null;
    }
    if (!hello) {
      this.startKeeper(this.socketPath);
      for (const end = Date.now() + START_MS; !hello && Date.now() < end;) {
        await wait(50);
        hello = await this.open().catch(() => null);
      }
    }
    if (!hello) throw new Error('The process that keeps sessions running didn’t start');
    this.handled = null; // the numbers of another keeper mean nothing to this one
    this.port = hello.port;
    this.token = hello.token;
    return hello.sessions;
  }

  open() {
    return new Promise((resolve, reject) => {
      const socket = net.connect(this.socketPath);
      let hello = null;
      socket.on('error', reject);
      socket.on('close', () => {
        reject(new Error('closed'));
        if (this.socket !== socket) return;
        this.socket = null;
        const procs = [...this.procs.values()];
        this.procs.clear();
        for (const p of procs) p.lost();
        this.emit('lost');
      });
      readLines(socket, m => {
        if (hello) { this.deliver(m); return; }
        hello = m;
        this.socket = socket;
        this.pid = m.pid;
        this.waiting = [];
        resolve(m);
      });
    });
  }

  // `server`: Stroll's own API, for the calls sessions make to it.
  listen(server) {
    this.send({ op: 'app', port: server.port, token: server.token });
    this.drain();
  }

  // After "started", the rest waits until whoever started it has heard: it may have ended already.
  deliver(m) {
    if (this.waiting) { this.waiting.push(m); return; }
    this.receive(m);
    if (m.t === 'started') { this.waiting = []; setImmediate(() => this.drain()); }
  }

  drain() {
    const missed = this.waiting || [];
    this.waiting = null;
    for (const m of missed) this.deliver(m);
  }

  send(m) { this.socket?.write(`${JSON.stringify(m)}\n`); }

  receive(m) {
    const p = this.procs.get(m.id);
    if (m.t === 'started') p?.settle(m.error);
    if (m.t === 'data') p?.data(m.data);
    if (m.t === 'exit') { this.procs.delete(m.id); p?.exit({ exitCode: m.code }); }
    if (m.t === 'hook') this.emit('hook', m.id, m.event, m.body, m.about);
    if (m.n) this.handled = m.n;
  }

  // What was handled so far is saved: the keeper doesn't have to tell it again.
  ack() {
    if (this.handled && this.connected) this.send({ op: 'ack', n: this.handled });
    this.handled = null;
  }

  // `ready` resolves once the process runs, and rejects if it can't start.
  spawn(id, file, args, { cols, rows, cwd, env }) {
    if (!this.connected) throw new Error('The process that keeps sessions running stopped. Restart Stroll.');
    const proc = this.adopt(id);
    proc.ready = new Promise((resolve, reject) => {
      proc.settle = error => {
        if (error) { this.procs.delete(id); reject(new Error(error)); } else resolve();
      };
    });
    this.send({ op: 'spawn', id, file, args, cols, rows, cwd, env });
    return proc;
  }

  // A process the keeper already has.
  adopt(id) {
    const proc = {
      data: () => {}, exit: () => {}, settle: () => {}, ready: Promise.resolve(),
      lost: () => { proc.settle('the process that keeps sessions running stopped'); proc.exit({ exitCode: null, lost: true }); },
      onData: cb => { proc.data = cb; },
      onExit: cb => { proc.exit = cb; },
      write: data => this.send({ op: 'write', id, data }),
      resize: (cols, rows) => this.send({ op: 'resize', id, cols, rows }),
      kill: () => this.send({ op: 'kill', id }),
    };
    this.procs.set(id, proc);
    return proc;
  }

  // Leaves the sessions running, for the Stroll that starts next.
  detach() {
    const socket = this.socket;
    this.socket = null;
    this.procs.clear();
    socket?.end();
  }

  // Ends the sessions and the keeper. A signal, because it has to go out while Stroll quits.
  stop() {
    this.detach();
    try { if (this.pid) process.kill(this.pid, 'SIGTERM'); } catch (_) { /* already gone */ }
  }
}

module.exports = { KeeperClient };
