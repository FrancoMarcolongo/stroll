// The journey: every live session is a walker, and where they stand says what they're doing.
// In the middle is the hub, where the work happens; close around it, a clearing in the woods for
// each trail, its camp, there even with nobody out (and the base camp for sessions on no trail).
// A click on a camp's tent starts a new session on that trail; on its sign, opens the trail (a
// right-click on the camp, the trail's menu). A session's walker can be picked
// up: dropped on another trail's camp, the session moves to that trail; on any tent, it ends
// (once you say so). Dropped anywhere else, it makes for the nearest path and goes on from there,
// grumbling if you left it in the woods.
// Each camp has a notice board with its trail's open to-dos pinned on it (the base camp's: those on
// no trail), a tab on a note in the colours of whoever is on it. A note opens its to-do; taken down
// and dropped on a tent, a session for it is filled in; on someone, it's handed to their session
// (linked, and put in its message box to send); on another camp, the to-do moves there. A click on
// the board itself pins up a new one. A wanderer waiting at the gate is answered in a card by it.
// Some of the scenery answers a click too: the fire throws sparks, a stone skips on the pond (and a
// fish may jump), a tree shakes off a few leaves (and maybe a bird), a firefly at night flies off.
// A note thrown in the fire is done (for a few seconds, a click on the smoke pulls it back out); one
// dropped on the gate is handed off to a background run. Someone on the deck or at the gate gets a
// card by them: what they said last, and a reply sent from there. Letters hang on a camp's sign
// while sessions have lines to suggest for its notes. Your dog naps by the base camp's tent and
// goes to sit with whoever needs you; a click on it takes you to them. Rain hangs over a camp
// whose run went wrong until you've looked. The seasons follow the date (or the dial in the
// corner). Once in a long while something comes by the hub, rare enough to forget it can: a deer
// or a rabbit by day, an owl or a falling star by night; birds fly over every few minutes. Rarer
// still, an eclipse of the sun turns the light amber, with the moon crossing the sun in the pond.
// The light follows the time of day: the sun where you are (Auto: sunrise and sunset from the time
// zone's place), the map's own day by the clock (Standard), or a time you pick (Manual), on the
// dial beside the season's. Shadows swing round with the sun, clouds come and go by the hour, mist
// lies some mornings, and the sun (or the moon) crosses the pond.
// In the other corner: the map's sounds (off unless turned on) and a postcard of it.
// Each clearing's
// winding path comes into the hub from off to one side, so the trails' paths cross one another.
// Walkers live in their trail's clearing and walk to the hub to work, the shortest way along the
// paths:
//
//   thinking            wandering the paths, round the hub and over the crossings
//   reading, searching  at the map board, pointing
//   editing             sitting on the rock, writing in a notebook
//   running commands    at the campfire
//   with subagents      wandering with a pet for each subagent out
//   needs you           at the closed gate, with a "!"
//   in the background   fishing at the pond
//   your turn           resting on the deck in the hub, with a tick; once seen, a few
//                       minutes more with a hot drink, in case another message comes
//   nothing to do       back in their clearing, dozing by the tent
//
// A session's walker comes out of its tent when the session starts or is resumed, and goes back
// in when it ends.
//
// Subagents and agents running in the background are pets that follow their walker.
//
// Background runs (workflows, hand-offs) are wanderers: loaded with a big pack and a stick, they
// come out of the woods by their trail's clearing, work at the stations like anyone (at the gate
// when they need your OK), and when they're done they leave a bag in the clearing and go back
// into the woods. The bag stays until you open the run; a click on it does.
//
// Walkers who cross on the way stop to say hello, and a word each about their session; those at
// the same spot talk like that now and then too.
// The whole map always fits the panel: the hub takes
// the room there is, and the more clearings, the smaller it's all drawn. Everything is drawn in
// code at one art pixel per pixel, then blown up by a whole number of screen pixels so it stays
// sharp; names go on top at screen resolution. A walker's looks come from the session's id.
// Nothing here knows about Stroll's state: app.js hands it the people.
(function () {
  const MIN_CLEAR_W = 84; // a clearing needs this much width
  // The map's lettering (its face is in styles.css), asked for up front: a canvas doesn't load a
  // font by itself. Until it's in, the system font stands in.
  const MAP_FONT = '"Pixelify Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  if (document.fonts) for (const weight of [500, 600]) document.fonts.load(`${weight} 12px "Pixelify Sans"`).catch(() => {});
  const MIN_DWELL = 3000; // ms at a work spot before walking to the next, so it doesn't dart about
  const ENDING_MS = 8000; // dropped on a tent: how long it stays in there for the session to end
  const GRAWLIX = ['@!¬', '#@!', '%&@!', '¬#@%!', '@#*!'];
  const LINGER = 3 * 60 * 1000; // how long someone who's finished stays in the hub once seen
  const HEAD_H = 22; // the strip: a head and shoulders per person

  // ---------- looks ----------
  const SKIN = ['#f3cfae', '#e6b48d', '#c98d66', '#a06a47', '#73492f'];
  const HAIR = ['#2b1d14', '#5a3825', '#a5662f', '#d9b46a', '#e3ddd1', '#9a3b2e', '#3a4357', '#1f2a44'];
  const SHIRT = ['#3f6fb5', '#b5523f', '#3f9b6f', '#8a5bb5', '#c79a3a', '#4a5568', '#b5407e', '#2f8f9d'];
  const PANTS = ['#3b4256', '#4a3f35', '#2f3a4a', '#5a5048', '#384a3a'];
  const HATC = ['#c0473a', '#d9a23b', '#3f7fb5', '#5c9b5a', '#e6e0d0', '#8a5bb5', '#d9783b'];
  const PACK = ['#8b5e3c', '#a0503c', '#4f6b3a', '#3c5a8b', '#7a6a4f', '#b07a2a'];
  const FUR = ['#c08a4f', '#e8dcc6', '#9aa0a8', '#a5662f', '#d9b46a', '#e0a060'];
  const HATS = ['cap', 'beanie', 'bucket', 'bandana', 'none', 'pony'];
  const CLOAK = ['#4f6b4a', '#4a5a7a', '#6a4a66', '#8a4f3a', '#3f6a6a', '#6b6a3f'];
  const LEATHER = ['#7a5534', '#8a6a3f', '#6b4a35'];
  const ROLL = ['#d8c9a0', '#b8574a', '#7f9fc0', '#9ab27a', '#d9a55a']; // bedrolls, lighter than the cloaks

  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function looksOf(id) {
    const h = hash(String(id));
    const g = hash(`${id}~`);
    return {
      skin: SKIN[h % SKIN.length], hair: HAIR[(h >>> 3) % HAIR.length], shirt: SHIRT[(h >>> 7) % SHIRT.length],
      pants: PANTS[(h >>> 11) % PANTS.length], hat: HATS[(h >>> 14) % HATS.length], hatColor: HATC[(h >>> 17) % HATC.length],
      pack: PACK[(h >>> 20) % PACK.length], fur: g % FUR.length, phase: (g >>> 5) % 64, lap: (g >>> 11) % 2 ? 1 : -1,
    };
  }

  // A wanderer: the same face, under a hood, in a travelling cloak with a bedroll on the pack.
  function wandererLooks(id) {
    const h = hash(`${id}^`);
    return { ...looksOf(id), shirt: CLOAK[h % CLOAK.length], pack: LEATHER[(h >>> 8) % LEATHER.length], roll: ROLL[(h >>> 4) % ROLL.length] };
  }

  function shade(hex, f = 0.78) {
    const n = parseInt(hex.slice(1), 16);
    const d = v => Math.max(0, Math.min(255, Math.round(v * f)));
    return `rgb(${d(n >> 16)},${d((n >> 8) & 255)},${d(n & 255)})`;
  }
  const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

  // What a walker is up to, from the session: its dot (as in the sidebar), its activity and
  // whether it has subagents out.
  function poseOf(p) {
    if (p.kind === 'run') {
      if (p.run !== 'running') return 'drop';
      if (p.dot === 'waiting') return 'waiting';
      return p.activity && p.activity !== 'agent' ? p.activity : 'think';
    }
    if (p.dot === 'waiting') return 'waiting';
    if (p.dot === 'idle') return 'done';
    if (p.dot === 'working') return p.subagents > 0 ? 'agent' : p.activity === 'agent' ? 'think' : p.activity || 'think';
    if (p.dot === 'bg') return 'bg';
    if (p.starting) return 'start';
    // Seen, but just finished: a while on the deck in case another message comes, then home.
    if (p.finishedAt && Date.now() - Date.parse(p.finishedAt) < LINGER) return 'linger';
    return 'rest';
  }
  const SPOT_OF = { waiting: 'gate', read: 'board', write: 'rock', run: 'fire', bg: 'pond', think: 'ring', agent: 'ring', done: 'lounge', linger: 'lounge', rest: 'rest', start: 'start', drop: 'drop' };
  const HUB_SPOTS = new Set(['gate', 'board', 'rock', 'fire', 'pond', 'lounge', 'ring']);
  // What each spot in the hub stands for, said when the pointer is over it: its name, what someone
  // there is doing, and the dot that goes with it.
  const PLACE = {
    board: ['Map board', 'Reading and searching', 'working'],
    rock: ['Rock', 'Editing', 'working'],
    fire: ['Campfire', 'Running commands', 'working'],
    gate: ['Gate', 'Needs you', 'waiting'],
    pond: ['Pond', 'Something running in the background', 'bg'],
    lounge: ['Deck', 'Finished: your turn', 'idle'],
  };
  const WORK = new Set(['ring', 'board', 'rock', 'fire']);

  // ---------- sprites: rows of letters, a letter per art pixel ----------
  // h hair, s skin, e eye, c shirt, C its shade, p trousers, o shoes, b backpack, B its shade.
  // Rows 0–13 are the body; hats may add rows -2 and -1 above. An outline is added around it.
  const BODY = {
    down: ['...hhhhhh...', '..hhhhhhhh..', '.hhhhhhhhhh.', '.hhhsssshhh.', '.hssssssssh.', '.hssessessh.', '..ssssssss..', '...ssssss...',
      '..CccccccC..', '.CccccccccC.', '.CccccccccC.', '.s.pppppp.s.'],
    up: ['...hhhhhh...', '..hhhhhhhh..', '.hhhhhhhhhh.', '.hhhhhhhhhh.', '.hhhhhhhhhh.', '.hhhhhhhhhh.', '..hhhhhhhh..', '...ssssss...',
      '..cbbbbbbc..', '.CcbbbbbbcC.', '.CcBBBBBBcC.', '.s.pppppp.s.'],
    right: ['...hhhhhh...', '..hhhhhhhh..', '.hhhhhhhhhh.', '.hhhhhhhsss.', '.hhhhssssss.', '.hhhssssess.', '..hhssssss..', '....sssss...',
      '..bbccccc...', '.bbbccCcc...', '.bbbccCcc...', '..b.ppsp....'],
  };
  const LEGS = {
    down: { stand: ['...pp..pp...', '...oo..oo...'], a: ['...pp..oo...', '...oo.......'], b: ['...oo..pp...', '.......oo...'], sit: ['..pppppppp..', '..oo....oo..'] },
    up: { stand: ['...pp..pp...', '...oo..oo...'], a: ['...pp..oo...', '...oo.......'], b: ['...oo..pp...', '.......oo...'], sit: ['..pppppppp..', '..oo....oo..'] },
    right: { stand: ['....pp......', '....ooo.....'], a: ['...p..p.....', '..oo...oo...'], b: ['....pp......', '....ooo.....'], sit: ['....pppppp..', '.........oo.'] },
  };
  // Hats and hair, laid over the head: row number → row.
  const HAT = {
    cap: { down: { 0: '...tttttt...', 1: '..tttttttt..', 2: '.tttttttttt.', 3: '.TTTTTTTTTT.' }, up: { 0: '...tttttt...', 1: '..tttttttt..', 2: '.tttttttttt.' }, right: { 0: '...tttttt...', 1: '..tttttttt..', 2: '.tttttttttTT' } },
    beanie: { all: { '-1': '.....TT.....', 0: '...tttttt...', 1: '..tttttttt..', 2: '.tTtTtTtTtT.' } },
    bucket: { all: { '-1': '....tttt....', 0: '...tttttt...', 1: '..tttttttt..', 2: 'TTTTTTTTTTTT' } },
    bandana: { down: { 1: '..tttttttt..', 2: '.tttttttttt.' }, up: { 1: '..tttttttt..', 2: '.tttttttttt.', 3: '.....tt.....' }, right: { 1: '..tttttttt..', 2: '.tttttttttt.', 3: 't...........', 4: 't...........' } },
    none: {},
    pony: { up: { 7: '.....hh.....', 8: '.....hh.....', 9: '.....hh.....' }, right: { 3: 'h...........', 4: 'h...........', 5: 'h...........', 6: 'h...........' } },
  };
  // Wanderers, 16 wide with rows -4..11 (the bedroll rides above the head), then their legs:
  // u hood, U its shade, k cloak, K its shade, x the pack's straps, b pack, B its shade,
  // r bedroll, R its shade, w the walking stick, m a pot hanging off the pack.
  const WANDER = {
    down: ['....rrrrrrrr....', '...rRrrrrrrRr...', '...RRRRRRRRRR...', '....bbbbbbbb....',
      '....buuuuuub....', '...buuuuuuuub...', '...uuuuuuuuuu.w.', '...uussssssuu.w.', '...ussssssssu.w.', '...ussessessu.w.',
      '..b.UssssssU.bw.', '..bbkksssskkbbw.', '..bkkxkkkkxkkbw.', '..bkkxkkkkxkkbw.', '...kkkkkkkkkksw.', '...s.pppppp...w.'],
    up: ['....rrrrrrrr....', '...rRrrrrrrRr...', '...RRRRRRRRRR...', '....bbbbbbbb....',
      '....buuuuuub....', '...buuuuuuuub...', '...uuuuuuuuuu.w.', '..bbbbbbbbbbbbw.', '..bBBBBBBBBBBbw.', '..bbbbbbbbbbbbw.',
      '..bbbmmbbbbbbbw.', '..bbbmmbbbbbbbw.', '..bbbbbbbbbbbbw.', '..BBBBBBBBBBBBw.', '...kkkkkkkkkksw.', '...s.pppppp...w.'],
    right: ['................', '..rrrr..........', '.rrRRrr.........', '..rrrr..........',
      '.bbbbuuuuuu.....', '.bbbuuuuuuuu....', 'bbbuuuuuuuuuu.w.', 'bbbuuuuuuusss.w.', 'bbbuuuussssss.w.', 'bbbuuussssess.w.',
      'bbbbuussssss..w.', 'bbbbbbsssss...w.', 'bbbbbbkkkkk...w.', 'BbbbbbkkKkkkksw.', 'BBBBBBkkKkk...w.', '.mm...pppp....w.'],
  };
  const WLEGS = {
    down: { stand: ['.....pp..pp...w.', '.....oo..oo...w.'], a: ['.....pp..oo...w.', '.....oo.......w.'], b: ['.....oo..pp...w.', '.........oo...w.'], sit: ['....pppppppp..w.', '....oo....oo..w.'] },
    right: { stand: ['......pp......w.', '......ooo.....w.'], a: ['.....p..p.....w.', '....oo...oo...w.'], b: ['......pp......w.', '......ooo.....w.'], sit: ['......pppppp..w.', '...........oo.w.'] },
  };
  WLEGS.up = WLEGS.down;
  // The bag a wanderer leaves: s sacking, S its light, D its shade, t the tie (red if it went wrong).
  const BAG = ['..ttt..', '...t...', '.sSss..', 'sSsssss', 'sssssDs', '.sDDDD.'];

  // Pets, facing right: d fur, D its shade, e eye, n nose.
  const PET = {
    dog: {
      stand: ['.......dd.', 'd.....dded', '.ddddddddn', '.Dddddddd.', '.d.d..d.d.'],
      a: ['.......dd.', '.d....dded', 'dddddddddn', '.Dddddddd.', 'd..d..d..d'],
      b: ['.......dd.', 'd.....dded', '.ddddddddn', '.Dddddddd.', '..dd..dd..'],
    },
    cat: {
      stand: ['d......d.d', 'd......ddd', '.d.....ded', '.dddddddd.', '.DdddddD..', '.d.d..d.d.'],
      a: ['.d.....d.d', 'd......ddd', 'd......ded', '.dddddddd.', '.DdddddD..', 'd..d..d..d'],
      b: ['d......d.d', 'd......ddd', '.d.....ded', '.dddddddd.', '.DdddddD..', '..dd..dd..'],
    },
  };
  // Your dog, bigger than the pets: black and white, in a red collar. Facing right: d fur, w white,
  // r the collar, e an eye, n the nose. It stands, wags, trots, sits (wagging) and naps.
  const DOG = {
    stand: ['..........dd.', 'd........ddew', '.d.......dwwn', '.ddddddddr...', '.dddwwwwdd...', '.d.d....d.d..', '.w.w....w.w..'],
    wag: ['..........dd.', '.........ddew', 'dd.......dwwn', '.ddddddddr...', '.dddwwwwdd...', '.d.d....d.d..', '.w.w....w.w..'],
    a: ['..........dd.', 'd........ddew', '.d.......dwwn', '.ddddddddr...', '.dddwwwwdd...', '..d.d..d.d...', '.w...w.w...w.'],
    b: ['..........dd.', '.........ddew', 'dd.......dwwn', '.ddddddddr...', '.dddwwwwdd...', '.d...dd...d..', 'w....ww....w.'],
    sit: ['.....dd.', '....ddew', '....dwwn', '....rr..', '...ddww.', '..dddww.', 'd.dddww.', 'ddddddw.', '.www.ww.'],
    sitWag: ['.....dd.', '....ddew', '....dwwn', '....rr..', '...ddww.', '..dddww.', '..dddww.', 'ddddddw.', 'dwww.ww.'],
    nap: ['.........dd..', '........dddd.', 'd.dddddddrwwn', '.dddwwwwwdww.'],
  };
  // Now and then, something rare. A deer at dawn or dusk (b hide, l its belly, a antlers, k
  // hooves), an owl at night (o feathers, l its breast, y eyes, f beak), a rabbit by day.
  const DEER = {
    stand: ['...........a.a', '...........aaa', '..........bbb.', '..........bebn', '.........bb...', '.bbbbbbbbbb...', 'wbbbbbbbbbb...', '.llllllllbb...', '.b.b.....b.b..', '.b.b.....b.b..', '.k.k.....k.k..'],
    graze: ['..............', '..............', '..............', '..............', '..............', '.bbbbbbbbbb...', 'wbbbbbbbbbbb.a', '.llllllllbbbaa', '.b.b.....b.bbb', '.b.b.....b.ben', '.k.k.....k.k..'],
    a: ['...........a.a', '...........aaa', '..........bbb.', '..........bebn', '.........bb...', '.bbbbbbbbbb...', 'wbbbbbbbbbb...', '.llllllllbb...', '..b.b...b.b...', '.b...b.b...b..', '.k...k.k...k..'],
  };
  const OWL = {
    open: ['o...o', 'ooooo', 'oyoyo', 'oofoo', '.olo.', '.o.o.'],
    shut: ['o...o', 'ooooo', 'ooooo', 'oofoo', '.olo.', '.o.o.'],
  };
  const RABBIT = {
    sit: ['....r.r', '....r.r', '...rrer', '.rrrrrn', 'wrrrrr.', '.rr.rr.'],
    hop: ['.....r.r', '....r.r.', '...rrrer', '.rrrrrrn', 'wrrrrrr.', 'rr....r.'],
  };
  // At Christmas, a reindeer peeking out of the woods (b hide, f its face, m muzzle, h an ear, c
  // its pale ruff, l its belly, a antlers, n the red nose). Facing right.
  const REINDEER = {
    peek: ['.......a.a..a.a.', '.......aa....aa.', '........a....a..', '.........a..a...', '........hffff...', '.........fefmmn.', '.........fffm...', '.........cc.....', '.bbbbbbbbcc.....', 'wbbbbbbbbbb.....', '.llllllllbb.....', '.b.b.....b.b....', '.b.b.....b.b....', '.k.k.....k.k....'],
  };
  const OUTLINE = '#15121c';

  const cache = new Map();
  function paint(rows, colors) {
    const w = Math.max(...rows.map(r => r.length)) + 2;
    const h = rows.length + 2;
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    rows.forEach((row, j) => [...row].forEach((ch, i) => {
      const col = colors[ch];
      if (!col) return;
      g.fillStyle = col;
      g.fillRect(i + 1, j + 1, 1, 1);
    }));
    // A dark outline around whatever was painted.
    const img = g.getImageData(0, 0, w, h);
    const a = i => img.data[i * 4 + 3];
    g.fillStyle = OUTLINE;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = y * w + x;
        if (a(i)) continue;
        if ((x > 0 && a(i - 1)) || (x < w - 1 && a(i + 1)) || (y > 0 && a(i - w)) || (y < h - 1 && a(i + w))) g.fillRect(x, y, 1, 1);
      }
    }
    return cv;
  }
  function mirror(cv) {
    const m = document.createElement('canvas');
    m.width = cv.width; m.height = cv.height;
    const g = m.getContext('2d');
    g.scale(-1, 1);
    g.drawImage(cv, -cv.width, 0);
    return m;
  }

  // A walker's picture: dir is down, up, left or right; legs stand, a, b or sit.
  function walkerSprite(id, look, dir, legs, shut) {
    const key = `${id}|${dir}|${legs}|${shut ? 1 : 0}`;
    if (cache.has(key)) return cache.get(key);
    let out;
    if (dir === 'left') out = mirror(walkerSprite(id, look, 'right', legs, shut));
    else {
      const rows = [...BODY[dir], ...LEGS[dir][legs]];
      const grid = ['............', '............'].concat(rows); // rows -2 and -1 for tall hats
      const hat = HAT[look.hat][dir] || HAT[look.hat].all || {};
      for (const [r, line] of Object.entries(hat)) {
        const j = Number(r) + 2;
        grid[j] = [...grid[j]].map((ch, i) => (line[i] && line[i] !== '.' ? line[i] : ch)).join('');
      }
      const colors = {
        h: look.hair, s: look.skin, e: shut ? shade(look.skin, 0.7) : '#1b1b22',
        c: look.shirt, C: shade(look.shirt), p: look.pants, o: '#2a2320', b: look.pack, B: shade(look.pack), t: look.hatColor, T: shade(look.hatColor),
      };
      out = paint(grid, colors);
    }
    cache.set(key, out);
    return out;
  }
  // The canvas is 14×18: the feet's middle is at (7, 17).
  const FOOT_X = 7;
  const FOOT_Y = 17;

  // A wanderer's picture: 18×20, the feet's middle at (9, 19), the head two rows lower than a
  // walker's in it (`lift`).
  const W_FOOT_X = 9;
  const W_FOOT_Y = 19;
  const W_LIFT = 2;
  function wandererSprite(id, look, dir, legs, shut) {
    const key = `${id}|W|${dir}|${legs}|${shut ? 1 : 0}`;
    if (cache.has(key)) return cache.get(key);
    const out = dir === 'left' ? mirror(wandererSprite(id, look, 'right', legs, shut)) : paint([...WANDER[dir], ...WLEGS[dir][legs]], {
      u: look.shirt, U: shade(look.shirt), k: look.shirt, K: shade(look.shirt), x: shade(look.pack, 0.6), b: look.pack, B: shade(look.pack),
      r: look.roll, R: shade(look.roll), w: '#8a6a44', m: '#9aa0a6', s: look.skin, e: shut ? shade(look.skin, 0.7) : '#1b1b22', p: look.pants, o: '#2a2320',
    });
    cache.set(key, out);
    return out;
  }
  const bagCache = new Map();
  function bagSprite(failed) {
    if (!bagCache.has(failed)) bagCache.set(failed, paint(BAG, { t: failed ? '#c0473a' : '#5b3d24', s: '#c4a06a', S: '#e3c99a', D: '#9a7a4c' }));
    return bagCache.get(failed);
  }

  // A notice board, from 2 px left of its face and 2 above: a little roof, the frame round a cork
  // face, two posts, its shadow. The notes are drawn on it every frame.
  let boardCache = null;
  function boardSprite() {
    if (boardCache) return boardCache;
    const w = BOARD_W;
    const h = BOARD_H;
    const cv = document.createElement('canvas');
    cv.width = w + 4; cv.height = h + 2 + 5;
    const b = cv.getContext('2d');
    const F = (x, y, ww, hh, c) => { b.fillStyle = c; b.fillRect(x, y, ww, hh); };
    F(4, h + 2, 2, 4, P.woodD); F(w - 2, h + 2, 2, 4, P.woodD); F(4, h + 2, 1, 4, P.wood); F(w - 2, h + 2, 1, 4, P.wood); // the posts
    F(2, h + 6, w, 1, 'rgba(8,20,14,0.3)');
    F(2, 2, w, h, P.woodD); F(3, 3, w - 2, h - 2, '#b38a5a'); F(3, 3, w - 2, 1, '#c79d6b'); // the frame and the cork
    for (const [x, y] of [[5, 8], [11, 5], [14, 11], [8, 12], [16, 7]]) if (x < w && y < h + 1) F(x, y, 1, 1, '#9c7448');
    F(1, 0, w + 2, 1, P.roofL); F(0, 1, w + 4, 1, P.roof); F(2, 2, w, 1, 'rgba(30,18,10,0.45)'); // the roof, and its shade
    boardCache = cv;
    return cv;
  }

  function petSprite(id, kind, color, legs, left) {
    const key = `pet|${id}|${kind}|${color}|${legs}|${left ? 1 : 0}`;
    if (cache.has(key)) return cache.get(key);
    const out = left ? mirror(petSprite(id, kind, color, legs, false)) : paint(PET[kind][legs], { d: color, D: shade(color), e: '#1b1b22', n: '#1b1b22' });
    cache.set(key, out);
    return out;
  }
  // The dog and the wild things: drawn once per pose and facing, kept for good.
  const critterCache = new Map();
  const CRITTER = {
    dog: [DOG, { d: '#2a2a31', w: '#ece7dc', r: '#c0473a', e: '#f4ecd8', n: '#111116' }],
    deer: [DEER, { a: '#6b4a2e', b: '#a8743f', l: '#dcc196', w: '#f3eee4', e: '#1b1b22', n: '#2b2119', k: '#3a2a1c' }],
    owl: [OWL, { o: '#7a5a3c', l: '#cfb08a', y: '#ffd24a', f: '#e0a040' }],
    rabbit: [RABBIT, { r: '#a08a72', w: '#f3eee4', e: '#1b1b22', n: '#d98c8c' }],
    reindeer: [REINDEER, { b: '#7a5236', f: '#9a6a48', m: '#cfa57a', h: '#7a5236', c: '#e6d8bd', l: '#cfb08a', w: '#efe6d6', a: '#d2bb8f', e: '#1b1b22', n: '#ff3b2f', k: '#3a2a1c' }],
  };
  function critterSprite(kind, pose, left) {
    const key = `${kind}|${pose}|${left ? 1 : 0}`;
    if (!critterCache.has(key)) {
      const [rows, colors] = CRITTER[kind];
      critterCache.set(key, left ? mirror(critterSprite(kind, pose, false)) : paint(rows[pose], colors));
    }
    return critterCache.get(key);
  }

  // ---------- the map ----------
  // A calm palette: greens low in saturation, warm sand and wood, soft teal water, light coming
  // from the top left.
  const P = {
    forest: ['#20352a', '#243a2d', '#29402f'], grass: ['#3a5b3d', '#41653f', '#4a7043'],
    tuft: '#5a8448', tuftL: '#7aa25a', path: '#a88d64', pathD: '#8f7653', pathL: '#bda373', pathEdge: '#6b7148',
    plaza: '#9b815c', water: '#3a7686', waterS: '#4f909a', waterDeep: '#2c5f70', waterL: '#a3dcd4', sand: '#b3a074',
    treeO: '#142a1e', treeD: '#1f402b', tree: '#2e5a37', treeL: '#467946', treeH: '#6e9c57',
    pineD: '#163026', pine: '#22483a', pineL: '#376a4e', pineH: '#5b8f66', trunk: '#5c402c', trunkD: '#3d2a1c',
    wood: '#9a6b43', woodD: '#6b482e', woodL: '#c28c59', roof: '#7d4f36', roofL: '#9c6544',
    stone: '#8b9197', stoneD: '#62686f', stoneL: '#bcc1c6', moss: '#6f914f',
    tents: [['#d9775b', '#b25d46'], ['#5fa19a', '#477f79'], ['#dcae5a', '#b78c43'], ['#6f8cc2', '#56709e'], ['#c792b4', '#a17293'], ['#e3cb98', '#bfa677']],
    paper: '#efe3c3', ink: '#8a7552', red: '#d0503c', fire: ['#fff0b0', '#ffb347', '#e8663a'],
    flower: ['#f4d97f', '#f3a9a3', '#f7f2e6', '#acccf4', '#d1abec'], lily: '#5c9a5c', lilyD: '#45784a', bulbs: ['#ffd27a', '#f3a9a3', '#9fdcd4', '#d1abec'],
  };
  const GROUND = { FOREST: 0, MEADOW: 1, PATH: 2, PLAZA: 3, WATER: 4 };
  // The colours of a crown: its outline, shade, body, light and highlights. Green all year but
  // autumn, when most turn; in winter, a darker green under the snow.
  const CROWNS = {
    green: { O: P.treeO, D: P.treeD, M: P.tree, L: P.treeL, H: P.treeH },
    orange: { O: '#3a1f12', D: '#7a3a1c', M: '#a8552a', L: '#cf7a36', H: '#e8a85a' },
    gold: { O: '#3a2c12', D: '#7a5a1c', M: '#a8842e', L: '#cfa53e', H: '#ecd27a' },
    red: { O: '#38141a', D: '#6e2a26', M: '#94402f', L: '#b85a3c', H: '#d98a5a' },
    winter: { O: P.treeO, D: '#1b3626', M: '#284d34', L: '#3a6644', H: '#4f7f55' },
  };

  // ---------- the seasons ----------
  // From the date, as the solstices and equinoxes have them (summer from about 21 December in the
  // south, 21 June in the north), on this side of the world: south of the equator (told by the time
  // zone) the seasons go the other way round. Chromium names some zones the old way (America/Buenos_Aires,
  // not America/Argentina/Buenos_Aires), so both are here. window.__journeySeason sets one by hand.
  const SOUTH = /^(America\/(Argentina\/|Buenos_Aires|Catamarca|Cordoba|Jujuy|Mendoza|Rosario|Santiago|Punta_Arenas|Montevideo|Sao_Paulo|Asuncion)|Australia\/|Pacific\/(Auckland|Chatham|Fiji|Noumea|Tongatapu|Easter)|Africa\/(Johannesburg|Maputo|Harare|Windhoek|Gaborone|Maseru|Mbabane|Lusaka|Blantyre)|Indian\/(Mauritius|Reunion|Antananarivo)|Antarctica\/|Atlantic\/Stanley)/;
  const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
  function seasonNow() {
    if (SEASONS.includes(window.__journeySeason)) return window.__journeySeason;
    let tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* no time zone: the north, then */ }
    return seasonOf(new Date(), SOUTH.test(tz));
  }
  // The north's season starts on [month (from 0), day]; the south's is the one opposite.
  const SEASON_STARTS = [[2, 20, 'spring'], [5, 21, 'summer'], [8, 22, 'autumn'], [11, 21, 'winter']];
  function seasonOf(date, south) {
    const m = date.getMonth(); const d = date.getDate();
    let north = 'winter';
    for (const [sm, sd, name] of SEASON_STARTS) if (m > sm || (m === sm && d >= sd)) north = name;
    return south ? { spring: 'autumn', summer: 'winter', autumn: 'spring', winter: 'summer' }[north] : north;
  }

  // ---------- sounds: made here, out of nothing, and off unless turned on ----------
  // Noise through a filter for crackles, splashes and rustles; a tone or two for chirps, a bell,
  // a hoot, a woof. Quiet: they're for a map that's on all day.
  const Sounds = (() => {
    let ac = null;
    let master = null;
    let noiseBuf = null;
    function context() {
      if (!ac) {
        try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
        master = ac.createGain();
        master.gain.value = 0.55;
        master.connect(ac.destination);
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      return ac;
    }
    function envelope(a, t, vol, attack, decay) {
      const g = a.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
      g.connect(master);
      return g;
    }
    function hiss(a, t, { type = 'bandpass', freq = 2000, q = 1, vol = 0.1, attack = 0.004, decay = 0.08, sweep = null }) {
      if (!noiseBuf) {
        noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
      }
      const s = a.createBufferSource();
      s.buffer = noiseBuf;
      const f = a.createBiquadFilter();
      f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(freq, t);
      if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + attack + decay);
      s.connect(f); f.connect(envelope(a, t, vol, attack, decay));
      s.start(t, Math.random() * 0.8); s.stop(t + attack + decay + 0.05);
    }
    function beep(a, t, { type = 'sine', freq = 440, to = null, vol = 0.1, attack = 0.005, decay = 0.2, lp = null }) {
      const o = a.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
      let node = o;
      if (lp) { const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); node = f; }
      node.connect(envelope(a, t, vol, attack, decay));
      o.start(t); o.stop(t + attack + decay + 0.05);
    }
    const SOUND = {
      crackle: (a, t) => {
        hiss(a, t, { type: 'lowpass', freq: 600, vol: 0.05, attack: 0.05, decay: 0.7 });
        for (let i = 0; i < 10; i += 1) hiss(a, t + Math.random() * 0.8, { type: 'highpass', freq: 1500 + Math.random() * 2500, vol: 0.04 + Math.random() * 0.07, attack: 0.002, decay: 0.02 + Math.random() * 0.03 });
      },
      plip: (a, t) => beep(a, t, { freq: 950, to: 420, vol: 0.07, decay: 0.07 }),
      plop: (a, t) => { beep(a, t, { freq: 420, to: 140, vol: 0.12, decay: 0.13 }); hiss(a, t, { type: 'lowpass', freq: 900, vol: 0.05, decay: 0.16 }); },
      rustle: (a, t) => { for (let i = 0; i < 6; i += 1) hiss(a, t + i * 0.05 + Math.random() * 0.04, { freq: 3200 + Math.random() * 2600, q: 0.8, vol: 0.035, decay: 0.08 }); },
      paper: (a, t) => hiss(a, t, { freq: 4500, q: 0.7, vol: 0.045, attack: 0.01, decay: 0.09, sweep: 2500 }),
      chirp: (a, t) => { beep(a, t, { freq: 2700, to: 3700, vol: 0.035, decay: 0.07 }); beep(a, t + 0.13, { freq: 3000, to: 4100, vol: 0.03, decay: 0.06 }); },
      bell: (a, t) => { beep(a, t, { freq: 1046, vol: 0.06, attack: 0.003, decay: 1.4 }); beep(a, t, { freq: 1568, vol: 0.018, decay: 1 }); beep(a, t, { freq: 2093, vol: 0.02, attack: 0.003, decay: 0.7 }); },
      whoosh: (a, t) => { hiss(a, t, { type: 'lowpass', freq: 300, sweep: 2600, vol: 0.09, attack: 0.14, decay: 0.5 }); SOUND.crackle(a, t + 0.25); },
      woof: (a, t) => { for (const dt of [0, 0.24]) { beep(a, t + dt, { type: 'sawtooth', freq: 280, to: 150, vol: 0.06, attack: 0.012, decay: 0.1, lp: 900 }); hiss(a, t + dt, { freq: 650, vol: 0.03, decay: 0.08 }); } },
      hoot: (a, t) => { beep(a, t, { freq: 420, to: 380, vol: 0.07, attack: 0.04, decay: 0.3 }); beep(a, t + 0.45, { freq: 400, to: 340, vol: 0.07, attack: 0.05, decay: 0.45 }); },
      tink: (a, t) => beep(a, t, { freq: 2400, to: 3300, vol: 0.03, decay: 0.25 }),
      jingle: (a, t) => {
        for (let i = 0; i < 9; i += 1) {
          const at = t + i * 0.075 + Math.random() * 0.025;
          beep(a, at, { type: 'triangle', freq: 2500 + Math.random() * 1100, vol: 0.022, attack: 0.002, decay: 0.16 });
          hiss(a, at, { type: 'highpass', freq: 6500, vol: 0.018, attack: 0.001, decay: 0.05 });
        }
      },
      hop: (a, t) => beep(a, t, { freq: 170, to: 90, vol: 0.05, decay: 0.05 }),
      click: (a, t) => { hiss(a, t, { type: 'highpass', freq: 3000, vol: 0.1, attack: 0.001, decay: 0.03 }); hiss(a, t + 0.08, { type: 'highpass', freq: 2200, vol: 0.07, attack: 0.001, decay: 0.04 }); },
    };
    return {
      play(name, delay = 0) {
        const a = context();
        if (!a || !SOUND[name]) return;
        try { SOUND[name](a, a.currentTime + 0.01 + delay); } catch { /* no sound, then */ }
      },
      wake() { if (ac?.state === 'suspended') ac.resume().catch(() => {}); },
    };
  })();

  // The hub, in its own coordinates, for a given height: the loop of path round it, and its
  // spots, each place being where a walker's feet go, which way they face and whether they sit.
  // Inside the loop, the campfire and, below it, the deck where those who've finished rest. The
  // stations stand beside the loop, level with its sides, clear of the paths that come into it
  // from above and below: the board and the gate on the left, the rock and the pond on the right.
  // kiosk, rockAt and gateAt are where each one's drawing is moved to; pond is [x, y, rx, ry].
  function hubOf(hh) {
    const top = 42;
    const bot = hh - 44;
    const mx = HUB_W / 2;
    const fx = mx;
    const fy = top + Math.round((bot - top) * 0.34);
    const lx = mx;
    const ly = top + Math.round((bot - top) * 0.72);
    const kiosk = [-6, top + 4];
    const rockAt = [46, top - 4];
    const gs = bot - 34; // the gate's stub of path leaves the loop here
    const gateAt = [-8, gs - 3];
    const pond = [198, bot - 20, 20, 12];
    const [px, py, prx, pry] = pond;
    return {
      top, bot, fire: [fx, fy], lounge: [lx, ly], kiosk, rockAt, gateAt, gateStub: gs, pond,
      ring: [[54, top], [166, top], [172, top + 6], [172, bot - 6], [166, bot], [54, bot], [48, bot - 6], [48, top + 6]],
      places: {
        board: [[12, top + 39, 'up'], [24, top + 39, 'up'], [36, top + 40, 'up'], [6, top + 43, 'up']],
        rock: [[190, top + 24, 'down', 1], [203, top + 24, 'down', 1], [180, top + 33, 'up'], [213, top + 33, 'up']],
        fire: [[fx - 13, fy + 5, 'right', 1], [fx + 13, fy + 5, 'left', 1], [fx, fy - 6, 'down', 1], [fx, fy + 17, 'up', 1]],
        lounge: [[lx - 21, ly + 3, 'down', 1], [lx - 9, ly + 3, 'down', 1], [lx + 9, ly + 3, 'down', 1], [lx + 21, ly + 3, 'down', 1]],
        gate: [[22, gs + 12, 'down'], [10, gs + 10, 'down'], [34, gs + 10, 'down']],
        pond: [[px - 12, py - pry - 1, 'down', 1], [px, py - pry - 2, 'down', 1], [px + 11, py - pry - 1, 'down', 1], [px - prx - 5, py + 2, 'right', 1]],
      },
      focus: { board: [21, top + 20], rock: [196, top + 18], fire: [fx, fy], lounge: [lx, ly], gate: [22, gs + 22], pond: [px, py] },
      // Where the pointer over a spot tells what it's for: [x, y, w, h] (the pond: its own outline).
      areas: { board: [0, top + 2, 42, 40], rock: [176, top + 4, 42, 30], fire: [fx - 20, fy - 14, 40, 28], lounge: [lx - 34, ly - 14, 68, 26], gate: [2, gs + 8, 42, 26] },
      // What nobody stands on: [x, y, w, h].
      solid: [[2, top + 8, 38, 30], [178, top + 6, 37, 24], [fx - 8, fy - 5, 17, 11], [lx - 29, ly - 1, 58, 5], [2, gs + 12, 40, 18]],
      entries: { top: [60, 160], bottom: [62, 158] }, // where paths from above and below may join the loop
    };
  }
  const HUB_W = 220;
  const HUB_MIN = 190; // the hub's height grows with the room there is, between these
  const HUB_MAX = 220;
  const GAP = 24; // between a clearing and the hub's meadow, at least
  const EXTRA_GAP = 48; // and at most this much more, from room to spare: the paths' to curve down in
  const ROW_NEED = 86; // height a row of clearings needs
  const TWO_ROW_NEED = 138; // and two rows of them

  // Seeded randomness, so a trail's clearing looks the same every time.
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  }

  // Smooth noise for patches of lighter and darker grass, and a 4×4 dither to blend them.
  function noise(seed, scale) {
    const at = (i, j) => {
      let h = (seed ^ Math.imul(i, 374761393) ^ Math.imul(j, 668265263)) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    return (x, y) => {
      const gx = x / scale; const gy = y / scale;
      const i = Math.floor(gx); const j = Math.floor(gy);
      const fx = gx - i; const fy = gy - j;
      const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy);
      const a = at(i, j); const b = at(i + 1, j); const c = at(i, j + 1); const d = at(i + 1, j + 1);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  // The wind at a column of the map: a slow swell, and on it gusts that cross from the left.
  // 0 is still air, 1 the top of a gust. Crowns, grass and reeds lean a pixel when it blows.
  function gust(x, now) {
    const s = now / 1000;
    const swell = 0.5 + 0.5 * Math.sin(s * 0.21 - x * 0.007);
    const wave = 0.5 + 0.5 * Math.sin(s * 1.25 - x * 0.05);
    return swell * swell * wave;
  }

  // Trees, bushes and the like, lit from the top left, with a soft shadow to the bottom right.
  function blob(g, cx, cy, r, col) {
    g.fillStyle = col;
    for (let j = -r; j <= r; j += 1) { const w = Math.round(Math.sqrt(r * r - j * j + r * 0.6)); g.fillRect(cx - w, cy + j, w * 2 + 1, 1); }
  }
  function shadow(g, cx, cy, rx, ry) {
    g.fillStyle = 'rgba(8,20,14,0.3)';
    for (let j = -ry; j <= ry; j += 1) { const w = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.5)) ** 2)); g.fillRect(cx - w, cy + j, w * 2 + 1, 1); }
  }
  // The top rows of a blob, for snow lying on a crown.
  function cap(g, cx, cy, r, rows, col) {
    g.fillStyle = col;
    for (let j = -r; j < -r + rows; j += 1) { const w = Math.round(Math.sqrt(Math.max(0, r * r - j * j + r * 0.6))); g.fillRect(cx - w, cy + j, w * 2 + 1, 1); }
  }
  const SNOW = '#e6edf2';
  const SNOW_L = '#f7fafc';
  // A crown's colours (CROWNS, by the season) and what's on it: { blossom } in spring, { snow } in
  // winter.
  function drawTree(g, x, y, size, rand, shade = true, pal = CROWNS.green, on = {}) {
    const r = [6, 7, 9][size];
    if (shade) shadow(g, x + 3, y, r, 2);
    g.fillStyle = P.trunkD; g.fillRect(x - 1, y - 6, 3, 6);
    g.fillStyle = P.trunk; g.fillRect(x - 1, y - 6, 2, 6);
    const cy = y - 5 - r;
    const lobes = [[0, 0, r], [-Math.round(r * 0.55), 2, Math.round(r * 0.7)], [Math.round(r * 0.55), 2, Math.round(r * 0.7)]];
    for (const [dx, dy, rr] of lobes) blob(g, x + dx, cy + dy, rr + 1, pal.O);
    for (const [dx, dy, rr] of lobes) blob(g, x + dx, cy + dy, rr, pal.D);
    for (const [dx, dy, rr] of lobes) blob(g, x + dx - 1, cy + dy - 1, rr - 1, pal.M);
    blob(g, x - Math.round(r * 0.3), cy - Math.round(r * 0.35), Math.max(2, Math.round(r * 0.5)), pal.L);
    const dots = on.blossom ? 9 : 4;
    for (let i = 0; i < dots; i += 1) {
      g.fillStyle = on.blossom ? (i % 4 ? on.blossom : '#f9e3ec') : pal.H;
      const wide = on.blossom ? 1.5 : 0.7;
      g.fillRect(x - Math.round(r * (on.blossom ? 0.9 : 0.6)) + Math.floor(rand() * r * wide), cy - Math.round(r * 0.75) + Math.floor(rand() * r * (on.blossom ? 1.1 : 0.5)), 1, 1);
    }
    if (on.snow) {
      for (const [dx, dy, rr] of lobes) cap(g, x + dx - 1, cy + dy - 1, rr - 1, Math.max(2, Math.round(rr * 0.45)), SNOW);
      cap(g, x - Math.round(r * 0.3), cy - Math.round(r * 0.35), Math.max(2, Math.round(r * 0.5)), 2, SNOW_L);
    }
  }
  function drawPine(g, x, y, shade = true, snow = false) {
    if (shade) shadow(g, x + 2, y, 5, 2);
    g.fillStyle = P.trunkD; g.fillRect(x, y - 4, 2, 4);
    for (const [dy, w] of [[0, 7], [-5, 5], [-9, 3]]) {
      for (let j = 0; j < 7; j += 1) {
        const half = Math.max(1, Math.round((w * (j + 1)) / 7));
        const yy = y - 10 + dy + j;
        g.fillStyle = P.treeO; g.fillRect(x - half, yy, half * 2 + 2, 1);
        g.fillStyle = j === 6 ? P.pineD : P.pine; g.fillRect(x + 1 - half, yy, half * 2, 1);
        if (j < 6) { g.fillStyle = snow && j < 3 ? SNOW : P.pineL; g.fillRect(x + 1 - half, yy, half + (snow && j < 3 ? 1 : 0), 1); }
      }
    }
    g.fillStyle = snow ? SNOW_L : P.pineH; g.fillRect(x, y - 18, 1, 1); g.fillRect(x - 2, y - 9, 1, 1);
  }
  function drawBush(g, x, y, r, rand, berries, shade = true, pal = CROWNS.green, snow = false) {
    if (shade) shadow(g, x + 2, y + 1, r + 1, 1);
    blob(g, x, y - r, r + 1, pal.O);
    blob(g, x, y - r, r, pal.D);
    blob(g, x - 1, y - r - 1, r - 1, pal.M);
    blob(g, x - 2, y - r - 2, Math.max(1, r - 3), pal.L);
    if (berries) { g.fillStyle = berries; for (let i = 0; i < 3; i += 1) g.fillRect(x - r + 1 + Math.floor(rand() * (2 * r - 1)), y - r - 1 + Math.floor(rand() * r), 1, 1); }
    if (snow) cap(g, x - 1, y - r - 1, r - 1, Math.max(2, r - 2), SNOW);
  }
  function drawShroom(g, x, y) {
    g.fillStyle = '#e9dcc4'; g.fillRect(x, y - 2, 1, 2);
    g.fillStyle = '#c4553f'; g.fillRect(x - 1, y - 3, 3, 1); g.fillRect(x, y - 4, 1, 1);
    g.fillStyle = '#f4ece0'; g.fillRect(x - 1, y - 3, 1, 1);
  }
  function drawLog(g, x, y, w) {
    g.fillStyle = P.woodD; g.fillRect(x, y, w, 4);
    g.fillStyle = P.wood; g.fillRect(x, y, w, 1);
    g.fillStyle = '#d2a87c'; g.fillRect(x + w - 3, y, 3, 4);
    g.fillStyle = P.woodD; g.fillRect(x + w - 2, y + 1, 1, 2);
    g.fillStyle = 'rgba(8,20,14,0.3)'; g.fillRect(x + 1, y + 4, w, 1);
  }

  // The tightest a path may bend: no turn on it is sharper than a circle this wide (its radius, in
  // art pixels).
  const MIN_BEND = 14;
  // How sharply a line bends at point i, against MIN_BEND: over 1, too sharp.
  function turnAt(pts, i) {
    const a = pts[i - 1]; const b = pts[i]; const c = pts[i + 1];
    const ux = b[0] - a[0]; const uy = b[1] - a[1]; const vx = c[0] - b[0]; const vy = c[1] - b[1];
    const turn = Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
    return (turn * MIN_BEND) / ((Math.hypot(ux, uy) + Math.hypot(vx, vy)) / 2 || 1);
  }
  // How sharp the sharpest bend of a line is, against MIN_BEND.
  function sharpness(pts) {
    let most = 0;
    for (let i = 1; i < pts.length - 1; i += 1) most = Math.max(most, turnAt(pts, i));
    return most;
  }
  // Rounds off the bends sharper than MIN_BEND, a little at a time and only there, so the rest of
  // the line keeps its shape; its ends stay put. Each round looks again only next to what moved.
  function soften(pts) {
    const out = pts.map(p => [p[0], p[1]]);
    let look = [];
    for (let i = 1; i < out.length - 1; i += 1) if (turnAt(out, i) > 1) look.push(i);
    for (let pass = 0; pass < 80 && look.length; pass += 1) {
      const next = new Set();
      for (const i of look) {
        if (turnAt(out, i) <= 1) continue;
        const a = out[i - 1]; const c = out[i + 1];
        out[i] = [(out[i][0] + (a[0] + c[0]) / 2) / 2, (out[i][1] + (a[1] + c[1]) / 2) / 2];
        for (const j of [i - 1, i, i + 1]) if (j >= 1 && j < out.length - 1) next.add(j);
      }
      look = [...next].sort((x, y) => x - y);
    }
    return out;
  }

  // How each side's paths are chosen (side() in plan): each path tries the shapes VARIANTS give
  // it, and takes the one that, with the shapes the others have, costs least. Nothing is forced:
  // a cost is a pull.
  // How much each of a path's shapes sways, against its own (the first).
  const VARIANTS = [1, 1, 0.7, 1.25, 0.7];
  const COST = {
    slant: 20, // per crossing, by the square of the cosine of its angle: 0 square, 20 running along
    knot: 12, // per crossing of two paths within KNOT of another of theirs: they tie a knot
    touch: 16, // per 10 art pixels two paths run within NEAR of each other, away from a crossing
    other: 1, // for taking a shape other than its own
  };
  const NEAR = 8; // closer than this, centre to centre, and two paths look as if they touch
  const KNOT = 40; // two crossings of the same two paths closer than this make an eye, or a knot

  // A line's points by 8-pixel cell, to find what's near a point quickly.
  const cellKey = (i, j) => (i + 1024) * 4096 + j + 1024;
  function cells(pts) {
    const grid = new Map();
    pts.forEach(([x, y], i) => {
      const k = cellKey(Math.floor(x / 8), Math.floor(y / 8));
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(i);
    });
    return { pts, grid };
  }
  // Calls visit(i) for each of the line's points in the cells round (x, y), until it returns true.
  function around({ grid }, x, y, visit) {
    const cx = Math.floor(x / 8); const cy = Math.floor(y / 8);
    for (let j = cy - 1; j <= cy + 1; j += 1) {
      for (let i = cx - 1; i <= cx + 1; i += 1) {
        const l = grid.get(cellKey(i, j));
        if (l) for (const k of l) if (visit(k)) return true;
      }
    }
    return false;
  }
  // How line a (from cells()) meets line b: { slant: the squares of the cosines of the angles they
  // cross at, added up; knots: crossings within KNOT of another of theirs; touch: art pixels of a
  // that run within NEAR of b, away from where they cross }. Directions are taken over a few steps either side, so a single
  // wobble doesn't count.
  function relation(a, b) {
    const heading = (p, i) => { const [x0, y0] = p[Math.max(0, i - 2)]; const [x1, y1] = p[Math.min(p.length - 1, i + 3)]; const l = Math.hypot(x1 - x0, y1 - y0) || 1; return [(x1 - x0) / l, (y1 - y0) / l]; };
    let slant = 0;
    const at = [];
    for (let i = 0; i < a.pts.length - 1; i += 1) {
      const [ax, ay] = a.pts[i]; const [bx, by] = a.pts[i + 1];
      around(b, (ax + bx) / 2, (ay + by) / 2, j => {
        if (j >= b.pts.length - 1) return false;
        const hit = crossing(a.pts[i], a.pts[i + 1], b.pts[j], b.pts[j + 1]);
        if (!hit) return false;
        const [ux, uy] = heading(a.pts, i);
        const [vx, vy] = heading(b.pts, j);
        slant += (ux * vx + uy * vy) ** 2;
        at.push([ax + (bx - ax) * hit[0], ay + (by - ay) * hit[0]]);
        return false;
      });
    }
    let touch = 0;
    for (const [x, y] of a.pts) {
      if (at.some(([px, py]) => Math.hypot(x - px, y - py) < 14)) continue;
      if (around(b, x, y, j => Math.hypot(b.pts[j][0] - x, b.pts[j][1] - y) < NEAR)) touch += 2.5;
    }
    const knots = at.filter((p, i) => at.some((q, j) => j !== i && Math.hypot(p[0] - q[0], p[1] - q[1]) < KNOT)).length;
    return { slant, knots, touch };
  }

  // A path that flows from (x0, y0), a clearing's edge, down to (x1, y1) on the loop, the way a
  // stream finds its way downhill: it sets off head on, toward the hub, and comes in head on, and
  // in between meanders gently, two or three bends, by amounts its seed picks, so each trail's path
  // has a shape of its own and keeps it. No bend is sharper than MIN_BEND. `ok(x, y)` says where it
  // may go; where the meander takes it somewhere it may not, or bends it too sharply even rounded
  // off, it's calmed until it fits, down to none (a plain curve). Points about 2.5 art pixels apart.
  function wander(x0, y0, x1, y1, seed, ok, { most = 16, gain = 1 } = {}) {
    const dir = Math.sign(y1 - y0) || 1;
    const r = rng(seed);
    // The curve it meanders about: leaves straight toward the hub, arrives straight, and turns in
    // between using most of the height there is, so its turns aren't tight even when it has far
    // to go sideways (it never overshoots up or down). How much it leans on its first turn or its
    // last is its own, so it does its sideways stretch higher up or lower down.
    const bend = ([px, py], [qx, qy], a, b) => {
      const h = Math.abs(qy - py);
      const c1 = [px, py + dir * h * a];
      const c2 = [qx, qy - dir * h * b];
      return {
        at: t => {
          const u = 1 - t; const a0 = u * u * u; const a1 = 3 * u * u * t; const a2 = 3 * u * t * t; const a3 = t * t * t;
          return [a0 * px + a1 * c1[0] + a2 * c2[0] + a3 * qx, a0 * py + a1 * c1[1] + a2 * c2[1] + a3 * qy];
        },
        slope: t => {
          const u = 1 - t; const b0 = 3 * u * u; const b1 = 6 * u * t; const b2 = 3 * t * t;
          return [b0 * (c1[0] - px) + b1 * (c2[0] - c1[0]) + b2 * (qx - c2[0]), b0 * (c1[1] - py) + b1 * (c2[1] - c1[1]) + b2 * (qy - c2[1])];
        },
      };
    };
    const lean = () => 0.75 + r() * 0.2;
    const { at: base, slope } = bend([x0, y0], [x1, y1], lean(), lean());
    // How far along the curve each t is, in art pixels.
    const along = [0];
    for (let i = 1, p = base(0); i <= 100; i += 1) { const q = base(i / 100); along.push(along[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); p = q; }
    const len = along[100];
    const lenAt = t => { const f = t * 100; const i = Math.min(99, Math.floor(f)); return along[i] + (along[i + 1] - along[i]) * (f - i); };
    const halves = Math.max(2, Math.min(3, Math.round(len / 70) + (r() < 0.5 ? 0 : 1)));
    const skew = r() * 0.6 - 0.3; // its bends a little early or late
    const second = r() * 0.25; // a smaller sway on the big one, so it isn't a plain wave
    // Gentle: no steeper than its bends are long, so it never doubles back; `gain` sways it more.
    const amp = Math.min(most, len / 6, 0.18 * (2 * len) / halves) * gain * (0.6 + r() * 0.4) * (r() < 0.5 ? -1 : 1);
    // Calm for its first steps and its last ones, so it leaves and comes into the loop cleanly.
    const calm = l => { const e = Math.max(0, Math.min(1, l / 14, (len - l) / 36)); return e * e * (3 - 2 * e); };
    const sway = t => {
      const u = t + (skew * Math.sin(Math.PI * t)) / Math.PI;
      return calm(lenAt(t)) * (Math.sin(Math.PI * halves * u) + second * Math.sin(Math.PI * (2 * halves + 1) * u + 1.1));
    };
    // Sampled finely enough for its fastest stretch (the curve runs faster at its ends).
    const fastest = Math.max(...along.slice(1).map((l, i) => l - along[i])) * 100;
    const line = k => {
      const n = Math.max(8, Math.ceil((fastest * (1 + (k * Math.abs(amp) * halves * Math.PI) / len)) / 1.6));
      const pts = [];
      for (let i = 0; i <= n; i += 1) {
        const t = i / n;
        const [bx, by] = base(t);
        const [sx, sy] = slope(t);
        const sl = Math.hypot(sx, sy) || 1;
        const s = amp * k * sway(t);
        pts.push([bx - (sy / sl) * s, by + (sx / sl) * s]);
      }
      // Evenly spaced, about 2.5 apart; rather than a stub of a last step, the point before the
      // end moves to halfway between its neighbours.
      const out = [pts[0]];
      let since = 0;
      for (let i = 1; i < pts.length - 1; i += 1) {
        since += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (since >= 2.5) { out.push(pts[i]); since = 0; }
      }
      const last = pts[pts.length - 1];
      const before = out[out.length - 1];
      if (out.length > 2 && Math.hypot(last[0] - before[0], last[1] - before[1]) < 1.25) {
        const prior = out[out.length - 2];
        out[out.length - 1] = [(prior[0] + last[0]) / 2, (prior[1] + last[1]) / 2];
      }
      out.push(last);
      return out;
    };
    for (let k = 1; k > 0.04; k *= 0.8) {
      const raw = line(k);
      if (k > 0.1 && sharpness(raw) > 3) continue; // too sharp to round off well: sway less
      const pts = soften(raw);
      if (pts.every(([x, y]) => ok(x, y)) && sharpness(pts) <= 1.15) return pts;
    }
    return soften(line(0));
  }

  // ---------- where everything goes ----------
  // The hub in the middle, as big as the room allows; half the clearings just above it and the
  // rest just below, with woods beyond. A side's clearings sit in a row; when they don't fit in
  // one, a second row behind it fills the gaps, its paths coming down between the first row's.
  const rowMax = aw => Math.floor(aw / MIN_CLEAR_W);
  const rowFits = (aw, n) => n <= rowMax(aw);
  function need(aw, n) {
    if (!n) return 0;
    if (rowFits(aw, n)) return ROW_NEED;
    return rowMax(aw) >= 2 && n - rowMax(aw) <= rowMax(aw) - 1 ? TWO_ROW_NEED : Infinity;
  }
  function fits(aw, ah, n) {
    const nt = Math.ceil(n / 2);
    return aw >= HUB_W && ah >= HUB_MIN + need(aw, nt) + need(aw, n - nt) + 4;
  }
  function plan(aw, ah, list) {
    const nt = Math.ceil(list.length / 2);
    const nb = list.length - nt;
    const needT = need(aw, nt);
    const needB = need(aw, nb);
    const hh = Math.max(HUB_MIN, Math.min(HUB_MAX, ah - needT - needB - 4));
    // Height left over goes first to the paths: each side's clearings move out from the hub (up to
    // EXTRA_GAP), so their paths have room to curve down to it; the rest to the woods beyond.
    let spare = ah - hh - needT - needB;
    const sides = (nt ? 1 : 0) + (nb ? 1 : 0);
    const extra = sides ? Math.max(0, Math.min(EXTRA_GAP, Math.floor((spare - 4) / sides))) : 0;
    spare -= extra * sides;
    const gapOf = top => GAP + ((top ? nt : nb) ? extra : 0);
    const hy = !nt ? Math.floor((ah - hh) / 2) : needT + extra + Math.floor(spare / 2);
    const hx = Math.floor((aw - HUB_W) / 2);
    const hub = hubOf(hh);
    const clearings = [];
    const side = (items, top) => {
      if (!items.length) return;
      const n = items.length;
      const gap = gapOf(top);
      const edge = top ? hy : hy + hh; // the hub meadow's edge on this side
      const toward = top ? -1 : 1; // away from the hub
      const ey = hy + (top ? hub.top : hub.bot);
      const [e0, e1] = top ? hub.entries.top : hub.entries.bottom;
      const exitY = (cy, ry) => cy - toward * (ry - 3); // where its path leaves the clearing, toward the hub
      // Where the clearings go. A far-row one's path first comes down the gap it sits over, to
      // `via`, past the near row.
      const spots = [];
      if (rowFits(aw, n)) {
        const cw = aw / n;
        const room = top ? hy : ah - hy - hh;
        const ry = Math.max(26, Math.min(34, Math.floor((room - gap - 10) / 2)));
        const rx = Math.max(30, Math.min(50, Math.floor(cw / 2) - 6));
        items.forEach((it, i) => spots.push({ it, cx: Math.round(cw * (i + 0.5)), cy: edge + toward * (gap + ry), rx, ry }));
      } else {
        // Two rows: the near one narrower, to leave gaps; the far one over the gaps.
        const m = rowMax(aw);
        const far = n - m;
        const cw = aw / m;
        const ry = 27;
        const nearCy = edge + toward * (gap + ry);
        const farCy = top ? Math.max(10 + ry, nearCy - 2 * ry - 6) : Math.min(ah - 10 - ry, nearCy + 2 * ry + 6);
        const via = nearCy - toward * (ry + 6);
        items.slice(0, m).forEach((it, i) => spots.push({ it, cx: Math.round(cw * (i + 0.5)), cy: nearCy, rx: Math.max(28, Math.min(46, Math.floor(cw / 2) - 14)), ry }));
        const gaps = far === 1 ? [Math.round(m / 2)] : Array.from({ length: far }, (_, k) => 1 + Math.round((k * (m - 2)) / (far - 1)));
        items.slice(m).forEach((it, k) => spots.push({ it, cx: Math.round(cw * gaps[k]), cy: farCy, rx: Math.max(28, Math.min(46, Math.floor(cw / 2) - 4)), ry, via }));
      }
      // Each path comes into the loop's side about where its clearing sits across the map, so it
      // flows mostly down to it, not across to a crowd in the middle; each side shifted a little
      // and each path a little more, so clearings placed alike don't get mirrored paths. Now and
      // then two neighbours swap places (by their trails, so always the same ones): their paths
      // cross on the way.
      const order = [...spots].sort((a, b) => a.cx - b.cx);
      const sideRand = rng(hash(order.map(s => s.it.key).join()));
      const shift = (sideRand() - 0.5) * 0.1;
      const [c0, c1] = [order[0].cx, order[order.length - 1].cx];
      const across = cx => (c1 > c0 ? 0.04 + (0.92 * (cx - c0)) / (c1 - c0) : 0.5); // the outermost to the loop's corners
      const slots = order.map(s => across(s.cx) + shift + ((hash(s.it.key) % 9) - 4) * 0.008);
      for (let i = 0; i + 1 < order.length; i += 1) if (sideRand() < 0.35) { [order[i], order[i + 1]] = [order[i + 1], order[i]]; i += 1; }
      order.forEach((s, rank) => { s.entry = hx + Math.round(e0 + (e1 - e0) * Math.max(0.02, Math.min(0.98, slots[rank]))); });
      // The shapes each path could take, all fine to walk: its own first, then others that sway
      // as much or more.
      const shapes = spots.map(s => {
        const y0 = exitY(s.cy, s.ry);
        // Not into another clearing, not back past where it set off, not past the loop, nor off the map.
        const others = spots.filter(o => o !== s);
        const ok = from => (x, y) => x >= 3 && x <= aw - 3 && (y - from) * -toward >= -1 && (ey - y) * -toward >= -0.5
          && others.every(o => ((x - o.cx) / (o.rx + 5)) ** 2 + ((y - o.cy) / (o.ry + 5)) ** 2 > 1);
        return VARIANTS.map((gain, j) => {
          const seed = hash(s.it.key) + j * 7919;
          if (s.via == null) return cells(wander(s.cx, y0, s.entry, ey, seed, ok(y0), { gain }));
          const rest = wander(s.cx, s.via, s.entry, ey, seed + 1, ok(s.via), { gain });
          return cells(soften(wander(s.cx, y0, s.cx, s.via, seed, ok(y0), { most: 3 }).concat(rest.slice(1))));
        });
      });
      // Each path takes the shape that costs least with the others' (COST): crossings lean toward
      // square, two paths don't cross twice close together (a knot), and paths don't run alongside
      // each other close enough to look as if they touch.
      const memo = new Map();
      const between = (i, j, o, pj) => {
        const k = `${i}.${j}.${o}.${pj}`;
        if (!memo.has(k)) memo.set(k, relation(shapes[i][j], shapes[o][pj]));
        return memo.get(k);
      };
      const pick = spots.map(() => 0);
      const cost = (i, j) => {
        let c = j ? COST.other : 0;
        pick.forEach((pj, o) => {
          if (o === i) return;
          const r = between(i, j, o, pj);
          c += COST.slant * r.slant + COST.knot * r.knots + (COST.touch * r.touch) / 10;
        });
        return c;
      };
      for (let pass = 0; pass < 4; pass += 1) {
        let moved = false;
        spots.forEach((_, i) => {
          let best = pick[i];
          let low = cost(i, best);
          for (let j = 0; j < shapes[i].length; j += 1) { const c = cost(i, j); if (c < low - 1e-9) { low = c; best = j; } }
          if (best !== pick[i]) { pick[i] = best; moved = true; }
        });
        if (!moved) break;
      }
      spots.forEach((s, i) => clearings.push({ ...s.it, cx: s.cx, cy: s.cy, rx: s.rx, ry: s.ry, top, seed: hash(s.it.key), paths: [shapes[i][pick[i]].pts] }));
    };
    side(list.slice(0, nt), true);
    side(list.slice(nt), false);
    return { hx, hy, hh, hub, clearings };
  }

  // A clearing's furniture and spots, around its middle.
  function clearingLayout(c) {
    const { cx, cy, rx, ry, top } = c;
    const sw = Math.min(2 * rx - 6, 88);
    const sign = { x: cx - Math.round(sw / 2), y: top ? cy - ry - 7 : cy + ry - 4, w: sw, h: 10 };
    const tent = { x: cx - 26, y: cy - 8, w: c.key === 'camp' ? 26 : 22, h: c.key === 'camp' ? 18 : 16 };
    const bench = { x: cx + 5, y: cy + 9, w: 24, h: 3 };
    // The notice board, behind the log on the right, with the trail's open to-dos pinned on it:
    // its face (frame included) is the box; a little roof over it, and posts down to `foot`.
    const board = { x: cx + Math.min(9, rx - 22), y: cy - 15, w: BOARD_W, h: BOARD_H };
    board.foot = board.y + board.h + 4;
    const places = {
      // A fifth or sixth to rest finds a free bit of ground near the first (placeFor).
      rest: [[cx + 10, cy + 13, 'down', 1], [cx + 23, cy + 13, 'down', 1], [cx - 22, cy + 19, 'down', 1], [cx - 9, cy + 19, 'down', 1]],
      start: [[tent.x + Math.round(tent.w / 2), tent.y + tent.h + 3, 'down'], [tent.x + Math.round(tent.w / 2) + 10, tent.y + tent.h + 5, 'down']],
    };
    const solid = [[tent.x - 1, tent.y - 2, tent.w + 2, tent.h + 1], [bench.x, bench.y - 1, bench.w, bench.h + 2], [sign.x - 2, sign.y - 2, sign.w + 4, sign.h + 6],
      [board.x - 1, board.y - 3, board.w + 2, board.foot - board.y + 4]];
    return { sign, tent, bench, board, places, solid };
  }
  // A board: 3 notes across, 2 down, each NOTE square with a pixel between.
  const NOTE = 4;
  const BOARD_COLS = 3;
  const BOARD_ROWS = 2;
  const BOARD_W = BOARD_COLS * (NOTE + 1) + 3;
  const BOARD_H = BOARD_ROWS * (NOTE + 1) + 3;
  const noteXY = (b, i) => [b.x + 2 + (i % BOARD_COLS) * (NOTE + 1), b.y + 2 + Math.floor(i / BOARD_COLS) * (NOTE + 1)];
  // Near a board, the woods keep clear: no tree whose crown would cover it, no bush on it.
  const nearBoard = (c, x, y, below) => x > c.board.x - 16 && x < c.board.x + c.board.w + 16 && y > c.board.y - 4 && y < c.board.foot + below;

  // ---------- the light through the day ----------
  // The day as the map keeps it, its "sky hour": the sun up at 6:30, highest at 13:00, down at
  // 19:30. [hour, tint, how much of it, how much lamps glow]: something new every hour or so, pink
  // at sunrise, warm through the morning, white at noon, golden late on, blue at night with the
  // lamps lit. Where you are (Auto), the real sunrise and sunset are stretched onto it (skyHour).
  const SUNRISE = 6.5;
  const SUNSET = 19.5;
  const DAYLIGHT = [
    [0, '#222b57', 0.6, 1], [4.75, '#252f5c', 0.58, 1], [5.6, '#3b4072', 0.5, 0.85], [6.5, '#d98f7f', 0.3, 0.45],
    [7.25, '#f2b38f', 0.2, 0.12], [8, '#f6d9b8', 0.12, 0], [9.5, '#fbe9cf', 0.06, 0], [11.25, '#fff6e8', 0.02, 0],
    [13, '#ffffff', 0, 0], [14.75, '#fff3df', 0.03, 0], [16.25, '#ffe2b8', 0.09, 0], [17.5, '#ffc98a', 0.18, 0.05],
    [18.5, '#f09454', 0.3, 0.25], [19.5, '#b85f86', 0.38, 0.55], [20.25, '#6f5a95', 0.46, 0.8], [21.25, '#2c3365', 0.57, 0.97],
    [22, '#222b57', 0.6, 1], [24, '#222b57', 0.6, 1],
  ];
  function daylight(hour) {
    let i = 0;
    while (i < DAYLIGHT.length - 2 && DAYLIGHT[i + 1][0] <= hour) i += 1;
    const [h0, c0, a0, l0] = DAYLIGHT[i];
    const [h1, c1, a1, l1] = DAYLIGHT[i + 1];
    const f = Math.max(0, Math.min(1, (hour - h0) / (h1 - h0 || 1)));
    const A = rgb(c0); const B = rgb(c1);
    return { tint: A.map((v, j) => Math.round(v + (B[j] - v) * f)), alpha: a0 + (a1 - a0) * f, lamps: l0 + (l1 - l0) * f };
  }
  // Sunrise, sunset and noon (local hours, by the computer's clock) on a date at a place: NOAA's
  // short formulas, within a minute or two. Where the sun doesn't rise or set that day: `polar`.
  function sunTimes(date, lat, lon) {
    const rad = Math.PI / 180;
    const day = Math.floor((new Date(date.getFullYear(), date.getMonth(), date.getDate()) - new Date(date.getFullYear(), 0, 0)) / 864e5);
    const y = ((2 * Math.PI) / 365) * (day - 1);
    const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(y) - 0.032077 * Math.sin(y) - 0.014615 * Math.cos(2 * y) - 0.040849 * Math.sin(2 * y));
    const decl = 0.006918 - 0.399912 * Math.cos(y) + 0.070257 * Math.sin(y) - 0.006758 * Math.cos(2 * y) + 0.000907 * Math.sin(2 * y)
      - 0.002697 * Math.cos(3 * y) + 0.00148 * Math.sin(3 * y);
    const offset = -new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).getTimezoneOffset();
    const local = m => ((((m + offset) / 60) % 24) + 24) % 24;
    const noon = local(720 - 4 * lon - eq);
    const cosH = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl);
    if (cosH > 1 || cosH < -1) return { noon, polar: cosH > 1 ? 'night' : 'day' };
    const ha = Math.acos(cosH) / rad;
    return { rise: local(720 - 4 * (lon + ha) - eq), set: local(720 - 4 * (lon - ha) - eq), noon };
  }
  // The clock's hour, as the sky hour: dawn, sunrise, noon, sunset and dusk where you are, put on
  // the map's own. The twilights get shorter where the night is short.
  function skyHour(clock, sun) {
    if (!sun) return clock;
    const turn = ((clock - sun.noon) / 24) * 2 * Math.PI;
    if (sun.polar === 'day') return 13 - 4.5 * (1 - Math.cos(turn)) / 2; // never below the morning's light
    if (sun.polar === 'night') return 5.4 * (1 + Math.cos(turn)) / 2; // a blue glow at noon, at most
    const tw = Math.min(1, (24 - (sun.set - sun.rise)) / 4.5);
    const xs = [sun.rise - 1.9 * tw, sun.rise, (sun.rise + sun.set) / 2, sun.set, sun.set + 2.5 * tw];
    const ys = [4.75, SUNRISE, 13, SUNSET, 22];
    let h = clock;
    if (h < xs[0]) h += 24;
    if (h >= xs[4]) return (ys[4] + ((h - xs[4]) / (xs[0] + 24 - xs[4])) * (ys[0] + 24 - ys[4])) % 24;
    let i = 0;
    while (i < 3 && h >= xs[i + 1]) i += 1;
    return ys[i] + ((h - xs[i]) / (xs[i + 1] - xs[i])) * (ys[i + 1] - ys[i]);
  }
  // Where the sun is at a sky hour, for the shadows: dx, which way they fall (-1 west in the
  // morning, 1 east in the evening); len, how much longer than at noon; vis, how strong (0 at
  // night).
  function sunAt(hour) {
    const t = (hour - SUNRISE) / (SUNSET - SUNRISE);
    if (t <= 0 || t >= 1) return { dx: 0, len: 0, vis: 0 };
    const up = Math.sin(Math.PI * t);
    return { dx: -Math.cos(Math.PI * t), len: Math.min(1.4, 1 / Math.max(0.42, up) - 1), vis: Math.min(1, up * 3) };
  }

  // ---------- the paths as a network ----------
  // Lines of path become a graph: wherever two cross, or one ends on another, or a spot hangs
  // off one, there's a node; between nodes, edges that follow the line. Walkers take the
  // shortest way through it.
  function crossing([ax, ay], [bx, by], [cx, cy], [dx, dy]) {
    const rx = bx - ax; const ry = by - ay; const sx = dx - cx; const sy = dy - cy;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
    const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
    return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6 ? [t, u] : null;
  }
  function network(lines, hooks) {
    const nodes = [];
    const node = (x, y, kind) => {
      let i = nodes.findIndex(n => Math.abs(n.x - x) < 2 && Math.abs(n.y - y) < 2);
      if (i < 0) { nodes.push({ x, y, kinds: new Set() }); i = nodes.length - 1; }
      if (kind) nodes[i].kinds.add(kind);
      return i;
    };
    const L = lines.map(l => ({ ...l, pts: l.closed ? [...l.pts, l.pts[0]] : l.pts, cuts: [] }));
    const at = (l, pos) => {
      const i = Math.min(Math.floor(pos), l.pts.length - 2);
      const t = pos - i;
      const [ax, ay] = l.pts[i];
      const [bx, by] = l.pts[i + 1];
      return [ax + (bx - ax) * t, ay + (by - ay) * t];
    };
    const project = (l, x, y) => {
      let best = { pos: 0, d: Infinity };
      for (let i = 0; i < l.pts.length - 1; i += 1) {
        const [ax, ay] = l.pts[i];
        const [bx, by] = l.pts[i + 1];
        const vx = bx - ax; const vy = by - ay;
        const f = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)));
        const d = Math.hypot(ax + vx * f - x, ay + vy * f - y);
        if (d < best.d) best = { pos: i + f, d };
      }
      return best;
    };
    const cut = (l, pos, n) => {
      const [x, y] = at(l, pos);
      const id = n ?? node(x, y);
      nodes[id].kinds.add(l.kind);
      l.cuts.push({ pos, n: id });
      return id;
    };
    for (const l of L) { l.start = cut(l, 0); l.end = cut(l, l.pts.length - 1); }
    // An end lying on another line joins it there.
    for (const l of L) {
      for (const [k, end] of [[l.start, l.pts[0]], [l.end, l.pts[l.pts.length - 1]]]) {
        for (const m of L) {
          if (m === l) continue;
          const p = project(m, ...end);
          if (p.d < 1.5) cut(m, p.pos, k);
        }
      }
    }
    for (let a = 0; a < L.length; a += 1) {
      for (let b = a + 1; b < L.length; b += 1) {
        const A = L[a]; const B = L[b];
        for (let i = 0; i < A.pts.length - 1; i += 1) {
          for (let j = 0; j < B.pts.length - 1; j += 1) {
            const hit = crossing(A.pts[i], A.pts[i + 1], B.pts[j], B.pts[j + 1]);
            if (hit) cut(B, j + hit[1], cut(A, i + hit[0]));
          }
        }
      }
    }
    const hooked = hooks.map(h => cut(L[h.line], project(L[h.line], h.x, h.y).pos));
    const adj = nodes.map(() => []);
    for (const l of L) {
      const cuts = l.cuts.sort((p, q) => p.pos - q.pos);
      for (let c = 1; c < cuts.length; c += 1) {
        const a = cuts[c - 1];
        const b = cuts[c];
        if (a.n === b.n) continue;
        const pts = [at(l, a.pos)];
        for (let v = Math.floor(a.pos) + 1; v < b.pos; v += 1) pts.push(l.pts[v]);
        pts.push(at(l, b.pos));
        let len = 0;
        for (let k = 1; k < pts.length; k += 1) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
        adj[a.n].push({ to: b.n, pts, len });
        adj[b.n].push({ to: a.n, pts: [...pts].reverse(), len });
      }
    }
    return { nodes, adj, hooked, lines: L };
  }
  // The edges of the shortest way from one node to another.
  function shortest(net, from, to) {
    const n = net.nodes.length;
    const dist = new Array(n).fill(Infinity);
    const prev = new Array(n).fill(null);
    const done = new Uint8Array(n);
    dist[from] = 0;
    for (;;) {
      let u = -1;
      for (let i = 0; i < n; i += 1) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || u === to) break;
      done[u] = 1;
      for (const e of net.adj[u]) if (dist[u] + e.len < dist[e.to]) { dist[e.to] = dist[u] + e.len; prev[e.to] = { e, from: u }; }
    }
    const out = [];
    for (let v = to; v !== from && prev[v]; v = prev[v].from) out.unshift(prev[v].e);
    return out;
  }

  // ---------- drawing the ground: once per layout ----------
  function buildWorld(aw, ah, list, season = 'summer') {
    const { hx, hy, hh, hub, clearings } = plan(aw, ah, list);
    const kind = new Uint8Array(aw * ah);
    const blocked = new Uint8Array(aw * ah);
    const inside = (x, y) => x >= 0 && y >= 0 && x < aw && y < ah;
    const set = (x, y, k) => { if (inside(x, y)) kind[y * aw + x] = k; };
    const block = (x, y, w, h) => { for (let j = y; j < y + h; j += 1) for (let i = x; i < x + w; i += 1) if (inside(i, j)) blocked[j * aw + i] = 1; };
    const disc = (x, y, r, k) => {
      for (let j = -r; j <= r; j += 1) for (let i = -r; i <= r; i += 1) if (i * i + j * j <= r * r + r) set(Math.round(x + i), Math.round(y + j), k);
    };
    const rand = rng(hash(list.map(c => c.key).join()) + aw * 31 + ah);
    const [fx, fy] = hub.fire;
    const [lx, ly] = hub.lounge;

    // The paths, as lines: the loop round the hub and each clearing's paths to it.
    const ring = hub.ring.map(([x, y]) => [hx + x, hy + y]);
    const lines = [{ pts: ring, closed: true, kind: 'ring' }];
    for (const c of clearings) { c.line = lines.length; for (const pts of c.paths) lines.push({ pts, kind: 'spoke' }); }
    // Every place in the hub hangs off the loop.
    const hubPlaces = Object.fromEntries(Object.entries(hub.places).map(([spot, list2]) => [spot, list2.map(([x, y, f, s]) => [hx + x, hy + y, f, s])]));
    const hooks = [];
    for (const list2 of Object.values(hubPlaces)) for (const [x, y] of list2) hooks.push({ line: 0, x, y });
    const net = network(lines, hooks);
    let h = 0;
    // A place: [x, y, facing, sitting, aside, node it hangs off].
    for (const spot of Object.keys(hubPlaces)) hubPlaces[spot] = hubPlaces[spot].map(([x, y, f, s]) => [x, y, f, s || 0, 0, net.hooked[h++]]);
    for (const c of clearings) c.exit = net.lines[c.line].start;

    // Open ground: the hub's meadow, each clearing, the paths and the plaza round the fire.
    for (let y = hy - 4; y < hy + hh + 4; y += 1) {
      for (let x = hx - 6; x < hx + HUB_W + 6; x += 1) {
        const u = (x - hx - HUB_W / 2) / (HUB_W / 2 + 5);
        const v = (y - hy - hh / 2) / (hh / 2 + 4);
        if (u ** 4 + v ** 4 <= 1) set(x, y, GROUND.MEADOW);
      }
    }
    for (const c of clearings) {
      const wob = rng(c.seed);
      const bumps = Array.from({ length: 12 }, () => 0.9 + wob() * 0.18);
      for (let y = c.cy - c.ry - 6; y <= c.cy + c.ry + 6; y += 1) {
        for (let x = c.cx - c.rx - 6; x <= c.cx + c.rx + 6; x += 1) {
          const a = Math.atan2(y - c.cy, x - c.cx);
          const b = bumps[Math.floor(((a + Math.PI) / (2 * Math.PI)) * 12) % 12];
          if (((x - c.cx) / (c.rx * b)) ** 2 + ((y - c.cy) / (c.ry * b)) ** 2 <= 1) set(x, y, GROUND.MEADOW);
        }
      }
      Object.assign(c, clearingLayout(c));
      for (const spot of Object.keys(c.places)) c.places[spot] = c.places[spot].map(([x, y, f, s]) => [x, y, f, s || 0, 0, c.exit]);
    }
    for (let y = -18; y <= 18; y += 1) for (let x = -24; x <= 24; x += 1) if ((x / 24) ** 2 + (y / 18) ** 2 <= 1) set(hx + fx + x, hy + fy + y, GROUND.PLAZA);
    const stamp = (pts, r) => {
      for (let i = 1; i < pts.length; i += 1) {
        const [ax, ay] = pts[i - 1];
        const [bx, by] = pts[i];
        const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 1.5);
        for (let s = 0; s <= n; s += 1) disc(ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n, r, GROUND.PATH);
      }
    };
    stamp([...ring, ring[0]], 4);
    const gs = hub.gateStub;
    stamp([[hx + 48, hy + gs], [hx + 22, hy + gs], [hx + 22, hy + gs + 33]], 4);
    for (const l of net.lines.slice(1)) stamp(l.pts, 3);
    const [pondX, pondY, prx, pry] = [hx + hub.pond[0], hy + hub.pond[1], hub.pond[2], hub.pond[3]];
    const pond = (x, y) => ((x - pondX) / prx) ** 2 + ((y - pondY) / pry) ** 2 <= 1;
    for (let y = pondY - pry - 2; y < pondY + pry + 2; y += 1) for (let x = pondX - prx - 2; x < pondX + prx + 2; x += 1) if (pond(x, y)) set(x, y, GROUND.WATER);

    // Paint the ground a pixel at a time: patches of grass blended with a dither, the paths with
    // a ragged edge where the grass creeps in, the pond deeper in the middle.
    const cv = document.createElement('canvas');
    cv.width = aw; cv.height = ah;
    const g = cv.getContext('2d');
    const img = g.createImageData(aw, ah);
    const seed0 = hash(list.map(c => c.key).join());
    const big = noise(seed0 + 1, 11);
    const small = noise(seed0 + 2, 4);
    const C = {
      forest: P.forest.map(rgb), grass: P.grass.map(rgb), path: rgb(P.path), pathD: rgb(P.pathD), pathL: rgb(P.pathL), edge: rgb(P.pathEdge),
      plaza: rgb(P.plaza), water: rgb(P.water), waterS: rgb(P.waterS), deep: rgb(P.waterDeep), foam: rgb(P.waterL), sand: rgb(P.sand),
    };
    // The season on the ground: grass going over in autumn; in winter, snow on all but the
    // trodden paths, and ice round the pond's edge.
    const winter = season === 'winter';
    if (season === 'autumn') C.grass = ['#4b5a37', '#57683b', '#647341'].map(rgb);
    if (season === 'spring') C.grass = ['#3b5f3d', '#436b40', '#4d7745'].map(rgb);
    const snow = ['#c9d4dc', '#d9e2e8', '#e8eef2'].map(rgb);
    const ice = rgb('#b4ccd6');
    const iceL = rgb('#d6e6ec');
    const k = (x, y) => (inside(x, y) ? kind[y * aw + x] : GROUND.FOREST);
    const dirt = n => n === GROUND.PATH || n === GROUND.PLAZA;
    const [px, py] = [pondX, pondY];
    for (let y = 0; y < ah; y += 1) {
      for (let x = 0; x < aw; x += 1) {
        const here = kind[y * aw + x];
        const r = rand();
        const v = big(x, y) * 0.75 + small(x, y) * 0.25 + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.3;
        const tone = Math.max(0, Math.min(2, Math.floor(v * 3)));
        let col;
        if (here === GROUND.WATER) {
          const e = ((x - px) / prx) ** 2 + ((y - py) / pry) ** 2;
          if (winter && e > 0.6) col = r < 0.12 || k(x, y - 1) !== GROUND.WATER ? iceL : ice;
          else col = k(x, y - 1) !== GROUND.WATER ? C.foam : e > 0.62 ? C.waterS : e > 0.25 ? C.water : C.deep;
        } else if (winter && (here === GROUND.MEADOW || here === GROUND.FOREST) && v > (here === GROUND.FOREST ? 0.38 : 0.3)) {
          col = snow[tone];
        } else if (dirt(here)) {
          const edge = !dirt(k(x - 1, y)) || !dirt(k(x + 1, y)) || !dirt(k(x, y - 1)) || !dirt(k(x, y + 1));
          if (edge && r < 0.3) col = C.grass[tone];
          else if (edge) col = C.pathD;
          else col = r < 0.06 ? C.pathD : r < 0.13 ? C.pathL : here === GROUND.PLAZA ? C.plaza : C.path;
        } else if ([k(x - 1, y), k(x + 1, y), k(x, y - 1), k(x, y + 1)].some(dirt)) col = C.edge;
        else if ([k(x - 1, y), k(x + 1, y), k(x, y - 1), k(x, y + 2), k(x - 2, y), k(x + 2, y)].some(n => n === GROUND.WATER)) col = C.sand;
        else col = here === GROUND.MEADOW ? C.grass[tone] : C.forest[tone];
        const o = (y * aw + x) * 4;
        img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    const R = (x, y, w, hgt, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, hgt); };
    const H = (x, y, w, hgt, c) => R(hx + x, hy + y, w, hgt, c);
    const lights = []; // [x, y, radius, [r, g, b], flicker]
    const blooms = []; // flowers, where butterflies go

    // Grass tufts, thicker in the lighter patches, and flowers in little clusters. A tuft's
    // roots are painted here; its tips are drawn every frame, to bend with the wind.
    const tufts = [];
    for (let i = 0; i < (aw * ah) / 90; i += 1) {
      const x = Math.floor(rand() * aw); const y = Math.floor(rand() * ah);
      if (k(x, y) !== GROUND.MEADOW || k(x + 2, y + 2) !== GROUND.MEADOW || k(x - 1, y + 2) !== GROUND.MEADOW) continue;
      if (big(x, y) < 0.35 && rand() < 0.6) continue;
      if (winter && rand() < 0.7) continue;
      const light = rand() < 0.35;
      const c = season === 'autumn' ? (light ? '#a89a58' : '#7f8048') : winter ? (light ? '#9aa88a' : '#6f8466') : light ? P.tuftL : P.tuft;
      R(x, y + 1, 1, 1, c); R(x + 2, y + 1, 1, 1, c); R(x + 1, y, 1, 2, c);
      tufts.push([x, y, c]);
    }
    const bloomEvery = { spring: 650, summer: 1400, autumn: 4200, winter: Infinity }[season] || 1400;
    for (let i = 0; i < (aw * ah) / bloomEvery; i += 1) {
      const x = Math.floor(rand() * aw); const y = Math.floor(rand() * ah);
      if (k(x, y) !== GROUND.MEADOW) continue;
      const c = P.flower[[0, 1, 3, 4][Math.floor(rand() * 4)]];
      const n = 3 + Math.floor(rand() * 4);
      for (let j = 0; j < n; j += 1) {
        const fx2 = x + Math.floor(rand() * 9) - 4; const fy2 = y + Math.floor(rand() * 7) - 3;
        if (k(fx2, fy2) !== GROUND.MEADOW || k(fx2, fy2 + 1) !== GROUND.MEADOW) continue;
        R(fx2, fy2 + 1, 1, 1, P.tuft); R(fx2 - 1, fy2, 3, 1, c); R(fx2, fy2 - 1, 1, 3, c); R(fx2, fy2, 1, 1, P.flower[0]);
      }
      blooms.push([x, y]);
    }
    // Pebbles on the paths.
    for (let i = 0; i < (aw * ah) / 500; i += 1) {
      const x = Math.floor(rand() * aw); const y = Math.floor(rand() * ah);
      if (k(x, y) === GROUND.PATH && k(x + 1, y) === GROUND.PATH && k(x, y + 1) === GROUND.PATH) { R(x, y, 2, 1, '#c9b38c'); R(x, y + 1, 2, 1, P.pathD); }
    }

    // The hub's furniture, each piece drawn where hubOf puts it. The trail kiosk: a map on two
    // posts, under a little roof;
    const K = (x, y, w, hgt, c) => H(x + hub.kiosk[0], y + hub.kiosk[1], w, hgt, c);
    K(13, 8, 2, 26, P.woodD); K(39, 8, 2, 26, P.woodD); K(13, 8, 1, 26, P.wood);
    K(10, 9, 34, 17, P.woodD); K(11, 10, 32, 15, P.paper);
    K(13, 12, 8, 4, '#a9c48c'); K(14, 19, 7, 4, '#a9c48c'); K(27, 15, 13, 6, '#93c3d6'); K(29, 16, 9, 1, '#b7dbe6');
    for (let i = 0; i < 14; i += 1) if (i % 2 === 0) K(13 + i * 2, 18 - Math.round(i * 0.35), 1, 1, '#b0563f'); // the trail, dotted
    K(11, 10, 32, 1, 'rgba(60,40,20,0.25)');
    for (let j = 0; j < 7; j += 1) {
      const half = Math.min(19, 5 + j * 3);
      K(27 - half, 2 + j, half * 2, 1, j === 6 ? P.woodD : j % 2 ? P.roof : P.roofL);
    }
    K(26, 1, 2, 1, P.roofL);
    // the rock: a big boulder to sit on with two smaller ones by it, lumpy and in facets lit from
    // the top left, moss on top (snow in winter), grass at its foot and pebbles round it;
    const Rk = (x, y, w, hgt, c) => H(x + hub.rockAt[0], y + hub.rockAt[1], w, hgt, c);
    {
      const ROCK = ['#4f555c', '#666d74', '#80878e', '#9ca2a8', '#bcc1c6']; // dark to light
      const EDGE = '#3a3f45';
      const L = [-0.5, -0.66, 0.56]; // the light: from the top left, and above
      const noise = (x, y) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % 100;
      // [cx, cy, rx, ry, lumpiness phase, facet seeds]
      const stones = [
        [150, 20, 17, 11, 0.7, [[-0.55, -0.45], [0, -0.6], [0.5, -0.4], [-0.75, 0.15], [-0.25, 0.2], [0.3, 0.25], [0.75, 0.1], [-0.1, 0.65], [0.5, 0.65]]],
        [135, 28, 5.5, 3.6, 2.1, [[-0.4, -0.3], [0.4, -0.2], [0, 0.5]]],
        [168, 27, 8.5, 5.6, 4.2, [[-0.4, -0.45], [0.35, -0.35], [-0.45, 0.35], [0.4, 0.4]]],
      ];
      Rk(127, 29, 52, 3, 'rgba(8,20,14,0.22)'); Rk(131, 30, 44, 3, 'rgba(8,20,14,0.2)'); // where they meet the ground
      for (const [cx, cy, rx, ry, ph, seeds] of stones) {
        // Inside: an ellipse made lumpy, its base cut flat where it sits on the ground.
        const shape = (x, y) => {
          const dx = (x + 0.5 - cx) / rx; const dy = (y + 0.5 - cy) / ry;
          const a = Math.atan2(dy, dx);
          const rr = 1 + 0.07 * Math.sin(3 * a + ph) + 0.045 * Math.sin(5 * a + ph * 2.3);
          return dy < 0.82 && dx * dx + dy * dy <= rr * rr ? [dx / rr, dy / rr] : null;
        };
        const tone = ([nx, ny], bias) => {
          const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
          const i = nx * L[0] + ny * L[1] + nz * L[2] + bias;
          return i > 0.86 ? 4 : i > 0.66 ? 3 : i > 0.42 ? 2 : i > 0.16 ? 1 : 0;
        };
        // Each facet is flat: lit as the rock is at its seed.
        const facets = seeds.map(([sx, sy], k) => ({ sx, sy, t: tone([sx * 0.95, sy * 0.95], ((k * 37) % 7 - 3) * 0.03) }));
        for (let y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry); y += 1) {
          for (let x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 2); x += 1) {
            const n = shape(x, y);
            if (!n) continue;
            const edge = !shape(x - 1, y) || !shape(x + 1, y) || !shape(x, y - 1) || !shape(x, y + 1);
            if (edge) { Rk(x, y, 1, 1, EDGE); continue; }
            let best = facets[0]; let bd = Infinity;
            for (const f of facets) { const d = (n[0] - f.sx) ** 2 + ((n[1] - f.sy) * 1.3) ** 2; if (d < bd) { bd = d; best = f; } }
            let col = ROCK[best.t];
            // the top: moss in clumps (in winter, a cap of snow)
            const top = n[1] < -0.38 - (n[0] > 0 ? 0.12 : 0);
            if (top && winter) col = n[1] < -0.62 || noise(x >> 1, y) % 3 ? '#e9eff2' : '#d4dee4';
            else if (top && noise(x >> 1, y >> 1) < 55) col = noise(x, y) < 30 ? '#86a85c' : P.moss;
            Rk(x, y, 1, 1, col);
          }
        }
      }
      // a crack down the big one's face, and grass at their foot;
      for (const [x, y] of [[147, 18], [146, 19], [146, 20], [145, 21], [145, 22]]) Rk(x, y, 1, 1, ROCK[0]);
      for (const [x, y, h] of [[132, 30, 2], [139, 29, 3], [141, 30, 2], [156, 30, 2], [161, 31, 3], [175, 31, 2], [177, 30, 2]]) {
        Rk(x, y - h + 1, 1, h, winter ? '#9aa88a' : season === 'autumn' ? '#a89a58' : P.tuftL);
      }
    }
    for (const [x, y] of [[126, 31], [179, 30], [158, 35]]) { Rk(x, y, 3, 2, P.stone); Rk(x, y, 2, 1, P.stoneL); Rk(x + 2, y + 1, 1, 1, P.stoneD); }
    // the campfire: crossed logs in a ring of stones, and two logs to sit on;
    for (let i = 0; i < 12; i += 1) {
      const t = (i / 12) * Math.PI * 2;
      const sx = Math.round(fx + Math.cos(t) * 8) - 1; const sy = Math.round(fy + Math.sin(t) * 5) - 1;
      H(sx, sy, 3, 2, i % 3 ? P.stone : P.stoneD); H(sx, sy, 2, 1, P.stoneL);
    }
    H(fx - 4, fy - 1, 9, 3, '#2a1f18');
    for (let i = 0; i < 7; i += 1) { H(fx - 3 + i, fy - 1 + Math.floor(i / 3), 1, 1, '#4a3222'); H(fx + 3 - i, fy - 1 + Math.floor(i / 3), 1, 1, '#4a3222'); }
    drawLog(g, hx + fx - 21, hy + fy + 4, 12); drawLog(g, hx + fx + 9, hy + fy + 4, 12);
    lights.push([hx + fx, hy + fy - 2, 34, [255, 170, 90], 1]);
    // the deck where those who've finished rest: planks, two benches, a lantern, and a string of
    // little lights between its corner posts;
    H(lx - 33, ly - 9, 66, 18, P.woodD);
    for (let j = ly - 8, row = 0; j < ly + 8; j += 3, row += 1) {
      H(lx - 32, j, 64, 2, P.wood);
      for (let x = (row % 2 ? 8 : 0); x < 64; x += 16) H(lx - 32 + x, j, 1, 2, P.woodD);
    }
    H(lx - 33, ly - 9, 66, 1, P.woodL); H(lx - 33, ly + 9, 66, 1, 'rgba(8,20,14,0.35)');
    for (const x of [lx - 33, lx + 31]) { H(x, ly - 16, 2, 8, P.woodD); H(x, ly - 16, 1, 8, P.wood); }
    for (const x of [lx - 28, lx + 4]) {
      H(x, ly - 3, 24, 2, P.woodD); H(x, ly - 3, 24, 1, P.wood); // the backs
      H(x, ly + 1, 24, 3, P.woodL); H(x, ly + 1, 24, 1, '#d8a674');
      H(x + 1, ly + 4, 2, 2, P.woodD); H(x + 21, ly + 4, 2, 2, P.woodD);
    }
    H(lx, ly - 16, 1, 15, '#3a3a40'); H(lx - 2, ly - 19, 5, 4, '#3a3a40'); H(lx - 1, ly - 18, 3, 2, '#ffd27a');
    lights.push([hx + lx, hy + ly - 17, 18, [255, 205, 120], 0]);
    const strand = (x0, y0, x1, y1) => {
      const n = Math.round(Math.abs(x1 - x0));
      for (let i = 0; i <= n; i += 1) {
        const s = i / n;
        const x = Math.round(x0 + (x1 - x0) * s);
        const y = Math.round(y0 + (y1 - y0) * s + Math.sin(Math.PI * s) * 3);
        H(x, y, 1, 1, '#3a3328');
        if (i % 4 === 2) {
          const c = P.bulbs[(i / 4 + (x0 < x1 ? 0 : 1)) % P.bulbs.length | 0];
          H(x, y + 1, 1, 1, c);
          lights.push([hx + x, hy + y + 1, 4, rgb(c), 0]);
        }
      }
    };
    strand(lx - 32, ly - 16, lx - 1, ly - 18); strand(lx + 1, ly - 18, lx + 31, ly - 16);
    // the fence across the stub of path, and the posts the gate hangs between (the gate moves);
    const G = (x, y, w, hgt, c) => H(x + hub.gateAt[0], y, w, hgt, c);
    const gb = hub.gateAt[1];
    for (const y of [gb + 21, gb + 26]) { G(12, y, 11, 2, P.wood); G(38, y, 11, 2, P.wood); G(12, y, 11, 1, P.woodL); G(38, y, 11, 1, P.woodL); }
    for (const x of [11, 47]) { G(x, gb + 17, 2, 14, P.woodD); G(x, gb + 17, 2, 1, P.woodL); }
    for (const x of [21, 37]) { G(x, gb + 15, 3, 17, P.woodD); G(x, gb + 15, 3, 1, P.woodL); }
    G(11, gb + 31, 38, 1, 'rgba(8,20,14,0.3)');
    for (const [x, y, c] of [[9, gb + 30, 1], [50, gb + 29, 3], [15, gb + 32, 4]]) { G(x - 1, y, 3, 1, P.flower[c]); G(x, y - 1, 1, 3, P.flower[c]); G(x, y, 1, 1, P.flower[0]); }
    // the pond: lily pads, one in flower, reeds and a few stones on the bank;
    const [pcx, pcy] = hub.pond;
    for (const [x, y, f] of [[pcx - 9, pcy - 2, 1], [pcx + 9, pcy + 5, 0], [pcx + 2, pcy + 8, 0]]) {
      H(x - 2, y, 5, 2, P.lily); H(x - 1, y - 1, 3, 1, P.lily); H(x, y, 1, 1, P.lilyD); H(x - 2, y + 1, 5, 1, P.lilyD);
      if (f) { H(x, y - 1, 1, 1, '#f6c3d6'); H(x - 1, y, 1, 1, '#f6c3d6'); H(x + 1, y, 1, 1, '#f6c3d6'); }
    }
    const reeds = [[-19, -7], [-17, -9], [-15, -6], [18, 4], [20, 2], [21, 5]].map(([x, y]) => [hx + pcx + x, hy + pcy + y]);
    for (const [x, y] of reeds) R(x, y + 3, 1, 3, '#5f8a3e'); // their tops sway (live)
    for (const [x, y] of [[pcx - 21, pcy + 2], [pcx + 21, pcy + 10], [pcx - 13, pcy + 11]]) { H(x, y, 3, 2, P.stone); H(x, y, 2, 1, P.stoneL); }
    // and a tree or two inside the loop when there's room (drawn with the woods, below).
    const hubTrees = ly - fy >= 44 ? [lx - 44, lx + 44].map(x => [hx + x, hy + Math.round((fy + ly) / 2) + 8, 0.6]) : [];

    // Each clearing: a tent in the trail's own colour with a lantern by it, a log to sit on, flowers
    // and the sign with the trail's name.
    for (const c of clearings) {
      const { tent, bench, sign } = c;
      const [light, dark] = c.key === 'camp' ? ['#e3cb98', '#bfa677'] : P.tents[c.seed % P.tents.length];
      const mid = tent.x + Math.round(tent.w / 2);
      R(tent.x - 1, tent.y + tent.h, tent.w + 4, 2, 'rgba(8,20,14,0.3)');
      for (let j = 0; j < tent.h; j += 1) {
        const w = Math.max(2, Math.round(((j + 1) / tent.h) * tent.w));
        const x0 = tent.x + Math.round((tent.w - w) / 2);
        R(x0, tent.y + j, Math.ceil(w / 2), 1, light);
        R(x0 + Math.ceil(w / 2), tent.y + j, Math.floor(w / 2), 1, dark);
        R(x0 - 1, tent.y + j, 1, 1, '#3a2e22'); R(x0 + w, tent.y + j, 1, 1, '#3a2e22');
      }
      const door = Math.round(tent.h * 0.55);
      for (let j = 0; j < door; j += 1) {
        const w = Math.max(1, Math.round(((j + 1) / door) * (tent.w / 3)));
        R(mid - Math.floor(w / 2), tent.y + tent.h - door + j, w, 1, '#2b2119');
      }
      R(mid, tent.y - 2, 1, 3, P.woodD);
      for (let i = 0; i < 4; i += 1) { R(tent.x - 1 - i, tent.y + 5 + i * 3, 1, 1, '#d6cdb8'); R(tent.x + tent.w + i, tent.y + 5 + i * 3, 1, 1, '#d6cdb8'); }
      if (c.key === 'camp') { R(mid, tent.y - 12, 1, 11, P.woodD); R(mid + 1, tent.y - 12, 7, 4, '#c0473a'); R(mid + 1, tent.y - 12, 7, 1, '#d8665a'); }
      // the lantern on its post, at the tent's left;
      const lpx = tent.x - 5;
      const lpy = tent.y + tent.h;
      R(lpx, lpy - 9, 1, 9, '#3a3a40'); R(lpx - 1, lpy - 12, 3, 3, '#3a3a40'); R(lpx, lpy - 11, 1, 1, '#ffd27a');
      lights.push([lpx, lpy - 11, 13, [255, 200, 110], 0]);
      drawLog(g, bench.x, bench.y - 1, bench.w);
      R(sign.x + 3, sign.y + sign.h, 2, 5, P.woodD); R(sign.x + sign.w - 5, sign.y + sign.h, 2, 5, P.woodD);
      R(sign.x, sign.y, sign.w, sign.h, P.woodD); R(sign.x + 1, sign.y + 1, sign.w - 2, sign.h - 2, P.wood); R(sign.x, sign.y, sign.w, 1, P.woodL);
      R(sign.x + 2, sign.y + 2, 1, 1, '#3a2a1c'); R(sign.x + sign.w - 3, sign.y + 2, 1, 1, '#3a2a1c');
      R(sign.x, sign.y + sign.h, sign.w, 1, 'rgba(8,20,14,0.3)');
      for (const s of c.solid) block(...s);
      block(lpx - 1, lpy - 6, 3, 7);
    }

    // The edge of the woods: bushes, some with berries, where the open ground meets the trees.
    const edgeOf = (x, y) => {
      if (k(x, y) !== GROUND.FOREST) return false;
      let meadow = false;
      for (let j = -4; j <= 5; j += 1) for (let i = -5; i <= 5; i += 1) { const n = k(x + i, y + j); if (dirt(n) || n === GROUND.WATER) return false; if (n === GROUND.MEADOW) meadow = true; }
      return meadow && !clearings.some(c => (x > c.sign.x - 6 && x < c.sign.x + c.sign.w + 6 && y > c.sign.y - 4 && y < c.sign.y + c.sign.h + 10) || nearBoard(c, x, y, 8));
    };
    const bushes = [];
    for (let i = 0; i < (aw * ah) / 60; i += 1) {
      const x = Math.floor(rand() * aw); const y = Math.floor(rand() * ah);
      if (edgeOf(x, y) && !bushes.some(([bx, by]) => Math.abs(bx - x) < 7 && Math.abs(by - y) < 5)) bushes.push([x, y]);
    }

    // Trees wherever the ground is closed, back to front, with the bushes among them.
    const trees = [];
    const open = (x, y) => {
      for (let j = y - 19; j <= y + 2; j += 3) for (let i = x - 8; i <= x + 8; i += 4) if (k(i, j) !== GROUND.FOREST) return true;
      return clearings.some(c => (x > c.sign.x - 10 && x < c.sign.x + c.sign.w + 10 && y > c.sign.y - 4 && y < c.sign.y + c.sign.h + 22) || nearBoard(c, x, y, 24));
    };
    for (let y = 4, r = 0; y < ah + 22; y += 10, r += 1) {
      for (let x = (r % 2 ? 6 : 0) - 4; x < aw + 10; x += 12) {
        const tx = x + Math.floor(rand() * 5) - 2;
        const ty = y + Math.floor(rand() * 4);
        if (!open(tx, ty)) trees.push([tx, ty, rand()]);
      }
    }
    // Each tree and bush is drawn once into an atlas, its shadow on the ground; the map draws them
    // every frame from there, back to front, so the top of a crown can lean when a gust goes by.
    // [x, y] is the foot; [ox, oy, w, h] its picture's box from there; `cut` the rows that lean.
    // Each crown's colours for the season, from randomness of its own so the woods keep their
    // shape whatever the season.
    const srand = rng(seed0 + 7);
    const crown = () => {
      const r = srand();
      if (season === 'autumn') return r < 0.24 ? 'orange' : r < 0.44 ? 'gold' : r < 0.54 ? 'red' : 'green';
      return winter ? 'winter' : 'green';
    };
    const flora = [];
    for (const [x, y, r] of [...trees, ...hubTrees]) {
      if (r < 0.33) { flora.push({ x, y, type: 'pine', ox: -9, oy: -21, w: 20, h: 22, cut: 10 }); continue; }
      const size = r > 0.75 ? 2 : r > 0.5 ? 1 : 0;
      const rr = [6, 7, 9][size];
      const blossom = season === 'spring' && srand() < 0.3 ? (srand() < 0.65 ? '#ee9dbb' : '#f4c0d4') : null;
      flora.push({ x, y, type: 'tree', size, ox: -15, oy: -(2 * rr + 8), w: 31, h: 2 * rr + 9, cut: rr + 3, crown: crown(), blossom });
    }
    for (const [x, y] of bushes) {
      const r = 3 + Math.floor(rand() * 2);
      flora.push({ x, y, type: 'bush', r, berries: rand() < 0.3 ? (rand() < 0.5 ? '#c4553f' : '#8a7bd0') : null, ox: -8, oy: -(2 * r + 3), w: 17, h: 2 * r + 5, cut: r, crown: season === 'autumn' && srand() < 0.4 ? 'red' : crown() });
    }
    flora.sort((a, b) => a.y - b.y);
    const atlas = document.createElement('canvas');
    let ax = 0; let ay = 0; let rowH = 0;
    for (const f of flora) {
      if (ax + f.w > 512) { ax = 0; ay += rowH; rowH = 0; }
      f.sx = ax; f.sy = ay; ax += f.w; rowH = Math.max(rowH, f.h);
      f.ph = Math.floor(rand() * 9); // not every crown in a column moves at once
    }
    atlas.width = 512; atlas.height = Math.max(1, ay + rowH);
    const ag = atlas.getContext('2d');
    for (const f of flora) {
      ag.save();
      ag.beginPath(); ag.rect(f.sx, f.sy, f.w, f.h); ag.clip();
      const x = f.sx - f.ox; const y = f.sy - f.oy;
      // Their shadows go with the sun: drawn on their own, by the hour (shadowsAt).
      if (f.type === 'pine') drawPine(ag, x, y, false, winter);
      else if (f.type === 'tree') drawTree(ag, x, y, f.size, rand, false, CROWNS[f.crown], { blossom: f.blossom, snow: winter });
      else drawBush(ag, x, y, f.r, rand, winter ? null : f.berries, false, CROWNS[f.crown], winter);
      ag.restore();
    }
    const shrooms = [];
    for (let i = 0; i < trees.length; i += 7) { const [x, y] = trees[i]; if (k(x + 4, y + 2) === GROUND.FOREST) shrooms.push([x + 4, y + 2]); }
    // Leaves come off the trees at the edge of the woods, where they can be seen drifting.
    const edgeTrees = trees.filter(([x, y]) => [k(x + 10, y + 4), k(x + 16, y + 10), k(x + 6, y + 12)].includes(GROUND.MEADOW));
    for (const [x, y] of trees) block(x - 7, y - 12, 15, 15);
    for (const [x, y] of bushes) block(x - 4, y - 4, 9, 6);
    for (const [x, y] of hubTrees) block(x - 7, y - 12, 15, 15);
    // A tuft's tips are drawn live only where nothing was painted over them since.
    const final = g.getImageData(0, 0, aw, ah).data;
    const bare = (x, y) => { if (!inside(x, y)) return false; const o = (y * aw + x) * 4; return final[o] === img.data[o] && final[o + 1] === img.data[o + 1] && final[o + 2] === img.data[o + 2]; };
    const tuftsBy = new Map();
    for (const [x, y, c] of tufts) {
      if (![[x, y], [x + 2, y], [x + 3, y], [x + 1, y - 1], [x + 2, y - 1]].every(([i, j]) => bare(i, j))) continue;
      if (!tuftsBy.has(c)) tuftsBy.set(c, []);
      tuftsBy.get(c).push([x, y]);
    }
    // Where fireflies drift at night: over the open ground, near the trees.
    const glades = [];
    for (let i = 0; i < (winter ? 0 : 400) && glades.length < 18; i += 1) {
      const x = Math.floor(rand() * aw); const y = Math.floor(rand() * ah);
      if (k(x, y) === GROUND.MEADOW && [k(x - 9, y), k(x + 9, y), k(x, y - 9), k(x, y + 9)].includes(GROUND.FOREST)) glades.push([x, y, rand() * 6.28, 0.5 + rand()]);
    }

    for (let i = 0; i < aw * ah; i += 1) if (kind[i] === GROUND.WATER) blocked[i] = 1;
    for (const [x, y, w, hgt] of hub.solid) block(hx + x, hy + y, w, hgt);
    // Where those thinking wander: the loop, and the crossings and forks of the paths.
    const exits = new Set(clearings.map(c => c.exit));
    const stroll = net.nodes.map((n, i) => [n, i]).filter(([n, i]) => !exits.has(i) && (n.kinds.has('ring') || net.adj[i].length >= 3)).map(([, i]) => i);
    return {
      aw, ah, hx, hy, hh, hub, hubPlaces, net, stroll, clearings, kind, blocked, canvas: cv, lights, blooms, glades, pond: [pondX, pondY, prx, pry],
      flora, atlas, shrooms: winter ? [] : shrooms, edgeTrees, reeds, tufts: [...tuftsBy], season,
    };
  }

  function create(host, {
    mode = 'map', onOpen = () => {}, onCamp = () => {}, onMove = () => {}, onEnd = () => {},
    onTodo = () => {}, onStartTodo = () => {}, onHandTodo = () => {}, onMoveTodo = () => {}, onAddTodo = () => {}, onTrail = () => {}, onTrailMenu = () => {}, onAnswer = () => {},
    onDoneTodo = () => true, onUndoTodo = () => {}, onSendTodo = () => {}, onReply = () => {}, onLastReply = () => null, onLetter = () => {},
    onSound = () => {}, onPostcard = () => {}, sound = false, onSeason = () => {}, season: seasonInit = 'auto',
    onTime = () => {}, time: timeInit = null,
  } = {}) {
    const canvas = document.createElement('canvas');
    canvas.className = 'journey-canvas';
    const tip = document.createElement('div');
    tip.className = 'journey-tip';
    tip.hidden = true;
    // A card you can click in, by someone or something on the map: a wanderer's question at the
    // gate, or a new note for a board.
    const ask = document.createElement('div');
    ask.className = 'journey-ask';
    ask.hidden = true;
    // In the map's corner: its sounds on or off, and a postcard of it.
    const tools = document.createElement('div');
    tools.className = 'journey-tools';
    tools.hidden = mode !== 'map';
    const toolBtn = (title, svg, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'journey-tool';
      b.title = title;
      b.innerHTML = svg;
      b.addEventListener('click', fn);
      tools.append(b);
      return b;
    };
    const SVG = body => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
    const SPEAKER = '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/>';
    const soundBtn = toolBtn('', '', () => setSound(!soundOn, true));
    toolBtn('Postcard: a picture of the map, copied and saved', SVG('<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.2"/>'), () => postcard());
    host.append(canvas, tip, ask, tools);
    const ctx = canvas.getContext('2d');
    const art = document.createElement('canvas');
    const g = art.getContext('2d');

    let people = [];
    let world = null; // the ground, the paths and where everything is, for this size and these clearings
    let worldKey = '';
    let builtAt = 0;
    let geo = null;
    const walkers = new Map(); // session or run id → walker (or wanderer)
    const bags = new Map(); // run id → { x, y, home, p, at }: what a wanderer left
    const met = new Map(); // "a|b" → when they last said hello
    let timer = 0;
    let hover = null;
    let dirty = true;
    let lastIds = '';

    const homeOf = p => p.trailId || 'camp';
    let camps = []; // the trails, each with its camp: [{ key, title, order }]
    let hoverCamp = null; // the clearing whose tent is under the pointer
    let hoverSign = null; // the clearing whose sign is
    // A walker picked up: { w, from, dx, dy, target } while it's carried, where it was picked up
    // from, the pointer's offset from its feet, and what dropping it now would do.
    let drag = null;
    const ended = new Map(); // session id → when it was dropped on a tent: it stays in until it's gone
    // The open to-dos, each pinned on its trail's board (the base camp's for those on no trail):
    // [{ id, title, trailId, preview, when, due, starts, takenBy }].
    let todos = [];
    const movedTo = new Map(); // to-do id → { key, until }: dropped on another board, pinned there while the move is saved
    // A note taken off a board: { t, ax, ay, target } while it's carried (ax, ay: the pointer, in
    // art pixels); one let go, on its way back: { t, from, at }.
    let held = null;
    let flying = null;
    const bits = []; // what a click on the scenery sets off: sparks, a skipping stone and its rings, leaves, a bird, a fish
    let flare = 0; // poked, the fire burns high until then
    let busyUntil = 0; // something poked is moving: smooth frames till then
    const caught = new Map(); // firefly → when it was caught: it flies off, and is back a while later
    let asking = null; // the card that's open: { key, anchor, runId, approvalId }
    // Notes thrown in the fire: { t, at, from }, falling in and burning, then smoke you can pull it
    // back out of for a while. `burnt`: the to-dos off their boards meanwhile.
    const burns = [];
    const burnt = new Set();
    const SMOKE_MS = 8000;
    // Your dog: where it is, the way it's going and who it's off to (by id), or napping at home.
    const dog = { x: 0, y: 0, legs: [], dir: 'right', placed: false, target: null, sat: 0, woke: 0, barked: 0, box: null };
    // The rare things (a deer, an owl, a rabbit, a shooting star in the pond) and what flies over.
    // They're meant to be a surprise: one comes by every hour and a half or so on average, so you
    // forget they can, and then one day there's a deer. Rarer still, an eclipse of the sun. The
    // clocks for them only run while the map is on screen (shown).
    const SIGHTING_MS = 90 * 60000;
    const ECLIPSE_MS = 100 * 3600000;
    const ECLIPSE_LEN = 4 * 60000; // a minute and a half partial, a minute total, then partial again
    const FLYERS = [3 * 60000, 8 * 60000]; // a bird or a few going over, every so often
    const waitFor = mean => -Math.log(1 - Math.random()) * mean; // the next of something that comes at random
    let critters = [];
    let shown = 0;
    let shownAt = 0;
    let nextCritter = 0;
    let nextFlyer = 0;
    let nextEclipse = 0;
    let eclipse = null; // { from } (shown time)
    let pondSun = null; // where the sun's (or the moon's) in the pond: [x, y, up]
    // Christmas, from 1 December to 6 January: a reindeer peeks out of the woods by the hub, its
    // nose aglow. A click on it puts up a Christmas tree on each side of the fire, inside the loop
    // (another takes them down), remembered on this computer. window.__journeyXmas = true (or
    // false) sets the season by hand.
    const XMAS_KEY = 'stroll.journey.xmasTrees';
    let xmasTrees = false;
    try { xmasTrees = localStorage.getItem(XMAS_KEY) === '1'; } catch { /* not remembered, then */ }
    let xmasAt = -Infinity; // when they went up or came down: they rise out of the ground, or sink back
    const xmasPoked = [0, 0]; // when each tree was clicked: its lights dance
    let reindeer = null; // where it peeks out, for this world: { world, x, y, left, box, nose }
    let soundOn = Boolean(sound);
    // The season: 'auto' (from the date) or one picked on the dial in the map's corner.
    let seasonPick = SEASONS.includes(seasonInit) ? seasonInit : 'auto';
    // The time of day: { mode, hour }. 'auto' follows the sun where you are (place: from the time
    // zone, { city, lat, lon }), 'standard' the map's own day by the clock, 'manual' stays at
    // `hour` (a sky hour). window.__journeyHour sets one by hand.
    const timeOf = v => ({ mode: ['auto', 'standard', 'manual'].includes(v?.mode) ? v.mode : 'auto', hour: Number.isFinite(v?.hour) ? ((v.hour % 24) + 24) % 24 : 13 });
    let timePick = timeOf(timeInit);
    let timeSaved = JSON.stringify(timePick);
    let place = null;
    let sunDay = { day: '', sun: null };
    let sunNow = sunAt(13); // where the sun is this frame, for the shadows
    function clockHour() { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; }
    function sunToday() {
      if (!place) return null;
      const d = new Date();
      const day = d.toDateString();
      if (sunDay.day !== day) sunDay = { day, sun: sunTimes(d, place.lat, place.lon) };
      return sunDay.sun;
    }
    function hourNow() {
      if (typeof window.__journeyHour === 'number') return window.__journeyHour;
      return skyOf(timePick.mode === 'manual' ? timePick.hour : clockHour());
    }
    // A time by the clock as the map's sky has it: the day where you are (Auto, and a time picked by
    // hand), or the standard one wherever you are (Standard).
    const skyOf = clock => { const sun = timePick.mode === 'standard' ? null : sunToday(); return sun ? skyHour(clock, sun) : clock; };
    let waitingIds = null; // who's at the gate: someone new there rings the bell
    function setSound(on, user) {
      soundOn = Boolean(on);
      soundBtn.innerHTML = SVG(SPEAKER + (soundOn ? '<path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10"/>' : '<path d="M16 10l4 4M20 10l-4 4"/>'));
      soundBtn.title = soundOn ? 'Sounds on the map: on' : 'Sounds on the map: off';
      soundBtn.classList.toggle('on', soundOn);
      if (!user) return;
      onSound(soundOn);
      if (soundOn) Sounds.play('tink');
    }
    setSound(soundOn, false);
    // A postcard: the map as it is now, in a paper border with the day under it.
    function postcard() {
      if (mode !== 'map' || !world || !geo) return;
      safely(() => draw(performance.now()));
      const d = geo.dpr;
      const pad = Math.round(16 * d);
      const foot = Math.round(30 * d);
      const out = document.createElement('canvas');
      out.width = canvas.width + pad * 2;
      out.height = canvas.height + pad + foot;
      const o = out.getContext('2d');
      o.fillStyle = '#efe6d2';
      o.fillRect(0, 0, out.width, out.height);
      o.fillStyle = 'rgba(60,40,20,0.3)';
      o.fillRect(pad - d, pad - d, canvas.width + 2 * d, canvas.height + 2 * d);
      o.drawImage(canvas, pad, pad);
      o.textBaseline = 'middle';
      o.fillStyle = '#5a4630';
      o.font = `600 ${Math.round(15 * d)}px ${MAP_FONT}`;
      o.fillText('Stroll', pad, canvas.height + pad + foot / 2);
      o.textAlign = 'right';
      o.font = `500 ${Math.round(12 * d)}px ${MAP_FONT}`;
      o.fillText(new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), out.width - pad, canvas.height + pad + foot / 2);
      canvas.animate?.([{ filter: 'brightness(1.9)' }, { filter: 'brightness(1)' }], { duration: 320, easing: 'ease-out' });
      play('click');
      onPostcard(out.toDataURL('image/png'));
    }
    const homeOfTodo = t => movedTo.get(t.id)?.key || t.trailId || 'camp';
    const notesOf = c => todos.filter(t => homeOfTodo(t) === c.key && !burnt.has(t.id));
    const play = (name, delay) => { if (soundOn && mode === 'map') Sounds.play(name, delay); };
    const MAX_NOTES = BOARD_COLS * BOARD_ROWS;
    // What a board shows: a note per slot, the last one a pile when there are more than fit.
    function slotsOf(c) {
      const list = notesOf(c);
      if (list.length <= MAX_NOTES) return list.map((t, i) => ({ t, i }));
      return [...list.slice(0, MAX_NOTES - 1).map((t, i) => ({ t, i })), { more: list.length - MAX_NOTES + 1, i: MAX_NOTES - 1 }];
    }
    const camping = key => key === 'camp' || camps.some(x => x.key === key); // a camp that takes newcomers (not an archived trail's)
    // The clearings there should be: a trail's while it has live sessions, then the base camp.
    function clearingList() {
      const seen = new Map();
      for (const c of camps) seen.set(c.key, { key: c.key, title: c.title || 'Trail', order: c.order ?? 0 });
      if (camps.length || mode === 'map') seen.set('camp', { key: 'camp', title: 'Base camp', order: Infinity });
      // Someone out on a trail that has no camp any more (archived since) still has their clearing.
      for (const p of people) {
        const key = homeOf(p);
        if (!seen.has(key)) seen.set(key, { key, title: key === 'camp' ? 'Base camp' : p.trailTitle || 'Trail', order: key === 'camp' ? Infinity : p.trailOrder ?? 0 });
      }
      return [...seen.values()].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
    }
    const clearing = key => world?.clearings.find(c => c.key === key);
    const nodeXY = n => [world.net.nodes[n].x, world.net.nodes[n].y];

    // --- where a walker goes ---
    const areaOf = (w, spot) => (HUB_SPOTS.has(spot) ? 'hub' : w.home);
    function placesOf(w, spot) {
      if (HUB_SPOTS.has(spot)) return world.hubPlaces[spot] || [];
      return clearing(w.home)?.places[spot] || [];
    }
    function slotFor(w, spot) {
      const area = areaOf(w, spot);
      const taken = new Set([...walkers.values()].filter(o => o !== w && o.spot === spot && areaOf(o, o.spot) === area && o.slot != null).map(o => o.slot));
      let i = 0;
      while (taken.has(i)) i += 1;
      return i;
    }
    function free(x, y) {
      x = Math.round(x); y = Math.round(y);
      if (x < 4 || y < 18 || x >= world.aw - 4 || y >= world.ah - 2) return false;
      const k = world.kind[y * world.aw + x];
      return k !== GROUND.FOREST && k !== GROUND.WATER && !world.blocked[y * world.aw + x];
    }
    function nearestNode(x, y, kind) {
      let best = 0;
      let d = Infinity;
      world.net.nodes.forEach((n, i) => {
        if (kind && !n.kinds.has(kind)) return;
        const dd = Math.hypot(n.x - x, n.y - y);
        if (dd < d) { d = dd; best = i; }
      });
      return best;
    }
    // A place: [x, y, facing, sitting, aside, node]. Past the spot's own places, the nearest free
    // bit of ground, looking at what they came for.
    function placeFor(w, spot, slot) {
      if (spot === 'drop') return [w.bagAt[0] - 6, w.bagAt[1] + 1, 'right', 0, 0, clearing(w.home)?.exit ?? 0];
      if (spot === 'ring') { const n = w.wander ?? world.stroll[0]; return [...nodeXY(n), 'down', 0, 0, n]; }
      const places = placesOf(w, spot);
      if (slot < places.length) return places[slot];
      const [ax, ay, facing, sit, , node] = places[0] || [world.aw / 2, world.ah / 2, 'down', 0, 0, 0];
      const f = world.hub.focus[spot];
      const focus = HUB_SPOTS.has(spot) && f ? [world.hx + f[0], world.hy + f[1]] : null;
      const near = ([x, y]) => [...walkers.values()].some(o => o !== w && o.goal && o.spot !== 'ring' && Math.abs(o.goal[0] - x) < 9 && Math.abs(o.goal[1] - y) < 9)
        || places.some(([px0, py0]) => Math.abs(px0 - x) < 9 && Math.abs(py0 - y) < 9);
      const cand = [];
      for (let dy = -42; dy <= 42; dy += 7) for (let dx = -42; dx <= 42; dx += 7) cand.push([ax + dx, ay + dy]);
      cand.sort((p, q) => Math.hypot(p[0] - ax, p[1] - ay) - Math.hypot(q[0] - ax, q[1] - ay));
      const [x, y] = cand.find(p => free(...p) && !near(p)) || [ax + 5 * (slot % 4) - 7, ay + 3];
      const face = focus ? (Math.abs(focus[0] - x) > Math.abs(focus[1] - y) ? (focus[0] > x ? 'right' : 'left') : focus[1] > y ? 'down' : 'up') : facing;
      return [x, y, face, sit, 1, HUB_SPOTS.has(spot) ? nearestNode(x, y, 'ring') : node];
    }

    // Put a walker straight at its spot (on opening, and when the map is laid out anew).
    function snap(w, now) {
      if (w.spot === 'ring') w.wander = world.stroll[Math.floor(Math.random() * world.stroll.length)];
      w.slot = w.spot === 'ring' ? null : slotFor(w, w.spot);
      const [x, y, facing, sit, aside, node] = placeFor(w, w.spot, w.slot);
      Object.assign(w, { x, y, goal: [x, y], facing, sit: !!sit, aside: !!aside, node, legs: [], trail: [], pets: [], arrived: now - MIN_DWELL, pause: 0 });
    }

    // Send a walker somewhere, the shortest way along the paths: to the node its place hangs
    // off, along the edges, and the last steps to the place.
    function go(w, spot, now, wanderTo) {
      const strolling = spot === 'ring' && w.spot === 'ring' && !w.legs.length;
      w.spot = spot;
      w.slot = spot === 'ring' ? null : slotFor(w, spot);
      if (spot === 'ring') w.wander = wanderTo ?? nearestNode(w.x, w.y, 'ring');
      const [tx, ty, facing, sit, aside, to] = placeFor(w, spot, w.slot);
      const legs = [];
      let from;
      // Heading for a node already: get there first. Otherwise back to the node they're by.
      if (w.legs.length && w.legs[0].node != null) { legs.push(w.legs[0]); from = w.legs[0].node; } else {
        from = w.node ?? nearestNode(w.x, w.y);
        const [nx, ny] = nodeXY(from);
        if (Math.hypot(nx - w.x, ny - w.y) > 0.5) legs.push({ pts: [[nx, ny]], node: from });
      }
      for (const e of shortest(world.net, from, to)) legs.push({ pts: e.pts.slice(1), node: e.to });
      if (spot !== 'ring') legs.push({ pts: [[tx, ty]], node: null });
      w.legs = legs;
      w.goal = [tx, ty];
      w.facing = facing || 'down';
      w.sit = !!sit;
      w.aside = !!aside;
      let len = 0;
      let [lx, ly] = [w.x, w.y];
      for (const leg of legs) for (const [x, y] of leg.pts) { len += Math.hypot(x - lx, y - ly); lx = x; ly = y; }
      // A walk, never a run: a stroll when thinking, a little brisker to get somewhere.
      w.speed = strolling ? 21 : Math.max(26, Math.min(40, len / 3.2));
      w.arrived = 0;
    }
    function wander(w, now) {
      const here = [w.x, w.y];
      const far = world.stroll.filter(n => Math.hypot(world.net.nodes[n].x - here[0], world.net.nodes[n].y - here[1]) > 30);
      const pick = far.length ? far : world.stroll;
      go(w, 'ring', now, pick[Math.floor(Math.random() * pick.length)]);
    }

    // --- wanderers: out of the woods, to work, a bag left in the clearing, back into the woods ---
    // Where they come out and go back in: off the clearing's outer side, below the tent on the
    // left, above the bench on the right.
    function woodsOf(c) {
      const s = c.cx < world.aw / 2 ? -1 : 1;
      const y = c.cy + (s < 0 ? 12 : 3);
      return { inner: [c.cx + s * (c.rx - 10), y], woods: [Math.max(3, Math.min(world.aw - 3, c.cx + s * (c.rx + 16))), y] };
    }
    function enter(w, want, now) {
      const c = clearing(w.home);
      const { inner, woods } = woodsOf(c);
      [w.x, w.y] = woods;
      Object.assign(w, { goal: null, facing: 'down', sit: false, aside: false, node: c.exit, legs: [], trail: [], pets: [], arrived: 0, pause: 0, woods, spot: null });
      go(w, want, now);
      w.legs.unshift({ pts: [inner], node: null });
    }
    // A session's walker lives in its tent: out of it when the session starts or is resumed, back
    // into it when the session ends. The door, inside, and the spot just outside it.
    function doorOf(c) {
      const mid = c.tent.x + Math.round(c.tent.w / 2);
      return { inside: [mid, c.tent.y + c.tent.h - 2], out: [mid, c.tent.y + c.tent.h + 3] };
    }
    function outOfTent(w, want, now) {
      const c = clearing(w.home);
      w.spot = 'start';
      snap(w, now);
      const place = [w.x, w.y];
      const { inside, out } = doorOf(c);
      [w.x, w.y] = inside;
      w.woods = inside;
      w.fadeLen = 5;
      if (want === 'start') { Object.assign(w, { legs: [{ pts: [out, place], node: null }], goal: place, speed: 16, arrived: 0 }); return; }
      go(w, want, now);
      w.legs.unshift({ pts: [out], node: null });
    }
    // Leaving the map: a wanderer back into the woods, a walker back into their tent. From where
    // they are in the clearing straight there; from anywhere else, along the paths to it first.
    function leave(w, now) {
      const c = clearing(w.home);
      if (!c) { walkers.delete(w.id); return; }
      const last = w.run ? (({ inner, woods }) => [inner, woods])(woodsOf(c)) : (({ out, inside }) => [out, inside])(doorOf(c));
      const legs = [];
      const home = !w.legs.length && w.node === c.exit && !HUB_SPOTS.has(w.spot);
      if (!home) {
        let from;
        if (w.legs.length && w.legs[0].node != null) { legs.push(w.legs[0]); from = w.legs[0].node; } else {
          from = w.node ?? nearestNode(w.x, w.y);
          legs.push({ pts: [nodeXY(from)], node: from });
        }
        for (const e of shortest(world.net, from, c.exit)) legs.push({ pts: e.pts.slice(1), node: e.to });
      }
      if (w.run) legs.push({ pts: last, node: null });
      else legs.push({ pts: [last[0]], node: null, bye: true }, { pts: [last[1]], node: null }); // a wave at the door
      let len = 0;
      let [lx, ly] = [w.x, w.y];
      for (const leg of legs) for (const [x, y] of leg.pts) { len += Math.hypot(x - lx, y - ly); lx = x; ly = y; }
      Object.assign(w, {
        legs, goal: last[1], woods: last[1], fadeLen: w.run ? 14 : 5, spot: 'out', slot: null, sit: false, leaving: true, pending: null, chat: null, arrived: 0,
        speed: Math.max(home ? 18 : 26, Math.min(40, len / 3.2)),
      });
    }
    // A free bit of the clearing's meadow for a bag, away from the tent, the bench, where people
    // sit and the other bags.
    function bagSpot(c, self) {
      const others = [...bags.entries()].filter(([id, b]) => id !== self && b.home === c.key).map(([, b]) => [b.x, b.y])
        .concat([...walkers.values()].filter(o => o.id !== self && o.bagAt && o.home === c.key && !bags.has(o.id)).map(o => o.bagAt));
      const places = Object.values(c.places).flat();
      const ok = (x, y) => ((x - c.cx) / (c.rx - 5)) ** 2 + ((y - c.cy) / (c.ry - 5)) ** 2 <= 1
        && free(x, y) && free(x - 6, y + 1) && free(x + 3, y) && free(x, y - 6)
        && world.kind[y * world.aw + x] === GROUND.MEADOW && world.kind[(y + 1) * world.aw + x - 6] === GROUND.MEADOW
        && !places.some(([px, py]) => Math.abs(px - x) < 9 && Math.abs(py - y) < 8)
        && !others.some(([bx, by]) => Math.abs(bx - x) < 8 && Math.abs(by - y) < 6);
      for (const [dx, dy] of [[-34, 15], [30, 6], [-16, -14], [24, -12], [-38, 2], [6, 22], [-4, -19], [36, -4]]) {
        if (ok(c.cx + dx, c.cy + dy)) return [c.cx + dx, c.cy + dy];
      }
      for (let r = 8; r < 44; r += 3) {
        for (let a = 0; a < 16; a += 1) {
          const x = Math.round(c.cx + Math.cos((a / 16) * Math.PI * 2) * r * 1.4);
          const y = Math.round(c.cy + Math.sin((a / 16) * Math.PI * 2) * r);
          if (ok(x, y)) return [x, y];
        }
      }
      return [c.cx + 4, c.cy + 20];
    }
    // A run that's done: its wanderer takes the bag to the clearing; with nobody out (it finished
    // while the map was away), the bag's just there.
    function finished(p, now) {
      if (bags.has(p.id)) { bags.get(p.id).p = p; return; }
      const w = walkers.get(p.id);
      if (w) {
        w.p = p;
        if (w.unplaced || !world || !clearing(w.home) || w.leaving || w.spot === 'drop') return;
        w.bagAt = bagSpot(clearing(w.home), p.id);
        go(w, 'drop', now);
        return;
      }
      const c = world && clearing(homeOf(p));
      if (!c) return;
      const [x, y] = bagSpot(c, p.id);
      bags.set(p.id, { x, y, home: c.key, p, at: 0 });
    }
    function dropBag(w, now) {
      bags.set(w.id, { x: w.bagAt[0], y: w.bagAt[1], home: w.home, p: w.p, at: now });
      w.facing = 'right';
      w.bowAt = now + 700; // set down, a little bow to you
      w.leaveAt = now + 1800;
    }

    function sync(now) {
      const ids = new Set(people.map(p => p.id));
      for (const [id, w] of [...walkers]) {
        if (ids.has(id)) continue;
        if (drag?.w === w) putBack();
        w.asking = false;
        // A session that's ended goes back into its tent; a wanderer whose run you've opened, into
        // the woods.
        if (world && !w.unplaced && clearing(w.home)) { if (!w.leaving) leave(w, now); } else walkers.delete(id);
      }
      for (const id of [...bags.keys()]) if (!ids.has(id)) bags.delete(id);
      for (const [id, at] of [...ended]) if (!ids.has(id) || now - at > ENDING_MS) ended.delete(id);
      for (const p of people) {
        if (p.kind === 'run' && p.run !== 'running') { finished(p, now); continue; }
        const want = SPOT_OF[poseOf(p)] || 'rest';
        let w = walkers.get(p.id);
        if (!w && ended.has(p.id)) continue; // dropped on a tent and gone in: it's ending
        if (!w) {
          const run = p.kind === 'run';
          w = { id: p.id, run, look: run ? wandererLooks(p.id) : looksOf(p.id), home: homeOf(p), spot: want, legs: [], pending: null, p };
          walkers.set(p.id, w);
          if (world && clearing(w.home)) {
            if (run) enter(w, want, now); // out of the woods
            else outOfTent(w, want, now); // someone new, or back, comes out of their tent
          } else w.unplaced = true;
          continue;
        }
        if (w.leaving) {
          // Resumed on the way to the tent: about turn.
          if (w.run || p.kind === 'run' || ended.has(p.id)) continue;
          Object.assign(w, { leaving: false, p });
          go(w, want, now);
          continue;
        }
        w.p = p;
        if (w.held || w.asking) continue; // carried, or waiting by a tent: seen to when it's put down
        if (!world || w.unplaced) { w.spot = want; w.home = homeOf(p); continue; }
        // Dropped on another camp: there already, while the move gets saved.
        if (w.moving && (homeOf(p) === w.moving.key || now > w.moving.until)) w.moving = null;
        if (!w.moving && w.home !== homeOf(p)) {
          w.home = homeOf(p);
          if (!clearing(w.home)) { w.spot = want; w.unplaced = true; continue; } // a new clearing: the map is laid out anew
          go(w, want, now);
          continue;
        }
        if (w.spot === want && !w.pending) continue;
        // From one kind of work to another: stay a moment first, then go straight to the latest.
        const busy = w.arrived && now - w.arrived < MIN_DWELL;
        if (WORK.has(want) && WORK.has(w.spot) && busy) { w.pending = want; continue; }
        w.pending = null;
        if (w.spot !== want) go(w, want, now);
      }
    }

    // Those who find themselves at the same spot (round the fire, on the deck, at the board…) talk
    // now and then: a word each about their session, in turn, three at most. A few seconds after
    // someone joins them, then every half a minute or so.
    const talks = new Map(); // spot (and area) → { next, n }: when they may talk next, and how many were there
    function chatter(now, list) {
      const groups = new Map();
      for (const w of list) {
        if (w.unplaced || w.held || w.asking || w.legs.length || w.leaving || !w.p?.say || now - (w.arrived || 0) < 1500) continue;
        if (!w.spot || ['ring', 'rest', 'drop', 'out'].includes(w.spot)) continue;
        const key = `${w.spot}|${areaOf(w, w.spot)}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(w);
      }
      for (const key of [...talks.keys()]) if ((groups.get(key)?.length || 0) < 2) talks.delete(key);
      for (const [key, ws] of groups) {
        if (ws.length < 2 || ws.some(w => w.chat && now < w.chat.to)) continue;
        const t = talks.get(key);
        if (!t || ws.length > t.n) { talks.set(key, { next: Math.min(t?.next ?? Infinity, now + 1500 + Math.random() * 2500), n: ws.length }); continue; }
        t.n = ws.length;
        if (now < t.next) continue;
        const who = ws.map(w => [Math.random(), w]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, w]) => w);
        let at = now + 200;
        who.forEach((w, i) => { w.chat = { from: at, to: at + 2000, text: w.p.say, with: who[(i + 1) % who.length].id }; at += 2000; });
        t.next = at + 18000 + Math.random() * 20000;
      }
    }

    // --- your dog: it naps by the base camp's tent; when someone needs you, it trots over and sits
    // by them, and a click on it takes you to them ---
    // Who needs you, best first: someone at the gate, someone whose turn it is, a bag on the grass.
    function needsYou() {
      const out = [];
      for (const p of people) {
        const w = walkers.get(p.id);
        if (!w || w.unplaced || w.leaving || w.held || (p.kind === 'run' && p.run !== 'running')) continue;
        const pose = poseOf(p);
        if (pose === 'waiting') out.push({ rank: 0, id: p.id, p, w });
        else if (pose === 'done') out.push({ rank: 1, id: p.id, p, w });
      }
      for (const [id, b] of bags) if (b.p) out.push({ rank: 2, id, p: b.p, bag: b });
      return out.sort((a, b) => a.rank - b.rank);
    }
    function dogHome() {
      const c = clearing('camp') || world.clearings[world.clearings.length - 1];
      if (!c) return [world.aw / 2, world.ah / 2];
      const places = Object.values(c.places).flat();
      const ok = (x, y) => free(x, y) && free(x - 6, y) && free(x + 6, y) && free(x, y - 3)
        && ((x - c.cx) / (c.rx - 4)) ** 2 + ((y - c.cy) / (c.ry - 4)) ** 2 <= 1
        && !places.some(([px, py]) => Math.abs(px - x) < 10 && Math.abs(py - y) < 7);
      for (const [dx, dy] of [[-38, 8], [-36, -4], [36, 18], [-30, 20], [6, 24], [40, 2]]) if (ok(c.cx + dx, c.cy + dy)) return [c.cx + dx, c.cy + dy];
      return [c.tent.x - 12, c.tent.y + c.tent.h + 2];
    }
    // Beside someone (where they're going, if they're on their way), or a bag.
    function besideOf(n) {
      const [x, y] = n.bag ? [n.bag.x, n.bag.y] : n.w.legs.length && n.w.goal ? n.w.goal : [n.w.x, n.w.y];
      for (const dx of [10, -10, 13, -13]) if (free(x + dx, y + 1)) return [x + dx, y + 1];
      return [x + 10, y + 1];
    }
    // Along the paths like anyone, unless it's close: then straight there.
    function dogTo([tx, ty]) {
      const from = nearestNode(dog.x, dog.y);
      const end = nearestNode(tx, ty);
      const legs = [];
      if (Math.hypot(tx - dog.x, ty - dog.y) < 40 || from === end) legs.push([tx, ty]);
      else {
        legs.push(nodeXY(from));
        for (const e of shortest(world.net, from, end)) legs.push(...e.pts.slice(1));
        legs.push([tx, ty]);
      }
      dog.legs = legs;
      dog.goal = [tx, ty];
    }
    function stepDog(now, dt) {
      if (!dog.placed) {
        dog.home = dogHome();
        [dog.x, dog.y] = dog.home;
        Object.assign(dog, { legs: [], goal: dog.home, placed: true, target: null, checked: 0 });
      }
      // Who it's with: kept while they still need you, unless someone needs you more.
      if (now - (dog.checked || 0) > 500) {
        dog.checked = now;
        const list = needsYou();
        const cur = list.find(n => n.id === dog.target);
        const next = cur && !(list[0].rank < cur.rank) ? cur : list[0] || null;
        const spot = next ? besideOf(next) : dog.home;
        if ((next?.id || null) !== dog.target) { dog.target = next?.id || null; dog.sat = 0; }
        if (!dog.goal || Math.hypot(spot[0] - dog.goal[0], spot[1] - dog.goal[1]) > 6) dogTo(spot);
      }
      if (!dog.legs.length) return;
      let budget = ((dog.target ? 52 : 30) * dt) / 1000;
      while (budget > 0 && dog.legs.length) {
        const [tx, ty] = dog.legs[0];
        const dx = tx - dog.x; const dy = ty - dog.y; const d = Math.hypot(dx, dy);
        if (Math.abs(dx) > 0.3) dog.dir = dx > 0 ? 'right' : 'left';
        if (d <= budget) { dog.x = tx; dog.y = ty; budget -= d; dog.legs.shift(); } else { dog.x += (dx / d) * budget; dog.y += (dy / d) * budget; budget = 0; }
      }
      if (!dog.legs.length && dog.target) {
        // There: it sits, facing them, and lets you know.
        const n = needsYou().find(x => x.id === dog.target);
        const at = n?.bag || n?.w;
        if (at) dog.dir = at.x > dog.x ? 'right' : 'left';
        dog.sat = now;
        dog.barked = now;
        play('woof');
      }
    }
    function drawDog(now) {
      const moving = dog.legs.length > 0;
      const awake = now - (dog.woke || 0) < 2600;
      const pose = moving ? (Math.floor(now / 110) % 2 ? 'a' : 'b') : dog.target ? (Math.floor(now / 180) % 2 ? 'sit' : 'sitWag') : awake ? (Math.floor(now / 150) % 2 ? 'stand' : 'wag') : 'nap';
      const left = dog.dir === 'left';
      const img = critterSprite('dog', pose, left);
      const x = Math.round(dog.x - img.width / 2);
      const y = Math.round(dog.y - img.height + 1) - (pose === 'a' ? 1 : 0);
      footShadow(x + img.width / 2, Math.round(dog.y), img.width - 4, 1);
      g.drawImage(img, x, y);
      dog.box = [x - 1, y - 2, img.width + 2, img.height + 3];
      const f = Math.floor(now / 125) % 40;
      if (pose === 'nap' && f < 26) glyph(GLYPH.z, left ? x - 1 : x + img.width - 3, y - 6 - (f >> 3), '#c7cfda');
      // A woof: a few lines by its mouth.
      const since = now - (dog.barked || 0);
      if (since < 800 && Math.floor(since / 200) % 2 === 0) {
        const s = left ? -1 : 1;
        const mx = left ? x : x + img.width - 1;
        const my = y + 3;
        for (const [ax, ay] of [[1, -1], [2, 0], [1, 1]]) R(mx + s * ax, my + ay, 1, 1, '#f4f1ea');
      }
    }
    // Clicked: off to whoever it's with; with nobody, it wakes up, wags and lies back down.
    function pokeDog(now) {
      const n = dog.target && needsYou().find(x => x.id === dog.target);
      if (n) { goTo(n); return; }
      Object.assign(dog, { woke: now, barked: now });
      busyUntil = now + 2600;
      play('woof');
    }
    function goTo(n) {
      if (n.bag) { onOpen(n.id, 'run'); return; }
      const { p } = n;
      if (p.kind === 'run') { if (p.approval && mode === 'map') askRun(p); else onOpen(p.id, 'run'); return; }
      askSession(p);
    }
    function dogCard(now) {
      const n = dog.target && needsYou().find(x => x.id === dog.target);
      const who = n ? `“${n.p.title || (n.p.kind === 'run' ? 'Background run' : 'Untitled session')}”` : '';
      const status = !n ? (now - (dog.woke || 0) < 2600 ? 'Awake. Nobody needs you' : 'Napping: nobody needs you')
        : n.bag ? `By the bag ${who} left` : n.rank === 0 ? `With ${who}, who needs you` : `With ${who}: your turn`;
      return { kind: 'dog', id: 'dog', title: 'Your dog', status, dot: n ? (n.rank === 0 ? 'waiting' : 'idle') : 'none', hint: n ? 'Click to go to them.' : 'Click to wake it up.' };
    }

    // --- now and then, in the hub where you'll see it: a deer or a rabbit by day, an owl or a
    // falling star in the pond by night; and a bird flying over (geese in autumn, a bat at night) ---
    // A spot on the hub's grass for a deer or a rabbit: clear of the stations, the pond, the spots
    // people go to and anyone about, with a straight way in from the woods at the nearer side that
    // goes round nothing. { spot, back } (back: in the woods, where it comes from and goes again).
    function hubSpot() {
      const { hx, hy, hh, hub } = world;
      const boxes = [...Object.values(hub.areas), ...hub.solid].map(([x, y, w, h]) => [hx + x - 3, hy + y - 3, w + 6, h + 6]);
      if (xmasTrees && xmasNow()) boxes.push(...xmasSpots().map(([x, y]) => [x - 13, y - 28, 26, 32]));
      const [px, py, prx, pry] = world.pond;
      const taken = (x, y) => boxes.some(([bx, by, bw, bh]) => x >= bx && x < bx + bw && y >= by && y < by + bh)
        || ((x - px) / (prx + 6)) ** 2 + ((y - py) / (pry + 6)) ** 2 <= 1;
      const spots = Object.values(hub.places).flat().map(([x, y]) => [hx + x, hy + y]);
      const clear = (x, y) => free(x, y) && free(x, y - 6) && free(x - 7, y) && free(x + 7, y) && free(x - 7, y - 6) && free(x + 7, y - 6);
      for (let i = 0; i < 150; i += 1) {
        const x = Math.round(hx - 30 + Math.random() * (HUB_W + 60));
        const y = Math.round(hy + 14 + Math.random() * (hh - 28));
        if (!clear(x, y) || world.kind[y * world.aw + x] !== GROUND.MEADOW || [-8, 0, 8].some(d => taken(x + d, y) || taken(x + d, y - 7))) continue;
        if (spots.some(([sx, sy]) => Math.abs(sx - x) < 12 && Math.abs(sy - y) < 10)) continue;
        if ([...walkers.values()].some(w => Math.abs(w.x - x) < 16 && Math.abs(w.y - y) < 12) || (Math.abs(dog.x - x) < 16 && Math.abs(dog.y - y) < 10)) continue;
        const s = x < hx + HUB_W / 2 ? -1 : 1;
        let edge = null;
        for (let xx = x; Math.abs(xx - x) < 160 && xx > 2 && xx < world.aw - 2; xx += s) {
          const k = world.kind[y * world.aw + xx];
          if (k === GROUND.FOREST) { edge = xx; break; }
          if (k === GROUND.WATER || taken(xx, y) || taken(xx, y - 6) || [0, 3, 6].some(d => world.blocked[(y - d) * world.aw + xx])) break;
        }
        if (edge != null) return { spot: [x, y], back: [Math.max(2, Math.min(world.aw - 2, edge + s * 16)), y] };
      }
      return null;
    }
    // A deer or a rabbit: out of the woods at the hub's side to a spot on its grass, a while there,
    // and back.
    function comeOut(kind, now) {
      const at = hubSpot();
      if (!at) return false;
      const { spot, back } = at;
      critters.push({ kind, x: back[0], y: back[1], legs: [spot], back, speed: kind === 'deer' ? 11 : 0, state: 'in', dir: back[0] < spot[0] ? 'right' : 'left', since: now, rest: 0 });
      return true;
    }
    // On a tree at the hub's edge (or in it).
    function spawnOwl(now) {
      const { hx, hy, hh } = world;
      const trees = world.flora.filter(f => f.type === 'tree' && f.y + f.oy > 6 && f.x > hx - 36 && f.x < hx + HUB_W + 36 && f.y > hy + 8 && f.y < hy + hh);
      if (!trees.length) return false;
      const f = trees[Math.floor(Math.random() * trees.length)];
      critters.push({ kind: 'owl', x: f.x, y: f.y + f.oy + 5, state: 'perch', until: now + 120000 + Math.random() * 90000, since: now });
      return true;
    }
    function spawnStar(now) {
      const [px, py, prx, pry] = world.pond;
      const s = Math.random() < 0.5 ? -1 : 1;
      critters.push({ kind: 'star', x: px - s * prx * 0.5, y: py - pry * 0.5 + Math.random() * pry * 0.4, dx: s * prx * 0.9, dy: pry * (0.4 + Math.random() * 0.3), at: now, life: 950 });
      play('tink');
    }
    function spawnFlyers(now, sky) {
      const night = sky.lamps > 0.6;
      if (night && (world.season === 'winter' || Math.random() < 0.5)) return;
      const fromLeft = Math.random() < 0.5;
      const y = world.ah * (0.12 + Math.random() * 0.7);
      const geese = !night && world.season === 'autumn' && Math.random() < 0.4;
      const n = night ? 1 : geese ? 5 + Math.floor(Math.random() * 3) : Math.random() < 0.25 ? 3 : 1;
      const speed = night ? 34 : geese ? 30 : 40 + Math.random() * 18;
      for (let i = 0; i < n; i += 1) {
        // Geese in a V, small birds in a loose little flock.
        const back = geese ? Math.ceil(i / 2) * 8 : i * (6 + Math.random() * 6);
        const off = geese ? (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 5 : Math.random() * 10 - 5;
        critters.push({
          kind: 'flyer', bat: night, goose: geese, x: fromLeft ? -8 - back : world.aw + 8 + back, y: y + off,
          vx: (fromLeft ? 1 : -1) * speed, vy: (Math.random() - 0.5) * 5, ph: Math.random() * 6, since: now,
        });
      }
      if (!night && !geese) play('chirp', 0.8);
    }
    // What comes out, by the light: a deer or a rabbit at any hour of the day (deer more at dawn and
    // dusk), the owl and falling stars at night, a deer now and then by lantern light.
    function sightingFor(sky, hour) {
      const r = Math.random();
      if (sky.lamps > 0.6) return r < 0.45 ? 'owl' : r < 0.75 ? 'star' : 'deer';
      const dusk = (hour >= 5 && hour < 8) || (hour >= 18 && hour < 20.5);
      return r < (dusk ? 0.65 : 0.5) ? 'deer' : 'rabbit';
    }
    // Whether it came: no room just now, and it tries again in a little while.
    function comeBy(kind, now) {
      if (kind === 'owl') return spawnOwl(now);
      if (kind === 'star') { spawnStar(now); return true; }
      return comeOut(kind, now);
    }
    function stepCritters(now, dt) {
      shown += shownAt ? Math.min(400, now - shownAt) : 0; // a long gap is the map off screen
      shownAt = now;
      if (!nextCritter) { nextCritter = waitFor(SIGHTING_MS); nextFlyer = FLYERS[0] + Math.random() * (FLYERS[1] - FLYERS[0]); nextEclipse = waitFor(ECLIPSE_MS); }
      const hour = hourNow();
      const sky = daylight(hour);
      // One by hand, to see it: window.__journeyRare = 'deer' (or 'rabbit', 'owl', 'star', 'eclipse').
      const asked = window.__journeyRare;
      if (asked) window.__journeyRare = null;
      // An eclipse only with the sun well up; one due at night is let go.
      const sunUp = sunAt(hour).vis > 0.6;
      if (asked === 'eclipse' || (shown > nextEclipse && !eclipse)) {
        if (!asked) nextEclipse = shown + waitFor(ECLIPSE_MS);
        if (sunUp) eclipse = { from: shown };
      }
      if (eclipse && (shown - eclipse.from > ECLIPSE_LEN || sunAt(hour).vis < 0.3)) eclipse = null;
      if (asked && asked !== 'eclipse') comeBy(asked, now);
      else if (shown > nextCritter) {
        nextCritter = shown + waitFor(SIGHTING_MS);
        if (!critters.some(c => c.kind !== 'flyer') && !comeBy(sightingFor(sky, hour), now)) nextCritter = shown + 30000;
      }
      if (shown > nextFlyer) { nextFlyer = shown + FLYERS[0] + Math.random() * (FLYERS[1] - FLYERS[0]); spawnFlyers(now, sky); }
      critters = critters.filter(c => live1(c, now, dt));
    }
    // One critter's moment: false once it's gone.
    function live1(c, now, dt) {
      const s = dt / 1000;
      if (c.kind === 'flyer') {
        c.x += c.vx * s;
        c.y += (c.vy + (c.bat ? Math.sin(now / 180 + c.ph) * 22 : Math.sin(now / 700 + c.ph) * 3)) * s;
        return now - c.since < 40000 && (c.vx > 0 ? c.x < world.aw + 60 : c.x > -60);
      }
      if (c.kind === 'star') return now - c.at < c.life;
      if (c.kind === 'owl') {
        if (c.state === 'perch' && now > c.until) Object.assign(c, { state: 'fly', since: now, vx: (Math.random() < 0.5 ? -1 : 1) * 30, vy: -10 });
        if (c.state === 'hoot' && now - c.since > 1300) Object.assign(c, { state: 'fly', since: now, vx: (Math.random() < 0.5 ? -1 : 1) * 32, vy: -12 });
        if (c.state === 'fly') { c.x += c.vx * s; c.y += c.vy * s; return now - c.since < 5000; }
        return true;
      }
      // A deer walks, a rabbit hops: from one point to the next.
      if (c.kind === 'deer' && c.legs.length) {
        let budget = c.speed * s;
        while (budget > 0 && c.legs.length) {
          const [tx, ty] = c.legs[0];
          const dx = tx - c.x; const dy = ty - c.y; const d = Math.hypot(dx, dy);
          if (Math.abs(dx) > 0.3) c.dir = dx > 0 ? 'right' : 'left';
          if (d <= budget) { c.x = tx; c.y = ty; budget -= d; c.legs.shift(); } else { c.x += (dx / d) * budget; c.y += (dy / d) * budget; budget = 0; }
        }
        if (c.legs.length) return true;
      }
      if (c.kind === 'rabbit' && (c.legs.length || c.hop)) {
        if (!c.hop && now >= c.rest) {
          const [tx, ty] = c.legs[0];
          const d = Math.hypot(tx - c.x, ty - c.y);
          const n = Math.min(d, 6);
          if (Math.abs(tx - c.x) > 0.3) c.dir = tx > c.x ? 'right' : 'left';
          c.hop = { from: [c.x, c.y], to: d > 0 ? [c.x + ((tx - c.x) / d) * n, c.y + ((ty - c.y) / d) * n] : [tx, ty], at: now };
          if (n >= d - 0.01) c.legs.shift();
        }
        if (c.hop) {
          const f = Math.min(1, (now - c.hop.at) / 240);
          c.x = c.hop.from[0] + (c.hop.to[0] - c.hop.from[0]) * f;
          c.y = c.hop.from[1] + (c.hop.to[1] - c.hop.from[1]) * f;
          c.lift = Math.round(Math.sin(f * Math.PI) * 3);
          if (f >= 1) { c.hop = null; c.lift = 0; c.rest = now + (c.state === 'flee' ? 60 : 300 + Math.random() * 700); }
        }
        if (c.legs.length || c.hop) return true;
      }
      // Arrived: a while there (grazing, or sitting still), then back the way it came; back, gone.
      if (c.state === 'in') { Object.assign(c, { state: 'stay', since: now, until: now + (c.kind === 'deer' ? 30000 + Math.random() * 30000 : 20000 + Math.random() * 20000) }); return true; }
      if (c.state === 'stay') {
        if (now > c.until) Object.assign(c, { state: 'out', legs: [c.back], speed: c.kind === 'deer' ? 12 : 0 });
        return true;
      }
      return false;
    }
    // Clicked: a deer bolts, a rabbit hops off quick, an owl hoots and flies away.
    function scare(c, now) {
      if (c.kind === 'owl') { if (c.state === 'perch') { Object.assign(c, { state: 'hoot', since: now }); play('hoot'); } return; }
      Object.assign(c, { state: 'flee', legs: [c.back], speed: c.kind === 'deer' ? 55 : 0 });
      if (c.kind === 'deer') play('rustle');
    }
    function critterCard(c) {
      const away = c.state === 'flee' || c.state === 'out';
      if (c.kind === 'owl') return { kind: 'critter', id: 'critter:owl', critter: c, title: 'An owl', status: c.state === 'perch' ? 'Up late, like you' : 'Off into the night', dot: 'none', hint: c.state === 'perch' ? 'Click to say hello.' : null };
      if (c.kind === 'deer') return { kind: 'critter', id: 'critter:deer', critter: c, title: 'A deer', status: away ? 'Off into the woods' : c.state === 'stay' ? 'Grazing' : 'Stepping out of the woods', dot: 'none', hint: away ? null : 'Shy. Click, and off it goes.' };
      return { kind: 'critter', id: 'critter:rabbit', critter: c, title: 'A rabbit', status: away ? 'Off it goes' : c.state === 'stay' ? 'Sitting very still' : 'Hopping by', dot: 'none', hint: away ? null : 'Click, and off it goes.' };
    }
    // On the ground with everyone: a deer, a rabbit, an owl on its tree.
    function drawCritter(c, now) {
      if (c.kind === 'owl') {
        if (c.state === 'fly') return;
        const blink = (now - c.since) % 4200 < 160;
        const img = critterSprite('owl', blink ? 'shut' : 'open', false);
        const x = Math.round(c.x - img.width / 2);
        const y = Math.round(c.y - img.height + 1);
        g.drawImage(img, x, y);
        c.box = [x - 1, y - 1, img.width + 2, img.height + 2];
        return;
      }
      const moving = c.legs.length > 0 || c.hop;
      let pose;
      if (c.kind === 'deer') pose = moving ? (Math.floor(now / 200) % 2 ? 'a' : 'stand') : c.state === 'stay' && (now - c.since) % 4200 < 3000 ? 'graze' : 'stand';
      else pose = c.hop ? 'hop' : 'sit';
      const img = critterSprite(c.kind, pose, c.dir === 'left');
      const x = Math.round(c.x - img.width / 2);
      const y = Math.round(c.y - img.height + 1) - (c.lift || 0);
      // Faint among the trees, coming out or going back in.
      const fade = Math.min(1, Math.hypot(c.x - c.back[0], c.y - c.back[1]) / 14);
      g.globalAlpha = Math.max(0.05, fade);
      footShadow(x + img.width / 2, Math.round(c.y), img.width - 4, 1, 0.22);
      g.drawImage(img, x, y);
      g.globalAlpha = 1;
      // A rabbit's ears twitch now and then.
      if (c.kind === 'rabbit' && !c.hop && (now - c.since) % 2600 < 140) R(x + (c.dir === 'left' ? 2 : img.width - 3), y + 1, 1, 1, '#c9b8a2');
      c.box = [x - 1, y - 1, img.width + 2, img.height + 2];
    }
    // Over everyone: what flies, the owl taking off.
    function drawFlyers(now) {
      for (const c of critters) {
        if (c.kind === 'owl' && c.state === 'fly') {
          const up = Math.floor(now / 150) % 2;
          const col = '#7a5a3c';
          R(c.x - 1, c.y, 3, 2, col);
          R(c.x - 4, c.y + (up ? -1 : 1), 3, 1, col); R(c.x + 2, c.y + (up ? -1 : 1), 3, 1, col);
        }
        if (c.kind !== 'flyer') continue;
        const flap = Math.floor(now / (c.bat ? 70 : c.goose ? 190 : 120) + c.ph) % 2;
        const col = c.bat ? '#2a2430' : c.goose ? '#5a5248' : '#2b2620';
        if (c.goose) {
          R(c.x - 1, c.y, 3, 1, col); R(c.x + (c.vx > 0 ? 2 : -2), c.y, 1, 1, '#1b1b22');
          if (flap) { R(c.x - 3, c.y - 1, 2, 1, col); R(c.x + 2, c.y - 1, 2, 1, col); } else { R(c.x - 3, c.y + 1, 2, 1, col); R(c.x + 2, c.y + 1, 2, 1, col); }
        } else {
          R(c.x, c.y, 1, 1, col);
          if (flap) { R(c.x - 2, c.y - 1, 2, 1, col); R(c.x + 1, c.y - 1, 2, 1, col); } else { R(c.x - 2, c.y, 2, 1, col); R(c.x + 1, c.y, 2, 1, col); }
        }
      }
    }
    // On the ground, under everyone: the shadows of what flies over; a shooting star in the pond;
    // the wet grass under a rain cloud.
    function drawUnder(now) {
      for (const c of critters) {
        if (c.kind === 'flyer' && !c.bat) R(c.x + 7, c.y + 18, c.goose ? 3 : 2, 1, 'rgba(8,20,14,0.2)');
        if (c.kind === 'star') {
          const [px, py, prx, pry] = world.pond;
          const f = (now - c.at) / c.life;
          for (let i = 0; i < 9; i += 1) {
            const k = Math.max(0, f - i * 0.04);
            const x = c.x + c.dx * k; const y = c.y + c.dy * k;
            if (((x - px) / (prx - 1)) ** 2 + ((y - py) / (pry - 1)) ** 2 > 1) continue;
            R(x, y, 1, 1, `rgba(244,248,255,${((1 - i / 9) * (1 - f * 0.5)).toFixed(2)})`);
          }
        }
      }
      for (const s of storms()) {
        const [bx, by] = cloudBox(s.c, now);
        g.fillStyle = 'rgba(10,20,30,0.18)';
        for (let j = -3; j <= 3; j += 1) { const w = Math.round(15 * Math.sqrt(1 - (j / 3.5) ** 2)); g.fillRect(bx + 14 - w, by + 32 + j, w * 2 + 1, 1); }
      }
    }

    // --- rain over a camp whose run went wrong, till you've looked at it ---
    function storms() {
      const out = [];
      const seen = new Set();
      for (const p of people) {
        if (p.kind !== 'run' || p.run !== 'failed') continue;
        const c = clearing(homeOf(p));
        if (!c || seen.has(c.key)) continue;
        seen.add(c.key);
        out.push({ c, p });
      }
      return out;
    }
    // Over the clearing, clear of its sign (above a top camp's clearing, below a bottom one's).
    function cloudBox(c, now) {
      const x = Math.round(c.cx - 2 + Math.sin(now / 2400 + c.seed) * 2);
      const y = Math.round(c.cy - c.ry + (c.top ? 12 : 6) + Math.sin(now / 1700 + c.seed));
      return [x - 14, y - 5, 28, 12];
    }
    function drawStorm(s, now) {
      const [bx, by] = cloudBox(s.c, now);
      const cx = bx + 14; const cy = by + 5;
      for (let i = 0; i < 12; i += 1) {
        const fx = bx + 3 + ((i * 7) % 23);
        const fall = (now / 9 + i * 41) % 26;
        R(fx - Math.floor(fall / 9), cy + 4 + fall, 1, 2, 'rgba(170,200,228,0.75)');
        if (fall > 23) R(fx - 3, cy + 31, 2, 1, 'rgba(195,218,238,0.6)');
      }
      for (const [dx, dy, r, c] of [[0, 1, 6, '#4f5966'], [-8, 2, 5, '#4f5966'], [8, 2, 5, '#4f5966'], [-1, 0, 5, '#6f7987'], [-7, 1, 4, '#6f7987'], [6, 1, 4, '#6f7987']]) blob(g, cx + dx, cy + dy, r, c);
      R(cx - 5, cy - 4, 6, 1, '#939caa');
    }

    // --- notes thrown in the fire ---
    function fireXY() { const [fx, fy] = world.hub.fire; return [world.hx + fx, world.hy + fy - 3]; }
    const smokeBox = () => { const [x, y] = fireXY(); return [x - 6, y - 32, 13, 26]; };
    const smokeNow = now => burns.filter(b => now - b.at > 900 && now - b.at < SMOKE_MS).at(-1) || null;
    function burnNote(t, from, now) {
      burnt.add(t.id);
      burns.push({ t, at: now, from });
      flare = now + 1900;
      busyUntil = now + 1300;
      const [x, y] = fireXY();
      for (let i = 0; i < 16; i += 1) bits.push({ kind: 'spark', x: x + (Math.random() * 4 - 2), y: y - 1, vx: Math.random() * 20 - 10, vy: -(18 + Math.random() * 26), at: now + 260 + i * 30, life: 700 + Math.random() * 800 });
      play('whoosh');
      Promise.resolve(onDoneTodo(t.id)).then(ok => { if (ok === false) unburn(t); }).catch(() => unburn(t));
    }
    // Not done after all (or pulled back out): out of the fire, back to its board.
    function unburn(t) {
      const i = burns.findIndex(b => b.t.id === t.id);
      if (i >= 0) burns.splice(i, 1);
      burnt.delete(t.id);
      if (!world) return;
      const [x, y] = fireXY();
      const now = performance.now();
      flying = { t, from: [x, y - 4], at: now, since: now };
    }
    function drawBurns(now) {
      const [X, Y] = fireXY();
      for (const b of burns) {
        const age = now - b.at;
        if (age < 260) {
          // Falling in.
          const f = age / 260;
          const x = b.from[0] + (X - b.from[0]) * f * f;
          const y = b.from[1] + (Y - b.from[1]) * f * f - Math.sin(f * Math.PI) * 8;
          R(x - 2, y - 2, 4, 3, P.paper); R(x - 1, y - 1, 2, 1, P.ink);
        } else if (age < 1000) {
          // Burning up.
          const f = (age - 260) / 740;
          const n = Math.round(4 * (1 - f));
          if (n) { R(X - Math.ceil(n / 2) - 1, Y - n - 1, n + 2, n + 2, P.fire[2]); R(X - Math.ceil(n / 2), Y - n, n, n, f < 0.4 ? P.paper : '#3a2a20'); }
        } else if (age < SMOKE_MS) {
          // A curl of smoke, paler than the fire's own, fading.
          const fade = 1 - ((age - 1000) / (SMOKE_MS - 1000)) * 0.7;
          for (let i = 0; i < 6; i += 1) {
            const a = ((now / 1000 + i * 0.5) % 3) / 3;
            const x = X + Math.round(Math.sin(a * 7 + i) * 2 + a * 3);
            const y = Y - 6 - Math.round(a * 24);
            R(x - 1, y, 3, 3, `rgba(228,228,235,${(0.7 * (1 - a) * fade).toFixed(2)})`);
          }
        }
      }
    }

    // --- letters at a camp's sign: what sessions suggest for the trail's notes ---
    const campOf = key => camps.find(x => x.key === key);
    const lettersOf = key => { const c = campOf(key); return (c?.letters?.length || 0) + (c?.condense ? 1 : 0); };
    // Where they hang: under the sign's right end, or (a sign at the map's foot) pinned on top of it.
    const lettersXY = cl => {
      const below = cl.sign.y + cl.sign.h + 1;
      return [cl.sign.x + cl.sign.w - 9, below + 7 <= world.ah - 2 ? below : cl.sign.y - 4];
    };
    const lettersBox = cl => { const [x, y] = lettersXY(cl); return [x - 3, y - 2, 12, 9]; };
    function drawLetters(now) {
      for (const cl of world.clearings) {
        const n = lettersOf(cl.key);
        if (!n) continue;
        const [x, y] = lettersXY(cl);
        const envelope = (ex, ey, lift) => {
          R(ex - 1, ey - 1, 9, 7, '#2b2119');
          R(ex, ey, 7, 5, '#f4ecd8');
          for (const [dx, dy] of [[1, 1], [2, 2], [4, 2], [5, 1]]) R(ex + dx, ey + dy, 1, 1, '#cdb88f');
          R(ex + 3, ey + 2, 1, 2, '#c0473a');
          if (lift) R(ex + 6, ey + 4, 1, 1, '#d9cfb6');
        };
        if (n > 1) envelope(x - 2, y - 1, 0);
        envelope(x, y, gust(x, now) > 0.5 ? 1 : 0);
        R(x + 3, y - 1, 1, 1, '#d9a23b'); // the pin
        const tw = (now + (hash(cl.key) % 2900)) % 4200;
        if (tw < 260) { R(x + 7, y - 2, 1, 1, '#fff6d8'); if (tw > 80 && tw < 180) { R(x + 6, y - 2, 3, 1, '#fff6d8'); R(x + 7, y - 3, 1, 3, '#fff6d8'); } }
      }
    }

    // --- the season dial: a carved disc in the map's corner. Auto (a wheel of the four) or a
    // season of your own; a click turns it to the next. ---
    const DIAL = {
      auto: [['pp.yy', 'pp.yy', '.....', 'ww.oo', 'ww.oo'], { p: '#e88fb0', y: '#f2b53a', o: '#d9783b', w: '#8fb3cf' }],
      spring: [['..p..', '.ppp.', 'ppypp', '.ppp.', '..g..'], { p: '#e88fb0', y: '#f4c542', g: '#5f8a3e' }],
      summer: [['y.y.y', '.yyy.', 'yyyyy', '.yyy.', 'y.y.y'], { y: '#e3941c' }],
      autumn: [['..ooo', '.oovo', 'oovoo', 'ovoo.', 'v....'], { o: '#d9783b', v: '#7a3c1e' }],
      winter: [['..w..', 'w.w.w', '.www.', 'w.w.w', '..w..'], { w: '#6f9cc2' }],
    };
    const SEASON_NAME = { auto: 'Auto', spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
    const dialBox = () => [3, 3, 13, 13];
    let dialHover = false;
    function seasonDial(now) {
      const [x, y] = dialBox();
      const cx = x + 6; const cy = y + 6;
      g.fillStyle = 'rgba(8,20,14,0.35)';
      for (let j = -5; j <= 6; j += 1) { const w = Math.round(Math.sqrt(Math.max(0, 36 - j * j)) ); g.fillRect(cx + 1 - w, cy + 1 + j, w * 2 + 1, 1); }
      for (const [r, col] of [[6, OUTLINE], [5, dialHover ? '#d79a62' : P.woodL], [4, P.wood], [3.6, '#efe3c3']]) {
        g.fillStyle = col;
        for (let j = -Math.floor(r); j <= Math.floor(r); j += 1) { const w = Math.round(Math.sqrt(Math.max(0, r * r - j * j))); g.fillRect(cx - w, cy + j, w * 2 + 1, 1); }
      }
      const [rows, colors] = DIAL[seasonPick] || DIAL.auto;
      rows.forEach((row, j) => [...row].forEach((ch, i) => { if (colors[ch]) R(cx - 2 + i, cy - 2 + j, 1, 1, colors[ch]); }));
      R(cx - 4, cy - 5, 3, 1, 'rgba(255,240,210,0.5)'); // the light on its rim
    }
    function dialCard() {
      const here = seasonNow();
      const order = ['auto', ...SEASONS];
      const next = order[(order.indexOf(seasonPick) + 1) % order.length];
      return {
        kind: 'season', id: `season:${seasonPick}`, title: 'Seasons', dot: 'none',
        status: seasonPick === 'auto' ? `Auto: it’s ${here} here now` : `${SEASON_NAME[seasonPick]}, picked by you`,
        hint: `Click for ${next === 'auto' ? 'Auto, from the date' : SEASON_NAME[next].toLowerCase()}.`,
      };
    }
    function turnDial() {
      const order = ['auto', ...SEASONS];
      seasonPick = order[(order.indexOf(seasonPick) + 1) % order.length];
      play('tink');
      onSeason(seasonPick);
      dirty = true;
      hover = null; // its card says the new one
    }

    // --- the season, by the frame: snow falling in winter ---
    function snowfall(now) {
      if (world.season !== 'winter') return;
      const n = Math.round((world.aw * world.ah) / 2400);
      g.fillStyle = 'rgba(245,248,252,0.85)';
      for (let i = 0; i < n; i += 1) {
        const sp = 6 + (i % 5) * 1.7;
        const y = ((((i * 97.3) % world.ah) + (now / 1000) * sp) % (world.ah + 10)) - 5;
        const x = (((i * 53.7) % world.aw) + Math.sin(now / 1400 + i) * 3 + (now / 1000) * 2) % world.aw;
        g.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
    }

    // --- Christmas: the reindeer, and the trees it brings ---
    function xmasNow() {
      if (typeof window.__journeyXmas === 'boolean') return window.__journeyXmas;
      const d = new Date();
      return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
    }
    // Where it peeks out: where the woods start past the hub's grass, on its right (its left if the
    // woods don't come in on the right), about halfway down, behind a holly bush of its own.
    // Nowhere if there are no woods beside the hub, or only with a path through them.
    function reindeerSpot() {
      if (reindeer?.world === world) return reindeer;
      const { hx, hy, hh, aw, ah, kind } = world;
      const k = (x, y) => (x < 0 || y < 0 || x >= aw || y >= ah ? -1 : kind[y * aw + x]);
      reindeer = { world, x: 0, y: 0, left: true, box: null, nose: null, ok: false, hop: 0 };
      for (const dy of [0, -8, 8, -16, 16, -24, 24]) {
        for (const s of [1, -1]) {
          const y = hy + Math.round(hh / 2) + dy;
          let edge = null;
          for (let x = hx + HUB_W / 2; x > 0 && x < aw; x += s) if (k(x, y) === GROUND.FOREST) { edge = x; break; }
          if (edge == null) continue;
          const x = edge + s;
          let clear = x > 10 && x < aw - 10;
          for (let j = y - 16; j <= y + 2 && clear; j += 1) for (let i = x - 10; i <= x + 10; i += 1) if (![GROUND.FOREST, GROUND.MEADOW].includes(k(i, j))) { clear = false; break; }
          if (!clear) continue;
          Object.assign(reindeer, { x, y, left: s > 0, ok: true });
          return reindeer;
        }
      }
      return reindeer;
    }
    // Its holly bush: evergreen, berries and all (snow on it in winter).
    let holly = null;
    function hollyBush() {
      const { season } = world;
      if (holly?.season === season) return holly.cv;
      const cv = document.createElement('canvas');
      cv.width = 15; cv.height = 13;
      const hg = cv.getContext('2d');
      drawBush(hg, 7, 11, 5, rng(11), null, false, season === 'winter' ? CROWNS.winter : CROWNS.green, season === 'winter');
      hg.fillStyle = '#c8302a';
      for (const [x, y] of [[4, 4], [5, 5], [9, 3], [10, 4], [6, 8], [11, 8], [3, 8], [8, 6]]) hg.fillRect(x, y, 1, 1);
      hg.fillStyle = '#ff7c6a';
      for (const [x, y] of [[4, 4], [9, 3], [6, 8]]) hg.fillRect(x, y, 1, 1);
      holly = { season, cv };
      return cv;
    }
    // What glows at night this frame, for light(): [x, y, radius, [r, g, b], strength].
    const xmasGlow = [];
    // Drawn over the woods, at the edge of the trees: its head and antlers over the holly, the red
    // nose aglow. Now and then it ducks behind the bush for a moment; clicked, it hops.
    function drawReindeer(now) {
      const d = reindeerSpot();
      const img = critterSprite('reindeer', 'peek', d.left);
      const s = d.left ? -1 : 1; // the way it faces
      const duck = (now + d.x * 97) % 9000 < 700 ? 2 : 0;
      const hop = now - d.hop < 360 ? Math.round(Math.sin(((now - d.hop) / 360) * Math.PI) * 3) : 0;
      const x = d.x - Math.floor(img.width / 2);
      const y = d.y - img.height + 1 + duck - hop;
      g.drawImage(img, x, y);
      const nx = d.left ? x + 2 : x + img.width - 3;
      const ny = y + 6;
      const pulse = 0.5 + 0.5 * Math.sin(now / 650);
      g.globalCompositeOperation = 'lighter';
      const grd = g.createRadialGradient(nx + 0.5, ny + 0.5, 0, nx + 0.5, ny + 0.5, 4);
      grd.addColorStop(0, `rgba(255,70,50,${(0.22 + 0.2 * pulse).toFixed(3)})`);
      grd.addColorStop(1, 'rgba(255,70,50,0)');
      g.fillStyle = grd;
      g.fillRect(nx - 4, ny - 4, 9, 9);
      g.globalCompositeOperation = 'source-over';
      if (pulse > 0.6) R(nx, ny, 1, 1, '#ff7a66');
      const bx = d.x - s * 4 - 7;
      const by = d.y - 11;
      footShadow(bx + 7, d.y + 1, 11, 1, 0.22);
      g.drawImage(hollyBush(), bx, by);
      d.nose = [nx, ny];
      d.box = [Math.min(x, bx) - 1, y - 1, Math.max(x + img.width, bx + 15) - Math.min(x, bx) + 2, d.y + 3 - y];
      xmasGlow.push([nx + 0.5, ny + 0.5, 9, [255, 60, 40], 0.5 + 0.25 * pulse]);
    }
    function reindeerCard() {
      return {
        kind: 'reindeer', id: `reindeer:${xmasTrees ? 1 : 0}`, title: 'A reindeer', dot: 'none',
        status: xmasTrees ? 'It brought the Christmas trees' : 'Peeking out of the woods, its nose aglow',
        hint: xmasTrees ? 'Click, and it takes them back.' : 'Click, and see what it brought.',
      };
    }
    // The trees: inside the loop, in its top corners, either side of the fire.
    function xmasSpots() {
      const { hx, hy, hub } = world;
      return [[hx + 66, hy + hub.top + 30], [hx + HUB_W - 66, hy + hub.top + 30]];
    }
    // How far up they are, 0 to 1: rising out of the ground, or sinking back into it.
    function xmasGrown(now) {
      if (!xmasNow()) return 0;
      const f = Math.min(1, Math.max(0, (now - xmasAt) / (xmasTrees ? 700 : 450)));
      return xmasTrees ? f : 1 - f;
    }
    function toggleXmas(now) {
      const grown = xmasGrown(now);
      xmasTrees = !xmasTrees;
      xmasAt = now - (xmasTrees ? grown * 700 : (1 - grown) * 450); // changed its mind halfway: from where they'd got to
      try { localStorage.setItem(XMAS_KEY, xmasTrees ? '1' : '0'); } catch { /* for now, then */ }
      reindeerSpot().hop = now;
      busyUntil = now + 900;
      play(xmasTrees ? 'jingle' : 'rustle');
      if (xmasTrees) {
        for (const [x, y] of xmasSpots()) {
          for (let k = 0; k < 8; k += 1) bits.push({ kind: 'glint', x: Math.round(x - 9 + Math.random() * 18), y: Math.round(y - 24 + Math.random() * 22), at: now + 300 + k * 70 + Math.random() * 200, life: 480 });
        }
      }
      hover = null; // its card says the new one
    }
    // A tree clicked: its lights dance, with a jingle.
    function xmasTreeAt(ax, ay) {
      if (xmasGrown(performance.now()) < 1) return -1;
      return xmasSpots().findIndex(([x, y]) => ax >= x - 10 && ax < x + 11 && ay >= y - 25 && ay < y + 1);
    }
    function pokeXmasTree(i, now) {
      xmasPoked[i] = now;
      busyUntil = now + 1400;
      play('jingle');
      const [x, y] = xmasSpots()[i];
      bits.push({ kind: 'glint', x, y: y - 23, at: now, life: 520 });
      for (let k = 0; k < 4; k += 1) bits.push({ kind: 'glint', x: Math.round(x - 8 + Math.random() * 16), y: Math.round(y - 20 + Math.random() * 16), at: now + 120 + k * 110, life: 420 });
    }
    // A Christmas tree: three tiers of pine with baubles and twinkling lights, a star on top and
    // presents at its foot. grown: rising out of the ground, the presents last.
    const XMAS_TIERS = [[0, 9], [-6, 7], [-11, 5]]; // [rows up from the bottom one's, half its width at its foot]
    const XMAS_BALLS = [[-6, -5, '#d23a32'], [2, -5, '#4f8fd6'], [5, -6, '#f2c84b'], [-2, -8, '#f2c84b'], [-5, -11, '#4f8fd6'], [3, -11, '#d23a32'], [0, -13, '#f2c84b'], [2, -16, '#d23a32'], [-3, -15, '#f2c84b']];
    const XMAS_BULBS = [[-1, -5], [6, -5], [-4, -6], [3, -7], [-1, -9], [2, -9], [-3, -11], [4, -12], [-3, -13], [2, -14], [-1, -16], [3, -15], [-1, -19], [1, -17]];
    const XMAS_GIFTS = [
      [[-10, -3, 5, 3, '#c0473a', '#f2d36b'], [5, -2, 4, 2, '#3f8a5a', '#e8584a']],
      [[-9, -2, 4, 2, '#4f7fc4', '#f4f1ea'], [4, -3, 5, 3, '#dcae5a', '#c0473a']],
    ];
    function drawXmasTree(x, y, now, grown, i) {
      const e = 1 - (1 - grown) ** 2;
      const drop = Math.round(27 * (1 - e));
      const T = (xx, yy, w, h, c) => R(xx, yy + drop, w, h, c);
      footShadow(x, y, Math.max(2, Math.round(17 * e)), 2, 0.3);
      g.save();
      g.beginPath(); g.rect(x - 16, y - 30, 33, 31); g.clip(); // the ground it rises out of
      T(x - 1, y - 4, 3, 4, P.trunkD); T(x - 1, y - 4, 2, 4, P.trunk);
      const snow = world.season === 'winter';
      for (const [dy, w] of XMAS_TIERS) {
        for (let j = 0; j < 7; j += 1) {
          const half = Math.max(1, Math.round((w * (j + 1)) / 7));
          const yy = y - 10 + dy + j;
          T(x - half - 1, yy, half * 2 + 3, 1, P.treeO);
          T(x - half, yy, half * 2 + 1, 1, j === 6 ? P.pineD : P.pine);
          if (j < 6) T(x - half, yy, half + (snow && j < 3 ? 1 : 0), 1, snow && j < 3 ? SNOW : P.pineL);
        }
      }
      for (const [dx, dy, c] of XMAS_BALLS) { T(x + dx, y + dy, 1, 1, c); }
      // The lights twinkle on and off, each in its own time; clicked, they dance.
      const poked = now - xmasPoked[i] < 1300;
      XMAS_BULBS.forEach(([dx, dy], k) => {
        const on = poked ? Math.floor(now / 90 + k) % 2 === 0 : Math.sin(now / 520 + k * 2.3 + i * 1.7) > -0.3;
        const c = P.bulbs[(k + i) % P.bulbs.length];
        T(x + dx, y + dy, 1, 1, on ? c : shade(c, 0.45));
        if (on && grown === 1) xmasGlow.push([x + dx + 0.5, y + dy + 0.5, 3, rgb(c), 0.25]);
      });
      // The star, with a sparkle now and then.
      const sy = y - 23;
      T(x, sy - 2, 1, 1, '#8a6418'); T(x - 2, sy, 1, 1, '#8a6418'); T(x + 2, sy, 1, 1, '#8a6418');
      T(x, sy - 1, 1, 3, '#f2c84b'); T(x - 1, sy, 3, 1, '#f2c84b'); T(x, sy, 1, 1, '#fff6d0');
      if (poked || (now + i * 1900) % 3800 < 260) { T(x, sy - 3, 1, 1, '#fff6d0'); T(x - 3, sy, 1, 1, '#fff6d0'); T(x + 3, sy, 1, 1, '#fff6d0'); T(x, sy + 2, 1, 1, '#fff6d0'); }
      g.restore();
      if (grown === 1) xmasGlow.push([x + 0.5, sy + 0.5, 10, [255, 214, 120], 0.55]);
      // The presents, once it's up: a box, its ribbon both ways and a bow on top.
      if (grown < 0.85) return;
      for (const [dx, dy, w, h, c, rib] of XMAS_GIFTS[i]) {
        const bx = x + dx; const by = y + dy;
        R(bx - 1, by - 1, w + 2, h + 2, shade(c, 0.4));
        R(bx, by, w, h, c); R(bx, by + h - 1, w, 1, shade(c, 0.78));
        const mid = bx + Math.floor(w / 2);
        R(mid, by, 1, h, rib); R(bx, by + Math.floor(h / 2), w, 1, rib);
        R(mid - 1, by - 2, 1, 1, rib); R(mid + 1, by - 2, 1, 1, rib);
      }
    }

    let synced = 0;
    function step(now, dt) {
      if (now - synced > 4000) { synced = now; sync(now); }
      const list = [...walkers.values()];
      for (const w of list) {
        if (w.unplaced || w.pause > now || w.held) continue;
        if (w.leaving && !w.legs.length) { walkers.delete(w.id); continue; } // into the tent, or the woods
        if (w.run && !w.legs.length) {
          if (w.spot === 'drop' && !bags.has(w.id)) dropBag(w, now);
          if (w.leaveAt && now >= w.leaveAt) { leave(w, now); continue; }
        }
        if (w.legs.length) {
          let budget = (w.speed * dt) / 1000;
          // A leg done; one marked `bye` ends at the tent's door, for a wave before going in.
          const endLeg = () => { const leg = w.legs.shift(); if (leg.node != null) w.node = leg.node; if (leg.bye) { Object.assign(w, { pause: now + 1100, bye: now + 1100, dir: 'down' }); budget = 0; } };
          while (budget > 0 && w.legs.length) {
            const leg = w.legs[0];
            if (!leg.pts.length) { endLeg(); continue; }
            const [tx, ty] = leg.pts[0];
            const dx = tx - w.x;
            const dy = ty - w.y;
            const d = Math.hypot(dx, dy);
            if (d > 0.01) w.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
            if (d <= budget) { w.x = tx; w.y = ty; budget -= d; leg.pts.shift(); } else { w.x += (dx / d) * budget; w.y += (dy / d) * budget; budget = 0; }
          }
          while (w.legs.length && !w.legs[0].pts.length && !(w.bye > now)) endLeg();
          const last = w.trail[0];
          if (!last || Math.hypot(last[0] - w.x, last[1] - w.y) >= 1) { w.trail.unshift([w.x, w.y]); if (w.trail.length > 90) w.trail.pop(); }
          if (w.lost && ground(w.x, w.y) !== GROUND.FOREST) {
            // Out of the trees it was left in: it stops, turns to you and says what it thinks.
            Object.assign(w, { lost: false, pause: now + 1700, dir: 'down', grumble: { to: now + 1700, text: GRAWLIX[Math.floor(Math.random() * GRAWLIX.length)] } });
          }
          if (!w.legs.length) {
            w.arrived = now;
            if (!w.leaving) w.woods = null; // out among the others
            if (!w.run && w.spot === 'lounge' && w.p && poseOf(w.p) === 'done') w.stretch = now; // done: a good stretch
          }
          continue;
        }
        if (w.pending && now - w.arrived >= MIN_DWELL) { const s = w.pending; w.pending = null; if (s !== w.spot) go(w, s, now); continue; }
        // Thinking: on along the paths, with a pause now and then.
        if (w.spot === 'ring' && now - w.arrived > 900 + ((w.look.phase * 37) % 1500)) wander(w, now);
      }
      // Walkers who cross on the way stop and say hello (once in a while, not every time).
      for (let i = 0; i < list.length; i += 1) {
        const a = list[i];
        if (!a.legs?.length || a.pause > now || a.unplaced || a.leaving || a.held) continue;
        for (let j = i + 1; j < list.length; j += 1) {
          const b = list[j];
          if (!b.legs?.length || b.pause > now || b.unplaced || b.leaving || b.held) continue;
          if (Math.abs(a.x - b.x) > 9 || Math.abs(a.y - b.y) > 7) continue;
          const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
          if (now - (met.get(key) || 0) < 45000) continue;
          met.set(key, now);
          // A wave and a hello; then, with something to tell, a word each about their session,
          // one after the other.
          const [first, second] = Math.random() < 0.5 ? [a, b] : [b, a];
          const talk = Boolean(first.p?.say && second.p?.say);
          const until = now + (talk ? 4800 : 1300);
          a.pause = until; b.pause = until;
          a.hello = until; b.hello = until;
          a.helloAt = now; b.helloAt = now;
          first.chat = talk ? { from: now + 700, to: now + 2700, text: first.p.say, with: second.id } : null;
          second.chat = talk ? { from: now + 2700, to: now + 4700, text: second.p.say, with: first.id } : null;
          const ab = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
          a.dir = ab ? (b.x > a.x ? 'right' : 'left') : b.y > a.y ? 'down' : 'up';
          b.dir = ab ? (a.x > b.x ? 'right' : 'left') : a.y > b.y ? 'down' : 'up';
        }
      }
      chatter(now, list);
      for (let i = burns.length - 1; i >= 0; i -= 1) if (now - burns[i].at > SMOKE_MS) burns.splice(i, 1);
      stepDog(now, dt);
      stepCritters(now, dt);
    }

    // --- layout: the largest whole number of screen pixels per art pixel at which it all fits ---
    function layout() {
      const W = host.clientWidth;
      const H = host.clientHeight;
      if (!W || !H) return null;
      const dpr = window.devicePixelRatio || 1;
      if (mode === 'strip') return { dpr, W, H: Math.max(H, stripPeople().length * (HEAD_H * 2 + 8) + 12), k: 2 * dpr };
      const n = clearingList().length;
      let k = Math.max(1, Math.round(3 * dpr));
      while (k > 1 && !fits(Math.ceil((W * dpr) / k), Math.ceil((H * dpr) / k), n)) k -= 1;
      return { dpr, k, css: k / dpr, aw: Math.ceil((W * dpr) / k), ah: Math.ceil((H * dpr) / k), W, H };
    }

    function size(now) {
      geo = layout();
      if (!geo) return false;
      canvas.style.width = `${geo.W}px`;
      canvas.style.height = `${geo.H}px`;
      const cw = Math.round(geo.W * geo.dpr);
      const ch = Math.round(geo.H * geo.dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      if (mode === 'strip') return true;
      if (art.width !== geo.aw || art.height !== geo.ah) { art.width = geo.aw; art.height = geo.ah; }
      const list = clearingList();
      const season = SEASONS.includes(seasonPick) ? seasonPick : seasonNow();
      const key = `${geo.aw}x${geo.ah}|${season}|${list.map(c => `${c.key}:${c.title}`).join()}`;
      if (key !== worldKey) {
        // Dragging a border lays the map out many times a second: not more than ~6.
        if (world && now - builtAt < 160) { dirty = true; return true; }
        if (drag) putBack();
        if (held) putNoteBack();
        flying = null;
        bits.length = 0;
        burns.length = 0; // a note on its way into the fire is gone already
        critters = [];
        dog.placed = false;
        world = buildWorld(geo.aw, geo.ah, list, season);
        worldKey = key;
        builtAt = now;
        // Anyone on their way out (into a tent or the woods), or a wanderer with a bag to leave, is
        // gone; the bags are laid anew.
        for (const w of [...walkers.values()]) if (w.leaving || (w.run && w.p?.run !== 'running')) walkers.delete(w.id);
        bags.clear();
        for (const w of walkers.values()) { w.slot = null; w.goal = null; w.woods = null; }
        for (const w of walkers.values()) { w.unplaced = false; snap(w, now); }
        for (const p of people) if (p.kind === 'run' && p.run !== 'running') finished(p, now);
      }
      for (const w of walkers.values()) if (w.unplaced) { w.unplaced = false; snap(w, now); }
      return true;
    }

    // --- drawing in art pixels ---
    const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
    const H = (x, y, w, h, c) => R(world.hx + x, world.hy + y, w, h, c);

    function drawMap(now) {
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.drawImage(world.canvas, 0, 0);
      xmasGlow.length = 0;
      const t = Math.floor(now / 125); // the art's own frames: 8 a second
      const hour = hourNow();
      const ecl = eclipseNow();
      const sky = ecl ? eclipsed(daylight(hour), ecl) : daylight(hour);
      sunNow = sunAt(hour);
      if (ecl) sunNow = { ...sunNow, vis: sunNow.vis * (1 - ecl.dark) }; // the shadows go soft
      grass(now);
      g.drawImage(shadowsAt(sunNow), 0, 0);
      woods(now);
      live(t, now);
      if (hoverSign) {
        const c = world.clearings.find(cl => cl.key === hoverSign);
        if (c) { R(c.sign.x + 1, c.sign.y + 1, c.sign.w - 2, c.sign.h - 2, 'rgba(255,236,190,0.16)'); R(c.sign.x, c.sign.y, c.sign.w, 1, 'rgba(255,240,205,0.5)'); }
      }
      drawLetters(now);
      if (hoverCamp) {
        const c = world.clearings.find(cl => cl.key === hoverCamp);
        if (c) bubble(c.tent.x + Math.round(c.tent.w / 2), c.tent.y - 3, '#d9a26b', 'plus');
      }
      if (drag?.target?.kind === 'move') ring(drag.target.c, now);
      if (held?.target?.kind === 'move') ring(held.target.c, now);
      if (held?.target?.kind === 'start') { const c = held.target.c; bubble(c.tent.x + Math.round(c.tent.w / 2), c.tent.y - 3, '#d9a26b', 'play'); }
      if (held?.target?.kind === 'hand') { const { w } = held.target; ringAt(w.x, w.y, now); }
      water(now);
      drawUnder(now);
      drawBurns(now);
      // Walkers and their pets, the boards and the bags, your dog and the wild things, back to
      // front; one being carried, over everything.
      const items = [];
      for (const c of world.clearings) items.push({ y: c.board.foot, draw: () => drawBoard(c, now) });
      if (dog.placed) items.push({ y: dog.y, draw: () => drawDog(now) });
      for (const c of critters) if (c.kind === 'deer' || c.kind === 'rabbit' || c.kind === 'owl') items.push({ y: c.y, draw: () => drawCritter(c, now) });
      const grown = xmasGrown(now);
      if (grown > 0) xmasSpots().forEach(([x, y], i) => items.push({ y, draw: () => drawXmasTree(x, y, now, grown, i) }));
      for (const w of walkers.values()) {
        if (w.unplaced) continue;
        if (!w.held) items.push({ y: w.y, draw: () => walker(w, now, t) }); // their pets wait for them
        for (const pet of pets(w, now)) items.push({ y: pet.y, draw: () => drawPet(pet) });
      }
      for (const b of bags.values()) items.push({ y: b.y, draw: () => drawBag(b, now) });
      items.sort((a, b) => a.y - b.y).forEach(it => it.draw());
      if (drag) {
        walker(drag.w, now, t);
        const c = drag.target?.kind === 'end' && drag.target.c;
        if (c) bubble(c.tent.x + Math.round(c.tent.w / 2), c.tent.y - 3, '#d9775b', 'z');
      }
      air(now);
      for (const st of storms()) drawStorm(st, now);
      drawFlyers(now);
      snowfall(now);
      if (flying) flyBack(now);
      if (held) drawHeld(now);
      leaves(now);
      butterflies(now, sky);
      mist(now, hour);
      clouds(now, sky);
      light(now, sky);
      if (ecl) drawEclipse(ecl, now);
      seasonDial(now);
      timeDial(hour);
    }

    // --- an eclipse of the sun, once in a long while: the moon crosses it in the pond, the light
    // goes amber and dim, shadows go soft, and at totality the lanterns come on ---
    // How far along: off, the moon's place across the sun (1 to -1, right to left, 0 dead on it);
    // cover, how much of the sun it hides; amber and dark, how much the light has changed.
    function eclipseNow() {
      if (!eclipse) return null;
      const p = Math.min(1, (shown - eclipse.from) / ECLIPSE_LEN);
      const off = Math.sign(1 - 2 * p) * Math.max(0, Math.abs(1 - 2 * p) - 0.25) / 0.75;
      const cover = 1 - Math.abs(off);
      return { off, cover, total: cover > 0.999, amber: cover ** 2, dark: cover ** 4 };
    }
    // The day's light, gone amber: warm while it's partial, deep and dim at totality.
    function eclipsed(sky, e) {
      const amber = [248, 196, 112].map((v, j) => v + ([222, 132, 46][j] - v) * e.dark);
      return {
        tint: sky.tint.map((v, j) => Math.round(v + (amber[j] - v) * e.amber)),
        alpha: sky.alpha + (0.6 - sky.alpha) * e.amber,
        lamps: Math.max(sky.lamps, 0.75 * e.dark),
        glow: 0.3 * e.amber, // an orange wash over it all, so the greens go amber, not olive
      };
    }
    // The sun in the pond: a crescent with the moon's dark disc biting into it, then a black disc
    // ringed with light, the water wobbling it a little.
    function drawEclipse(e, now) {
      if (!pondSun?.[2]) return;
      const [x, y] = pondSun;
      const r = 4;
      const mx = e.off * (2 * r + 1);
      const glow = (rad, a, [cr, cg, cb]) => {
        const grd = g.createRadialGradient(x, y, 0, x, y, rad);
        grd.addColorStop(0, `rgba(${cr},${cg},${cb},${a.toFixed(3)})`);
        grd.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
        g.fillStyle = grd;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      };
      g.globalCompositeOperation = 'lighter';
      glow(14, e.total ? 0.3 + 0.05 * Math.sin(now / 500) : 0.35 * (1 - e.cover) + 0.08, [255, 214, 150]);
      g.globalCompositeOperation = 'source-over';
      const inR = (i, j, rad) => i * i + j * j <= rad * rad + rad * 0.6;
      // The water ripples it a little: a row slips a pixel now and then.
      const slip = j => (Math.floor(now / 700) + j * 5) % 11 === 0 ? (j % 2 ? 1 : -1) : 0;
      for (let j = -r - 2; j <= r + 2; j += 1) {
        const dx = slip(j);
        for (let i = -r - 2; i <= r + 2; i += 1) {
          let col = null;
          if (inR(i, j, r)) col = inR(i - mx, j, r) ? '#15131c' : '#fff4cf';
          else if (e.total && inR(i, j, r + 1)) col = '#fff0c2'; // the ring of light round the moon
          else if (e.total && inR(i, j, r + 2)) col = `rgba(255,232,176,${(0.35 + 0.1 * Math.sin(now / 400 + i + j)).toFixed(2)})`;
          if (col) R(x + i + dx, y + j, 1, 1, col);
        }
      }
      if (e.total) {
        // the corona's streamers, shimmering
        const f = Math.floor(now / 260);
        for (const [dx, dy, n] of [[1, 0, 3], [-1, 0, 3], [0, -1, 2], [0, 1, 2], [1, -1, 2], [-1, 1, 2], [1, 1, 1], [-1, -1, 1]]) {
          for (let k = 0; k < n; k += 1) {
            if ((f + k + dx * 2 + dy * 3) % 5 === 0) continue;
            const d = r + 3 + k;
            const diag = dx && dy ? 0.72 : 1;
            R(x + Math.round(dx * d * diag), y + Math.round(dy * d * diag), 1, 1, `rgba(255,236,190,${(0.55 - k * 0.15).toFixed(2)})`);
          }
        }
      }
    }

    // --- the hour on the map: shadows that swing round with the sun, clouds that come and go
    // by the hour, mist some mornings, the sun's (or the moon's) glint crossing the pond ---
    // The trees' and bushes' shadows, drawn anew when the sun has moved a little.
    let shadeLayer = null;
    function shadowsAt(sun) {
      const key = `${Math.round(sun.dx * 16)}|${Math.round(sun.len * 8)}|${Math.round(sun.vis * 8)}`;
      if (shadeLayer && shadeLayer.world === world && shadeLayer.key === key) return shadeLayer.canvas;
      const cv = shadeLayer?.world === world ? shadeLayer.canvas : document.createElement('canvas');
      cv.width = world.aw; cv.height = world.ah; // (clears it)
      const sg = cv.getContext('2d');
      sg.fillStyle = `rgba(8,20,14,${(0.1 + 0.2 * sun.vis).toFixed(3)})`;
      const ellipse = (cx, cy, rx, ry) => {
        for (let j = -ry; j <= ry; j += 1) { const w = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.5)) ** 2)); sg.fillRect(Math.round(cx - w), cy + j, w * 2 + 1, 1); }
      };
      for (const f of world.flora) {
        const r = f.type === 'tree' ? [6, 7, 9][f.size] : f.type === 'pine' ? 5 : f.r + 1;
        const y = f.type === 'bush' ? f.y + 1 : f.y;
        // Under them at noon; long, and off to one side, early and late.
        const reach = sun.vis ? sun.dx * (0.45 + sun.len * 0.65) * r : 0.3 * r;
        ellipse(f.x + reach, y, r * (0.85 + 0.55 * sun.len * Math.abs(sun.dx)), f.type === 'bush' ? 1 : 2);
      }
      shadeLayer = { world, key, canvas: cv };
      return cv;
    }
    // The little shadow at someone's (or something's) feet, the way the sun has it.
    function footShadow(cx, y, w, h = 2, a = 0.25) {
      const extra = Math.round(Math.abs(sunNow.dx) * sunNow.len * 4);
      const shift = Math.round(sunNow.dx * (1 + sunNow.len * 2));
      R(Math.round(cx - w / 2) + shift - (sunNow.dx < 0 ? extra : 0), y, w + extra, h, `rgba(0,0,0,${(a * (0.45 + 0.55 * sunNow.vis)).toFixed(3)})`);
    }
    // How cloudy an hour is (0 to 4 clouds), the same all day for that hour of that day.
    const cloudsIn = n => [0, 1, 1, 2, 2, 3, 4][hash(`${new Date().toDateString()}|${n}`) % 7];
    // Mist over the open ground, some mornings, from first light till about eight.
    function mist(now, hour) {
      if (hour < 5 || hour > 8.75 || hash(new Date().toDateString()) % 5 > 2) return;
      const k = hour < 6.75 ? (hour - 5) / 1.75 : 1 - (hour - 6.75) / 2;
      if (k <= 0) return;
      const span = world.aw + 160;
      for (let i = 0; i < 6; i += 1) {
        const x = (((now / 1000) * (2 + (i % 3)) + i * span * 0.37) % span) - 80;
        const y = world.ah * (0.15 + ((i * 0.29) % 0.75));
        g.fillStyle = `rgba(232,238,244,${(0.07 * k).toFixed(3)})`;
        for (const [dx, dy, rx, ry] of [[0, 0, 56, 10], [34, 5, 38, 7], [-30, 4, 34, 6]]) {
          for (let j = -ry; j <= ry; j += 1) { const w = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.5)) ** 2)); g.fillRect(Math.round(x + dx - w), Math.round(y + dy + j), w * 2 + 1, 1); }
        }
      }
    }

    // --- the time dial, by the season's: a little sky with the sun (or the moon) going over it.
    // A click opens a card with Auto, Standard and Manual, and a slider for the time. ---
    const timeBox = () => [18, 3, 13, 13];
    let timeHover = false;
    function timeDial(hour) {
      const [x, y] = timeBox();
      const cx = x + 6; const cy = y + 6;
      g.fillStyle = 'rgba(8,20,14,0.35)';
      for (let j = -5; j <= 6; j += 1) { const w = Math.round(Math.sqrt(Math.max(0, 36 - j * j))); g.fillRect(cx + 1 - w, cy + 1 + j, w * 2 + 1, 1); }
      const day = hour >= 7 && hour < 18.5;
      const twilight = !day && hour >= 5.5 && hour < 20.5;
      const face = day ? '#a9d6ef' : twilight ? '#e9a17a' : '#2a3462';
      for (const [r, col] of [[6, OUTLINE], [5, timeHover ? '#d79a62' : P.woodL], [4, P.wood], [3.6, face]]) {
        g.fillStyle = col;
        for (let j = -Math.floor(r); j <= Math.floor(r); j += 1) { const w = Math.round(Math.sqrt(Math.max(0, r * r - j * j))); g.fillRect(cx - w, cy + j, w * 2 + 1, 1); }
      }
      // The sun by day, the moon by night, along an arc from the left to the right.
      const up = hour >= SUNRISE && hour < SUNSET;
      const t = up ? (hour - SUNRISE) / (SUNSET - SUNRISE) : (((hour - SUNSET) % 24) + 24) % 24 / (24 - (SUNSET - SUNRISE));
      const a = Math.PI * (1 - t);
      const sx = Math.round(cx - 0.5 + Math.cos(a) * 2.6);
      const sy = Math.round(cy + 0.5 - Math.sin(a) * 2.6);
      R(cx - 3, cy + 2, 7, 1, day || twilight ? '#6f914f' : '#2f4a3a'); R(cx - 2, cy + 3, 5, 1, day || twilight ? '#5c7d40' : '#263d30'); // the hills
      if (up) { R(sx, sy, 2, 2, '#ffd24a'); if (day) R(sx, sy, 1, 1, '#fff3b8'); } else { R(sx, sy, 2, 2, '#eef0e4'); R(sx + 1, sy, 1, 1, face); }
      R(cx - 4, cy - 5, 3, 1, 'rgba(255,240,210,0.5)');
    }
    const fmtHour = h => { const m = Math.round(h * 60) % 1440; return new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
    // What the setting means, in a line.
    function timeNote() {
      if (timePick.mode === 'manual') return `Stays at this time${place && sunToday() && !sunToday().polar ? `, lit as it is then in ${place.city}` : ''}. Auto or Standard lets it move again.`;
      if (timePick.mode === 'standard') return `Sunrise ${fmtHour(SUNRISE)}, sunset ${fmtHour(SUNSET)}, wherever you are.`;
      const sun = sunToday();
      if (!sun) return 'Couldn’t tell where you are, so it keeps the standard times.';
      if (sun.polar) return `The sun doesn’t ${sun.polar === 'day' ? 'set' : 'rise'} in ${place.city} today.`;
      return `Sunrise ${fmtHour(sun.rise)}, sunset ${fmtHour(sun.set)} in ${place.city}, by your time zone.`;
    }
    // The slider's track: the day by the clock, night, dawn, day, dusk, night, as long as each is
    // today where you are (Standard: 6:30 to 19:30). Colours of the sky at each sky hour.
    const BAR = [[0, '#2a3462'], [4.8, '#2a3462'], [5.76, '#6f5a95'], [6.48, '#d98f7f'], [7.92, '#f6d9b8'], [12.96, '#cfe8f5'],
      [16.32, '#ffe2b8'], [18.48, '#f09454'], [19.44, '#b85f86'], [20.4, '#6f5a95'], [21.84, '#2a3462'], [24, '#2a3462']];
    function dayBar() {
      const stops = [];
      for (let m = 0; m <= 1440; m += 20) {
        const h = ((skyOf(m / 60) % 24) + 24) % 24;
        let i = 0;
        while (i < BAR.length - 2 && BAR[i + 1][0] <= h) i += 1;
        const f = (h - BAR[i][0]) / (BAR[i + 1][0] - BAR[i][0]);
        const A = rgb(BAR[i][1]); const B = rgb(BAR[i + 1][1]);
        stops.push(`rgb(${A.map((v, j) => Math.round(v + (B[j] - v) * f)).join(',')}) ${((m / 1440) * 100).toFixed(2)}%`);
      }
      return `linear-gradient(90deg, ${stops.join(', ')})`;
    }
    function timeCard() {
      const what = { auto: 'Auto', standard: 'Standard', manual: `Manual, at ${fmtHour(timePick.hour)}` }[timePick.mode];
      return { kind: 'time', id: `time:${timePick.mode}`, title: 'Time of day', dot: 'none', status: `${what}. ${timeNote()}`, hint: 'Click to change it.' };
    }
    function setTime(next, save) {
      timePick = timeOf(next);
      if (shadeLayer) shadeLayer.key = ''; // the shadows, drawn anew
      dirty = true;
      safely(() => draw(performance.now()));
      asking?.refresh?.();
      if (save) onTime({ ...timePick });
    }
    function askTime() {
      play('tink');
      openAsk('time', () => timeBox(), box => {
        box.append(el('b', null, 'Time of day'));
        const seg = el('div', 'journey-seg');
        const btns = [['auto', 'Auto'], ['standard', 'Standard'], ['manual', 'Manual']].map(([m, label]) => {
          const b = button(label, '', () => setTime({ mode: m, hour: m === 'manual' && timePick.mode !== 'manual' ? clockHour() : timePick.hour }, true));
          b.dataset.mode = m;
          seg.append(b);
          return b;
        });
        const range = el('input', 'journey-time-range');
        Object.assign(range, { type: 'range', min: 0, max: 1435, step: 5 });
        range.setAttribute('aria-label', 'Time of day');
        const row = el('div', 'journey-time-row');
        const clock = el('span', 'journey-time-now');
        const note = el('span', 'journey-tip-hint');
        row.append(clock, note);
        box.append(seg, range, row);
        // Dragging it: Manual, at that time, the map following as you go.
        range.addEventListener('input', () => setTime({ mode: 'manual', hour: Number(range.value) / 60 }, false));
        range.addEventListener('change', () => onTime({ ...timePick }));
        asking.refresh = () => {
          for (const b of btns) b.classList.toggle('on', b.dataset.mode === timePick.mode);
          const shown = timePick.mode === 'manual' ? timePick.hour : clockHour();
          if (document.activeElement !== range) range.value = String(Math.round(shown * 60));
          clock.textContent = timePick.mode === 'manual' ? fmtHour(shown) : `Now ${fmtHour(shown)}`;
          note.textContent = timeNote();
          range.style.setProperty('--day', dayBar());
        };
        asking.refresh();
      }, { time: true });
    }

    // The wind in the grass: each tuft's tips, leaning a pixel while a gust goes by.
    function grass(now) {
      for (const [col, list] of world.tufts) {
        g.fillStyle = col;
        for (const [x, y] of list) {
          const l = gust(x, now) > 0.3 ? 1 : 0;
          g.fillRect(x + l, y, 1, 1); g.fillRect(x + 2 + l, y, 1, 1); g.fillRect(x + 1 + l, y - 1, 1, 1);
        }
      }
    }
    // The woods, back to front, the top of each crown leaning with the gusts; bushes only in the
    // strong ones. Then the mushrooms at their feet.
    function woods(now) {
      const { flora, atlas } = world;
      for (const f of flora) {
        const dx = f.x + f.ox; const dy = f.y + f.oy;
        let l = gust(f.x + f.ph, now) > (f.type === 'bush' ? 0.62 : 0.4) ? 1 : 0;
        if (f.shook && now - f.shook < 640) l = Math.floor((now - f.shook) / 80) % 2 ? 1 : -1; // clicked: it shakes
        if (!l) { g.drawImage(atlas, f.sx, f.sy, f.w, f.h, dx, dy, f.w, f.h); continue; }
        g.drawImage(atlas, f.sx, f.sy + f.cut, f.w, f.h - f.cut, dx, dy + f.cut, f.w, f.h - f.cut);
        g.drawImage(atlas, f.sx, f.sy, f.w, f.cut, dx + l, dy, f.w, f.cut);
      }
      for (const [x, y] of world.shrooms) drawShroom(g, x, y);
      if (xmasNow() && reindeerSpot().ok) drawReindeer(now);
    }
    // Now and then, on a gust, a leaf comes off a tree at the edge of the woods and drifts.
    // Autumn: more of them, turned; spring: petals; winter: none.
    function leaves(now) {
      const edge = world.edgeTrees;
      const season = world.season;
      if (!edge.length || season === 'winter') return;
      for (let i = 0; i < (season === 'autumn' ? 7 : 3); i += 1) {
        const span = 6500 + i * 1700;
        const n = Math.floor((now + i * 2300) / span);
        const age = ((now + i * 2300) % span) / span;
        if (age > 0.8) continue;
        const [tx, ty] = edge[(n * 7 + i * 13) % edge.length];
        if (gust(tx, n * span - i * 2300) < 0.3) continue; // only when it left on a gust
        const x = Math.round(tx - 4 + ((n * 5 + i * 3) % 9) + age * 44 + Math.sin(age * 11) * 3);
        const y = Math.round(ty - 15 + age * 28 + Math.cos(age * 9) * 1.5);
        const c = season === 'autumn' ? ['#d6a548', '#cf7a36', '#b85a3c'][(n + i) % 3] : season === 'spring' && (n + i) % 2 ? '#f3bfd0' : (n + i) % 3 ? P.treeL : '#d6a548';
        if (Math.floor(now / 180 + i) % 2) R(x, y, 2, 1, c); else R(x, y, 1, 1, c);
      }
    }

    // What moves on the map itself: the fire and its smoke, the pond, the gate when someone's
    // at it, the dot on the kiosk's map while someone reads it.
    function live(t, now) {
      const here = [...walkers.values()].filter(w => !w.unplaced && !w.legs.length && HUB_SPOTS.has(w.spot));
      const at = spot => here.filter(w => w.spot === spot);
      const [fx, fy] = world.hub.fire;
      const busy = at('fire').length > 0 || now < flare || held?.target?.kind === 'burn';
      const f = t % 4;
      H(fx - 2, fy - 5 - (busy ? 2 : 0) + (f === 1 ? 1 : 0), 5, busy ? 6 : 4, P.fire[2]);
      H(fx - 1, fy - 4 - (busy ? 3 : 1) + (f === 2 ? 1 : 0), 3, busy ? 5 : 3, P.fire[1]);
      H(fx, fy - 2 - (busy ? 2 : 0), 1, 2, P.fire[0]);
      if (busy) for (let i = 0; i < 3; i += 1) { const k = (t + i * 5) % 12; H(fx - 1 + ((i * 3 + k) % 4), fy - 8 - k, 1, 1, k < 6 ? P.fire[0] : P.fire[1]); }
      for (let i = 0; i < 4; i += 1) {
        const age = ((now / 1000 + i * 0.9) % 3.6) / 3.6;
        const size = age > 0.5 ? 3 : 2;
        H(fx + Math.round(Math.sin(age * 6 + i) * 1.5 + age * 5), fy - 8 - Math.round(age * 16), size, 2, `rgba(210,210,220,${(0.3 * (1 - age)).toFixed(2)})`);
      }
      // Light moving on the pond; and the sun in it, from its east side in the morning to its west
      // in the evening (the moon, by night).
      const [px, py, prx, pry] = world.pond;
      const hour = hourNow();
      const upNow = hour >= SUNRISE && hour < SUNSET;
      const arc = upNow ? (hour - SUNRISE) / (SUNSET - SUNRISE) : (((hour - SUNSET) % 24) + 24) % 24 / (24 - (SUNSET - SUNRISE));
      const gx0 = Math.round(px + Math.cos(Math.PI * arc) * (prx - 6));
      const gy0 = Math.round(py - pry * 0.25 - Math.sin(Math.PI * arc) * (pry * 0.35));
      pondSun = [gx0, gy0, upNow];
      const glint = upNow ? '#fff6d6' : 'rgba(225,235,255,0.85)';
      if (!(eclipse && upNow)) { // (an eclipsed sun is drawn over the light, drawEclipse)
        R(gx0 - 1, gy0, 3, 1, glint);
        if ((Math.floor(now / 400) % 3) !== 1) { R(gx0, gy0 - 1, 1, 3, glint); if (upNow) R(gx0 - 2, gy0, 5, 1, 'rgba(255,246,214,0.45)'); }
      }
      for (let i = 0; i < 6; i += 1) {
        const x = px - prx + 4 + ((now / 110 + i * 13) % (2 * prx - 8));
        const y = py - pry + 4 + Math.round((i * (2 * pry - 8)) / 5);
        if (((x - px) / (prx - 2)) ** 2 + ((y - py) / (pry - 2)) ** 2 < 1 && (Math.floor(now / 500) + i) % 3) R(x, y, 2, 1, 'rgba(190,235,228,0.55)');
      }
      for (const [x, y] of world.reeds) {
        const l = gust(x, now) > 0.25 ? 1 : 0;
        R(x + l, y + 1, 1, 2, '#5f8a3e'); R(x + l, y - 2, 1, 3, '#7a5236');
      }
      const [gx, gb] = world.hub.gateAt;
      if (held?.target?.kind === 'gate') {
        // A note held over it: it swings open, toward you.
        H(gx + 24, gb + 16, 4, 14, P.woodD); H(gx + 25, gb + 16, 2, 14, P.wood); H(gx + 25, gb + 16, 1, 14, P.woodL);
      } else {
        const rattle = at('gate').length && t % 4 < 2 ? 1 : 0;
        for (const y of [gb + 18, gb + 22, gb + 26]) { H(gx + 24 + rattle, y, 13, 2, P.wood); H(gx + 24 + rattle, y, 13, 1, P.woodL); }
        for (let i = 0; i < 11; i += 1) H(gx + 25 + i + rattle, gb + 27 - Math.floor(i * 0.8), 1, 2, P.woodL); // the brace
      }
      if (at('board').length && t % 6 < 4) H(world.hub.kiosk[0] + 24, world.hub.kiosk[1] + 15, 2, 2, P.red); // "you are here"
    }

    // Butterflies over the flowers by day.
    function butterflies(now, sky) {
      if (sky.lamps > 0.3 || !world.blooms.length) return;
      const many = { spring: 4, summer: 3, autumn: 1, winter: 0 }[world.season] ?? 3;
      for (let i = 0; i < Math.min(many, world.blooms.length); i += 1) {
        const [bx, by] = world.blooms[(i * 7) % world.blooms.length];
        const x = Math.round(bx + Math.sin(now / 1300 + i * 2) * 10);
        const y = Math.round(by - 6 + Math.cos(now / 1700 + i) * 5);
        const c = P.flower[1 + (i % 4)];
        R(x, y, 1, 1, '#2b2119');
        if (Math.floor(now / 140 + i) % 2) { R(x - 1, y - 1, 1, 1, c); R(x + 1, y - 1, 1, 1, c); } else { R(x - 1, y, 1, 1, c); R(x + 1, y, 1, 1, c); }
      }
    }
    // The shadows of clouds drifting over, by day.
    // How many there are changes by the hour (cloudsIn), fading from one hour's to the next's
    // over its first ten minutes.
    function clouds(now, sky) {
      const a = 0.07 * (1 - Math.min(1, sky.lamps * 2));
      if (a < 0.01) return;
      const d = new Date();
      const into = Math.min(1, (d.getMinutes() + d.getSeconds() / 60) / 10);
      const n = cloudsIn(d.getHours() - 1) + (cloudsIn(d.getHours()) - cloudsIn(d.getHours() - 1)) * into;
      const span = world.aw + 140;
      for (let i = 0; i < 4; i += 1) {
        const k = Math.max(0, Math.min(1, n - i));
        if (!k) continue;
        const cx = (((now / 1000) * (3 + (i % 2)) + i * span * 0.55) % span) - 70;
        const cy = world.ah * (0.18 + ((i * 0.43) % 0.78));
        g.fillStyle = `rgba(10,25,30,${(a * k).toFixed(3)})`;
        for (const [dx, dy, rx, ry] of [[0, 0, 44, 18], [30, 8, 26, 12], [-28, 6, 24, 10]]) {
          for (let j = -ry; j <= ry; j += 1) { const w = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.5)) ** 2)); g.fillRect(Math.round(cx + dx - w), Math.round(cy + dy + j), w * 2 + 1, 1); }
        }
      }
    }
    // The time of day over everything, then lamps and the fire glowing through it, and fireflies.
    function light(now, sky) {
      if (sky.alpha > 0.005) {
        g.globalCompositeOperation = 'multiply';
        g.globalAlpha = sky.alpha;
        g.fillStyle = `rgb(${sky.tint.join(',')})`;
        g.fillRect(0, 0, world.aw, world.ah);
        g.globalAlpha = 1;
      }
      if (sky.glow) {
        g.globalCompositeOperation = 'overlay';
        g.globalAlpha = sky.glow;
        g.fillStyle = '#ff9a2e';
        g.fillRect(0, 0, world.aw, world.ah);
        g.globalAlpha = 1;
      }
      if (sky.lamps > 0.02) {
        g.globalCompositeOperation = 'lighter';
        const glow = (x, y, r, [cr, cg, cb], a) => {
          const grd = g.createRadialGradient(x, y, 0, x, y, r);
          grd.addColorStop(0, `rgba(${cr},${cg},${cb},${a.toFixed(3)})`);
          grd.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
          g.fillStyle = grd;
          g.fillRect(x - r, y - r, r * 2, r * 2);
        };
        for (const [x, y, r, c, flicker] of world.lights) {
          const rr = flicker ? r * (0.93 + 0.05 * Math.sin(now / 130) + 0.03 * Math.sin(now / 47)) : r;
          glow(x, y, rr, c, 0.4 * sky.lamps);
        }
        for (const [x, y, r, c, a] of xmasGlow) glow(x, y, r, c, a * sky.lamps);
        world.glades.forEach((_, i) => {
          // One caught flies up and away, bright, and is back a while later.
          const got = caught.get(i);
          if (got && now - got.at > FIREFLY_AWAY) caught.delete(i);
          let pos = null;
          let a = 0.5;
          if (caught.has(i)) {
            const age = (now - got.at) / 1400;
            if (age >= 1) return;
            pos = [got.x + Math.sin(age * 9) * 2 + age * 8, got.y - age * 30];
            a = 1 - age * 0.7;
          } else pos = fireflyAt(i, now);
          if (!pos) return;
          const [x, y] = pos;
          glow(x, y, a > 0.5 ? 6 : 4, [220, 255, 150], a * sky.lamps);
          g.globalCompositeOperation = 'source-over';
          R(x, y, 1, 1, `rgba(240,255,190,${Math.min(1, 0.3 + sky.lamps).toFixed(2)})`);
          g.globalCompositeOperation = 'lighter';
        });
      }
      g.globalCompositeOperation = 'source-over';
    }

    function walker(w, now, t) {
      const f = t + w.look.phase;
      const moving = w.legs.length > 0 && !(w.pause > now);
      // Carried: lifted off the ground, facing you, legs kicking.
      const bowing = w.bowAt && now >= w.bowAt && now - w.bowAt < 800;
      const dir = w.held ? 'down' : bowing ? 'down' : (moving || w.pause > now ? w.dir : w.facing) || 'down';
      const legs = w.held ? (Math.floor(now / 110) % 2 ? 'a' : 'b') : moving ? (Math.floor(now / 170) % 2 ? 'a' : 'b') : w.sit && !w.legs.length ? 'sit' : 'stand';
      const spot = w.legs.length || w.held || w.asking ? null : w.spot;
      const shut = spot === 'rest' || (!moving && f % 40 < 2);
      const img = w.run ? wandererSprite(w.id, w.look, dir, legs, shut) : walkerSprite(w.id, w.look, dir, legs, shut);
      const fx = Math.round(w.x);
      const fy = Math.round(w.y);
      const x0 = fx - (w.run ? W_FOOT_X : FOOT_X);
      const breathe = !moving && legs === 'stand' && f % 32 < 3 ? 1 : 0;
      const bow = bowing && now - w.bowAt > 150 && now - w.bowAt < 650 ? 1 : 0;
      const y0 = fy - (w.run ? W_FOOT_Y : FOOT_Y) + (moving && legs === 'a' ? -1 : 0) + (legs === 'sit' ? 1 : 0) + breathe - (w.held ? 4 : 0) + bow;
      const top = y0 + (w.run ? W_LIFT : 0); // where a walker's head would start: what's drawn on them goes from here
      w.box = [x0, y0, img.width, img.height];
      // Coming out of the woods, or going back in: faint among the trees.
      // Left in the woods: dim among the trees.
      const fade = Math.min(w.lost ? 0.6 : 1, w.woods ? Math.min(1, Math.hypot(w.x - w.woods[0], w.y - w.woods[1]) / (w.fadeLen || 14)) : 1);
      if (fade < 1) g.globalAlpha = Math.max(0.05, fade);
      footShadow(fx + 0.5, fy - 1, 9);
      if (w.p?.current && !w.leaving) { R(fx - 6, fy - 1, 13, 1, '#d9a26b'); R(fx - 5, fy + 1, 11, 1, '#d9a26b'); R(fx - 7, fy, 1, 1, '#d9a26b'); R(fx + 7, fy, 1, 1, '#d9a26b'); }
      if (spot === 'pond' && !w.aside) rod(fx, fy, dir, f);
      g.drawImage(img, x0, y0);
      g.globalAlpha = 1;
      if (w.bye > now || bowing) { wave(w, fx, top, f); return; } // goodbye at the door; a bow
      if (w.stretch && now - w.stretch < 1300 && !moving && !w.held) {
        // Arms up, a stretch, and back down.
        const wig = Math.floor((now - w.stretch) / 220) % 2;
        for (const x of [fx - 6, fx + 5]) { R(x, top + 2 + wig, 1, 7 - wig, w.look.shirt); R(x, top + wig, 1, 2, w.look.skin); }
      }
      if (w.hello > now) {
        const speaking = w.chat && now >= w.chat.from && now < w.chat.to;
        if (now - (w.helloAt || 0) < 700) { wave(w, fx, top, f); glyph(GLYPH.hi, fx - 2, y0 - 7, '#f4f1ea'); } else if (speaking && f % 10 < 3) wave(w, fx, top, f);
        return;
      }
      if (spot) act(w, spot, fx, top, dir, f, y0);
      else if (w.p && !w.leaving && poseOf(w.p) === 'waiting') bubble(fx, y0 + 1, '#e3a008', 'bang'); // on the way to the gate
    }

    // A bag on the grass: it drops, puffs a little dust, and glints now and then to be noticed.
    function drawBag(b, now) {
      const img = bagSprite(b.p?.run === 'failed');
      const age = b.at ? now - b.at : Infinity;
      const x = Math.round(b.x - 4);
      const y = Math.round(b.y - img.height + 1) - (age < 260 ? Math.round((1 - age / 260) * 5) : 0);
      footShadow(b.x + 0.5, b.y, 7, 1);
      g.drawImage(img, x, y);
      if (age >= 260 && age < 700) {
        const r = 4 + (age - 260) / 110;
        R(b.x - r, b.y - 1, 1, 1, 'rgba(225,215,190,0.7)'); R(b.x + r, b.y - 1, 1, 1, 'rgba(225,215,190,0.7)');
      }
      const tw = (now + (hash(String(b.p?.id)) % 3200)) % 3600;
      if (tw < 300) {
        R(b.x + 3, y - 2, 1, 1, '#fff6d8');
        if (tw > 90 && tw < 210) { R(b.x + 2, y - 2, 3, 1, '#fff6d8'); R(b.x + 3, y - 3, 1, 3, '#fff6d8'); }
      }
      b.box = [b.x - 6, y - 4, 13, img.height + 5];
    }
    function wave(w, fx, y0, f) {
      const up = f % 4 < 2;
      R(fx + 5, y0 + 7 + (up ? 0 : 1), 2, 4, w.look.shirt);
      R(fx + (up ? 5 : 6), y0 + 4 + (up ? 0 : 1), 2, 3, w.look.skin);
    }

    // The rod over the water, and the float bobbing on it.
    function rod(fx, fy, dir, f) {
      const col = '#6b4a2e';
      if (dir === 'down') {
        for (let i = 0; i < 8; i += 1) R(fx + 4, fy - 9 + i, 1, 1, col);
        const by = fy + 4 + (f % 10 < 5 ? 0 : 1);
        R(fx + 4, fy - 1, 1, by - fy + 1, 'rgba(230,230,230,0.5)');
        R(fx + 3, by, 3, 2, '#e8e3d8'); R(fx + 4, by, 1, 1, P.red);
        ripple(fx + 4, by + 1, f);
        return;
      }
      const s = dir === 'left' ? -1 : 1;
      for (let i = 0; i < 9; i += 1) R(fx + s * (3 + i), fy - 7 - Math.floor(i / 2), 1, 1, col);
      const tipx = fx + s * 12;
      const by = fy - 2 + (f % 10 < 5 ? 0 : 1);
      R(tipx, fy - 11, 1, by - (fy - 11), 'rgba(230,230,230,0.5)');
      R(tipx - 1, by, 3, 2, '#e8e3d8'); R(tipx, by, 1, 1, P.red);
      ripple(tipx, by + 1, f);
    }
    function ripple(x, y, f) {
      const ph = (f % 20) / 20;
      const r = 2 + ph * 5;
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        R(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.45, 1, 1, `rgba(200,240,235,${(0.55 * (1 - ph)).toFixed(2)})`);
      }
    }

    // What each spot has them do, drawn over the walker.
    function act(w, spot, fx, y0, dir, f, spriteTop = y0) {
      const look = w.look;
      if (spot === 'gate') bubble(fx, spriteTop + 1 - (f % 8 < 4 ? 0 : 1), '#e3a008', 'bang');
      else if (spot === 'drop') { if (w.leaveAt && f % 6 < 3) R(fx + 4, y0 + 9, 2, 2, look.skin); } // setting the bag down
      else if (spot === 'lounge') {
        if (w.p && poseOf(w.p) === 'done') { if (f % 40 < 10) wave(w, fx, y0, f); bubble(fx, y0 + 1, '#58a6ff', 'check'); } else {
          R(fx + 3, y0 + 10, 3, 3, '#e8e3d8'); R(fx + 6, y0 + 11, 1, 1, '#e8e3d8'); R(fx + 2, y0 + 12, 2, 2, look.skin); // a mug
          if (f % 12 < 8) { R(fx + 4, y0 + 7 - ((f % 12) >> 2), 1, 2, 'rgba(220,225,232,0.7)'); }
        }
      } else if (spot === 'board') {
        if (f % 12 < 6) { R(fx + 3, y0 + 5, 2, 5, look.shirt); R(fx + 3, y0 + 3, 2, 2, look.skin); }
      } else if (spot === 'rock') {
        if (dir === 'down' && w.sit) {
          R(fx - 3, y0 + 13, 7, 4, '#e8e3d8'); R(fx - 3, y0 + 13, 7, 1, P.red);
          R(fx - 2 + (f % 5), y0 + 15, 1, 1, '#4a4a55');
          R(fx - 1 + (f % 5), y0 + 13, 2, 2, look.skin);
        }
      } else if (spot === 'fire') {
        if (f % 16 < 8) {
          const s = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
          if (s) for (let i = 0; i < 5; i += 1) R(fx + s * (4 + i), y0 + 11 + Math.floor(i / 2), 1, 1, '#6b4a2e');
        }
      } else if (spot === 'rest') {
        if (f % 32 < 20) glyph(GLYPH.z, fx + 4, y0 - 2 - ((f % 32) >> 2), '#c7cfda');
      } else if (spot === 'ring' && !(w.p?.subagents > 0 || w.p?.bgAgents > 0)) {
        for (let i = 0; i < 3; i += 1) if (i <= (f % 8) / 2) R(fx + 4 + i * 2, y0 - i * 2, 1 + (i > 1 ? 1 : 0), 1 + (i > 1 ? 1 : 0), '#c7cfda');
      }
    }

    // A pet for each subagent out, trotting behind along the way the walker came.
    function pets(w, now) {
      const n = Math.min(3, (w.p?.subagents || 0) + (w.p?.bgAgents || 0));
      if (!n) return [];
      const out = [];
      for (let i = 0; i < n; i += 1) {
        const back = 12 + i * 10;
        let pos = null;
        let acc = 0;
        for (let j = 1; j < w.trail.length; j += 1) {
          acc += Math.hypot(w.trail[j][0] - w.trail[j - 1][0], w.trail[j][1] - w.trail[j - 1][1]);
          if (acc >= back) { pos = w.trail[j]; break; }
        }
        if (!pos) pos = [w.x - 10 - i * 8, w.y + 2];
        const prev = w.pets[i] || { 0: pos[0], 1: pos[1] };
        const moving = Math.hypot(pos[0] - prev[0], pos[1] - prev[1]) > 0.2;
        const left = moving ? pos[0] < prev[0] - 0.1 || (Math.abs(pos[0] - prev[0]) <= 0.1 && (w.pets[i]?.left ?? false)) : (w.pets[i]?.left ?? pos[0] > w.x);
        w.pets[i] = { 0: pos[0], 1: pos[1], left };
        out.push({ x: pos[0], y: pos[1], left, moving, kind: (w.look.phase + i) % 3 === 2 ? 'cat' : 'dog', color: FUR[(w.look.fur + i * 2) % FUR.length], id: `${w.id}:${i}`, now });
      }
      return out;
    }
    function drawPet(pet) {
      const legs = pet.moving ? (Math.floor(pet.now / 110) % 2 ? 'a' : 'b') : 'stand';
      const img = petSprite(pet.id, pet.kind, pet.color, legs, pet.left);
      const x = Math.round(pet.x - img.width / 2);
      const y = Math.round(pet.y - img.height + 1);
      footShadow(x + img.width / 2, y + img.height - 1, img.width - 4, 1);
      g.drawImage(img, x, y);
    }

    const GLYPH = {
      bang: ['1', '1', '1', '0', '1'],
      check: ['000001', '000011', '100110', '111100', '011000'],
      z: ['111', '001', '010', '100', '111'],
      hi: ['10001', '10000', '11101', '10101', '10101'],
      plus: ['00100', '00100', '11111', '00100', '00100'],
      play: ['1000', '1100', '1110', '1100', '1000'],
    };
    // Who a carried note would go to: a dotted ring at their feet.
    function ringAt(x, y, now) {
      const turn = Math.floor(now / 160);
      for (let i = 0; i < 16; i += 1) {
        if ((i + turn) % 4 > 1) continue;
        const a = (i / 16) * 2 * Math.PI;
        R(x + Math.cos(a) * 8, y + Math.sin(a) * 3.5, 1, 1, '#f6e7c8');
      }
    }

    // --- the notice boards: a camp's open to-dos, pinned up ---
    function drawBoard(c, now) {
      const b = c.board;
      g.drawImage(boardSprite(), b.x - 2, b.y - 2);
      for (const s of slotsOf(c)) {
        const [nx, ny] = noteXY(b, s.i);
        if (s.more) { drawPile(nx, ny); continue; }
        if (held?.t.id === s.t.id || flying?.t.id === s.t.id) continue; // the one carried is drawn with the pointer
        drawNote(nx, ny, s.t, now);
      }
    }
    // A note: paper, a line of writing, a pin (blue when it starts on its own, yellow when its
    // reminder is due) and, while a session or a run is on it, a tab in that walker's colours. Its
    // corner lifts when a gust goes by; a due one flutters.
    function drawNote(nx, ny, t, now) {
      const lift = gust(nx, now) > 0.55 || (t.due && Math.floor(now / 250) % 4 === 0) ? 1 : 0;
      const paper = t.due ? '#f6dfa6' : P.paper;
      R(nx, ny, NOTE, NOTE - 1, paper);
      R(nx + lift, ny + NOTE - 1, NOTE, 1, shade(paper, 0.82));
      R(nx + 1, ny + 2, 2, 1, P.ink);
      R(nx + 1, ny, 2, 1, t.due ? '#e3a008' : t.starts ? '#58a6ff' : P.red);
      const who = t.takenBy?.[0];
      if (who) R(nx + NOTE - 1, ny + 1, 1, 2, (walkers.get(who)?.look || looksOf(who)).shirt);
    }
    function drawPile(nx, ny) {
      R(nx + 1, ny + 1, NOTE - 1, NOTE - 1, shade(P.paper, 0.7));
      R(nx, ny, NOTE - 1, NOTE - 1, shade(P.paper, 0.86));
      R(nx - 1, ny - 1 + 1, NOTE - 1, NOTE - 1, P.paper);
      R(nx, ny + 1, 1, 1, P.red);
    }
    // Carried: a bigger sheet under the pointer, swinging a little.
    function drawHeld(now) {
      const { t, ax, ay } = held;
      const sway = Math.sin(now / 180) > 0.4 ? 1 : 0;
      const x = Math.round(ax) - 3;
      const y = Math.round(ay) - 2;
      R(x + 2, y + 11, 6, 1, 'rgba(0,0,0,0.25)');
      R(x - 1 + sway, y - 1, 9, 10, OUTLINE);
      R(x + sway, y, 7, 8, t.due ? '#f6dfa6' : P.paper);
      R(x + sway, y + 7, 7, 1, shade(P.paper, 0.82));
      for (const j of [3, 5]) R(x + 1 + sway, y + j, j === 5 ? 3 : 5, 1, P.ink);
      R(x + 3 + sway, y, 1, 2, t.due ? '#e3a008' : t.starts ? '#58a6ff' : P.red);
    }
    // Let go where it does nothing (or handed over): back to its slot on the board, quickly.
    function flyBack(now) {
      const f = Math.min(1, (now - flying.at) / 260);
      const c = clearing(homeOfTodo(flying.t));
      const s = c && slotsOf(c).find(x => x.t?.id === flying.t.id);
      if (!s && flying.since && now - flying.since < 2000) { flying.at = now; return; } // not back on its board yet
      if (!s || f >= 1) { flying = null; return; }
      const [tx, ty] = noteXY(c.board, s.i);
      const e = 1 - (1 - f) ** 2;
      drawNote(Math.round(flying.from[0] - 2 + (tx - flying.from[0] + 2) * e), Math.round(flying.from[1] - 2 + (ty - flying.from[1] + 2) * e - Math.sin(f * Math.PI) * 6), flying.t, now);
    }

    // --- poking the scenery ---
    // The fire: it flares up and throws sparks.
    function pokeFire(now) {
      flare = now + 1400;
      play('crackle');
      const [fx, fy] = world.hub.fire;
      for (let i = 0; i < 12; i += 1) {
        bits.push({ kind: 'spark', x: world.hx + fx + (Math.random() * 4 - 2), y: world.hy + fy - 4, vx: Math.random() * 16 - 8, vy: -(16 + Math.random() * 22), at: now + i * 40, life: 700 + Math.random() * 700 });
      }
    }
    // The pond: a stone skips from where you clicked, ring after ring, and sinks; now and then a
    // fish jumps after it.
    function pokePond(ax, ay, now) {
      const [px, py, prx, pry] = world.pond;
      const inWater = (x, y, m = 0.8) => ((x - px) / prx) ** 2 + ((y - py) / pry) ** 2 <= m;
      let [x, y] = [ax, ay];
      if (!inWater(x, y)) { const k = Math.sqrt(0.8 / (((x - px) / prx) ** 2 + ((y - py) / pry) ** 2)); x = px + (x - px) * k; y = py + (y - py) * k; }
      const dir = Math.abs(x - px) < 3 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(px - x);
      const drift = Math.random() * 0.6 - 0.3;
      const hops = [[x, y]];
      let t = now;
      const times = [t];
      for (const step of [8, 6, 4, 3, 2]) {
        const [lx, ly] = hops[hops.length - 1];
        const next = [lx + dir * step, ly + drift * step];
        if (!inWater(...next, 0.85)) break;
        hops.push(next);
        t += 90 + step * 22;
        times.push(t);
      }
      bits.push({ kind: 'skip', hops, times, at: now, life: t - now + 120 });
      times.forEach((tm, i) => play(i === times.length - 1 ? 'plop' : 'plip', (tm - now) / 1000));
      hops.forEach((p, i) => bits.push({ kind: 'ring', x: p[0], y: p[1], at: times[i], life: i === hops.length - 1 ? 1100 : 750, big: i === hops.length - 1 }));
      if (Math.random() < 0.4) {
        const a = Math.random() * Math.PI * 2;
        const fx = px + Math.cos(a) * prx * 0.45;
        const fy = py + Math.sin(a) * pry * 0.4;
        const fdir = fx < px ? 1 : -1;
        const at = t + 500 + Math.random() * 700;
        bits.push({ kind: 'fish', x: fx, y: fy, dir: fdir, at, life: 560 });
        play('plop', (at + 560 - now) / 1000);
        bits.push({ kind: 'ring', x: fx, y: fy, at, life: 700 }, { kind: 'ring', x: fx + fdir * 7, y: fy, at: at + 560, life: 800 });
      }
    }
    // A tree: it shakes, a few leaves come off, and now and then a bird flies out of it.
    function pokeTree(f, now) {
      f.shook = now;
      busyUntil = now + 700;
      play('rustle');
      const col = f.type === 'pine' ? P.pineL : f.type === 'bush' ? P.tuft : null;
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i += 1) {
        bits.push({
          kind: 'leaf', x: f.x - 7 + Math.random() * 14, y: f.y + f.oy + 4 + Math.random() * (f.h - 10), ph: Math.random() * 6,
          color: col || (Math.random() < 0.3 ? '#d6a548' : P.treeL), at: now + i * 90, life: 1800 + Math.random() * 900, drift: Math.random() * 8 - 4,
        });
      }
      if (f.type !== 'bush' && Math.random() < 0.35) {
        const s = Math.random() < 0.5 ? -1 : 1;
        bits.push({ kind: 'bird', x: f.x, y: f.y + f.oy + 4, vx: s * (24 + Math.random() * 12), vy: -(14 + Math.random() * 10), at: now + 120, life: 4000 });
        play('chirp', 0.15);
      }
    }
    // A firefly, at night: caught, it lights up and flies off.
    const FIREFLY_AWAY = 40000;
    function fireflyAt(i, now) {
      const [gx, gy, ph, sp] = world.glades[i];
      const tt = (now / 1000) * sp;
      if (Math.sin(tt * 2.1 + ph * 3) < 0.1) return null;
      return [gx + Math.sin(tt * 0.7 + ph) * 9, gy + Math.cos(tt * 0.5 + ph * 1.3) * 6 - 4];
    }
    function catchFirefly(ax, ay, now) {
      if (daylight(hourNow()).lamps < 0.3) return false;
      for (let i = 0; i < world.glades.length; i += 1) {
        if (caught.has(i)) continue;
        const pos = fireflyAt(i, now);
        if (pos && Math.hypot(pos[0] - ax, pos[1] - ay) < 6) { caught.set(i, { at: now, x: pos[0], y: pos[1] }); busyUntil = now + 1500; play('tink'); return true; }
      }
      return false;
    }
    // On the water, under everyone: the rings, the stone between hops, the fish.
    function water(now) {
      for (let i = bits.length - 1; i >= 0; i -= 1) {
        const b = bits[i];
        if (now > b.at + b.life) { bits.splice(i, 1); continue; }
        if (now < b.at) continue;
        const f = (now - b.at) / b.life;
        if (b.kind === 'ring') {
          const r = 1.5 + f * (b.big ? 7 : 5);
          const n = 8 + Math.round(r * 2);
          for (let k = 0; k < n; k += 1) {
            const a = (k / n) * Math.PI * 2;
            R(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r * 0.45, 1, 1, `rgba(200,240,235,${(0.7 * (1 - f)).toFixed(2)})`);
          }
        } else if (b.kind === 'skip') {
          const k = b.times.findIndex((tm, j) => j + 1 < b.times.length && now >= tm && now < b.times[j + 1]);
          if (k < 0) continue;
          const s = (now - b.times[k]) / (b.times[k + 1] - b.times[k]);
          const [x0, y0] = b.hops[k];
          const [x1, y1] = b.hops[k + 1];
          const lift = Math.sin(s * Math.PI) * (2 + (b.hops.length - k));
          R(x0 + (x1 - x0) * s, y0 + (y1 - y0) * s - lift, 1, 1, '#4a4f55');
        } else if (b.kind === 'fish') {
          const x = b.x + b.dir * 7 * f;
          const y = b.y - Math.sin(f * Math.PI) * 6;
          const c = '#e8963a';
          R(x, y, 2, 1, c); R(x - b.dir, y + (f < 0.5 ? 1 : -1), 1, 1, shade(c, 0.8)); R(x + b.dir * 2, y, 1, 1, '#1b1b22');
        }
      }
    }
    // In the air, over everyone: sparks, leaves, a bird.
    function air(now) {
      for (const b of bits) {
        if (now < b.at || now > b.at + b.life) continue;
        const s = (now - b.at) / 1000;
        const f = (now - b.at) / b.life;
        if (b.kind === 'spark') {
          R(b.x + b.vx * s, b.y + b.vy * s - 6 * s * s, 1, 1, P.fire[f < 0.3 ? 0 : f < 0.7 ? 1 : 2]);
        } else if (b.kind === 'glint') {
          const c = f < 0.5 ? '#fff6d0' : '#f2c84b';
          R(b.x, b.y, 1, 1, c);
          if (f > 0.2 && f < 0.7) { R(b.x - 1, b.y, 1, 1, c); R(b.x + 1, b.y, 1, 1, c); R(b.x, b.y - 1, 1, 1, c); R(b.x, b.y + 1, 1, 1, c); }
        } else if (b.kind === 'leaf') {
          const x = b.x + b.drift * s + Math.sin(s * 5 + b.ph) * 2;
          const y = b.y + 12 * s;
          if (Math.floor(now / 160 + b.ph) % 2) R(x, y, 2, 1, b.color); else R(x, y, 1, 1, b.color);
        } else if (b.kind === 'bird') {
          const x = b.x + b.vx * s;
          const y = b.y + b.vy * s - 4 * s * s;
          const c = '#2b2620';
          R(x, y, 1, 1, c);
          if (Math.floor(now / 110) % 2) { R(x - 1, y - 1, 1, 1, c); R(x + 1, y - 1, 1, 1, c); R(x - 2, y - 1, 1, 1, c); R(x + 2, y - 1, 1, 1, c); } else { R(x - 2, y, 2, 1, c); R(x + 1, y, 2, 1, c); }
        }
      }
    }
    // Where a carried walker would go: a dotted ring round the clearing, its dots creeping round.
    function ring(c, now) {
      const rx = c.rx + 3;
      const ry = c.ry + 3;
      const n = Math.max(24, Math.round((rx + ry) * 1.6));
      const turn = Math.floor(now / 160);
      for (let i = 0; i < n; i += 1) {
        if ((i + turn) % 4 > 1) continue;
        const a = (i / n) * 2 * Math.PI;
        R(c.cx + Math.cos(a) * rx, c.cy + Math.sin(a) * ry, 1, 1, '#f6e7c8');
      }
    }
    function glyph(rows, x, y, color) { rows.forEach((r, j) => [...r].forEach((c, i) => { if (c === '1') R(x + i, y + j, 1, 1, color); })); }
    function bubble(cx, bottom, color, kind) {
      const rows = GLYPH[kind];
      const w = rows[0].length + 4;
      const h = rows.length + 3;
      const x = cx - Math.floor(w / 2);
      const y = bottom - h - 1;
      R(x + 1, y, w - 2, h, color); R(x, y + 1, w, h - 2, color); R(x + 1, y + 1, w - 2, h - 2, '#f4f1ea');
      R(cx, y + h, 1, 1, color);
      glyph(rows, x + 2, y + 1.5, color);
    }

    // --- on top, at screen resolution: trail names and the name of what's open ---
    function overlay() {
      const { css } = geo;
      ctx.setTransform(geo.dpr, 0, 0, geo.dpr, 0, 0);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      for (const c of world.clearings) {
        const size = Math.max(10, Math.min(14, Math.floor(c.sign.h * css * 0.66)));
        ctx.font = `600 ${size}px ${MAP_FONT}`;
        ctx.fillStyle = c.key === hoverSign ? '#fffaf0' : '#f6e7c8';
        ctx.fillText(fit(c.title, c.sign.w * css - 8), (c.sign.x + c.sign.w / 2) * css, (c.sign.y + c.sign.h / 2) * css + 0.5);
      }
      const cur = [...walkers.values()].find(w => w.p?.current && w.box && !w.unplaced && !w.leaving);
      if (cur) nameTag(cur, '#d9a26b');
      const now = performance.now();
      for (const w of walkers.values()) {
        // Said where they stand: someone who has set off since says nothing more.
        if (w.chat && w.box && !w.unplaced && now >= w.chat.from && now < w.chat.to && (!w.legs.length || w.hello > now)) speech(w, w.chat.text);
        else if (w.grumble && w.box && now < w.grumble.to) speech(w, w.grumble.text);
      }
      for (const c of critters) if (c.kind === 'owl' && c.state === 'hoot' && c.box) speech({ box: c.box, chat: null, legs: [0], spot: null }, 'Hoo! Hoo!');
      if (!people.length) {
        ctx.font = `500 12px ${MAP_FONT}`;
        const text = 'Nobody’s out yet. Click a tent to start a session on its trail.';
        ctx.fillStyle = 'rgba(14,17,22,0.78)';
        const tw = Math.min(geo.W - 16, ctx.measureText(text).width + 20);
        const y = (world.hy + world.hub.lounge[1] + 24) * css;
        ctx.fillRect(geo.W / 2 - tw / 2, y - 14, tw, 28);
        ctx.fillStyle = '#c7cfda';
        ctx.fillText(fit(text, tw - 16), geo.W / 2, y);
      }
      ctx.textAlign = 'start';
    }
    // What someone says when they stop to chat: a few words in a bubble over their head.
    function speech(w, text) {
      const { css } = geo;
      ctx.font = `500 12px ${MAP_FONT}`;
      const line = fit(text, 180);
      const tw = Math.round(ctx.measureText(line).width) + 14;
      const hx = (w.box[0] + w.box[2] / 2) * css;
      const cx = Math.min(Math.max(hx, tw / 2 + 4), geo.W - tw / 2 - 4);
      // Over their head; under their feet when the one they're talking to stands above them.
      const other = w.chat && walkers.get(w.chat.with);
      const below = (other && other.y < w.y - 3) || w.box[1] * css < 28;
      // Over the ! at the gate and the tick on the deck, not on them.
      const marked = !w.legs.length && (w.spot === 'gate' || (w.spot === 'lounge' && w.p && poseOf(w.p) === 'done'));
      const top = below ? Math.min(geo.H - 21, (w.box[1] + w.box[3]) * css + 6) : Math.max(4, (w.box[1] - (marked ? 10 : 0)) * css - 24);
      const tip = below ? [top + 1, top - 4] : [top + 16, top + 21]; // the tail's base and point
      ctx.fillStyle = 'rgba(21,18,28,0.9)';
      ctx.beginPath(); ctx.roundRect(cx - tw / 2 - 1, top - 1, tw + 2, 19, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(hx - 4, tip[0]); ctx.lineTo(hx + 4, tip[0]); ctx.lineTo(hx, tip[1] + (below ? -1 : 1)); ctx.fill();
      ctx.fillStyle = '#f6efdf';
      ctx.beginPath(); ctx.roundRect(cx - tw / 2, top, tw, 17, 6); ctx.fill();
      ctx.beginPath(); ctx.moveTo(hx - 3, tip[0]); ctx.lineTo(hx + 3, tip[0]); ctx.lineTo(hx, tip[1]); ctx.fill();
      ctx.fillStyle = '#2b2620';
      ctx.fillText(line, cx, top + 9);
    }
    function nameTag(w, color) {
      const { css } = geo;
      ctx.font = `600 12px ${MAP_FONT}`;
      const text = fit(w.p.title || 'Untitled session', 150);
      const tw = ctx.measureText(text).width + 12;
      const cx = Math.min(Math.max((w.box[0] + w.box[2] / 2) * css, tw / 2 + 4), geo.W - tw / 2 - 4);
      const cy = Math.min((w.box[1] + w.box[3]) * css + 9, geo.H - 10);
      ctx.fillStyle = 'rgba(14,17,22,0.82)';
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2, cy - 8, tw, 16, 5);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.fillText(text, cx, cy + 0.5);
    }
    function fit(text, max) {
      if (ctx.measureText(text).width <= max) return text;
      let s = text;
      while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
      return `${s}…`;
    }

    // The strip: a column of heads, each with its dot.
    const DOT = { working: '#3fb950', waiting: '#e3a008', idle: '#58a6ff', bg: '#a371f7' };
    function drawStrip(now) {
      const t = Math.floor(now / 125);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      const { k, dpr } = geo;
      stripPeople().forEach((p, i) => {
        const run = p.kind === 'run';
        const look = run ? wandererLooks(p.id) : looksOf(p.id);
        const f = t + look.phase;
        const shut = poseOf(p) === 'rest' || f % 40 < 2;
        const img = run ? wandererSprite(p.id, look, 'down', 'stand', shut) : walkerSprite(p.id, look, 'down', 'stand', shut);
        const y = (6 + i * (HEAD_H * 2 + 8)) * dpr;
        const x = Math.round((geo.W * dpr - img.width * k) / 2);
        if (p.current) { ctx.fillStyle = '#232b3b'; ctx.fillRect(2 * dpr, y - 2 * dpr, (geo.W - 4) * dpr, (HEAD_H * 2 + 4) * dpr); }
        const from = run ? W_LIFT : 0; // the same head and shoulders, under the bedroll
        ctx.drawImage(img, 0, from, img.width, 13, x, y, img.width * k, 13 * k); // head and shoulders
        const dot = DOT[p.dot];
        if (dot && (p.dot !== 'waiting' || f % 8 < 5)) {
          const cx = x + (run ? 14 : 12) * k;
          const cy = y + 11 * k;
          ctx.fillStyle = '#0e1116';
          ctx.beginPath(); ctx.arc(cx, cy, 3 * k, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = dot;
          ctx.beginPath(); ctx.arc(cx, cy, 2 * k, 0, Math.PI * 2); ctx.fill();
        }
      });
    }

    let last = 0;
    function draw(now) {
      if (!host.isConnected || !host.offsetParent) { stop(); return; }
      if (dirty || !geo) { dirty = false; if (!size(now)) return; }
      if (mode === 'strip') { drawStrip(now); return; }
      if (!world) return;
      const dt = last ? Math.min(100, now - last) : 0;
      last = now;
      step(now, dt);
      g.imageSmoothingEnabled = false;
      drawMap(now);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(art, 0, 0, geo.aw * geo.k, geo.ah * geo.k);
      const cw = canvas.width; const ch = canvas.height;
      const vg = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.32, cw / 2, ch / 2, Math.max(cw, ch) * 0.72);
      vg.addColorStop(0, 'rgba(6,10,14,0)');
      vg.addColorStop(1, 'rgba(6,10,14,0.4)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, cw, ch);
      overlay();
      if (asking) placeAsk();
    }
    // A timer, not every display frame: it's on screen all day. Smooth while anyone walks,
    // 8 frames a second otherwise.
    let failed = false;
    function safely(fn) {
      try { fn(); } catch (e) { if (!failed) { failed = true; console.error('[journey]', e); } }
    }
    function loop() {
      const now = performance.now();
      safely(() => draw(now));
      const moving = mode === 'map' && (drag || held || flying || bits.length || now < busyUntil || dog.legs.length || burns.some(b => now - b.at < 1100)
        || critters.some(c => c.kind === 'flyer' || c.kind === 'star' || c.state === 'fly' || c.hop || c.legs?.length || c.state === 'flee')
        || [...walkers.values()].some(w => w.legs?.length && !(w.pause > now)));
      timer = setTimeout(loop, moving ? 33 : 125);
    }
    // Back on screen after a while away: everyone is already where they were going.
    let hiddenAt = 0;
    function start() {
      if (timer) return;
      if (hiddenAt && world && performance.now() - hiddenAt > 2000) {
        for (const w of walkers.values()) {
          if (!w.legs?.length) continue;
          [w.x, w.y] = w.goal || [w.x, w.y];
          for (const leg of w.legs) if (leg.node != null) w.node = leg.node;
          w.legs = [];
          w.arrived = performance.now() - MIN_DWELL;
        }
      }
      last = 0;
      timer = setTimeout(loop, 0);
    }
    function stop() { if (timer) hiddenAt = performance.now(); clearTimeout(timer); timer = 0; }

    // --- pointer: who's under it, a card about them, a click opens them ---
    const tentBox = c => [c.tent.x - 2, c.tent.y - 4, c.tent.w + 4, c.tent.h + 6];
    const signBox = c => [c.sign.x - 1, c.sign.y - 1, c.sign.w + 2, c.sign.h + 6];
    function at(e) {
      if (!geo) return null;
      const r = canvas.getBoundingClientRect();
      if (mode === 'strip') {
        const i = Math.floor((e.clientY - r.top - 4) / (HEAD_H * 2 + 8));
        return stripPeople()[i] || null;
      }
      const ax = (e.clientX - r.left) / geo.css;
      const ay = (e.clientY - r.top) / geo.css;
      const inside = box => box && ax >= box[0] && ax < box[0] + box[2] && ay >= box[1] && ay < box[1] + box[3];
      const now = performance.now();
      dialHover = Boolean(world && inside(dialBox()));
      if (dialHover) return dialCard();
      timeHover = Boolean(world && inside(timeBox()));
      if (timeHover) return timeCard();
      if (world && dog.placed && inside(dog.box)) return dogCard(now);
      const hit = [...walkers.values()].filter(w => !w.unplaced && inside(w.box)).sort((a, b) => b.y - a.y)[0];
      const p = hit && people.find(q => q.id === hit.id);
      if (p) return p;
      // A bag left on the grass opens its run too.
      const bag = [...bags.values()].filter(b => inside(b.box)).sort((a, b) => b.y - a.y)[0];
      const left = bag && people.find(q => q.id === bag.p?.id);
      if (left) return left;
      if (world) {
        const cr = critters.filter(c => c.box && (c.kind === 'owl' ? c.state !== 'fly' : c.kind === 'deer' || c.kind === 'rabbit') && inside(c.box)).sort((a, b) => b.y - a.y)[0];
        if (cr) return critterCard(cr);
        if (xmasNow() && reindeer?.world === world && inside(reindeer.box)) return reindeerCard();
        for (const st of storms()) {
          if (inside(cloudBox(st.c, now))) {
            return { kind: 'cloud', id: `cloud:${st.c.key}`, runId: st.p.id, title: `Rain over “${st.c.title}”`, status: `A background run went wrong: “${st.p.title || 'Background run'}”`, dot: 'none', hint: 'Click to see what happened. It clears once you have.' };
          }
        }
        const sm = smokeNow(now);
        if (sm && inside(smokeBox())) return { kind: 'smoke', id: `smoke:${sm.t.id}`, burn: sm, title: `“${sm.t.title}”`, status: 'Done, and gone up in smoke', dot: 'none', hint: 'Click to pull it back out.' };
        for (const cl of world.clearings) {
          const n = lettersOf(cl.key);
          if (!n || !inside(lettersBox(cl))) continue;
          const camp = campOf(cl.key);
          const k = camp?.letters?.length || 0;
          const status = [k ? `${k} suggestion${k === 1 ? '' : 's'} for the trail’s notes` : '', camp?.condense ? 'Shorter notes to look at' : ''].filter(Boolean).join(' · ');
          return { kind: 'letters', id: `letters:${cl.key}`, c: cl, title: k === 1 && !camp?.condense ? 'A letter' : 'Letters', status, dot: 'none', hint: 'Click to read.' };
        }
        // A camp's sign (and its posts) opens its trail: the notes, the folder, the rest.
        const signed = world.clearings.find(cl => inside(signBox(cl)));
        if (signed) {
          const base = signed.key === 'camp';
          const n = people.filter(q => homeOf(q) === signed.key).length;
          return {
            kind: 'sign', id: `sign:${signed.key}`, key: signed.key, title: signed.title, dot: 'none',
            status: base ? 'Sessions and to-dos on no trail' : n ? `${n} out on this trail` : 'Nobody out on this trail',
            hint: base ? 'Click for the Overview.' : 'Click to open the trail: its notes, folder and settings. Right-click for more.',
          };
        }
      }
      // A note on a board opens its to-do (and can be taken down and carried); the pile, its
      // trail; the board itself pins up a new one.
      for (const cl of world?.clearings || []) {
        const b = cl.board;
        if (!inside([b.x - 1, b.y - 3, b.w + 2, b.foot - b.y + 3])) continue;
        const s = slotsOf(cl).find(x => inside([...noteXY(b, x.i).map(v => v - 0.5), NOTE + 1, NOTE + 1]) && x.t?.id !== held?.t.id);
        if (s?.more) {
          return { kind: 'more', id: `more:${cl.key}`, key: cl.key, title: `${s.more} more to-dos`, dot: 'none', status: cl.key === 'camp' ? 'Click for the Overview' : 'Click to open the trail, with all of its to-dos' };
        }
        if (s) {
          const t = s.t;
          const taken = (t.takenBy || []).map(id => people.find(q => q.id === id)).filter(Boolean);
          const onIt = !taken.length ? '' : taken[0].kind === 'run' ? 'A background run is on it' : `On it: “${taken[0].title || 'Untitled session'}”`;
          const status = t.due ? `Reminder: ${t.when || 'now'}` : t.when || (onIt ? `${onIt}${taken.length > 1 ? ` and ${taken.length - 1} more` : ''}` : 'To-do');
          return {
            kind: 'todo', id: `todo:${t.id}`, todo: t, c: cl, title: t.title, status, dot: t.due ? 'waiting' : taken.length ? 'working' : 'none', preview: t.preview,
            hint: 'Click to open. Drag it to a tent to start a session for it, or onto someone to hand it over.',
          };
        }
        const n = notesOf(cl).length;
        return {
          kind: 'board', id: `board:${cl.key}`, c: cl, key: cl.key, title: 'Notice board', dot: 'none',
          status: n ? `${n} to-do${n === 1 ? '' : 's'} ${cl.key === 'camp' ? 'on no trail' : 'on this trail'}` : `No to-dos ${cl.key === 'camp' ? 'on no trail' : 'on this trail'}`,
          hint: camping(cl.key) ? 'Click to pin up a new one.' : null,
        };
      }
      // A camp's tent starts a new session on its trail.
      const c = world?.clearings.find(cl => inside(tentBox(cl)));
      if (c) return { kind: 'camp', id: `camp:${c.key}`, key: c.key, title: c.title, dot: 'none', status: c.key === 'camp' ? 'Click for a new session, on no trail' : 'Click for a new session on this trail' };
      // A spot in the hub says what someone there is doing.
      if (!world) return null;
      const { hx, hy, hub } = world;
      const [px, py, prx, pry] = hub.pond;
      const spot = Object.keys(PLACE).find(k => (k === 'pond'
        ? ((ax - hx - px) / (prx + 3)) ** 2 + ((ay - hy - py) / (pry + 3)) ** 2 <= 1
        : inside([hx + hub.areas[k][0], hy + hub.areas[k][1], hub.areas[k][2], hub.areas[k][3]])));
      if (!spot) return null;
      const poke = spot === 'fire' ? 'Click to poke it.' : spot === 'pond' ? 'Click to skip a stone.' : null;
      const ecl = spot === 'pond' && eclipseNow();
      if (ecl) return { kind: 'place', id: `place:eclipse:${ecl.total}`, spot, title: 'An eclipse of the sun', status: ecl.total ? 'Total, for a minute. Rare: enjoy it.' : 'The moon going over the sun. Rare: enjoy it.', dot: 'none', hint: poke, poke: true };
      return { kind: 'place', id: `place:${spot}`, spot, title: PLACE[spot][0], status: PLACE[spot][1], dot: PLACE[spot][2], hint: poke, poke: Boolean(poke) };
    }
    // The strip has those at work, wanderers included, but not the bags.
    const stripPeople = () => people.filter(p => p.kind !== 'run' || p.run === 'running');
    const hideTip = () => { tip.hidden = true; hover = null; };
    // A card by the pointer: a name, what's going on (coloured like its dot), maybe a line more,
    // and maybe what a click does.
    function card(e, key, title, status, dot, more, hint) {
      if (hover !== key) {
        hover = key;
        tip.innerHTML = '';
        const b = document.createElement('b');
        b.textContent = title;
        const what = document.createElement('span');
        what.className = `journey-tip-status ${dot}`;
        what.textContent = status;
        tip.append(b, what);
        if (more) { const line = document.createElement('span'); line.textContent = more; tip.append(line); }
        if (hint) { const line = document.createElement('span'); line.className = 'journey-tip-hint'; line.textContent = hint; tip.append(line); }
        tip.hidden = false;
      }
      const hr = host.getBoundingClientRect();
      const left = Math.min(e.clientX - hr.left + 14, host.clientWidth - tip.offsetWidth - 6);
      tip.style.left = `${Math.max(6, left)}px`;
      tip.style.top = `${Math.min(e.clientY - hr.top + 16, host.clientHeight - tip.offsetHeight - 6)}px`;
    }
    let hoverPerson = false; // the card's about someone (it goes when they do)
    function hoverAt(e) {
      const p = at(e);
      hoverPerson = Boolean(p) && (!p.kind || p.kind === 'run');
      canvas.style.cursor = p && (p.kind !== 'place' || p.poke) && !(p.kind === 'board' && !p.hint) ? 'pointer' : '';
      hoverCamp = p?.kind === 'camp' ? p.key : null;
      hoverSign = p?.kind === 'sign' ? p.key : null;
      // The strip is too narrow for a card: it gets the system's tooltip instead.
      if (mode === 'strip') { canvas.title = p ? `${p.title || (p.kind === 'run' ? 'Background run' : 'Untitled session')} · ${p.status}${p.preview ? `\n${p.preview}` : ''}` : ''; return; }
      if (!p) { hideTip(); return; }
      if (asking?.key === p.id) { hideTip(); return; } // its card is open already
      const hint = p.hint ?? (p.kind === 'run' && p.approval ? 'Click to answer it here.'
        : !p.kind && mode === 'map' && talkable(p) ? (poseOf(p) === 'waiting' ? 'Click to see what they need.' : 'Click to read their reply and answer.') : null);
      card(e, p.id, p.title || (p.kind === 'run' ? 'Background run' : 'Untitled session'), p.status, p.dot, p.preview, hint);
    }

    // --- a card to answer in: a wanderer's question at the gate, or a new note for a board ---
    // anchor: the box (art pixels) it sits over, looked up again as things move.
    function openAsk(key, anchor, build, extra = {}) {
      closeAsk();
      asking = { key, anchor, ...extra };
      ask.replaceChildren();
      build(ask);
      ask.hidden = false;
      hideTip();
      placeAsk();
      ask.querySelector('input, textarea')?.focus(); // never a button: a stray Enter mustn't answer for you
    }
    function closeAsk() {
      if (!asking) return;
      asking = null;
      ask.hidden = true;
      ask.replaceChildren();
    }
    function placeAsk() {
      if (!asking || !geo) return;
      const box = asking.anchor();
      if (!box) { closeAsk(); return; }
      const { css } = geo;
      const w = ask.offsetWidth;
      const h = ask.offsetHeight;
      const cx = (box[0] + box[2] / 2) * css;
      let top = box[1] * css - h - 8;
      if (top < 6) top = Math.min(host.clientHeight - h - 6, (box[1] + box[3]) * css + 8);
      ask.style.left = `${Math.max(6, Math.min(host.clientWidth - w - 6, cx - w / 2))}px`;
      ask.style.top = `${Math.max(6, top)}px`;
    }
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    function button(label, cls, fn) { const b = el('button', `btn sm ${cls || ''}`, label); b.type = 'button'; b.addEventListener('click', fn); return b; }
    // A wanderer waiting at the gate: what it asks, and Allow once / Always allow / Deny, or the run.
    function askRun(p) {
      const a = p.approval;
      const w = walkers.get(p.id);
      openAsk(`${p.id}`, () => (walkers.get(p.id) === w && w.box && !w.leaving ? w.box : null), box => {
        box.append(el('b', null, p.title || 'Background run'), el('span', 'journey-tip-status waiting', `Needs your OK · ${a.summary}`));
        if (a.detail) box.append(el('pre', 'journey-ask-detail', a.detail));
        const answer = (decision, rule) => {
          closeAsk();
          const ww = walkers.get(p.id);
          if (ww) ww.bowAt = performance.now(); // thanks
          onAnswer(p.id, a.id, decision, rule);
        };
        const row = el('div', 'journey-ask-actions');
        row.append(button('Allow once', 'primary', () => answer('allow', null)));
        if (a.rule) { const b = button('Always allow', '', () => answer('allow', a.rule)); b.title = `Adds “${a.rule}” for future runs`; row.append(b); }
        row.append(button('Deny', 'danger', () => answer('deny', null)), button('Open run', 'ghost', () => { closeAsk(); onOpen(p.id, 'run'); }));
        box.append(row);
      }, { runId: p.id, approvalId: a.id });
    }
    // A board: a new note for it, typed in place.
    function askNewTodo(c) {
      const key = c.key;
      openAsk(`board:${key}`, () => { const cl = clearing(key); return cl ? [cl.board.x, cl.board.y - 3, cl.board.w, cl.board.foot - cl.board.y + 3] : null; }, box => {
        box.append(el('b', null, key === 'camp' ? 'A new to-do, on no trail' : `A new to-do on “${c.title}”`));
        const form = el('form', 'journey-ask-form');
        const input = el('input');
        input.type = 'text';
        input.placeholder = 'What needs doing?';
        input.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeAsk(); } });
        form.append(input, button('Pin it up', 'primary', () => form.requestSubmit()));
        form.addEventListener('submit', e => {
          e.preventDefault();
          const title = input.value.trim();
          if (!title) return;
          closeAsk();
          onAddTodo(title, key === 'camp' ? null : key);
        });
        box.append(form);
      });
    }
    // Someone on the deck (their turn) or at the gate: what they said last and a reply sent from
    // here; at the gate, what they need, to answer in their session.
    const talkable = p => ['done', 'linger', 'waiting'].includes(poseOf(p));
    const talkGroup = p => (poseOf(p) === 'waiting' ? 'gate' : 'deck');
    function askSession(p) {
      const w = walkers.get(p.id);
      if (!w) { onOpen(p.id, 'session'); return; }
      const gate = talkGroup(p) === 'gate';
      openAsk(p.id, () => (walkers.get(p.id) === w && w.box && !w.leaving ? w.box : null), box => {
        box.append(el('b', null, p.title || 'Untitled session'), el('span', `journey-tip-status ${gate ? 'waiting' : 'idle'}`, gate ? 'Needs you' : 'Finished: your turn'));
        const said = el('div', 'journey-ask-reply', p.preview || '…');
        box.append(said);
        const row = el('div', 'journey-ask-actions');
        if (!gate) {
          Promise.resolve(onLastReply(p.id)).then(text => { if (asking?.key === p.id && text) { said.textContent = text; placeAsk(); } }).catch(() => {});
          const form = el('form', 'journey-ask-talk');
          const input = el('textarea');
          input.rows = 2;
          input.placeholder = 'Reply… (Enter sends, Shift+Enter for a new line)';
          input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
          form.addEventListener('submit', e => {
            e.preventDefault();
            const text = input.value.trim();
            if (!text) return;
            closeAsk();
            const now = performance.now();
            Object.assign(w, { hello: now + 900, helloAt: now }); // got it
            onReply(p.id, text);
          });
          form.append(input);
          box.append(form);
          row.append(button('Send', 'primary', () => form.requestSubmit()));
        }
        row.append(button('Open session', gate ? 'primary' : 'ghost', () => { closeAsk(); onOpen(p.id, 'session'); }));
        box.append(row);
      }, { sessionId: p.id, group: talkGroup(p) });
    }
    // The letters at a camp's sign: each suggestion for the notes, to add or throw away.
    const lettersSig = key => { const c = campOf(key); return `${(c?.letters || []).map(x => x.id).join()}|${c?.condense ? 1 : 0}`; };
    function askLetters(c) {
      const key = c.key;
      openAsk(`letters:${key}`, () => { const cl = clearing(key); return cl && lettersOf(key) ? lettersBox(cl) : null; }, box => {
        const camp = campOf(key);
        const list = camp?.letters || [];
        box.append(el('b', null, `For the notes of “${c.title}”`));
        for (const x of list.slice(0, 3)) {
          const item = el('div', 'journey-letter');
          if (x.replaces) { const old = el('span', 'journey-letter-old', 'In place of: '); old.append(el('del', null, x.replaces)); item.append(old); }
          item.append(el('div', 'journey-ask-reply', x.text));
          if (x.from) item.append(el('span', 'journey-tip-hint', `From “${x.from}”`));
          const row = el('div', 'journey-ask-actions');
          row.append(button(x.replaces ? 'Replace in the notes' : 'Add to the notes', 'primary', () => onLetter(key, x.id, true)), button('Throw away', 'ghost', () => onLetter(key, x.id, false)));
          item.append(row);
          box.append(item);
        }
        if (list.length > 3) box.append(el('span', 'journey-tip-hint', `And ${list.length - 3} more, on the trail’s page.`));
        if (camp?.condense) box.append(el('span', null, 'Shorter notes are drafted, for you to look at on the trail’s page.'));
        const row = el('div', 'journey-ask-actions');
        row.append(button('Open the trail', 'ghost', () => { closeAsk(); onTrail(key); }));
        box.append(row);
      }, { letters: key, sig: lettersSig(key), reopen: () => askLetters(c) });
    }
    ask.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeAsk(); } });
    ask.addEventListener('pointerdown', e => e.stopPropagation());

    // --- carrying a note: taken off a board and dropped on a tent, a session for it is filled in;
    // on someone, it's handed to their session; on another camp, the to-do moves to that trail. ---
    function noteTarget(ax, ay) {
      const [fx, fy] = fireXY();
      if (within([fx - 9, fy - 6, 19, 13], ax, ay)) return { kind: 'burn' };
      const w = [...walkers.values()].filter(o => !o.run && !o.unplaced && !o.leaving && !o.asking && o.box
        && within([o.box[0] - 2, o.box[1] - 2, o.box[2] + 4, o.box[3] + 4], ax, ay)).sort((a, b) => b.y - a.y)[0];
      if (w && people.some(p => p.id === w.id && !p.kind)) return { kind: 'hand', w };
      const ga = world.hub.areas.gate;
      if (within([world.hx + ga[0], world.hy + ga[1], ga[2], ga[3]], ax, ay)) return { kind: 'gate' };
      const tent = world.clearings.find(c => within(tentBox(c), ax, ay));
      if (tent && camping(tent.key)) return { kind: 'start', c: tent };
      const c = world.clearings.find(cl => ((ax - cl.cx) / (cl.rx + 3)) ** 2 + ((ay - cl.cy) / (cl.ry + 3)) ** 2 <= 1
        || within([cl.sign.x - 2, cl.sign.y - 2, cl.sign.w + 4, cl.sign.h + 4], ax, ay)
        || within([cl.board.x - 2, cl.board.y - 4, cl.board.w + 4, cl.board.foot - cl.board.y + 5], ax, ay));
      if (c && c.key !== homeOfTodo(held.t) && camping(c.key)) return { kind: 'move', c };
      return null;
    }
    function noteCard(e) {
      const { t, target } = held;
      if (!target) { hideTip(); return; }
      const name = `“${t.title}”`;
      const home = homeOfTodo(t);
      if (target.kind === 'burn') {
        card(e, 'burn', 'Throw it in the fire', `Drop to mark ${name} done. For a few seconds after, a click on the smoke pulls it back out.`, 'none');
      } else if (target.kind === 'gate') {
        card(e, 'gate', 'Send it out through the gate', `Drop to hand ${name} off to a background run. It looks into it and drafts, and asks you before anything else.`, 'none');
      } else if (target.kind === 'hand') {
        card(e, `hand:${target.w.id}`, `Hand it to “${target.w.p?.title || 'Untitled session'}”`, `Drop to link ${name} to this session and put it in its message box, for you to send.`, 'none');
      } else if (target.kind === 'start') {
        const where = target.c.key === home ? '' : target.c.key === 'camp' ? ', on no trail' : ` on “${target.c.title}”`;
        card(e, `start:${target.c.key}`, `Start a session for it${where}`, `Drop to fill in a new session for ${name}, with its folder and first message.`, 'none');
      } else if (target.c.key === 'camp') card(e, 'note:camp', `Take it off “${clearing(home)?.title || 'its trail'}”`, `Drop to pin ${name} at the base camp, on no trail.`, 'none');
      else card(e, `note:${target.c.key}`, `Move to “${target.c.title}”`, `Drop to pin ${name} on this trail’s board.`, 'none');
    }
    function pickUpNote(e) {
      const { note } = press;
      press = null;
      if (!todos.some(t => t.id === note.todo.id)) return;
      const [ax, ay] = artAt(e);
      held = { t: note.todo, ax, ay, target: null };
      flying = null;
      hoverCamp = null;
      hoverSign = null;
      hideTip();
      closeAsk();
      canvas.style.cursor = 'grabbing';
      try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer's gone already */ }
      play('paper');
      carryNote(e);
    }
    function carryNote(e) {
      [held.ax, held.ay] = artAt(e);
      held.target = noteTarget(held.ax, held.ay);
      noteCard(e);
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (timer) safely(() => draw(performance.now())); });
    }
    function putNoteBack() {
      flying = { t: held.t, from: [held.ax, held.ay], at: performance.now() };
      held = null;
      canvas.style.cursor = '';
      hideTip();
    }
    function dropNote() {
      const { t, target } = held;
      const now = performance.now();
      if (target?.kind === 'move' || target?.kind === 'burn') {
        const from = [held.ax, held.ay];
        held = null;
        canvas.style.cursor = '';
        hideTip();
        if (target.kind === 'burn') { burnNote(t, from, now); return; }
        movedTo.set(t.id, { key: target.c.key, until: now + 5000 });
        play('paper');
        onMoveTodo(t.id, target.c.key === 'camp' ? null : target.c.key);
        return;
      }
      putNoteBack(); // it stays on its board: it's still to do
      if (target?.kind === 'gate') onSendTodo(t.id);
      else if (target?.kind === 'hand') {
        Object.assign(target.w, { hello: now + 900, helloAt: now }); // a wave: got it
        onHandTodo(t.id, target.w.id);
      } else if (target?.kind === 'start') onStartTodo(t.id, target.c.key === 'camp' ? null : target.c.key);
    }

    // A click on what isn't anyone: a tree, or a firefly at night.
    function poke(e) {
      if (!world) return;
      const [ax, ay] = artAt(e);
      const now = performance.now();
      if (catchFirefly(ax, ay, now)) return;
      const xt = xmasTreeAt(ax, ay);
      if (xt >= 0) { pokeXmasTree(xt, now); return; }
      const f = world.flora.filter(x => within([x.x + x.ox, x.y + x.oy, x.w, x.h - 1], ax, ay)).sort((a, b) => b.y - a.y)[0];
      if (f) pokeTree(f, now);
    }

    // --- carrying a walker: a session's walker picked up and dropped on another trail's camp
    // moves the session to that trail; dropped on any tent, the session ends. Anywhere else, it's
    // put back where it was. ---
    let press = null; // the button down on a session's walker, until the pointer has moved enough to carry it
    let dropped = false; // the click that comes with a drop isn't one
    let frame = 0;
    const artAt = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / geo.css, (e.clientY - r.top) / geo.css]; };
    const within = ([x, y, w, h], ax, ay) => ax >= x && ax < x + w && ay >= y && ay < y + h;
    function dropTarget(w, ax, ay) {
      const tent = world.clearings.find(c => within(tentBox(c), ax, ay));
      if (tent) return { kind: 'end', c: tent };
      const c = world.clearings.find(cl => ((ax - cl.cx) / (cl.rx + 3)) ** 2 + ((ay - cl.cy) / (cl.ry + 3)) ** 2 <= 1
        || within([cl.sign.x - 2, cl.sign.y - 2, cl.sign.w + 4, cl.sign.h + 4], ax, ay));
      // A trail archived since keeps its clearing while someone's on it, but takes nobody new.
      if (c && c.key !== w.home && (c.key === 'camp' || camps.some(x => x.key === c.key))) return { kind: 'move', c };
      return null;
    }
    // What dropping it here would do, said by the pointer.
    function dropCard(e) {
      const { w, target } = drag;
      if (!target) { hideTip(); return; }
      const name = `“${w.p?.title || 'Untitled session'}”`;
      if (target.kind === 'end') card(e, `drop:end:${target.c.key}`, 'End session', `Drop to end ${name}. It goes under Closed, to resume.`, 'none');
      else if (target.c.key === 'camp') card(e, 'drop:camp', `Take it off “${clearing(w.home)?.title || 'its trail'}”`, `Drop to bring ${name} to the base camp, on no trail.`, 'none');
      else card(e, `drop:${target.c.key}`, `Move to “${target.c.title}”`, `Drop to move ${name} to this trail. It gets the trail’s notes the next time it starts or resumes.`, 'none');
    }
    function pickUp(e) {
      const { w, ax, ay } = press;
      press = null;
      if (walkers.get(w.id) !== w || w.leaving || w.unplaced) return;
      drag = { w, from: { x: w.x, y: w.y, sit: w.sit }, dx: w.x - ax, dy: w.y - ay, target: null };
      Object.assign(w, { held: true, sit: false, chat: null });
      hoverCamp = null;
      hoverSign = null;
      hideTip();
      canvas.style.cursor = 'grabbing';
      try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer's gone already */ }
      carry(e);
    }
    function carry(e) {
      const [ax, ay] = artAt(e);
      const { w } = drag;
      w.x = Math.max(4, Math.min(world.aw - 4, ax + drag.dx));
      w.y = Math.max(FOOT_Y + 6, Math.min(world.ah - 2, ay + drag.dy));
      drag.target = dropTarget(w, ax, ay);
      dropCard(e);
      // Drawn with the pointer, not on the next tick.
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (timer) safely(() => draw(performance.now())); });
    }
    function letGo() {
      const { w } = drag;
      drag = null;
      w.held = false;
      canvas.style.cursor = '';
      hideTip();
      synced = 0; // what changed while it was carried, seen to on the next tick
      return w;
    }
    // Escape, or the map laid out anew: back where it was.
    function putBack() {
      const { from } = drag;
      Object.assign(letGo(), { x: from.x, y: from.y, sit: from.sit });
      dirty = true;
    }
    function drop() {
      const { target } = drag;
      const w = letGo();
      const now = performance.now();
      if (target?.kind === 'end') { askToEnd(w, target.c); return; }
      if (target?.kind === 'move') {
        w.home = target.c.key;
        w.moving = { key: target.c.key, until: now + 5000 };
        onMove(w.id, target.c.key === 'camp' ? null : target.c.key);
      }
      land(w, now);
    }
    // Dropped on a tent: it waits at the door while you're asked, then goes in, or on its way.
    function askToEnd(w, c) {
      const { inside, out } = doorOf(c);
      Object.assign(w, { asking: true, legs: [{ pts: [out], node: null }], goal: out, facing: 'up', sit: false, node: c.exit, pending: null, speed: 20, arrived: 0 });
      Promise.resolve(onEnd(w.id)).catch(() => false).then(yes => {
        if (!w.asking) return; // the session ended meanwhile: it's gone in already
        w.asking = false;
        synced = 0;
        if (walkers.get(w.id) !== w || w.held) return;
        const now = performance.now();
        if (!yes) { land(w, now); return; }
        Object.assign(w, { legs: [{ pts: [out], node: null, bye: true }, { pts: [inside], node: null }], goal: inside, woods: inside, fadeLen: 5, spot: 'out', slot: null, leaving: true, pending: null, arrived: 0, speed: 20 });
        ended.set(w.id, now);
      });
    }
    const ground = (x, y) => {
      x = Math.round(x); y = Math.round(y);
      return x < 0 || y < 0 || x >= world.aw || y >= world.ah ? GROUND.FOREST : world.kind[y * world.aw + x];
    };
    // Put down somewhere: in its own clearing with somewhere to be there, straight there; otherwise
    // straight to the nearest bit of path, along it whichever way is shorter, and on from there to
    // where it's going. Left in the woods, it grumbles once it's out of the trees.
    function land(w, now) {
      const spot = w.spot;
      Object.assign(w, { legs: [], pending: null, chat: null, sit: false, lost: ground(w.x, w.y) === GROUND.FOREST });
      const c = clearing(w.home);
      if (c && !HUB_SPOTS.has(spot) && spot !== 'ring' && ((w.x - c.cx) / c.rx) ** 2 + ((w.y - c.cy) / c.ry) ** 2 <= 1) {
        w.slot = slotFor(w, spot);
        const [tx, ty, facing, sit, aside, node] = placeFor(w, spot, w.slot);
        Object.assign(w, { legs: [{ pts: [[tx, ty]], node: null }], goal: [tx, ty], facing, sit: !!sit, aside: !!aside, node, speed: 26, arrived: 0 });
        return;
      }
      // The nearest point on any path, and the way along it to either end.
      let best = null;
      world.net.adj.forEach((edges, a) => edges.forEach(e => {
        for (let k = 0; k < e.pts.length - 1; k += 1) {
          const [ax, ay] = e.pts[k];
          const [bx, by] = e.pts[k + 1];
          const vx = bx - ax; const vy = by - ay;
          const f = Math.max(0, Math.min(1, ((w.x - ax) * vx + (w.y - ay) * vy) / (vx * vx + vy * vy || 1)));
          const d = Math.hypot(ax + vx * f - w.x, ay + vy * f - w.y);
          if (!best || d < best.d) best = { d, a, e, k, at: [ax + vx * f, ay + vy * f] };
        }
      }));
      if (!best) { go(w, spot, now); return; }
      const { a, e, k, at: P } = best;
      const ends = [
        { node: a, pts: [P, ...e.pts.slice(0, k + 1).reverse()] },
        { node: e.to, pts: [P, ...e.pts.slice(k + 1)] },
      ];
      const len = pts => pts.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
      const to = spot === 'ring' ? null : placeFor(w, spot, slotFor(w, spot))[5];
      const via = n => (to == null ? 0 : shortest(world.net, n, to).reduce((sum, x) => sum + x.len, 0));
      const pick = ends.map(x => ({ ...x, cost: len(x.pts) + via(x.node) })).sort((p, q) => p.cost - q.cost)[0];
      w.legs = [{ pts: pick.pts, node: pick.node }];
      go(w, spot, now);
    }
    const onKey = e => {
      if (e.key !== 'Escape') return;
      if (drag) { e.stopPropagation(); putBack(); } else if (held) { e.stopPropagation(); putNoteBack(); } // an open card's Escape is its own
    };
    window.addEventListener('keydown', onKey, true);

    canvas.addEventListener('pointerdown', e => {
      dropped = false;
      if (soundOn) Sounds.wake();
      press = null;
      if (asking) closeAsk(); // a click elsewhere puts its card away
      if (mode !== 'map' || e.button !== 0 || !geo || !world || drag || held) return;
      const p = at(e);
      const [ax, ay] = artAt(e);
      if (p?.kind === 'todo') { press = { note: p, x: e.clientX, y: e.clientY, ax, ay }; return; }
      const w = p && !p.kind ? walkers.get(p.id) : null; // a session's walker, not a wanderer or a bag
      if (!w || w.leaving || w.unplaced) return;
      press = { w, x: e.clientX, y: e.clientY, ax, ay };
    });
    canvas.addEventListener('pointermove', e => {
      if (drag) { carry(e); return; }
      if (held) { carryNote(e); return; }
      if (press && !(e.buttons & 1)) press = null; // let go outside the window
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 5) { if (press.note) pickUpNote(e); else pickUp(e); return; }
      hoverAt(e);
    });
    canvas.addEventListener('pointerup', () => {
      press = null;
      if (held) { dropped = true; dropNote(); return; }
      if (!drag) return;
      dropped = true;
      drop();
    });
    canvas.addEventListener('pointercancel', () => { press = null; if (drag) putBack(); if (held) putNoteBack(); });
    canvas.addEventListener('lostpointercapture', () => { if (drag) putBack(); if (held) putNoteBack(); });
    canvas.addEventListener('mouseleave', () => { dialHover = false; timeHover = false; if (drag || held) return; hideTip(); hoverCamp = null; hoverSign = null; });
    canvas.addEventListener('click', e => {
      if (dropped) { dropped = false; return; }
      const p = at(e);
      if (mode === 'map' && world && (!p || p.kind === 'place')) {
        const now = performance.now();
        if (p?.spot === 'fire') pokeFire(now);
        else if (p?.spot === 'pond') pokePond(...artAt(e), now);
        else if (!p) poke(e);
        return;
      }
      if (!p) return;
      hideTip();
      hoverCamp = null;
      hoverSign = null;
      const now = performance.now();
      if (p.kind === 'season') { turnDial(); hoverAt(e); }
      else if (p.kind === 'time') { if (asking?.time) closeAsk(); else askTime(); }
      else if (p.kind === 'dog') pokeDog(now);
      else if (p.kind === 'critter') scare(p.critter, now);
      else if (p.kind === 'reindeer') { toggleXmas(now); hoverAt(e); }
      else if (p.kind === 'cloud') onOpen(p.runId, 'run');
      else if (p.kind === 'smoke') { unburn(p.burn.t); play('paper'); onUndoTodo(p.burn.t.id); }
      else if (p.kind === 'letters') { play('paper'); askLetters(p.c); }
      else if (p.kind === 'camp') onCamp(p.key === 'camp' ? null : p.key);
      else if (p.kind === 'todo') onTodo(p.todo.id);
      else if (p.kind === 'more') onTrail(p.key === 'camp' ? null : p.key);
      else if (p.kind === 'sign') { play('click'); onTrail(p.key === 'camp' ? null : p.key); }
      else if (p.kind === 'board') { if (p.hint) askNewTodo(p.c); }
      else if (p.kind === 'run' && p.approval && mode === 'map') askRun(p);
      else if (!p.kind && mode === 'map' && talkable(p)) askSession(p);
      else onOpen(p.id, p.kind || 'session');
    });

    // Right-click on a camp (its sign, tent, board or letters): its trail's menu.
    canvas.addEventListener('contextmenu', e => {
      if (mode !== 'map' || drag || held) return;
      const p = at(e);
      const key = !p ? null : p.kind === 'letters' ? p.c.key : ['sign', 'camp', 'board', 'more'].includes(p.kind) ? p.key : null;
      if (!key || key === 'camp') return;
      e.preventDefault();
      e.stopPropagation();
      hideTip();
      onTrailMenu(e, key);
    });

    const observer = new ResizeObserver(() => { dirty = true; if (timer) safely(() => draw(performance.now())); });
    observer.observe(host);

    return {
      // people: [{ id, title, dot, activity, subagents, status, preview, say, current, starting, trailId, trailTitle, trailOrder }]
      // (say: the few words they tell someone they stop to chat with)
      // camps: the trails, each to have its camp on the map (with the base camp) even with nobody out.
      // todos: the open to-dos, [{ id, title, trailId, preview, when, due, starts, takenBy }] (when:
      // when it starts on its own or reminds you, in words; due: the reminder's due; starts: it
      // starts on its own; takenBy: the live sessions and running runs on it).
      update(list, campList, todoList) {
        if (campList) camps = campList;
        if (todoList) {
          todos = todoList;
          const now = performance.now();
          for (const [id, m] of [...movedTo]) if (now > m.until || (todos.find(t => t.id === id)?.trailId || 'camp') === m.key) movedTo.delete(id);
          if (held && !todos.some(t => t.id === held.t.id)) { held = null; canvas.style.cursor = ''; hideTip(); }
        }
        // The question a card is open for, answered elsewhere: put away.
        if (asking?.runId && list.find(p => p.id === asking.runId)?.approval?.id !== asking.approvalId) closeAsk();
        // Someone you were talking to who's moved on, put away; letters read again when they change.
        if (asking?.sessionId) { const q = list.find(p => p.id === asking.sessionId); if (!q || !talkable(q) || talkGroup(q) !== asking.group) closeAsk(); }
        if (asking?.letters && lettersSig(asking.letters) !== asking.sig) { if (lettersOf(asking.letters)) asking.reopen(); else closeAsk(); }
        // Someone new at the gate: the bell.
        const waiting = new Set(list.filter(p => poseOf(p) === 'waiting').map(p => p.id));
        if (waitingIds && timer && [...waiting].some(id => !waitingIds.has(id))) play('bell');
        waitingIds = waiting;
        // Pictures of walkers (and pets) who've gone are dropped.
        const ids = list.map(p => p.id).join();
        if (ids !== lastIds) {
          lastIds = ids;
          const live = new Set(list.map(p => String(p.id)));
          for (const key of [...cache.keys()]) {
            const id = key.startsWith('pet|') ? key.split('|')[1].split(':')[0] : key.split('|')[0];
            if (!live.has(id)) cache.delete(key);
          }
        }
        people = list;
        if (mode === 'map') safely(() => sync(performance.now()));
        dirty = true;
        if (hover && hoverPerson && !drag && !held && !list.some(p => p.id === hover)) { tip.hidden = true; hover = null; }
        if (host.offsetParent) { start(); safely(() => draw(performance.now())); }
      },
      // The panel was shown or hidden: animate only while it's on screen.
      visible(on) { if (on) { dirty = true; start(); } else { if (drag) putBack(); if (held) putNoteBack(); closeAsk(); press = null; tip.hidden = true; hover = null; stop(); } },
      // The map's sounds, on or off (from the settings).
      sound(on) { if (Boolean(on) !== soundOn) setSound(on, false); },
      // The season picked on the dial (from the settings): 'auto' or one of them.
      season(v) { const pick = SEASONS.includes(v) ? v : 'auto'; if (pick !== seasonPick) { seasonPick = pick; dirty = true; } },
      // The time of day (from the settings), and where the computer is, for Auto's sunrise and sunset.
      // Only a saved setting that changed counts: the same one handed over again on every render
      // mustn't undo a slider being dragged.
      time(v) {
        const next = timeOf(v);
        const key = JSON.stringify(next);
        if (key === timeSaved) return;
        timeSaved = key;
        if (next.mode !== timePick.mode || next.hour !== timePick.hour) setTime(next, false);
      },
      place(p) { place = p && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? p : null; sunDay = { day: '', sun: null }; dirty = true; },
      destroy() { stop(); observer.disconnect(); window.removeEventListener('keydown', onKey, true); canvas.remove(); tip.remove(); ask.remove(); tools.remove(); },
    };
  }

  // plan and fits: where everything goes on a map of a given size; sunTimes, skyHour and sunAt: the
  // sky through the day. For the tests.
  window.Journey = { create, looksOf, poseOf, plan, fits, sunTimes, skyHour, sunAt, seasonOf };
}());
