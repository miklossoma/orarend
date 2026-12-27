// Vizsgák fül (csak oktatóknak): az adatok egy Google Táblázatból jönnek, egy Apps Script webalkalmazáson át.
// A címet a vizsgak.json tartalmazza (a szervezői oldal „Vizsgák” füle menti); a táblázatot csak a bejelentkezett oktató kapja meg.
//
// A KÜLALAKHOZ: csak az examsView() függvényt kell átírni. Bemenete a táblázat látható munkalapjai:
//   [{ name: 'Munkalap neve', rows: [['A1','B1',…], ['A2','B2',…]] }]   – minden cella a táblázatban látott szöveg
// Kimenete a megjelenítendő elemek listája.
const EXAMS = 'orarend.exams';
const examKey = secret => hmacSign(secret, 'vizsgak');

function examsView(sheets) {
  return sheets.flatMap(s => {
    const wrap = el('div', 'examwrap'), table = el('table', 'exams');
    s.rows.forEach(r => { const tr = el('tr'); r.forEach(c => tr.append(el('td', '', c))); table.append(tr); });
    wrap.append(table);
    return [el('h2', 'staffhead', s.name), wrap];
  });
}

let exams = { at: 0, busy: false, state: '' };
const savedExams = () => { try { return JSON.parse(store.get(EXAMS)); } catch { return null; } };

function renderExams() {
  const sheets = savedExams();   // a legutóbb letöltött adat azonnal látszik, internet nélkül is
  const note = {
    load: sheets ? 'Frissítés…' : 'Betöltés…',
    off: 'A vizsgatáblázat még nincs beállítva.',
    error: sheets ? 'Most nem frissíthető, a legutóbb letöltött adat látszik.' : 'A vizsgatáblázat most nem olvasható (nincs internet?).',
  }[exams.state];
  $('list').dataset.sig = '';
  $('list').replaceChildren(...(sheets?.length ? examsView(sheets) : [el('p', 'empty', note ? '' : 'A vizsgatáblázat még üres.')]), note ? el('p', 'mailnote', note) : '');
  refreshExams();
}

async function refreshExams() {
  if (exams.busy || Date.now() - exams.at < 5 * 60000) return;
  exams.busy = true; exams.state = 'load';
  if (view === 'exams') renderExams();
  try {
    const conf = await fetch('vizsgak.json', { cache: 'no-cache' });
    const url = conf.ok ? (await conf.json()).api : '';
    if (!/^https:\/\/script\.google\.com\//.test(url)) exams.state = 'off';
    else {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'exams', key: await examKey(tcfg.secret) }) });
      const out = await res.json();
      if (!out.ok) throw new Error(out.error);
      if (!teacher) return;   // közben kijelentkezett: semmit nem mentünk
      store.set(EXAMS, JSON.stringify(out.sheets));
      exams.state = '';
    }
  } catch { exams.state = 'error'; }
  finally {
    exams.busy = false; exams.at = Date.now();
    if (view === 'exams') renderExams();
  }
}
