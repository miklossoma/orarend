// Excel beolvasás – az app és a szervezői oldal is ezt használja
const pad = n => String(n).padStart(2, '0');
const COLS = { date:'dátum', start:'kezdés', end:'befejezés', type:'típus', title:'cím', place:'helyszín', groups:'csoportok', teachers:'oktatók' };

function toDate(v) {
  if (v instanceof Date) return `${v.getUTCFullYear()}-${pad(v.getUTCMonth()+1)}-${pad(v.getUTCDate())}`;
  const m = String(v ?? '').trim().match(/^(\d{4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})\s*\.?$/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2]-1, +m[3]));
  return d.getUTCMonth() === +m[2]-1 ? toDate(d) : null;
}
function toTime(v) {
  let min;
  if (v instanceof Date) min = Math.round((v.getUTCHours()*3600 + v.getUTCMinutes()*60 + v.getUTCSeconds())/60);
  else if (typeof v === 'number' && v >= 0 && v < 1) min = Math.round(v*1440);
  else {
    const m = String(v ?? '').trim().match(/^(\d{1,2})[:.](\d{2})(:\d{2})?$/);
    if (!m || +m[1] > 23 || +m[2] > 59) return null;
    min = +m[1]*60 + +m[2];
  }
  return `${pad(Math.floor(min/60))}:${pad(min%60)}`;
}
const split = v => String(v ?? '').split(/[;,\n]/).map(s => s.trim()).filter(Boolean);
const isAll = g => ['mind','mindenki','összes'].includes(g.toLocaleLowerCase('hu'));

// Blokkbeosztás formátum: A = dátum, Mikor? | Mi? | Kinek? | Hol? | Kivel?
const LETTERS = 'ABCDEFGH';
const SUBGROUPS = [...LETTERS].flatMap(l => [l + '/1', l + '/2']);
function expandGroup(s) {
  let m = s.match(/^([A-H])\s*[-–]\s*([A-H])$/);
  if (m && m[1] <= m[2]) return SUBGROUPS.filter(g => g[0] >= m[1] && g[0] <= m[2]);
  m = s.match(/^([A-H])(?:\/([12]))?$/);
  return m ? (m[2] ? [s] : [s + '/1', s + '/2']) : null;
}
function parseRange(s) {
  const m = s.match(/(\d{1,2}:\d{2})\s*[-–.]\s*(\d{1,2}:\d{2})/);
  const r = m && [toTime(m[1]), toTime(m[2])];
  return r && r[0] && r[1] && r[1] > r[0] ? r : null;
}
function readBlock(rows, headRow) {
  const events = [], errors = [];
  let date = null, time = null;
  rows.forEach((r, i) => {
    if (i <= headRow) return;
    const [a, b, c, d, e, f] = [0,1,2,3,4,5].map(k => String(r[k] ?? '').trim());
    if (r[0] instanceof Date) { date = toDate(r[0]); time = null; }
    const lunch = b.toLocaleLowerCase('hu') === 'ebédszünet';
    if (!lunch && b) time = parseRange(b);
    if (!c && !lunch) return;
    const t = lunch ? parseRange(a) : time;
    const groups = lunch ? SUBGROUPS : expandGroup(d);
    const bad = [];
    if (!date) bad.push('nincs dátum');
    if (!t) bad.push('hibás időpont');
    if (!groups) bad.push('hibás vagy hiányzó csoport');
    if (bad.length) return errors.push(`${i+1}. sor: ${bad.join(', ')}`);
    const link = /^https?:\/\/\S+$/.test(c) ? c : '';
    const title = lunch ? 'Ebédszünet' : c;
    const type = /szeminárium/i.test(c) ? 'Szeminárium' : /\bgyak/i.test(c) ? 'Gyakorlat' : '';
    events.push({ row: i+1, date, start: t[0], end: t[1], type, title, link, place: e,
      groups, groupText: lunch ? 'mindenki' : d, teachers: f ? [f] : [] });
  });
  events.sort((x,y) => (x.date+x.start).localeCompare(y.date+y.start));
  const name = String(rows[0]?.[0] ?? '').match(/blokk\s*(\d+)/i);
  return { events, errors, groups: SUBGROUPS, single: true, block: name ? 'Blokk ' + name[1] : '' };
}

// Titkosítás: "ORA1" + só (16) + iv (12) + AES-GCM adat, a kulcs a jelszóból (PBKDF2)
async function deriveKey(password, salt, use) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize()), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name:'PBKDF2', hash:'SHA-256', salt, iterations:600000 }, base, { name:'AES-GCM', length:256 }, false, [use]);
}
async function encryptFile(buf, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name:'AES-GCM', iv }, await deriveKey(password, salt, 'encrypt'), buf);
  return new Blob(['ORA1', salt, iv, data]);
}
async function decryptFile(buf, password) {
  const b = new Uint8Array(buf);
  const key = await deriveKey(password, b.slice(4,20), 'decrypt');
  return new Blob([await crypto.subtle.decrypt({ name:'AES-GCM', iv:b.slice(20,32) }, key, b.slice(32))]);
}

