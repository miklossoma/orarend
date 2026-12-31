// Vizsgák fül (csak oktatóknak): az adatok egy Google Táblázatból jönnek, egy Apps Script webalkalmazáson át.
// A címet a vizsgak.json tartalmazza (a szervezői oldal „Vizsgák” füle menti). Minden oktató csak a saját nevére
// beírt vizsgákat látja: a táblázat cellái közül a nevével egyezőket keresi ki az app.
const EXAMS = 'orarend.exams';
const EXAMS_SEEN = 'orarend.examsseen';   // amit az oktató a saját vizsgáiból már látott
const examKey = secret => hmacSign(secret, 'vizsgak');

// ---------- a táblázat értelmezése ----------
// Egy lapon több táblázat is lehet (egymás alatt vagy mellett). Mindegyiket a hónap neve jelöli ki:
// alatta, ugyanabban az oszlopban állnak a napok, tőle jobbra a nevek; fölötte az időpont és a beosztás.
const EXAM_MONTHS = ['januar','februar','marcius','aprilis','majus','junius','julius','augusztus','szeptember','oktober','november','december'];
const plain = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const monthOf = s => { const m = plain(s).match(/^([a-z]+)(\s*[-–/]\s*[a-z]+)?\.?$/); return m ? EXAM_MONTHS.indexOf(m[1]) : -1; };
const dayOf = s => { const t = String(s ?? '').trim(); let m = t.match(/^\d{4}-\d\d-(\d\d)$/); if (m) return +m[1]; m = t.match(/^(\d{1,2})\.?$/); return m && +m[1] >= 1 && +m[1] <= 31 ? +m[1] : 0; };
const timeOf = s => /^\d{1,2}[:.]\d\d/.test(String(s).trim()) ? String(s).trim().match(/^\d{1,2}[:.]\d\d/)[0].replace('.', ':') : '';
const isExamMe = (cell, name) => cell.split(/[,;/+&\n]/).some(p => p.trim() && (samePerson(p, name) || samePerson(name, p)));

// az évszám nincs a táblázatban: a mai naphoz legközelebbi évet vesszük
function examDate(month, day, today) {
  const y = +today.slice(0, 4), now = Date.parse(today);
  return [y - 1, y, y + 1].map(v => `${v}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`)
    .sort((a, b) => Math.abs(Date.parse(a) - now) - Math.abs(Date.parse(b) - now))[0];
}

// OSCE fülek („… OSCE” a fül neve): soronként egy vizsga. A oszlop: dátum, mellette az időpont, utána a beosztás
// szerinti oszlopok nevekkel. A fejléc az első dátumos sor fölött van; az „Ellenőr” a tőle balra lévő feladathoz tartozik.
const OSCE_MINUTES = 90;
function osceExams(sheet, name) {
  const rows = sheet.rows, at = (r, c) => String(rows[r]?.[c] ?? '').trim();
  const timeCol = r => [1, 2, 3].find(c => timeOf(at(r, c)));
  const first = rows.findIndex((row, r) => toDate(at(r, 0)) && timeCol(r));
  if (first < 0) return [];
  let head = first - 1;
  while (head >= 0 && rows[head].filter(v => String(v ?? '').trim()).length < 3) head--;
  const column = c => at(head, c).replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
  const roleOf = c => {
    if (!/^ellenor/.test(plain(column(c)))) return column(c);
    let k = c - 1;
    while (k > 0 && (!column(k) || /^ellenor/.test(plain(column(k))))) k--;
    return column(k) ? `Ellenőr – ${column(k)}` : column(c);
  };
  const about = plain(`${sheet.name} ${rows.slice(0, first).flat().join(' ')}`);
  const lang = /angol|english/.test(plain(sheet.name)) ? 'Angol' : /nemet|german|deutsch/.test(plain(sheet.name)) ? 'Német'
    : /magyar/.test(plain(sheet.name)) ? 'Magyar' : /angol|english/.test(about) && !/magyar nyelv/.test(about) ? 'Angol' : /\bnemet (proped|osce|vizsga)/.test(about) ? 'Német' : 'Magyar';
  const found = [];
  for (let r = first; r < rows.length; r++) {
    const date = toDate(at(r, 0)), tc = timeCol(r);
    if (!date || !tc) continue;
    const roles = [];
    rows[r].forEach((v, c) => { if (c > tc && String(v ?? '').trim() && isExamMe(String(v), name)) roles.push(roleOf(c)); });
    if (!roles.length) continue;
    const time = timeOf(at(r, tc)), [h, m] = time.split(':').map(Number), end = h * 60 + m + OSCE_MINUTES;
    found.push({ date, time, end: `${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}`, title: `${lang} OSCE vizsga`,
      role: [...new Set(roles.filter(Boolean))].join(', '), group: '', others: [] });
  }
  return found;
}

