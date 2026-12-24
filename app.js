const $ = id => document.getElementById(id);
const KEY = 'orarend.groups', VIEW = 'orarend.view';
const store = { get(k){ try { return localStorage.getItem(k) } catch { return null } }, set(k,v){ try { localStorage.setItem(k,v) } catch {} } };
let data, mine = [], view = ['day','week','month'].includes(store.get(VIEW)) ? store.get(VIEW) : 'day', cursor;

const parse = s => new Date(s + 'T12:00:00');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const addDays = (s,n) => { const d = parse(s); d.setDate(d.getDate()+n); return iso(d); };
const monday = s => addDays(s, -((parse(s).getDay()+6)%7));
const fmt = (s,o) => parse(s).toLocaleDateString('hu-HU', o);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

const myEvents = () => data.events.filter(e => e.groups.some(g => isAll(g) || mine.includes(g)));

// Helyszín -> épület a térképen. pin: szárny jelölése a térkép koordinátáiban
const ROOMS = [
  [/^tanterem$/i, { b:'A', text:'A épület, földszint' }],
  [/^haynal/i, { b:'A', text:'A épület, 2. emelet, déli szárny', pin:[180,470] }],
  [/^msd/i, { b:'A', text:'A épület, 2. emelet, északi szárny', pin:[192,318] }],
  [/^baross 2/i, { b:'Tx', text:'Tx épület, 2. emelet' }],
  [/^könyvtár/i, { b:'B', text:'B épület, magasföldszint' }],
  [/^a ép/i, { b:'A' }], [/^b ép/i, { b:'B' }], [/^g ép/i, { b:'G' }], [/^bőr/i, { b:'Bőr' }],
];
const locate = place => ROOMS.find(([re]) => re.test(place.trim()))?.[1];

async function showMap(place) {
  const room = locate(place), d = $('map');
  const svg = new DOMParser().parseFromString(await (await fetch('map.svg')).text(), 'image/svg+xml').documentElement;
  svg.querySelectorAll('[data-b]').forEach(n => n.classList.add(n.dataset.b === room.b ? 'hit' : 'dim'));
  if (room.pin) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    for (const [k,v] of Object.entries({ cx:room.pin[0], cy:room.pin[1], r:11, class:'pin' })) c.setAttribute(k,v);
    svg.append(c);
  }
  const close = el('button', 'primary', 'Bezárás');
  close.onclick = () => d.close();
  const where = room.text || (room.b === 'Bőr' ? 'Bőrklinika' : room.b + ' épület');
  d.replaceChildren(el('h3','',place), el('p','',where), svg, close);
  if (!d.open) d.showModal();
}

function mapButton(place) {
  const m = el('button', 'show', 'Mutasd');
  m.setAttribute('aria-label', `${place} mutatása a térképen`);
  m.onclick = ev => { ev.stopPropagation(); showMap(place).catch(() => alert('A térkép most nem tölthető be.')); };
  return m;
}

const typeClass = e => ({ 'előadás':'lec', 'szeminárium':'sem', 'gyakorlat':'lab' }[e.type.toLocaleLowerCase('hu')] || '');
const groupText = e => e.groupText || e.groups.join(', ');

function showDetail(e) {
  const d = $('detail'), close = el('button', 'primary', 'Bezárás');
  close.onclick = () => d.close();
  d.replaceChildren(el('h3', '', e.title));
  for (const [label, value] of [['Időpont', `${fmt(e.date,{month:'long',day:'numeric',weekday:'long'})}, ${e.start}–${e.end}`], ['Típus', e.type],
    ['Helyszín', e.place], ['Oktató', e.teachers.join(', ')], ['Csoport', groupText(e)]])
    if (value) { const p = el('p'); p.append(el('span','label',label+': '), value); d.append(p); }
  if (e.link) { const l = el('a', 'link', 'Csatlakozás (Zoom)'); l.href = e.link; l.target = '_blank'; l.rel = 'noopener'; d.append(l); }
  if (locate(e.place)) d.append(mapButton(e.place));
  d.append(close); d.showModal();
}

