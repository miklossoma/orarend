// Belgyógyászat 5. év – órarend Google Táblázatból (Google Apps Script)
// Külön projektként kell létrehozni a script.google.com oldalon, azzal a fiókkal, amelyik látja a táblázatot.
// A táblázatot csak olvassa. Az órarendet csak annak adja ki, aki ismeri a „Kód” cella mellé írt kódot.
// A táblázatok neve a Drive-on: orarend_magyar_blokk_4, orarend_angol_blokk_4, orarend_nemet_blokk_4.
// Képzésenként mindig a legnagyobb blokkszámú számít. A jelszó (a „Kód” cella) a magyar táblázatból való.
const FILE = 'orarend_magyar_blokk';

// EZT FUTTASD LE EGYSZER a szerkesztőben: engedélyt kér, és kiírja, mit talált.
function proba() {
  try {
    const t = read_();
    console.log('Táblázat rendben: ' + t.rows.length + ' sor. Kód cella: ' + (t.code ? 'megvan' : 'NINCS'));
  } catch (err) {
    if (err.message !== 'nincs tábla') throw err;
    // megmutatja, milyen hasonló nevű fájlokat lát ez a fiók
    console.log('Nem találom a „' + FILE + '” nevű Google Táblázatot. Fiók: ' + Session.getEffectiveUser().getEmail());
    const found = similar_();
    found.forEach(f => console.log('– ' + f.getName() + (f.getMimeType() === SHEET_TYPE ? ' (Google Táblázat)' : ' (Excel-fájl: mentsd el Google Táblázatként)')));
    if (!found.length) console.log('Ez a fiók egyetlen „orarend” vagy „blokk” nevű táblázatot sem lát.');
  }
}

const SHEET_TYPE = 'application/vnd.google-apps.spreadsheet';
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
// ékezet, kis-nagybetű, szóköz, aláhúzás és .xlsx végződés nem számít
const plain_ = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\.xlsx$/, '').replace(/[^a-z0-9]/g, '');

function files_(type) {
  const it = DriveApp.searchFiles("mimeType = '" + type + "' and trashed = false"), out = [];
  while (it.hasNext()) out.push(it.next());
  return out;
}
const PROGRAM_NAMES = ['magyar', 'angol', 'nemet'];
const similar_ = () => [...files_(SHEET_TYPE), ...files_(XLSX_TYPE)].filter(f => /orarend|blokk/.test(plain_(f.getName())));

function book_(program) {
  // a blokkszám a „blokk” utáni első szám; utána állhat bármi (pl. orarend_angol_blokk_3_1 → 3)
  const name = new RegExp('^\\s*orarend[\\W_]*' + (program || 'magyar') + '[\\W_]*blokk[\\W_]*(\\d+)');
  const nr = f => Number((f.getName().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(name) || [])[1]);
  const best = files_(SHEET_TYPE).filter(f => nr(f))
    .sort((a, b) => nr(b) - nr(a) || b.getLastUpdated() - a.getLastUpdated())[0];
  if (!best) throw new Error('nincs tábla');
  return SpreadsheetApp.openById(best.getId());
}

function read_(program) {
  const book = book_(program), zone = book.getSpreadsheetTimeZone();
  for (const sheet of book.getSheets()) {
    if (sheet.isSheetHidden()) continue;
    const range = sheet.getDataRange(), values = range.getValues(), shown = range.getDisplayValues();
    if (!shown.some(r => /^\s*(mikor|when|wann)\?\s*$/i.test(r[1] || '') && /^\s*(mi|what|was)\?\s*$/i.test(r[2] || ''))) continue;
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
function cached_(program) {
  const cache = CacheService.getScriptCache(), hit = cache.get('t-' + program);
  if (hit) return JSON.parse(hit);
  const t = read_(program);
  const text = JSON.stringify(t);
  if (text.length < 90000) cache.put('t-' + program, text, 60);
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
    const program = PROGRAM_NAMES.indexOf(q.program) >= 0 ? q.program : 'magyar';
    const main = cached_('magyar');
    if (!main.code) return reply_({ ok: false, error: 'nincs kód' });
    if (q.proof !== proof_(main.code)) return reply_({ ok: false, error: 'nincs jogosultság' });
    return reply_({ ok: true, program, rows: program === 'magyar' ? main.rows : cached_(program).rows });
  } catch (err) {
    console.error(err);
    return reply_({ ok: false, error: /^nincs (tábla|fejléc)$/.test(err.message) ? err.message : 'hiba' });
  }
}
