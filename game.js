// Harc és bolt: főkönyv (vásárlás, bájital, győzelem, pontok), szörnyek, harcmezők.
// A főkönyv a pénztárca "held" bejegyzései közé kerül, így a meglévő Google-szkripttel eszközök között is összevezetődik.

// ---------- főkönyv: 'vet|dátum|óra:perc|tárgy|egyedi' = ár · 'ital|bájital|egyedi' = 1 · 'harc|dátum|szörny|egyedi' = XP · 'pont|n' = 1 erő, 2 intelligencia · 'sereg|dátum|óra:perc|szint.fokozat|egyedi' = ingyen besorozott darab ----------
const LEDGER = ['vet|', 'ital|', 'harc|', 'pont|', 'sereg|', 'csata|', 'veszt|', 'zsold|', 'lap|', 'gyoz|'];   // csata = XP, veszt = elesett egység, zsold = zsákmány, lap = kártyalap, gyoz = legyőzött kártyaellenfél
const isLedger = key => LEDGER.some(p => key.startsWith(p));
const uid = () => Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
const ledger = (who, kind) => Object.entries(walletState(who).held).filter(([k]) => k.startsWith(kind + '|')).map(([k, v]) => [k.split('|'), v]);
function record(who, key, value) {
  const state = walletState(who); state.held[key] = value; saveWallet(who, state); syncSoon(who);
}
const balance = who => walletSum(walletMoves(who));
const bought = who => ledger(who, 'vet').map(([p]) => p[3]);
const heroXp = who => [...ledger(who, 'harc'), ...ledger(who, 'csata')].reduce((s, [, v]) => s + v, 0);
const heroPoints = who => ledger(who, 'pont').reduce((p, [, v]) => { p[v === 2 ? 'int' : 'str']++; return p; }, { str: 0, int: 0 });
const potionCount = (who, id) => bought(who).filter(x => x === id).length - ledger(who, 'ital').filter(([p]) => p[1] === id).length;
const wonToday = who => ledger(who, 'harc').some(([p]) => p[1] === iso(new Date()));
const beaten = who => new Set(ledger(who, 'harc').map(([p]) => p[2]));
function buy(who, id, price) {
  if (balance(who) < price) return false;
  const now = new Date();
  record(who, `vet|${iso(now)}|${now.toTimeString().slice(0, 5)}|${id}|${uid()}`, price);
  return true;
}

// ---------- a város épületei (ár tizedtallérban): 'vet|dátum|óra:perc|varos.szint.fokozat.telek|egyedi' ----------
const CITY_HOURS = [24, 36];   // alap épület, fejlesztés
const CITY_BUILDINGS = [['Inasszállás', 'Varázslóinas', 'Tanult inas', 10, 10], ['Őrtorony', 'Íjász', 'Rúnaíjász', 20, 15], ['Füvészkert', 'Füvesasszony', 'Alkimista', 30, 20],
  ['Lovagudvar', 'Fegyvernök', 'Pajzsos varázslovag', 40, 30], ['Lángfészek', 'Főnix', 'Örök főnix', 60, 40], ['Csillagvizsgáló', 'Varázsló', 'Főmágus', 80, 60], ['Sárkánybarlang', 'Ifjú sárkány', 'Ősi sárkány', 110, 80],
  // kiszolgáló épületek: nincs előfeltételük
  ['Városháza', 'Városháza', 'Tanácspalota', 50, 40], ['Ispotály', 'Ispotály', 'Nagyispotály', 40, 30], ['Kovácsműhely', 'Kovácsműhely', 'Rúnakovácsműhely', 30, 20], ['Mágustorony', 'Mágustorony', 'Nagy mágustorony', 0, 30]]
  .map(([name, a, b, p, q]) => ({ name, units: [a, b], price: [p, q] }));
const UNIT_TIERS = 7, MAGE = 11;   // a Mágustorony alapja mindenkinél eleve áll
const MAGE_PLOTS = [2, 1, 0, 3, 5, 6, 7, 8, 9, 10, 11];
const cityName = id => { const [, tier, lv] = id.split('.'), b = CITY_BUILDINGS[tier - 1]; return b && `${b.name}${lv === '2' ? ' fejlesztése' : ''}`; };
// a város a kiadásokból áll össze, így eszközök között a pénztárcával együtt szinkronizálódik
function cityState(who) {
  const out = {};
  let mageUp;
  ledger(who, 'vet').filter(([p]) => p[3].startsWith('varos.')).map(([p]) => {
    const [, tier, lv, plot] = p[3].split('.').map(Number);
    return { tier, lv, plot, at: new Date(`${p[1]}T${p[2]}:00`).getTime() };
  }).sort((a, b) => a.lv - b.lv || a.at - b.at).forEach(({ tier, lv, plot, at }) => {
    if (lv === 1) { if (!out[tier] && !Object.values(out).some(b => b.plot === plot)) out[tier] = { plot, 1: at }; }
    else if (tier === MAGE) mageUp ||= at;
    else if (out[tier]) out[tier][2] ||= at;
  });
  const taken = Object.values(out).map(b => b.plot);
  out[MAGE] = { plot: MAGE_PLOTS.find(n => !taken.includes(n)), 1: 0, ...(mageUp && { 2: mageUp }) };
  return out;
}
// próbaoktatónak: előretekerhető óra, hogy az építés kipróbálható legyen
const WARP_STORE = 'orarend.citywarp';
const cityNow = who => Date.now() + (isTest(who) ? +store.get(WARP_STORE) || 0 : 0);
const cityWarp = (who, hours) => store.set(WARP_STORE, String((+store.get(WARP_STORE) || 0) + hours * 36e5));
function cityBuy(who, tier, lv, plot) {
  const price = CITY_BUILDINGS[tier - 1].price[lv - 1];
  if (balance(who) < price) return false;
  const now = new Date(cityNow(who));
  record(who, `vet|${iso(now)}|${now.toTimeString().slice(0, 5)}|varos.${tier}.${lv}.${plot}|${uid()}`, price);
  return true;
}
// ---------- sereg: a kész épületekben hétfőnként gyűlnek az ingyenes egységek, tallérért pedig bármikor lehet venni ----------
const UNIT_GROWTH = [14, 9, 7, 5, 3, 2, 1];
const UNIT_PRICE = [[1, 2], [2, 3], [3, 4], [5, 7], [10, 14], [20, 28], [40, 55]];   // tizedtallér / egység: alap, fejlesztett
const weekIndex = t => { const d = new Date(t); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5 + 3) / 7); };   // hétfővel kezdődő hét
// null, amíg az épület nem áll; egyébként a fokozat (fejlesztett-e) és a még fel nem vett ingyenes egységek
function cityPool(who, tier) {
  const b = cityState(who)[tier], now = cityNow(who);
  if (tier > UNIT_TIERS || !b || now < b[1] + CITY_HOURS[0] * 36e5) return null;
  const lv = b[2] && now >= b[2] + CITY_HOURS[1] * 36e5 ? 2 : 1;
  const total = UNIT_GROWTH[tier - 1] * (weekIndex(now) - weekIndex(b[1] + CITY_HOURS[0] * 36e5) + 1);
  const taken = ledger(who, 'sereg').filter(([p]) => +p[3].split('.')[0] === tier).reduce((s, [, v]) => s + v, 0);
  return { lv, free: Math.max(0, total - taken) };
}
// a sereg: { 'szint.fokozat': darab }
function cityArmy(who) {
  const out = {}, add = (k, n) => { out[k] = (out[k] || 0) + n; };
  ledger(who, 'sereg').forEach(([p, n]) => add(p[3], n));
  ledger(who, 'vet').filter(([p]) => p[3].startsWith('egys.')).forEach(([p]) => { const [, tier, lv, n] = p[3].split('.'); add(`${tier}.${lv}`, +n); });
  // a tallérért fejlesztett egységek átkerülnek a 2. fokozatba
  ledger(who, 'vet').filter(([p]) => p[3].startsWith('fejl.')).forEach(([p]) => {
    const [, tier, n] = p[3].split('.'), k = Math.min(+n, out[`${tier}.1`] || 0);
    add(`${tier}.1`, -k); add(`${tier}.2`, k);
  });
  ledger(who, 'veszt').forEach(([p, n]) => add(p[3], -n));   // csatában elesettek
  Object.keys(out).forEach(k => { if (out[k] <= 0) delete out[k]; });
  return out;
}
const upgradeCost = tier => UNIT_PRICE[tier - 1][1] - UNIT_PRICE[tier - 1][0];   // tizedtallér / egység
// hány alap egység fejleszthető most (a fejlesztett épület kell hozzá, és amennyire a pénz futja)
function cityUpgradable(who, tier) {
  if (cityPool(who, tier)?.lv !== 2) return { have: 0, n: 0 };
  const have = cityArmy(who)[`${tier}.1`] || 0, cost = upgradeCost(tier);
  return { have, n: Math.max(0, Math.min(have, Math.floor(balance(who) / cost), Math.floor(1000 / cost))) };
}
function cityUpgradeUnits(who, tier) {
  const { n } = cityUpgradable(who, tier);
  if (!n) return false;
  record(who, `vet|${stamp(who)}|fejl.${tier}.${n}|${uid()}`, n * upgradeCost(tier));
  return true;
}
const stamp = who => { const now = new Date(cityNow(who)); return `${iso(now)}|${now.toTimeString().slice(0, 5)}`; };
function cityRecruit(who, tier) {
  const pool = cityPool(who, tier);
  if (!pool?.free) return false;
  record(who, `sereg|${stamp(who)}|${tier}.${pool.lv}|${uid()}`, Math.min(pool.free, 1000));
  return true;
}
function cityHire(who, tier, n) {
  const pool = cityPool(who, tier), price = pool && UNIT_PRICE[tier - 1][pool.lv - 1] * n;
  if (!pool || balance(who) < price) return false;
  record(who, `vet|${stamp(who)}|egys.${tier}.${pool.lv}.${n}|${uid()}`, price);
  return true;
}
function cityGift(who) { if (isTest(who)) record(who, `${iso(new Date())}|${new Date().toTimeString().slice(0, 8)}|Próbatallér`, 200); }
function cityReset(who) {
  if (!isTest(who)) return;
  const state = walletState(who);
  for (const key of Object.keys(state.held)) if (key.includes('|varos.') || key.includes('|egys.') || key.includes('|fejl.') || key.includes('|varazs.') || key.startsWith('sereg|') || key.startsWith('csata|') || key.startsWith('veszt|') || key.startsWith('zsold|')) delete state.held[key];
  saveWallet(who, state); store.set(WARP_STORE, '0'); store.set('orarend.world.' + who, '');
}

