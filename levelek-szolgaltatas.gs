// Belgyógyászat 5. év – reggeli levelek készítése (Google Apps Script)
// Minden reggel a Google-táblázat friss állapotából összeállítja az aznapi leveleket alcsoportonként, és a
// levelek.txt fájlt elküldi az egyetemi címedre. A hallgatóknak a Power Automate küldi tovább; hallgatói adat ide nem kerül.
const CIM = 'IDE-AZ-EGYETEMI-CIMED';          // <-- ezt az egy sort írd át
const APP_URL = '__APP__';
const TARGY = 'BHK-levelek';
const ANYAG_FAJL = 'bhk-levelek-anyagok.json';

// EZT FUTTASD LE EGYSZER a szerkesztőben: engedélyt kér, beállítja a reggeli időzítést, és küld egy próbát.
function beallitas() {
  if (CIM.indexOf('@') < 0) throw new Error('Írd át a CIM sort az egyetemi e-mail címedre.');
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('reggel').timeBased().atHour(6).nearMinute(30).everyDays(1).inTimezone('Europe/Budapest').create();
  proba();
}

// próba: a mai (ha ma nincs óra, a következő óranapi) leveleket küldi el
function proba() { kuld_(true); }
// ezt indítja minden reggel az időzítő
function reggel() { kuld_(false); }

function kuld_(isTest) {
  const today = Utilities.formatDate(new Date(), 'Europe/Budapest', 'yyyy-MM-dd');
  const parsed = sheetTimetable(read_().rows);
  if (!parsed || !parsed.events.length) throw new Error('A táblázatban nem találtam órát.');
  const all = morningMails(parsed.events, materials_(), APP_URL);
  let day = today;
  if (isTest) day = Object.keys(all).map(k => k.split('|')[0]).filter(d => d >= today).sort()[0] || today;
  const out = {};
  Object.keys(all).filter(k => k.indexOf(day + '|') === 0).forEach(k => out[today + '|' + k.split('|')[1]] = all[k]);
  if (!Object.keys(out).length) return console.log('Ma nincs óra, nem küldök semmit.');
  MailApp.sendEmail(CIM, TARGY, 'A mai levelek a mellékletben. Ezt a Power Automate dolgozza fel.',
    { attachments: [Utilities.newBlob(JSON.stringify(out), 'text/plain', 'levelek.txt')] });
  console.log('Elküldve: ' + Object.keys(out).length + ' alcsoport (' + day + ').');
}

function materials_() {
  const it = DriveApp.getFilesByName(ANYAG_FAJL);
  return it.hasNext() ? JSON.parse(it.next().getBlob().getDataAsString('UTF-8')) : [];
}

// az admin oldal ide küldi az anyaglistát; csak az fogadja el, aki a táblázat „Kód” cellájának értékével írta alá
function doPost(e) {
  const answer = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  try {
    const q = JSON.parse(e.postData.contents), code = read_().code;
    const proof = code && Utilities.base64EncodeWebSafe(
      Utilities.computeHmacSha256Signature('levelek-anyagok', code.normalize(), Utilities.Charset.UTF_8)).replace(/=+$/, '');
    if (q.a !== 'materials' || !proof || q.proof !== proof || !Array.isArray(q.list)) return answer({ ok: false, error: 'nincs jogosultság' });
    const text = JSON.stringify(q.list), it = DriveApp.getFilesByName(ANYAG_FAJL);
    if (it.hasNext()) it.next().setContent(text); else DriveApp.createFile(ANYAG_FAJL, text, 'application/json');
    return answer({ ok: true, count: q.list.length });
  } catch (err) { return answer({ ok: false, error: String(err.message || err) }); }
}
