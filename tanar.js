// Oktatói achievmentek: a hallgató küldi egy kis Google Apps Script szolgáltatásnak (ertekeles.json tartalmazza a címét),
// az oktató onnan olvassa. Csak az oktató neve, az óra monogramja és időpontja, meg az achievment megy ki.
// [megjegyzés, achievment] – az ikonok sorrendje a tach.png-ben ugyanez, a végén a 3 mérföldkő
const TACH = [["Nem késtél el!",
  "Űrsikló"],
  ["Szuper volt az óra!",
  "Diófa"],
  ["Új dolgokat tanultam!",
  "Eper"],
  ["Érdekes beteget láttunk!",
  "Meggy"],
  ["Jól magyarázol!",
  "Kőris"],
  ["Nem hadarsz!",
  "Bükk"],
  ["Lényegre törő!",
  "Strandolás"],
  ["Hasznos volt!",
  "Velencei-tó"],
  ["Jó válaszokat kaptam a kérdéseimre!",
  "Felhőkarcoló"],
  ["Ötletes megoldások!",
  "Alma"],
  ["Erre még nem is gondoltam!",
  "Nemzetközi űrállomás"],
  ["Több órát veled!",
  "Fenyőfa"],
  ["Jó a humorod!",
  "Muskátli"],
  ["Ilyen orvos szeretnék lenni!",
  "Lánchíd"],
  ["Ha nem te, akkor ki?",
  "Szabadság híd"],
  ["Ezt az órát rád szabták!",
  "Alakváltó robot"],
  ["Látszik, hogy nem csak oktatod, csinálod is!",
  "Mozdony"],
  ["Bevontad a hallgatókat is!",
  "Villamos"],
  ["Használtad a táblát is!",
  "Volán busz"],
  ["Jók voltak a diák!",
  "BKK csuklós busz"],
  ["Hátul is lehetett hallani!",
  "Markoló"]];
const TMILES = [["Az achievmentek 1/3-a megvan",
  "Parlament"],
  ["Az achievmentek 2/3-a megvan",
  "Budai vár"],
  ["Az achievmentek 3/3-a megvan",
  "Föld és a Hold"]];
const T_ALL = TACH.length + TMILES.length, T_MAX = 2;
const RATE_STORE = 'orarend.rate', SEEN_STORE = 'orarend.tseen', ACCEPT_STORE = 'orarend.accept';

// óracím monogramja, pl. „Hema szeminárium” → HSz
const monogram = t => t === 'Próba óra' ? 'PRÓBA' : (t.match(/\p{L}+|\d+/gu) || []).slice(0, 5)
  .map(w => /^\d/.test(w) ? w : (w.match(/^(dzs|cs|dz|gy|ly|ny|sz|ty|zs)/i)?.[0] || w[0]).replace(/^./, c => c.toLocaleUpperCase('hu'))).join('');
const teacherKey = secret => hmacSign(secret, 'tanari-dijak');

