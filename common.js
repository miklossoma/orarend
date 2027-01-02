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
  let m = s.match(/^([A-H])\s*[-–]\s*([A-H])$/);   // A-H; egy alcsoport: A/1 vagy A1
  if (m && m[1] <= m[2]) return SUBGROUPS.filter(g => g[0] >= m[1] && g[0] <= m[2]);
  m = s.match(/^([A-H])(?:\/?([12]))?$/);
  return m ? (m[2] ? [m[1] + '/' + m[2]] : [s + '/1', s + '/2']) : null;
}
function parseRange(s) {
  const m = s.match(/(\d{1,2}:\d{2})\s*[-–.]\s*(\d{1,2}:\d{2})/);
  const r = m && [toTime(m[1]), toTime(m[2])];
  return r && r[0] && r[1] && r[1] > r[0] ? r : null;
}
// Dátumtartomány egy cellában (pl. külső gyakorlat): 2027.01.11-15, 2027.01.11. – 02.05., 2027.01.11-2027.01.22,
// 2027. január 11-22., 11.01.2027 - 22.01.2027, 2027.01.11-től 01.22-ig. Évszám nélkül az addigi dátumok éve számít.
const HU_MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'szep', 'okt', 'nov', 'dec'];
function parseSpan(text, year) {
  const t = String(text).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/(januar|februar|marcius|aprilis|majus|junius|julius|augusztus|szeptember|oktober|november|december|jan|febr?|marc?|apr|maj|jun|jul|aug|szept?|okt|nov|dec)\.?(?=\s*\d)/g,
      name => HU_MONTHS.findIndex(m => name.startsWith(m)) + 1 + '.')
    .replace(/(\d{1,2})\.(\d{1,2})\.(20\d\d)\.?/g, '$3.$2.$1.')   // nap.hónap.év → év.hónap.nap
    .replace(/(20\d\d)-(\d\d)-(\d\d)/g, '$1.$2.$3.')
    .replace(/\.?\s*-?\s*(tol|ig|kozott)(?![a-z])/g, ' ').replace(/\s+/g, ' ').trim();
  const day = '(?:(20\\d\\d)\\s*[./]\\s*)?(\\d{1,2})\\s*[./]\\s*(\\d{1,2})\\.?';
  const m = t.match(new RegExp(`^${day}(?:\\s*[-–—]+\\s*|\\s+)(?:${day}|(\\d{1,2})\\.?)$`));
  if (!m) return null;
  const y1 = +(m[1] || year), m1 = +m[2], d1 = +m[3], m2 = +(m[5] || m1), d2 = +(m[6] || m[7]);
  const y2 = +(m[4] || (m2 < m1 ? y1 + 1 : y1));   // decemberből januárba nyúló időszak
  const valid = (mo, d) => mo >= 1 && mo <= 12 && d >= 1 && d <= 31;
  if (!y1 || !valid(m1, d1) || !valid(m2, d2)) return null;
  const from = Date.UTC(y1, m1-1, d1), to = Date.UTC(y2, m2-1, d2);
  return to > from && to - from <= 200*864e5 ? { from, to } : null;
}
const LUNCH = /^(ebédszünet|lunch[\s-]*(break|time)?|mittag(s?pause|essen)?)$/i;
const WEEKDAY = /^(hétfő|kedd|szerda|csütörtök|péntek|monday|tuesday|wednesday|thursday|friday|montag|dienstag|mittwoch|donnerstag|freitag)\b/i;
function readBlock(rows, headRow) {
  const events = [], errors = [];
  let date = null, time = null, lastSpan = null, spanHours = null, bareRow = 0;
  const lunches = [];
  // nem kötelező "Nyelv?" oszlop: az óra nyelve, ha eltér a blokkétól
  const langCol = (rows[headRow] || []).findIndex(c => /^\s*nyelv\??\s*$/i.test(String(c ?? '')));
  rows.forEach((r, i) => {
    if (i <= headRow) return;
    const [a, b, c, d, e, f] = [0,1,2,3,4,5].map(k => String(r[k] ?? '').trim());
    // a dátum lehet dátumcella vagy szövegként beírt dátum (pl. 2027.01.11)
    const day = toDate(r[0] instanceof Date ? r[0] : a);
    if (day) { date = day; time = null; lastSpan = null; }
    // többnapos (külső) gyakorlat: az A vagy a „Mikor?” oszlopban dátumtartomány, a neve a „Mi?” (vagy a „Mikor?”) oszlopban
    const year = date?.slice(0, 4) || String(rows.slice(0, headRow).flat().join(' ').match(/20\d\d/)?.[0] || '');
    const lunchRow = LUNCH.test(b);
    const inA = a && !day && !lunchRow ? parseSpan(a, year) : null;
    // a „Mikor?” oszlopban csak évszámmal együtt, hogy egy pontos írású időpont ne számítson dátumnak
    const inB = !inA && /20\d\d|[a-záéíóöőúüű]{3}/i.test(b) ? parseSpan(b, year) : null;
    let span = inA || inB;
    // a tartomány alatti sorok (üres A, nincs saját időpont) ugyanarra az időszakra szólnak, más csoportnak
    const under = !span && !a && lastSpan && !lunchRow && (c || (b && !parseRange(b))) && expandGroup(d);
    if (under) span = lastSpan;
    if (span) {
      if (!under) spanHours = null;
      lastSpan = span; time = null;
      // ha az időszak sorában nincs sem név, sem csoport, és alatta részletező sorok jönnek, azok váltják ki
      if (under && bareRow) { for (let k = events.length - 1; k >= 0; k--) if (events[k].row === bareRow) events.splice(k, 1); }
      // ha nincs megnevezés, „Külső gyakorlat”; ha nincs csoport, mindenkinek szól
      const name = (inB ? c : c && !/^https?:\/\//.test(c) ? c : b && !parseRange(b) && !WEEKDAY.test(b) ? b : '') || 'Külső gyakorlat';
      const who = d ? expandGroup(d) : SUBGROUPS;
      if (!who) return errors.push(`${i+1}. sor: hibás csoport az időszaknál`);
      if (!under) bareRow = !d && name === 'Külső gyakorlat' ? i+1 : 0;
      const hours = spanHours = parseRange(b) || spanHours;   // ha a „Mikor?” oszlopban óraidő is van, az jelenik meg
      for (let t = span.from; t <= span.to; t += 864e5) {
        const day = new Date(t);
        if (day.getUTCDay() % 6 === 0) continue;   // hétvégén nincs
        events.push({ row: i+1, date: toDate(day), start: hours?.[0] || '00:00', end: hours?.[1] || '23:59', allDay: !hours, type: 'Külső gyakorlat',
          title: name, link: /^https?:\/\/\S+$/.test(c) ? c : '', place: e, groups: who, groupText: d || 'mindenki', teachers: f ? [f] : [], lang: '' });
      }
      return;
    }
    if (a) lastSpan = null;
    const lunch = LUNCH.test(b);
    if (!lunch && b) time = parseRange(b);
    if (!c && !lunch) return;
    const t = lunch ? parseRange(a) : time;
    // óraidő nélkül beírt ebédszünet: az előtte és utána lévő órák közé kerül
    if (lunch && !t && date) return void lunches.push({ row: i+1, date, after: events.length });
    const groups = lunch ? SUBGROUPS : expandGroup(d);
    const bad = [];
    if (!date) bad.push('nincs dátum');
    if (!t) bad.push('hibás időpont');
    if (!groups) bad.push('hibás vagy hiányzó csoport');
    if (bad.length) return errors.push(`${i+1}. sor: ${bad.join(', ')}`);
    const link = /^https?:\/\/\S+$/.test(c) ? c : '';
    const title = lunch ? 'Ebédszünet' : c;
    const type = /szeminárium|seminar/i.test(c) ? 'Szeminárium' : /\bgyak|\bpracti[cs]|praktikum/i.test(c) ? 'Gyakorlat'
      : !lunch && parseInt(t[1]) - parseInt(t[0]) >= 6 ? 'Külső gyakorlat' : '';   // egész napos óra
    events.push({ row: i+1, date, start: t[0], end: t[1], type, title, link, place: e,
      groups, groupText: lunch ? 'mindenki' : d, teachers: f ? [f] : [],
      lang: langCol < 0 ? '' : String(r[langCol] ?? '').trim() });
  });
  for (const l of lunches) {
    const next = events.slice(l.after).find(e => e.date === l.date && !e.allDay);
    const before = events.slice(0, l.after).filter(e => e.date === l.date && !e.allDay && (!next || e.end <= next.start)).map(e => e.end).sort().pop();
    if (next && before && before < next.start) events.push({ row: l.row, date: l.date, start: before, end: next.start, type: '', title: 'Ebédszünet', link: '', place: '',
      groups: SUBGROUPS, groupText: 'mindenki', teachers: [], lang: '' });
  }
  events.sort((x,y) => (x.date+x.start).localeCompare(y.date+y.start));
  const name = rows.slice(0, 3).map(r => String(r?.[0] ?? '')).join(' ').match(/blo(?:kk|ck)\s*(\d+)/i);
  return { events, errors, groups: SUBGROUPS, single: true, block: name ? 'Blokk ' + name[1] : '' };
}

// A Google Táblázatból jövő sorok: a dátumcellák { d: 'éééé-hh-nn' } alakban érkeznek
function sheetTimetable(rows) {
  const low = c => String(c ?? '').trim().toLocaleLowerCase('hu');
  const cells = rows.map(r => r.map(c => c?.d ? new Date(c.d + 'T00:00:00Z') : c));
  const headRow = cells.findIndex(r => /^(mikor|when|wann)\?$/.test(low(r[1])) && /^(mi|what|was)\?$/.test(low(r[2])));
  return headRow >= 0 ? readBlock(cells, headRow) : null;
}

// Az órarend-szolgáltatás lekérdezése; a jelszó maga nem megy el, csak a belőle számolt ellenőrző érték
async function fetchSheetRows(api, password, table = 'magyar') {
  const proof = await hmacSign(password.normalize(), 'orarend-tabla');
  const res = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'timetable', proof, program: table }) });
  return res.json();
}