// Egy óra: kompakt sor a napi nézetben, cella a heti és havi rácsban
function item(e, cls) {
  const b = el('div', `${cls} ${typeClass(e)}${e.title === 'Ebédszünet' ? ' break' : ''}`);
  const body = el('span', 'body');
  body.append(el('strong', '', e.title), el('small', '', [e.place, e.teachers.join(', ')].filter(Boolean).join(' · ')));
  b.append(el('span', 'time', cls === 'row' ? `${e.start}\n${e.end}` : `${e.start}–${e.end}`), body);
  if (locate(e.place)) body.append(mapButton(e.place));
  b.onclick = () => showDetail(e);
  return b;
}

function weekGrid(start, events, today) {
  const days = [...Array(7)].map((_,i) => addDays(start,i)).filter((d,i) => i < 5 || events.some(e => e.date === d));
  const wrap = el('div', 'week'), grid = el('div', 'grid-week');
  grid.style.setProperty('--days', days.length);
  for (const d of days) {
    const col = el('div', 'col' + (d === today ? ' today' : ''));
    const head = el('div', 'dayhead'); head.append(el('b','',fmt(d,{weekday:'long'})), el('span','',fmt(d,{month:'short',day:'numeric'})));
    col.append(head);
    const list = events.filter(e => e.date === d);
    if (list.length) list.forEach(e => col.append(item(e, 'cell')));
    else col.append(el('p','empty','–'));
    grid.append(col);
  }
  wrap.append(grid);
  return wrap;
}

function render() {
  const locked = !$('lock').hidden, picking = locked || !$('picker').hidden;
  $('tabs').hidden = $('groupsBtn').hidden = $('pager').hidden = picking;
  if (locked) { $('list').replaceChildren(); return; }
  $('list').replaceChildren();
  if (picking) return;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  const events = myEvents(), today = iso(new Date());
  if (view === 'day') {
    $('range').textContent = fmt(cursor, { month:'long', day:'numeric', weekday:'long' });
    const list = events.filter(e => e.date === cursor);
    list.forEach(e => $('list').append(item(e, 'row')));
    if (!list.length) {
      $('list').append(el('p','empty','Ezen a napon nincs órád itt.'));
      const next = events.find(e => e.date > cursor);
      if (next) {
        const b = el('button','primary', 'Következő óra: ' + fmt(next.date,{month:'long',day:'numeric'}));
        b.onclick = () => { cursor = next.date; render(); };
        $('list').append(b);
      }
    }
    return;
  }
  let weeks;
  if (view === 'week') {
    const m = monday(cursor);
    weeks = [m];
    $('range').textContent = `${fmt(m,{month:'short',day:'numeric'})} – ${fmt(addDays(m,6),{month:'short',day:'numeric'})}`;
  } else {
    const month = cursor.slice(0,7);
    $('range').textContent = fmt(cursor, { year:'numeric', month:'long' });
    weeks = [...new Set(events.filter(e => e.date.startsWith(month)).map(e => monday(e.date)))];
  }
  const shown = view === 'month' ? events.filter(e => e.date.startsWith(cursor.slice(0,7))) : events;
  weeks.forEach(w => $('list').append(weekGrid(w, shown, today)));
  if (!weeks.length) $('list').append(el('p','empty','Ebben a hónapban nincs órád itt.'));
  // a mai, illetve a kiválasztott nap legyen látható
  for (const g of $('list').querySelectorAll('.week')) {
    const t = g.querySelector('.col.today');
    if (t) g.scrollLeft = t.offsetLeft - g.firstChild.offsetLeft;
  }
}

function step(n) {
  if (view === 'month') { const d = parse(cursor); d.setDate(1); d.setMonth(d.getMonth() + n); cursor = iso(d); }
  else cursor = addDays(cursor, view === 'week' ? 7*n : n);
  render();
}