let apiUrl;
async function ratingApi() {
  if (apiUrl !== undefined) return apiUrl;
  try {
    const res = await fetch('ertekeles.json', { cache: 'no-cache' });
    const url = res.ok ? (await res.json()).api : null;
    apiUrl = /^https:\/\/script\.google\.com\//.test(url || '') ? url : null;
  } catch { return null; }
  return apiUrl;
}
// egyszerű kérés (text/plain), hogy a böngésző ne küldjön előzetes ellenőrzést
async function apiCall(body) {
  const url = await ratingApi();
  if (!url) throw new Error('nincs beállítva');
  const res = await fetch(body ? url : `${url}?a=status`, body ? { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  const out = await res.json();
  if (!out.ok) throw new Error(out.error || 'hiba');
  return out;
}
// mely oktatók fogadnak achievmentet (a legutóbbi ismert állapotot megjegyezzük)
async function refreshAccept() {
  try { const { enabled } = await apiCall(); store.set(ACCEPT_STORE, JSON.stringify({ list: enabled })); return enabled; }
  catch { return null; }
}
const accepts = name => !!readJson(ACCEPT_STORE).list?.includes(name);

// mozgó ikonok: [sor az anim.png-ben (32 képkocka), a 32 képkocka hossza másodpercben]
const ANIM = { 'Űrsikló': [0, 2.4], 'Mozdony': [1, 6.4], 'Lánchíd': [2, 4.8], 'Villamos': [3, 6.4], 'Föld és a Hold': [4, 4] };
function tIcon(i, size) {
  const s = el('span', 'achicon tach');
  s.style.width = s.style.height = size + 'px';
  s.style.backgroundSize = `${T_ALL * size}px ${size}px`;
  s.style.backgroundPosition = `${-i * size}px 0`;
  const move = ANIM[(TACH[i] || TMILES[i - TACH.length])?.[1]];
  if (move) {
    s.classList.add('anim'); s.style.backgroundSize = s.style.backgroundPosition = '';
    s.style.backgroundPositionY = `${move[0] * 100 / 4}%`; s.style.animationDuration = move[1] + 's';
  }
  s.setAttribute('aria-hidden', 'true');
  return s;
}
const readJson = k => { try { return JSON.parse(store.get(k)) || {}; } catch { return {}; } };

// ---------- hallgató: értékelés az óra végétől számított 24 óráig ----------
const rateOpen = r => r && !r.sent && Date.now() <= new Date(`${r.date}T${r.end}:00`).getTime() + 24 * 3600e3;
function allowRating(l) {
  const all = readJson(RATE_STORE), key = lessonKey(l);
  if (!all[key]) { all[key] = { teacher: l.teacher, date: l.date, start: l.start, end: l.end, title: l.title }; store.set(RATE_STORE, JSON.stringify(all)); }
  return key;
}
function rateButton(e) {
  if (teacher) return null;
  const key = lessonKey(e);
  const rec = readJson(RATE_STORE)[key];
  if (!rateOpen(rec) || !accepts(rec.teacher)) return null;
  const b = el('button', 'ratebtn', '⭐ Achievment az oktatónak');
  b.onclick = ev => { ev.stopPropagation(); openRating(key, true); };
  return b;
}
// a 🏆 fül tetején is elérhető, amíg nyitva van
function openRatings() {
  return Object.entries(readJson(RATE_STORE)).filter(([, r]) => rateOpen(r) && accepts(r.teacher)).map(([key, r]) => {
    const b = el('button', 'ratebtn wide', `⭐ Értékeld: ${r.teacher} – ${r.title}`);
    b.onclick = () => openRating(key, true);
    return b;
  });
}

async function openRating(key, manual) {
  const rec = readJson(RATE_STORE)[key];
  if (!rateOpen(rec) || !await ratingApi()) return;
  const enabled = await refreshAccept();
  if (!enabled?.includes(rec.teacher)) {
    if (manual) toast(enabled ? 'Az oktató most nem fogad achievmentet.' : 'Most nem érhető el (nincs internet?).');
    render();
    return;
  }
  const d = $('rate'), picked = new Set();
  const x = el('button', 'rateclose', '✕'); x.setAttribute('aria-label', 'Bezárás'); x.onclick = () => d.close();
  const head = el('div', 'ratehead'), title = el('div');
  title.append(el('h3', '', `Achievment – ${rec.teacher}`), el('small', '', `${rec.title} · legfeljebb ${T_MAX} választható, nem kötelező`));
  head.append(title, x);
  const grid = el('div', 'achgrid'), foot = el('div', 'ratefoot'), note = el('p', 'empty');
  const send = el('button', 'primary', 'Küldés'), skip = el('button', 'ghostbtn', 'Most nem');
  skip.onclick = () => d.close();
  const update = () => {
    send.disabled = !picked.size;
    note.textContent = picked.size ? `Kiválasztva: ${picked.size} / ${T_MAX}` : '';
  };
  TACH.forEach(([comment, name], i) => {
    const card = el('button', 'achcard pick');
    card.setAttribute('aria-pressed', 'false');
    card.append(tIcon(i, 52), el('strong', '', comment), el('small', '', name));
    card.onclick = () => {
      if (picked.has(i)) picked.delete(i);
      else if (picked.size < T_MAX) picked.add(i);
      else return note.textContent = `Legfeljebb ${T_MAX} választható. Vedd le az egyik jelölést.`;
      card.classList.toggle('sel', picked.has(i)); card.setAttribute('aria-pressed', String(picked.has(i)));
      update();
    };
    grid.append(card);
  });
  send.onclick = async () => {
    send.disabled = true; note.textContent = 'Küldés…';
    try {
      await apiCall({ a: 'send', teacher: rec.teacher, code: monogram(rec.title), date: rec.date, start: rec.start, ach: [...picked].map(i => TACH[i][1]) });
    } catch (err) { note.textContent = `Nem sikerült elküldeni (${err.message}). Próbáld újra.`; send.disabled = false; return; }
    const all = readJson(RATE_STORE); all[key].sent = true; store.set(RATE_STORE, JSON.stringify(all));
    d.close(); toast('Elküldve, köszönjük!'); render();
  };
  foot.append(note, send, skip);
  d.replaceChildren(head, grid, foot);
  d.onclick = ev => { if (ev.target === d) d.close(); };
  update();
  d.showModal(); d.scrollTop = 0;
}

// ---------- oktató: a saját gyűjteménye és a ki-be kapcsoló ----------
function acceptSwitch(who, on) {
  const box = el('label', 'switch'), input = el('input'), text = el('span');
  input.type = 'checkbox'; input.checked = on;
  const label = () => text.textContent = input.checked ? 'Fogadok achievmentet a hallgatóktól' : 'Nem fogadok achievmentet (a hallgatóknál nem jelenik meg)';
  input.onchange = async () => {
    input.disabled = true; label();
    try {
      await apiCall({ a: 'set', teacher: who, key: await teacherKey(tcfg.secret), on: input.checked });
      const all = readJson(CACHE_STORE); if (all[who]) { all[who].on = input.checked; store.set(CACHE_STORE, JSON.stringify(all)); }
    }
    catch { input.checked = !input.checked; label(); toast('Nem sikerült menteni.'); }
    input.disabled = false;
  };
  label(); box.append(input, text);
  return box;
}

// A legutóbb letöltött állapot azonnal megjelenik (a kapcsoló addig nem kattintható), a friss a háttérben érkezik.
const CACHE_STORE = 'orarend.tcache';
let drawSeq = 0;
// Avatár és Shop: az achievment oldalról nyíló aloldalak (a tartalmuk még készül)
let achPage = '';
const PAGES = {
  avatar: { label: 'Avatár', icon: ['...hhhh...', '..hhhhhh..', '..hsssshh.', '..sesses..', '..ssssss..', '...smms...', '....ss....', '..wwbbww..', '.wwwbbwww.', '.wwwbbwww.'] },
  shop: { label: 'Shop', icon: ['...kkkk...', '..k....k..', '..k....k..', 'yyyyyyyyyy', 'yyyyyyyyyy', 'yykyyyykyy', 'yyyyyyyyyy', 'yyyyyyyyyy', 'yyyyyyyyyy', '.oooooooo.'] },
};
const PAGE_COLORS = { h:'#8a5a3a', s:'#f2c29b', e:'#22264a', m:'#c06a5a', w:'#f4f6ff', b:'#5fb8a8', k:'#f4f6ff', y:'#ffd766', o:'#c8942c' };
function openAchPage(page) { achPage = page; render(); window.scrollTo(0, 0); }
function pageButtons() {
  const row = el('div', 'achnav');
  for (const [id, { label, icon }] of Object.entries(PAGES)) {
    const b = el('button');
    b.append(pixelArt(icon, PAGE_COLORS, 30), el('span', '', label));
    b.onclick = () => openAchPage(id);
    row.append(b);
  }
  return row;
}
function drawAchPage() {
  if (achPage === 'avatar' && $('list').querySelector('canvas.tower')) return;
  const back = el('button', 'achback', '‹ Vissza');
  back.onclick = () => openAchPage('');
  $('list').replaceChildren(back, ...(achPage === 'avatar' ? [towerScene()] : [el('h2', 'achcount', PAGES[achPage].label), el('p', 'empty', 'Ez az oldal még készül.')]));
}

async function renderTeacherAchievements() {
  const who = teacher.name, seq = ++drawSeq, current = () => seq === drawSeq && view === 'ach' && teacher?.name === who;
  const message = text => $('list').replaceChildren(el('p', 'empty', text));
  if (achPage) return drawAchPage();
  const cached = readJson(CACHE_STORE)[who];
  // amíg nincs letöltött állapot, ugyanez az oldal látszik üres (halvány) gyűjteménnyel
  const shown = drawTeacher(who, cached || { on: false, items: [] }, !cached);
  const loader = el('div', 'loader'), art = el('div', 'loadart'), dots = el('span', 'dots');
  loader.setAttribute('role', 'status'); art.setAttribute('aria-hidden', 'true');
  dots.append(el('i'), el('i'), el('i'));
  loader.append(art, el('small', '', 'Frissítés…'));
  $('list').prepend(loader);
  shown.head.append(dots);
  const done = () => { loader.remove(); dots.remove(); };
  if (!await ratingApi()) return current() && !cached && $('list').replaceChildren(pageButtons(), el('p', 'empty', 'Az oktatói achievmentek még nincsenek beállítva (admin oldal).'));
  let mine;
  try {
    const { on, items } = await apiCall({ a: 'mine', teacher: who, key: await teacherKey(tcfg.secret) });
    mine = { on, items };
  } catch (err) {
    if (!current()) return;
    done();
    return $('list').prepend(el('p', 'err', cached ? 'Nem sikerült frissíteni, a legutóbb letöltött állapotot látod.' : `Az achievmentek most nem tölthetők be (${err.message}).`));
  }
  const all = readJson(CACHE_STORE); all[who] = mine; store.set(CACHE_STORE, JSON.stringify(all));
  if (!current()) return;
  // ha nem változott semmi, nem rajzoljuk újra, csak a kapcsolót engedélyezzük
  done();
  const view_ = cached && JSON.stringify(mine) === JSON.stringify(cached) ? shown : drawTeacher(who, mine);
  view_.toggle.disabled = false;
  await announce(who, view_);
}

function drawTeacher(who, mine, empty) {
  const counts = {};
  for (const x of mine.items) counts[x.ach] = (counts[x.ach] || 0) + 1;
  const have = TACH.filter(([, n]) => counts[n]).length;
  const total = TACH.reduce((s, [, n]) => s + (counts[n] || 0), 0);
  const need = k => Math.ceil(TACH.length * (k + 1) / TMILES.length);
  const cards = [];
  const card = (i, has, name, sub, comment, cls = '') => {
    const c = el('div', 'achcard' + cls + (has ? '' : ' locked'));
    c.append(tIcon(i, 52), el('strong', '', has ? name : '???'), el('small', '', sub));
    if (has) {
      c.tabIndex = 0; c.setAttribute('role', 'button');
      const go = () => celebrate(s => tIcon(i, s), 'A hallgatóktól kaptad', name, comment, c.firstChild);
      c.onclick = go;
      c.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } };
    }
    cards[i] = c;
    return c;
  };
  const miles = el('div', 'achgrid miles'), grid = el('div', 'achgrid');
  TMILES.forEach(([comment, name], k) => {
    const has = have >= need(k);
    miles.append(card(TACH.length + k, has, name, has ? comment : `${empty ? '–' : Math.min(have, need(k))} / ${need(k)}`, comment, ' mile'));
  });
  TACH.forEach(([comment, name], i) => grid.append(card(i, !!counts[name], name, counts[name] ? `${comment} ×${counts[name]}` : empty ? '…' : 'Még nem kaptad meg', comment)));
  // melyik óráért érkeztek (monogram és időpont), legfrissebb elöl
  const log = el('div', 'ratelog');
  [...mine.items].sort((a, b) => `${b.date} ${b.start}`.localeCompare(`${a.date} ${a.start}`)).forEach(x => {
    const i = TACH.findIndex(a => a[1] === x.ach);
    if (i < 0) return;
    const row = el('div', 'logrow');
    row.append(tIcon(i, 26), el('strong', '', x.ach), el('small', '', `${x.code} · ${x.date.slice(5, 7)}.${x.date.slice(8)}. ${x.start}`));
    log.append(row);
  });
  const box = acceptSwitch(who, mine.on), toggle = box.querySelector('input');
  toggle.disabled = true;   // amíg a friss állapot meg nem érkezik
  if (empty) box.querySelector('span').textContent = 'Beállítás betöltése…';
  const head = el('h2', 'achcount', `Achievements: ${empty ? '–' : have} / ${TACH.length}`);
  $('list').replaceChildren(box, head,
    el('p', 'empty', empty ? 'Az elismerések letöltése folyamatban.' : total ? `Összesen ${total} elismerés a hallgatóktól. Koppints egyre az animációhoz.` : 'Még nem érkezett elismerés.'), pageButtons(), miles, grid,
    ...(total ? [el('h2', 'achcount', 'Melyik óráért?'), log] : []));
  return { head, toggle, counts, have, total, need, cards };
}