// ---------- varázslatok (ár tizedtallérban) · tower: 1 = Mágustorony, 2 = Nagy mágustorony, 0 = csak a térképen · alap: eleve a könyvben van
const SPELLS = {
  fire:   { name: 'Tűzgolyó', icon: '🔥', mana: 8, target: 'foe', base: true, text: '60 sebzés egy ellenfélnek' },
  heal:   { name: 'Gyógyítás', icon: '✚', mana: 5, target: 'ally', base: true, text: '80 életerő egy csapatodnak' },
  ice:    { name: 'Jégnyíl', icon: '❄', mana: 5, target: 'foe', tower: 1, price: 5, text: '35 sebzés és lassítás' },
  stone:  { name: 'Kőbőr', icon: '🪨', mana: 4, target: 'ally', tower: 1, price: 4, text: '+6 védelem 3 körig' },
  haste:  { name: 'Sietség', icon: '💨', mana: 3, target: 'ally', tower: 1, price: 4, text: '+3 gyorsaság 3 körig' },
  bless:  { name: 'Áldás', icon: '✨', mana: 5, target: 'ally', tower: 1, price: 6, text: 'mindig a legnagyobbat sebzi, 3 körig' },
  bolt:   { name: 'Villámcsapás', icon: '⚡', mana: 12, target: 'foe', tower: 2, price: 12, text: '130 sebzés egy ellenfélnek' },
  bind:   { name: 'Béklyó', icon: '⛓', mana: 8, target: 'all', tower: 2, price: 8, text: 'minden ellenfelet lelassít' },
  storm:  { name: 'Tűzvihar', icon: '🌋', mana: 15, target: 'all', tower: 2, price: 15, text: '35 sebzés minden ellenfélnek' },
  abx:    { name: 'Antibiotikum-eső', icon: '💊', mana: 10, target: 'all', tower: 0, text: 'baktériumok ellen: MSSA 80, MRSA 40, CRE 20 sebzés' },
  sleep:  { name: 'Altatás', icon: '💤', mana: 9, target: 'foe', tower: 0, text: 'egy ellenfél 2 körig kimarad' },
  revive: { name: 'Feltámasztás', icon: '🕊', mana: 14, target: 'ally', tower: 0, text: '250 életerő, az elesetteket is visszahozza' },
};
const knownSpells = who => [...Object.keys(SPELLS).filter(id => SPELLS[id].base), ...bought(who).filter(x => x.startsWith('varazs.')).map(x => x.slice(7))];
function buySpell(who, id) {
  const price = SPELLS[id].price;
  if (knownSpells(who).includes(id) || balance(who) < price) return false;
  record(who, `vet|${stamp(who)}|varazs.${id}|${uid()}`, price);
  return true;
}

// ---------- bájitalok (ár tizedtallérban) ----------
const POTION_KINDS = {
  hp:    { name: 'Életerő', color: '#e8364a', text: v => `${v} életerőt tölt vissza` },
  mana:  { name: 'Manna', color: '#3a8cf0', text: v => `${v} mannát tölt vissza` },
  str:   { name: 'Erő', color: '#f08a1c', text: v => `+${v} erő a csata végéig` },
  int:   { name: 'Intelligencia', color: '#9a4ce0', text: v => `+${v} intelligencia a csata végéig` },
  armor: { name: 'Páncél', color: '#8a9ab0', text: v => `+${v} páncélzat a csata végéig` },
};
const POTIONS = {};
for (const [kind, values, prices] of [
  ['hp', [10, 25, 50], [3, 6, 10]], ['mana', [5, 12, 25], [3, 5, 9]],
  ['str', [2, 4, 7], [4, 8, 13]], ['int', [2, 4, 7], [4, 8, 13]], ['armor', [3, 6, 10], [4, 8, 13]],
]) values.forEach((v, i) => { POTIONS[`bj_${kind}${i + 1}`] = { kind, size: i, value: v, price: prices[i], name: `${['Kis', 'Közepes', 'Nagy'][i]} ${POTION_KINDS[kind].name.toLowerCase()} bájital` }; });

// 18×18-as üvegcse: a méret a palack formáját, a fajta a folyadék színét adja
function paintPotion(g, id) {
  const p = POTIONS[id], c = POTION_KINDS[p.kind].color, r = [4, 5, 6][p.size], cy = 16 - r;
  box(g, 7, cy - r - 3, 4, 5, '#bfe4ff'); box(g, 7, cy - r - 4, 4, 2, '#a8743c'); box(g, 6, cy - r - 2, 6, 1, '#dff4ff');
  disc(g, 9, cy, r, '#bfe4ff'); disc(g, 9, cy, r - 1, c);
  box(g, 9 - r + 2, cy - r + 2, 2, 2, '#ffffff'); dot(g, 9 + 1, cy + 1, '#ffffff99'); dot(g, 9 - 1, cy + r - 2, '#ffffff66');
  for (let i = 0; i <= p.size; i++) dot(g, 15 - i * 2, 1, '#ffd766');   // erősség: 1–3 pötty
}
function potionIcon(id, size = 40) {
  const c = document.createElement('canvas'); c.width = c.height = 18; c.style.width = c.style.height = `${size}px`; c.className = 'itemicon';
  paintPotion(c.getContext('2d'), id);
  return c;
}

// ---------- szörnyek, a legyőzés sorrendjében ----------
const MONSTERS = [
  { id: 'mssa', wait: .8, name: 'MSSA', full: 'meticillin-szenzitív Staphylococcus aureus', hp: 6, atk: 4, xp: 10 },
  { id: 'mrsa', wait: .6, name: 'MRSA', full: 'meticillin-rezisztens Staphylococcus aureus', hp: 14, atk: 6, xp: 20 },
  { id: 'blast', wait: .4, shot: { color: '#9a5ad0', light: '#e0c0ff', kind: 'blob' }, name: 'Leukaemiás blastok', short: 'Blastok', full: 'éretlen, kóros fehérvérsejtek', hp: 24, atk: 9, xp: 35 },
  { id: 'covid', first: true, shot: { color: '#c8283a', light: '#ffb0b0', kind: 'virion' }, name: 'COVID-19 vírus', short: 'COVID-19', full: 'SARS-CoV-2', hp: 45, atk: 17, xp: 50 },
  { id: 'pancreas', first: true, name: 'Pancreasrák', short: 'Rák', full: 'a hasnyálmirigy daganata', hp: 80, atk: 26, xp: 80 },
  { id: 'cre', first: true, shot: { color: '#8ae84a', light: '#e8ffb0', kind: 'enzyme' }, name: 'CRE', full: 'karbapenem-rezisztens Enterobacterales – a végső ellenség', hp: 150, atk: 40, xp: 150 },
];
// egy szőlőfürt-szerű coccus: korong fénnyel, szemmel
function coccus(g, x, y, r, color, light, dark) { disc(g, x, y, r, dark); disc(g, x, y, r - 1, color); box(g, x - r + 3, y - r + 2, 3, 2, light); }
function eyes(g, x, y, gap, t, iris = '#c0182a') {
  const blink = t % 3.7 < .15;
  for (const s of [-1, 1]) {
    const ex = x + s * gap - 2;
    if (blink) box(g, ex, y + 2, 5, 1, '#1a0a10');
    else { box(g, ex, y, 5, 4, '#ffffff'); box(g, ex + 1 - s, y + 1, 3, 3, iris); dot(g, ex + 2 - s, y + 2, '#000000'); }
    line(g, x + s * (gap + 3), y - 4, x + s * (gap - 3), y - 1, '#1a0a10'); line(g, x + s * (gap + 3), y - 3, x + s * (gap - 3), y, '#1a0a10');
  }
}
function grin(g, x, y, w, open) {
  box(g, x - w, y, w * 2 + 1, 2 + open, '#2a0810');
  for (let i = -w + 1; i < w; i += 3) { box(g, x + i, y, 2, 2, '#fff3e0'); if (open) box(g, x + i + 1, y + open + 1, 1, 1, '#fff3e0'); }
}
// Staphylococcus: szőlőfürtben álló, egyforma méretű gömbök, az arc az elülsőn
function cluster(g, t, up, color, light, dark) {
  [[32, 22], [21, 31], [43, 31], [13, 45], [51, 45], [32, 35], [32, 48]].forEach(([x, y], i) => coccus(g, x, y + up + (i < 6 ? Math.round(Math.sin(t * 3 + i * 1.3)) : 0), 11, color, light, dark));
}
// a szörny a saját 64×76-os vásznán, a talpa (32, 74); act: 0..1 támadás közben
const MONSTER_ART = {
  mssa(g, t, act) {
    const up = Math.round(Math.sin(t * 3) * 1.5);
    for (const d of [-1, 1]) { line(g, 32 + d * 7, 58, 32 + d * 12, 73, '#8a6410'); box(g, 32 + d * 12 - 2, 72, 6, 2, '#8a6410'); }
    cluster(g, t, up, '#e8b42c', '#fff0a0', '#8a6410');
    eyes(g, 32, 41 + up, 6, t); grin(g, 32, 52 + up, 7, act > 0 ? 3 : 0);
  },
  mrsa(g, t, act) {
    const up = Math.round(Math.sin(t * 3.4) * 1.5);
    for (const d of [-1, 1]) { line(g, 32 + d * 7, 58, 32 + d * 12, 73, '#6e1020'); box(g, 32 + d * 12 - 2, 72, 6, 2, '#6e1020'); }
    cluster(g, t, up, '#c8303c', '#ff9a8a', '#6e1020');
    // páncélsisak és tüskék a felső gömbön, kis pajzs: a rezisztencia
    box(g, 22, 12 + up, 21, 5, '#6a6e82'); box(g, 24, 10 + up, 17, 2, '#aab0c4'); for (const x of [23, 31, 39]) { box(g, x, 5 + up, 3, 5, '#aab0c4'); dot(g, x + 1, 3 + up, '#e8ecf8'); }
    eyes(g, 32, 41 + up, 6, t, '#ffd23c'); grin(g, 32, 52 + up, 8, act > 0 ? 4 : 1);
    const y = 48 + up; for (let i = 0; i < 15; i++) { const w = i < 9 ? 7 : 7 - (i - 8); box(g, 10 - w, y + i, w * 2, 1, '#8a8ea0'); } box(g, 9, y + 2, 2, 10, '#c8303c'); box(g, 5, y + 5, 10, 2, '#c8303c');
  },
  blast(g, t, act) {
    const up = Math.round(Math.sin(t * 2) * 2);
    for (let a = 0; a < 24; a++) {   // hullámzó sejthártya
      const an = a / 24 * Math.PI * 2, r = 24 + Math.sin(t * 3 + a * 1.7) * 2.5;
      disc(g, Math.round(32 + Math.cos(an) * r * .82), Math.round(44 + up + Math.sin(an) * r * .82), 6, '#8a6ab0');
    }
    disc(g, 32, 44 + up, 23, '#d8c4f0'); disc(g, 33, 42 + up, 18, '#6a3a9a'); disc(g, 33, 42 + up, 16, '#7a48b0');
    for (const [x, y, r] of [[24, 33, 3], [43, 36, 3], [38, 54, 2]]) disc(g, x, y + up, r, '#4a2470');   // magvacskák
    eyes(g, 32, 37 + up, 7, t, '#7aff6a'); grin(g, 32, 50 + up, 7, act > 0 ? 5 : 1);
    for (const [x, y, k] of [[6, 66, 0], [57, 68, 2], [58, 14, 4]]) { const yy = y + Math.round(Math.sin(t * 2.5 + k) * 2); disc(g, x, yy, 5, '#d8c4f0'); disc(g, x, yy, 3, '#7a48b0'); dot(g, x - 1, yy, '#fff'); dot(g, x + 1, yy, '#fff'); }
  },
  covid(g, t, act) {
    const up = Math.round(Math.sin(t * 2.6) * 3), cy = 40 + up;
    for (let a = 0; a < 12; a++) {   // tüskefehérjék, lassan forognak
      const an = a / 12 * Math.PI * 2 + t * .5, x = 32 + Math.cos(an) * 26, y = cy + Math.sin(an) * 26;
      line(g, 32 + Math.cos(an) * 18, cy + Math.sin(an) * 18, x, y, '#c8ccd8'); disc(g, Math.round(x), Math.round(y), 4 + (act > 0 ? 1 : 0), '#c8283a'); dot(g, Math.round(x) - 1, Math.round(y) - 1, '#ff9a9a');
    }
    disc(g, 32, cy, 20, '#4a5066'); disc(g, 32, cy, 18, '#8a94a8'); disc(g, 27, cy - 6, 6, '#a8b0c4');
    for (const [x, y] of [[22, 8], [42, 6], [46, -8], [20, -7], [35, 14]]) disc(g, x, cy + y, 2, '#c85a3a');
    eyes(g, 32, cy - 7, 7, t); grin(g, 32, cy + 6, 8, act > 0 ? 5 : 1);
    for (let i = 0; i < 5; i++) { const p = (t * .6 + i / 5) % 1; dot(g, 32 + Math.round(Math.sin(i * 2.4) * 16), 66 + Math.round(p * 10), `rgba(200,220,255,${1 - p})`); }
  },
  pancreas(g, t, act) {
    const up = Math.round(Math.sin(t * 1.8));
    // hasnyálmirigy-forma: fej, test, farok, rajta göbös daganat
    for (const [x, y, r] of [[18, 52, 16], [32, 50, 14], [44, 45, 11], [54, 39, 8], [60, 34, 4]]) disc(g, x, y + up, r, '#7a4a20');
    for (const [x, y, r] of [[18, 52, 14], [32, 50, 12], [44, 45, 9], [54, 39, 6], [60, 34, 2]]) disc(g, x, y + up, r, '#d8a860');
    for (let i = 0; i < 22; i++) dot(g, 10 + (i * 17) % 46, 42 + (i * 11) % 22 + up, '#a8782c');
    const throb = Math.round(Math.sin(t * 4));
    for (const [x, y, r] of [[22, 32, 13], [34, 38, 9], [13, 42, 7], [30, 22, 7]]) { disc(g, x, y + up, r + throb, '#3a1030'); disc(g, x, y + up, r - 2 + throb, '#7a2458'); dot(g, x - 3, y - 3 + up, '#c8608a'); }
    for (const [x0, y0, x1, y1] of [[14, 56, 3, 72], [28, 58, 24, 74], [42, 52, 46, 73], [12, 34, 2, 20], [36, 26, 47, 12]]) { const w = Math.round(Math.sin(t * 2 + x1) * 3 + (act > 0 ? 4 : 0)); line(g, x0, y0 + up, x1 - w, y1, '#4a1438'); line(g, x0 + 1, y0 + up, x1 + 1 - w, y1, '#7a2458'); disc(g, x1 - w, y1, 2, '#3a1030'); }
    eyes(g, 24, 29 + up, 6, t, '#ffd23c'); grin(g, 24, 43 + up, 8, act > 0 ? 6 : 2);
  },
  cre(g, t, act) {
    const up = Math.round(Math.sin(t * 2.2) * 1.5);
    for (let s = -1; s <= 1; s += 2) for (let k = 0; k < 3; k++) {   // ostorok
      let px = 32 + s * 15, py = 28 + k * 14 + up;
      for (let i = 1; i <= 16; i++) { const x = 32 + s * (15 + i), y = 28 + k * 14 + up + Math.round(Math.sin(t * 6 + i * .6 + k) * (i / 4)) + Math.round(i * (k - 1) * .5); line(g, px, py, x, y, '#7ad86a'); px = x; py = y; }
    }
    // pálca alakú test
    for (let y = 14; y <= 70; y++) { const d = y < 30 ? 30 - y : y > 54 ? y - 54 : 0, w = Math.round(Math.sqrt(Math.max(0, 256 - d * d))) + 1; box(g, 32 - w, y + up, w * 2 + 1, 1, '#14361c'); if (w > 2) box(g, 32 - w + 2, y + up, w * 2 - 3, 1, '#2f7a3a'); }
    box(g, 20, 24 + up, 3, 34, '#62b05a'); for (const [x, y] of [[38, 62], [27, 66], [42, 24], [25, 20]]) disc(g, x, y + up, 2, '#1c5226');
    // vért és korona
    box(g, 17, 54 + up, 31, 10, '#4c5066'); box(g, 17, 54 + up, 31, 2, '#aab0c4'); box(g, 30, 56 + up, 5, 8, '#c8303c'); box(g, 28, 58 + up, 9, 3, '#c8303c');
    box(g, 22, 10 + up, 21, 6, '#ffd766'); for (const x of [22, 27, 32, 37, 42]) box(g, x - (x === 42 ? 1 : 0), x === 32 ? 1 + up : 5 + up, 2, x === 32 ? 9 : 5, '#ffd766'); dot(g, 32, 13 + up, '#e8495a'); dot(g, 26, 13 + up, '#4fb8ff'); dot(g, 38, 13 + up, '#4fb8ff');
    glow(g, 32, 34 + up, 18, '#ff3a3a', .25 + Math.sin(t * 5) * .1);
    eyes(g, 32, 29 + up, 7, t, '#ff2a2a'); grin(g, 32, 43 + up, 10, act > 0 ? 7 : 2);
  },
};
function monsterSprite(id, t, act = 0, into) {
  const c = into || document.createElement('canvas');
  if (!into) { c.width = 64; c.height = 76; }
  const g = c.getContext('2d'); g.clearRect(0, 0, 64, 76); MONSTER_ART[id](g, t, act);
  return c;
}

