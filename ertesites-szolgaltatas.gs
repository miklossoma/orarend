// Belgyógyászat 5. év – reggeli értesítés az oktatóknak (Google Apps Script)
// Külön projektként kell létrehozni a script.google.com oldalon. A kódot az admin oldal állítja össze
// (ez a sablon és az app táblázat-értelmező függvényei), ezért onnan másold ki.
// A küldés Firebase Cloud Messaginggel történik. A Firebase szolgáltatásfiók kulcsát (a letöltött JSON teljes
// tartalmát) a Projektbeállítások > Szkripttulajdonságok közé írd be SERVICE_ACCOUNT néven. Máshova ne másold.
const KEY = '__KULCS__';   // csak a bejelentkezett oktatói app ismeri
const EXAMS_API = '__VIZSGA_API__', EXAMS_KEY = '__VIZSGA_KULCS__';
const FILE = 'orarend_magyar_blokk_4';   // az órarend táblázat neve a Drive-on
const APP = 'https://miklossoma.github.io/orarend/';
const ZONE = 'Europe/Budapest';

// EZT FUTTASD LE EGYSZER a szerkesztőben: engedélyt kér, beállítja a reggeli időzítést, és ellenőrzi a táblázatokat.
function beallitas() {
  ScriptApp.getProjectTriggers().forEach(t => { if (['reggel', 'parbajEmlekezteto'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('parbajEmlekezteto').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('reggel').timeBased().atHour(7).nearMinute(0).everyDays(1).inTimezone(ZONE).create();
  book2_();
  console.log('Firebase projekt: ' + account_().project_id);
  token_();
  console.log('Időzítés beállítva: minden nap 7:00 körül.');
  console.log('Órarend: ' + lessons_().length + ' óra.');
  console.log('Vizsgák: ' + (EXAMS_API ? exams_().length + ' munkalap.' : 'nincs beállítva.'));
}

const today_ = () => Utilities.formatDate(new Date(), ZONE, 'yyyy-MM-dd');

function lessons_() {
  const t = sheetTimetable(read_().rows);
  if (!t) throw new Error('Az órarend táblázat nem olvasható.');
  return t.events;
}

function exams_() {
  if (!EXAMS_API) return [];
  const res = UrlFetchApp.fetch(EXAMS_API, { method: 'post', contentType: 'text/plain', payload: JSON.stringify({ a: 'exams', key: EXAMS_KEY }) });
  const out = JSON.parse(res.getContentText());
  if (!out.ok) throw new Error('A vizsgaszolgáltatás nem válaszol: ' + out.error);
  return out.sheets;
}

// Tesztórák (ugyanazok, mint az appban): minden feliratkozott oktatónak; 2026.12.31. után maguktól elmaradnak
const TEST_TITLES = ["Közös bevezető", "Hema szeminárium A vérkép elemzés rutinja", "Infektológia Bevezető szeminárium", "Hema szeminárium Sejtes terápiák", "Propedeutika ismétlés", "Hema gyak SCT", "Hema gyak acut leukaemia", "Hema gyak anaemia", "Ágyrajáró 1.", "Lázas beteg OSCE gyakorló", "Hema gyak kúra", "Hema gyak neutropenia"];
const TEST_PLACES = ['Tanterem', 'Haynal terem', 'MSD terem', 'Baross 2. emelet', 'Könyvtár', 'B épület', 'G épület', 'Bőr klinika'];
function testLessons_(date) {
  const d = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].indexOf(date);
  if (d < 0) return [];
  return [['08:00', '09:00'], ['12:00', '13:00'], ['18:00', '19:00']].map((t, n) => ({ date, start: t[0], end: t[1],
    title: 'Teszt – ' + TEST_TITLES[d * 3 + n], place: TEST_PLACES[(d * 3 + n) % TEST_PLACES.length], teachers: [], allTeachers: true }));
}

// a nap adatai egyszer töltődnek be; ha a vizsgák nem elérhetők, az órák akkor is kimennek
function day_() {
  const date = today_();
  let lessons = [], sheets = [], failed = [];
  try { lessons = lessons_().filter(e => e.date === date && e.title !== 'Ebédszünet'); } catch (err) { console.error(err); failed.push('órarend'); }
  try { sheets = exams_(); } catch (err) { console.error(err); failed.push('vizsgák'); }
  lessons = lessons.concat(testLessons_(date));
  return { date, lessons, sheets, failed };
}

// egy oktató aznapi összefoglalója; null, ha nincs eseménye
function summary_(teacher, day) {
  const items = day.lessons.filter(e => e.allTeachers || teacherNames(e.teachers).includes(teacher)).map(e => ({
    at: e.allDay ? '' : e.start,
    text: (e.allDay ? 'Egész nap: ' : e.start + '–' + e.end + ' ') + e.title + (e.place ? ' – ' + e.place : ''),
  }));
  findExams(day.sheets, teacher, day.date).filter(e => e.date === day.date).forEach(e => items.push({
    at: e.time.padStart(5, '0'),
    text: (e.time ? e.time + ' ' : '') + e.title + (/^gyak/i.test(e.role) ? ' (gyak)' : ''),
  }));
  if (!items.length) return null;
  items.sort((a, b) => a.at.localeCompare(b.at));
  return { title: 'Ma ' + items.length + ' eseményed van', body: items.map(i => i.text).join('\n') };
}

// feliratkozások: saját, meg nem osztott táblázatban
function book2_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('subs');
  if (id) return SpreadsheetApp.openById(id).getSheets()[0];
  const sheet = SpreadsheetApp.create('BHK értesítések').getSheets()[0];
  sheet.getRange('A:C').setNumberFormat('@');
  sheet.appendRow(['Oktató', 'Eszköz', 'Feliratkozott']);
  props.setProperty('subs', sheet.getParent().getId());
  return sheet;
}
const subs_ = sheet => sheet.getDataRange().getDisplayValues().slice(1);

const TOKEN = /^[\w:-]{50,4096}$/;

function account_() {
  const text = PropertiesService.getScriptProperties().getProperty('SERVICE_ACCOUNT');
  if (!text) throw new Error('Hiányzik a SERVICE_ACCOUNT szkripttulajdonság.');
  return JSON.parse(text);
}

// belépés a szolgáltatásfiókkal; a kapott jegy 50 percig megmarad
function token_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('fcm');
  if (hit) return hit;
  const sa = account_(), now = Math.floor(Date.now() / 1000);
  const b64 = v => Utilities.base64EncodeWebSafe(v).replace(/=+$/, '');
  const unsigned = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64(JSON.stringify({ iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const jwt = unsigned + '.' + b64(Utilities.computeRsaSha256Signature(unsigned, sa.private_key));
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt } });
  const out = JSON.parse(res.getContentText());
  if (!out.access_token) throw new Error('A szolgáltatásfiók belépése nem sikerült: ' + (out.error_description || out.error));
  cache.put('fcm', out.access_token, 3000);
  return out.access_token;
}

// egy értesítés elküldése; hiba esetén a Firebase válaszát adja vissza
function push_(token, s, extra) {
  const res = UrlFetchApp.fetch('https://fcm.googleapis.com/v1/projects/' + account_().project_id + '/messages:send', {
    method: 'post', muteHttpExceptions: true, contentType: 'application/json', headers: { Authorization: 'Bearer ' + token_() },
    payload: JSON.stringify({ message: { token, data: Object.assign({ title: s.title, body: s.body }, extra || {}), webpush: { headers: { Urgency: 'high', TTL: '43200' } } } }),
  });
  const status = res.getResponseCode(), text = res.getContentText();
  return { ok: status === 200, gone: status === 404 || /UNREGISTERED|not a valid FCM registration token/i.test(text),
    error: status === 200 ? '' : status + ' ' + ((JSON.parse(text || '{}').error || {}).message || '') };
}

// EZT indítja minden reggel az időzítő
function reggel() {
  const day = day_(), sheet = book2_(), rows = subs_(sheet), gone = [];
  rows.forEach((r, i) => {
    const s = summary_(r[0], day);
    if (!s) return;
    try {
      const sent = push_(r[1], s);
      if (sent.gone) gone.push(i + 2);
      else if (!sent.ok) console.error(r[0] + ': ' + sent.error);
    } catch (err) { console.error(r[0] + ': ' + err); }
  });
  gone.reverse().forEach(n => sheet.deleteRow(n));
  if (day.failed.length) throw new Error('Nem olvasható: ' + day.failed.join(', '));   // erről a Google e-mailt küld
}

// ---------- kártyapárbaj: „te jössz” értesítés ----------
// Szobánként a két eszközazonosító a szkript tulajdonságai között, név nélkül; a játszma végén törlődik (a szobakód 30 napig marad meg jelzőnek).
const ROOM = /^[A-Z]{6}$/;
const DUEL_TEXT = {
  belepett: ['Elfogadták a meghívásodat', 'A kártyapárbaj elindult.'],
  jossz: ['Te jössz a kártyapárbajban', 'Az ellenfeled lépett.'],
  vege: ['Véget ért a kártyapárbaj', 'Nyisd meg az eredményért.'],
};
function duel_(q) {
  if (q.a === 'parbaj-proba') return TOKEN.test(q.token || '') ? { ok: true } : { ok: false, error: 'ismeretlen eszköz' };
  if (!ROOM.test(q.kod || '') || (q.ki !== 'h' && q.ki !== 'v')) return { ok: false, error: 'hibás kérés' };
  const props = PropertiesService.getScriptProperties(), name = 'pb_' + q.kod, room = JSON.parse(props.getProperty(name) || '{}');
  if (q.a === 'parbaj-kesz') {
    props.setProperty(name, JSON.stringify({ kesz: 1, t: room.t || Date.now(), h: room.h, v: room.v }));
    return { ok: true };
  }
  if (q.a === 'parbaj-fel') {
    if (!TOKEN.test(q.token || '')) return { ok: false, error: 'ismeretlen eszköz' };
    const all = props.getProperties(), old = Date.now() - 30 * 864e5;
    Object.keys(all).forEach(k => { if (k.indexOf('pb_') === 0 && JSON.parse(all[k]).t < old) props.deleteProperty(k); });
    if (room.kesz) return { ok: true };   // lezárt játszmához nem jegyzünk be újra
    room[q.ki] = q.token; room.t = Date.now();
    props.setProperty(name, JSON.stringify(room));
    return { ok: true };
  }
  if (q.a === 'parbaj-szol') {
    const text = DUEL_TEXT[q.mit], token = room[q.ki === 'h' ? 'v' : 'h'];
    if (!text) return { ok: false, error: 'hibás kérés' };
    if (token) {
      const limit = q.mit !== 'vege' && Number(q.ora) > 0 ? ' ' + Math.round(Number(q.ora)) + ' órád van lépni.' : '';
      const sent = push_(token, { title: text[0], body: text[1] + (q.mit === 'jossz' ? limit : '') + ' (' + q.kod + ')' }, { parbaj: q.kod });
      if (!sent.ok && !sent.gone) console.error('párbaj: ' + sent.error);
    }
    if (q.mit === 'vege') props.setProperty(name, JSON.stringify({ kesz: 1, t: room.t || Date.now() }));
    return { ok: true };
  }
  return { ok: false, error: 'ismeretlen kérés' };
}

// 10 percenként fut: aki soron van egy levelező játszmában, a határidő előtt kb. 1 órával emlékeztetőt kap
const REMIND_MS = 65 * 60000;
function room_(kod) {
  const project = account_().project_id;
  const urls = ['https://' + project + '-default-rtdb.europe-west1.firebasedatabase.app', 'https://' + project + '-default-rtdb.firebaseio.com'];
  for (let i = 0; i < urls.length; i++) {
    const res = UrlFetchApp.fetch(urls[i] + '/szobak/' + kod + '.json', { muteHttpExceptions: true });
    if (res.getResponseCode() === 200) return { data: JSON.parse(res.getContentText()) };
  }
  return null;   // most nem olvasható: legközelebb újra
}
// kinek a köre tart, és mikor kezdődött (a körök a „Kör vége” lépésnél váltanak); null, ha nincs mire emlékeztetni
function turn_(room) {
  if (!room.host || !room.vendeg || room.felad) return null;
  const host = JSON.parse(room.host), limit = (host.o || 0) * 3600000, time = room.ido || {}, moves = room.lepesek || {};
  if (!limit || !time.v) return null;
  let key = 'v', side = 0;
  for (let n = 0; moves['l' + n]; n++) {
    if (time['l' + n] - time[key] > limit) return null;   // már lejárt
    if (JSON.parse(moves['l' + n]).l === 'vege') { side = 1 - side; key = 'l' + n; }
  }
  return { key, who: side === (host.mag & 1) ? 'h' : 'v', end: time[key] + limit };
}
function parbajEmlekezteto() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const props = PropertiesService.getScriptProperties(), all = props.getProperties();
    Object.keys(all).filter(k => k.indexOf('pb_') === 0).forEach(name => {
      try {
        const entry = JSON.parse(all[name]);
        if (entry.kesz) return;
        const kod = name.slice(3), found = room_(kod);
        if (!found) return;
        if (!found.data) return props.deleteProperty(name);
        const turn = turn_(found.data);
        if (!turn || entry.szolt === turn.key || !entry[turn.who]) return;
        const left = turn.end - Date.now();
        if (left <= 0 || left > REMIND_MS) return;
        const sent = push_(entry[turn.who], { title: 'Hamarosan lejár az időd', body: 'Körülbelül ' + Math.max(1, Math.round(left / 60000)) + ' perced van lépni a kártyapárbajban. (' + kod + ')' }, { parbaj: kod });
        if (sent.ok || sent.gone) { entry.szolt = turn.key; props.setProperty(name, JSON.stringify(entry)); }
        else console.error('párbaj: ' + sent.error);
      } catch (err) { console.error(name + ': ' + err); }
    });
  } finally {
    lock.releaseLock();
  }
}

