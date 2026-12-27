// Belgyógyászat 5. év – ügyeleti lista e-mailből (Google Apps Script)
// A „BHK <év>. <hónap> orvosi ügyelet” tárgyú levelek Excel-mellékletét adja át az oktatói appnak.
// A levelekben nem módosít, nem töröl és nem küld semmit.
const KEY = '__KULCS__';          // csak a bejelentkezett oktatói app ismeri
const SENDERS = ['__FELADOK__'];  // ezektől a címektől fogad listát (és a saját címedtől)
const HONAPOK = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];

// EZT FUTTASD LE EGYSZER a szerkesztőben: engedélyt kér, és kiírja, mit talált.
function proba() {
  const found = read_();
  if (!found.length) console.log('Nem találtam megfelelő levelet. Ellenőrizd a tárgyat, a feladót és az .xlsx mellékletet.');
  found.forEach(m => console.log(m.year + '. ' + HONAPOK[m.month - 1] + ' – ' + m.sheets.reduce((n, s) => n + s.rows.length, 0) + ' sor, levél: ' + m.sent));
}

function reply_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return reply_({ ok: true, service: 'ugyelet' }); }

function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    if (q.a !== 'duty' || q.key !== KEY) return reply_({ ok: false, error: 'nincs jogosultság' });
    const cache = CacheService.getScriptCache(), hit = cache.get('duty');
    if (hit) return reply_({ ok: true, months: JSON.parse(hit) });
    const months = read_(), text = JSON.stringify(months);
    if (text.length < 90000) cache.put('duty', text, 300);   // 5 perc
    return reply_({ ok: true, months: months });
  } catch (err) {
    console.error(err);
    return reply_({ ok: false, error: 'hiba' });
  }
}

function subject_(text) {
  const m = String(text).normalize('NFC').toLowerCase().match(/bhk\s+(\d{4})\s*\.?\s*([a-záéíóöőúüű]+)\s+(?:havi\s+)?orvosi\s+ügyelet/);
  const i = m ? HONAPOK.indexOf(m[2].replace(/i$/, '')) : -1;   // „december” és „decemberi” is jó
  return i < 0 ? null : { year: +m[1], month: i + 1 };
}

function allowed_(from) {
  const address = (String(from).match(/<([^>]+)>/) || [null, String(from)])[1].trim().toLowerCase();
  return [Session.getEffectiveUser().getEmail()].concat(SENDERS).some(a => a && a.toLowerCase() === address);
}

// hónaponként a legfrissebb levél
function read_() {
  const found = {};
  GmailApp.search('subject:BHK has:attachment newer_than:400d', 0, 100).forEach(thread => {
    thread.getMessages().forEach(msg => {
      const when = subject_(msg.getSubject());
      if (!when || msg.isInTrash() || !allowed_(msg.getFrom())) return;
      const id = when.year + '-' + when.month;
      if (found[id] && found[id].time >= msg.getDate().getTime()) return;
      const file = msg.getAttachments().filter(a => /\.xlsx$/i.test(a.getName()))[0];
      if (file) found[id] = { year: when.year, month: when.month, time: msg.getDate().getTime(), file: file };
    });
  });
  return Object.keys(found).map(id => {
    const x = found[id], parts = {};
    Utilities.unzip(x.file.copyBlob().setContentType('application/zip')).forEach(b => {
      if (/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(b.getName())) parts[b.getName()] = b.getDataAsString('UTF-8');
    });
    return { year: x.year, month: x.month, sent: new Date(x.time).toISOString(), sheets: sheets_(parts) };
  });
}

// az .xlsx munkalapjai soronként, cellaszövegekkel
function sheets_(parts) {
  const decode = s => s.replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, (_, e) => e.charAt(0) === '#'
    ? String.fromCodePoint(e.charAt(1) === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1))
    : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e]);
  const texts = xml => (xml.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, '').match(/<(?:\w+:)?t(?:\s[^>]*)?>[^<]*</g) || [])
    .map(t => decode(t.slice(t.indexOf('>') + 1, -1))).join('');
  const shared = ((parts['xl/sharedStrings.xml'] || '').match(/<(?:\w+:)?si>[\s\S]*?<\/(?:\w+:)?si>/g) || []).map(texts);
  return Object.keys(parts).filter(n => n.indexOf('worksheets') > 0)
    .sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]).map(name => {
      const rows = [], cell = /<(?:\w+:)?c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
      let m;
      while ((m = cell.exec(parts[name]))) {
        const at = m[1].match(/\br="([A-Z]+)(\d+)"/);
        if (!at || m[2] === undefined) continue;
        const type = (m[1].match(/\bt="(\w+)"/) || [])[1];
        const v = (m[2].match(/<(?:\w+:)?v>([^<]*)</) || [])[1];
        const value = type === 's' ? shared[+v] : type === 'inlineStr' ? texts(m[2]) : v === undefined ? '' : decode(v);
        if (!value) continue;
        const col = at[1].split('').reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1, row = +at[2] - 1;
        if (row > 500 || col > 40) continue;
        while (rows.length <= row) rows.push([]);
        while (rows[row].length < col) rows[row].push('');
        rows[row][col] = value;
      }
      return { rows: rows };
    });
}
