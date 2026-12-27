// Belgyógyászat 5. év – vizsgák Google Táblázatból (Google Apps Script)
// Ezt a kódot a vizsgatáblázatban kell megnyitni: Bővítmények → Apps Script.
// A táblázat látható munkalapjait adja át az oktatói appnak. A táblázatban nem módosít semmit.
const KEY = '__KULCS__';   // csak a bejelentkezett oktatói app ismeri

// EZT FUTTASD LE EGYSZER a szerkesztőben: engedélyt kér, és kiírja, mit talált.
function proba() {
  read_().forEach(s => console.log(s.name + ' – ' + s.rows.length + ' sor'));
}

function read_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheets()
    .filter(sheet => !sheet.isSheetHidden())
    .map(sheet => ({
      name: sheet.getName(),
      rows: sheet.getDataRange().getDisplayValues().filter(row => row.some(cell => cell !== '')),
    }));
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