// elírt név javítása, és akik az órarendben (még) nem szerepelnek, de oktatók
const fixName = s => String(s).replace(/(G\.\s*)Lénárt/g, '$1Lénárd').replace(/(N\.\s*)Zsusza/g, '$1Zsuzsa').replace(/Gergő(?!\p{L})/gu, 'Gergely')
  .replace(/Bálintálint/g, 'Bálint').replace(/Zsoltolt/g, 'Zsolt').replace(/Klaudia(?=F\. )/g, 'Klaudia/')
  .replace(/Nagy G(?!\p{L})\.?/gu, 'N. Géza').replace(/(^|[\/,;(]\s*)Kati(?=\s*($|[\/,;)]))/g, '$1K. Kati')
  .replace(/Lancz(?!\p{L})(\s+Andrea)?(?!\s+\p{Lu})/gu, 'L. Andrea').replace(/Vereckei(?!\p{L})(\s+András)?(?!\s+\p{Lu})/gu, 'V. András');
// átnevezett oktató: a készüléken a régi néven mentett adatok (egyenleg, avatar, város, térkép) átkerülnek az új névre.
// Az értesítés-feliratkozás marad a régin, így az app az új névvel újra feliratkozik.
try {
  const renamed = ['P.', 'Sz.', 'V.'].map(i => [`${i} Gergő`, `${i} Gergely`]);
  const rename = text => renamed.reduce((t, [from, to]) => t.split(from).join(to), text);
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith('orarend.') || key === 'orarend.push') continue;
    const value = localStorage.getItem(key), newKey = rename(key), newValue = rename(value);
    if (newKey === key && newValue === value) continue;
    localStorage.setItem(newKey, newValue);
    if (newKey !== key) localStorage.removeItem(key);
  }
} catch {}
const EXTRA_TEACHERS = ['A. Viktória', 'L. Júlia', 'N. Balázs'];
const teacherList = events => [...new Set([...teacherNames(events.filter(e => !e.allTeachers).flatMap(e => e.teachers)), ...EXTRA_TEACHERS])];