async function readTimetable(blob) {
  let rows = await readXlsxFile(blob);
  if (rows[0] && rows[0].data) rows = rows[0].data;   // az első munkalap
  const low = c => String(c ?? '').trim().toLocaleLowerCase('hu');
  const headRow = rows.findIndex(r => low(r[1]) === 'mikor?' && low(r[2]) === 'mi?');
  if (headRow >= 0) return readBlock(rows, headRow);
  const head = (rows[0] || []).map(h => String(h ?? '').trim().toLocaleLowerCase('hu'));
  const idx = {};
  for (const [key, name] of Object.entries(COLS)) idx[key] = head.indexOf(name);
  const missing = Object.keys(COLS).filter(k => idx[k] < 0).map(k => COLS[k]);
  if (missing.length) return { events: [], errors: ['Hiányzó oszlop(ok): ' + missing.join(', ')], groups: [] };
  const events = [], errors = [];
  rows.slice(1).forEach((r, i) => {
    if (r.every(c => c === null || String(c).trim() === '')) return;
    const get = k => r[idx[k]];
    const text = k => String(get(k) ?? '').trim();
    const e = { date: toDate(get('date')), start: toTime(get('start')), end: toTime(get('end')),
      type: text('type'), title: text('title'), place: text('place'),
      groups: split(get('groups')), teachers: split(get('teachers')) };
    const bad = [];
    if (!e.date) bad.push('hibás dátum');
    if (!e.start) bad.push('hibás kezdés');
    if (!e.end) bad.push('hibás befejezés');
    if (e.start && e.end && e.end <= e.start) bad.push('a befejezés nem későbbi a kezdésnél');
    if (!e.title) bad.push('hiányzó cím');
    if (!e.groups.length) bad.push('hiányzó csoport');
    if (bad.length) errors.push(`${i+2}. sor: ${bad.join(', ')}`);
    else events.push(e);
  });
  events.sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start));
  const groups = [...new Set(events.flatMap(e => e.groups).filter(g => !isAll(g)))]
    .sort((a,b) => a.localeCompare(b, 'hu', { numeric: true }));
  return { events, errors, groups };
}

// Tételsor – az app és az admin oldal is ezt használja
function decodeText(buf) {   // a Jegyzettömb régi (ANSI) mentését is elfogadjuk
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch { return new TextDecoder('windows-1250').decode(buf); }
}
// a tétel azonosítója a sorszám nélküli címe, így átszámozáskor is megmaradnak a csatolmányok
const topicKey = t => t.replace(/^\d{1,3}[.)]\s*/, '').trim().toLocaleLowerCase('hu');
// A tetelek.txt sorai: tétel, alatta a hozzá tartozó anyagok, soronként "Megnevezés | link vagy fájlnév"
// (a megnevezés elhagyható)
const PLAIN = { pdf:'application/pdf', mp3:'audio/mpeg', m4a:'audio/mp4', wav:'audio/wav', mp4:'video/mp4', webm:'video/webm', mov:'video/quicktime',
  jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', docx:'', pptx:'' };
// Ha a tételek számozottak, a sorszám választja el őket: a szám nélküli sor az előző tétel folytatása.
// Alcím az a szám nélküli sor, amely a fájl elején vagy üres sor után áll, illetve amelyet 1. tétel követ.
function parseTopics(text) {
  const topics = [], lines = text.split('\n').map(t => t.trim());
  const num = /^\d{1,3}[.)](\s|$)/, numbered = lines.some(t => num.test(t));
  let blank = true, current = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) { blank = true; continue; }
    const afterBlank = blank; blank = false;
    const cut = line.lastIndexOf('|');
    const target = line.slice(cut + 1).trim(), name = cut < 0 ? '' : line.slice(0, cut).trim();
    const ext = target.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
    let m = null;
    if (/^https?:\/\/\S+$/i.test(target)) m = { url: target, name: name || (/youtu/i.test(target) ? 'YouTube-videó' : 'Link') };
    else if (ext in PLAIN) m = { plain: target, filename: target, mime: PLAIN[ext], name: name || target };
    if (m) {
      if (!current) topics.push(current = { title: '', items: [] });
      current.items.push(m); continue;
    }
    const head = numbered && !num.test(line) && (afterBlank || /^1[.)]\s/.test(lines.slice(i + 1).find(Boolean) || ''));
    if (head) { topics.push({ title: line, items: [], head: true }); current = null; }
    else if (numbered && !num.test(line) && current?.title) current.title += ' ' + line;
    else topics.push(current = { title: line, items: [] });
  }
  return topics;
}
