const $ = id => document.getElementById(id);
const KEY = 'orarend.groups', VIEW = 'orarend.view';
const store = { get(k){ try { return localStorage.getItem(k) } catch { return null } }, set(k,v){ try { localStorage.setItem(k,v) } catch {} } };
let data, mine = [], view = 'day', cursor;

const parse = s => new Date(s + 'T12:00:00');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const addDays = (s,n) => { const d = parse(s); d.setDate(d.getDate()+n); return iso(d); };
const monday = s => addDays(s, -((parse(s).getDay()+6)%7));
const fmt = (s,o) => parse(s).toLocaleDateString(LOCALE(), o);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

// oktatói mód: teacher = { name, email }, tcfg = az oktato.enc tartalma
const TEACHER = 'orarend.teacher', TPW = 'orarend.teacherpw';
let teacher = null, tcfg = null;
const myEvents = () => teacher
  ? data.events.filter(e => e.title !== 'Ebédszünet' && (e.allTeachers || teacherNames(e.teachers).includes(teacher.name)))
  : data.events.filter(e => e.groups.some(g => isAll(g) || mine.includes(g)));
const langOf = e => e.lang || tcfg?.lang || 'magyar';

// Helyszín -> épület a térképen. pin: szárny jelölése a térkép koordinátáiban
const ROOMS = [
  [/^(tanterem|lecture hall)$/i, { b:'A', text:'A épület, földszint' }],
  [/^haynal/i, { b:'A', text:'A épület, 2. emelet, déli szárny', pin:[180,470] }],
  [/^bdg\.?\s*["“”„]?\s*a\b/i, { b:'A' }], [/^bdg\.?\s*["“”„]?\s*b\b/i, { b:'B' }], [/^bdg\.?\s*["“”„]?\s*g\b/i, { b:'G' }], [/^tx bdg/i, { b:'Tx' }], [/^derma/i, { b:'Bőr' }],
  [/^msd/i, { b:'A', text:'A épület, 2. emelet, északi szárny', pin:[192,318] }],
  [/^baross( bdg\.?)? 2/i, { b:'Tx', text:'Tx épület, 2. emelet' }],
  [/^könyvtár/i, { b:'B', text:'B épület, magasföldszint' }],
  [/^a ép|^(building|gebäude) a\b/i, { b:'A' }], [/^b ép|^(building|gebäude) b\b/i, { b:'B' }], [/^g ép|^(building|gebäude) g\b/i, { b:'G' }], [/^bőr|^dermatolog|^hautklinik/i, { b:'Bőr' }],
];
const locate = place => ROOMS.find(([re]) => re.test(place.trim()))?.[1];

// Integető, varázsló kalapos doktor / doktornő a térképen (hallgatóknak). Képsor: 4 képkocka × 2 alak, egy kocka 34×44 képpont.
const DOKI_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAIgAAABYCAYAAAAuhL99AAAGnUlEQVR42u2cbWgcRRjH/3ccJAhXseIVGnxhD4K9xCgWKraixg+xii8hHzSmDUiVUl8CUkIqQb9ELW0IIrTGLwpCNYSAoWpRmw+pQmhRjGBMrhK4oy2mkBMrJBDyKeuHdDd7b7uzuzOzZ/J/4Eh2bnfnl2dmnnlmM/sHaDQajUZTYjFZNzJSSbOr+UJZ+chsK/KF5ZiuP6gah26WWucQZYirBuxqvgAjlTRrYTTUCkstcIgyxFT10pHZ1iIYHaPGbbToZKllDr8M0iJIpsUAALx3bskuyxeWY/nCckxnSLU4SkOpbpZSf0TN4TQ/DAnZvbR7zzVcLPQUVazDEaUcVwqzZRw6WET8EQVHJX9oy0EyLQayM3kAwJnPP41sXiWHfI647Dmu++VXtTuCHOo4pESQlw4+Z4cxANibOhVJlk4O+RzxsL0002Lg3b6PIguj1TjO/HJXTXD83/0Rxya17j3XQAvvj5jMdb4VyiyrlL2L3Fs0w1bJ4YdFNUeU7RLz2yjW+bnv7reP/+nfCF+3H9/oqemnf/flECOVNHNXvl6/9p7nhRpGBYdfFtUcfgaMbI5EiSPMSheWJjbrvfQtz5vvTZ0C0GPKWv9vNQ6vttHBEfMaKc6kp5pZa20Rc3t6Z6SSZm9bGgAwNJErOk8nhxuLbn9UaxtdHAkA+OTwUc8b+KksqOULy7GhiZzZ25ZGb1saQxO5slGjg6OUJSp/iLSNao6Y18i1vl8PS+HsYqFHKKy6RRGZHF7h1S2KyOLIF5Zjzqmiku91+qO0/oToaCqds4JYdvwk8tl5PPPOZ2aQHEAWBwCce/8VGJnGQDyyOKzOEZRFFodb/QnR0O4cPffuvAPjp3s9K+54cwh/Xv/b7hwAYGQaQ00zYTic11ocXjzujROOw44EIVjCcnj5IvSDskzHMddjZ+dQaSIcliNFeW52VqVPPb1YnAy9bWnhR+Ui/hCpP+4XJF9YjllRwcusXlqtscKGZ78c1nVBeKr5pJQjn50v/t5xXBo9ZPomiD9E6g+1H2RtZqUsOmTHT2JtZgXxlluKyuv2vba+XNuxzfMZhMiUF5TDyZPesU3q3oy1mRUYLcVh2sg0unKIsKj2h1vbJMKAWJWdfXvELms/0eXqDBXmh8NIJc3c4vour9zikt0wujlUsshsl8ARJJ+dt5Oa9hNdFb/X8rwiBIffaCaTw9k5RFlk+8PJUK3+uEhSFGYvgwiEaHIWdk9FaaMEzUNk7+3w0VGVcvhy5PDBB8zVqWH7Y8FYYL/O/mWapmm27e8yH538xv607e8ynWakkkW/R8kRlEUlhx+WKNolLrq8yy0u2Vl8bnEJLzyxS9fjbmkcQaOHSo6gUVVXu/jKQYI4OExIV8Uha77fLBwIumHIGXqceQQAjE1exu6mBjx24VvUD47a16z2deKL/tMAgDsvnS/KzIM6gxzRcSREHuPeBLChxiYvF5232teJ+sFRrPZ12gAy3wEhR3QccT9QlW74U+uzrscq8hJy6OOQsml58NZM0c+ojBzyOaTtah/4YAAAMD23gOm5hcicQg65HAkZEA89mMb03AJ2NzVEOmLIIZ9j074XQ0N0CkPWMmt78xt22Y3Zj8uOVb/FTg71HPGwyywZ58lY7pFDDQenGBo7CC2CHGTn9tuKyq7f+BeVylTPueRQy5EIMdeZgmWq51xy1BgHjUaj0Wg0GrXaqdVOrXZQq51a7dRqp1Y7tdqp1U6tdmq1UyMd1GqnRjo5qNVODmq1U6udWu2gVju12qnVTq12arVTq51a7dRqB7XaqdUOarVTq51a7dRqp1Y7tdqla7UbqaR5/JG7AQDtR1/3rPjsh8MAgP6pq1K12sNwiOiT+2ncMByytNrDcHjVT632LazVLtI28bAgQWCjNNla7V6CuW5Cvqp07GW2DbXaqdVOrXZqtVOrnVrtATki12oXgdCpTU6tdokR5NCRwzh0xE5mbJj+qasYG+hFXVMDnnzqgK3DCQD1g6M4//2X2LUPmPnhPimQKjiCjFiZHGE6qiwOkYHrS6vdghDVBH/xqz/stbZMjfSgHLK12mVwyNBqV9ku1GonB6jVTg5qtZODWu3koFY7OWqNw/f+SCuMOeWdf/5tI7NO1NWXfS8rGSOHfg5qtZODOqk06FMYci6xnP8xzHQcKztW+SY7OfRwJIIusYT2Rih8SYgcejg4xdDYQWgRaLX/aDxcVPZ4/hIqlal+F5UcajmkvX5Y+n6HTukpctQeB22L2H/3Ha5tEL+ZiQAAAABJRU5ErkJggg==';
function dokiMarker(x, y) {
  const row = Math.random() < .5 ? 0 : 1;   // minden megnyitáskor véletlenül
  const star = 'M0-5 1.4-1.7 5-1.5 2.3 .8 3.1 4.4 0 2.4-3.1 4.4-2.3 .8-5-1.5-1.4-1.7Z', colors = ['#ffe600', '#ff1493', '#00c8ff', '#2ee600', '#a020f0', '#ff6a00', '#ff1f1f'];
  // telt, élénk szín sötét kerettel, hogy a hóban és a sötét tetőkön is kiugorjon
  const shine = c => `<path d="${star}" fill="${c}" stroke="#14081f" stroke-width="1.1" stroke-linejoin="round"/><path d="${star}" fill="${c}"/><circle r=".7" fill="#fff"/>`;
  // a pálca hegyéből szétszóródó csillagok, majd a figura körül felvillanók
  const spray = Array.from({ length: 8 }, (_, i) => {
    const a = i / 8 * 2 * Math.PI + (i % 3) * .25, r = 9 + (i * 5) % 8;
    return `<g transform="translate(-15 -28)"><g class="dkstar" style="--x:${(Math.cos(a) * r).toFixed(1)}px;--y:${(Math.sin(a) * r).toFixed(1)}px;animation-delay:-${(i * .59 % 2.4).toFixed(2)}s"><g transform="scale(.95)">${shine(colors[i % 7])}</g></g></g>`;
  }).join('');
  const glint = [[15,-34],[-20,-10],[-6,-45]].map(([px, py], i) =>
    `<g transform="translate(${px} ${py})"><g class="dktwinkle" style="animation-delay:-${(i * .9).toFixed(2)}s"><g transform="scale(.8)">${shine(colors[(i + 2) % 7])}</g></g></g>`).join('');
  // megnyitáskor nagy, élénk csillagzápor, ami pár másodperc alatt elhalkul a fenti nyugodt szórásra
  const burst = Array.from({ length: 16 }, (_, i) => {
    const a = i / 16 * 2 * Math.PI + (i % 3) * .25, r = 11 + (i * 7) % 15;
    return `<g transform="translate(-15 -28)"><g class="dkstar" style="--x:${(Math.cos(a) * r).toFixed(1)}px;--y:${(Math.sin(a) * r).toFixed(1)}px;animation-duration:1.6s;animation-delay:-${(i * .37 % 1.6).toFixed(2)}s">${shine(colors[i % 7])}</g></g>`;
  }).join('');
  return `<g class="doki" transform="translate(${x} ${y}) scale(2.27)"><ellipse cx="0" cy="0" rx="10" ry="2.2" fill="#000" opacity=".3"/>
    <svg class="dkb" x="-18.5" y="-43" width="34" height="44" viewBox="0 ${row * 44} 34 44"><image class="dkf" href="${DOKI_PNG}" width="136" height="88"/></svg>${spray}${glint}<g class="dkburst">${burst}</g></g>`;
}

async function showMap(place) {
  const room = locate(place), d = $('map');
  const svg = new DOMParser().parseFromString(await (await fetch('map.svg')).text(), 'image/svg+xml').documentElement;
  if (new Date().getDay() === 5) svg.classList.add('friday');   // pénteken a kémény konfettit ereget
  // évszak a dátum szerint; télen és ősszel néha esik (minden megnyitáskor új az időjárás)
  const season = ['winter','winter','spring','spring','spring','summer','summer','summer','autumn','autumn','autumn','winter'][new Date().getMonth()], luck = Math.random();
  svg.classList.add('m-' + season);
  svg.style.setProperty('--amb', (1 + Math.random() * 5).toFixed(1) + 's');   // ennyi idő múlva jön a mentő, aztán 40 mp-enként
  if (season === 'winter' && luck < .65) svg.classList.add(luck < .45 ? 'm-snowing' : 'm-raining');
  if (season === 'autumn' && luck < .6) svg.classList.add('m-raining');
  svg.querySelectorAll('[data-b]').forEach(n => n.classList.add(n.dataset.b === room.b ? 'hit' : 'dim'));
  if (room.pin && teacher) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    for (const [k,v] of Object.entries({ cx:room.pin[0], cy:room.pin[1], r:11, class:'pin' })) c.setAttribute(k,v);
    svg.append(c);
  }
  const close = el('button', 'primary', 'Bezárás');
  close.onclick = () => d.close();
  const where = room.text || (room.b === 'Bőr' ? 'Bőrklinika' : room.b + ' épület');
  d.replaceChildren(el('h3','',place), el('p','',where), svg, close);
  if (!d.open) d.showModal();
  if (!teacher) {   // a hallgatóknál pont helyett a figura; a helyet a megjelenés után lehet kimérni
    // kézzel kimért helyek (talppont), hogy a figura ne takarja az épületek betűjelét és az utcaneveket
    const spot = room.pin ? (room.pin[1] < 400 ? [192, 336] : [186, 490])
      : { A:[246, 412], Tx:[285, 175], G:[282, 350], B:[128, 644], 'Bőr':[390, 764] }[room.b];
    if (spot) svg.insertAdjacentHTML('beforeend', dokiMarker(...spot));
  }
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
// oktatóknak szóló üzenetek: oktato-uzenetek.enc, az oktatói jelszóval; az üres névlista minden oktatónak szól
let tMessages = [], tMessagesError = '';
async function loadTeacherMessages() {
  tMessagesError = '';
  if (!store.get(TPW)) { tMessages = []; return; }
  try {
    const res = await fetch('oktato-uzenetek.enc', { cache: 'no-cache' });
    if (res.status === 404) { tMessages = []; return; }
    if (!res.ok) throw new Error();
    tMessages = JSON.parse(await (await decryptFile(await res.arrayBuffer(), store.get(TPW))).text());
  } catch { tMessagesError = 'Az oktatói üzenetek most nem tölthetők be.'; }
}
async function loadMessages() {
  await loadTeacherMessages();
  messagesError = '';
  let res;
  try { res = await fetch('uzenetek.enc', { cache: 'no-cache' }); }
  catch { messagesError = 'Az üzenetek most nem tölthetők be (nincs internet?).'; return; }
  if (res.status === 404) { messages = []; return; }
  if (!res.ok) { messagesError = `Az üzenetek nem tölthetők be (hibakód: ${res.status}).`; return; }
  try { messages = JSON.parse(await (await decryptFile(await res.arrayBuffer(), store.get(PW))).text()); }
  catch { messagesError = 'Az üzenetek más jelszóval készültek, mint az órarend, vagy sérültek.'; }
}
const myMessages = () => (teacher ? tMessages.filter(m => !m.to.length || m.to.includes(teacher.name))
  : messages.filter(m => !m.groups.length || m.groups.some(g => mine.includes(g)))).sort((a,b) => b.date.localeCompare(a.date));
function readIds() { try { return JSON.parse(store.get(READ)) || []; } catch { return []; } }
const unread = () => { const seen = readIds(); return myMessages().filter(m => !seen.includes(m.id)); };

function messageCard(m, fresh) {
  const card = el('article', 'msg' + (fresh ? ' fresh' : ''));
  const when = new Date(m.date).toLocaleString(LOCALE(), { month:'long', day:'numeric', hour:'2-digit', minute:'2-digit' });
  card.append(el('small', '', `${when} · ${m.to ? (m.to.length ? 'Kiválasztott oktatóknak' : 'Minden oktatónak') : m.groups.length ? m.groups.join(', ') : 'Mindenkinek'}`));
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
  if (document.querySelector('dialog[open]') || !list.length || !$('picker').hidden || !$('lock').hidden) return;   // vetített QR-kódra nem ugrik fel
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
  const error = teacher ? tMessagesError : messagesError;
  if (error) $('list').append(el('p', 'err', error));
  const list = myMessages();
  if (!list.length && !error) return $('list').append(el('p', 'empty', 'Még nem kaptál üzenetet.'));
  const seen = readIds();
  $('list').append(...list.map(m => messageCard(m, !seen.includes(m.id))));
}

const typeClass = e => ({ 'előadás':'lec', 'szeminárium':'sem', 'gyakorlat':'lab', 'külső gyakorlat':'ext' }[e.type.toLocaleLowerCase('hu')] || '');
const timeText = e => e.allDay ? 'egész nap' : `${e.start}–${e.end}`;
const groupText = e => e.groupText || e.groups.join(', ');

function showDetail(e) {
  const d = $('detail'), close = el('button', 'primary', 'Bezárás');
  close.onclick = () => d.close();
  d.replaceChildren(el('h3', '', e.title));
  for (const [label, value] of [['Időpont', `${fmt(e.date,{month:'long',day:'numeric',weekday:'long'})}, ${timeText(e)}`], ['Típus', e.type],
    ['Helyszín', e.place], ['Oktató', e.teachers.join(', ')], ['Csoport', groupText(e)], ['Nyelv', teacher ? tr(langOf(e)) : e.lang]])
    if (value) { const p = el('p'); p.append(el('span','label',label+': '), value); d.append(p); }
  const worth = payLine(e); if (worth) d.append(worth);
  const won = achLine(e); if (won) d.append(won);
  if (!teacher && canScan(e) && e.date === iso(new Date())) { const b = scanButton(); b.addEventListener('click', () => d.close()); d.append(b); }
  if (e.link) { const l = el('a', 'link', 'Csatlakozás (Zoom)'); l.href = e.link; l.target = '_blank'; l.rel = 'noopener'; d.append(l); }
  if (locate(e.place)) d.append(mapButton(e.place));
  if (materialsFor(e.title).length) { const b = materialButton(e.title); b.addEventListener('click', () => d.close()); d.append(b); }
  if (teacher && !e.allDay) { const b = qrButton(e); b.addEventListener('click', () => d.close()); d.append(b); }
  d.append(close); d.showModal();
}

// ---------- Ügyelet és osztályos beosztás (oktatói jelszóval titkosítva) ----------
// az ügyelet minden nap reggel 8-kor vált (budapesti idő): 8 előtt még az előző napi csapat van szolgálatban
const DUTY_HOUR = 8;
const dutyToday = () => { const b = budapest(new Date()); return b.h < DUTY_HOUR ? addDays(b.date, -1) : b.date; };
let shownDuty = dutyToday();
let dutyMode = 'day', staffDay = shownDuty, rotaQuery = '';
// nyitva hagyott appban is váltson: ha a mai ügyelet volt kiválasztva, átlép az újra
function tickDuty() {
  const now = dutyToday();
  if (now === shownDuty) return;
  if (staffDay === shownDuty) staffDay = now;
  shownDuty = now;
  if (view === 'duty' && data && $('lock').hidden && $('picker').hidden) render();
}
const staffCache = {};
async function loadStaff(file) {
  const res = await fetch(file, { cache: 'no-cache' }).catch(() => null);
  if (!res) throw new Error('Most nem tölthető be (nincs internet?).');
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Nem tölthető be (hibakód: ' + res.status + ').');
  const buf = await res.arrayBuffer(), tag = store.get(TPW) + new Uint8Array(buf.slice(4, 32)).join('.');
  if (staffCache[file]?.tag === tag) return staffCache[file].data;
  let data;
  try { data = JSON.parse(await (await decryptFile(buf, store.get(TPW))).text()); }
  catch { throw new Error('Az adat más oktatói jelszóval készült, vagy sérült.'); }
  staffCache[file] = { tag, data };
  return data;
}
const isMe = name => samePerson(name, teacher.name);
function nameLine(name, tag = 'div') { return el(tag, isMe(name) ? 'me' : '', name); }

function dutyCards(duty, day, big) {
  const names = duty.days[day];
  if (!names) return [el('p', 'empty', 'Erre a napra nincs feltöltött ügyelet.')];
  return names.map((n, i) => {
    if (!n) return '';
    const c = el('div', 'duty' + (big ? ' big' : '') + (isMe(n) ? ' mine' : ''));
    c.append(el('small', '', duty.roles[i] || `${i + 1}. ügyeletes`), el('strong', '', n));
    return c;
  });
}

// Napi ügyelet ábrán: felül az ügyeletvezető, alatta a többiek, azonos méretben
const DOC = [
  '.....hhhhhh.....',
  '....hhhhhhhh....',
  '...hhhhhhhhhh...',
  '...hhsssssshh...',
  '...hsessssesh...',
  '....ssssssss....',
  '....sssmmsss....',
  '.....ssssss.....',
  '...wwwbssbwww...',
  '..wwkwwbbwwkww..',
  '.wwwkwwbbwwkwww.',
  '.wwwkwwbbwwkwww.',
  '.wwwwkwbbwwkwww.',
  '.wwwwwkbbwkkkww.',
  '.wwwwwwbbwkgkww.',
  '.wwwwwwbbwkkkww.',
];
function docIcon(i, size) {
  const color = { h: ['#4a3426','#1f1f2b','#b0602c'][i % 3], s:'#f2c29b', e:'#22264a', m:'#c06a5a', w:'#f4f6ff', b:'#5fb8a8', k:'#39406b', g:'#c9d2e8' };
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 16 ${DOC.length}`); svg.setAttribute('width', size); svg.setAttribute('height', size * DOC.length / 16);
  svg.setAttribute('shape-rendering', 'crispEdges'); svg.setAttribute('aria-hidden', 'true');
  DOC.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    const r = document.createElementNS(ns, 'rect');
    r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', 1); r.setAttribute('height', 1); r.setAttribute('fill', color[ch]);
    svg.append(r);
  }));
  return svg;
}
// Koppintásra: pörgés, és két trombitából konfetti az adott kártyára
const TRUMPET = [
  '................yy..',
  '...............yyy..',
  '......w.w.w...yyyo..',
  '......y.y.y..yyyyo..',
  'oyyyyyyyyyyyyyyyyo..',
  'oyoooooooooyyyyyyo..',
  'o....y......yyyyyo..',
  '.....yyyyyyyo.yyyo..',
  '...............yyo..',
  '................yo..',
];
function pixelArt(rows, color, width) {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), cols = rows[0].length;
  svg.setAttribute('viewBox', `0 0 ${cols} ${rows.length}`); svg.setAttribute('width', width); svg.setAttribute('height', width * rows.length / cols);
  svg.setAttribute('shape-rendering', 'crispEdges'); svg.setAttribute('aria-hidden', 'true');
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    const r = document.createElementNS(ns, 'rect');
    r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', 1); r.setAttribute('height', 1); r.setAttribute('fill', color[ch]);
    svg.append(r);
  }));
  return svg;
}
// side: -1 = bal oldali trombita, 1 = jobb oldali; mindkettő a név magasságából, kifelé fúj
function trumpet(box, card, side) {
  const name = card.querySelector('strong');
  const W = 56, x = card.offsetLeft + (side > 0 ? card.offsetWidth - 8 : 8), y = name.offsetTop + name.offsetHeight / 2;
  const t = el('span', 'trumpet');
  t.append(pixelArt(TRUMPET, { y:'#ffd766', o:'#c8942c', w:'#fff3c4' }, W));
  t.style.cssText = `left:${x}px;top:${y}px`;
  box.append(t);
  const pose = s => `translate(-50%,-50%) scaleX(${side}) rotate(-60deg) scale(${s})`;
  // beugrik, háromszor megfújja, eltűnik
  t.animate([[0, .2, 0], [.08, 1, 1], [.12, 1.25, 1], [.18, 1, 1], [.34, 1, 1], [.38, 1.25, 1], [.44, 1, 1], [.6, 1, 1], [.64, 1.25, 1], [.7, 1, 1], [.9, 1, 1], [1, .6, 0]]
    .map(([offset, s, opacity]) => ({ offset, opacity, transform: pose(s) })), { duration: 2600, fill: 'both' }).onfinish = () => t.remove();
  return { x: x + side * 14, y: y - 24 };   // a tölcsér szája
}
function confetti(box, from, side, delay) {
  const colors = ['#ffd766','#ff6b6b','#5fd0b8','#7aa5ff','#f49ad5','#fff'];
  for (let i = 0; i < 18; i++) {
    const bit = el('i', 'confetti'), a = -(38 + Math.random() * 44) * Math.PI / 180, r = 40 + Math.random() * 85;
    // a képernyő szélén túl ne szálljon
    const dx = Math.max(-from.x, Math.min(box.clientWidth - from.x, side * Math.cos(a) * r)), dy = Math.sin(a) * r, turn = Math.random() * 900 - 450;
    bit.style.cssText = `left:${from.x}px;top:${from.y}px;background:${colors[i % colors.length]}`;
    box.append(bit);
    bit.animate([
      { transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 },
      { transform: `translate(${dx}px,${dy}px) rotate(${turn / 2}deg)`, opacity: 1, offset: .4 },
      { transform: `translate(${dx * 1.08}px,${dy + 85}px) rotate(${turn}deg) rotateX(${turn}deg)`, opacity: 0 }
    ], { duration: 1100 + Math.random() * 700, delay: delay + Math.random() * 160, easing: 'cubic-bezier(.2,.6,.45,1)', fill: 'both' }).onfinish = () => bit.remove();
  }
}
// Új pörgetés bármikor indítható, a futó animáció közben is
const cheerEnd = new WeakMap();
function cheer(box, card) {
  card.trumpets?.forEach(t => t.remove());
  card.getAnimations().forEach(a => a.cancel());
  clearTimeout(cheerEnd.get(card));
  card.classList.add('spin');
  card.trumpets = [];
  const crowded = box.querySelectorAll('.confetti').length > 250;   // sok gyors koppintásnál sem lassul be
  for (const side of [-1, 1]) {
    const mouth = trumpet(box, card, side);
    card.trumpets.push(box.lastElementChild);
    for (const delay of crowded ? [300] : [300, 980, 1660]) confetti(box, mouth, side, delay);
  }
  card.animate([{ transform: 'perspective(600px) rotateY(0)' }, { transform: 'perspective(600px) rotateY(2160deg)' }],
    { duration: 1500, easing: 'cubic-bezier(.15,.55,.3,1)' });
  cheerEnd.set(card, setTimeout(() => card.classList.remove('spin'), 2600));
}
// ---------- megpörgetés: az ügyeletes a saját számlálóján látja, hányszor pörgették meg ----------
const SPINS = 'orarend.spins';   // az utoljára letöltött számok, oktatónként
let spinAsked = 0, spinAll = false, spinNote = '';
const spinQueue = new Map(), spinBox = el('div', 'spins');
function toast(text) {
  document.querySelector('.toast')?.remove();
  const t = el('div', 'toast', text);
  t.setAttribute('role', 'status');
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}
const spinError = err => err.message === 'ismeretlen kérés' ? 'A számlálóhoz a tanári szolgáltatást frissíteni kell.' : 'A számláló most nem elérhető.';
const spinSaved = () => { try { return JSON.parse(store.get(SPINS)) || {}; } catch { return {}; } };
function drawSpins() {
  if (!teacher) return;
  const c = spinSaved()[teacher.name] || {};
  const today = c.day === dutyToday() ? c.today : 0;   // reggel 8-kor nulláról indul
  const b = el('button', '', spinAll ? 'Elrejtés' : 'Összes eddigi');
  b.onclick = () => { spinAll = !spinAll; spinAsked = 0; drawSpins(); checkSpins(); };
  const box = (label, n, ...more) => {
    const d = el('div', 'spinbox');
    d.append(el('small', '', label), el('strong', '', String(n)), ...more);
    return d;
  };
  spinBox.replaceChildren(box('Pörgetéseid', today, b));
  if (spinAll) spinBox.append(box('Eddig összesen', c.total || 0));
  if (spinNote) spinBox.append(el('p', '', spinNote));
}
async function checkSpins() {
  if (!teacher || view !== 'duty' || isTest(teacher.name) || document.hidden || !data || !$('lock').hidden || !$('picker').hidden) return;
  if (Date.now() - spinAsked < 12000) return;
  spinAsked = Date.now();
  const who = teacher.name;
  try {
    const out = await apiCall({ a: 'pokes', teacher: who, key: await teacherKey(tcfg.secret) });
    if (typeof out.total !== 'number') throw new Error('ismeretlen kérés');
    if (teacher?.name !== who) return;
    store.set(SPINS, JSON.stringify({ ...spinSaved(), [who]: { day: out.day, today: out.today, total: out.total } }));
    spinNote = '';
  } catch (err) { spinNote = spinError(err); }
  drawSpins();
}
setInterval(checkSpins, 15000);
document.addEventListener('visibilitychange', checkSpins);

// a gyors koppintásokat összegyűjtve küldi el
function sendSpin(person) {
  const all = teacherList(data.events);
  const to = all.filter(n => samePerson(person, n) || samePerson(n, person));
  if (to.includes(teacher.name) || isMe(person)) return;   // a saját kártya nem számít
  if (isTest(teacher.name)) return toast('Próba módban a pörgetés nem számít.');
  if (!to.length) return toast(`${person} nincs az oktatók listájában, nála nem számít.`);
  const waiting = spinQueue.get(person);
  if (waiting) return void waiting.n++;
  const job = { n: 1 }, from = teacher.name;
  spinQueue.set(person, job);
  setTimeout(async () => {
    spinQueue.delete(person);
    try { await apiCall({ a: 'poke', teacher: from, to, n: job.n, key: await teacherKey(tcfg.secret) }); }
    catch (err) { toast(spinError(err)); }
  }, 1500);
}

function dutyChart(duty, day) {
  const people = (duty.days[day] || []).map((name, i) => ({ name, i, role: duty.roles[i] || `${i + 1}. ügyeletes` })).filter(p => p.name);
  if (!people.length) return el('p', 'empty', 'Erre a napra nincs feltöltött ügyelet.');
  // az ügyeletvezető kerül felülre
  people.sort((a, b) => /^ügyeletvezető/i.test(b.role) - /^ügyeletvezető/i.test(a.role));
  const chart = el('div', 'dchart');
  for (const p of people) {
    const lead = /^ügyeletvezető/i.test(p.role);
    const n = el('button', 'dnode' + (lead ? ' lead' : '') + (isMe(p.name) ? ' mine' : ''));
    n.append(docIcon(p.i, 60), el('small', '', p.role), el('strong', '', p.name));
    if (day !== dutyToday()) n.classList.add('still');
    n.dataset.person = p.name;
    chart.append(n);
  }
  // csak az éppen ügyeletben lévők pörgethetők. A kattintást a tábla figyeli, mert a forgás
  // közben élével álló kártyát nem lehetne eltalálni.
  if (day === dutyToday()) chart.onclick = e => {
    const r = chart.getBoundingClientRect(), x = e.clientX - r.left - chart.clientLeft, y = e.clientY - r.top - chart.clientTop;
    const n = e.target.closest('.dnode') || [...chart.querySelectorAll('.dnode')].find(c =>
      x >= c.offsetLeft && x <= c.offsetLeft + c.offsetWidth && y >= c.offsetTop && y <= c.offsetTop + c.offsetHeight);
    if (!n || day !== dutyToday()) return;
    sendSpin(n.dataset.person);
    cheer(chart, n);
  };
  return chart;
}

function dutyView(duty) {
  const out = [], today = dutyToday(), early = today !== budapest(new Date()).date;
  const modes = el('div', 'modes');
  for (const [mode, label] of [['day','Nap'], ['week','Hét'], ['month','Hónap']]) {
    const b = el('button', mode === dutyMode ? 'on' : '', label);
    b.onclick = () => { dutyMode = mode; render(); };
    modes.append(b);
  }
  out.push(modes);
  if (dutyMode === 'day') {
    out.push(el('h2', 'staffhead', staffDay !== today ? 'Ügyeletesek' : early ? 'Most ügyeletben (reggel 8-ig)' : 'Mai ügyeletesek'), dutyChart(duty, staffDay));
    const next = addDays(staffDay, 1);
    if (duty.days[next]) out.push(el('p', 'nextday', `${staffDay !== today ? 'Másnap' : early ? 'Reggel 8-tól' : 'Holnap'}: ${duty.days[next].filter(Boolean).join(', ')}`));
  } else if (dutyMode === 'week') {
    const m = monday(staffDay);
    for (let i = 0; i < 7; i++) {
      const d = addDays(m, i), names = duty.days[d] || [];
      const some = names.filter(Boolean);
      const row = el('button', 'weekduty' + (d === today ? ' today' : '') + (i > 4 ? ' weekend' : '') + (names.some(isMe) ? ' mine' : ''));
      const list = el('span');
      some.forEach(n => list.append(nameLine(n)));
      if (!some.length) list.textContent = '–';
      row.append(el('b', '', fmt(d, { weekday:'short', day:'numeric' })), list);
      row.onclick = () => { staffDay = d; dutyMode = 'day'; render(); };
      out.push(row);
    }
  } else {
    const month = staffDay.slice(0, 7), grid = el('div', 'cal');
    for (let i = 0; i < 7; i++) grid.append(el('b', '', fmt(addDays('2024-01-01', i), { weekday:'short' })));
    const first = month + '-01';
    for (let i = 0; i < (parse(first).getDay() + 6) % 7; i++) grid.append(el('span'));
    for (let d = first; d.startsWith(month); d = addDays(d, 1)) {
      const b = el('button', '', String(+d.slice(8)));
      if ([0, 6].includes(parse(d).getDay())) b.classList.add('weekend');
      if (duty.days[d]?.some(isMe)) b.classList.add('mine');
      if (d === staffDay) b.classList.add('on');
      b.setAttribute('aria-label', fmt(d, { month:'long', day:'numeric' }));
      b.onclick = () => { staffDay = d; render(); };
      grid.append(b);
    }
    out.push(grid, el('p', 'empty', 'Aranykeret: a saját ügyeleti napjaid. Koppints egy napra.'),
      el('h2', 'staffhead', fmt(staffDay, { month:'long', day:'numeric', weekday:'long' })), ...dutyCards(duty, staffDay, false));
  }
  return out;
}

function rotaView(rota) {
  const list = rota.months[staffDay.slice(0, 7)];
  if (!list) return [el('p', 'empty', 'Erre a hónapra nincs feltöltött beosztás.')];
  const search = el('input', 'field'), box = el('div');
  search.type = 'search'; search.placeholder = 'Keresés névre vagy osztályra'; search.value = rotaQuery;
  search.setAttribute('aria-label', search.placeholder);
  const draw = () => {
    const q = lowHu(rotaQuery);
    const shown = list.filter(w => lowHu([w.ward, ...w.heads, ...w.spec.flatMap(x => x[1]), ...w.doctors.map(d => d.name)].join(' ')).includes(q));
    box.replaceChildren(...shown.map(w => {
      const card = el('section', 'ward'), body = el('div');
      const weekRow = (label, ...content) => { const p = el('p', 'wk'); p.append(el('b', '', label), ...content); return p; };
      w.notes.forEach(([week, text]) => body.append(weekRow(week, text)));
      if (w.heads.length) body.append(el('small', '', 'Osztályvezető'), ...w.heads.map(n => nameLine(n, 'strong')));
      if (w.spec.length) body.append(el('small', '', 'Szakorvos (heti)'), ...w.spec.map(([week, names]) => {
        const all = el('span');
        names.forEach((n, i) => all.append(i ? ' · ' : '', nameLine(n, 'span')));
        return weekRow(week, all);
      }));
      if (w.doctors.length) body.append(el('small', '', 'Osztályos orvosok'), ...w.doctors.map(d => {
        const line = el('div', 'doc');
        line.append(nameLine(d.name, 'span'));
        if (d.notes.length) line.append(el('em', '', d.notes.map(([week, text]) => `${week} ${text}`).join('; ')));
        return line;
      }));
      card.append(el('h2', '', w.ward), body);
      return card;
    }));
    if (!shown.length) box.append(el('p', 'empty', 'Nincs találat.'));
  };
  search.oninput = () => { rotaQuery = search.value; draw(); };
  draw();
  return [search, box];
}

// Ügyelet e-mailből: az ugyeletmail.json a Google-szkript címe; a neveket csak a bejelentkezett oktató kapja meg
// Az utoljára letöltött ügyelet a készüléken marad (kijelentkezéskor törlődik), így frissítés közben sem tűnik el
const DUTY_FILE = 'orarend.dutyfile', DUTY_MAIL = 'orarend.dutymail';
const kept = key => { try { return JSON.parse(store.get(key)); } catch { return null; } };
let mail = { at: 0, busy: false, data: kept(DUTY_MAIL)?.data || null, sent: kept(DUTY_MAIL)?.sent || '', state: '' };
async function refreshMail() {
  if (mail.busy || Date.now() - mail.at < 5 * 60000) return;
  mail.busy = true;
  try {
    const conf = await fetch('ugyeletmail.json', { cache: 'no-cache' });
    const url = conf.ok ? (await conf.json()).api : '';
    if (!/^https:\/\/script\.google\.com\//.test(url)) return;   // nincs beállítva
    mail.state ||= 'load';
    if (view === 'duty') renderStaff();
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'duty', key: await teacherKey(tcfg.secret) }) });
    const out = await res.json();
    if (!out.ok) throw new Error(out.error);
    const fresh = mailDuty(out.months);
    // amit az új levél nem érint, az megmarad
    mail.data = { ...mergeDuty(mail.data, fresh), empty: fresh.empty };
    mail.sent = out.months.map(m => m.sent).sort().at(-1) || mail.sent;
    mail.state = fresh.empty.length ? 'bad' : 'ok';
    store.set(DUTY_MAIL, JSON.stringify({ data: mail.data, sent: mail.sent }));
  } catch { mail.state = 'error'; }
  finally {
    mail.busy = false; mail.at = Date.now();
    if (view === 'duty' && mail.state) renderStaff();
  }
}
function mailNote() {
  const text = {
    load: '✉️ Levelek ellenőrzése…',
    ok: mail.sent ? `✉️ E-mailből frissítve · utolsó levél: ${new Date(mail.sent).toLocaleDateString(LOCALE(), { month:'short', day:'numeric' })}` : '✉️ Még nincs ügyeleti levél.',
    bad: `✉️ Ez a levélben küldött lista nem olvasható: ${mail.data?.empty.join(', ')}`,
    error: mail.data ? '✉️ A levelek most nem olvashatók, a legutóbb letöltött lista látszik.' : '✉️ A levelek most nem olvashatók.',
  }[mail.state];
  return text ? el('p', 'mailnote', text) : '';
}

let staffRun = 0;
async function renderStaff() {
  const run = ++staffRun, duty = view === 'duty';
  const mode = duty ? dutyMode : 'month';
  if (mode === 'day') $('range').textContent = fmt(staffDay, { month:'long', day:'numeric', weekday:'long' });
  else if (mode === 'week') { const m = monday(staffDay); $('range').textContent = `${fmt(m,{month:'short',day:'numeric'})} – ${fmt(addDays(m,6),{month:'short',day:'numeric'})}`; }
  else $('range').textContent = fmt(staffDay, { year:'numeric', month:'long' });
  const current = () => run === staffRun && view === (duty ? 'duty' : 'rota');
  // ugyanazt nem rajzoljuk újra (nem szakad meg a kártyák animációja sem)
  const show = (parts, sig) => {
    if (sig && $('list').firstChild && $('list').dataset.sig === sig) return;
    $('list').dataset.sig = sig || '';
    $('list').replaceChildren(...parts);
  };
  const showDuty = file => {
    const data = mail.data && Object.keys(mail.data.days).length ? mergeDuty(file, mail.data) : file;
    drawSpins();
    show([...(data ? dutyView(data) : [el('p', 'empty', 'Az ügyeleti lista még nincs feltöltve.')]), mailNote(), spinBox],
      JSON.stringify(['duty', teacher?.name, dutyToday(), dutyMode, staffDay, data?.days, mail.state, mail.sent]));
  };
  if (duty) {
    const saved = kept(DUTY_FILE);
    if (saved || mail.data) showDuty(saved);   // azonnal, a letöltés megvárása nélkül
    refreshMail();
    setTimeout(checkSpins);
  }
  try {
    const data = await loadStaff(duty ? 'ugyelet.enc' : 'beosztas.enc');
    if (!current()) return;
    if (duty) { store.set(DUTY_FILE, data ? JSON.stringify(data) : ''); showDuty(data); }
    else show(data ? rotaView(data) : [el('p', 'empty', 'A beosztás még nincs feltöltve.')]);
  } catch (err) {
    if (!current()) return;
    if (duty && (kept(DUTY_FILE) || mail.data)) return showDuty(kept(DUTY_FILE));   // nincs net: marad a legutóbbi
    show([el('p', 'err', err.message)]);
  }
}

// Egy óra: kompakt sor a napi nézetben, cella a heti és havi rácsban
function item(e, cls) {
  const b = el('div', `${cls} ${typeClass(e)}${e.title === 'Ebédszünet' ? ' break' : ''}`);
  const body = el('span', 'body');
  body.append(el('strong', '', e.title), el('small', '', [e.place, e.teachers.join(', ')].filter(Boolean).join(' · ')));
  if (teacher) body.append(el('small', '', `${tr('Nyelv: ')}${tr(langOf(e))} · ${tr('Csoport: ')}${e.demo ? tr(groupText(e)) : groupText(e)}`));
  b.append(el('span', 'time', cls === 'row' ? (e.allDay ? 'egész\nnap' : `${e.start}\n${e.end}`) : timeText(e)), body);
  if (e.type === 'Külső gyakorlat') body.prepend(el('small', 'extlabel', 'Külső gyakorlat'));
  const won = achLine(e); if (won) body.append(won);
  const rate = rateButton(e); if (rate) body.append(rate);
  if (locate(e.place)) body.append(mapButton(e.place));
  if (materialsFor(e.title).length) body.append(materialButton(e.title));
  if (teacher && !e.allDay) body.append(qrButton(e));
  const cam = cameraIcon(e); if (cam) b.append(cam);
  const worth = payLine(e); if (worth) { b.classList.add('haspay'); b.append(worth); }
  b.onclick = () => showDetail(e);
  return b;
}

// Az oktató aznapi vizsgái a napi nézetben az órák között, időrendben
// teszt vizsga (csak a napi nézetben, a vizsgadíjba nem számít)
const testExams = () => teacher?.name === 'K. Soma' ? [{ date: '2026-12-29', time: '10:00', end: '11:00', title: 'Teszt vizsga', group: '', role: '' }] : [];
const dayExams = day => [...findExams(savedExams() || [], teacher.name, iso(new Date())), ...testExams()].filter(e => e.date === day);
const minutes = t => { const [h, m] = t.split(':'); return 60 * h + +m; };
const hhmm = n => `${String(Math.floor(n / 60) % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

// a vizsgatáblázatban csak a kezdés szerepel: az ütközéshez 60 perccel számolunk
function examRow(e, end) {
  const b = el('div', 'row examrow'), body = el('span', 'body');
  body.append(el('small', 'examlabel', 'Vizsga'), el('strong', '', e.title),
    el('small', '', [e.group, e.role && `beosztás: ${e.role}`].filter(Boolean).join(' · ')));
  b.append(el('span', 'time', e.time ? `${e.time.padStart(5, '0')}${e.end ? '\n' + end : ''}` : '–'), body);
  b.onclick = () => { view = 'exams'; store.set(VIEW, view); render(); scrollTo(0, 0); };
  return b;
}

function dayRows(lessons, exams) {
  const rows = lessons.map(e => ({ row: item(e, 'row'), from: e.allDay ? null : minutes(e.start), to: e.allDay ? null : minutes(e.end), key: [e.start, e.end, e.title, e.place].join('|') }));
  for (const e of exams) {
    const from = e.time ? minutes(e.time) : null, to = from === null ? null : e.end ? minutes(e.end) : from + 60;
    rows.push({ row: examRow(e, to === null ? '' : hhmm(to)), from, to, key: 'exam|' + [e.time, e.title, e.group].join('|') });
  }
  rows.sort((a, b) => (a.from ?? -1) - (b.from ?? -1));
  if (teacher) for (const a of rows) {
    if (a.from === null || !rows.some(b => b !== a && b.from !== null && b.key !== a.key && a.from < b.to && b.from < a.to)) continue;
    a.row.classList.add('clash');
    const mark = el('span', 'clashmark', '!'); mark.title = 'Időpontütközés'; mark.setAttribute('aria-label', 'Időpontütközés');
    a.row.append(mark);
  }
  return rows.map(r => r.row);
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

// a menü két sor: a felső oldalra görgethető, az alsó áll (hallgatóknál: üzenetek, achievements, beállítások)
const TAB_BUTTONS = [...document.querySelectorAll('#tabs button')];
function tabRows() {
  const nav = $('tabs');
  if (nav.querySelector('.tabrow')) return;
  const top = el('div', 'tabrow top'), bottom = el('div', 'tabrow bottom');
  for (const b of TAB_BUTTONS) (['duty','rota','messages','ach','settings'].includes(b.dataset.view) ? bottom : top).append(b);
  nav.replaceChildren(top, bottom);
}

// hallgatói beállítások: a választott csoport módosítása
function groupBox() {
  const box = el('div', 'pushbox');
  box.append(el('b', '', 'Csoportom'), el('p', '', `${PROGRAMS[program].label} · ${mine.join(', ')}`), Object.assign(el('button', 'primary', 'Csoport módosítása'), { onclick: openPicker }));
  return box;
}

// a feliratok nyelve; az órarendet (képzést) a csoportválasztónál lehet váltani
function languageBox() {
  const box = el('div', 'pushbox'), row = el('div', 'programs');
  row.append(...Object.entries(PROGRAMS).map(([key, p]) => {
    const on = key === (teacher ? teacherLang() : studentLang()), b = el('button', 'prog' + (on ? ' on' : ''), p.label);
    b.type = 'button'; b.setAttribute('aria-pressed', String(on));
    b.onclick = () => { store.set(teacher ? TLANG_KEY : LANG_KEY, key); setLang(key); render(); };
    return b;
  }));
  box.append(el('b', '', 'Az app nyelve'), el('p', '', 'Csak a feliratok nyelve változik, az órarend nem.'), row);
  return box;
}

// le- és visszairatkozás a reggeli levélről: az előre kitöltött űrlapot a hallgatónak be kell küldenie
function mailBox() {
  const box = el('div', 'pushbox');
  const link = (on, cls, text) => Object.assign(el('a', cls + ' formlink', text), { href: mailOptLink(on), target: '_blank', rel: 'noopener' });
  box.append(el('b', '', 'Reggeli email'), el('p', '', 'A gomb megnyitja az űrlapot: a módosításhoz küldd be. Leiratkozás után újabb beolvasás nem kapcsolja vissza a levelet.'),
    link(false, 'primary', 'Nem kérek reggeli összefoglaló emailt'), link(true, 'mailon', 'Mégis kérem a reggeli emailt'));
  return box;
}

function render() {
  const locked = !$('lock').hidden, picking = locked || !$('picker').hidden;
  $('tabs').hidden = $('groupsBtn').hidden = $('pager').hidden = picking;
  if (locked) { $('list').replaceChildren(); return; }
  if (!data) return;   // még töltődik
  $('list').replaceChildren();
  $('examNotice').hidden = true;
  if (picking) return;
  $('tabs').classList.add('staff');
  tabRows();
  for (const v of ['duty','rota','exams']) document.querySelector(`[data-view=${v}]`).hidden = !teacher;
  document.querySelector('[data-view=settings]').hidden = false;
  if (!teacher && ['duty','rota','exams'].includes(view)) view = 'day';
  document.body.classList.toggle('teacher', !!teacher);
  $('groupsBtn').textContent = teacher ? 'Váltás' : 'Csoportom';
  showBadge();
  if (typeof statNezet === 'function') statNezet(view, !!teacher);
  if (teacher) { examsNotice(); setTimeout(examsTick); }
  setTimeout(refreshTimetable);
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  const n = unread().length;
  document.querySelector('[data-view=messages]').dataset.count = n || '';
  // a kiválasztott fül legyen látható az oldalra görgethető menüben
  const on = $('tabs').querySelector('.on'), nav = on?.parentElement;
  if (on) { const a = on.getBoundingClientRect(), b = nav.getBoundingClientRect(); if (a.left < b.left) nav.scrollLeft -= b.left - a.left + 8; else if (a.right > b.right) nav.scrollLeft += a.right - b.right + 8; }
  const events = myEvents(), today = iso(new Date());
  if (view === 'settings') { $('pager').hidden = true; $('list').append(...(teacher ? [languageBox(), pushBox] : [languageBox(), ...(testStudent() ? [testStudentBox()] : []), groupBox(), transferBox(), mailBox()]), appBox, ...(CAN_INSTALL ? [installBox] : []), el('p', '', 'Az app névtelen használati statisztikát gyűjt. Név és Neptun-kód nem kerül bele.')); if (!teacher) return; if (pushConf === undefined) loadPushConf().then(drawPush); return drawPush(); }
  if (view === 'exams') { $('pager').hidden = true; return renderExams(); }
  if (view === 'duty' || view === 'rota') return renderStaff();
  if (view === 'messages') { $('pager').hidden = true; return renderMessages(); }
  if (view === 'ach') { $('pager').hidden = true; return renderAchievements(); }
  if (view === 'materials') { $('pager').hidden = true; return renderMaterials(); }
  if (view === 'topics') { $('pager').hidden = true; return renderTopics(); }
  if (teacher && iso(new Date()) < TEST_END && ['day','week','month'].includes(view)) {
    const demo = item(demoLesson(), 'row');
    demo.classList.add('demo'); demo.onclick = null;
    $('list').append(demo);
  }
  if (view === 'day') {
    $('range').textContent = fmt(cursor, { month:'long', day:'numeric', weekday:'long' });
    const list = events.filter(e => e.date === cursor);
    dayRows(list, teacher ? dayExams(cursor) : []).forEach(row => $('list').append(row));
    if (!list.length && !$('list').querySelector('.examrow')) {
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
  if (view === 'duty' || view === 'rota') {
    const mode = view === 'rota' ? 'month' : dutyMode;
    if (mode === 'month') { const d = parse(staffDay); d.setDate(1); d.setMonth(d.getMonth() + n); staffDay = iso(d); }
    else staffDay = addDays(staffDay, mode === 'week' ? 7*n : n);
    return render();
  }
  if (view === 'month') { const d = parse(cursor); d.setDate(1); d.setMonth(d.getMonth() + n); cursor = iso(d); }
  else cursor = addDays(cursor, view === 'week' ? 7*n : n);
  render();
}

// képzésválasztó gombok a jelszó- és a csoportválasztó képernyő tetején
let picked = program;
function drawPrograms() {
  for (const box of document.querySelectorAll('.programs')) box.replaceChildren(...Object.entries(PROGRAMS).map(([key, p]) => {
    const b = el('button', 'prog' + (key === picked ? ' on' : ''), p.label);
    b.type = 'button'; b.setAttribute('aria-pressed', String(key === picked));
    b.onclick = () => {
      picked = key; setLang(key);
      if (!$('lock').hidden) { program = key; store.set(PROGRAM_KEY, key); store.set(LANG_KEY, ''); }   // belépés előtt a választás rögtön érvényes
      drawPrograms();
    };
    return b;
  }));
}
function openPicker() {
  picked = teacher ? 'hu' : program; drawPrograms(); setLang(teacher ? teacherLang() : studentLang());   // oktatónál a magyar az alap; hallgatónál a mentett képzése
  $('groupList').replaceChildren(...data.groups.map(g => {
    const l = el('label'), i = el('input');
    i.type = data.single ? 'radio' : 'checkbox'; i.name = 'group'; i.value = g; i.checked = mine.includes(g);
    l.append(i, g); return l;
  }));
  $('picker').querySelector('h2').textContent = data.single ? 'Melyik alcsoportba tartozol?' : 'Melyik csoportokba tartozol?';
  $('picker').querySelector('p').textContent = data.single ? 'Válaszd ki a betűjeledet és a feledet (pl. E/1).' : 'Jelöld be mindet.';
  $('groupList').className = data.single ? 'grid' : '';
  $('teacherBtn').hidden = false; $('teacherLogin').hidden = $('teacherSet').hidden = true;
  $('teacherOut').hidden = !store.get(TPW);
  $('picker').hidden = false; render(); scrollTo(0,0);
}

$('save').onclick = async () => {
  const sel = [...$('groupList').querySelectorAll('input:checked')].map(i => i.value);
  if (!sel.length) return alert(tr('Válaszd ki a csoportodat!'));
  const before = program, lang = store.get(LANG_KEY);
  program = picked;
  if (program !== before) store.set(LANG_KEY, '');   // másik képzésnél a feliratok is annak a nyelvén indulnak
  $('save').disabled = true;
  const wasTeacher = teacher; teacher = null;
  const ok = await useData(false);
  $('save').disabled = false;
  if (!ok) { teacher = wasTeacher; program = before; store.set(LANG_KEY, lang || ''); return alert(tr('Ehhez a képzéshez még nincs feltöltve órarend.')); }
  store.set(PROGRAM_KEY, program);
  mine = sel; store.set(KEY, JSON.stringify(mine));
  store.set(TEACHER, '');
  cursor = startDay(data.events);
  $('picker').hidden = true; render(); showPopup();
};
// a mai nap, a blokkon kívül a legközelebbi óranap
function startDay(events) {
  const today = iso(new Date());
  if (!events.length || (today >= events[0].date && today <= events.at(-1).date)) return today;
  return (events.find(e => e.date >= today) || events.at(-1)).date;
}
$('groupsBtn').onclick = openPicker;

function showBadge() {
  const block = data.block;
  $('block').textContent = teacher ? `${teacher.name} · ${block}` : testStudent() ? `${TEST_STUDENT} · ${block}` : block;
  $('block').hidden = !block;
}

// ---------- Oktatói belépés ----------
async function loadTeacherConfig(pw) {
  const res = await fetch('oktato.enc', { cache: 'no-cache' });
  if (res.status === 404) throw new Error('Az oktatói belépés még nincs beállítva (admin oldal).');
  if (!res.ok) throw new Error('Az oktatói beállítások nem tölthetők be.');
  const buf = await res.arrayBuffer();
  try { return JSON.parse(await (await decryptFile(buf, pw)).text()); }
  catch { throw new Error('Hibás oktatói jelszó.'); }
}
async function showTeacherSet() {
  // a névlistában mindhárom képzés oktatói szerepelnek, akkor is, ha az eszközön most csak az egyik órarend van betöltve
  let saved = {}; try { saved = JSON.parse(store.get(TEACHER)) || {}; } catch {}
  const loaded = {};
  const fill = () => {
    const all = [...data.events, ...Object.values(loaded).flatMap(d => d?.events || []).map(e => ({ ...e, teachers: e.teachers.map(fixName) }))];
    const names = teacherList(all).sort((a,b) => a.localeCompare(b, 'hu'));
    if (testAlive()) names.push(TEST_TEACHER, TEST_STUDENT);
    const select = $('teacherName'), options = ['', ...names];
    if (options.join('|') === [...select.options].map(o => o.value).join('|')) return;
    const picked = select.value || saved.name;
    select.replaceChildren(new Option('Válassz…', ''), ...names.map(n => new Option(n, n)));
    select.value = names.includes(picked) ? picked : '';
    select.onchange();
  };
  // először a készüléken meglévő órarendekből: ehhez nem kell a hálózatra várni
  await Promise.all(['hu', 'en', 'de'].map(async p => { loaded[p] = await savedSheet(p); }));
  $('teacherName').replaceChildren();
  fill();
  $('teacherMail').value = saved.email || '';
  $('teacherBtn').hidden = $('teacherLogin').hidden = true; $('teacherSet').hidden = false;
  $('teacherOut').hidden = false;
  // ami hiányzik, a háttérben, egyszerre töltődik le, és a lista utána kiegészül
  for (const p of ['hu', 'en', 'de']) if (!loaded[p])
    (p === 'hu' ? huData() : programData(p)).then(d => { loaded[p] = d; fill(); }).catch(() => {});
}
$('teacherBtn').onclick = async () => {
  const btn = $('teacherBtn');
  if (store.get(TPW)) {
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = 'Betöltés…';
    try { tcfg = await loadTeacherConfig(store.get(TPW)); return await showTeacherSet(); } catch {}
    finally { btn.disabled = false; btn.textContent = label; }
  }
  btn.hidden = true; $('teacherLogin').hidden = false; $('teacherPw').focus();
};
// kijelentkezés: az eszköz elfelejti az oktatói jelszót; az újratöltés a memóriából is törli a visszafejtett adatokat
$('teacherOut').onclick = async () => {
  if (!confirm('Kijelentkezel? Legközelebb újra kérni fogja az oktatói jelszót.')) return;
  // kijelentkezve ne jöjjön több értesítés (net nélkül legfeljebb 4 másodpercet vár)
  if (pushSaved()) {
    try { pushConf || await loadPushConf(); tcfg ||= await loadTeacherConfig(store.get(TPW)); await Promise.race([pushRemove(), new Promise((_, no) => setTimeout(no, 4000))]); }
    catch { try { await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe(); } catch {} store.set(PUSH, ''); }
  }
  store.set(TPW, ''); store.set(TEACHER, ''); store.set(DIAK_FLAG, ''); store.set(VIEW, 'day'); store.set('orarend.tcache', ''); store.set(DUTY_FILE, ''); store.set(DUTY_MAIL, ''); store.set(EXAMS, ''); store.set(EXAMS_SEEN, ''); exams = { at: 0, busy: false, state: '' };
  location.reload();
};
$('teacherLogin').onsubmit = async ev => {
  ev.preventDefault();
  const pw = $('teacherPw').value.trim();
  $('teacherErr').textContent = 'Ellenőrzés…';
  try { tcfg = await loadTeacherConfig(pw); }
  catch (err) { $('teacherErr').textContent = err.message; return; }
  store.set(TPW, pw); $('teacherPw').value = $('teacherErr').textContent = '';
  showTeacherSet();
};
// a próbafióknak külön jelszava lehet (az admin oldalon állítható be)
const needsTestPw = name => (isTest(name) || name === TEST_STUDENT) && !!tcfg?.test;
$('teacherName').onchange = () => { $('testPw').hidden = !needsTestPw($('teacherName').value); $('testPw').value = ''; };
const testPwOk = async pw => { try { await decryptFile(Uint8Array.from(atob(tcfg.test), c => c.charCodeAt(0)).buffer, pw); return true; } catch { return false; } };

$('teacherGo').onclick = async () => {
  const name = $('teacherName').value, email = $('teacherMail').value.trim();
  if (!name) return alert('Válaszd ki a neved!');
  if (email && !$('teacherMail').checkValidity()) return alert('Az e-mail-cím nem tűnik érvényesnek.');
  if (needsTestPw(name) && !await testPwOk($('testPw').value.trim())) return alert('Hibás próbafiók-jelszó.');
  $('testPw').value = '';
  if (name === TEST_STUDENT) return enterTestStudent();
  store.set(DIAK_FLAG, '');
  teacher = { name, email }; store.set(TEACHER, JSON.stringify(teacher));
  await useData(true);
  sheetAsked = 0;
  if (isTest(name)) { resetTest(); recordHeld(); }
  const today = iso(new Date()), list = myEvents();
  cursor = list.some(e => e.date === today) ? today : (list.find(e => e.date > today) || list.at(-1))?.date || cursor;
  $('picker').hidden = true; render(); scrollTo(0,0);
  loadMessages().then(() => { render(); showPopup(); });
  pushSync();
};

// ---------- Jelenléti QR-kód ----------
const hmac = text => hmacSign(tcfg.secret, text);
function qrButton(e) {
  const b = el('button', 'show', '▦ QR-kód a jelenléthez');
  b.onclick = ev => { ev.stopPropagation(); showQr(e).catch(err => alert('A QR-kód nem készült el: ' + err.message)); };
  return b;
}
const loadScript = src => new Promise((ok, fail) => { const s = el('script'); s.src = src; s.onload = ok; s.onerror = () => fail(new Error('nincs internet?')); document.head.append(s); });

async function showQr(e) {
  if (!tcfg.form && !tcfg.script) return alert('A jelenlét rögzítése még nincs beállítva (admin oldal > Oktatók).');
  const end = new Date(`${e.date}T${e.end}:00`);
  if (!e.demo && Date.now() < end - 30*60000 && !confirm(`Az óra vége (${fmt(e.date,{month:'long',day:'numeric'})} ${e.end}) még több mint 30 perc múlva lesz. Biztosan le akarod már generálni a QR-kódot?`)) return;
  if (!window.qrcode) await loadScript('vendor/qrcode.js');
  if (tcfg.form) return showLiveQr(e);
  const p = b64url(new TextEncoder().encode(JSON.stringify({ d:e.date, k:e.start, v:e.end, c:e.title, o:teacher.name })));
  const link = `${tcfg.script}?j=${p}&s=${await hmac(p)}`;
  const qr = qrcode(0, 'M'); qr.addData(link); qr.make();
  const n = qr.getModuleCount(), cell = Math.floor(600 / (n + 8)), size = cell * (n + 8);
  const canvas = el('canvas', 'qrcode'), g = canvas.getContext('2d');
  canvas.width = canvas.height = size; g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x+4)*cell, (y+4)*cell, cell, cell);
  const png = canvas.toDataURL('image/png'), fileName = `jelenlet-${e.date}-${e.start.replace(':', '')}.png`;

  const d = $('qr'), status = el('p', 'empty'), close = el('button', 'primary', 'Bezárás');
  close.onclick = () => d.close();
  const mail = el('button', 'primary', '✉️ Elküldöm magamnak e-mailben');
  mail.onclick = async () => {
    const to = (teacher.email || prompt('Melyik e-mail-címre küldjem?') || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return to && alert('Az e-mail-cím nem tűnik érvényesnek.');
    mail.disabled = true; status.textContent = 'Küldés…';
    try {
      // szöveges törzs, hogy a Google elfogadja előzetes engedélykérés nélkül
      const res = await fetch(tcfg.script, { method:'POST', body: JSON.stringify({ to, j:p, ms: await hmac(`mail|${to}|${p}`), link, png: png.split(',')[1] }) });
      const out = await res.json();
      status.textContent = out.message;
      if (out.ok) { teacher.email = to; store.set(TEACHER, JSON.stringify(teacher)); }
    } catch { status.textContent = 'Nem sikerült elküldeni (nincs internet, vagy a Google-szkript nincs frissítve). A képet lementheted.'; }
    mail.disabled = false;
  };
  const save = el('button', 'primary', 'Kép mentése / megosztása');
  save.onclick = async () => {
    const file = new File([await (await fetch(png)).blob()], fileName, { type:'image/png' });
    if (navigator.canShare?.({ files:[file] })) return navigator.share({ files:[file] }).catch(() => {});
    const a = el('a'); a.href = png; a.download = fileName; a.click();
  };
  d.replaceChildren(el('h3', '', e.title), el('p', '', `${fmt(e.date,{month:'long',day:'numeric',weekday:'long'})}, ${e.start}–${e.end}`), canvas,
    el('p', 'empty', `A kód ${e.start} és az óra vége utáni 30 perc között fogad jelentkezést.`), mail, save, status, close);
  d.showModal();
}
// Forms: 20 másodpercenként változó QR-kód, az „Óra” mezőben időhöz kötött jellel
function drawQr(canvas, text) {
  const qr = qrcode(0, 'Q'); qr.addData(text); qr.make();   // 'Q': a középső portré takarása mellett is olvasható
  const n = qr.getModuleCount(), cell = Math.floor(900 / (n + 8)), g = canvas.getContext('2d');
  canvas.width = canvas.height = cell * (n + 8);
  g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x+4)*cell, (y+4)*cell, cell, cell);
}
const lessonLink = e => location.origin + location.pathname + '#vetites=' +
  b64url(new TextEncoder().encode(JSON.stringify({ d:e.date, k:e.start, v:e.end, c:e.title, o:teacher.name, x:e.demo ? 1 : 0 })));
// változó kód: középen portré, körülötte a hátralévő időt mutató gyűrű
const PORTRAITS = ['semmelweis-1.jpg', 'semmelweis-2.jpg', 'semmelweis-3.jpg'];
function qrStage(canvas) {
  const box = el('div', 'qrstage'), ghost = el('canvas', 'ghost'), badge = el('div', 'badge');
  ghost.setAttribute('aria-hidden', 'true');
  const imgs = PORTRAITS.map(src => { const i = el('img'); i.src = src; i.alt = ''; i.onerror = () => i.remove(); return i; });
  badge.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="track" cx="50" cy="50" r="46"/><circle class="ring" cx="50" cy="50" r="46" pathLength="100"/></svg>';
  badge.prepend(...imgs);
  box.append(canvas, ghost, badge);
  let step = 0;
  const change = draw => {
    if (canvas.width && step) {   // a régi kód ráhalványul az újra
      ghost.width = canvas.width; ghost.height = canvas.height;
      ghost.getContext('2d').drawImage(canvas, 0, 0);
      ghost.classList.remove('fade'); void ghost.offsetWidth; ghost.classList.add('fade');
    }
    draw();
    const shown = imgs.filter(i => i.parentNode);
    shown.forEach((i, n) => i.classList.toggle('on', n === step % shown.length));
    const ring = badge.querySelector('.ring');
    ring.style.animation = 'none'; void ring.getBoundingClientRect(); ring.style.animation = `qrring ${ROTATE}s linear forwards`;
    step++;
  };
  return { box, change };
}
async function showLiveQr(e) {
  const lesson = `${e.date} ${e.start}–${e.end} | ${e.title.replace(/\|/g, '/').slice(0, 50)} | ${teacher.name}`;
  const d = $('qr'), canvas = el('canvas', 'qrcode'), left = el('p', 'empty'), close = el('button', 'primary', 'Bezárás');
  canvas.setAttribute('aria-label', 'Jelenléti QR-kód');
  const stage = qrStage(canvas);
  const next = async () => {
    const value = await lessonValue(tcfg.secret, lesson);
    stage.change(() => drawQr(canvas, `${tcfg.form.url}&${tcfg.form.field}=${encodeURIComponent(value)}`));
  };
  await next();
  let sec = ROTATE, lock = null;
  const tick = () => { left.textContent = `Új kód ${sec} másodperc múlva`; };
  tick();
  const timer = setInterval(() => {
    if (--sec <= 0) { sec = ROTATE; next(); }
    tick();
  }, 1000);
  // vetítés közben ne aludjon el a kijelző
  navigator.wakeLock?.request('screen').then(l => { lock = l; if (!d.open) l.release(); }).catch(() => {});
  d.onclose = () => { clearInterval(timer); lock?.release(); d.onclose = null; };
  close.onclick = () => d.close();
  const mail = el('button', 'primary', '✉️ Vetítési link e-mailben magamnak');
  mail.onclick = () => {
    const subject = tr(`Jelenléti QR-kód: ${e.title}`) + (e.demo ? '' : ` (${e.date} ${e.start})`);
    const body = `Ezen a linken a változó QR-kód vetíthető (oktatói jelszó kell hozzá):\n\n${lessonLink(e)}`;
    location.href = `mailto:${encodeURIComponent(teacher.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };
  const copy = el('button', 'primary', 'Vetítési link másolása');
  copy.onclick = () => navigator.clipboard.writeText(lessonLink(e)).then(() => { copy.textContent = 'A link a vágólapon'; }, () => prompt('Másold ki a linket:', lessonLink(e)));
  d.replaceChildren(el('h3', '', e.title), el('p', '', e.demo ? 'Próba – bármikor kipróbálható' : `${fmt(e.date,{month:'long',day:'numeric',weekday:'long'})}, ${e.start}–${e.end}`),
    stage.box, left, mail, copy, close);
  d.showModal();
}

// Az app letöltése QR-kóddal (Beállítások): középen Semmelweis pixel artos, váltakozó arcképei
const appLink = () => location.origin + location.pathname.replace(/index\.html$/, '');
const PIX = 32;   // ennyi képpont széles a pixel art arckép

// a fej közepe a három képen (a kép arányában): így mindegyik középre kerül
const FACE_AT = [[.49, .42], [.51, .39], [.51, .56]];

function pixelFace(img, [cx, cy]) {
  const c = el('canvas'), g = c.getContext('2d');
  c.width = c.height = PIX;
  const w = img.naturalWidth * .72;   // a fejre vágva, hogy kis méretben is felismerhető legyen
  g.drawImage(img, img.naturalWidth * cx - w / 2, img.naturalHeight * cy - w / 2, w, w, 0, 0, PIX, PIX);
  const d = g.getImageData(0, 0, PIX, PIX);
  // kevés árnyalat, kicsit erősebb kontraszt: ettől lesz játékszerű
  for (let i = 0; i < d.data.length; i += 4)
    for (let k = 0; k < 3; k++) d.data[i + k] = Math.round(Math.max(0, Math.min(255, (d.data[i + k] - 128) * 1.15 + 134)) / 42.5) * 42.5;
  g.putImageData(d, 0, 0);
  return c;
}

async function showAppQr() {
  try { if (!window.qrcode) await loadScript('vendor/qrcode.js'); } catch { return alert('A QR-kódhoz most internet kell.'); }
  const d = $('qr'), canvas = el('canvas', 'qrcode'), face = el('canvas', 'face'), stage = el('div', 'appqr'), close = el('button', 'primary', 'Bezárás');
  const link = appLink(), qr = qrcode(0, 'H'); qr.addData(link); qr.make();   // 'H': a középső kép takarása mellett is olvasható
  const n = qr.getModuleCount(), cell = Math.floor(900 / (n + 4)), g = canvas.getContext('2d');
  canvas.width = canvas.height = cell * (n + 4);
  g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + 2) * cell, (y + 2) * cell, cell, cell);
  canvas.setAttribute('aria-label', 'Az app letöltésének QR-kódja');
  face.width = face.height = PIX; face.setAttribute('aria-hidden', 'true');
  stage.append(canvas, face);

  const faces = [], paint = face.getContext('2d');
  let at = 0, anim = 0, timer = 0;
  for (const [k, src] of PORTRAITS.entries()) {
    const img = new Image();
    img.onload = () => { faces.push(pixelFace(img, FACE_AT[k])); if (faces.length === 1) paint.drawImage(faces[0], 0, 0); };
    img.src = src;
  }
  // képváltás: a következő arckép kockánként jelenik meg a régin
  const swap = () => {
    if (faces.length < 2) return;
    const next = faces[++at % faces.length], blocks = [...Array(64).keys()].sort(() => Math.random() - .5), size = PIX / 8;
    clearInterval(anim);
    anim = setInterval(() => {
      for (const b of blocks.splice(0, 4)) {
        const x = b % 8 * size, y = Math.floor(b / 8) * size;
        paint.drawImage(next, x, y, size, size, x, y, size, size);
      }
      if (!blocks.length) clearInterval(anim);
    }, 35);
  };
  timer = setInterval(swap, 3000);
  d.onclose = () => { clearInterval(timer); clearInterval(anim); d.onclose = null; };
  close.onclick = () => d.close();
  d.replaceChildren(el('h3', '', 'Töltsd le az appot'), stage, el('p', 'empty', link),
    el('p', '', 'Android (Chrome): ⋮ → Hozzáadás a kezdőképernyőhöz.'),
    el('p', '', 'iPhone (Safari): Megosztás → Főképernyőhöz adás.'), close);
  d.showModal();
}

const appBox = el('div', 'pushbox');
appBox.append(el('b', '', 'Az app letöltése'), el('p', '', 'Mutasd meg a kódot: a telefon kamerájával beolvasva megnyílik az app.'));
appBox.append(Object.assign(el('button', 'primary', '▦ QR-kód az app letöltéséhez'), { onclick: showAppQr }));

// próbaóra: TEST_END-ig minden oktató látja, a többi óra fölött
const demoLesson = () => ({ demo:true, date:iso(new Date()), start:'00:00', end:'23:59', type:'', title:'Próba óra', place:'Kipróbáláshoz', groups:[], groupText:'próba', teachers:[teacher.name], lang:'' });

// e-mailben küldött vetítési link: csak az oktatói jelszó kell hozzá
async function projection() {
  let l;
  try { l = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(location.hash.slice(9).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))); }
  catch { $('status').textContent = 'Hibás vetítési link.'; return; }
  $('status').hidden = true;
  for (const id of ['tabs', 'pager', 'groupsBtn', 'examNotice']) $(id).hidden = true;
  $('lock').querySelector('h2').textContent = 'Oktatói jelszó';
  $('lock').querySelector('p').textContent = 'A jelenléti QR-kód vetítéséhez.';
  let pw = store.get(TPW);
  for (;;) {
    if (pw) {
      try { tcfg = await loadTeacherConfig(pw); break; }
      catch (err) { $('lockError').textContent = err.message; }
    }
    $('lock').hidden = false;
    pw = await new Promise(ok => { $('lockForm').onsubmit = ev => { ev.preventDefault(); $('lockError').textContent = 'Ellenőrzés…'; ok($('password').value.trim()); }; });
  }
  store.set(TPW, pw); $('lock').hidden = true; $('password').value = '';
  teacher = { name: l.o, email: (() => { try { return JSON.parse(store.get(TEACHER)).email || ''; } catch { return ''; } })() };
  const e = { date: l.x ? iso(new Date()) : l.d, start: l.k, end: l.v, title: l.c, demo: !!l.x };
  const again = el('button', 'primary', 'QR-kód megjelenítése');
  again.onclick = () => showQr(e).catch(err => alert('A QR-kód nem készült el: ' + err.message));
  $('list').replaceChildren(el('p', '', `${e.title} – ${l.o}`), again);
  again.onclick();
}

// próba hallgató: az oktatói névsorból választható, de onnantól csak a hallgatói felületek látszanak
async function enterTestStudent() {
  const was = teacher; teacher = null;
  if (!await useData(false)) { teacher = was; return alert('A hallgatói órarend most nem tölthető be.'); }
  store.set(TEACHER, ''); store.set(DIAK_FLAG, '1'); setLang(studentLang());
  if (!mine.some(g => data.groups.includes(g))) { mine = [data.groups[0]]; store.set(KEY, JSON.stringify(mine)); }
  view = 'ach'; achPage = ''; store.set(VIEW, view); cursor = startDay(data.events);
  $('picker').hidden = true; render(); scrollTo(0, 0);
}
function testStudentBox() {
  const box = el('div', 'pushbox');
  box.append(el('b', '', 'Próba mód'), el('p', '', 'T. Teszt hallgatóként nézed az appot.'),
    Object.assign(el('button', 'primary', 'Kilépés a próba módból'), { onclick: () => { store.set(DIAK_FLAG, ''); achPage = ''; render(); scrollTo(0, 0); } }));
  return box;
}

$('tabs').onclick = e => {
  if (!e.target.dataset.view) return;
  view = e.target.dataset.view; achPage = ''; store.set(VIEW, view); render(); scrollTo(0,0);
};
$('examNotice').onclick = () => { view = 'exams'; store.set(VIEW, view); render(); scrollTo(0, 0); };
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('range').onclick = () => { cursor = iso(new Date()); staffDay = view === 'duty' ? dutyToday() : cursor; render(); };

// Telepítő kártya alul, amíg telefonon a böngészőben fut. Androidon a gomb a rendszer telepítő ablakát nyitja;
// iPhone-on az Apple ezt nem engedi, ott a lépéseket mutatja meg. A „Most nem” után nem jön elő újra.
const NO_INSTALL = 'orarend.noInstall';
const IS_IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
// a ⚙️ lapon bármikor elővehető; Androidon a már telepített appban nincs rá szükség
const CAN_INSTALL = IS_IOS || (/android/i.test(navigator.userAgent) && !STANDALONE);
let installPrompt = null;   // a böngésző telepítő ablaka, ha felajánlja
addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); installPrompt = ev; });
addEventListener('appinstalled', () => { installPrompt = null; });
async function addToHome() {
  if (IS_IOS) return showIosSteps();
  if (installPrompt) { const ev = installPrompt; installPrompt = null; return ev.prompt(); }   // egy esemény csak egyszer használható
  const d = el('dialog'), ok = el('button', 'primary', 'Értem');
  d.id = 'iosSteps';
  ok.onclick = () => d.close();
  d.onclose = () => d.remove();
  d.append(el('h2', '', 'Hozzáadás Androidon'),
    el('p', '', 'Nyisd meg a böngésző ⋮ menüjét, és válaszd a „Hozzáadás a kezdőképernyőhöz” vagy az „Alkalmazás telepítése” lehetőséget.'),
    el('p', '', 'Ha nem találod, lehet, hogy az app már telepítve van: nézd meg az alkalmazások listájában.'), ok);
  document.body.append(d); d.showModal();
}
const installBox = el('div', 'pushbox');
installBox.append(el('b', '', 'Hozzáadás a főképernyőhöz'), el('p', '', 'Az app ikonja a telefon kezdőképernyőjére kerül, és onnan appként nyílik meg.'),
  Object.assign(el('button', 'primary', IS_IOS ? 'Mutasd a lépéseket' : '⬇ Hozzáadás'), { onclick: addToHome }));

function installHint() {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone || store.get(NO_INSTALL) || location.hash) return;
  const box = $('install');
  const card = action => {
    const head = el('div', 'installhead'), img = el('img'), text = el('div');
    img.src = 'icons/app-192.png'; img.alt = '';
    text.append(el('strong', '', 'Belgyógyászat 5. év'), el('small', '', 'Tedd a főképernyőre, és appként nyílik meg.'));
    head.append(img, text);
    const add = el('button', 'primary', '⬇ Hozzáadás a főképernyőhöz'), later = el('button', 'later', 'Most nem');
    add.onclick = action;
    later.onclick = () => { store.set(NO_INSTALL, '1'); box.hidden = true; };
    box.replaceChildren(head, add, later); box.hidden = false;
  };
  if (IS_IOS) card(showIosSteps);
  addEventListener('beforeinstallprompt', () => card(() => { box.hidden = true; addToHome(); }));
  addEventListener('appinstalled', () => { box.hidden = true; });
}
// kis sematikus rajzok a lépésekhez: a telefon alja, a megosztási lista és a „Hozzáadás” képernyő (piros keret: ide koppints)
const phone = inner => `<svg viewBox="0 0 120 80" aria-hidden="true"><rect x="2" y="2" width="116" height="76" rx="10" fill="#f2f3f7" stroke="#232f61" stroke-width="2"/>${inner}</svg>`;
const mark = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="none" stroke="#d62828" stroke-width="3"/>`;
const bar = (x, y, w, c = '#c3c8d8') => `<rect x="${x}" y="${y}" width="${w}" height="5" rx="2.5" fill="${c}"/>`;
const IOS_ART = [
  phone(bar(14, 14, 70) + bar(14, 25, 92) + bar(14, 36, 56) + '<rect x="8" y="50" width="104" height="22" rx="8" fill="#fff"/>' + bar(16, 59, 18) + bar(86, 59, 18)
    + '<path d="M55 59h-3v10h16V59h-3M60 64V53M55.5 57.5 60 53l4.5 4.5" fill="none" stroke="#0a66d8" stroke-width="2"/>' + mark(46, 49, 28, 24)),
  phone('<rect x="8" y="10" width="104" height="17" rx="5" fill="#fff"/>' + bar(16, 16, 46) + '<rect x="8" y="31" width="104" height="19" rx="5" fill="#fff"/>' + bar(16, 38, 66, '#232f61')
    + '<path d="M97 35h11v11H97zM102.500 37.500v6M99.500 40.500h6" fill="none" stroke="#232f61" stroke-width="1.6"/>' + '<rect x="8" y="55" width="104" height="17" rx="5" fill="#fff"/>' + bar(16, 61, 38) + mark(7, 30, 106, 21)),
  phone(bar(12, 14, 22) + '<text x="104" y="21" text-anchor="end" font-size="11" font-weight="700" fill="#0a66d8">Hozzáadás</text>' + mark(32, 8, 78, 19)
    + '<rect x="12" y="36" width="30" height="30" rx="7" fill="#232f61"/><text x="27" y="55" text-anchor="middle" font-size="12" font-weight="700" fill="#e6d29a">B5</text>' + bar(50, 43, 56, '#232f61') + bar(50, 55, 40)),
];
function showIosSteps() {
  const d = el('dialog'), list = el('ol'), ok = el('button', 'primary', 'Értem');
  d.id = 'iosSteps';
  list.append(...['Koppints a Megosztás ikonra (négyzet felfelé mutató nyíllal), vagy előbb a ••• gombra.',
    'Válaszd a „Főképernyőhöz adás” lehetőséget.', 'Jobb felül koppints a „Hozzáadás” gombra.'].map((t, k) => {
    const li = el('li'), art = el('div', 'iosart');
    art.innerHTML = IOS_ART[k];
    li.append(el('span', '', t), art);
    return li;
  }));
  ok.onclick = () => d.close();
  d.onclose = () => d.remove();
  d.append(el('h2', '', 'Hozzáadás iPhone-on'), list,
    el('p', '', 'Ha Messengerből vagy e-mailből nyitottad meg, először válaszd a „Megnyitás Safariban” lehetőséget.'), ok);
  document.body.append(d); d.showModal();
}

const PW = 'orarend.password';
function askPassword(wrong) {
  $('status').hidden = true; $('lock').hidden = false; drawPrograms();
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

// ---------- Órarend a Google Táblázatból ----------
// Az utoljára letöltött változat a készüléken marad (net nélkül is az látszik). Az orarend.enc a tartalék.
const SHEET_TT = 'orarend.sheet';
let sheetAsked = 0;
const withTests = events => [...testLessons(), ...events.map(e => ({ ...e, teachers: e.teachers.map(fixName) }))].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
const passTag = async () => hmacSign(store.get(PW).normalize(), 'orarend-gyorstar');
async function savedSheet(p) {
  try {
    const saved = JSON.parse(store.get(sheetKey(p)));
    if (saved.tag !== await passTag()) return null;
    const parsed = sheetTimetable(saved.rows);
    return parsed?.events.length ? parsed : null;
  } catch { return null; }
}
// az angol és a német órarend csak a Google Táblázatból jön; az utoljára letöltött változat itt is megmarad
const sheetKey = p => p === 'hu' ? SHEET_TT : `${SHEET_TT}.${p}`;
let sheetApi;
async function timetableApi() {
  if (sheetApi) return sheetApi;
  const conf = await fetch('orarend.json', { cache: 'no-cache' });
  const api = conf.ok ? (await conf.json()).api : '';
  return sheetApi = /^https:\/\/script\.google\.com\//.test(api) ? api : undefined;
}
async function downloadSheet(p) {
  const api = await timetableApi();
  if (!api) return null;
  const out = await fetchSheetRows(api, store.get(PW), PROGRAMS[p].table);
  // a régi szkript a képzést nem ismeri, és mindig a magyart adja vissza: azt nem fogadjuk el angolnak vagy németnek
  if (p !== 'hu' && out.program !== PROGRAMS[p].table) return null;
  const fresh = out.ok && sheetTimetable(out.rows);
  if (!fresh?.events.length) return null;
  store.set(sheetKey(p), JSON.stringify({ tag: await passTag(), rows: out.rows }));
  return fresh;
}
async function programData(p) {
  try { return await savedSheet(p) || await downloadSheet(p); } catch { return null; }
}
let file;   // az orarend.enc tartalma (magyar tartalék)
const huData = async () => await savedSheet('hu') || await readTimetable(file);
const marked = (events, lang) => events.map(e => ({ ...e, lang: e.lang || lang }));
// oktatónak mindhárom képzés órái, hallgatónak a választott képzésé
async function buildData(forTeacher) {
  const hu = !forTeacher && program !== 'hu' ? await programData(program) : await huData();
  if (!hu) return null;
  let events = hu.events;
  if (forTeacher) for (const p of ['en', 'de']) {
    const other = await savedSheet(p);
    if (other) events = [...events, ...marked(other.events, p === 'en' ? 'angol' : 'német')];
  }
  return { ...hu, events: withTests(events) };
}
async function useData(forTeacher) {
  const next = await buildData(forTeacher);
  if (next) { data = next; setLang(forTeacher ? teacherLang() : studentLang()); }
  return !!next;
}
async function refreshTimetable() {
  if (!data || document.hidden || !$('lock').hidden || Date.now() - sheetAsked < 5 * 60000) return;
  sheetAsked = Date.now();
  try {
    const forTeacher = !!teacher;
    for (const p of forTeacher ? ['hu', 'en', 'de'] : [program]) await downloadSheet(p).catch(() => null);
    const next = await buildData(forTeacher);
    const bare = list => JSON.stringify(list.map(({ row, ...e }) => e));
    if (!next || forTeacher !== !!teacher || bare(next.events) === bare(data.events)) return;
    data = next;
    render();
    toast('Az órarend frissült.');
  } catch {}
}
setInterval(refreshTimetable, 60000);

// ---------- Reggeli értesítés az oktatóknak ----------
const PUSH = 'orarend.push';   // amire ez a készülék feliratkozott: { teacher, token }
const pushBox = el('div', 'pushbox');
let pushConf, pushBusy = false, pushNote = '';
const pushSaved = () => { try { const s = JSON.parse(store.get(PUSH)); return s?.token ? s : null; } catch { return null; } };
const FIREBASE = 'https://www.gstatic.com/firebasejs/11.10.0/';
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const keyBytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function loadPushConf() {
  try {
    const res = await fetch('ertesites.json', { cache: 'no-cache' });
    const conf = res.ok ? await res.json() : null;
    pushConf = /^https:\/\/script\.google\.com\//.test(conf?.api) && conf.firebase && conf.vapid ? conf : null;
  } catch { pushConf = null; }
}
async function pushCall(a, more) {
  const res = await fetch(pushConf.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ a, key: await teacherKey(tcfg.secret), ...more }) });
  const out = await res.json();
  if (!out.ok) throw new Error(out.error);
}
async function pushRun(work, fail) {
  if (pushBusy) return;
  pushBusy = true; pushNote = 'Egy pillanat…'; drawPush();
  try { pushNote = await work() || ''; }
  catch (err) { pushNote = `${fail} (${err.message})`; }
  pushBusy = false; drawPush();
}
// az eszköz FCM-azonosítója; a saját service workerünk kapja az üzeneteket
async function pushToken() {
  if (!window.firebase?.messaging) {
    await loadScript(FIREBASE + 'firebase-app-compat.js');
    await loadScript(FIREBASE + 'firebase-messaging-compat.js');
  }
  if (!firebase.apps.length) firebase.initializeApp(pushConf.firebase);
  const reg = await navigator.serviceWorker.ready;
  // más kulccsal készült régi feliratkozás nem használható
  const old = await reg.pushManager.getSubscription(), key = old?.options.applicationServerKey;
  if (key && String(new Uint8Array(key)) !== String(keyBytes(pushConf.vapid))) await old.unsubscribe();
  return firebase.messaging().getToken({ vapidKey: pushConf.vapid, serviceWorkerRegistration: reg });
}
async function pushRegister() {
  const token = await pushToken(), saved = pushSaved();
  if (saved?.teacher === teacher.name && saved.token === token) return;
  if (saved && saved.token !== token) await pushCall('unsub', { token: saved.token });
  await pushCall('sub', { teacher: teacher.name, token });
  store.set(PUSH, JSON.stringify({ teacher: teacher.name, token }));
}
const pushOn = () => pushRun(async () => {
  if (await Notification.requestPermission() !== 'granted') return 'Az értesítés nincs engedélyezve. A telefon beállításaiban kapcsolhatod be.';
  store.set(PUSH, '');
  await pushRegister();
  return 'Bekapcsolva.';
}, 'Nem sikerült bekapcsolni.');
async function pushRemove() {
  const saved = pushSaved();
  if (!saved) return;
  await pushCall('unsub', { token: saved.token });
  store.set(PUSH, '');
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  await sub?.unsubscribe();
}
const pushOff = () => pushRun(async () => { await pushRemove(); return 'Kikapcsolva, a bejegyzés törölve.'; }, 'Nem sikerült kikapcsolni.');
const pushTest = () => pushRun(async () => { await pushCall('test', { token: pushSaved().token }); return 'Elküldve, hamarosan megérkezik.'; }, 'A próba nem sikerült.');
// ha közben másik nevet választott, vagy az eszköz új azonosítót kapott, a feliratkozás követi
async function pushSync() {
  await loadPushConf();
  drawPush();
  if (!pushConf || !pushSaved() || !teacher || !pushSupported() || Notification.permission !== 'granted') return;
  try { await pushRegister(); } catch {}
}
// Párbaj-értesítés: ha az ellenfél átadta a kört. A szkript a szobakódot és az eszközazonosítót tárolja, nevet nem.
const DUEL_PUSH = 'orarend.parbaj.ertesit';
async function duelCall(a, more) {
  if (pushConf === undefined) await loadPushConf();
  if (!pushConf || !teacher) throw new Error('nincs beállítva');
  tcfg ||= await loadTeacherConfig(store.get(TPW));
  await pushCall(a, more);
}
const parbajPush = {
  lehet: () => !!teacher && pushSupported() && Notification.permission !== 'denied',
  be: () => store.get(DUEL_PUSH) === '1' && pushSupported() && Notification.permission === 'granted',
  async bekapcsol() {
    if (await Notification.requestPermission() !== 'granted') return 'Az értesítés nincs engedélyezve. A telefon beállításaiban kapcsolhatod be.';
    if (pushConf === undefined) await loadPushConf();
    if (!pushConf) return 'Az értesítés még nincs beállítva a szervezői oldalon.';
    try { await duelCall('parbaj-proba', { token: await pushToken() }); }
    catch (err) { return err.message === 'ismeretlen kérés' || err.message === 'ismeretlen eszköz' ? 'Az értesítő szkript még a régi változat, frissíteni kell.' : `Nem sikerült bekapcsolni (${err.message}).`; }
    store.set(DUEL_PUSH, '1');
    return '';
  },
  async kikapcsol() { store.set(DUEL_PUSH, ''); return 'Kikapcsolva.'; },
  async regisztral(kod, ki) { if (this.be()) await duelCall('parbaj-fel', { kod, ki, token: await pushToken() }); },
  async kesz(kod, ki) { await duelCall('parbaj-kesz', { kod, ki }); },
  async szol(kod, ki, mit, ora) { await duelCall('parbaj-szol', { kod, ki, mit, ora }); },
};
// meghívó link vagy értesítésre koppintás: az aréna a párbajnál nyílik meg
const DUEL_LINK = /^#parbaj=([A-Z]{6})$/;
function openDuel(kod) {
  if (!teacher) return alert(`Párbaj-meghívás, kód: ${kod}\n\nHa az appot a Főképernyőről használod, ott nyisd meg: Aréna → Párbaj, és írd be a kódot. Itt pedig előbb oktatóként kell bejelentkezni, majd újra megnyitni a linket.`);
  document.querySelectorAll('dialog.cards').forEach(d => d.close());
  setTimeout(() => openCardArena(teacher.name, { parbaj: kod }), 50);
}
function duelLink() {
  const kod = location.hash.match(DUEL_LINK)?.[1];
  if (!kod) return;
  history.replaceState(null, '', location.pathname + location.search);
  openDuel(kod);
}
addEventListener('hashchange', duelLink);
navigator.serviceWorker?.addEventListener('message', e => { if (/^[A-Z]{6}$/.test(e.data?.parbaj || '')) openDuel(e.data.parbaj); });
// a Beállítások fül tartalma
function drawPush() {
  if (!pushBox.isConnected) return;
  const button = (text, run, cls) => { const b = el('button', cls, text); b.disabled = pushBusy; b.onclick = run; return b; };
  const parts = [el('strong', '', '🔔 Reggeli értesítés')];
  if (pushConf === undefined) parts.push(el('p', '', 'Betöltés…'));
  else if (!pushConf) parts.push(el('p', '', 'Az értesítés még nincs beállítva (szervezői oldal > Oktatók).'));
  else if (!pushSupported()) parts.push(el('p', '', 'iPhone-on előbb add az appot a Főképernyőhöz (Megosztás ikon), és onnan nyisd meg. Ez a böngésző így nem tud értesítést fogadni.'));
  else if (pushSaved()) parts.push(el('p', '', 'Bekapcsolva: 7 óra körül összefoglaló jön, ha aznap órád vagy vizsgád van.'), button('Próbaértesítés', pushTest, 'primary'), button('Kikapcsolás', pushOff, ''));
  else parts.push(el('p', '', 'Az aznapi óráid és vizsgáid, reggel 7 óra körül. A bekapcsoláskor a nevedet és a készülék értesítési azonosítóját tároljuk a szervező Google-fiókjában, kikapcsoláskor töröljük. Az üzeneteket a Google Firebase kézbesíti.'), button('Értesítések bekapcsolása', pushOn, 'primary'));
  if (pushNote) parts.push(el('p', '', pushNote));
  pushBox.replaceChildren(...parts);
}

let loading;
function load() {
  return loading ||= (async () => {
    const res = await fetch('orarend.enc', { cache: 'no-cache' });
    if (!res.ok) throw new Error('Az órarend fájl nem található.');
    file = await unlock(await res.arrayBuffer());
    let next = await buildData(!!teacher);
    // ha a választott képzés órarendje még nem érhető el, a magyar töltődik be
    if (!next) { program = 'hu'; setLang(teacher ? teacherLang() : 'hu'); next = await buildData(!!teacher); }
    if (!next.events.length) throw new Error(next.errors[0] || 'Az órarend üres.');
    data = next;
    await loadMaterials();
    await loadMessages();
    $('status').hidden = true;
    showBadge();
  })().finally(() => loading = null);
}

// Tesztórák a blokk kezdete előtt: minden alcsoportnak, minden oktató órarendjében. 2027.01.03-tól eltűnnek (a „Próba óra” is),
// és az értük a készüléken gyűjtött achievmentek is törlődnek.
const TEST_END = '2027-01-03';
// csupa olyan helyszín, amit a térkép ismer
const TEST_PLACES = ['Tanterem', 'Haynal terem', 'MSD terem', 'Baross 2. emelet', 'Könyvtár', 'B épület', 'G épület', 'Bőr klinika'];
function testLessons() {
  if (iso(new Date()) >= TEST_END) {
    for (const key of ['orarend.ach', 'orarend.rate']) {
      let all; try { all = JSON.parse(store.get(key)) || {}; } catch { continue; }
      const real = Object.entries(all).filter(([k]) => !k.startsWith('2026-12-'));
      if (real.length === Object.keys(all).length) continue;
      store.set(key, JSON.stringify(Object.fromEntries(real)));
      if (key === 'orarend.ach') store.set('orarend.achMile', '{}');
    }
    return [];
  }
  const times = [['08:00', '09:00'], ['12:00', '13:00'], ['18:00', '19:00']];
  return ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].flatMap((date, d) => times.map(([start, end], n) => ({
    date, start, end, type: '', title: `Teszt – ${ACH[d * 3 + n][0]}`, link: '', place: TEST_PLACES[(d * 3 + n) % TEST_PLACES.length],
    groups: SUBGROUPS, groupText: 'A-H', teachers: ['Minden oktató'], allTeachers: true, lang: ''
  })));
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
  if (location.hash.startsWith('#vetites=')) return projection();
  try { await load(); } catch (e) { $('status').textContent = 'Nem sikerült betölteni az órarendet. ' + e.message; return; }
  try { mine = JSON.parse(store.get(KEY)) || []; } catch { mine = []; }
  mine = mine.filter(g => data.groups.includes(g));
  const today = iso(new Date());
  cursor = startDay(data.events);
  purgeTest();
  let saved; try { saved = JSON.parse(store.get(TEACHER)); } catch {}
  if (saved?.name && saved.name !== fixName(saved.name)) { saved.name = fixName(saved.name); store.set(TEACHER, JSON.stringify(saved)); }
  if (saved?.name) {
    try {
      tcfg = await loadTeacherConfig(store.get(TPW)); teacher = saved;
      await useData(true);
      const list = myEvents();
      if (!list.some(e => e.date === today)) cursor = (list.find(e => e.date > today) || list.at(-1))?.date || cursor;
    } catch {}   // megváltozott jelszó: újra be kell lépni
  }
  if (teacher) { recordHeld(); setLang(teacherLang()); } else setLang(studentLang());
  if (teacher || mine.length) render(); else openPicker();
  pushSync();
  showPopup();
  resumeScan();
  if (!teacher) refreshAccept().then(list => { if (list) render(); });
  mailLink();
  duelLink();
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; tickDuty(); load().then(render).then(showPopup).catch(() => {}); });
  setInterval(tickDuty, 30000);
  // nyitva hagyott appban 3 percenként megnézi, jött-e új üzenet
  setInterval(() => { if (!document.hidden && $('lock').hidden) loadMessages().then(() => { if (unread().length) { render(); showPopup(); } }); }, 180000);
})();
