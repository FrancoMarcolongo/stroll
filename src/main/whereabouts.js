// Where this computer is, roughly: the place its time zone is named for, from the system's own
// zone table (zone1970.tab or zone.tab, which give each zone's coordinates). Nothing leaves the
// computer and no permission is asked. The journey uses it for sunrise and sunset; a time zone's
// city is near enough for that. null where there's no table (Windows) or no match.
const fs = require('fs');

const TABLES = ['/usr/share/zoneinfo/zone1970.tab', '/usr/share/zoneinfo/zone.tab'];

// The zone's name: from /etc/localtime's link (it has the full name, America/Argentina/Buenos_Aires,
// where Intl may give an older one, America/Buenos_Aires), or else from Intl.
function localZone() {
  try {
    const link = fs.readlinkSync('/etc/localtime');
    const i = link.indexOf('zoneinfo/');
    if (i >= 0) return link.slice(i + 'zoneinfo/'.length);
  } catch (_) { /* not a link: ask Intl */ }
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch (_) { return null; }
}

// ±DDMM[SS]±DDDMM[SS], as in the tables, to degrees (north and east positive).
function parseCoords(text) {
  const m = /^([+-])(\d{2})(\d{2})(\d{2})?([+-])(\d{3})(\d{2})(\d{2})?$/.exec(String(text || ''));
  if (!m) return null;
  const deg = (s, d, mm, ss) => (s === '-' ? -1 : 1) * (Number(d) + Number(mm) / 60 + Number(ss || 0) / 3600);
  return { lat: deg(m[1], m[2], m[3], m[4]), lon: deg(m[5], m[6], m[7], m[8]) };
}

// A zone's line in a table's text: { zone, lat, lon, city }.
function findZone(text, zone) {
  for (const line of String(text).split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const [, coords, name] = line.split('\t');
    if (name !== zone) continue;
    const at = parseCoords(coords);
    return at && { zone, ...at, city: zone.split('/').pop().replace(/_/g, ' ') };
  }
  return null;
}

function whereabouts(zone = localZone()) {
  if (!zone) return null;
  for (const file of TABLES) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (_) { continue; }
    const found = findZone(text, zone);
    if (found) return found;
  }
  return null;
}

module.exports = { whereabouts, findZone, parseCoords };
