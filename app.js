const $ = id => document.getElementById(id);
const KEY = 'orarend.groups', VIEW = 'orarend.view';
const store = { get(k){ try { return localStorage.getItem(k) } catch { return null } }, set(k,v){ try { localStorage.setItem(k,v) } catch {} } };
let data, mine = [], view = ['day','week','month','materials','topics','messages'].includes(store.get(VIEW)) ? store.get(VIEW) : 'day', cursor;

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

// Segédanyagok: az anyagok.enc lista, a fájlok a-<azonosító>.enc néven
let materials = [], blobUrls = [];
const TOPICS = '#tetelsor';
const materialsFor = title => materials.filter(m => m.title === title);

let materialsError = '';
async function loadMaterials() {
  materials = []; materialsError = '';
  let res;
  try { res = await fetch('anyagok.enc', { cache: 'no-cache' }); }
  catch { materialsError = 'Az anyaglista most nem tölthető be (nincs internet?).'; return; }
  if (!res.ok) { materialsError = `Az anyagok.enc fájl nincs fent a tárhelyen (hibakód: ${res.status}).`; return; }
  try { materials = JSON.parse(await (await decryptFile(await res.arrayBuffer(), store.get(PW))).text()); }
  catch { materialsError = 'Az anyagok.enc más jelszóval készült, mint az órarend, vagy sérült.'; }
}

// PDF megjelenítése az appon belül; az oldalak görgetéskor rajzolódnak ki
async function pdfView(blob) {
  const pdfjs = await import('./vendor/pdfjs/pdf.js');
  pdfjs.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs/pdf.worker.js';
  const doc = await pdfjs.getDocument({ data: await blob.arrayBuffer(),
    standardFontDataUrl: 'vendor/pdfjs/standard_fonts/', wasmUrl: 'vendor/pdfjs/wasm/' }).promise;
  const box = el('div', 'pdf');
  const seen = new IntersectionObserver(entries => entries.forEach(async en => {
    if (!en.isIntersecting) return;
    seen.unobserve(en.target);
    const page = await doc.getPage(+en.target.dataset.page);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(1600, box.clientWidth * Math.min(devicePixelRatio, 2) * 1.5) / base.width });
    const canvas = en.target;
    canvas.width = viewport.width; canvas.height = viewport.height; canvas.style.aspectRatio = 'auto';
    await page.render({ canvas, viewport }).promise;
    canvas.dataset.done = '1';
  }), { rootMargin: '300px' });
  for (let n = 1; n <= doc.numPages; n++) {
    const c = el('canvas'); c.dataset.page = n; c.width = c.height = 1;
    box.append(c); seen.observe(c);
  }
  return box;
}

