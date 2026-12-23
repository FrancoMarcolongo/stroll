// What a terminal printed, kept to replay it when a view (re)attaches. The keeper has one per
// session, and so does the app, which gets the keeper's as it was when it connects.
const LIMIT = 2 * 1024 * 1024; // chars

// Private terminal modes (bracketed paste, focus reporting, cursor…) set by the TUI. Only the
// tail of a long session is kept, so these are re-applied on replay.
const MODE_RE = /\x1b\[\?([\d;]+)([hl])/g;
const NO_REPLAY_MODES = new Set(['47', '1047', '1049']); // alternate screen would hide the replay

class Scrollback {
  constructor({ chunks = [], seq = 0, modes = [] } = {}) {
    this.chunks = [...chunks];
    this.size = chunks.reduce((n, c) => n + c.length, 0);
    this.seq = seq;
    this.modes = new Map(modes);
  }

  push(data) {
    this.seq += 1;
    this.chunks.push(data);
    this.size += data.length;
    while (this.size > LIMIT && this.chunks.length > 1) this.size -= this.chunks.shift().length;
    for (const m of data.matchAll(MODE_RE)) for (const n of m[1].split(';')) this.modes.set(n, m[2]);
  }

  // `tail`: only about that many chars from the end (whole chunks).
  text(tail = 0) {
    if (!(tail > 0)) return this.chunks.join('');
    let from = this.chunks.length;
    for (let size = 0; from > 0 && size < tail; from -= 1) size += this.chunks[from - 1].length;
    return this.chunks.slice(from).join('');
  }

  modeText() {
    return [...this.modes].filter(([n]) => !NO_REPLAY_MODES.has(n)).map(([n, v]) => `\x1b[?${n}${v}`).join('');
  }

  // In its chunks, so the copy drops its oldest output, and serves a tail, as this one does.
  snapshot() { return { chunks: this.chunks, seq: this.seq, modes: [...this.modes] }; }
}

module.exports = { Scrollback };
