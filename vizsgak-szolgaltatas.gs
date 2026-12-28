// Belgyógyászat 5. év – vizsgák Google Táblázatból (Google Apps Script)
// Külön projektként kell létrehozni a script.google.com oldalon; a táblázathoz elég olvasási jog.
// A táblázat látható munkalapjait adja át az oktatói appnak. A táblázatban nem módosít semmit.
const KEY = '__KULCS__';   // csak a bejelentkezett oktatói app ismeri
const SHEET = '__TABLA__';   // a vizsgatáblázat azonosítója

// EZT FUTTASD LE EGYSZER a szerkesztőben: engedélyt kér, és kiírja, mit talált.
function proba() {
  read_().forEach(s => console.log(s.name + ' – ' + s.rows.length + ' sor'));
}

function read_() {
  const book = SpreadsheetApp.openById(SHEET), zone = book.getSpreadsheetTimeZone();
  return book.getSheets()
    .filter(sheet => !sheet.isSheetHidden())
    .map(sheet => {
      const range = sheet.getDataRange(), values = range.getValues();
      // a dátumként beírt cellák egységes alakban mennek (éééé-hh-nn), a többi úgy, ahogy a táblázatban látszik
      const rows = range.getDisplayValues().map((row, r) => row.map((text, c) => {
        const v = values[r][c];
        return v instanceof Date && v.getFullYear() > 1900 ? Utilities.formatDate(v, zone, 'yyyy-MM-dd') : text;
      }));
      return { name: sheet.getName(), rows };
    });
}

function reply_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return reply_({ ok: true, service: 'vizsgak' }); }

function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.a !== 'exams' || q.key !== KEY) return reply_({ ok: false, error: 'nincs jogosultság' });
    return reply_({ ok: true, sheets: read_() });
  } catch (err) {
    console.error(err);
    return reply_({ ok: false, error: 'hiba' });
  }
}
