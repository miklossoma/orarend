// Belgyógyászat 5. év – oktatói achievmentek (Google Apps Script, egy Google Táblázathoz kötve)
// Tárolt adat: oktató neve, az óra monogramja és időpontja, az achievment neve. Hallgatói adat nincs.
const KEY = '__KULCS__';          // az oktatói olvasáshoz és a kapcsolóhoz
const ACH = ['__ACH__'];
const NAME = /^[\p{L}][\p{L}\p{M}.\- ]{1,60}$/u;

function sheet_(name, head) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let s = book.getSheetByName(name);
  if (!s) { s = book.insertSheet(name); s.getRange('A:E').setNumberFormat('@'); s.appendRow(head); }
  return s;
}
const awards_ = () => sheet_('Díjak', ['Oktató', 'Óra', 'Dátum', 'Kezdés', 'Achievment']);
const settings_ = () => sheet_('Beállítás', ['Oktató', 'Fogad']);
const rows_ = s => s.getDataRange().getDisplayValues().slice(1);
const pokes_ = () => sheet_('Pörgetések', ['Címzett', 'Ügyeleti nap', 'Darab']);
// az ügyeleti nap reggel 8-kor vált
const dutyDay_ = () => Utilities.formatDate(new Date(Date.now() - 8 * 36e5), 'Europe/Budapest', 'yyyy-MM-dd');
const reply_ = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const enabled_ = () => rows_(settings_()).filter(r => r[1] === 'igen').map(r => r[0]);

function doGet() {
  return reply_({ ok: true, enabled: enabled_() });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const q = JSON.parse(e.postData.contents);
    if (!NAME.test(q.teacher || '')) return reply_({ ok: false, error: 'hibás név' });
    // a számláló lekérdezése sűrű és csak olvas, ezért nem vár a zárra
    if (q.a === 'pokes' && q.key === KEY) {
      const day = dutyDay_(), mine = rows_(pokes_()).filter(r => r[0] === q.teacher);
      const sum = list => list.reduce((n, r) => n + (Number(r[2]) || 0), 0);
      return reply_({ ok: true, day, today: sum(mine.filter(r => r[1] === day)), total: sum(mine) });
    }
    lock.waitLock(20000);
    if (q.a === 'send') return send_(q);
    if (q.key !== KEY) return reply_({ ok: false, error: 'nincs jogosultság' });
    if (q.a === 'poke') return poke_(q);
    if (q.a === 'mine') {
      return reply_({ ok: true, on: enabled_().indexOf(q.teacher) >= 0,
        items: rows_(awards_()).filter(r => r[0] === q.teacher).map(r => ({ code: r[1], date: r[2], start: r[3], ach: r[4] })) });
    }
    if (q.a === 'wallet') return wallet_(q);
    if (q.a === 'set') {
      const s = settings_(), i = rows_(s).findIndex(r => r[0] === q.teacher), value = q.on ? 'igen' : 'nem';
      if (i < 0) s.appendRow([q.teacher, value]); else s.getRange(i + 2, 2).setValue(value);
      return reply_({ ok: true });
    }
    return reply_({ ok: false, error: 'ismeretlen kérés' });
  } catch (err) {
    return reply_({ ok: false, error: 'hiba' });
  } finally {
    lock.releaseLock();
  }
}

// ügyeleti megpörgetés: naponta egy sor címzettenként, a küldő nevét nem tárolja
function poke_(q) {
  const s = pokes_(), day = dutyDay_(), n = Math.min(50, Math.max(1, Math.floor(Number(q.n)) || 1));
  const to = (Array.isArray(q.to) ? q.to : []).slice(0, 3).filter(t => typeof t === 'string' && NAME.test(t));
  to.forEach(t => {
    const rows = rows_(s), i = rows.findIndex(r => r[0] === t && r[1] === day);
    if (i < 0) s.appendRow([t, day, n]);
    else s.getRange(i + 2, 3).setValue((Number(rows[i][2]) || 0) + n);
  });
  return reply_({ ok: true });
}

// pénztárca: beváltott achievmentek és megtartott órák, hogy minden eszközön ugyanaz látszódjon
function wallet_(q) {
  const s = sheet_('Pénztár', ['Oktató', 'Fajta', 'Kulcs', 'Érték', 'Mikor']);
  const all = rows_(s), at = {};
  all.forEach((r, i) => { if (r[0] === q.teacher) at[r[1] + '\n' + r[2]] = i + 2; });
  const put = (kind, key, value, when) => {
    const row = at[kind + '\n' + key];
    if (!row) { s.appendRow([q.teacher, kind, key, String(value), when]); at[kind + '\n' + key] = s.getLastRow(); }
    else if (kind === 'ach' && value > Number(s.getRange(row, 4).getValue())) s.getRange(row, 4, 1, 2).setValues([[String(value), when]]);
  };
  const text = v => typeof v === 'string' && v.length > 0 && v.length < 160 && !/^[=+\-@]/.test(v);
  Object.keys(q.claimed || {}).slice(0, 40).forEach(name => {
    const c = q.claimed[name];
    if (text(name) && c.n > 0 && c.n < 100000 && text(c.at)) put('ach', name, Math.floor(c.n), c.at);
  });
  Object.keys(q.held || {}).slice(0, 2000).forEach(key => {
    const v = q.held[key];
    if (text(key) && v > 0 && v <= 1000) put('ora', key, Math.floor(v), '');
  });
  const claimed = {}, held = {};
  rows_(s).filter(r => r[0] === q.teacher).forEach(r => { if (r[1] === 'ach') claimed[r[2]] = { n: Number(r[3]), at: r[4] }; else held[r[2]] = Number(r[3]); });
  return reply_({ ok: true, claimed, held });
}

function send_(q) {
  if (enabled_().indexOf(q.teacher) < 0) return reply_({ ok: false, error: 'az oktató nem fogad achievmentet' });
  const ach = (Array.isArray(q.ach) ? q.ach : []).filter((a, i, all) => ACH.indexOf(a) >= 0 && all.indexOf(a) === i).slice(0, 2);
  if (!ach.length || !/^[\p{L}\d]{1,20}$/u.test(q.code || '') || !/^\d{4}-\d\d-\d\d$/.test(q.date || '') || !/^\d\d:\d\d$/.test(q.start || ''))
    return reply_({ ok: false, error: 'hibás adat' });
  const age = (Date.now() - new Date(q.date + 'T12:00:00Z').getTime()) / 864e5;   // az óra után legfeljebb 24 óra
  if (q.code !== 'PRÓBA' && (age < -1 || age > 2)) return reply_({ ok: false, error: 'lejárt' });
  const s = awards_();
  ach.forEach(a => s.appendRow([q.teacher, q.code, q.date, q.start, a]));
  return reply_({ ok: true });
}
