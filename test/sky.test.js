// The journey's sky (src/renderer/journey.js): sunrise and sunset where you are, the clock's hour
// put on the map's own day (sunrise 6:30, sunset 19:30), and where the computer is, from its time
// zone (src/main/whereabouts.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { findZone, parseCoords } = require('../src/main/whereabouts');

const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ctx), set: (t, k, v) => { t[k] = v; return true; } });
global.window = global.window || { devicePixelRatio: 1 };
global.document = global.document || { fonts: null, createElement: () => ({ getContext: () => ctx, width: 0, height: 0 }) };
if (!window.Journey) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'journey.js'), 'utf8'), { filename: 'journey.js' });
const { sunTimes, skyHour, sunAt, seasonOf } = window.Journey;

const near = (got, want, minutes, what) => assert.ok(Math.abs(got - want) * 60 <= minutes, `${what}: ${got.toFixed(3)} h, wanted ${want.toFixed(3)} h`);
const hm = (h, m) => h + m / 60;

// Sunrise and sunset by the clock of the place's own zone (TZ), as published for those days.
const PLACES = [
  { tz: 'America/Argentina/Buenos_Aires', lat: -34.6, lon: -58.45, date: [2026, 10, 30], rise: hm(5, 36), set: hm(19, 50) },
  { tz: 'Europe/London', lat: 51.5, lon: -0.12, date: [2026, 5, 21], rise: hm(4, 43), set: hm(21, 21) },
  { tz: 'America/New_York', lat: 40.71, lon: -74.0, date: [2026, 11, 21], rise: hm(7, 17), set: hm(16, 32) },
];

test('sunrise and sunset come out within a few minutes of the published times', () => {
  const tz = process.env.TZ;
  try {
    for (const p of PLACES) {
      process.env.TZ = p.tz;
      const sun = sunTimes(new Date(...p.date, 12), p.lat, p.lon);
      near(sun.rise, p.rise, 5, `${p.tz} sunrise`);
      near(sun.set, p.set, 5, `${p.tz} sunset`);
    }
  } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
});

test('the sun neither rises nor sets in the far north at midwinter and midsummer', () => {
  assert.equal(sunTimes(new Date(2026, 11, 21, 12), 69.65, 18.96).polar, 'night');
  assert.equal(sunTimes(new Date(2026, 5, 21, 12), 69.65, 18.96).polar, 'day');
});

test('the clock is put on the map\'s day: sunrise at 6:30, sunset at 19:30, and on round the clock', () => {
  for (const sun of [{ rise: hm(5, 36), set: hm(19, 59), noon: 12.8 }, { rise: hm(8, 5), set: hm(15, 55), noon: 12 }, { rise: hm(3, 40), set: hm(22, 10), noon: 12.9 }]) {
    near(skyHour(sun.rise, sun), 6.5, 1, 'sunrise');
    near(skyHour(sun.set, sun), 19.5, 1, 'sunset');
    near(skyHour((sun.rise + sun.set) / 2, sun), 13, 1, 'midday');
    // Through the day it only goes forward, wrapping once at midnight.
    let wraps = 0;
    let last = skyHour(0, sun);
    for (let m = 5; m < 1440; m += 5) {
      const h = skyHour(m / 60, sun);
      assert.ok(h >= 0 && h < 24, `in range at ${m} min: ${h}`);
      if (h < last) wraps += 1;
      last = h;
    }
    assert.ok(wraps <= 1, `goes back ${wraps} times`);
  }
  const polar = { polar: 'night', noon: 12 };
  for (let h = 0; h < 24; h += 0.5) assert.ok(skyHour(h, polar) <= 5.4, 'no daylight in the polar night');
  assert.equal(skyHour(9.25, null), 9.25, 'nowhere known: the clock as it is');
});

test('shadows fall west in the morning, east in the evening, and are longest near the horizon', () => {
  assert.ok(sunAt(8).dx < -0.5 && sunAt(18).dx > 0.5);
  assert.ok(Math.abs(sunAt(13).dx) < 0.05 && sunAt(13).len < 0.05);
  assert.ok(sunAt(7).len > sunAt(10).len);
  assert.equal(sunAt(23).vis, 0);
});

test('a time zone’s place comes from the zone table', () => {
  const table = '# comment\nAR\t-3436-05827\tAmerica/Argentina/Buenos_Aires\tBuenos Aires (BA, CF)\nUS\t+404251-0740023\tAmerica/New_York\tEastern (most areas)\n';
  const ba = findZone(table, 'America/Argentina/Buenos_Aires');
  assert.equal(ba.city, 'Buenos Aires');
  near(ba.lat, -34.6, 1, 'latitude');
  near(ba.lon, -58.45, 1, 'longitude');
  const ny = findZone(table, 'America/New_York');
  assert.ok(Math.abs(ny.lat - 40.714) < 0.001 && Math.abs(ny.lon + 74.006) < 0.001);
  assert.equal(findZone(table, 'Europe/Madrid'), null);
  assert.equal(parseCoords('nonsense'), null);
});

test('seasons start at the solstices and equinoxes, the other way round in the south', () => {
  const on = (m, d) => new Date(2026, m - 1, d, 12);
  assert.equal(seasonOf(on(12, 3), true), 'spring'); // Buenos Aires, early December: still spring
  assert.equal(seasonOf(on(12, 21), true), 'summer');
  assert.equal(seasonOf(on(3, 19), true), 'summer');
  assert.equal(seasonOf(on(3, 20), true), 'autumn');
  assert.equal(seasonOf(on(6, 21), true), 'winter');
  assert.equal(seasonOf(on(9, 22), true), 'spring');
  assert.equal(seasonOf(on(1, 15), false), 'winter');
  assert.equal(seasonOf(on(6, 20), false), 'spring');
  assert.equal(seasonOf(on(6, 21), false), 'summer');
  assert.equal(seasonOf(on(12, 20), false), 'autumn');
  assert.equal(seasonOf(on(12, 21), false), 'winter');
});