// ---------- harcmezők: fektetett kép, félig felülnézetben; fent keskeny látóhatár, alatta a talaj ----------
// W × FH méretű (a szélesség a kijelző arányához igazodik); a közepe szabad, a díszek a széleken állnak
const FH = 220, HORIZON = 46;
const oval = (g, x, y, rx, ry, c) => { for (let dy = -ry; dy <= ry; dy++) { const w = Math.round(rx * Math.sqrt(1 - (dy / (ry + .4)) ** 2)); box(g, x - w, y + dy, w * 2 + 1, 1, c); } };
const speckle = (g, rnd, W, colors, n) => { for (let i = 0; i < n; i++) box(g, rnd() * W, HORIZON + rnd() * (FH - HORIZON), 1 + rnd() * 2, 1, colors[Math.floor(rnd() * colors.length)]); };
const patches = (g, rnd, W, color, n) => { for (let i = 0; i < n; i++) oval(g, Math.round(rnd() * W), Math.round(HORIZON + 8 + rnd() * (FH - HORIZON - 8)), 10 + Math.round(rnd() * 26), 3 + Math.round(rnd() * 7), color); };
const hills = (g, rnd, W, base, amp, color) => { let h = base; for (let x = 0; x < W; x += 3) { h = Math.max(base - amp, Math.min(base + amp, h + (rnd() - .5) * 6)); box(g, x, h, 3, HORIZON + 4 - h, color); } };
const shade = (g, x, y, rx) => oval(g, x, y, rx, Math.max(2, Math.round(rx / 3)), 'rgba(0,0,0,.25)');
const pine = (g, x, y, h, c, snow) => { shade(g, x + 3, y, Math.round(h * .34)); box(g, x - 2, y - 5, 4, 5, '#3a2414'); for (let i = 0; i < h; i++) { const w = Math.round((i % 9 + i * .7) * .42); box(g, x - w, y - 4 - h + i, w * 2 + 1, 1, c); if (snow && i % 9 < 2) box(g, x - w, y - 4 - h + i, w * 2 + 1, 1, '#eef4ff'); } };
const rock = (g, x, y, r, c, top) => { shade(g, x + 2, y + 2, r + 2); oval(g, x, y - Math.round(r / 2), r, Math.round(r * .7), c); oval(g, x - 1, y - r, Math.round(r * .6), Math.round(r * .3), top); };
// díszek helye: a felső és alsó sávban, illetve a két szélen; hátulról előre rajzolva
function scatter(rnd, W, n) {
  return Array.from({ length: n }, (_, i) => {
    const side = i % 4;
    const x = side === 0 ? rnd() * 34 : side === 1 ? W - rnd() * 34 : rnd() * W;
    const y = side === 2 ? HORIZON + 6 + rnd() * 24 : side === 3 ? FH - rnd() * 14 : HORIZON + 10 + rnd() * (FH - HORIZON - 14);
    return [Math.round(x), Math.round(y)];
  }).sort((a, b) => a[1] - b[1]);
}
const FIELDS = {
  mocsar: { name: 'Mocsár',
    still(g, rnd, W) {
      box(g, 0, 0, W, HORIZON, '#22322e'); disc(g, W - 70, 16, 9, '#c8dca0'); hills(g, rnd, W, 32, 8, '#162420');
      box(g, 0, HORIZON, W, FH - HORIZON, '#3a4426'); patches(g, rnd, W, '#43502a', 30); patches(g, rnd, W, '#313a20', 22); speckle(g, rnd, W, ['#4c5a30', '#2a321c', '#62703a'], 900);
      for (const [x, y] of scatter(rnd, W, 14)) { const rx = 14 + Math.round(rnd() * 20); oval(g, x, y, rx + 2, Math.round(rx / 3) + 2, '#232c18'); oval(g, x, y, rx, Math.round(rx / 3), '#1e3a34'); box(g, x - rx / 2, y - 2, rx / 2, 1, '#4e8a72'); oval(g, x + rx / 3, y + 1, 4, 2, '#5a8a3c'); dot(g, x + rx / 3, y, '#e8a0c0'); }
      for (const [x, y] of scatter(rnd, W, 34)) for (let i = 0; i < 5; i++) { const top = y - 7 - rnd() * 8; line(g, x + i * 2, y, x + i * 2 + rnd() * 4 - 2, top, '#6a8a3c'); if (i === 2) box(g, x + i * 2 - 1, top - 3, 2, 4, '#6a4024'); }
      for (const [x, y] of scatter(rnd, W, 9)) { const h = 30 + Math.round(rnd() * 22); shade(g, x + 3, y, 9); box(g, x - 2, y - h, 5, h, '#141c14'); line(g, x, y - h * .7, x - 12, y - h, '#141c14'); line(g, x, y - h * .8, x + 13, y - h - 8, '#141c14'); line(g, x - 3, y, x - 8, y + 3, '#141c14'); line(g, x + 3, y, x + 9, y + 2, '#141c14'); }
    },
    live(g, t, W) {
      for (let i = 0; i < 14; i++) { const p = (t * .3 + i * .37) % 1; disc(g, (i * 97 + 20) % W, Math.round(HORIZON + 20 + (i * 53) % (FH - HORIZON - 30) - p * 5), p > .8 ? 2 : 1, 'rgba(138,216,176,.7)'); }
      for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(190,220,190,.09)'; g.fillRect((i * 91 + t * 6) % (W + 100) - 90, HORIZON - 6 + i * 29, 90, 7); }
      for (let i = 0; i < 16; i++) if (Math.sin(t * 2 + i * 1.9) > 0) dot(g, (i * 41) % W + Math.sin(t + i) * 5, 40 + (i * 23) % 150 + Math.cos(t * .8 + i) * 4, '#e8ff8a');
    } },
  havas: { name: 'Havas táj',
    still(g, rnd, W) {
      box(g, 0, 0, W, HORIZON, '#7a9ac4');
      for (let x = 30; x < W + 40; x += 70 + rnd() * 30) { const h = 26 + rnd() * 16; for (let i = 0; i < h; i++) box(g, x - i * 1.1, HORIZON - h + i, i * 2.2, 1, i < h * .36 ? '#f4f8ff' : '#6a7aa0'); }
      box(g, 0, HORIZON, W, FH - HORIZON, '#e4ecf8'); patches(g, rnd, W, '#eef4ff', 28); patches(g, rnd, W, '#d4e0f0', 20); speckle(g, rnd, W, ['#ffffff', '#c4d4e8', '#d4e0f0'], 700);
      for (const [x, y] of scatter(rnd, W, 4)) { oval(g, x, y, 30, 10, '#b8d0ec'); oval(g, x, y, 26, 8, '#9cc0e8'); line(g, x - 14, y + 2, x - 4, y - 3, '#e8f4ff'); line(g, x + 2, y + 4, x + 12, y - 1, '#e8f4ff'); }
      for (let i = 0; i < 12; i++) { const x = W * .3 + i * 13, y = FH - 30 + (i % 2) * 5 - i * 2; oval(g, Math.round(x), Math.round(y), 2, 1, '#b8c8e0'); }
      for (const [x, y] of scatter(rnd, W, 30)) rnd() < .72 ? pine(g, x, y, 22 + Math.round(rnd() * 22), '#1e4a3a', true) : rock(g, x, y, 5 + Math.round(rnd() * 4), '#8a94a8', '#ffffff');
    },
    live(g, t, W) { for (let i = 0; i < 130; i++) { const y = (t * (12 + i % 4 * 5) + i * 37) % FH, x = (i * 53 + Math.sin(t + i) * 6 + t * 4) % W; box(g, x, y, i % 7 ? 1 : 2, i % 7 ? 1 : 2, '#ffffff'); } } },
  sivatag: { name: 'Sivatag',
    still(g, rnd, W) {
      box(g, 0, 0, W, HORIZON, '#f0a45a'); box(g, 0, 24, W, HORIZON - 24, '#f8c87a'); disc(g, 60, 18, 10, '#ffffe0');
      for (const [px, h] of [[W * .68, 30], [W * .78, 20]]) for (let i = 0; i < h; i++) box(g, px - i, HORIZON - h + i, i * 2, 1, i % 5 ? '#c8904a' : '#a8743c');
      hills(g, rnd, W, 42, 4, '#d8a056');
      box(g, 0, HORIZON, W, FH - HORIZON, '#e4b468'); patches(g, rnd, W, '#eac078', 26); speckle(g, rnd, W, ['#f4cc84', '#c8944c', '#d8a45c'], 800);
      for (let y = HORIZON + 14; y < FH; y += 17) for (let x = rnd() * 40; x < W; x += 50 + rnd() * 40) { for (let i = 0; i < 26; i++) dot(g, x + i, y - Math.sin(i / 25 * Math.PI) * 4, '#c8944c'); }
      for (const [x, y] of scatter(rnd, W, 22)) {
        const kind = rnd();
        if (kind < .5) { const h = 18 + Math.round(rnd() * 22); shade(g, x + 4, y, 9); box(g, x - 3, y - h, 7, h, '#3a7a3a'); box(g, x - 10, y - h * .7, 4, 8, '#3a7a3a'); box(g, x - 10, y - h * .7 + 6, 8, 4, '#3a7a3a'); box(g, x + 7, y - h * .85, 4, 9, '#3a7a3a'); box(g, x + 3, y - h * .85 + 7, 8, 4, '#3a7a3a'); box(g, x - 1, y - h + 2, 1, h - 3, '#62a852'); }
        else if (kind < .85) rock(g, x, y, 5 + Math.round(rnd() * 7), '#a8743c', '#d8a860');
        else { shade(g, x, y + 2, 8); disc(g, x, y - 3, 4, '#f4ecd8'); box(g, x - 3, y, 7, 3, '#f4ecd8'); dot(g, x - 2, y - 3, '#3a2a20'); dot(g, x + 2, y - 3, '#3a2a20'); line(g, x + 8, y, x + 18, y + 3, '#f4ecd8'); }
      }
    },
    live(g, t, W) {
      for (let i = 0; i < 40; i++) box(g, (i * 71 + t * (30 + i % 3 * 14)) % (W + 20) - 10, HORIZON + (i * 17) % (FH - HORIZON), 3, 1, 'rgba(255,240,200,.55)');
      const x = (t * 18) % (W + 60) - 30, y = FH - 18 - Math.abs(Math.sin(t * 3)) * 8; for (let i = 0; i < 10; i++) line(g, x, y, x + Math.cos(i + t * 4) * 6, y + Math.sin(i + t * 4) * 6, '#8a6230');   // ördögszekér
    } },
  erdo: { name: 'Sűrű erdő',
    still(g, rnd, W) {
      box(g, 0, 0, W, HORIZON, '#0c1a14'); for (let x = 2; x < W; x += 9) pine(g, x + rnd() * 5, HORIZON + 2, 24 + rnd() * 18, '#123a26');
      box(g, 0, HORIZON, W, FH - HORIZON, '#2a4a24'); patches(g, rnd, W, '#33582a', 26); patches(g, rnd, W, '#223c1e', 22); patches(g, rnd, W, '#4a3a20', 6); speckle(g, rnd, W, ['#3c6a30', '#1c321a', '#5a8a3a', '#6e4a24'], 1100);
      for (const [x, y] of scatter(rnd, W, 46)) {
        const kind = rnd();
        if (kind < .4) pine(g, x, y, 28 + Math.round(rnd() * 26), '#17422a');
        else if (kind < .62) { shade(g, x + 4, y, 16); box(g, x - 3, y - 16, 7, 16, '#3a2414'); for (const [dx, dy, r] of [[-9, -22, 9], [9, -23, 9], [0, -31, 11], [0, -20, 10]]) disc(g, x + dx, y + dy, r, '#1c4a2a'); for (const [dx, dy] of [[-6, -30], [6, -26], [-10, -20], [2, -36]]) disc(g, x + dx, y + dy, 3, '#2a6436'); }
        else if (kind < .82) { oval(g, x, y - 3, 9, 5, '#2a6436'); oval(g, x - 3, y - 5, 4, 2, '#4a8a44'); dot(g, x + 3, y - 4, '#c8303c'); }
        else if (kind < .92) { box(g, x, y - 4, 2, 4, '#efe3c2'); box(g, x - 2, y - 6, 6, 3, '#c8303c'); dot(g, x, y - 6, '#fff'); }
        else { shade(g, x, y + 2, 16); box(g, x - 14, y - 6, 28, 7, '#4a2e18'); box(g, x - 14, y - 6, 28, 2, '#6e4a28'); oval(g, x + 14, y - 3, 2, 3, '#c8a06a'); }
      }
    },
    live(g, t, W) {
      for (let i = 0; i < 4; i++) { const x = W * (.2 + i * .2); g.fillStyle = `rgba(220,255,170,${.04 + .025 * Math.sin(t + i * 2)})`; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 16, 0); g.lineTo(x - 40, FH); g.lineTo(x - 72, FH); g.closePath(); g.fill(); }
      for (let i = 0; i < 18; i++) { const p = (t * .09 + i * .31) % 1; box(g, (i * 67 + Math.sin(t * 1.5 + i) * 10) % W, p * FH, 2, 2, i % 2 ? '#8ab84a' : '#c8a03c'); }
    } },
};