function openPicker() {
  $('groupList').replaceChildren(...data.groups.map(g => {
    const l = el('label'), i = el('input');
    i.type = data.single ? 'radio' : 'checkbox'; i.name = 'group'; i.value = g; i.checked = mine.includes(g);
    l.append(i, g); return l;
  }));
  $('picker').querySelector('h2').textContent = data.single ? 'Melyik alcsoportba tartozol?' : 'Melyik csoportokba tartozol?';
  $('picker').querySelector('p').textContent = data.single ? 'Válaszd ki a betűjeledet és a feledet (pl. E/1).' : 'Jelöld be mindet.';
  $('groupList').className = data.single ? 'grid' : '';
  $('picker').hidden = false; render(); scrollTo(0,0);
}

$('save').onclick = () => {
  const sel = [...$('groupList').querySelectorAll('input:checked')].map(i => i.value);
  if (!sel.length) return alert('Válaszd ki a csoportodat!');
  mine = sel; store.set(KEY, JSON.stringify(mine));
  $('picker').hidden = true; render();
};
$('groupsBtn').onclick = openPicker;
$('tabs').onclick = e => {
  if (!e.target.dataset.view) return;
  view = e.target.dataset.view; store.set(VIEW, view); render(); scrollTo(0,0);
};
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('range').onclick = () => { cursor = iso(new Date()); render(); };

// Telepítési útmutató, amíg a böngészőben fut
function installHint() {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return;
  const box = $('install');
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) { box.textContent = 'Telepítés: koppints a Megosztás ikonra, majd a „Főképernyőhöz adás” lehetőségre. A csoportodat a főképernyőről megnyitva válaszd ki.'; box.hidden = false; }
  addEventListener('beforeinstallprompt', ev => {
    ev.preventDefault();
    const b = el('button','primary','Alkalmazás telepítése');
    b.onclick = () => { ev.prompt(); box.hidden = true; };
    box.replaceChildren(b); box.hidden = false;
  });
}

const PW = 'orarend.password';
function askPassword(wrong) {
  $('status').hidden = true; $('lock').hidden = false;
  $('lockError').textContent = wrong ? 'Hibás jelszó, próbáld újra.' : '';
  render();
  return new Promise(resolve => {
    $('lockForm').onsubmit = ev => { ev.preventDefault(); $('lockError').textContent = 'Ellenőrzés…'; resolve($('password').value.trim()); };
  });
}

async function unlock(buf) {
  let pw = store.get(PW), wrong = false;
  for (;;) {
    if (pw) {
      try {
        const file = await decryptFile(buf, pw);
        store.set(PW, pw); $('lock').hidden = true; $('password').value = '';
        return file;
      } catch { wrong = true; }
    }
    pw = await askPassword(wrong);
  }
}

let loading;
function load() {
  return loading ||= (async () => {
    const res = await fetch('orarend.enc', { cache: 'no-cache' });
    if (!res.ok) throw new Error('Az órarend fájl nem található.');
    data = await readTimetable(await unlock(await res.arrayBuffer()));
    if (!data.events.length) throw new Error(data.errors[0] || 'Az órarend üres.');
    $('status').hidden = true;
    $('block').textContent = data.block || ''; $('block').hidden = !data.block;
  })().finally(() => loading = null);
}

(async () => {
  installHint();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
  try { await load(); } catch (e) { $('status').textContent = 'Nem sikerült betölteni az órarendet. ' + e.message; return; }
  try { mine = JSON.parse(store.get(KEY)) || []; } catch { mine = []; }
  mine = mine.filter(g => data.groups.includes(g));
  const today = iso(new Date());
  cursor = (data.events.find(e => e.date >= today) || data.events.at(-1)).date;
  if (today >= data.events[0].date && today <= data.events.at(-1).date) cursor = today;
  if (mine.length) render(); else openPicker();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load().then(render).catch(() => {}); });
})();
