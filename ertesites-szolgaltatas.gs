// Belgyógyászat 5. év – reggeli értesítés az oktatóknak (Google Apps Script)
// Külön projektként kell létrehozni a script.google.com oldalon. A kódot az admin oldal állítja össze
// (ez a sablon, az aláíró könyvtár és az app táblázat-értelmező függvényei), ezért onnan másold ki.
const KEY = '__KULCS__';   // csak a bejelentkezett oktatói app ismeri
const PRIVATE = '__VAPID__';   // az értesítések aláíró kulcsa
const EXAMS_API = '__VIZSGA_API__', EXAMS_KEY = '__VIZSGA_KULCS__';
const FILE = 'orarend_magyar_blokk_4';   // az órarend táblázat neve a Drive-on
const APP = 'https://miklossoma.github.io/orarend/';
const ZONE = 'Europe/Budapest';

// EZT FUTTASD LE EGYSZER a szerkesztőben: engedélyt kér, beállítja a reggeli időzítést, és ellenőrzi a táblázatokat.
function beallitas() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'reggel') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('reggel').timeBased().atHour(7).nearMinute(0).everyDays(1).inTimezone(ZONE).create();
  book2_();
  console.log('Időzítés beállítva: minden nap 7:00 körül.');
  console.log('Órarend: ' + lessons_().length + ' óra.');
  console.log('Vizsgák: ' + (EXAMS_API ? exams_().length + ' munkalap.' : 'nincs beállítva.'));
  UrlFetchApp.getRequest(APP);   // az értesítés küldéséhez szükséges engedély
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

// a nap adatai egyszer töltődnek be; ha a vizsgák nem elérhetők, az órák akkor is kimennek
function day_() {
  const date = today_();
  let lessons = [], sheets = [], failed = [];
  try { lessons = lessons_().filter(e => e.date === date && e.title !== 'Ebédszünet'); } catch (err) { console.error(err); failed.push('órarend'); }
  try { sheets = exams_(); } catch (err) { console.error(err); failed.push('vizsgák'); }
  return { date, lessons, sheets, failed };
}

// egy oktató aznapi összefoglalója; null, ha nincs eseménye
function summary_(teacher, day) {
  const items = day.lessons.filter(e => teacherNames(e.teachers).includes(teacher)).map(e => ({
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
  sheet.getRange('A:F').setNumberFormat('@');
  sheet.appendRow(['Oktató', 'Eszköz', 'Feliratkozott', 'Nap', 'Cím', 'Szöveg']);
  props.setProperty('subs', sheet.getParent().getId());
  return sheet;
}
const subs_ = sheet => sheet.getDataRange().getDisplayValues().slice(1);

// csak a böngészők értesítési szolgáltatásainak küld
const ENDPOINT = /^https:\/\/(fcm\.googleapis\.com|[\w-]+(\.[\w-]+)*\.push\.apple\.com|[\w-]+(\.[\w-]+)*\.push\.services\.mozilla\.com|[\w-]+(\.[\w-]+)*\.notify\.windows\.com)\/[^\s]{1,1000}$/;

const bytes_ = text => Uint8Array.from(Utilities.newBlob(text).getBytes(), b => b & 255);
const b64_ = bytes => Utilities.base64EncodeWebSafe(Array.from(bytes, b => (b > 127 ? b - 256 : b))).replace(/=+$/, '');
const privateKey_ = () => Uint8Array.from(PRIVATE.match(/../g), h => parseInt(h, 16));
const publicKey_ = () => b64_(NOBLE.p256.getPublicKey(privateKey_(), false));

// üres értesítés: a tartalmat az app a saját szkriptünktől kéri le
function push_(endpoint) {
  const head = b64_(bytes_(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claim = b64_(bytes_(JSON.stringify({ aud: endpoint.match(/^https:\/\/[^/]+/)[0], exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: APP })));
  const signature = NOBLE.p256.sign(NOBLE.sha256(bytes_(head + '.' + claim)), privateKey_()).toCompactRawBytes();
  return UrlFetchApp.fetch(endpoint, {
    method: 'post', muteHttpExceptions: true,
    headers: { Authorization: 'vapid t=' + head + '.' + claim + '.' + b64_(signature) + ', k=' + publicKey_(), TTL: '43200', Urgency: 'high' },
  }).getResponseCode();
}

// EZT indítja minden reggel az időzítő
function reggel() {
  const day = day_(), sheet = book2_(), rows = subs_(sheet), gone = [];
  rows.forEach((r, i) => {
    const s = summary_(r[0], day);
    if (!s) return;
    sheet.getRange(i + 2, 4, 1, 3).setValues([[day.date, s.title, s.body]]);
    SpreadsheetApp.flush();
    try {
      const status = push_(r[1]);
      if (status === 404 || status === 410) gone.push(i + 2);
      else if (status >= 300) console.error(r[0] + ': a küldés hibakódja ' + status);
    } catch (err) { console.error(r[0] + ': ' + err); }
  });
  gone.reverse().forEach(n => sheet.deleteRow(n));
  if (day.failed.length) throw new Error('Nem olvasható: ' + day.failed.join(', '));   // erről a Google e-mailt küld
}

function reply_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return reply_({ ok: true, service: 'ertesites' }); }

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.a === 'conf') return reply_({ ok: true, pub: publicKey_() });
    if (!ENDPOINT.test(q.endpoint || '')) return reply_({ ok: false, error: q.key === KEY ? 'ismeretlen eszköz' : 'nincs jogosultság' });
    // az értesítés szövegét a készülék a saját (titkos) címével kérheti le
    if (q.a === 'msg') {
      const row = subs_(book2_()).find(r => r[1] === q.endpoint);
      return reply_(row && row[3] === today_() ? { ok: true, title: row[4], body: row[5] } : { ok: false });
    }
    if (q.key !== KEY) return reply_({ ok: false, error: 'nincs jogosultság' });
    lock.waitLock(20000);
    const sheet = book2_(), i = subs_(sheet).findIndex(r => r[1] === q.endpoint);
    if (q.a === 'unsub') {
      if (i >= 0) sheet.deleteRow(i + 2);
      return reply_({ ok: true });
    }
    if (q.a === 'sub') {
      if (!/^[^=+\-@][^\n]{0,60}$/.test(q.teacher || '')) return reply_({ ok: false, error: 'hibás név' });
      if (i < 0) sheet.appendRow([q.teacher, q.endpoint, today_(), '', '', '']);
      else sheet.getRange(i + 2, 1).setValue(q.teacher);
      return reply_({ ok: true });
    }
    if (q.a === 'test') {
      if (i < 0) return reply_({ ok: false, error: 'nincs feliratkozva' });
      const day = day_(), s = summary_(subs_(sheet)[i][0], day) || { title: 'Próbaértesítés', body: 'Működik. Ma nincs órád vagy vizsgád.' };
      sheet.getRange(i + 2, 4, 1, 3).setValues([[day.date, s.title, s.body]]);
      SpreadsheetApp.flush();
      const status = push_(q.endpoint);
      return reply_(status < 300 ? { ok: true } : { ok: false, error: 'küldési hiba ' + status });
    }
    return reply_({ ok: false, error: 'ismeretlen kérés' });
  } catch (err) {
    console.error(err);
    return reply_({ ok: false, error: 'hiba' });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