// ---------- a harc ajtaja a toronyban ----------
const SIGN = { H: ['1.1', '1.1', '111', '1.1', '1.1'], A: ['010', '101', '111', '101', '101'], R: ['110', '101', '110', '101', '101'], C: ['011', '100', '100', '100', '011'],
  V: ['101', '101', '101', '101', '010'], Á: ['010', '101', '111', '101', '101'], O: ['010', '101', '101', '101', '010'], S: ['011', '100', '010', '001', '110'] };
// ajtó az oldalfalon: a kép bal széléről időnként benyitnak (a szárny félig eltakarja a tüzet), majd teljesen becsukódik
function paintCityDoor(g, t) {
  const k = Math.min(1, Math.max(0, 2.2 - Math.abs((t % 8) - 4))), open = k * k * (3 - 2 * k);
  const W = Math.round(open * 21);
  const top = x => Math.round(184 - (W ? x / W : 0) * open * 9), bot = x => Math.round(251 + (W ? x / W : 0) * open * 13);
  const col = (x, a, b, c) => box(g, x, a, 1, b - a, c);
  if (W > 2) {
    for (let x = W; x < W + 4; x++) col(x, top(W) + 3, bot(W) - 2, `rgba(0,0,0,${.45 - (x - W) * .1})`);   // árnyék
    // ajtószárny deszkákból, vasalásokkal
    for (let x = 0; x <= W; x++) {
      const a = top(x), b = bot(x), h = b - a;
      col(x, a, b, x >= W - 1 ? '#3a1e0e' : x >= W - 2 ? '#a06a3c' : x % 5 === 4 ? '#3f2412' : '#74462a');
      dot(g, x, a, '#2a1408'); dot(g, x, b - 1, '#2a1408');
      for (const v of [.14, .82]) if (x < W - 2) box(g, x, a + Math.round(h * v), 1, 3, '#34303e');
    }
    // kilincs és a benyitó keze
    const y = Math.round((top(W) + bot(W)) / 2) + 5;
    if (W > 8) { disc(g, W - 5, y + 5, 1, '#ffd766'); box(g, W - 1, y - 6, 3, 7, '#2a1408'); for (const dy of [-5, -3, -1]) box(g, W - 1, y + dy, 2, 1, '#f2c29b'); }
  }
  // az ajtófélfa a kép szélén (csukva ennyi látszik, rései között halvány fény)
  box(g, 0, 181, 2, 73, '#8a829a'); box(g, 2, 184, 1, 68, W ? '#2a1408' : '#c8842c');
  // cégtábla a kandalló párkánya alatt, az ajtó fölött: nem takarja a tüzet
  box(g, 0, 145, 23, 11, '#2a1408'); box(g, 1, 146, 21, 9, '#e6d3a3');
  [...'VÁROS'].forEach((ch, i) => SIGN[ch].forEach((row, r) => [...row].forEach((bit, dx) => { if (bit === '1') dot(g, 2 + i * 4 + dx, 149 + r, '#8a1420'); })));
  dot(g, 7, 147, '#8a1420'); dot(g, 8, 146, '#8a1420');   // ékezet az Á-n
  // a beszűrődő fény a padlón
  if (W) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,190,90,${open * .18})`;
    g.beginPath(); g.moveTo(0, bot(0)); g.lineTo(W, bot(W)); g.lineTo(W + 5, TH); g.lineTo(0, TH); g.closePath(); g.fill(); g.restore(); }
}
function paintDoor(g) {
  const x = 90, top = 146;
  disc(g, x, top + 14, 17, '#6a6276'); box(g, x - 17, top + 14, 35, FLOOR - top - 14, '#6a6276');
  disc(g, x, top + 14, 14, '#2a1408'); disc(g, x, top + 14, 13, '#6b3f22'); box(g, x - 14, top + 14, 29, FLOOR - top - 14, '#2a1408'); box(g, x - 13, top + 14, 27, FLOOR - top - 14, '#6b3f22');
  for (const dx of [-8, -2, 4, 10]) box(g, x + dx, top + 4, 1, FLOOR - top - 4, '#3f2412');
  for (const y of [top + 16, FLOOR - 9]) { box(g, x - 13, y, 27, 3, '#3a3644'); for (const dx of [-11, -4, 3, 10]) dot(g, x + dx, y + 1, '#aaa6b8'); }
  disc(g, x + 8, top + 32, 2, '#ffd766'); dot(g, x + 8, top + 32, '#6b3f22');
  // felirat táblán
  box(g, x - 13, top - 13, 27, 11, '#2a1408'); box(g, x - 12, top - 12, 25, 9, '#e6d3a3');
  [...'HARC'].forEach((ch, i) => SIGN[ch].forEach((row, y) => [...row].forEach((bit, dx) => { if (bit === '1') dot(g, x - 10 + i * 5 + dx, top - 10 + y, '#8a1420'); })));
}

// a nagy HARC felirat: az UnifrakturCook Bold betű (SIL Open Font License) körvonalai, hogy ne kelljen külön betűfájl
const HARC_PATH = 'M39 -1220Q334 -1386 605 -1535Q834 -1432 1042 -1384L764 -1191Q700 -1205 644 -1234Q589 -1262 548 -1272Q506 -1282 474 -1282Q441 -1282 416 -1250Q390 -1218 390 -1191Q390 -1164 391 -1154L390 -881L755 -1110Q1000 -890 1210 -599Q1126 -355 1015 -128Q904 98 731 289Q655 372 586 372Q545 372 512 346Q479 321 454 298Q429 274 402 251Q681 183 791 -29Q867 -176 867 -322Q867 -387 848 -470Q829 -554 720 -725Q652 -833 560 -833Q505 -833 442 -795Q425 -785 390 -762L389 -461Q387 -421 410 -408Q432 -396 466 -384Q501 -372 558 -354Q616 -335 697 -334L477 -31Q215 -90 27 -186Q97 -456 97 -714Q97 -973 39 -1220ZM1928 -1226Q1826 -1252 1730 -1252Q1494 -1252 1300 -1092Q1301 -1102 1294 -1144Q1286 -1187 1288 -1197Q1551 -1413 1860 -1535Q2264 -1415 2603 -1205Q2581 -1169 2548 -1142Q2515 -1115 2493 -1080Q2486 -1061 2486 -1026V-972L2493 -436Q2496 -371 2517 -355L2618 -272L2442 -31L2213 -225Q2235 -382 2235 -636H1861Q1823 -282 1644 -36Q1466 210 1323 349Q1281 319 1247 299Q1363 178 1420 22Q1478 -134 1519 -308Q1560 -481 1560 -648Q1560 -814 1487 -960Q1730 -1081 1928 -1226ZM2231 -871Q2229 -990 2229 -1018Q2229 -1045 2230 -1080Q2131 -1150 2022 -1195Q1951 -1142 1914 -1074Q1877 -1005 1870 -871ZM2672 -220Q2947 -475 2947 -816Q2947 -1011 2853 -1244Q2792 -1270 2686 -1270Q2682 -1270 2678 -1270L3011 -1535Q3168 -1435 3220 -1277L3408 -1535Q3791 -1336 4025 -1216Q3756 -1074 3660 -1022Q3733 -857 3802 -692Q3872 -526 3955 -367Q3996 -287 4097 -267Q4011 -207 3924 -148Q3838 -90 3752 -31Q3568 -494 3342 -932Q3412 -977 3482 -1024Q3552 -1070 3623 -1116Q3490 -1192 3336 -1285L3241 -1155Q3242 -1139 3242 -1123Q3242 -831 2965 -391L3231 -301Q3254 -293 3292 -293Q3330 -293 3393 -310L3152 -31ZM5084 -1087Q4970 -1184 4852 -1222Q4845 -1128 4845 -985Q4845 -842 4876 -655L4560 -514Q4640 -431 4773 -389Q4846 -366 4930 -366Q5015 -366 5104 -381L4930 -15Q4639 -110 4470 -200Q4301 -289 4218 -410Q4134 -531 4117 -702Q4106 -809 4106 -922Q4106 -1034 4110 -1130L4932 -1535L5172 -1361ZM4572 -1212Q4407 -1133 4407 -922Q4407 -731 4501 -587Q4565 -629 4580 -754Q4586 -803 4586 -906Q4586 -1010 4572 -1212Z';
function harcWord() {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '-198 -1760 5595 2357'); svg.setAttribute('aria-hidden', 'true');
  for (const [fill, stroke, width] of [['#140a04', '#140a04', 409], ['#e2bd7e', '#e2bd7e', 184], ['#6e4220', 'none', 0]]) {
    const p = document.createElementNS(ns, 'path');
    for (const [k, v] of Object.entries({ d: HARC_PATH, fill, stroke, 'stroke-width': width, 'stroke-linejoin': 'round' })) p.setAttribute(k, v);
    svg.append(p);
  }
  return svg;
}

// ---------- a harc menete ----------
// a hős egy ütése: kardnál az erő, varázsbotnál az intelligencia adódik hozzá; botnál egy ütés 1 manna, manna nélkül csak a bot sebez
function heroBlow(f) {
  const bot = f.weapon?.type === 'bot', base = f.weapon?.dmg || 0;
  if (!bot) return base + f.str;
  if (f.mana < 1) return base;
  f.mana--; return base + f.int;
}
const monsterBlow = (f, m) => Math.max(1, m.atk - f.armor);
function drink(f, id) {
  const p = POTIONS[id];
  if (p.kind === 'hp') f.hp = Math.min(f.maxHp, f.hp + p.value);
  else if (p.kind === 'mana') f.mana = Math.min(f.maxMana, f.mana + p.value);
  else { const extra = Math.max(0, p.value - (f.boost[p.kind] || 0)); f.boost[p.kind] = Math.max(p.value, f.boost[p.kind] || 0); f[p.kind] += extra; }   // azonos fajtából a nagyobb számít
}
const BELT = 4;
function openBattle(who, kind) {
  const d = el('dialog', 'herosheet battle'), body = el('div'), test = isTest(who);
  d.style.borderImageSource = `url(${walletFrame()})`;
  let alive = true, chosen = null, belt = [];
  const button = (cls, text, on) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = on; return b; };
  d.append(body);
  d.onclose = () => { alive = false; d.remove(); };

  function choose() {
    const done = beaten(who), locked = !test && wonToday(who);
    const list = el('div', 'foes');
    MONSTERS.forEach((m, i) => {
      const open = test || i === 0 || done.has(MONSTERS[i - 1].id);
      const b = button('foe' + (chosen === m ? ' on' : ''), '', () => { chosen = m; choose(); });
      const info = el('span');
      info.append(el('strong', '', open ? m.name : '???'), el('small', '', open ? `életerő ${m.hp} · támadás ${m.atk}${m.shot ? ' · távolról lő' : ''} · ${m.xp} XP${done.has(m.id) ? ' · ✓ legyőzve' : ''}` : 'előbb győzd le az előzőt'));
      const pic = monsterSprite(m.id, 1); pic.className = 'foeart' + (open ? '' : ' hidden');
      b.append(pic, info); b.disabled = !open;
      list.append(b);
    });
    const have = Object.keys(POTIONS).filter(id => potionCount(who, id) > 0);
    const bag = el('div', 'loot');
    bag.append(...have.map(id => {
      const left = potionCount(who, id) - belt.filter(x => x === id).length;
      const b = button('loot-item', '', () => { belt.push(id); choose(); });
      b.append(potionIcon(id, 36), el('strong', '', `${left}×`), el('small', '', POTIONS[id].name));
      b.disabled = !left || belt.length >= BELT;
      return b;
    }));
    if (!have.length) bag.append(el('p', '', 'Nincs bájitalod. A Shopban vehetsz.'));
    const slots = el('div', 'belt');
    for (let i = 0; i < BELT; i++) {
      const b = button('slot', '', () => { belt.splice(i, 1); choose(); });
      if (belt[i]) { b.classList.add('full'); b.append(potionIcon(belt[i], 34)); b.title = `${POTIONS[belt[i]].name} – kivétel`; } else b.disabled = true;
      slots.append(b);
    }
    const go = button('primary', locked ? 'Mára megvolt a győzelmed' : chosen ? `Harc: ${chosen.name}` : 'Válassz ellenfelet', fight);
    go.disabled = locked || !chosen;
    const top = d.scrollTop;
    body.replaceChildren(el('h2', '', 'Harc'), el('p', 'heroname', test ? 'Próbaoktató: bármelyik ellenfél, korlátlanul.' : 'Naponta egy győzelem számít.'), list,
      el('h3', '', `Az öv (${belt.length}/${BELT} bájital)`), slots, bag, go, button('primary', 'Bezárás', () => d.close()));
    d.scrollTop = top;
  }

  function fight() {
    const m = chosen, { total, hero } = heroStats(who);
    const f = { hp: total.hp, maxHp: total.hp, mana: total.mana, maxMana: total.mana, str: total.str, int: total.int, armor: total.armor, weapon: ITEMS[hero.gear.fegyver], boost: {} };
    let foe = m.hp, carried = [...belt], over = false, paused = false, started = false;
    const field = Object.values(FIELDS)[Math.floor(Math.random() * 4)];
    // teljes képernyős, fektetett nézet: álló telefonon a kép elfordul, hogy a készüléket oldalra lehessen dönteni
    const stage = el('div', 'stage'), canvas = el('canvas', 'arena'), hud = el('div', 'hud');
    const long = Math.max(innerWidth, innerHeight), short = Math.min(innerWidth, innerHeight);
    const W = Math.round(FH * Math.max(1.5, Math.min(2.3, long / short)));
    canvas.width = W; canvas.height = FH;
    const log = el('p', 'battlelog', `${m.name} – ${m.full}`), tray = el('div', 'belt'), after = el('div', 'after'), top = el('div', 'controls');
    const bar = (label, cls) => { const b = el('div', 'xp ' + cls), fill = el('span'), text = el('b'); b.append(fill, text); b.set = (v, max) => { fill.style.width = `${Math.max(0, v / max * 100)}%`; text.textContent = `${label} ${Math.max(0, v)} / ${max}`; }; return b; };
    const myHp = bar('Életerő', 'hp'), myMana = bar('Manna', 'mana'), foeHp = bar(m.short || m.name, 'hp foehp');
    const mine = el('div', 'side'), theirs = el('div', 'side right'), power = el('small');
    mine.append(myHp, myMana, power); theirs.append(foeHp, el('small', '', `${field.name} · támadás ${m.atk}`));
    const update = () => {
      myHp.set(f.hp, f.maxHp); myMana.set(f.mana, f.maxMana); foeHp.set(foe, m.hp);
      const bot = f.weapon?.type === 'bot', dmg = (f.weapon?.dmg || 0) + (bot ? (f.mana ? f.int : 0) : f.str);
      power.textContent = `sebzés ${dmg} · páncélzat ${f.armor}`;
    };
    const drawTray = () => {
      tray.replaceChildren(...carried.map((id, i) => {
        const b = button('slot full', '', () => {
          if (over || !started) return;
          carried.splice(i, 1); drink(f, id); record(who, `ital|${id}|${uid()}`, 1);
          log.textContent = `${POTIONS[id].name}: ${POTION_KINDS[POTIONS[id].kind].text(POTIONS[id].value)}.`;
          aura = { at: clock, color: POTION_KINDS[POTIONS[id].kind].color }; update(); drawTray();
        });
        b.append(potionIcon(id, 30)); b.title = POTIONS[id].name; b.setAttribute('aria-label', `${POTIONS[id].name} megivása`);
        return b;
      }));
    };
    const pause = button('primary', 'Szünet', () => { paused = !paused; pause.textContent = paused ? 'Folytatás' : 'Szünet'; });
    top.append(pause, button('primary', 'Megfutamodás', () => d.close()));
    const head = el('div', 'bars'), foot = el('div', 'foot');
    head.append(mine, top, theirs); foot.append(log, tray, after); hud.append(head, foot);
    const begin = button('startfight', '', () => { started = true; next = clock + .5 + (turn % 2 ? m.wait || 0 : 0); begin.remove(); });
    begin.setAttribute('aria-label', 'HARC'); begin.append(harcWord());
    stage.append(canvas, hud, begin);
    d.classList.add('arenaview'); d.style.borderImageSource = 'none';
    body.replaceChildren(stage);
    d.scrollTop = 0;
    update(); drawTray();

    // rajz: a harcmező egyszer készül el, a mozgó részek és az alakok képkockánként
    const back = document.createElement('canvas'); back.width = W; back.height = FH;
    field.still(back.getContext('2d'), towerRandom(Math.floor(Math.random() * 9000) + 1), W);
    const g = canvas.getContext('2d');
    const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const mySprite = sheet(48, 72), foeSprite = sheet(64, 76);
    // az alakok helye a talajon (talppont); később több is elfér egymás mellett és mögött
    const HOME = { hero: { x: Math.round(W * .22), y: 142 }, foe: { x: Math.round(W * .78), y: 134 } };
    let clock = 0, last = null, turn = m.first ? 1 : 0, next = 1.2, act = null, fallen = 0, aura = null;
    const pops = [], sparks = [];
    const TURN = 1.7, HIT = .7;   // egy támadás hossza és a találat pillanata
    const start = () => {
      const side = turn++ % 2 === 0 ? 'hero' : 'foe', magic = side === 'hero' && f.weapon?.type === 'bot' && f.mana > 0;
      const ranged = magic || (side === 'foe' && !!m.shot);   // távolról: a helyén marad és lő
      act = { side, magic, ranged, at: clock, hit: false };
    };
    const land = () => {
      act.hit = true;
      const target = act.side === 'hero' ? 'foe' : 'hero', at = HOME[target];
      let dmg;
      if (act.side === 'hero') { dmg = heroBlow(f); foe -= dmg; log.textContent = `Eltaláltad: ${dmg} sebzés.`; }
      else { dmg = monsterBlow(f, m); f.hp -= dmg; log.textContent = `${m.name} támad: ${dmg} sebzés.`; }
      pops.push({ x: at.x, y: at.y - 70, text: `−${dmg}`, color: target === 'foe' ? '#ffd766' : '#ff6a6a', at: clock });
      const color = act.magic ? f.weapon.color : target === 'foe' ? '#ffffff' : m.shot?.color || '#ff8a6a';
      for (let i = 0; i < 12; i++) sparks.push({ x: at.x, y: at.y - 34, vx: Math.cos(i * .52) * (30 + i % 3 * 14), vy: Math.sin(i * .52) * (30 + i % 3 * 14), color, at: clock });
      update();
      if (foe <= 0 || f.hp <= 0) end(foe <= 0);
    };
    const end = win => {
      over = true; fallen = clock + .15; tray.replaceChildren();
      if (win) record(who, `harc|${iso(new Date())}|${m.id}|${uid()}`, m.xp);
      const level = heroStats(who).level, up = level > LEVELS.filter(x => hero.xp >= x).length;
      log.textContent = win ? `Győzelem! +${m.xp} XP${up ? ` · ${level}. szint! Oszd el a 2 pontodat a karakterlapon.` : ''}` : `Elestél. ${m.name} maradék életereje: ${foe}.`;
      log.classList.add(win ? 'win' : 'lose');
      belt = []; top.replaceChildren();
      const leave = () => { d.classList.remove('arenaview'); d.style.borderImageSource = `url(${walletFrame()})`; };
      after.replaceChildren(button('primary', 'Vissza az ellenfelekhez', () => { leave(); choose(); }), button('primary', 'Bezárás', () => d.close()));
    };
    // egy alak helyzete: közelharcban odaszalad, üt, visszasétál
    const pose = side => {
      const home = HOME[side], p = { x: home.x, y: home.y, hop: 0, strike: 0, hurt: 0 };
      if (!act) return p;
      const age = clock - act.at;
      if (act.side === side) {
        if (act.ranged) { p.strike = age < HIT ? Math.sin(age / HIT * Math.PI) : 0; p.hop = age < HIT ? p.strike * 4 : 0; return p; }
        const other = HOME[side === 'hero' ? 'foe' : 'hero'], near = other.x + (side === 'hero' ? -46 : 46);
        const go = age < .55 ? age / .55 : age < .9 ? 1 : Math.max(0, 1 - (age - .9) / .6), ease = go * go * (3 - 2 * go);
        p.x = home.x + (near - home.x) * ease; p.y = home.y + (other.y - home.y) * ease;
        p.hop = go > 0 && go < 1 ? Math.abs(Math.sin(age * 17)) * 5 : 0;
        p.strike = age > .55 && age < .9 ? Math.sin((age - .55) / .35 * Math.PI) : 0;
        p.x += (side === 'hero' ? 10 : -10) * p.strike;
      } else if (act.hit) {
        const since = age - (act.ranged ? HIT : .72);
        if (since >= 0 && since < .35) { p.hurt = 1 - since / .35; p.x += (side === 'hero' ? -8 : 8) * p.hurt; }
      }
      return p;
    };
    const shadow = (x, y, w) => { for (let dy = -4; dy <= 4; dy++) { const half = Math.sqrt(1 - (dy / 5) ** 2) * w; box(g, x - half, y + dy, half * 2, 1, 'rgba(0,0,0,.28)'); } };
    const unit = side => {
      const p = pose(side), mineSide = side === 'hero', win = over && foe <= 0, lost = over && !win;
      const gone = over ? Math.min(1, Math.max(0, clock - fallen) / .9) : 0, dies = mineSide ? lost : win;
      const sprite = mineSide ? mySprite : foeSprite, sw = sprite.width, sh = sprite.height, feet = mineSide ? 70 : 74;
      if (mineSide) { const c = sprite.getContext('2d'); c.clearRect(0, 0, sw, sh); drawWizard(c, kind, clock, hero.gear); }
      else monsterSprite(m.id, clock, p.strike, sprite);
      let hop = p.hop;
      if (mineSide && win) hop = Math.abs(Math.sin(clock * 6)) * 9 * (gone > 0 ? 1 : 0);   // örömugrás
      shadow(p.x, p.y, (mineSide ? 16 : 22) * (dies ? 1 - gone : 1) * (1 - hop / 40));
      g.save();
      g.translate(Math.round(p.x), Math.round(p.y - hop));
      if (p.hurt && Math.floor(clock * 22) % 2) g.globalAlpha = .4;
      if (dies && mineSide) { g.rotate(-Math.PI / 2 * gone); g.globalAlpha = 1 - gone * .35; }
      else if (dies) { g.scale(1 + gone * .6, Math.max(.04, 1 - gone)); g.globalAlpha = 1 - gone * .85; }
      else if (p.strike) g.rotate((mineSide ? 1 : -1) * p.strike * .16);
      else g.scale(1 + Math.sin(clock * 2.4 + (mineSide ? 0 : 2)) * .012, 1 - Math.sin(clock * 2.4 + (mineSide ? 0 : 2)) * .012);
      g.drawImage(sprite, -sw / 2, -feet);
      g.restore();
      return p;
    };
    const shot = (kind, x, y) => {
      const { color, light } = kind;
      glow(g, x, y, 15, color, .55);
      if (kind.kind === 'virion') { for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4 + clock * 9; line(g, x, y, x + Math.cos(an) * 9, y + Math.sin(an) * 9, '#c8ccd8'); box(g, x + Math.cos(an) * 9 - 1, y + Math.sin(an) * 9 - 1, 3, 3, color); } disc(g, Math.round(x), Math.round(y), 4, '#8a94a8'); }
      else if (kind.kind === 'enzyme') { const open = 2 + Math.round(Math.abs(Math.sin(clock * 16)) * 3); disc(g, Math.round(x), Math.round(y), 7, color); box(g, x - 8, y - open / 2, 8, open, '#14361c'); dot(g, x + 1, y - 4, '#14361c'); }   // karbapenemáz: harapós enzim
      else { disc(g, Math.round(x), Math.round(y), 6, color); disc(g, Math.round(x) - 1, Math.round(y) - 1, 3, light); }
      for (let i = 1; i < 6; i++) box(g, x + i * 8, y + Math.sin(i + clock * 18) * 4 + i, 3 - (i > 3), 3 - (i > 3), i % 2 ? color : light);
    };
    const frame = ms => {
      if (!alive || !canvas.isConnected) return;
      requestAnimationFrame(frame);
      const dt = last === null ? 0 : Math.min(.1, (ms - last) / 1000); last = ms;
      if (!paused) {
        clock += dt;
        if (started && !over && clock >= next) { next = clock + TURN + (turn % 2 ? m.wait || 0 : 0); start(); }   // az ellenfél köre előtti várakozás
        if (!over && act && !act.hit && clock - act.at >= (act.ranged ? HIT : .72)) land();
      }
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, W, FH); g.drawImage(back, 0, 0);
      const order = ['hero', 'foe'].sort((a, b) => pose(a).y - pose(b).y), where = {};
      for (const side of order) where[side] = unit(side);   // a hátrébb álló kerül előbb a képre
      field.live(g, clock, W);
      const age = act ? clock - act.at : 9;
      if (act?.magic && age < HIT) {   // a varázsbot lövedéke
        const k = age / HIT, x = HOME.hero.x + 20 + k * (HOME.foe.x - HOME.hero.x - 20), y = HOME.hero.y - 36 + k * (HOME.foe.y - HOME.hero.y) - Math.sin(k * Math.PI) * 22, c = f.weapon.color;
        glow(g, x, y, 18, c, .75); disc(g, Math.round(x), Math.round(y), 5, c); disc(g, Math.round(x), Math.round(y), 2, '#ffffff'); for (let i = 1; i < 7; i++) box(g, x - i * 7, y + Math.sin(i + clock * 20) * 4 + i, 2, 2, f.weapon.light);
      }
      if (act?.ranged && act.side === 'foe' && age < HIT) {   // az ellenfél lövedéke
        const k = age / HIT, x = HOME.foe.x - 24 + k * (HOME.hero.x - HOME.foe.x + 24), y = HOME.foe.y - 36 + k * (HOME.hero.y - HOME.foe.y) - Math.sin(k * Math.PI) * 18;
        shot(m.shot, x, y);
      }
      if (act && !act.ranged && age > .62 && age < .95) {   // suhintás íve
        const t2 = HOME[act.side === 'hero' ? 'foe' : 'hero'], dir = act.side === 'hero' ? 1 : -1, k = (age - .62) / .33;
        for (let a = -1.2; a < -1.2 + k * 2.6; a += .08) { const x = t2.x - dir * 8 + Math.cos(a) * 24 * dir, y = t2.y - 34 + Math.sin(a) * 24; box(g, x, y, 3, 2, '#ffffff'); box(g, x - dir * 3, y, 2, 2, '#fff3a0'); }
      }
      if (aura && clock - aura.at < 1.1) {   // a bájital csillogása a hős körül
        const k = (clock - aura.at) / 1.1, p = where.hero;
        for (let i = 0; i < 14; i++) { const x = p.x + Math.cos(i * 1.7 + clock * 3) * 20, y = p.y - ((i * 7 + k * 80) % 70); box(g, x, y, 3, 3, aura.color); dot(g, x + 1, y + 1, '#ffffff'); }
      }
      for (const s of sparks) { const a = clock - s.at; if (a >= 0 && a < .45) box(g, s.x + s.vx * a, s.y + s.vy * a + 60 * a * a, 3, 3, s.color); }
      g.font = 'bold 16px monospace'; g.textAlign = 'center';
      for (const p of pops) { const a = clock - p.at; if (a < 0 || a > 1.1) continue; g.fillStyle = '#14080c'; g.fillText(p.text, p.x + 1, p.y - a * 24 + 1); g.fillStyle = p.color; g.fillText(p.text, p.x, p.y - a * 24); }
    };
    requestAnimationFrame(frame);
  }

  document.body.append(d);
  choose();
  d.showModal(); d.scrollTop = 0;
}

// ---------- a bolt: rákérdezés, árucikk-lap, polcok ----------
const pixelButton = (cls, text, on) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = on; return b; };
// középkori pixeles rákérdezés; Oké → true, Vissza (vagy Esc, mellékoppintás) → false
function pixelAsk(title, lines, ok = 'Oké', icon = null) {
  return new Promise(done => {
    const d = el('dialog', 'herosheet ask'), row = el('div', 'askrow');
    d.style.borderImageSource = `url(${walletFrame()})`;
    let answer = false;
    row.append(pixelButton('pix back', 'Vissza', () => d.close()), pixelButton('pix ok', ok, () => { answer = true; d.close(); }));
    d.append(el('h2', '', title), ...(icon ? [icon] : []), ...lines.map(t => el('p', 'heroname', t)), row);
    d.onclose = () => { d.remove(); done(answer); };
    d.onclick = ev => { if (ev.target === d) d.close(); };
    document.body.append(d);
    d.showModal();
  });
}
// minden árucikk egy helyen: tárgy vagy bájital
// az Aréna-felszerelés egy része csak egy ellenfél legyőzése után vehető meg; a visszaadott név az ellenfélé, ha még zárva
function felszZar(who, id) {
  const k = FELSZ[id]?.kell;
  return !k || (typeof KARTYA_TAR !== 'undefined' && KARTYA_TAR.betolt(who).legyozott[k]) ? '' : FELSZ_ELLEN[k];
}
function wareInfo(who, id) {
  const p = POTIONS[id];
  if (p) return { name: p.name, icon: size => potionIcon(id, size), lines: [POTION_KINDS[p.kind].text(p.value)], price: p.price, sold: false, have: potionCount(who, id) };
  const it = ITEMS[id], sold = heroOf(who).owned.includes(id), slot = Object.entries(SLOTS).find(([s]) => slotKind(s) === it.slot)[1];
  const f = FELSZ[id];
  return { name: it.name, icon: size => itemIcon(id, size), price: Math.round(it.price * 10), sold, have: 0, zar: felszZar(who, id),
    lines: f ? [`${FELSZ_HELY[f.hely]}${it.two ? ' · kétkezes' : ''}`, f.szoveg]
      : [`${slot}${it.type === 'kard' ? ' · kard' : it.type === 'bot' ? ' · varázsbot' : ''}${it.two ? ' · kétkezes' : ''}`, ...itemText(it).split(', ')] };
}
// megvétel rákérdezéssel; igaz, ha megtörtént
async function purchase(who, id) {
  const w = wareInfo(who, id);
  if (w.sold || w.zar || balance(who) < w.price) return false;
  if (!await pixelAsk('Megveszed?', [w.name, `${thaler(w.price)} arany tallér`], 'Oké', w.icon(72))) return false;
  return buy(who, id, w.price);
}
// a polcról levett árucikk tulajdonságai
function openWare(who, id, onBuy) {
  const w = wareInfo(who, id), d = el('dialog', 'herosheet ask'), row = el('div', 'askrow'), poor = balance(who) < w.price;
  d.style.borderImageSource = `url(${walletFrame()})`;
  const stats = el('ul', 'props'); stats.append(...w.lines.map(t => el('li', '', t)));
  const take = pixelButton('pix ok', w.sold ? 'Megvan' : w.zar ? '🔒 Zárva' : 'Megveszem', async () => { d.close(); if (await purchase(who, id)) onBuy(); });
  take.disabled = w.sold || !!w.zar || poor;
  row.append(pixelButton('pix back', 'Vissza', () => d.close()), take);
  d.append(el('h2', '', w.name), w.icon(96), stats, el('p', 'price', `${thaler(w.price)} arany tallér`),
    el('p', 'heroname', `Pénztárcád: ${thaler(balance(who))}${w.have ? ` · nálad: ${w.have}` : ''}${poor && !w.sold && !w.zar ? ' · nincs rá elég' : ''}`), row);
  if (w.zar) row.before(el('p', 'heroname', `Előbb győzd le az arénában: ${w.zar}`));
  d.onclose = () => d.remove();
  d.onclick = ev => { if (ev.target === d) d.close(); };
  document.body.append(d);
  d.showModal();
}
// a polcok: [bal szél, jobb szél, a deszka teteje] a 180×580-as bolt rajzán
const SHELF_SPOTS = [[9, 62, 66], [119, 169, 73], [116, 172, 104], [10, 82, 109], [138, 174, 129], [92, 136, 147], [8, 172, 167],
  [14, 32, 227], [39, 57, 227], [64, 82, 227], [14, 32, 264], [39, 57, 264], [64, 82, 264], [100, 170, 224], [100, 170, 260],
  [8, 172, 320], [14, 70, 362], [10, 74, 394], [8, 76, 428], [94, 146, 366], [118, 170, 408], [8, 172, 462]];
// az összes árut véletlen sorrendben, egyenletesen szétosztva rakjuk fel
function stockShelves(ids, cards = []) {
  const goods = [...ids];
  for (let i = goods.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [goods[i], goods[j]] = [goods[j], goods[i]]; }
  const room = SHELF_SPOTS.map(([x0, x1]) => Math.max(1, Math.floor((x1 - x0 + 4) / 23.5))), count = room.map(() => 0);
  // a kártyalapok mindig a felrakott áruk közé kerülnek
  const places = room.reduce((a, b) => a + b, 0) - cards.length;
  for (const card of cards) goods.splice(Math.floor(Math.random() * Math.min(goods.length + 1, places)), 0, card);
  for (let left = Math.min(goods.length, room.reduce((a, b) => a + b, 0)), i = 0; left; i = (i + 1) % room.length) if (count[i] < room[i]) { count[i]++; left--; }
  const placed = [];
  SHELF_SPOTS.forEach(([x0, x1, y], i) => {
    const gap = (x1 - x0) / (count[i] || 1);
    for (let k = 0; k < count[i]; k++) placed.push({ id: goods[placed.length], x: Math.round(x0 + gap * (k + .5) - 11), y: y - 23 });
  });
  return placed;
}

// ---------- kártyadíszek: csak kinézet; akkor vehetők meg, ha már minden ellenfelet legyőzött ----------
const DISZEK = [
  { id: 'arany', fajta: 'lap', nev: 'Aranyfólia', ar: 6, leiras: 'Aranyló fénycsík söpör végig a lapjaidon.' },
  { id: 'csillag', fajta: 'lap', nev: 'Csillagpor', ar: 8, leiras: 'Apró csillagok villannak fel a lapjaidon.' },
  { id: 'holo', fajta: 'lap', nev: 'Szivárvány hologram', ar: 12, leiras: 'Színjátszó hologramréteg.' },
  { id: 'parazs', fajta: 'lap', nev: 'Lángoló keret', ar: 15, leiras: 'Izzó, lüktető keret a lapjaid körül.' },
  { id: 'smaragd', fajta: 'hat', nev: 'Smaragd hátlap', ar: 4, leiras: 'Zöld-arany hátlap a paklidnak.' },
  { id: 'ekg', fajta: 'hat', nev: 'Éjszakai ügyelet hátlap', ar: 6, leiras: 'Sötétkék hátlap zöld EKG-vonallal.' },
  { id: 'pecset', fajta: 'hat', nev: 'Aranypecsét hátlap', ar: 10, leiras: 'Bordó hátlap aranypecséttel.' }];
function paintDisz(x) {
  const c = document.createElement('canvas'); c.width = 16; c.height = 18; c.className = 'diszikon';
  const g = c.getContext('2d'), szin = { arany: ['#ffd766', '#8a5a10', '#fff3c4'], csillag: ['#7a52c4', '#2a1150', '#ffffff'], holo: ['#5fc8ff', '#5a3aa0', '#ff9ad8'], parazs: ['#ff7a1a', '#5a0a0a', '#ffd766'],
    smaragd: ['#c9a44c', '#0f5a42', '#6dffb0'], ekg: ['#f3d47a', '#101c48', '#68f898'], pecset: ['#f3d47a', '#6a1028', '#ffb42e'] }[x.id];
  box(g, 2, 1, 12, 16, '#1a0f2e'); box(g, 3, 2, 10, 14, szin[0]); box(g, 4, 3, 8, 12, szin[1]);
  if (x.id === 'arany') for (let i = 0; i < 8; i++) box(g, 11 - i, 3 + i, 1, 3, szin[2]);
  if (x.id === 'csillag') for (const [px, py] of [[5, 5], [10, 7], [6, 11], [9, 13]]) { box(g, px - 1, py, 3, 1, szin[2]); box(g, px, py - 1, 1, 3, szin[2]); }
  if (x.id === 'holo') ['#ff5f8f', '#ffd766', '#6dffb0', '#5fc8ff', '#c466ff'].forEach((f, i) => box(g, 4, 4 + i * 2, 8, 2, f));
  if (x.id === 'parazs') for (const [px, h] of [[4, 5], [6, 8], [8, 6], [10, 9]]) { box(g, px, 15 - h, 2, h, szin[0]); box(g, px, 15 - h / 2, 2, h / 2, szin[2]); }
  if (x.id === 'smaragd') { box(g, 7, 7, 2, 4, szin[2]); box(g, 6, 8, 4, 2, szin[2]); }
  if (x.id === 'ekg') { for (const [px, py, h] of [[4, 9, 1], [5, 9, 1], [6, 8, 1], [7, 5, 8], [8, 10, 3], [9, 9, 1], [10, 9, 1], [11, 9, 1]]) box(g, px, py, 1, h, szin[2]); }
  if (x.id === 'pecset') { box(g, 6, 7, 4, 4, szin[2]); box(g, 5, 8, 6, 2, szin[2]); box(g, 7, 8, 2, 2, szin[1]); }
  return c;
}
// az oktatói Shop díszei: amíg zárva van, minden kiszürkítve látszik
async function diszAllapot(who) {
  try { await Promise.all([loadCards(), cardSync(who)]); } catch { return null; }
  KARTYA_TAR.osszevet(who);
  const d = KARTYA_TAR.betolt(who), vert = KARTYA.ellenfelek.filter(e => d.legyozott[e.id]).length;
  d.disz ||= { veve: {}, lap: '', hat: '' };
  return { d, vert, ossz: KARTYA.ellenfelek.length, nyitva: vert === KARTYA.ellenfelek.length };
}
async function openDisz(who, onBuy) {
  const first = await diszAllapot(who);
  if (!first) return toast('A díszek most nem tölthetők be. Ellenőrizd az internetkapcsolatot.');
  if (document.querySelector('dialog.ask, dialog.herosheet')) return;
  const d = el('dialog', 'herosheet'), body = el('div'), { d: state, vert, ossz, nyitva } = first;
  d.style.borderImageSource = `url(${walletFrame()})`;
  d.append(body);
  d.onclose = () => d.remove();
  d.onclick = ev => { if (ev.target === d) d.close(); };
  const ware = x => {
    const id = 'disz.' + x.id, owned = bought(who).includes(id), worn = owned && state.disz[x.fajta] === x.id, poor = balance(who) < x.ar * 10;
    const b = el('button', 'loot-item' + (nyitva ? '' : ' zarva'));
    b.type = 'button';
    b.append(paintDisz(x), el('strong', '', x.nev), el('small', '', x.leiras),
      el('b', 'price' + (nyitva && poor && !owned ? ' poor' : ''), !nyitva ? `🔒 ${x.ar} tallér` : worn ? '✓ Viseled' : owned ? 'Felveszem' : `${x.ar} tallér`));
    b.disabled = !nyitva || (!owned && poor);
    b.onclick = () => {
      if (!owned) { if (!buy(who, id, x.ar * 10)) return; state.disz[x.fajta] = x.id; onBuy(); }
      else state.disz[x.fajta] = worn ? '' : x.id;
      KARTYA_TAR.ment(); draw();
    };
    return b;
  };
  const draw = () => {
    const top = d.scrollTop, grid = fajta => { const g = el('div', 'loot'); g.append(...DISZEK.filter(x => x.fajta === fajta).map(ware)); return g; };
    const close = el('button', 'primary', 'Bezárás'); close.type = 'button'; close.onclick = () => d.close();
    body.replaceChildren(el('h2', '', 'Kártyadíszek'),
      el('p', 'heroname', nyitva ? `Pénztárcád: ${thaler(balance(who))} arany tallér` : `🔒 Akkor nyílik meg, ha az arénában minden ellenfelet legyőztél (${vert}/${ossz}).`),
      el('h3', '', 'Lapdíszek'), grid('lap'), el('h3', '', 'Hátlapok'), grid('hat'), close);
    d.scrollTop = top;
  };
  document.body.append(d);
  draw();
  d.showModal(); d.scrollTop = 0;
}

// ---------- kártyalap a polcon: koppintásra tallérért pörgetés, három lapból egy választható ----------
const CARD_PRICE = 20, SHELF_CARDS = ['lap:0', 'lap:1', 'lap:2', 'lap:3', 'lap:4', 'lap:5', 'lap:6'];
function paintShelfCard(g, x, y) {
  box(g, x + 2, y + 1, 12, 16, '#1a0f2e'); box(g, x + 3, y + 2, 10, 14, '#ffd766'); box(g, x + 4, y + 3, 8, 12, '#4c2a8a');
  box(g, x + 4, y + 3, 8, 1, '#7a52c4'); box(g, x + 4, y + 3, 1, 12, '#6a44b0');
  for (let i = 0; i < 4; i++) { box(g, x + 7 - i, y + 5 + i, 2 + i * 2, 1, '#ffd766'); box(g, x + 7 - i, y + 12 - i, 2 + i * 2, 1, '#ffd766'); }
  box(g, x + 7, y + 8, 2, 2, '#c0303a'); dot(g, x + 5, y + 4, '#fff3c4');
}
function cardIcon(size) {
  const c = document.createElement('canvas'); c.width = 16; c.height = 18;
  paintShelfCard(c.getContext('2d'), 0, 0);
  Object.assign(c.style, { width: `${size}px`, height: `${size * 18 / 16}px`, imageRendering: 'pixelated' });
  return c;
}
// a másik eszközön szerzett lapokhoz előbb a pénztárat vezetjük össze; lassú vagy hiányzó netnél nem várunk sokat
const cardSync = who => who === TEST_STUDENT ? Promise.resolve() : Promise.race([syncWallet(who), new Promise(done => setTimeout(done, 3000))]);
async function openCardSpin(who, onBuy) {
  try { await Promise.all([loadCards(), cardSync(who)]); } catch { return toast('Az aréna most nem tölthető be. Ellenőrizd az internetkapcsolatot.'); }
  if (document.querySelector('dialog.ask, dialog.cards')) return;
  KARTYA_TAR.osszevet(who);
  const state = KARTYA_TAR.betolt(who);
  if (state.var) return openCardArena(who, { porget: true });   // már kifizetett vagy megnyert, még ki nem választott lap
  const missing = Object.values(KARTYA.lapok).filter(l => KARTYA.jar(l, who) && KARTYA.sorsolhato(l, state) && (state.gy[l.id] || 0) < KARTYA.maxPeldany(l.id)).length;
  const d = el('dialog', 'herosheet ask'), row = el('div', 'askrow'), poor = balance(who) < CARD_PRICE;
  d.style.borderImageSource = `url(${walletFrame()})`;
  const take = pixelButton('pix ok', 'Pörgetés', () => {
    d.close();
    if (!buy(who, 'lap', CARD_PRICE)) return;
    KARTYA_TAR.jutalom(who, 1); onBuy(); openCardArena(who, { porget: true });
  });
  take.disabled = poor || !missing;
  row.append(pixelButton('pix back', 'Vissza', () => d.close()), take);
  d.append(el('h2', '', 'Új kártyalap'), cardIcon(72), el('p', 'heroname', missing ? 'Három lapból egyet választhatsz.' : 'Minden lapot összegyűjtöttél!'),
    el('p', 'price', `${thaler(CARD_PRICE)} arany tallér`),
    el('p', 'heroname', `Pénztárcád: ${thaler(balance(who))}${poor && missing ? ' · nincs rá elég' : ''}`), row);
  d.onclose = () => d.remove();
  d.onclick = ev => { if (ev.target === d) d.close(); };
  document.body.append(d);
  d.showModal();
}
function openShop(who, tab, onBuy) {
  const d = el('dialog', 'herosheet'), body = el('div');
  d.style.borderImageSource = `url(${walletFrame()})`;
  const button = (cls, text, on) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = on; return b; };
  d.append(body);
  d.onclose = () => d.remove();
  d.onclick = ev => { if (ev.target === d) d.close(); };
  const ware = (icon, name, text, price, owned, onDone) => {
    const poor = balance(who) < price;
    const b = button('loot-item', '', async () => { if (await purchase(who, onDone)) { draw(); onBuy(); } });
    b.append(icon, el('strong', '', name), el('small', '', text), el('b', 'price' + (poor && !owned ? ' poor' : ''), owned === true ? 'Megvan' : `${thaler(price)} tallér`));
    if (typeof owned === 'number' && owned) b.append(el('small', 'why', `nálad: ${owned}`));
    b.disabled = owned === true || poor;
    return b;
  };
  const draw = () => {
    const top = d.scrollTop, parts = [el('h2', '', tab === 'potions' ? 'Bájitalok' : 'Felszerelés'), el('p', 'heroname', `Pénztárcád: ${thaler(balance(who))} arany tallér`)];
    const grid = list => { const g = el('div', 'loot'); g.append(...list); return g; };
    if (tab === 'potions') {
      for (const [kind, k] of Object.entries(POTION_KINDS)) parts.push(el('h3', '', k.name), grid(Object.entries(POTIONS).filter(([, p]) => p.kind === kind)
        .map(([id, p]) => ware(potionIcon(id), p.name, k.text(p.value), p.price, potionCount(who, id), id))));
    } else {
      const owned = new Set(heroOf(who).owned);
      parts.push(el('p', 'heroname', 'Ezek a tárgyak az Arénában is hatnak. Harc előtt a Harc menü „Felszerelés” gombjánál választhatsz közülük.'));
      for (const [hely, label] of [['fegyver', 'Fegyverek'], ['vedelem', 'Pajzsok és páncélok'], ['kiegeszito', 'Sisakok, kalapok, nyakékek']]) {
        const list = Object.keys(FELSZ).filter(id => FELSZ[id].hely === hely).sort((a, b) => FELSZ[a].ar - FELSZ[b].ar).map(id => {
          const it = ITEMS[id], zar = owned.has(id) ? '' : felszZar(who, id);
          const b = ware(itemIcon(id, 72), it.name, FELSZ[id].szoveg + (it.two ? ' · kétkezes' : ''), Math.round(it.price * 10), owned.has(id), id);
          if (zar) { b.classList.add('zarva'); b.disabled = true; b.append(el('small', 'why', `🔒 Győzd le: ${zar}`)); b.querySelector('.price').classList.remove('poor'); }
          return b;
        });
        const g = grid(list); g.classList.add('nagy');
        parts.push(el('h3', '', label), g);
      }
    }
    parts.push(button('primary', 'Bezárás', () => d.close()));
    body.replaceChildren(...parts);
    d.scrollTop = top;
  };
  document.body.append(d);
  draw();
  d.showModal(); d.scrollTop = 0;
  if (tab !== 'potions') diszAllapot(who).then(a => a && d.isConnected && draw());   // a zárak az aréna állásától függenek
}
function shopPage(who) {
  const scene = shopScene(), counter = el('div', 'shopbar'), purse = purseButton(who);
  const canvas = scene.querySelector('canvas'), frame = el('div', 'frame'), wares = el('canvas', 'wares');
  wares.width = TW * 3; wares.height = SHOP_H * 3;   // a nagyobb árucikkek élesek maradjanak
  canvas.replaceWith(frame); frame.append(canvas, wares);
  const placed = stockShelves(Object.keys(FELSZ), SHELF_CARDS), g = wares.getContext('2d');
  // a már megvett tárgy halványabb, zöld pipával
  const restock = () => {
    purse.update(); g.setTransform(3, 0, 0, 3, 0, 0); g.imageSmoothingEnabled = false; g.clearRect(0, 0, TW, SHOP_H);
    const owned = new Set(heroOf(who).owned);
    for (const { id, x, y } of placed) {
      if (id.startsWith('lap:')) { g.save(); g.translate(x, y); g.scale(4 / 3, 4 / 3); paintShelfCard(g, 0, 0); g.restore(); continue; }
      const icon = POTIONS[id] ? potionIcon(id) : itemIcon(id);
      g.globalAlpha = owned.has(id) ? .5 : FELSZ[id] && felszZar(who, id) ? .35 : 1; g.drawImage(icon, x, y, 24, 24); g.globalAlpha = 1;
      if (owned.has(id)) { line(g, x + 15, y + 18, x + 17, y + 20, '#7aff6a'); line(g, x + 17, y + 20, x + 22, y + 15, '#7aff6a'); }
    }
  };
  for (const { id, x, y } of placed) {
    const card = id.startsWith('lap:');
    const b = pixelButton('warehit', '', () => card ? openCardSpin(who, restock) : openWare(who, id, restock));
    b.setAttribute('aria-label', card ? 'Új kártyalap: pörgetés' : (POTIONS[id] || ITEMS[id]).name);
    if (card && !matchMedia('(prefers-reduced-motion: reduce)').matches)   // a lapok finoman felragyognak
      b.animate([{ boxShadow: '0 0 0 0 #ffd76600' }, { boxShadow: '0 0 8px 2px #ffd766aa' }, { boxShadow: '0 0 0 0 #ffd76600' }], { duration: 2400, iterations: Infinity, delay: -Math.random() * 2400 });
    Object.assign(b.style, { left: `${x / TW * 100}%`, top: `${y / SHOP_H * 100}%`, width: `${22 / TW * 100}%`, height: `${24 / SHOP_H * 100}%` });
    frame.append(b);
  }
  const open = (tab, label) => pixelButton('sign', label, () => openShop(who, tab, restock));
  const disz = pixelButton('sign zarva', 'Díszek 🔒', () => openDisz(who, restock));
  diszAllapot(who).then(a => { if (a) restock(); if (a?.nyitva) { disz.classList.remove('zarva'); disz.textContent = 'Díszek'; } });
  counter.append(purse, open('items', 'Felszerelés'), disz);
  scene.prepend(counter);
  restock();
  return scene;
}