function findExams(sheets, name, today) {
  const found = [];
  for (const sheet of sheets) {
    if (plain(sheet.name).includes('osce')) { found.push(...osceExams(sheet, name)); continue; }
    const rows = sheet.rows, at = (r, c) => String(rows[r]?.[c] ?? '').trim();
    const anchors = [];
    rows.forEach((row, r) => row.forEach((v, c) => {
      if (monthOf(v) < 0) return;
      let end = r;
      for (let i = r + 1, empty = 0; i < rows.length && empty < 3; i++) {
        const t = at(i, c);
        if (dayOf(t)) { end = i; empty = 0; } else if (!t) empty++; else break;
      }
      if (end > r) anchors.push({ r, c, end, month: monthOf(v) });
    }));
    for (const t of anchors) {
      const right = anchors.filter(o => o.c > t.c && o.r <= t.end && o.end >= t.r).map(o => o.c);
      const last = Math.min(...right, Math.max(...rows.map(x => x.length))) - 1;
      // a fejléc fölötti sorokból a vizsga neve és a csoport
      const above = re => { for (let r = t.r + 1; r >= Math.max(0, t.r - 5); r--) for (let c = t.c; c <= last; c++) if (re.test(plain(at(r, c)))) return at(r, c); return ''; };
      const title = above(/szigorlat|blokk/) || above(/vizsga(?!\s+utan)/) || sheet.name;
      const group = above(/\bcsoport\b/);
      let month = t.month, prev = 0;
      for (let r = t.r + 1; r <= t.end; r++) {
        const day = dayOf(at(r, t.c));
        if (!day) continue;
        const full = at(r, t.c).match(/^\d{4}-(\d\d)-\d\d$/);
        if (full) month = +full[1] - 1; else if (day < prev) month = (month + 1) % 12;
        prev = day;
        const head = c => { const h = at(t.r, c); return { time: timeOf(h), role: at(t.r + 1, c) && !dayOf(at(t.r + 1, t.c)) ? at(t.r + 1, c) : '' }; };
        for (let c = t.c + 1; c <= last; c++) {
          if (!at(r, c) || !isExamMe(at(r, c), name)) continue;
          const { time, role } = head(c), others = [];
          if (time) for (let o = t.c + 1; o <= last; o++)
            if (o !== c && head(o).time === time && at(r, o)) others.push(at(r, o) + (head(o).role ? ` (${head(o).role})` : ''));
          found.push({ date: full ? at(r, t.c) : examDate(month, day, today), time, role, title, group, others });
        }
      }
    }
  }
  const order = e => e.date + e.time.padStart(5, '0');
  return found.sort((a, b) => order(a).localeCompare(order(b)));
}

// ---------- arany tallér ----------
const examFinal = e => plain(e.title).includes('szigorlat');
const examPractical = e => examFinal(e) && plain(e.role).startsWith('gyak');
// a díj tizedtallérban; a nyelvet a vizsga neve adja meg (angol vagy német, különben magyar)
function examPay(e) {
  const foreign = /angol|nemet|english|german/.test(plain(e.title));
  if (examPractical(e)) return 5;
  if (plain(e.title).includes('osce')) return foreign ? 30 : 20;
  if (examFinal(e)) return foreign ? 30 : 20;
  return plain(e.title).includes('blokk') ? (foreign ? 15 : 10) : 0;
}

// a már elkezdődött vizsgák díja a pénztárcába kerül (időpont nélküli vizsgánál a nap elteltével)
function recordExams() {
  const sheets = savedExams();
  if (!teacher || !sheets) return;
  const today = iso(new Date()), state = walletState(teacher.name);
  let changed = false;
  for (const e of findExams(sheets, teacher.name, today)) {
    const pay = examPay(e), key = `${e.date}|${e.time}|Vizsga: ${e.title.slice(0, 100)}${examPractical(e) ? ' (gyakorlati)' : ''}`;
    const due = new Date(`${e.date}T${e.time ? e.time.padStart(5, '0') : '23:59'}:00`).getTime();
    if (!pay || key in state.held || !(due <= Date.now())) continue;
    state.held[key] = pay; changed = true;
  }
  if (!changed) return;
  saveWallet(teacher.name, state);
  syncSoon(teacher.name);
  document.querySelectorAll('.purse').forEach(p => p.update());
}