// A "Kivel?" cella nevei külön-külön: "A. Béla/C. Dóra", "E. Ferenc (G. Hanna), I. János"
const teacherNames = list => [...new Set(fixName(list.join('/')).split(/[\/,;()]/)
  .map(n => n.trim().replace(/\s+/g, ' ').replace(/\.+$/, '').replace(/^(\p{Lu}|Cs|Gy|Ly|Ny|Sz|Ty|Zs) /u, '$1. ')).filter(Boolean))];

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

// Ügyelet és osztályos beosztás – az app és az admin oldal is ezt használja
const lowHu = v => String(v ?? '').trim().toLocaleLowerCase('hu');
async function readSheets(blob) {
  const out = await readXlsxFile(blob);
  return out[0] && out[0].data ? out.map(s => ({ name: s.sheet || '', rows: s.data })) : [{ name: '', rows: out }];
}
// Ügyeleti lista: a hónap a címsorban, az A oszlopban a nap sorszáma, a fejlécben a szerepek.
// (Az olyan táblázat is jó, amelyben teljes dátum áll a nevek előtt.)
const MONTHS = ['január','február','március','április','május','június','július','augusztus','szeptember','október','november','december'];
function toMonth(v) {
  if (v instanceof Date) return toDate(v).slice(0, 7);
  const t = lowHu(v);
  let m = t.match(/^(\d{4})\s*[.\-\/ ]\s*(\d{1,2})(?!\d)/);
  if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${pad(+m[2])}`;
  m = t.match(/(\d{4})\D+?(\p{L}+)/u);
  const i = m ? MONTHS.indexOf(m[2]) : -1;
  return i < 0 ? null : `${m[1]}-${pad(i + 1)}`;
}
function parseDuty(sheets) {
  const days = {}; let roles = [];
  const clean = c => String(c ?? '').trim().replace(/\s+/g, ' ');
  for (const { rows } of sheets) {
    let month = null, cols = [];
    for (const r of rows) {
      const marked = r.map((c, i) => /^ügyelet(es|vezető)/.test(lowHu(c)) ? i : -1).filter(i => i >= 0);
      if (marked.length > 1) {
        cols = marked;
        roles = marked.map(i => { const t = lowHu(r[i]); return t[0].toLocaleUpperCase('hu') + t.slice(1); });
        continue;
      }
      let date = null;
      const n = month && clean(r[0]).match(/^(\d{1,2})\.?$/);
      if (n) date = toDate(`${month.replace('-', '.')}.${n[1]}`);
      else {
        const found = r.map(toMonth).find(Boolean), at = r.findIndex(c => toDate(c));
        if (at >= 0) { date = toDate(r[at]); if (!cols.length) cols = r.map((c, i) => i > at && clean(c) ? i : -1).filter(i => i >= 0); }
        else if (found) month = found;
      }
      if (!date || !cols.length) continue;
      const names = cols.map(i => clean(r[i]));
      if (names.some(Boolean)) days[date] = names;
    }
  }
  return { days, roles };
}
// E-mailben érkezett lista (ugyelet-szolgaltatas.gs): a hónapot a levél tárgya adja
function mailDuty(list) {
  const days = {}, empty = [];
  let roles = [];
  for (const { year, month, sheets } of list) {
    const d = parseDuty(sheets.map(s => ({ rows: [[`${year}. ${MONTHS[month - 1]}`], ...s.rows] })));
    const own = Object.entries(d.days).filter(([day]) => day.startsWith(`${year}-${pad(month)}-`));
    if (!own.length) { empty.push(`${year}. ${MONTHS[month - 1]}`); continue; }
    Object.assign(days, Object.fromEntries(own));
    if (d.roles.length) roles = d.roles;
  }
  return { days, roles, empty };
}
// a későbbi adat hónapjai lecserélik a korábbit, a többi hónap megmarad
function mergeDuty(prev, next) {
  const months = new Set(Object.keys(next.days).map(d => d.slice(0, 7)));
  const kept = Object.fromEntries(Object.entries(prev?.days || {}).filter(([d]) => !months.has(d.slice(0, 7))));
  return { roles: next.roles.length ? next.roles : prev?.roles || [], days: { ...kept, ...next.days } };
}
// Osztályos beosztás: a 2. sorban a hetek ("6-10."), az A oszlopban osztályfejléc (NAGYBETŰS szóval),
// alatta soronként egy orvos (a cellákban heti megjegyzés), vagy SZAKORVOS sor (heti nevek),
// esetleg OSZTÁLYVEZETŐ sor.
const WEEK = /^\s*(\d{1,2})\s*[-–]\s*\d{1,2}\s*\.?\s*$/;
// az évet a táblázat nem tartalmazza: azt a kezdő hétfőt keressük, amelyre a hetek kezdőnapjai illenek
function weekDates(starts, today = new Date()) {
  let best = null;
  const d = new Date(Date.UTC(today.getFullYear() - 3, 0, 1));
  while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
  for (; d.getUTCFullYear() <= today.getFullYear() + 1; d.setUTCDate(d.getUTCDate() + 7)) {
    const list = starts.map((_, i) => new Date(+d + i * 7 * 864e5));
    const hits = list.filter((x, i) => x.getUTCDate() === starts[i]).length;
    const far = Math.abs(+list[list.length >> 1] - +today);
    if (!best || hits > best.hits || (hits === best.hits && far < best.far)) best = { hits, far, list };
  }
  return best && best.hits >= starts.length * .9 ? best.list.map(x => toDate(x)) : null;
}
function parseRota(sheets, hidden = []) {
  const months = {}, errors = [];
  sheets.forEach(({ rows }, s) => {
    const headRow = rows.findIndex(r => r.filter(c => WEEK.test(String(c ?? ''))).length >= 4);
    if (headRow < 0) return;
    const cols = rows[headRow].map((c, i) => ({ i, m: String(c ?? '').match(WEEK), label: String(c ?? '').trim().replace('-', '–') })).filter(c => c.m);
    const dates = weekDates(cols.map(c => +c.m[1]));
    if (!dates) return errors.push('A hetek fejlécéből nem lehet megállapítani a dátumokat.');
    const wards = [];
    let ward = null;
    const cell = v => String(v ?? '').trim().replace(/\s+/g, ' ');
    const weekly = r => cols.map((c, k) => [k, cell(r[c.i])]).filter(x => x[1]);
    rows.slice(headRow + 1).forEach((r, n) => {
      if (hidden[s]?.has(headRow + n + 2)) return;   // rejtett sor
      const name = cell(r[0]);
      if (!name) return;
      if (/^osztályvezető/i.test(name)) return ward?.heads.push([name, weekly(r), cell(r[1])]);
      if (/^szakorvos/i.test(name)) return ward?.spec.push(weekly(r));
      if (/\p{Lu}{4,}/u.test(name) || /emelet|\d\s*ágy/i.test(name)) return wards.push(ward = { ward: name, heads: [], spec: [], docs: [], notes: weekly(r) });
      if (ward) ward.docs.push({ name, notes: weekly(r) });
    });
    // hetek szétosztása hónapokra (egy hét mindkét hónapban látszik, ha átnyúlik)
    const inMonth = {};
    dates.forEach((d, k) => {
      for (const x of [d, toDate(new Date(Date.parse(d) + 4 * 864e5))]) {
        const m = x.slice(0, 7);
        inMonth[m] = inMonth[m] || new Set();   // az Apps Script nem ismeri a ||= jelet
        inMonth[m].add(k);
      }
    });
    for (const [month, weeks] of Object.entries(inMonth)) {
      const pick = list => list.filter(x => weeks.has(x[0])).map(([k, t]) => [cols[k].label, t]);
      months[month] = wards.map(w => {
        const spec = [...weeks].map(k => [cols[k].label, w.spec.map(row => row.find(x => x[0] === k)?.[1]).filter(Boolean)]).filter(x => x[1].length);
        const heads = [...new Set(w.heads.flatMap(([, list, fixed]) => {
          const own = list.filter(x => weeks.has(x[0])).map(x => x[1]);
          return own.length ? own : fixed ? [fixed] : [];
        }))];
        return { ward: w.ward, heads, spec, doctors: w.docs.map(d => ({ name: d.name, notes: pick(d.notes) })), notes: pick(w.notes) };
      });
    }
  });
  return { months, errors };
}
// rejtett sorok munkalaponként (a beolvasó könyvtár ezt nem adja át)
async function hiddenRows(file) {
  const buf = new Uint8Array(await file.arrayBuffer()), v = new DataView(buf.buffer), out = [];
  let end = buf.length - 22;
  while (end > 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  let at = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), len = v.getUint16(at + 28, true), local = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(buf.subarray(at + 46, at + 46 + len));
    at += 46 + len + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    const m = name.match(/^xl\/worksheets\/sheet(\d+)\.xml$/);
    if (!m) continue;
    const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    let part = new Blob([buf.subarray(from, from + size)]);
    if (method === 8) part = await new Response(part.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    const xml = await part.text();
    out[m[1] - 1] = new Set([...xml.matchAll(/<row [^>]*>/g)].filter(t => /\shidden="(1|true)"/.test(t[0])).map(t => +t[0].match(/\sr="(\d+)"/)?.[1]));
  }
  return out;
}
// "Dr. Nagy Zsolt" és az órarendi "N. Zsolt" ugyanaz a személy
function samePerson(full, short) {
  const clean = s => lowHu(fixName(s)).replace(/l[eé]n[aá]rt/g, m => m.slice(0, -1) + 'd').replace(/gergő(?!\p{L})/gu, 'gergely').replace(/\(.*?\)/g, ' ').replace(/\b(prof|dr|phd|med|habil)\b\.?/g, ' ').split(/[\s.]+/).filter(Boolean);
  const a = clean(full), b = clean(short);
  if (!a.length || !b.length) return false;
  if (a.join(' ') === b.join(' ')) return true;
  return b.length === 2 && b[0].length <= 2 && a.length >= 2 && a[0].startsWith(b[0]) && a.slice(1).includes(b[1]);
}

// Változó jelenléti kód: "K:<időpont>.<aláírás>". Az aláírás az óra adatait és az időpontot együtt védi.
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmacSign(secret, text) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name:'HMAC', hash:'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)));
}
const ROTATE = 20;   // ennyi másodpercenként új kód
async function lessonValue(secret, lesson, ms = Date.now()) {
  const t = Math.floor(ms / 1000).toString(36);
  return `${lesson} | K:${t}.${(await hmacSign(secret, `${lesson}|${t}`)).slice(0, 10)}`;
}
async function readCode(secret, value) {
  const m = String(value ?? '').trim().match(/^(.*) \| K:([0-9a-z]+)\.([\w-]{10})$/);
  if (!m) return { error: 'hiányzik a kód' };
  const [, lesson, t, sig] = m;
  if ((await hmacSign(secret, `${lesson}|${t}`)).slice(0, 10) !== sig) return { lesson, error: 'átírt vagy hamis kód' };
  return { lesson, time: parseInt(t, 36) * 1000 };
}

// Szem ikon minden jelszómező mellett (az appban és az admin oldalon). Ez a fájl az értesítési szkriptbe is bemásolódik,
// ott nincs document, ezért a feltétel.
if (typeof document !== 'undefined') (() => {
  const eye = off => '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">'
    + '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>' + (off ? '<path d="M4 4l16 16"/>' : '') + '</svg>';
  document.querySelectorAll('input[type=password]').forEach(input => {
    const wrap = document.createElement('span'), button = document.createElement('button');
    wrap.className = 'pwwrap'; button.type = 'button'; button.className = 'eye';
    const set = show => {
      input.type = show ? 'text' : 'password';
      button.innerHTML = eye(show);
      button.setAttribute('aria-label', show ? 'Jelszó elrejtése' : 'Jelszó megjelenítése');
    };
    input.before(wrap); wrap.append(input, button); set(false);
    button.onclick = () => set(input.type === 'password');
    input.form?.addEventListener('submit', () => set(false));   // belépéskor újra elrejtve
  });
})();

// reggeli levelek: minden óranapra és alcsoportra egy kész levéltörzs, a kulcs „éééé-hh-nn|alcsoport” (a Google levélkészítő használja)
const WEEKDAYS = ['vasárnap','hétfő','kedd','szerda','csütörtök','péntek','szombat'];
function morningMails(events, materials, appUrl) {
  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const link = (url, text) => `<a href="${esc(url)}">${esc(text)}</a>`;
  const material = m => {
    if (m.url) return `<li>${link(m.url, m.name)}</li>`;
    if (m.text) return `<li>${esc(m.name)}<ol>${m.text.split('\n').map(t => t.trim().replace(/^\d{1,3}[.)]\s+/, '')).filter(Boolean).map(t => `<li>${esc(t)}</li>`).join('')}</ol></li>`;
    return `<li>${esc(m.name)} – ${link(appUrl, 'az appban nyitható meg')}</li>`;
  };
  const list = items => items.length ? `<ul>${items.map(material).join('')}</ul>` : '';
  const general = materials.filter(m => !m.title);
  const out = {};
  for (const g of [...new Set(events.flatMap(e => e.groups))].filter(g => !isAll(g))) {
    const mine = events.filter(e => e.title !== 'Ebédszünet' && e.groups.some(x => x === g || isAll(x)));
    const days = [...new Set(mine.map(e => e.date))].sort();
    days.forEach((date, i) => {
      const left = days.length - i - 1;
      const [y, mo, d] = date.split('-').map(Number);   // a Google-szkript nem ismeri a magyar dátumformát
      const day = `${y}. ${MONTHS[mo - 1]} ${d}., ${WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()]}`;
      const lessons = mine.filter(e => e.date === date).sort((a, b) => a.start.localeCompare(b.start)).map(e =>
        `<p><b>${e.allDay ? 'Egész nap' : `${e.start}–${e.end}`} · ${esc(e.title)}</b>`
        + (e.place ? `<br>Helyszín: ${esc(e.place)}` : '')
        + (e.teachers.length ? `<br>Oktató: ${esc(e.teachers.join(', '))}` : '')
        + (e.link ? `<br>${link(e.link, 'Az óra linkje')}` : '')
        + `</p>` + list(materials.filter(m => m.title === e.title)));
      out[`${date}|${g}`] = `<p>${esc(day)} – a blokk ${i + 1}. napja, ${left ? `utána még ${left} nap van hátra.` : 'ez az utolsó nap.'}</p>`
        + `<h3>Mai óráid</h3>${lessons.join('')}`
        + (general.length ? `<h3>Általános segédanyagok</h3>${list(general)}` : '')
        + `<p>${link(appUrl, 'Az app megnyitása')}</p>`
        + `<p style="color:#777;font-size:12px">Ha nem kérsz több ilyen levelet: az appban Beállítások (fogaskerék) → „Nem kérek reggeli összefoglaló emailt”.</p>`;
    });
  }
  return out;
}
