// Hallgatói előrehaladás (egyelőre csak a „T. Teszt hallgató” próbafióknak):
// óra achievementje → tallér → pörgetés a Shopban; az ellenfelek a jelenléttel nyílnak meg.
const TEST_STUDENT = 'T. Teszt hallgató';
const DIAK_FLAG = 'orarend.tesztdiak', DIAK_STORE = 'orarend.diak.teszt';
const testStudent = () => !teacher && store.get(DIAK_FLAG) === '1' && testAlive();

const DIAK = { orak: 1, merfoldko: 2, porgetes: 2, nyit: [0, .2, .4, .6, .87] };   // tallér, illetve az órák aránya
function diakState() {
  let s = {}; try { s = JSON.parse(store.get(DIAK_STORE)) || {}; } catch {}
  return { bevaltva: s.bevaltva || {}, porgetes: s.porgetes || 0 };
}
const diakSave = s => store.set(DIAK_STORE, JSON.stringify(s));
const diakBalance = () => { const s = diakState(); return Object.values(s.bevaltva).reduce((a, b) => a + b, 0) - s.porgetes * DIAK.porgetes; };
function diakRedeem(i, value) {
  const s = diakState();
  if (i in s.bevaltva) return false;
  s.bevaltva[i] = value; diakSave(s); return true;
}
function diakSpend(ar = DIAK.porgetes) {
  if (diakBalance() < ar) return false;
  // a díszek ára pörgetésre átszámolva kerül a költések közé
  const s = diakState(); s.porgetes += ar / DIAK.porgetes; diakSave(s); return true;
}
// hány órát olvasott be, és ebből hány kell egy-egy ellenfélhez
function diakLessons() {
  const { total, have, earned } = achProgress();
  return total ? { have, total } : { have: earned.size, total: ACH.length };
}
const diakNeed = i => Math.ceil(diakLessons().total * DIAK.nyit[i] - 1e-9);

// ---------- a 🏆 oldal ----------
function diakPurse() {
  const b = el('button', 'purse'), count = el('b');
  b.type = 'button';
  b.update = () => { count.textContent = diakBalance(); b.setAttribute('aria-label', `Pénztárca: ${diakBalance()} arany tallér`); };
  b.append(shinyCoin(50), count); b.update();
  b.onclick = () => openCardArena(TEST_STUDENT, { bolt: true });
  return b;
}
function diakNav() {
  const row = el('div', 'achnav'); row.style.gridTemplateColumns = 'repeat(3, 1fr)';
  const add = (icon, label, on) => { const b = el('button'); b.append(pixelArt(icon, PAGE_COLORS, 30), el('span', '', label)); b.onclick = on; row.append(b); };
  add(PAGES.avatar.icon, 'Avatár', () => openAchPage('avatar'));
  add(PAGES.shop.icon, 'Shop', () => openCardArena(TEST_STUDENT, { bolt: true }));
  add(DIAK_SWORD, 'Harc', () => openCardArena(TEST_STUDENT));
  return row;
}
const DIAK_SWORD = [
  '.........kk',
  '........kwk',
  '.......kwk.',
  '......kwk..',
  '.....kwk...',
  '.o..kwk....',
  '.oo.wk.....',
  '..ook......',
  '...oo......',
  '..s.oo.....',
  '.s.........',
];
// próbaóra: a hallgató órarendjének következő, még meg nem szerzett órája (QR-kód helyett)
function diakNextLesson() {
  const done = achDone(), got = new Set(Object.keys(done).map(k => achIndex(k.split('|')[2])));
  return myEvents().find(e => { const i = achIndex(e.title); return i >= 0 && !got.has(i); });
}
async function diakScan(n) {
  if (n === 1) {
    const e = diakNextLesson();
    return e ? award({ lesson: e }) : toast('Nincs több beolvasható óra.');
  }
  let added = 0;
  for (; added < n; added++) {
    const e = diakNextLesson(); if (!e) break;
    const done = achDone(); done[lessonKey(e)] = achIndex(e.title); store.set(achStore(ACH_STORE), JSON.stringify(done));
  }
  const { total, have } = achProgress(), got = mileDone();
  MILES.forEach(m => { if (total && have >= mileNeed(m, total)) got[m.id] ||= Date.now(); });
  store.set(achStore(ACH_MILE), JSON.stringify(got));
  render(); toast(added ? `${added} óra beolvasva (próba).` : 'Nincs több beolvasható óra.');
}
async function diakReset() {
  if (!confirm('Újrakezded a próbát? Az achievementek, a tallér és a lapok is törlődnek.')) return;
  for (const key of [achStore(ACH_STORE), achStore(ACH_MILE), DIAK_STORE]) store.set(key, '');
  await loadCards(); KARTYA_TAR.torol(TEST_STUDENT);
  render();
}
function renderDiakAchievements() {
  if (achPage === 'avatar') {
    if ($('list').querySelector('canvas.tower')) return;
    const back = el('button', 'achback', '‹ Vissza'); back.onclick = () => openAchPage('');
    return $('list').replaceChildren(back, avatarPage(TEST_STUDENT));
  }
  const { earned } = achProgress(), got = mileDone(), { have, total } = diakLessons(), purse = diakPurse();
  const card = (i, has, name, sub, value, cls = '') => {
    const c = achCard(i, has, name, sub, cls);
    if (!has || i in diakState().bevaltva) { return c; }
    const badge = el('b', 'pay', String(value));
    c.append(badge); c.tabIndex = 0; c.setAttribute('role', 'button');
    c.setAttribute('aria-label', `${name}: ${value} tallér beváltható`);
    const go = () => {
      if (!diakRedeem(i, value)) return;
      badge.hidden = true; c.setAttribute('aria-label', `${name}: beváltva`);
      coinFly(c, value * 10, purse);
    };
    c.onclick = go;
    c.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } };
    return c;
  };
  const miles = el('div', 'achgrid miles'), grid = el('div', 'achgrid');
  MILES.forEach(m => {
    const has = !!got[m.id];
    miles.append(card(m.icon, has, has ? m.name : '???', has ? m.label : `${m.label.replace(' megvan', '')}: ${Math.min(have, mileNeed(m, total))} / ${mileNeed(m, total)}`, DIAK.merfoldko, ' mile'));
  });
  ACH.forEach(([, name], i) => grid.append(card(i, earned.has(i), earned.has(i) ? name : '???', earned.has(i) ? achTitle(i) : 'Még nem szerezted meg', DIAK.orak)));
  const head = el('div', 'achhead');
  head.append(el('h2', 'achcount', `Achievements: ${have} / ${total}`), purse);
  const test = el('div', 'pushbox'), btn = (text, on) => Object.assign(el('button', 'primary', text), { type: 'button', onclick: on });
  test.append(el('b', '', 'Próba mód – T. Teszt hallgató'), el('p', '', 'A próbagombok a QR-beolvasást helyettesítik.'),
    btn('▶ Egy óra beolvasása', () => diakScan(1)), btn('⏩ Öt óra beolvasása', () => diakScan(5)), btn('↺ Próba újrakezdése', diakReset));
  $('list').replaceChildren(diakNav(), head,
    el('p', 'empty achsum', `Koppints egy számos ikonra, és a tallér a pénztárcádba kerül. Egy pörgetés a Shopban ${DIAK.porgetes} tallér.`),
    scanButton(), miles, grid, test);
}