function reply_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return reply_({ ok: true, service: 'ertesites' }); }

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.a === 'conf') return reply_({ ok: true, project: account_().project_id });
    if (q.key !== KEY) return reply_({ ok: false, error: 'nincs jogosultság' });
    lock.waitLock(20000);
    if (String(q.a).indexOf('parbaj-') === 0) return reply_(duel_(q));
    if (!TOKEN.test(q.token || '')) return reply_({ ok: false, error: 'ismeretlen eszköz' });
    const sheet = book2_(), i = subs_(sheet).findIndex(r => r[1] === q.token);
    if (q.a === 'unsub') {
      if (i >= 0) sheet.deleteRow(i + 2);
      return reply_({ ok: true });
    }
    if (q.a === 'sub') {
      if (!/^[^=+\-@][^\n]{0,60}$/.test(q.teacher || '')) return reply_({ ok: false, error: 'hibás név' });
      if (i < 0) sheet.appendRow([q.teacher, q.token, today_()]);
      else sheet.getRange(i + 2, 1).setValue(q.teacher);
      return reply_({ ok: true });
    }
    if (q.a === 'test') {
      if (i < 0) return reply_({ ok: false, error: 'nincs feliratkozva' });
      const day = day_(), s = summary_(subs_(sheet)[i][0], day) || { title: 'Próbaértesítés', body: 'Működik. Ma nincs órád vagy vizsgád.' };
      const sent = push_(q.token, s);
      return reply_(sent.ok ? { ok: true } : { ok: false, error: 'Firebase: ' + sent.error });
    }
    return reply_({ ok: false, error: 'ismeretlen kérés' });
  } catch (err) {
    console.error(err);
    return reply_({ ok: false, error: String(err.message || 'hiba').slice(0, 200) });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