async function announce(who, { counts, have, total, need, cards }) {
  // ami az utolsó megnyitás óta érkezett: első alkalommal és minden 5. elismerésnél nagy animáció
  const seenAll = readJson(SEEN_STORE), seen = seenAll[who] || { total: 0, types: [] };
  const fresh = TACH.map((a, i) => i).filter(i => counts[TACH[i][1]] && !seen.types.includes(TACH[i][1]));
  const newMiles = TMILES.map((m, k) => k).filter(k => have >= need(k) && seen.types.length < need(k));
  seenAll[who] = { total, types: TACH.filter(([, n]) => counts[n]).map(a => a[1]) };
  store.set(SEEN_STORE, JSON.stringify(seenAll));
  if (total <= seen.total && !fresh.length) return;
  const i = fresh[0] ?? TACH.findIndex(([, n]) => counts[n]);
  if (!seen.total || Math.floor(total / 5) > Math.floor(seen.total / 5))
    await celebrate(s => tIcon(i, s), seen.total ? `${total} elismerés!` : 'Megkaptad az első elismerésedet!', TACH[i][1], TACH[i][0], cards[i]);
  else toast(`Új elismerés érkezett: ${total - seen.total} db`);
  for (const k of newMiles) await celebrate(s => tIcon(TACH.length + k, s), 'Mérföldkő!', TMILES[k][1], TMILES[k][0], cards[TACH.length + k]);
}
