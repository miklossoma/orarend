// Belgyógyászat 5. év – órarend Google Táblázatból (Google Apps Script)
// Külön projektként kell létrehozni a script.google.com oldalon, azzal a fiókkal, amelyik látja a táblázatot.
// A táblázatot csak olvassa. Az órarendet csak annak adja ki, aki ismeri a „Kód” cella mellé írt kódot.
const FILE = 'orarend_magyar_blokk_4';   // a táblázat neve a Drive-on

// EZT FUTTASD LE EGYSZER a szerkesztőben: engedélyt kér, és kiírja, mit talált.
function proba() {
  const t = read_();
  console.log('Táblázat rendben: ' + t.rows.length + ' sor. Kód cella: ' + (t.code ? 'megvan' : 'NINCS'));
}

function book_() {
  const files = DriveApp.getFilesByName(FILE);
  let best = null;
  while (files.hasNext()) {
    const f = files.next();
    if (f.getMimeType() !== 'application/vnd.google-apps.spreadsheet' || f.isTrashed()) continue;
    if (!best || f.getLastUpdated() > best.getLastUpdated()) best = f;
  }
  if (!best) throw new Error('nincs tábla');
  return SpreadsheetApp.openById(best.getId());
}

function read_() {
  const book = book_(), zone = book.getSpreadsheetTimeZone();
  for (const sheet of book.getSheets()) {
    if (sheet.isSheetHidden()) continue;
    const range = sheet.getDataRange(), values = range.getValues(), shown = range.getDisplayValues();
    if (!shown.some(r => /^\s*mikor\?\s*$/i.test(r[1] || '') && /^\s*mi\?\s*$/i.test(r[2] || ''))) continue;
    let code = '';
    const hide = [];
    shown.forEach((row, r) => row.forEach((text, c) => {
      const label = text.match(/^\s*kód\s*:?\s*(.*)$/i);
      if (!label || code) return;
      // „Kód” | érték a jobb oldali cellában (vagy „Kód: érték” egy cellában)
      const here = /^\s*kód\s*:/i.test(text) ? label[1].trim() : '';
      const value = here || (label[1] ? '' : String(row[c + 1] || '').trim());
      if (value) { code = value; hide.push([r, c], [r, c + 1]); }
    }));
    const rows = shown.map((row, r) => row.map((text, c) => {
      if (hide.some(h => h[0] === r && h[1] === c) || (code && text.trim() === code)) return '';
      const v = values[r][c];
      return v instanceof Date && v.getFullYear() > 1900 ? { d: Utilities.formatDate(v, zone, 'yyyy-MM-dd') } : text;
    }));
    return { code, rows };
  }
  throw new Error('nincs fejléc');
}

// a táblázatot legfeljebb percenként olvassa újra, akárhányan kérik
function cached_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('t');
  if (hit) return JSON.parse(hit);
  const t = read_();
  const text = JSON.stringify(t);
  if (text.length < 90000) cache.put('t', text, 60);
  return t;
}

const proof_ = code => Utilities.base64EncodeWebSafe(
  Utilities.computeHmacSha256Signature('orarend-tabla', code.normalize(), Utilities.Charset.UTF_8)).replace(/=+$/, '');

function reply_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return reply_({ ok: true, service: 'orarend' }); }

function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.a !== 'timetable') return reply_({ ok: false, error: 'ismeretlen kérés' });
    const t = cached_();
    if (!t.code) return reply_({ ok: false, error: 'nincs kód' });
    if (q.proof !== proof_(t.code)) return reply_({ ok: false, error: 'nincs jogosultság' });
    return reply_({ ok: true, rows: t.rows });
  } catch (err) {
    console.error(err);
    return reply_({ ok: false, error: /^nincs (tábla|fejléc)$/.test(err.message) ? err.message : 'hiba' });
  }
}