// ---------- megjelenítés ----------
function examCard(e, mark) {
  const card = el('div', 'examcard' + (mark ? ' ' + mark : ''));
  if (mark) card.append(el('em', '', mark === 'gone' ? 'Törölve vagy megváltozott' : 'Új vagy módosult'));
  card.append(el('b', '', fmt(e.date, { month: 'long', day: 'numeric', weekday: 'long' }) + (e.time ? ` · ${e.time}${e.end ? '–' + e.end : ''}` : '')), el('strong', '', e.title),
    el('small', '', [e.group, e.role && !examPractical(e) && `beosztás: ${e.role}`].filter(Boolean).join(' · ')));
  if (examPractical(e)) card.append(el('span', 'practical', 'Gyakorlati vizsga'));
  if (examFinal(e) && e.others.length) card.append(el('small', '', 'Együtt: ' + e.others.join(', ')));
  const coins = mark !== 'gone' && coinLine(examPay(e));
  if (coins) card.append(coins);
  return card;
}

// A KÜLALAKHOZ ezt a függvényt (és az examCard-ot) kell átírni. Bemenete a bejelentkezett oktató vizsgái, időrendben.
function examsView(list, today, marks) {
  const next = list.filter(e => e.date >= today), past = list.filter(e => e.date < today);
  const out = [el('h2', 'staffhead', 'Vizsgáim'), ...(marks?.gone || []).map(e => examCard(e, 'gone')), ...next.map(e => examCard(e, marks?.added.has(examId(e)) ? 'new' : ''))];
  if (!next.length) out.push(el('p', 'empty', list.length ? 'Nincs több közelgő vizsgád.' : 'Nincs a nevedre beírt vizsga.'));
  if (past.length) { const d = el('details', 'pastexams'); d.open = !!exams.pastOpen; d.ontoggle = () => { exams.pastOpen = d.open; }; d.append(el('summary', '', `Korábbi vizsgák (${past.length})`), ...past.map(e => examCard(e))); out.push(d); }
  return out;
}

// ---------- változásjelzés ----------
const examId = e => JSON.stringify([e.date, e.time, e.title, e.group, e.role]);

// a még hátralévő vizsgák összevetése azzal, amit az oktató utoljára látott (null: nincs mihez hasonlítani)
function examDiff() {
  const sheets = savedExams();
  if (!teacher || !sheets) return null;
  const today = iso(new Date()), now = findExams(sheets, teacher.name, today).filter(e => e.date >= today);
  let seen = null;
  try { seen = JSON.parse(store.get(EXAMS_SEEN)); } catch {}
  if (seen?.name !== teacher.name) { seeExams(now); return null; }   // első betöltés: ez a kiindulás
  const old = seen.list.filter(e => e.date >= today), before = new Set(old.map(examId)), after = new Set(now.map(examId));
  return { now, added: now.filter(e => !before.has(examId(e))), gone: old.filter(e => !after.has(examId(e))) };
}
const seeExams = list => store.set(EXAMS_SEEN, JSON.stringify({ name: teacher.name, list }));

// jelzés a fülön és a menü alatt; ha az oktató épp a vizsgáit nézi, a változás megjelölve jelenik meg
function examsNotice() {
  const tab = document.querySelector('#tabs [data-view=exams]'), bar = $('examNotice');
  let diff = examDiff(), n = diff ? diff.added.length + diff.gone.length : 0;
  if (view !== 'exams') exams.marks = null;
  else if (n && !document.hidden && !$('tabs').hidden) {
    const added = new Set([...(exams.marks?.added || []), ...diff.added.map(examId)]), current = new Set(diff.now.map(examId));
    exams.marks = { added, gone: [...(exams.marks?.gone || []), ...diff.gone].filter(e => !current.has(examId(e))) };
    seeExams(diff.now); n = 0;
  }
  tab.dataset.count = n || '';
  bar.hidden = !n || $('tabs').hidden;
  bar.textContent = 'Változott a vizsgabeosztásod – megnézem';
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
  examsNotice();
  const today = iso(new Date());
  $('list').replaceChildren(...(sheets ? examsView(findExams(sheets, teacher.name, today), today, exams.marks) : []), note ? el('p', 'mailnote', note) : '');
  refreshExams();
}

async function refreshExams() {
  if (exams.busy || Date.now() - exams.at < 5 * 60000) return;
  exams.busy = true; exams.state = 'load';
  if (view === 'exams') renderExams();
  const before = store.get(EXAMS);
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
      recordExams();
      exams.state = '';
    }
  } catch { exams.state = 'error'; }
  finally {
    exams.busy = false; exams.at = Date.now();
    if (view === 'exams') renderExams();
    else if (view === 'day' && teacher && store.get(EXAMS) !== before) render();
    else if (teacher) examsNotice();
  }
}

// nyitva hagyott appban 5 percenként, visszatéréskor is frissít (a refreshExams maga figyeli az 5 percet)
function examsTick() {
  if (!teacher || document.hidden || !$('lock').hidden || !$('picker').hidden) return;
  recordExams();
  refreshExams();
}
setInterval(examsTick, 30000);
document.addEventListener('visibilitychange', examsTick);