// Tételsor: tetelek.txt (a tételek nevei), tetelek-anyagok.json (az admin oldalon csatolt anyagok), esetleg tetelek.pdf
const KINDS = { pdf:['📄','PDF'], video:['▶️','Videó'], audio:['🎧','Podcast'], link:['🔗','Egyéb'] };
function kindOf(m) {
  if (m.kind in KINDS) return m.kind;
  const icon = materialIcon(m);
  if (icon) return icon === '🎧' ? 'audio' : 'video';
  return m.mime === 'application/pdf' || /pdf|drive\.google\.com/i.test(`${m.name} ${m.url || ''}`) ? 'pdf' : 'link';
}
function kindButtons(title, items) {
  const chips = el('span', 'chips');
  for (const [kind, [icon, label]] of Object.entries(KINDS)) {
    const list = items.filter(m => kindOf(m) === kind);
    if (!list.length) continue;
    const b = el('button', 'show', `${icon} ${label}${list.length > 1 ? ` (${list.length})` : ''}`);
    b.onclick = ev => { ev.stopPropagation(); showMaterials(title, list); };
    chips.append(b);
  }
  return chips;
}
// főcím (pl. Hematológia) a hozzá csatolt anyagok gombjaival
function topicHead(title, items) {
  const head = el('section', 'topichead');
  head.append(el('h2', '', title));
  if (items.length) head.append(kindButtons(title, items));
  return head;
}
function topicCard(title, items, n) {
  const card = el('div', 'row topic'), body = el('span', 'body');
  // hosszú tételnél a zárójeles részletezés külön, kisebb betűvel jelenik meg
  const text = title.replace(/^\d{1,3}[.)]\s*/, '');
  const [, main, more] = (text.length > 70 && text.match(/^([^(]{12,}?)\s*(\(.*)$/)) || [null, text, ''];
  body.append(el('strong', '', main));
  if (more) body.append(el('small', '', more.replace(/^\((.*)\)$/, '$1')));
  if (items.length) { body.append(kindButtons(title, items)); card.onclick = () => showMaterials(title, items); }
  else card.classList.add('bare');
  card.append(el('span', 'time', n), body);
  return card;
}

async function renderTopics() {
  const box = el('div');
  box.append(el('p', 'empty', 'Betöltés…'));
  $('list').append(box);
  const get = async name => {
    try { const res = await fetch(name, { cache: 'no-cache' }); return res.ok ? await res.blob() : null; }
    catch { return null; }
  };
  const [txt, pdf, extra] = await Promise.all([get('tetelek.txt'), get('tetelek.pdf'), get('tetelek-anyagok.json')]);
  let attached = {};
  try { if (extra) attached = JSON.parse(await extra.text()); } catch {}
  const parts = [];
  if (txt) {
    const topics = parseTopics(decodeText(await txt.arrayBuffer()));
    let n = 0;
    for (const t of topics) {
      if (!t.title) { const g = el('section', 'matbox'); g.append(...t.items.map(materialRow)); parts.push(g); continue; }
      const items = [...t.items, ...(attached[topicKey(t.title)] || [])];
      if (t.head) { parts.push(topicHead(t.title, items)); continue; }
      n++;
      parts.push(topicCard(t.title, items, t.title.match(/^\d{1,3}/)?.[0] || String(n)));
    }
  }
  if (pdf) {
    const a = el('a', 'link', 'Tételsor PDF mentése / megnyitása');
    a.href = 'tetelek.pdf'; a.target = '_blank'; a.rel = 'noopener';
    try { parts.push(await pdfView(new Blob([pdf], { type: 'application/pdf' }))); }
    catch { parts.push(el('p', 'err', 'A PDF itt nem jeleníthető meg, nyisd meg az alábbi linkkel.')); }
    parts.push(a);
  }
  if (!parts.length) {
    const old = materialsFor(TOPICS);
    if (old.length) parts.push(...old.map(materialRow));
    else parts.push(materialsError ? el('p', 'err', materialsError) : el('p', 'empty', 'A tételsor még nincs feltöltve.'));
  }
  box.replaceChildren(...parts);
}

// Ikon az anyag fajtájához: fülhallgató = hang/podcast, lejátszás = videó
function materialIcon(m) {
  if (m.kind) return { audio:'🎧', video:'▶️' }[m.kind] || '';
  const hint = `${m.name} ${m.url || ''} ${m.filename || ''}`.toLocaleLowerCase('hu');
  if (m.mime?.startsWith('audio/') || /podcast|spotify\.com|soundcloud\.com|\.(mp3|m4a|wav)\b/.test(hint)) return '🎧';
  if (m.mime?.startsWith('video/') || /youtube\.com|youtu\.be|vimeo\.com|videó|video|\.(mp4|mov|webm)\b/.test(hint)) return '▶️';
  return '';
}

function materialRow(m) {
  const row = el('div', 'material');
  row.append(el('strong', '', [materialIcon(m), m.name].filter(Boolean).join(' ')));
  if (m.text) {
    const list = el('ol', 'topics');
    // a beillesztett szöveg saját sorszámozását elhagyjuk
    m.text.split('\n').map(t => t.trim().replace(/^\d{1,3}[.)]\s+/, '')).filter(Boolean).forEach(t => list.append(el('li', '', t)));
    row.append(list); return row;
  }
  if (m.url) {
    if (!/^https?:\/\//i.test(m.url)) return row;
    const a = el('a', 'link', 'Link megnyitása'); a.href = m.url; a.target = '_blank'; a.rel = 'noopener';
    row.append(a); return row;
  }
  if (m.plain) {
    const src = encodeURI(m.plain).replace(/#/g, '%23'), type = m.mime.split('/')[0];
    const a = el('a', 'link', 'Megnyitás / mentés'); a.href = src; a.target = '_blank'; a.rel = 'noopener';
    const missing = () => el('p', 'err', `A(z) ${m.plain} fájl nincs fent a tárhelyen (a név betűre pontosan egyezzen).`);
    if (type === 'audio' || type === 'video') {
      const v = el(type); v.controls = true; v.playsInline = true; v.preload = 'metadata'; v.src = src;
      v.onerror = () => v.replaceWith(missing());
      row.append(v, a);
    } else if (m.mime === 'application/pdf') {
      const open = el('button', 'show', 'PDF megnyitása');
      open.onclick = async () => {
        open.disabled = true; open.textContent = 'Betöltés…';
        const res = await fetch(src).catch(() => null);
        if (!res?.ok) return open.replaceWith(missing());
        try { open.replaceWith(await pdfView(await res.blob()), a); }
        catch { open.replaceWith(a); }
      };
      row.append(open);
    } else row.append(a);
    return row;
  }
  const kind = m.mime.split('/')[0];
  const b = el('button', 'show', `${{ video:'Videó lejátszása', audio:'Hang lejátszása' }[kind] || 'Fájl megnyitása'} (${(m.size/1048576).toFixed(1)} MB)`);
  b.onclick = async () => {
    b.disabled = true; b.textContent = 'Betöltés…';
    row.querySelector('.err')?.remove();
    let step = 'A fájl letöltése nem sikerült (nincs internet?).';
    try {
      const res = await fetch(m.file);
      if (!res.ok) { step = `A(z) ${m.file} fájl nincs fent a tárhelyen (hibakód: ${res.status}).`; throw new Error(); }
      step = `A(z) ${m.file} nem nyitható ki: más jelszóval készült, vagy sérült.`;
      const isPdf = m.mime === 'application/pdf' || /\.pdf$/i.test(m.filename);
      const blob = new Blob([await decryptFile(await res.arrayBuffer(), store.get(PW))], { type: isPdf ? 'application/pdf' : m.mime });
      const url = URL.createObjectURL(blob); blobUrls.push(url);
      let view;
      if (kind === 'video' || kind === 'audio') { view = el(kind); view.controls = true; view.playsInline = true; view.src = url; }
      else if (kind === 'image') { view = el('img'); view.src = url; view.alt = m.name; }
      else if (isPdf) {
        try { view = await pdfView(blob); }
        catch (err) { view = el('p', 'err', `A PDF nem jeleníthető meg itt (${err.message}). Mentsd el az alábbi linkkel.`); }
      }
      else if (m.mime === 'text/plain') view = el('pre', '', await blob.text());
      const a = el('a', 'link', 'Mentés / megnyitás'); a.href = url; a.download = m.filename;
      const extra = [a], file = new File([blob], m.filename, { type: blob.type });
      if (navigator.canShare?.({ files: [file] })) {
        const share = el('button', 'show', 'Megosztás / megnyitás másik appban');
        share.onclick = () => navigator.share({ files: [file] }).catch(() => {});
        extra.push(share);
      }
      b.replaceWith(...(view ? [view, ...extra] : extra));
    } catch (err) {
      b.disabled = false; b.textContent = 'Próbáld újra';
      row.append(el('p', 'err', err.message ? `${step} (${err.message})` : step));
    }
  };
  row.append(b); return row;
}

function showMaterials(title, items = materialsFor(title)) {
  const d = $('materials'), close = el('button', 'primary', 'Bezárás');
  close.onclick = () => d.close();
  d.onclose = () => { d.replaceChildren(); };
  d.replaceChildren(el('h3', '', title), ...items.map(materialRow), close);
  d.showModal();
}

function materialButton(title) {
  const n = materialsFor(title).length, b = el('button', 'show', `📎 Anyagok (${n})`);
  b.onclick = ev => { ev.stopPropagation(); showMaterials(title); };
  return b;
}

function renderMaterials() {
  if (materialsError) return $('list').append(el('p', 'err', materialsError));
  const titles = [...new Set(materials.map(m => m.title))].filter(t => t !== TOPICS).sort((a,b) => a.localeCompare(b, 'hu'));
  for (const t of titles) {
    const box = el('section', 'matbox');
    box.append(el('h2', '', t || 'Általános segédanyagok'), ...materialsFor(t).map(materialRow));
    $('list').append(box);
  }
  if (!titles.length) $('list').append(el('p', 'empty', 'Még nincs feltöltött segédanyag.'));
}

// Üzenetek: uzenetek.enc; az üres csoportlista mindenkinek szól
const READ = 'orarend.read';
let messages = [], messagesError = '';
async function loadMessages() {
  messagesError = '';
  let res;
  try { res = await fetch('uzenetek.enc', { cache: 'no-cache' }); }
  catch { messagesError = 'Az üzenetek most nem tölthetők be (nincs internet?).'; return; }
  if (res.status === 404) { messages = []; return; }
  if (!res.ok) { messagesError = `Az üzenetek nem tölthetők be (hibakód: ${res.status}).`; return; }
  try { messages = JSON.parse(await (await decryptFile(await res.arrayBuffer(), store.get(PW))).text()); }
  catch { messagesError = 'Az üzenetek más jelszóval készültek, mint az órarend, vagy sérültek.'; }
}
const myMessages = () => messages.filter(m => !m.groups.length || m.groups.some(g => mine.includes(g))).sort((a,b) => b.date.localeCompare(a.date));
function readIds() { try { return JSON.parse(store.get(READ)) || []; } catch { return []; } }
const unread = () => { const seen = readIds(); return myMessages().filter(m => !seen.includes(m.id)); };

function messageCard(m, fresh) {
  const card = el('article', 'msg' + (fresh ? ' fresh' : ''));
  const when = new Date(m.date).toLocaleString('hu-HU', { month:'long', day:'numeric', hour:'2-digit', minute:'2-digit' });
  card.append(el('small', '', `${when} · ${m.groups.length ? m.groups.join(', ') : 'Mindenkinek'}`));
  const p = el('p');
  m.text.split(/(https?:\/\/[^\s]+)/).forEach((part, i) => {
    if (!(i % 2)) return p.append(part);
    const a = el('a', 'link', part); a.href = part; a.target = '_blank'; a.rel = 'noopener'; p.append(a);
  });
  card.append(p);
  return card;
}

// Felugró ablak az olvasatlan üzenetekkel; bezáráskor olvasottnak számítanak
function showPopup() {
  const d = $('popup'), list = unread();
  if (d.open || !list.length || !$('picker').hidden || !$('lock').hidden) return;
  const x = el('button', 'x', '✕'), close = el('button', 'primary', 'Bezárás');
  x.setAttribute('aria-label', 'Bezárás');
  x.onclick = close.onclick = () => d.close();
  const head = el('div', 'pophead');
  head.append(el('h3', '', list.length > 1 ? `Új üzenetek (${list.length})` : 'Új üzenet'), x);
  d.onclose = () => { store.set(READ, JSON.stringify([...readIds(), ...list.map(m => m.id)].slice(-500))); render(); };
  d.replaceChildren(head, ...list.map(m => messageCard(m)), close);
  d.showModal();
}

function renderMessages() {
  if (messagesError) $('list').append(el('p', 'err', messagesError));
  const list = myMessages();
  if (!list.length && !messagesError) return $('list').append(el('p', 'empty', 'Még nem kaptál üzenetet.'));
  const seen = readIds();
  $('list').append(...list.map(m => messageCard(m, !seen.includes(m.id))));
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
  if (materialsFor(e.title).length) { const b = materialButton(e.title); b.addEventListener('click', () => d.close()); d.append(b); }
  d.append(close); d.showModal();
}

// Egy óra: kompakt sor a napi nézetben, cella a heti és havi rácsban
function item(e, cls) {
  const b = el('div', `${cls} ${typeClass(e)}${e.title === 'Ebédszünet' ? ' break' : ''}`);
  const body = el('span', 'body');
  body.append(el('strong', '', e.title), el('small', '', [e.place, e.teachers.join(', ')].filter(Boolean).join(' · ')));
  b.append(el('span', 'time', cls === 'row' ? `${e.start}\n${e.end}` : `${e.start}–${e.end}`), body);
  if (locate(e.place)) body.append(mapButton(e.place));
  if (materialsFor(e.title).length) body.append(materialButton(e.title));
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
  const n = unread().length;
  document.querySelector('[data-view=messages]').dataset.count = n || '';
  const events = myEvents(), today = iso(new Date());
  if (view === 'messages') { $('pager').hidden = true; return renderMessages(); }
  if (view === 'materials') { $('pager').hidden = true; return renderMaterials(); }
  if (view === 'topics') { $('pager').hidden = true; return renderTopics(); }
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
  $('picker').hidden = true; render(); showPopup();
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
    await loadMaterials();
    await loadMessages();
    $('status').hidden = true;
    $('block').textContent = data.block || ''; $('block').hidden = !data.block;
  })().finally(() => loading = null);
}

// Reggeli e-mail: a gomb csak akkor látszik, ha az email.txt fent van a tárhelyen
async function mailLink() {
  try {
    const res = await fetch('email.txt', { cache: 'no-cache' });
    const url = res.ok ? (await res.text()).trim() : '';
    if (!/^https:\/\/script\.google\.com\/\S+\/exec$/.test(url)) return;
    const a = el('a', 'link', '✉️ Reggeli órarend e-mailben');
    a.target = '_blank'; a.rel = 'noopener';
    a.href = url;
    a.onclick = () => { a.href = url + (mine.length === 1 ? '?cs=' + encodeURIComponent(mine[0]) : ''); };
    document.querySelector('main').append(a);
  } catch {}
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
  showPopup();
  mailLink();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load().then(render).then(showPopup).catch(() => {}); });
  // nyitva hagyott appban 3 percenként megnézi, jött-e új üzenet
  setInterval(() => { if (!document.hidden && $('lock').hidden) loadMessages().then(() => { if (unread().length) { render(); showPopup(); } }); }, 180000);
})();
