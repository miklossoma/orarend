// KÁRTYAJÁTÉK – ARÉNA (felület, gyűjtemény, pakli). A lapok: kartyak.js, a szabályok: kartya-motor.js.
'use strict';
const KARTYA_TAR = (() => {
  const KULCS = 'orarend.kartya';
  const mind = () => { try { return JSON.parse(localStorage.getItem(KULCS)) || {}; } catch { return {}; } };
  let memoria = null;   // ha a böngésző nem enged menteni, a munkamenet végéig megmarad
  function betolt(ki) {
    const d = (memoria ||= mind())[ki] ||= { gy: { ...KARTYA.kezdo }, pakli: { ...KARTYA.kezdo }, legyozott: {} };
    for (const id of Object.keys(d.pakli)) if (!KARTYA.lapok[id]) delete d.pakli[id];   // megszűnt lap
    return d;
  }
  const ment = () => { try { localStorage.setItem(KULCS, JSON.stringify(memoria)); } catch {} };
  const db = o => Object.values(o).reduce((a, b) => a + b, 0);
  const hianyzik = (d, l) => l && l.gyujtheto && (d.gy[l.id] || 0) < KARTYA.maxPeldany(l.id);
  // győzelem után n választás jár; a sorsolt hármas elmentődik, így kilépéssel nem lehet újrasorsolni
  function jutalom(ki, n) { const d = betolt(ki); d.var = { db: (d.var?.db || 0) + n, lapok: d.var?.lapok || null }; ment(); }
  // a választható (legfeljebb három) lap a még hiányzók közül; a ritkábbak ritkábban jönnek
  function sorsol(ki) {
    const d = betolt(ki), suly = { alap: 6, ritka: 3, epikus: 1.5, legendas: .7 };
    if (!d.var) return [];
    if (d.var.lapok?.length && d.var.lapok.every(id => hianyzik(d, KARTYA.lapok[id]))) return d.var.lapok;
    const hiany = Object.values(KARTYA.lapok).filter(l => hianyzik(d, l) && KARTYA.jar(l, ki) && KARTYA.sorsolhato(l, d)), harom = [];
    while (harom.length < 3 && hiany.length) {
      let r = Math.random() * hiany.reduce((a, l) => a + (suly[l.ritkasag] || 1), 0);
      let i = hiany.findIndex(l => (r -= suly[l.ritkasag] || 1) <= 0); if (i < 0) i = 0;
      harom.push(hiany.splice(i, 1)[0].id);
    }
    if (harom.length) d.var.lapok = harom; else delete d.var;
    ment(); return harom;
  }
  function valaszt(ki, id) {
    const d = betolt(ki);
    if (!d.var?.lapok?.includes(id)) return false;
    d.gy[id] = (d.gy[id] || 0) + 1; d.var.db--; d.var.lapok = null;
    if (szinkronos(ki)) record(ki, `lap|${id}|${uid()}`, 1);
    if (d.var.db <= 0) delete d.var;
    ment(); return true;
  }
  // Az oktatók lapjai és győzelmei a pénztár főkönyvébe is bekerülnek, így a többi eszközükre is átjutnak.
  // A pakli összeállítása eszközönként marad.
  const szinkronos = ki => ki !== TEST_STUDENT && typeof record === 'function';
  function osszevet(ki) {
    if (!szinkronos(ki)) return;
    const d = betolt(ki), held = walletState(ki).held, lapok = {}, gyoz = {};
    for (const k of Object.keys(held)) { const [fajta, id] = k.split('|'); if (fajta === 'lap') lapok[id] = (lapok[id] || 0) + 1; else if (fajta === 'gyoz') gyoz[id] = (gyoz[id] || 0) + 1; else if (fajta === 'kihivas') (d.kihivas ||= {})[id] = 1; }
    for (const id of Object.keys(d.kihivas || {})) if (!(`kihivas|${id}` in held)) record(ki, `kihivas|${id}`, 1);
    for (const l of Object.values(KARTYA.lapok).filter(l => l.gyujtheto)) {
      const alap = KARTYA.kezdo[l.id] || 0, van = lapok[l.id] || 0, uj = (d.gy[l.id] || 0) - alap - van;   // a még be nem jegyzett lapok
      for (let i = 1; i <= uj; i++) record(ki, `lap|${l.id}|regi${van + i}`, 1);
      const ossz = Math.min(KARTYA.maxPeldany(l.id), alap + van + Math.max(0, uj));
      if (ossz > (d.gy[l.id] || 0)) d.gy[l.id] = ossz;
    }
    for (const e of KARTYA.ellenfelek) {
      const itt = d.legyozott[e.id] || 0;
      for (let i = 1; i <= Math.min(itt, 2); i++) if (!(`gyoz|${e.id}|${i}` in held)) record(ki, `gyoz|${e.id}|${i}`, 1);
      if ((gyoz[e.id] || 0) > itt) d.legyozott[e.id] = gyoz[e.id];
    }
    ment();
  }
  const torol = ki => { delete (memoria ||= mind())[ki]; ment(); };
  const csere = (ki, d) => { (memoria ||= mind())[ki] = d; ment(); };
  return { betolt, ment, jutalom, sorsol, valaszt, db, torol, csere, osszevet };
})();

// ---------- PÁRBAJ: két játékos két készüléken ----------
// A motor ugyanabból a magból és lépéssorból ugyanazt a játékot adja, ezért a Firebase adatbázisba csak a szobakód,
// a két pakli (és felszerelés) meg a lépések kerülnek. Név és más személyes adat nem. Írni mindent csak egyszer lehet.
const PARBAJ = (() => {
  const BETUK = 'ABCDEFGHJKLMNPRSTUVZ';
  let alap = null;
  async function cim() {
    if (window.PARBAJ_DB) return window.PARBAJ_DB;   // próbához
    if (alap) return alap;
    let projekt;
    try { projekt = (await (await fetch('ertesites.json', { cache: 'no-cache' })).json()).firebase.projectId; } catch { throw new Error('Nincs internetkapcsolat, vagy hiányzik a Firebase beállítás.'); }
    let tiltott = false;
    for (const u of [`https://${projekt}-default-rtdb.europe-west1.firebasedatabase.app`, `https://${projekt}-default-rtdb.firebaseio.com`]) {
      try { const r = await fetch(u + '/szobak/PROBA.json'); if (r.ok) return alap = u; if (r.status === 401) tiltott = true; } catch {}
    }
    throw new Error(tiltott ? 'Az adatbázis szabályai még nincsenek beállítva.' : 'A párbaj adatbázisa nem érhető el. Ellenőrizd az internetet, vagy hogy a Firebase-ben be van-e kapcsolva.');
  }
  const ut = async p => `${await cim()}/szobak/${p}.json`;
  async function olvas(p) {
    const r = await fetch(await ut(p), { cache: 'no-store' });
    if (!r.ok) throw new Error('Az adatbázis nem engedi az olvasást.');
    return r.json();
  }
  // igaz, ha az érték a helyére került (most, vagy egy korábbi, elveszett válaszú próbálkozásnál)
  async function ir(p, ertek) {
    const r = await fetch(await ut(p), { method: 'PUT', body: JSON.stringify(ertek) });
    if (r.ok) return true;
    if (r.status === 401 || r.status === 403) return await olvas(p) === ertek;
    throw new Error('Az adatbázis nem válaszol.');
  }
  // a szoba figyelése: minden változásnál megkapjuk a teljes tartalmát
  function figyel(kod, valtozott, hiba) {
    let forras = null, szoba = {}, utolso = 0, vege = false;
    const beir = (path, data) => {
      const k = path.split('/').filter(Boolean);
      if (!k.length) { szoba = data || {}; return; }
      let o = szoba; for (const x of k.slice(0, -1)) o = o[x] ||= {};
      if (data === null) delete o[k.at(-1)]; else o[k.at(-1)] = data;
    };
    async function nyit() {
      forras?.close(); utolso = Date.now();
      let cimr; try { cimr = await ut(kod); } catch (e) { return hiba(e.message); }
      if (vege) return;
      forras?.close();
      forras = new EventSource(cimr);
      const jott = patch => e => {
        utolso = Date.now();
        const { path, data } = JSON.parse(e.data);
        if (patch) for (const k of Object.keys(data)) beir(path + '/' + k, data[k]); else beir(path, data);
        valtozott(szoba);
      };
      forras.addEventListener('put', jott(false)); forras.addEventListener('patch', jott(true));
      forras.addEventListener('keep-alive', () => { utolso = Date.now(); });
      forras.addEventListener('cancel', () => hiba('Az adatbázis szabályai nem engedik a párbajt.'));
    }
    // a telefon a háttérben elaltathatja a kapcsolatot: ha sokáig csend van, vagy visszatérünk, újranyitjuk
    const ebred = () => { if (!document.hidden && Date.now() - utolso > 5000) nyit(); };
    const orzo = setInterval(() => { if (!document.hidden && Date.now() - utolso > 70000) nyit(); }, 15000);
    document.addEventListener('visibilitychange', ebred);
    nyit();
    return () => { vege = true; forras?.close(); clearInterval(orzo); document.removeEventListener('visibilitychange', ebred); };
  }
  const HOSSZ = 6;
  const ujKod = () => Array.from(crypto.getRandomValues(new Uint32Array(HOSSZ)), n => BETUK[n % BETUK.length]).join('');
  // egy érték a szerver órájának időbélyegével együtt, egyszerre (host, vendeg vagy egy lépés)
  async function tesz(kod, mezo, kulcs, ertek) {
    const r = await fetch(await ut(kod), { method: 'PATCH', body: JSON.stringify({ [mezo]: ertek, ['ido/' + kulcs]: { '.sv': 'timestamp' } }) });
    if (r.ok) return true;
    if (r.status === 401 || r.status === 403) return await olvas(kod + '/' + mezo) === ertek;
    throw new Error('Az adatbázis nem válaszol.');
  }
  // 30 napnál régebbi szoba törlése (a szabályok korábban nem engedik)
  const torol = async kod => (await fetch(await ut(kod), { method: 'DELETE' })).ok;
  const RAHAGY = 120000;   // ennyi türelmet adunk a határidőn túl, mert a készülékek órája eltérhet
  // lejárt-e a kör: 'kezdet' óta 'ora' órán belül kellett lépni
  const lejart = (kezdet, mikor, ora) => !!(ora && kezdet && mikor - kezdet > ora * 3600e3);
  // a két készüléken azonos lapoknak és szabályoknak kell lenniük
  function verzio() {
    const s = JSON.stringify([1, KARTYA.szabaly, Object.entries(KARTYA.lapok).map(([id, l]) => [id, l.tipus, l.ar, l.t, l.e, l.kulcs, l.hatas, l.cel]),
      Object.entries(FELSZ).map(([id, f]) => [id, { ...f, szoveg: 0, ar: 0, kell: 0 }])]);
    let h = 0; for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0;
    return h;
  }
  // a lépés a másik játékos szemszögéből: a két hős helyet cserél
  const tukor = m => m.cel?.hos !== undefined ? { ...m, cel: { hos: 1 - m.cel.hos } } : m;
  function tukorAllas(a) { a.j.reverse(); a.soron = 1 - a.soron; if (a.gyoztes === 0 || a.gyoztes === 1) a.gyoztes = 1 - a.gyoztes; return a; }
  return { BETUK, HOSSZ, RAHAGY, olvas, ir, tesz, torol, lejart, figyel, ujKod, verzio, tukor, tukorAllas };
})();

function kartyaArena(helyE, ki, kilep, opt) {
  const host = document.createElement('div'); helyE.replaceChildren(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
:host{position:absolute;inset:0;display:block;container:arena/size;font:14px/1.25 system-ui,sans-serif;color:#f4ecd8;-webkit-user-select:none;user-select:none;touch-action:manipulation}
*{box-sizing:border-box;margin:0;padding:0}
button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}
.kep{image-rendering:pixelated;position:absolute;top:0;bottom:0;left:var(--nt,0px);right:var(--nb,0px);display:flex;flex-direction:column;background:#171228 center/cover;overflow:hidden}
.fej{display:flex;align-items:center;gap:8px;padding:calc(8px + var(--pt,env(safe-area-inset-top,0px))) 10px 6px}
.fej h2{flex:1;font-size:17px;text-align:center;text-shadow:0 2px 3px #000}.jobbak{display:flex;gap:6px;min-width:80px;justify-content:flex-end}
.g{background:#3b2a58;border:2px solid #c9a44c;border-radius:10px;padding:7px 12px;font-weight:700;box-shadow:0 2px 4px #0007}
.g:disabled{opacity:.45;cursor:default}
.g.f{background:#8a5a14}
.gorget{flex:1;overflow:auto;padding:6px 12px calc(16px + var(--pb,env(safe-area-inset-bottom,0px)))}
.penz{min-width:80px;text-align:right;color:#ffd98a;font-size:18px}
.lista{display:flex;flex-direction:column;gap:8px;max-width:520px;margin:0 auto}
.ell{display:flex;align-items:center;gap:12px;text-align:left;padding:8px 12px}
.ell img{width:52px;height:52px;object-fit:contain;image-rendering:pixelated}
.ell small{display:block;font-weight:400;opacity:.8}
/* lap */
.lap{position:relative;container-type:size;aspect-ratio:5/7;border-radius:8px;background:linear-gradient(#4a3b6b,#261c3d);border:2px solid #b9b3c9;box-shadow:0 2px 5px #0009;flex:none;text-align:center}
.disz{position:absolute;inset:0;border-radius:7px;pointer-events:none;z-index:2;overflow:hidden}
.disz::before,.disz::after{content:"";position:absolute;inset:0}
.d-arany{box-shadow:inset 0 0 0 2px #ffd766,inset 0 0 12px #ffb42e99}
.d-arany::before{background:linear-gradient(115deg,#0000 38%,#ffe79a99 48%,#fffbe8cc 50%,#ffe79a99 52%,#0000 62%) 0 0/300% 100%;animation:dfeny 2.8s linear infinite}
.d-csillag::before,.d-csillag::after{background:radial-gradient(circle at 18% 16%,#fff 0 1.5px,#ffe79a88 2.5px,#0000 5px),radial-gradient(circle at 82% 30%,#fff 0 1px,#a8f0ff88 2px,#0000 4px),radial-gradient(circle at 26% 52%,#fff 0 1px,#ff9ad888 2px,#0000 4px),radial-gradient(circle at 74% 58%,#fff 0 1.5px,#ffe79a88 2.5px,#0000 5px),radial-gradient(circle at 55% 9%,#fff 0 1px,#0000 3px);animation:dvillan 1.6s ease-in-out infinite}
.d-csillag::after{transform:scale(-1,1);animation-delay:.8s}
.d-holo::before{background:linear-gradient(125deg,#ff5f8f30,#ffd76630,#6dffb030,#5fc8ff30,#c466ff30,#ff5f8f30) 0 0/300% 300%;mix-blend-mode:screen;animation:dholo 4s linear infinite}
.d-parazs{animation:dparazs 1.4s ease-in-out infinite alternate}
.d-parazs::before{background:linear-gradient(0deg,#ff5a1a66,#0000 24%)}
@keyframes dfeny{from{background-position:120% 0}to{background-position:-20% 0}}
@keyframes dvillan{0%,100%{opacity:.15}50%{opacity:1}}
@keyframes dholo{from{background-position:0 0}to{background-position:300% 300%}}
@keyframes dparazs{from{box-shadow:inset 0 0 0 2px #ff7a1a,inset 0 0 8px #ff5a1a}to{box-shadow:inset 0 0 0 2px #ffd766,inset 0 0 20px #ff2a1a}}
@media (prefers-reduced-motion:reduce){.disz,.disz::before,.disz::after{animation:none!important}}
.diszelem.zarva>.lap,.diszelem.zarva>.hatlap{filter:grayscale(1) brightness(.7)}
.diszelem{display:flex;flex-direction:column;align-items:center;gap:5px;text-align:center}.diszelem .lap{width:100%;max-width:120px}.diszelem .hatlap{max-width:90px}.diszelem small{opacity:.8;font-size:12px}
.hat-smaragd #sp .hatlap,.hat-smaragd .sorsolas .hatlap,.hatlap.minta-smaragd{background:radial-gradient(circle,#ffe79a 0 12%,#c9a44c 13% 17%,#0000 18%),repeating-linear-gradient(45deg,#ffffff1c 0 3px,#0000 3px 8px),linear-gradient(#1f8a62,#06332a)}
.hat-ekg #sp .hatlap,.hat-ekg .sorsolas .hatlap,.hatlap.minta-ekg{background:url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20viewBox%3D%270%200%2050%2070%27%20preserveAspectRatio%3D%27none%27%3E%3Cpath%20d%3D%27M0%2036H14L18%2031L21%2036H23L27%2016L31%2052L34%2036H37L41%2030L45%2036H50%27%20fill%3D%27none%27%20stroke%3D%27%2368f898%27%20stroke-width%3D%272%27%20stroke-linejoin%3D%27round%27/%3E%3C/svg%3E") 0 0/100% 100% no-repeat,repeating-linear-gradient(0deg,#ffffff0d 0 1px,#0000 1px 9px),linear-gradient(#1c2c64,#080c26)}
.hat-pecset #sp .hatlap,.hat-pecset .sorsolas .hatlap,.hatlap.minta-pecset{background:radial-gradient(circle,#8a2438 0 9%,#ffe79a 10% 16%,#c9882a 17% 25%,#ffd766 26% 28%,#0000 29%),repeating-conic-gradient(#ffd76633 0 8deg,#0000 8deg 22deg),linear-gradient(#8a1c38,#3a0818)}
.ell.zarva{filter:grayscale(1)}
.lap.ritka{border-color:#4aa3ff}.lap.epikus{border-color:#c466ff}.lap.legendas{border-color:#ffb42e}
.lap .mk{position:absolute;left:6%;right:6%;top:6%;height:56%;display:flex;align-items:center;justify-content:center;font-size:36cqw;background:radial-gradient(#8f7fb8,#3a2d59);border-radius:6px}
.lap .mk img{width:100%;height:100%;object-fit:contain;image-rendering:pixelated}
.lap .nv{position:absolute;left:1px;right:1px;top:63%;font-size:12cqw;font-weight:700;line-height:1.35;overflow:hidden;max-height:22%;padding-top:1px}
.lap .lr{position:absolute;left:5%;right:5%;top:83%;font-size:8cqw;opacity:.85}
.gomb{position:absolute;display:flex;align-items:center;justify-content:center;width:27cqw;height:27cqw;border-radius:50%;font-weight:800;font-size:17cqw;border:1px solid #0008;text-shadow:0 1px 2px #000}
.gomb.ar{left:-3%;top:-3%;background:#2668d9}
.gomb.t{left:-3%;bottom:-2%;background:#b06a12}
.gomb.e{right:-3%;bottom:-2%;background:#a82a2a}
.gomb.e.serult{color:#ffb0a0}
.jel{position:absolute;right:2%;top:1%;font-size:14cqw;line-height:1.1;display:flex;flex-direction:column}
/* keretek ritkaság szerint (oszlopos ívek) */
.lap.keretes{border-width:1px}
.lap.keretes::after{content:"";position:absolute;inset:0;background:0 0/100% 100% no-repeat;border-radius:7px;pointer-events:none;z-index:1}
.lap.keretes .nv{left:10%;right:10%;font-size:11cqw;z-index:2}
.lap.keretes .mk{align-items:flex-end}.lap.keretes .mk img{width:78%;height:82%}.lap.keretes .lr{z-index:2}.lap .gomb,.lap .jel{z-index:3}
.lap.keretes.alap::after{background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20140%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M0%200H100V14H0Z%22%20fill%3D%22%233a2d59%22/%3E%3Cpath%20d%3D%22M2%2010L50%201L98%2010Z%22%20fill%3D%22%23b9b3c9%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.8%22/%3E%3Cpath%20d%3D%22M1%2010H99V15H1Z%22%20fill%3D%22%23b9b3c9%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%2212%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2217%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2222%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2227%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2232%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2237%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2242%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2247%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2252%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2257%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2262%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2267%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2272%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2277%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2282%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%2287%22%20y%3D%2215%22%20width%3D%222.5%22%20height%3D%222%22%20fill%3D%22%23b9b3c9%22/%3E%3Crect%20x%3D%221.8%22%20y%3D%2222%22%20width%3D%227%22%20height%3D%22106%22%20fill%3D%22%23b9b3c9%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.8%22/%3E%3Cpath%20d%3D%22M4.2%2026V124M6.6%2026V124%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.6%22%20opacity%3D%22.7%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%2219%22%20width%3D%2210.2%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%23b9b3c9%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%2222%22%20width%3D%228.6%22%20height%3D%222.5%22%20rx%3D%221%22%20fill%3D%22%23b9b3c9%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%22126%22%20width%3D%228.6%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%23b9b3c9%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%22129%22%20width%3D%2210.2%22%20height%3D%224%22%20rx%3D%221%22%20fill%3D%22%23b9b3c9%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.8%22/%3E%3Cg%20transform%3D%22matrix%28-1%200%200%201%20100%200%29%22%3E%3Crect%20x%3D%221.8%22%20y%3D%2222%22%20width%3D%227%22%20height%3D%22106%22%20fill%3D%22%23b9b3c9%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.8%22/%3E%3Cpath%20d%3D%22M4.2%2026V124M6.6%2026V124%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.6%22%20opacity%3D%22.7%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%2219%22%20width%3D%2210.2%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%23b9b3c9%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%2222%22%20width%3D%228.6%22%20height%3D%222.5%22%20rx%3D%221%22%20fill%3D%22%23b9b3c9%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%22126%22%20width%3D%228.6%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%23b9b3c9%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%22129%22%20width%3D%2210.2%22%20height%3D%224%22%20rx%3D%221%22%20fill%3D%22%23b9b3c9%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.8%22/%3E%3C/g%3E%3Cpath%20d%3D%22M1%20134H99V139H1Z%22%20fill%3D%22%23b9b3c9%22%20stroke%3D%22%235d5770%22%20stroke-width%3D%22.8%22/%3E%3C/svg%3E")}
.lap.keretes.ritka::after{background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20140%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M0%200H100V34H91C91%202%209%202%209%2034H0Z%22%20fill%3D%22%2317345e%22/%3E%3Cpath%20d%3D%22M1%2036C1%20-8%2099%20-8%2099%2036H91C91%203%209%203%209%2036Z%22%20fill%3D%22%234aa3ff%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.9%22/%3E%3Cpath%20d%3D%22M5%2036C5%20-2%2095%20-2%2095%2036%22%20fill%3D%22none%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.8%22/%3E%3Cpath%20d%3D%22M45%201H55L53%2013H47Z%22%20fill%3D%22%23cfe6ff%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.8%22%20y%3D%2238%22%20width%3D%227%22%20height%3D%2290%22%20fill%3D%22%234aa3ff%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.8%22/%3E%3Cpath%20d%3D%22M4.2%2042V124M6.6%2042V124%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.6%22%20opacity%3D%22.7%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%2235%22%20width%3D%2210.2%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%234aa3ff%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%2238%22%20width%3D%228.6%22%20height%3D%222.5%22%20rx%3D%221%22%20fill%3D%22%234aa3ff%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%22126%22%20width%3D%228.6%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%234aa3ff%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%22129%22%20width%3D%2210.2%22%20height%3D%224%22%20rx%3D%221%22%20fill%3D%22%234aa3ff%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.8%22/%3E%3Cg%20transform%3D%22matrix%28-1%200%200%201%20100%200%29%22%3E%3Crect%20x%3D%221.8%22%20y%3D%2238%22%20width%3D%227%22%20height%3D%2290%22%20fill%3D%22%234aa3ff%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.8%22/%3E%3Cpath%20d%3D%22M4.2%2042V124M6.6%2042V124%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.6%22%20opacity%3D%22.7%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%2235%22%20width%3D%2210.2%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%234aa3ff%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%2238%22%20width%3D%228.6%22%20height%3D%222.5%22%20rx%3D%221%22%20fill%3D%22%234aa3ff%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%22126%22%20width%3D%228.6%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%234aa3ff%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%22129%22%20width%3D%2210.2%22%20height%3D%224%22%20rx%3D%221%22%20fill%3D%22%234aa3ff%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.8%22/%3E%3C/g%3E%3Cpath%20d%3D%22M1%20134H99V139H1Z%22%20fill%3D%22%234aa3ff%22%20stroke%3D%22%231d4f8f%22%20stroke-width%3D%22.8%22/%3E%3C/svg%3E")}
.lap.keretes.epikus::after{background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20140%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M0%200H100V38H91C91%2020%2072%2011%2050%206C28%2011%209%2020%209%2038H0Z%22%20fill%3D%22%233d1a5c%22/%3E%3Cpath%20d%3D%22M1%2040C1%2018%2024%207%2050%200C76%207%2099%2018%2099%2040H91C91%2022%2072%2013%2050%208C28%2013%209%2022%209%2040Z%22%20fill%3D%22%23c466ff%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.9%22/%3E%3Cpath%20d%3D%22M5%2040C5%2020%2026%2010%2050%204C74%2010%2095%2020%2095%2040%22%20fill%3D%22none%22%20stroke%3D%22%23ecd2ff%22%20stroke-width%3D%22.8%22/%3E%3Ccircle%20cx%3D%2250%22%20cy%3D%224%22%20r%3D%223%22%20fill%3D%22%23ecd2ff%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.8%22%20y%3D%2242%22%20width%3D%227%22%20height%3D%2286%22%20fill%3D%22%23c466ff%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.8%22/%3E%3Cpath%20d%3D%22M4.2%2046V124M6.6%2046V124%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.6%22%20opacity%3D%22.7%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%2239%22%20width%3D%2210.2%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%23c466ff%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%2242%22%20width%3D%228.6%22%20height%3D%222.5%22%20rx%3D%221%22%20fill%3D%22%23c466ff%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%22126%22%20width%3D%228.6%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%23c466ff%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%22129%22%20width%3D%2210.2%22%20height%3D%224%22%20rx%3D%221%22%20fill%3D%22%23c466ff%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.8%22/%3E%3Cg%20transform%3D%22matrix%28-1%200%200%201%20100%200%29%22%3E%3Crect%20x%3D%221.8%22%20y%3D%2242%22%20width%3D%227%22%20height%3D%2286%22%20fill%3D%22%23c466ff%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.8%22/%3E%3Cpath%20d%3D%22M4.2%2046V124M6.6%2046V124%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.6%22%20opacity%3D%22.7%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%2239%22%20width%3D%2210.2%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%23c466ff%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%2242%22%20width%3D%228.6%22%20height%3D%222.5%22%20rx%3D%221%22%20fill%3D%22%23c466ff%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%22126%22%20width%3D%228.6%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%23c466ff%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%22129%22%20width%3D%2210.2%22%20height%3D%224%22%20rx%3D%221%22%20fill%3D%22%23c466ff%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.8%22/%3E%3C/g%3E%3Cpath%20d%3D%22M1%20134H99V139H1Z%22%20fill%3D%22%23c466ff%22%20stroke%3D%22%235e2386%22%20stroke-width%3D%22.8%22/%3E%3C/svg%3E")}
.lap.keretes.legendas::after{background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20140%22%20preserveAspectRatio%3D%22none%22%3E%3CclipPath%20id%3D%22c%22%3E%3Cpath%20d%3D%22M0%200H100V40H91C91%2030%2087%2027%2081%2027C83%2019%2075%2015%2068%2018C67%2011%2057%2011%2050%204C43%2011%2033%2011%2032%2018C25%2015%2017%2019%2019%2027C13%2027%209%2030%209%2040H0Z%22/%3E%3C/clipPath%3E%3Cg%20clip-path%3D%22url%28%23c%29%22%3E%3Crect%20width%3D%22100%22%20height%3D%2240%22%20fill%3D%22%235a3300%22/%3E%3Cpath%20d%3D%22M-36%200l40%2040M4%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M-28%200l40%2040M12%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M-20%200l40%2040M20%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M-12%200l40%2040M28%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M-4%200l40%2040M36%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M4%200l40%2040M44%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M12%200l40%2040M52%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M20%200l40%2040M60%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M28%200l40%2040M68%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M36%200l40%2040M76%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M44%200l40%2040M84%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M52%200l40%2040M92%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M60%200l40%2040M100%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M68%200l40%2040M108%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M76%200l40%2040M116%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M84%200l40%2040M124%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3Cpath%20d%3D%22M92%200l40%2040M132%200l-40%2040%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%22.7%22%20opacity%3D%22.75%22/%3E%3C/g%3E%3Cpath%20d%3D%22M9%2040C9%2030%2013%2027%2019%2027C17%2019%2025%2015%2032%2018C33%2011%2043%2011%2050%204C57%2011%2067%2011%2068%2018C75%2015%2083%2019%2081%2027C87%2027%2091%2030%2091%2040%22%20fill%3D%22none%22%20stroke%3D%22%23ffb42e%22%20stroke-width%3D%223%22/%3E%3Cpath%20d%3D%22M9%2040C9%2030%2013%2027%2019%2027C17%2019%2025%2015%2032%2018C33%2011%2043%2011%2050%204C57%2011%2067%2011%2068%2018C75%2015%2083%2019%2081%2027C87%2027%2091%2030%2091%2040%22%20fill%3D%22none%22%20stroke%3D%22%23fff0b8%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%22.8%22%20y%3D%22.8%22%20width%3D%2298.4%22%20height%3D%223%22%20fill%3D%22%23ffb42e%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.8%22%20y%3D%2243%22%20width%3D%227%22%20height%3D%2285%22%20fill%3D%22%23ffb42e%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%22.8%22/%3E%3Cpath%20d%3D%22M1.8%2051l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2057l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2063l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2069l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2075l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2081l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2087l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2093l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2099l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%20105l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%20111l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%20117l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%20123l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%2240%22%20width%3D%2210.2%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%23ffb42e%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%2243%22%20width%3D%228.6%22%20height%3D%222.5%22%20rx%3D%221%22%20fill%3D%22%23ffb42e%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%22126%22%20width%3D%228.6%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%23ffb42e%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%22129%22%20width%3D%2210.2%22%20height%3D%224%22%20rx%3D%221%22%20fill%3D%22%23ffb42e%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%22.8%22/%3E%3Cg%20transform%3D%22matrix%28-1%200%200%201%20100%200%29%22%3E%3Crect%20x%3D%221.8%22%20y%3D%2243%22%20width%3D%227%22%20height%3D%2285%22%20fill%3D%22%23ffb42e%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%22.8%22/%3E%3Cpath%20d%3D%22M1.8%2051l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2057l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2063l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2069l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2075l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2081l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2087l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2093l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%2099l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%20105l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%20111l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%20117l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Cpath%20d%3D%22M1.8%20123l7%20-4%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%221.4%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%2240%22%20width%3D%2210.2%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%23ffb42e%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%2243%22%20width%3D%228.6%22%20height%3D%222.5%22%20rx%3D%221%22%20fill%3D%22%23ffb42e%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%221.0%22%20y%3D%22126%22%20width%3D%228.6%22%20height%3D%223%22%20rx%3D%221%22%20fill%3D%22%23ffb42e%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%22.8%22/%3E%3Crect%20x%3D%220.19999999999999996%22%20y%3D%22129%22%20width%3D%2210.2%22%20height%3D%224%22%20rx%3D%221%22%20fill%3D%22%23ffb42e%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%22.8%22/%3E%3C/g%3E%3Cpath%20d%3D%22M1%20134H99V139H1Z%22%20fill%3D%22%23ffb42e%22%20stroke%3D%22%237a4a06%22%20stroke-width%3D%22.8%22/%3E%3C/svg%3E")}
/* gótikus keretek az ellenfél lapjain */
.lap.keretes.gotikus.g1{border-color:#8d8b99}.lap.keretes.gotikus.g1::after{background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20140%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M0%200H100V46H91C91%2027%2070%2017%2050%207C30%2017%209%2027%209%2046H0Z%22%20fill%3D%22%232b2a33%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2044H9.4V132H0Z%22%20fill%3D%22%232b2a33%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M1.6%2047H4.2V130H1.6Z%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M5.6%2047H8V130H5.6Z%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M2.4%2048V129M6.3%2048V129%22%20fill%3D%22none%22%20stroke%3D%22%23d9d7e2%22%20stroke-width%3D%220.45%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2043H10.6L9.4%2046.5H0Z%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2040.5H11V43H0Z%22%20fill%3D%22%23d9d7e2%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2084H9.6V86.6H0Z%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20129H9.4L11%20133H0Z%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20133H11.6V140H0Z%22%20fill%3D%22%232b2a33%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20135.5H11.4%22%20fill%3D%22none%22%20stroke%3D%22%23d9d7e2%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cg%20transform%3D%22translate%28100%200%29%20scale%28-1%201%29%22%3E%3Cpath%20d%3D%22M0%2044H9.4V132H0Z%22%20fill%3D%22%232b2a33%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M1.6%2047H4.2V130H1.6Z%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M5.6%2047H8V130H5.6Z%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M2.4%2048V129M6.3%2048V129%22%20fill%3D%22none%22%20stroke%3D%22%23d9d7e2%22%20stroke-width%3D%220.45%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2043H10.6L9.4%2046.5H0Z%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2040.5H11V43H0Z%22%20fill%3D%22%23d9d7e2%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2084H9.6V86.6H0Z%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20129H9.4L11%20133H0Z%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20133H11.6V140H0Z%22%20fill%3D%22%232b2a33%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20135.5H11.4%22%20fill%3D%22none%22%20stroke%3D%22%23d9d7e2%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3C/g%3E%3Cpath%20d%3D%22M6%2046C6%2025%2029%2014%2050%203C71%2014%2094%2025%2094%2046H90C90%2028%2069%2019%2050%209.5C31%2019%2010%2028%2010%2046Z%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M8%2045C8%2026%2030%2016%2050%206C70%2016%2092%2026%2092%2045%22%20fill%3D%22none%22%20stroke%3D%22%23d9d7e2%22%20stroke-width%3D%220.7%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Ccircle%20cx%3D%2213.5%22%20cy%3D%2213%22%20r%3D%227.0%22%20fill%3D%22%230d0c12%22%20stroke%3D%22%238d8b99%22%20stroke-width%3D%221%22/%3E%3Ccircle%20cx%3D%2213.5%22%20cy%3D%2210.0%22%20r%3D%222.48%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2216.1%22%20cy%3D%2214.5%22%20r%3D%222.48%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2210.9%22%20cy%3D%2214.5%22%20r%3D%222.48%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2213.5%22%20cy%3D%2213%22%20r%3D%221.52%22%20fill%3D%22%23d9d7e2%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.4%22/%3E%3Cpath%20d%3D%22M7.5%2024L12.5%2022L7.5%2036Z%22%20fill%3D%22%230d0c12%22%20stroke%3D%22%238d8b99%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M20.5%206L30.5%205L22.5%2011Z%22%20fill%3D%22%230d0c12%22%20stroke%3D%22%238d8b99%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Ccircle%20cx%3D%2286.5%22%20cy%3D%2213%22%20r%3D%227.0%22%20fill%3D%22%230d0c12%22%20stroke%3D%22%238d8b99%22%20stroke-width%3D%221%22/%3E%3Ccircle%20cx%3D%2286.5%22%20cy%3D%2210.0%22%20r%3D%222.48%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2289.1%22%20cy%3D%2214.5%22%20r%3D%222.48%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2283.9%22%20cy%3D%2214.5%22%20r%3D%222.48%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2286.5%22%20cy%3D%2213%22%20r%3D%221.52%22%20fill%3D%22%23d9d7e2%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.4%22/%3E%3Cpath%20d%3D%22M92.5%2024L87.5%2022L92.5%2036Z%22%20fill%3D%22%230d0c12%22%20stroke%3D%22%238d8b99%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M79.5%206L69.5%205L77.5%2011Z%22%20fill%3D%22%230d0c12%22%20stroke%3D%22%238d8b99%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M50%200L53%204.5L50%209.5L47%204.5Z%22%20fill%3D%22%23d9d7e2%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M9%2085H91V89H9Z%22%20fill%3D%22%238d8b99%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M9%2086.2H91%22%20fill%3D%22none%22%20stroke%3D%22%23d9d7e2%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M11%20133H89V140H11Z%22%20fill%3D%22%232b2a33%22%20stroke%3D%22%230d0c12%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M13%20139V136.5Q17%20132.5%2021%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%238d8b99%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M24%20139V136.5Q28%20132.5%2032%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%238d8b99%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M35%20139V136.5Q39%20132.5%2043%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%238d8b99%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M46%20139V136.5Q50%20132.5%2054%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%238d8b99%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M57%20139V136.5Q61%20132.5%2065%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%238d8b99%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M68%20139V136.5Q72%20132.5%2076%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%238d8b99%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M79%20139V136.5Q83%20132.5%2087%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%238d8b99%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3C/svg%3E")}
.lap.keretes.gotikus.g2{border-color:#a8323a}.lap.keretes.gotikus.g2::after{background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20140%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M0%200H100V46H91C91%2027%2070%2017%2050%207C30%2017%209%2027%209%2046H0Z%22%20fill%3D%22%233a0f14%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2044H9.4V132H0Z%22%20fill%3D%22%233a0f14%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M1.6%2047H4.2V130H1.6Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M5.6%2047H8V130H5.6Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M2.4%2048V129M6.3%2048V129%22%20fill%3D%22none%22%20stroke%3D%22%23ee9a8a%22%20stroke-width%3D%220.45%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2043H10.6L9.4%2046.5H0Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2040.5H11V43H0Z%22%20fill%3D%22%23ee9a8a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2084H9.6V86.6H0Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20129H9.4L11%20133H0Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20133H11.6V140H0Z%22%20fill%3D%22%233a0f14%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20135.5H11.4%22%20fill%3D%22none%22%20stroke%3D%22%23ee9a8a%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cg%20transform%3D%22translate%28100%200%29%20scale%28-1%201%29%22%3E%3Cpath%20d%3D%22M0%2044H9.4V132H0Z%22%20fill%3D%22%233a0f14%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M1.6%2047H4.2V130H1.6Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M5.6%2047H8V130H5.6Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M2.4%2048V129M6.3%2048V129%22%20fill%3D%22none%22%20stroke%3D%22%23ee9a8a%22%20stroke-width%3D%220.45%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2043H10.6L9.4%2046.5H0Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2040.5H11V43H0Z%22%20fill%3D%22%23ee9a8a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2084H9.6V86.6H0Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20129H9.4L11%20133H0Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20133H11.6V140H0Z%22%20fill%3D%22%233a0f14%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20135.5H11.4%22%20fill%3D%22none%22%20stroke%3D%22%23ee9a8a%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3C/g%3E%3Cpath%20d%3D%22M6%2046C6%2025%2029%2014%2050%203C71%2014%2094%2025%2094%2046H90C90%2028%2069%2019%2050%209.5C31%2019%2010%2028%2010%2046Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M8%2045C8%2026%2030%2016%2050%206C70%2016%2092%2026%2092%2045%22%20fill%3D%22none%22%20stroke%3D%22%23ee9a8a%22%20stroke-width%3D%220.7%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Ccircle%20cx%3D%2213.5%22%20cy%3D%2213%22%20r%3D%227.0%22%20fill%3D%22%23170406%22%20stroke%3D%22%23a8323a%22%20stroke-width%3D%221%22/%3E%3Ccircle%20cx%3D%2215.62%22%20cy%3D%2215.12%22%20r%3D%222.48%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2211.38%22%20cy%3D%2215.12%22%20r%3D%222.48%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2211.38%22%20cy%3D%2210.88%22%20r%3D%222.48%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2215.62%22%20cy%3D%2210.88%22%20r%3D%222.48%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2213.5%22%20cy%3D%2213%22%20r%3D%221.52%22%20fill%3D%22%23ee9a8a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.4%22/%3E%3Cpath%20d%3D%22M7.5%2024L12.5%2022L7.5%2036Z%22%20fill%3D%22%23170406%22%20stroke%3D%22%23a8323a%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M20.5%206L30.5%205L22.5%2011Z%22%20fill%3D%22%23170406%22%20stroke%3D%22%23a8323a%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Ccircle%20cx%3D%2286.5%22%20cy%3D%2213%22%20r%3D%227.0%22%20fill%3D%22%23170406%22%20stroke%3D%22%23a8323a%22%20stroke-width%3D%221%22/%3E%3Ccircle%20cx%3D%2288.62%22%20cy%3D%2215.12%22%20r%3D%222.48%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2284.38%22%20cy%3D%2215.12%22%20r%3D%222.48%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2284.38%22%20cy%3D%2210.88%22%20r%3D%222.48%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2288.62%22%20cy%3D%2210.88%22%20r%3D%222.48%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2286.5%22%20cy%3D%2213%22%20r%3D%221.52%22%20fill%3D%22%23ee9a8a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.4%22/%3E%3Cpath%20d%3D%22M92.5%2024L87.5%2022L92.5%2036Z%22%20fill%3D%22%23170406%22%20stroke%3D%22%23a8323a%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M79.5%206L69.5%205L77.5%2011Z%22%20fill%3D%22%23170406%22%20stroke%3D%22%23a8323a%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M9.2%2033.3Q5.3%2030.7%207.2%2025.7Q9.4%2029.3%2012.4%2030.5Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M90.8%2033.3Q94.7%2030.7%2092.8%2025.7Q90.6%2029.3%2087.6%2030.5Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M16.7%2024.0Q12.8%2021.4%2014.7%2016.4Q16.9%2020.0%2019.9%2021.2Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M83.3%2024.0Q87.2%2021.4%2085.3%2016.4Q83.1%2020.0%2080.1%2021.2Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M27.5%2016.2Q23.6%2013.6%2025.5%208.6Q27.7%2012.2%2030.7%2013.4Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M72.5%2016.2Q76.4%2013.6%2074.5%208.6Q72.3%2012.2%2069.3%2013.4Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M39.0%209.8Q35.1%207.2%2037.0%202.2Q39.2%205.8%2042.2%207.0Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M61.0%209.8Q64.9%207.2%2063.0%202.2Q60.8%205.8%2057.8%207.0Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M50%200C52%203%2055%203%2056%206C53%206%2052%207%2050%2011C48%207%2047%206%2044%206C45%203%2048%203%2050%200Z%22%20fill%3D%22%23ee9a8a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Ccircle%20cx%3D%2250%22%20cy%3D%2213.5%22%20r%3D%222.2%22%20fill%3D%22%23ee9a8a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.7%22/%3E%3Cpath%20d%3D%22M0.20000000000000018%2040.5V28H6.2V40.5Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M-0.19999999999999973%2028L3.2%2017L6.6%2028Z%22%20fill%3D%22%233a0f14%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M3.2%2017V28M1.8000000000000003%2038V32Q3.2%2029.5%204.6%2032V38%22%20fill%3D%22none%22%20stroke%3D%22%23ee9a8a%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Ccircle%20cx%3D%223.2%22%20cy%3D%2216%22%20r%3D%221.3%22%20fill%3D%22%23ee9a8a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.7%22/%3E%3Cpath%20d%3D%22M93.8%2040.5V28H99.8V40.5Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M93.39999999999999%2028L96.8%2017L100.2%2028Z%22%20fill%3D%22%233a0f14%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M96.8%2017V28M95.39999999999999%2038V32Q96.8%2029.5%2098.2%2032V38%22%20fill%3D%22none%22%20stroke%3D%22%23ee9a8a%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Ccircle%20cx%3D%2296.8%22%20cy%3D%2216%22%20r%3D%221.3%22%20fill%3D%22%23ee9a8a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.7%22/%3E%3Cpath%20d%3D%22M9%2085H91V89H9Z%22%20fill%3D%22%23a8323a%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M9%2086.2H91%22%20fill%3D%22none%22%20stroke%3D%22%23ee9a8a%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M11%20133H89V140H11Z%22%20fill%3D%22%233a0f14%22%20stroke%3D%22%23170406%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M13%20139V136.5Q17%20132.5%2021%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%23a8323a%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M24%20139V136.5Q28%20132.5%2032%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%23a8323a%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M35%20139V136.5Q39%20132.5%2043%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%23a8323a%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M46%20139V136.5Q50%20132.5%2054%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%23a8323a%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M57%20139V136.5Q61%20132.5%2065%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%23a8323a%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M68%20139V136.5Q72%20132.5%2076%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%23a8323a%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M79%20139V136.5Q83%20132.5%2087%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%23a8323a%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3C/svg%3E")}
.lap.keretes.gotikus.g3{border-color:#f0cd6a}.lap.keretes.gotikus.g3::after{background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20140%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M0%200H100V46H91C91%2027%2070%2017%2050%207C30%2017%209%2027%209%2046H0Z%22%20fill%3D%22%2317121c%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2044H9.4V132H0Z%22%20fill%3D%22%2317121c%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M1.6%2047H4.2V130H1.6Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M5.6%2047H8V130H5.6Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M2.4%2048V129M6.3%2048V129%22%20fill%3D%22none%22%20stroke%3D%22%23f0cd6a%22%20stroke-width%3D%220.45%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2043H10.6L9.4%2046.5H0Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2040.5H11V43H0Z%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2084H9.6V86.6H0Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20129H9.4L11%20133H0Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20133H11.6V140H0Z%22%20fill%3D%22%2317121c%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20135.5H11.4%22%20fill%3D%22none%22%20stroke%3D%22%23f0cd6a%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cg%20transform%3D%22translate%28100%200%29%20scale%28-1%201%29%22%3E%3Cpath%20d%3D%22M0%2044H9.4V132H0Z%22%20fill%3D%22%2317121c%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M1.6%2047H4.2V130H1.6Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M5.6%2047H8V130H5.6Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M2.4%2048V129M6.3%2048V129%22%20fill%3D%22none%22%20stroke%3D%22%23f0cd6a%22%20stroke-width%3D%220.45%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2043H10.6L9.4%2046.5H0Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2040.5H11V43H0Z%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%2084H9.6V86.6H0Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20129H9.4L11%20133H0Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20133H11.6V140H0Z%22%20fill%3D%22%2317121c%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M0%20135.5H11.4%22%20fill%3D%22none%22%20stroke%3D%22%23f0cd6a%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3C/g%3E%3Cpath%20d%3D%22M6%2046C6%2025%2029%2014%2050%203C71%2014%2094%2025%2094%2046H90C90%2028%2069%2019%2050%209.5C31%2019%2010%2028%2010%2046Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M8%2045C8%2026%2030%2016%2050%206C70%2016%2092%2026%2092%2045%22%20fill%3D%22none%22%20stroke%3D%22%23f0cd6a%22%20stroke-width%3D%220.7%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Ccircle%20cx%3D%2213.5%22%20cy%3D%2213%22%20r%3D%227.0%22%20fill%3D%22%2308050b%22%20stroke%3D%22%236d5a86%22%20stroke-width%3D%221%22/%3E%3Ccircle%20cx%3D%2215.62%22%20cy%3D%2215.12%22%20r%3D%222.48%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2211.38%22%20cy%3D%2215.12%22%20r%3D%222.48%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2211.38%22%20cy%3D%2210.88%22%20r%3D%222.48%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2215.62%22%20cy%3D%2210.88%22%20r%3D%222.48%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2213.5%22%20cy%3D%2213%22%20r%3D%221.52%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.4%22/%3E%3Cpath%20d%3D%22M7.5%2024L12.5%2022L7.5%2036Z%22%20fill%3D%22%2308050b%22%20stroke%3D%22%236d5a86%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M20.5%206L30.5%205L22.5%2011Z%22%20fill%3D%22%2308050b%22%20stroke%3D%22%236d5a86%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Ccircle%20cx%3D%2286.5%22%20cy%3D%2213%22%20r%3D%227.0%22%20fill%3D%22%2308050b%22%20stroke%3D%22%236d5a86%22%20stroke-width%3D%221%22/%3E%3Ccircle%20cx%3D%2288.62%22%20cy%3D%2215.12%22%20r%3D%222.48%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2284.38%22%20cy%3D%2215.12%22%20r%3D%222.48%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2284.38%22%20cy%3D%2210.88%22%20r%3D%222.48%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2288.62%22%20cy%3D%2210.88%22%20r%3D%222.48%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.4%22/%3E%3Ccircle%20cx%3D%2286.5%22%20cy%3D%2213%22%20r%3D%221.52%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.4%22/%3E%3Cpath%20d%3D%22M92.5%2024L87.5%2022L92.5%2036Z%22%20fill%3D%22%2308050b%22%20stroke%3D%22%236d5a86%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M79.5%206L69.5%205L77.5%2011Z%22%20fill%3D%22%2308050b%22%20stroke%3D%22%236d5a86%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M9.2%2033.3Q5.3%2030.7%207.2%2025.7Q9.4%2029.3%2012.4%2030.5Z%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M90.8%2033.3Q94.7%2030.7%2092.8%2025.7Q90.6%2029.3%2087.6%2030.5Z%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M16.7%2024.0Q12.8%2021.4%2014.7%2016.4Q16.9%2020.0%2019.9%2021.2Z%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M83.3%2024.0Q87.2%2021.4%2085.3%2016.4Q83.1%2020.0%2080.1%2021.2Z%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M27.5%2016.2Q23.6%2013.6%2025.5%208.6Q27.7%2012.2%2030.7%2013.4Z%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M72.5%2016.2Q76.4%2013.6%2074.5%208.6Q72.3%2012.2%2069.3%2013.4Z%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M39.0%209.8Q35.1%207.2%2037.0%202.2Q39.2%205.8%2042.2%207.0Z%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M61.0%209.8Q64.9%207.2%2063.0%202.2Q60.8%205.8%2057.8%207.0Z%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M50%200L52.4%204L57%201.5L56%207L61%207.5L55.5%2011L50%2014L44.5%2011L39%207.5L44%207L43%201.5L47.6%204Z%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Ccircle%20cx%3D%2250%22%20cy%3D%228.4%22%20r%3D%222.3%22%20fill%3D%22%23c0202c%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.7%22/%3E%3Ccircle%20cx%3D%2249.3%22%20cy%3D%227.7%22%20r%3D%220.7%22%20fill%3D%22%23ffd0d0%22%20stroke%3D%22none%22%20stroke-width%3D%220%22/%3E%3Cpath%20d%3D%22M0.20000000000000018%2040.5V28H6.2V40.5Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M-0.19999999999999973%2028L3.2%2012L6.6%2028Z%22%20fill%3D%22%2317121c%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M3.2%2012V28M1.8000000000000003%2038V32Q3.2%2029.5%204.6%2032V38%22%20fill%3D%22none%22%20stroke%3D%22%23f0cd6a%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Ccircle%20cx%3D%223.2%22%20cy%3D%2211%22%20r%3D%221.3%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.7%22/%3E%3Cpath%20d%3D%22M93.8%2040.5V28H99.8V40.5Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M93.39999999999999%2028L96.8%2012L100.2%2028Z%22%20fill%3D%22%2317121c%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M96.8%2012V28M95.39999999999999%2038V32Q96.8%2029.5%2098.2%2032V38%22%20fill%3D%22none%22%20stroke%3D%22%23f0cd6a%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Ccircle%20cx%3D%2296.8%22%20cy%3D%2211%22%20r%3D%221.3%22%20fill%3D%22%23f0cd6a%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.7%22/%3E%3Cpath%20d%3D%22M9%2085H91V89H9Z%22%20fill%3D%22%236d5a86%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.6%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M9%2086.2H91%22%20fill%3D%22none%22%20stroke%3D%22%23f0cd6a%22%20stroke-width%3D%220.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M11%20133H89V140H11Z%22%20fill%3D%22%2317121c%22%20stroke%3D%22%2308050b%22%20stroke-width%3D%220.8%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M13%20139V136.5Q17%20132.5%2021%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%236d5a86%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M24%20139V136.5Q28%20132.5%2032%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%236d5a86%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M35%20139V136.5Q39%20132.5%2043%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%236d5a86%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M46%20139V136.5Q50%20132.5%2054%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%236d5a86%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M57%20139V136.5Q61%20132.5%2065%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%236d5a86%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M68%20139V136.5Q72%20132.5%2076%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%236d5a86%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3Cpath%20d%3D%22M79%20139V136.5Q83%20132.5%2087%20136.5V139%22%20fill%3D%22none%22%20stroke%3D%22%236d5a86%22%20stroke-width%3D%220.9%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22%20/%3E%3C/svg%3E")}
.lap.keretes.gotikus .mk img{width:76%;height:78%}
/* gótika vége */
/* keretek vége */
/* jelek: mana = kék csepp, életerő = piros csepp, támadás = kard */
.lap .gomb{width:28cqw;height:34cqw;border:0;border-radius:0;box-sizing:border-box;background:center/contain no-repeat;filter:drop-shadow(0 1px 1px #000a)}
.lap .gomb.ar{left:-4%;top:-3%;padding-top:9cqw;background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20120%22%3E%3Cpath%20d%3D%22M50%204C50%204%207%2055%207%2078C7%20101%2026%20117%2050%20117C74%20117%2093%20101%2093%2078C93%2055%2050%204%2050%204Z%22%20fill%3D%22%232668d9%22%20stroke%3D%22%230d2f6e%22%20stroke-width%3D%225%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M26%2076C26%2066%2033%2055%2039%2047%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.5%22%20stroke-width%3D%227%22%20stroke-linecap%3D%22round%22/%3E%3C/svg%3E")}
.lap .gomb.e{right:-4%;bottom:-1%;padding-top:9cqw;background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20120%22%3E%3Cpath%20d%3D%22M50%204C50%204%207%2055%207%2078C7%20101%2026%20117%2050%20117C74%20117%2093%20101%2093%2078C93%2055%2050%204%2050%204Z%22%20fill%3D%22%23a82a2a%22%20stroke%3D%22%234d0c0c%22%20stroke-width%3D%225%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M26%2076C26%2066%2033%2055%2039%2047%22%20fill%3D%22none%22%20stroke%3D%22%23fff%22%20stroke-opacity%3D%22.5%22%20stroke-width%3D%227%22%20stroke-linecap%3D%22round%22/%3E%3C/svg%3E")}
.lap .gomb.t{left:-4%;bottom:-7%;height:38cqw;padding-bottom:3.4cqw;background-image:url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20136%22%3E%3Cg%20stroke%3D%22%233d2204%22%20stroke-width%3D%225%22%20stroke-linejoin%3D%22round%22%3E%3Crect%20x%3D%2241%22%20y%3D%22102%22%20width%3D%2218%22%20height%3D%2222%22%20fill%3D%22%236b3f0b%22/%3E%3Cpath%20d%3D%22M50%203L79%2032V96H21V32Z%22%20fill%3D%22%23b06a12%22/%3E%3Crect%20x%3D%225%22%20y%3D%2292%22%20width%3D%2290%22%20height%3D%2213%22%20rx%3D%226.5%22%20fill%3D%22%23e2a33c%22/%3E%3Ccircle%20cx%3D%2250%22%20cy%3D%22125%22%20r%3D%228.5%22%20fill%3D%22%23e2a33c%22/%3E%3C/g%3E%3Cpath%20d%3D%22M50%2013V33%22%20stroke%3D%22%23ffd98a%22%20stroke-width%3D%225%22%20stroke-linecap%3D%22round%22%20fill%3D%22none%22/%3E%3C/svg%3E")}
/* jelek vége */
/* feliratok: középkori kézirat stílus – pergamen, barna tinta, piros kezdőbetű */
.lap{background:linear-gradient(#8a6a3a,#efe3c2 3%,#e6d5a8 85%,#d3bd8a) 50% 93.9%/89% 34% no-repeat,linear-gradient(#4a3b6b,#261c3d)}
.lap .nv,.lap .lr{font-family:GrenzeGotisch,Georgia,serif;color:#2a1708;text-shadow:none;opacity:1}
.lap .nv{top:64%;font-size:15cqw;font-weight:700;line-height:1.25;letter-spacing:.01em;white-space:nowrap}
.lap.keretes .nv{font-size:14cqw}
.lap .nv.rov{font-family:"Noto Serif",Georgia,serif;font-size:11.5cqw}
.lap .nv::first-letter{color:#b3200f;font-size:1.22em}
.lap .lr{top:82%;font-size:11cqw;font-weight:500}
.lap .lr::first-letter{color:#b3200f}
.lap.keretes .nv.hosszu{font-size:10.4cqw;letter-spacing:-.01em}
/* feliratok vége */
/* hatás a név alatt – csak elég nagy lapon, hogy olvasható legyen */
.lap .hat{display:none}
@container (min-width:90px){
.lap .nv,.lap.keretes .nv{top:62.8%;font-size:10cqw;line-height:1.2}
.lap .nv.rov{font-size:8.5cqw}
.nv.hosszu,.lap.keretes .nv.hosszu{font-size:7.9cqw;letter-spacing:-.01em}
.lap .hat{display:block;position:absolute;left:15%;right:15%;top:72%;z-index:2;text-wrap:balance;font:500 7.8cqw/1.05 GrenzeGotisch,Georgia,serif;color:#2a1708;text-shadow:none}
.lap .lr{top:85%;font-size:8.5cqw}
}
/* hatás vége */
/* meccs */
.meccs{touch-action:none;-webkit-touch-callout:none;display:grid;flex:1;min-height:0;gap:4px;padding:4px 6px calc(4px + var(--pb,env(safe-area-inset-bottom,0px)));grid-template:"eh eh" auto "ep et" 1fr "koz koz" auto "sp st" 1fr "sh sh" auto "sp kez" 1fr / 48px 1fr}
.hos{display:flex;align-items:center;gap:10px;justify-content:center;border-radius:12px;background:#0b0816b8;border:2px solid #6a5a8c;padding:4px 10px;white-space:nowrap;overflow:hidden}
.felsz{display:flex;gap:3px;justify-content:center}.targy{position:relative;width:26px;height:26px;padding:1px;border:1px solid #c9a44c88;border-radius:6px;background:#0008;flex:none}.targy img,.meccs .targy img{display:block;margin:auto;width:20px;height:20px;object-fit:contain;image-rendering:pixelated}.targy i{position:absolute;right:-3px;bottom:-4px;font:700 10px/13px system-ui;font-style:normal;min-width:13px;border-radius:7px;background:#8a1c2c;color:#fff}.targy.mehet{border-color:#6dff8f;box-shadow:0 0 6px #6dff8f}.targy.ures{opacity:.4}.targy.kivalasztott{border-color:#ffd766;box-shadow:0 0 8px #ffd766}.paj{color:#9fd8ff}.felszlista .ell img{width:48px;height:48px;image-rendering:pixelated}.felszlista .visel{border-color:#6dff8f;background:#2e4a3a}
.hos img{height:34px;width:34px;object-fit:contain;image-rendering:pixelated}
.hos b{font-size:18px}
.hos.ablak{border-color:var(--ko);background:var(--sotet);text-shadow:0 1px 3px #000,0 0 6px #000}
#eh{grid-area:eh}#sh{grid-area:sh}
.tabla{display:flex;gap:6px;justify-content:center;align-items:center;min-height:0}
#et{grid-area:et}#st{grid-area:st}
.hely{height:100%;max-height:150px;aspect-ratio:5/7;border-radius:8px;border:2px dashed #ffffff2b;display:flex;max-width:23%;align-items:center;justify-content:center}
.hely .lap{width:100%;height:100%;transition:transform .2s}
#koz{grid-area:koz;position:relative;z-index:6;min-width:0;display:flex;align-items:center;gap:8px;min-height:38px}
#uzenet{flex:1;text-align:center;font-weight:700;text-shadow:0 1px 3px #000,0 0 8px #000}
#kez{grid-area:kez;padding-bottom:7px;display:flex;justify-content:center;align-items:center;gap:4px;min-height:0}
#kez .lap{height:100%;max-height:140px;flex:0 1 auto;min-width:0}
.cel{outline:3px solid #ff5f4a;outline-offset:1px;cursor:pointer}
.kivalasztott{outline:3px solid #ffe066;outline-offset:1px;transform:translateY(-4px)}
.mehet{box-shadow:0 0 0 2px #5dff8a,0 0 10px #5dff8a}
.halvany{filter:brightness(.6)}
.szam{position:fixed;font-size:24px;font-weight:900;pointer-events:none;text-shadow:0 0 4px #000,0 2px 2px #000;animation:szall 1s forwards;z-index:9}
@keyframes szall{from{transform:translate(-50%,-30%) scale(1.4)}to{transform:translate(-50%,-150%);opacity:0}}
.lapfel{position:absolute;left:50%;top:50%;width:150px;transform:translate(-50%,-50%);z-index:8;pointer-events:none;animation:elo .25s}
@keyframes elo{from{transform:translate(-50%,-90%) scale(.6);opacity:0}}
.takaro{position:absolute;inset:0;background:#0b0816e6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;text-align:center;z-index:10;overflow:auto}
.sor{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
.sor .lap{width:120px}
.sorsolas{gap:10px}.sorsolas h2,.sorsolas p{margin:0}.sorsolas .sor{margin:10px 0 2px}
.sorsolas .rekesz{width:clamp(96px,27cqw,138px);display:flex;justify-content:center}.sorsolas .kesz{transition:transform .18s}
.sorsolas .rekesz .lap{width:100%}
.takaro.sorsolas{background:radial-gradient(ellipse at 50% 55%,#0000 35%,#08040caa),url(${KARTYA_KEPEK.bg_kocsma}) center/cover;image-rendering:pixelated}
.sorsolas h2,.sorsolas p,.sorsolas small{text-shadow:0 2px 3px #000,0 0 8px #000}
.sorsolas .rekesz{position:relative}
.sorsolas .elol{width:100%;display:flex}
.sorsolas .hatul{position:absolute;inset:0;visibility:hidden;transform:scaleX(-1)}
.sorsolas .hatul .hatlap{width:100%;max-width:none;height:100%;aspect-ratio:auto;box-shadow:0 6px 14px #000c}
.sorsolas .hata .elol{visibility:hidden}.sorsolas .hata .hatul{visibility:visible}
.sorsolas .kesz{animation:kipattan .35s ease-out}
@keyframes kipattan{50%{transform:scale(1.1)}}
.sorsolas .kesz .lap{cursor:pointer;box-shadow:0 0 16px 3px #ffd76699}
.sorsolas .valasztott{transform:translateY(-8px) scale(1.06)}
.sorsolas .valasztott .lap{box-shadow:0 0 0 3px #7dff9a,0 0 22px 8px #7dff9aaa}
@container arena (orientation:landscape){
 .meccs{grid-template:"eh ep et koz" 1.2fr "eh ep st koz" 1.2fr "sh sp kez koz" .8fr "sh sp kez koz" .8fr / clamp(74px,11cqw,100px) clamp(42px,7cqw,62px) 1fr clamp(124px,20cqw,172px)}
 .hos{flex-direction:column;justify-content:center;gap:4px;padding:4px}
 .hos.ablak{background:var(--sotet) var(--keret) 0 0/100% 100% no-repeat;border-width:1px;border-radius:8px;gap:1px;padding:16px 8px 7px;line-height:1.15}
 .hos.ablak.teljes{box-shadow:0 0 10px 2px #ffc93c99}
 .hos.ablak:has(.felsz){padding:10px 5px 4px;gap:0;line-height:1.05;font-size:12px}.meccs .hos.ablak:has(.felsz)>img{height:38px}.hos.ablak:has(.felsz) b{font-size:15px}.hos.ablak .felsz{gap:2px;margin-top:2px}.hos.ablak .targy{width:22px;height:22px;padding:0}.hos.ablak .targy img{width:19px;height:19px}
 #koz{flex-direction:column;justify-content:center;overflow:visible}
 #info{font-size:12.5px}
 #uzenet{flex:none}
}
/* gyűjtemény */
.racs{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:12px;max-width:760px;margin:0 auto}
.racs .lap{width:100%}
.racs .nincs{filter:grayscale(1) brightness(.5)}
.db{display:flex;align-items:center;justify-content:space-between;margin-top:4px;font-weight:700}
.db button{width:30px;height:28px;padding:0}
h3{max-width:760px;margin:10px auto 8px;font-size:14px;color:#ffd98a}
p{max-width:520px;margin:0 auto 8px}
@media (prefers-reduced-motion:reduce){.szam,.lapfel{animation-duration:.01s}.hely .lap{transition:none}}
/* Kör vége: homokórás pecsét, a jobb oldalon fent */
#vege{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:78px;height:78px;flex:none;padding:0;border-radius:50%;border:3px solid #ffd766;background:radial-gradient(circle at 35% 30%,#d8503f,#8e1f1f 70%,#5a1010);box-shadow:0 0 0 2px #5a3a10,0 4px 8px #000a;color:#fff2d0;font:700 13px/1 GrenzeGotisch,Georgia,serif}
#vege::before{content:"";width:28px;height:32px;background:center/contain no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 32'%3E%3Cpath d='M6 5H22C22 12 17 14 16 16C17 18 22 20 22 27H6C6 20 11 18 12 16C11 14 6 12 6 5Z' fill='%23fff2d0'/%3E%3Cpath d='M9 9H19C17 12 15 13 14 15C13 13 11 12 9 9ZM8 26C9 22 12 21 14 19C16 21 19 22 20 26Z' fill='%23e0a43a'/%3E%3Cpath d='M4 3.5H24M4 28.5H24' stroke='%23ffd766' stroke-width='3' stroke-linecap='round'/%3E%3C/svg%3E")}
#vege:disabled{filter:grayscale(.8) brightness(.7)}
@container arena (orientation:landscape){#koz{justify-content:flex-start;padding-top:2px}}
.varazs{position:absolute;width:120px;height:120px;object-fit:contain;image-rendering:pixelated;transform:translate(-50%,-50%);z-index:9;pointer-events:none;animation:elo .25s;filter:drop-shadow(0 0 8px #000a)}
/* kör vége vége */
/* előtér: világos, kontrasztos lapok a meccsen */
.meccs .lap{box-shadow:0 0 0 1.5px #fff6d6,0 6px 12px #000d;filter:saturate(1.15)}
.meccs .lap .mk{background:radial-gradient(circle at 50% 45%,#fffdf2,#d9d0f2 55%,#9d8fcd)}
.meccs .lap .nv,.meccs .lap .hat,.meccs .lap .lr{color:#160a02}
.meccs .lap.mehet{box-shadow:0 0 0 2.5px #7dffa2,0 0 14px 2px #5dff8a,0 6px 12px #000d}
.meccs .lap.halvany{filter:saturate(.75) brightness(.9)}
.meccs #kez .lap.draga{filter:saturate(.6) brightness(.84)}
/* a hősök képe nagyobb, hogy az avatár jól látszódjon */
.meccs #sh>img,.meccs #eh>img{height:clamp(44px,17cqh,70px);width:auto;max-width:100%;object-fit:contain;image-rendering:pixelated}
/* pakli: hátlapos kupac */
.pakli{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;min-width:0;min-height:0}
#ep{grid-area:ep}#sp{grid-area:sp}
.hatlap{position:relative;width:100%;max-width:58px;aspect-ratio:5/7;border-radius:7px;border:2px solid #f3d47a;image-rendering:pixelated;background:url(${KARTYA_KEPEK.hatlap}) center/60% auto no-repeat,repeating-linear-gradient(45deg,#ffffff14 0 3px,transparent 3px 8px),linear-gradient(#6d3aa3,#31144f)}
.hatlap::after{content:"";position:absolute;inset:3px;border:1px solid #f3d47a99;border-radius:4px}
.kupac .hatlap{box-shadow:2px 2px 0 #2a1140,3px 3px 0 #c9a44c,5px 5px 0 #2a1140,6px 6px 0 #c9a44c,8px 10px 10px #000b}
.kupac.ures .hatlap{opacity:.25;box-shadow:none}
.pakli b{background:#0b0816d8;border-radius:9px;padding:1px 9px;font-size:13px}
.repul{position:absolute;z-index:8;pointer-events:none;box-shadow:0 6px 12px #000c}
/* súgó: papirusz buborék, jobbról jön */
#info{position:relative;width:100%;margin-top:6px;padding:9px 10px;border-radius:14px;color:#2a1708;text-align:center;font:600 13px/1.25 Georgia,serif;border:2px solid #8a6a34;background:radial-gradient(ellipse at 30% 20%,#fbf0cc,#ecd9a4 60%,#d6b877);box-shadow:inset 0 0 14px #9a743a88,0 5px 10px #000a}
#info::after{content:"";position:absolute;right:-9px;top:16px;width:14px;height:14px;transform:rotate(45deg);background:#e2c68a;border:solid #8a6a34;border-width:2px 2px 0 0}
#info:empty{display:none}
#info b{font-family:GrenzeGotisch,Georgia,serif;font-size:15px;color:#8f1a0c}
#info .g{display:block;margin:7px auto 0;color:#fff2d0;padding:5px 10px}
#info.uj{animation:bejon .35s cubic-bezier(.2,1.3,.5,1)}
@keyframes bejon{from{transform:translateX(115%);opacity:0}}
@media (prefers-reduced-motion:reduce){#info.uj{animation:none}}
/* előtér vége */
.parbaj{align-items:stretch;text-align:center}.parbaj p{margin:0 auto}
.kodbe{display:flex;gap:8px;justify-content:center}.kodbe span{width:42px;height:52px;border-radius:10px;border:2px solid #c9a44c;background:#0b0816;font:800 30px/48px monospace;text-align:center}
.jatszma{display:flex;gap:6px}.jatszma>.f{flex:1;display:flex;gap:10px;align-items:center;justify-content:space-between;text-align:right}.jatszma b{font:800 18px monospace;letter-spacing:.1em}.jatszma small{font-weight:400}
.valaszto{display:grid;grid-template-columns:repeat(2,1fr);gap:6px}.valaszto small,.parbaj .valaszto small{display:block;font-weight:400;font-size:11px;opacity:.8}
.qr{width:min(220px,70%);margin:0 auto;display:block;background:#fff;border-radius:8px;image-rendering:pixelated}.qr[hidden]{display:none}.jelzes{word-break:break-word}
.gombsor{display:flex;gap:8px}.gombsor>.g{flex:1;min-width:0}.gombsor small{display:block;font-weight:400;font-size:11px;opacity:.8}
.betuk{display:grid;grid-template-columns:repeat(7,1fr);gap:5px}.betuk .g{padding:8px 0}
.kod{font:800 52px/1.2 monospace;letter-spacing:.25em;padding-left:.25em;color:#ffd98a;text-shadow:0 3px 6px #000}
@container arena (orientation:portrait){#koz{flex-wrap:wrap}#info{position:absolute;right:6px;top:100%;width:min(62%,240px);margin:0}}
</style><div class="kep"></div>`;
  const kep = root.querySelector('.kep');
  let el = true, A = null, ellen = null, valasztas = null, foglalt = false, jatekSzam = 0, mozog = {};
  const varj = ms => new Promise(r => setTimeout(r, ms));
  const $ = q => root.querySelector(q);
  const kepUrl = k => KARTYA_KEPEK[k] || (/\.(png|jpe?g|webp|svg)$/i.test(k) ? k : null);
  const rajz = k => kepUrl(k) ? `<img src="${kepUrl(k)}" alt="">` : `<span>${k}</span>`;
  const RITKA = { alap: 'alap', ritka: 'ritka', epikus: 'epikus', legendas: 'legendás' };
  // a hős képe: a választott avatár a felszerelésével, ha még nincs, az alap varázsló
  let hosKep = null;
  const sajatHos = () => {
    if (hosKep === null) { const f = typeof avatarCropped === 'function' && avatarCropped(ki); hosKep = f ? `<img src="${f.toDataURL()}" alt="">` : rajz('u10'); }
    return hosKep;
  };
  // felszerelés: a Shopban megvett tárgyak közül helyenként egy; a hallgatói teszt egyelőre nélküle megy
  const vehetoE = (d, id) => !FELSZ[id].kell || !!d.legyozott[FELSZ[id].kell];
  const keznelVan = d => diak || typeof heroOf !== 'function' ? [] : heroOf(ki).owned.filter(id => FELSZ[id] && vehetoE(d, id));
  function valasztott(d) {
    const van = keznelVan(d), ki_ = {};
    for (const hely of Object.keys(FELSZ_HELY)) {
      const itt = van.filter(id => FELSZ[id].hely === hely).sort((a, b) => FELSZ[b].ar - FELSZ[a].ar), v = d.felsz?.[hely];
      const id = v === '' ? '' : itt.includes(v) ? v : itt[0] || '';
      if (id) ki_[hely] = id;
    }
    if (ITEMS[ki_.fegyver]?.two && ITEMS[ki_.vedelem]?.slot === 'pajzs') delete ki_.vedelem;   // kétkezes mellé nincs pajzs
    return ki_;
  }
  const kepTar = {};
  const targyKep = id => kepTar[id] ||= `<img src="${itemIcon(id, 36).toDataURL()}" alt="">`;
  let sajatFelsz = [];   // a folyó harcban viselt tárgyak
  const felszSor = (s, lista, j) => lista.length ? `<div class="felsz">${lista.map(id => {
    const w = FELSZ[id].fegyver && j.fegyver, mehet = w && s === 0 && A.soron === 0 && !foglalt && MOTOR.fegyverCelok(A).length;
    return `<button class="targy${mehet ? ' mehet' : ''}${w && !j.fegyver.toltes ? ' ures' : ''}" data-f="${s}" data-t="${id}" title="${ITEMS[id].name}: ${FELSZ[id].szoveg}">${targyKep(id)}${w ? `<i>${j.fegyver.toltes}</i>` : ''}</button>`;
  }).join('')}</div>` : '';
  function felszereles() {
    hatter('ej');
    const d = KARTYA_TAR.betolt(ki), mi = valasztott(d), van = keznelVan(d), gorg = $('.gorget')?.scrollTop, itt = !!$('.felszlista');
    const resz = Object.entries(FELSZ_HELY).map(([hely, nev]) => {
      const l = van.filter(id => FELSZ[id].hely === hely).sort((a, b) => FELSZ[a].ar - FELSZ[b].ar);
      return `<h3>${nev}</h3>` + (l.length ? l.map(id => `<button class="g ell${mi[hely] === id ? ' visel' : ''}" data-a="felsz-valt" data-id="${id}">${targyKep(id)}<span>${ITEMS[id].name}${mi[hely] === id ? ' ✓' : ''}<small>${FELSZ[id].szoveg}${ITEMS[id].two ? ' · kétkezes: pajzs nem vihető mellé' : ''}</small></span></button>`).join('') : '<p>Még nincs ilyen tárgyad. A Shop „Felszerelés” tábláján vehetsz.</p>');
    }).join('');
    kep.innerHTML = fej('🛡️ Felszerelés', 'menu') + `<div class="gorget"><div class="lista felszlista"><p>Helyenként egy tárgyat vihetsz a harcba. Koppintásra felveszed vagy leteszed. Az ellenfelek egy része is visel felszerelést.</p>${resz}</div></div>`;
    if (itt) $('.gorget').scrollTop = gorg;
  }
  function felszValt(id) {
    const d = KARTYA_TAR.betolt(ki), hely = FELSZ[id].hely, mi = valasztott(d);
    d.felsz ||= {};
    d.felsz[hely] = mi[hely] === id ? '' : id;
    // a pajzs és a kétkezes fegyver kizárja egymást: az utoljára választott marad
    if (ITEMS[id].two && ITEMS[mi.vedelem]?.slot === 'pajzs') d.felsz.vedelem = '';
    if (ITEMS[id].slot === 'pajzs' && ITEMS[mi.fegyver]?.two) d.felsz.fegyver = '';
    KARTYA_TAR.ment(); felszereles();
  }
  function lapHtml(id, x, extra = '', attr = '', proba = '') {
    const l = KARTYA.lapok[id], egys = l.tipus === 'egyseg';
    // dísz csak a saját lapokra kerül, a kórokozókéra és a még hiányzókra nem
    const dz = proba || (l.keszlet !== 'korok' && !extra.includes('nincs') ? viselt(KARTYA_TAR.betolt(ki), 'lap') : '');
    const jel = x ? [x.fagy && '❄️', x.mereg && '☠️', l.kulcs.includes('vedo') && '🛡️', l.kulcs.includes('ujjaszuletes') && !x.feltamadt && '✨', l.kulcs.includes('regeneral') && '➕'].filter(Boolean) : [];
    return `<div class="lap ${l.ritkasag || ''} ${l.keszlet === 'korok' ? 'keretes gotikus g' + (l.ar <= 2 ? 1 : l.ar <= 4 ? 2 : 3) : 'keretes'} ${extra}" ${attr} title="${l.nev}: ${l.szoveg}"><div class="mk">${x && mozog[x.u] > Date.now() && mozgoKep(id) ? `<img src="${mozgoKep(id)}" alt="">` : rajz(l.kep)}</div><div class="nv${/[A-Z]{3}/.test(l.nev) ? ' rov' : ''}${l.nev.length > 12 ? ' hosszu' : ''}">${l.nev}</div>` +
      (l.szoveg ? `<div class="hat">${l.szoveg}</div>` : '') +
      (x ? '' : `<div class="gomb ar">${l.ar}</div>${egys ? '' : '<div class="lr">varázslat</div>'}`) +
      (egys ? `<div class="gomb t">${x ? x.t : l.t}</div><div class="gomb e ${x && x.e < x.max ? 'serult' : ''}">${x ? x.e : l.e}</div>` : '') +
      (jel.length ? `<div class="jel">${jel.map(j => `<span>${j}</span>`).join('')}</div>` : '') + (dz ? `<i class="disz d-${dz}"></i>` : '') + '</div>';
  }
  const fej = (cim, vissza, jobb = '') => `<div class="fej"><button class="g" data-a="${vissza}">‹ Vissza</button><h2>${cim}</h2><span class="jobbak">${zeneGomb()}${jobb}</span></div>`;
  // ---------- zene: pályánként más; alapból néma, a készülék megjegyzi, ha bekapcsolták ----------
  const ZENE = { ej: 'menu_ejszaka', kor: 'kokor', dzsungel: 'dzsungel', ocean: 'ocean', ho: 'ho', lava: 'lava' };
  let zeneBe = false, zeneKell = 'ej', zeneSzol = '', hang = null, sav = null;
  try { zeneBe = localStorage.getItem('orarend.zene') === '1'; } catch {}
  const savok = {};
  const zeneGomb = () => `<button class="g" data-a="zene" aria-pressed="${zeneBe}" aria-label="${zeneBe ? 'Zene kikapcsolása' : 'Zene bekapcsolása'}">${zeneBe ? '🔊' : '🔇'}</button>`;
  async function zeneFriss() {
    if (!el) return;
    if (!zeneBe || document.hidden) { hang?.suspend(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    hang ||= new Ctx(); hang.resume();
    const nev = ZENE[zeneKell] || ZENE.ej;
    if (nev === zeneSzol) return;
    zeneSzol = nev;
    let puffer;
    try { puffer = savok[nev] ||= await hang.decodeAudioData(await (await fetch(nev + '.mp3')).arrayBuffer()); }
    catch { if (zeneSzol === nev) zeneSzol = ''; return; }   // hiányzó fájl vagy nincs net: csend marad
    if (!el || zeneSzol !== nev) return;
    sav?.stop();
    const erosito = hang.createGain(); erosito.gain.value = .6; erosito.connect(hang.destination);
    sav = hang.createBufferSource(); sav.buffer = puffer; sav.loop = true; sav.connect(erosito); sav.start();
  }
  function zeneValt() {
    zeneBe = !zeneBe;
    try { localStorage.setItem('orarend.zene', zeneBe ? '1' : '0'); } catch {}
    root.querySelectorAll('[data-a=zene]').forEach(g => g.outerHTML = zeneGomb());
    zeneFriss();
  }
  const lathatosag = () => zeneFriss();
  document.addEventListener('visibilitychange', lathatosag);
  const hatter = h => (zeneKell = h || 'ej', zeneFriss(), kep.style.backgroundImage = h ? `linear-gradient(${h === 'ej' ? '#0c081877,#0c081877' : '#0c081866,#0c081866'}),url(${KARTYA_KEPEK['bg_' + h]})` : '');

  // egy ellenfél legfeljebb kétszer ad lapot
  // gótikus ablakkeret a hősök paneljéhez: a miénk a legyőzött ellenfelek számával fejlődik, az ellenfélé a kórokozóéhoz igazodik
  // [sötét, kő/fém, fény, üveg fent, üveg lent]
  const HOS_SZIN = [
    ['#2a241f', '#8a7d6c', '#c9bda9', '#2a2633', '#121019'],   // 0: nyers kő
    ['#33200f', '#b0763a', '#f0c48a', '#3a2a22', '#15100d'],   // 1: bronz
    ['#1c2740', '#9fb2cc', '#eef5ff', '#1f3358', '#0c1326'],   // 2: ezüst
    ['#062b26', '#2fae8c', '#b8ffe6', '#0f4a44', '#07191c'],   // 3: smaragd
    ['#45290a', '#e0a82e', '#ffeaa0', '#3b2470', '#130c2b'],   // 4: arany, királykék üveg
    ['#4a1a05', '#ffc93c', '#fffbe0', '#7a1f4e', '#1d0a2e']];  // 5: királyi arany, bíbor üveg
  const ELLEN_SZIN = [
    ['#2e2405', '#c79a1c', '#ffe680', '#3a2f0a', '#120f04'],
    ['#2c070b', '#b8323c', '#ff9d8f', '#3d0d14', '#140407'],
    ['#14082c', '#7c4fd0', '#d5baff', '#22104a', '#0b0519'],
    ['#06242c', '#3f9fb0', '#c4f6ff', '#0d3a44', '#051418'],
    ['#140806', '#5a3a34', '#ff8a2a', '#3a1004', '#0d0403'],
    ['#2a0a08', '#d8603c', '#ffc9a0', '#4a160c', '#180704'],   // RA
    ['#14162a', '#7c82b0', '#ff7a8a', '#262a4a', '#0a0b16'],   // SLE
    ['#2a0816', '#a8486c', '#ffc0d8', '#40102a', '#16040c'],   // colon
    ['#1a0630', '#a060e0', '#ffe066', '#36106a', '#100322']];  // ALL
  function hosKeret(szint, [so, ko, fe, u1, u2], H, gonosz) {
    const P = (d, f = 'none', st = so, w = .9) => `<path d="${d}" fill="${f}" stroke="${st}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
    const K = (x, y, r, f = ko, st = so, w = .8) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${st}" stroke-width="${w}"/>`;
    const karej = (x, y, r, n) => K(x, y, r, so, ko, 1.6) + Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI - Math.PI / 2; return K((x + Math.cos(a) * r * .52).toFixed(1), (y + Math.sin(a) * r * .52).toFixed(1), (r * .36).toFixed(1), u1, fe, .6); }).join('') + K(x, y, r * .2, fe, so, .5);
    const S = 50, A = 17;   // váll- és csúcsmagasság
    const iv = (x, y) => `M${x} ${H - 8}V${S}C${x} ${S - 20} ${30} ${y + 8} 50 ${y}C70 ${y + 8} ${100 - x} ${S - 20} ${100 - x} ${S}V${H - 8}`;
    let g = `<defs><linearGradient id="u" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${u1}"/><stop offset="1" stop-color="${u2}"/></linearGradient></defs>`;
    g += `<rect width="100" height="${H}" fill="${so}"/>` + P(iv(9, A) + 'Z', 'url(#u)', so, 1);
    // ólomüveg osztás: minél magasabb a fokozat, annál gazdagabb
    if (szint >= 2) g += P(`M50 ${A + 3}V${H - 8}`, 'none', ko, .7).replace('/>', ' opacity=".35"/>') + P(`M9 ${S + 22}Q29.5 ${S - 4} 50 ${S + 22}Q70.5 ${S - 4} 91 ${S + 22}`, 'none', ko, .8).replace('/>', ' opacity=".4"/>');
    if (szint >= 4) g += P([0, 1, 2, 3, 4, 5].map(i => `M9 ${S + 12 + i * 22}l82 44M91 ${S + 12 + i * 22}l-82 44`).join(''), 'none', fe, .4).replace('/>', ' opacity=".16"/>');
    // ív: kőkeret, belső fénycsík, második bordák
    g += P(iv(9, A), 'none', ko, 4.6) + P(iv(11.6, A + 3.2), 'none', fe, .8);
    if (szint >= 1) g += P(iv(5, A - 5), 'none', ko, 1.8);
    if (szint >= 3) g += P(iv(2, A - 9), 'none', fe, .7);
    // oszlopok fejezettel és lábazattal
    const osz = [`M1.5 ${S}h11l-1.5 4h-8Z`, `M1 ${S - 3}h12v3H1Z`, `M2.5 ${H - 13}h9l1.5 5H1Z`];
    if (szint >= 1) for (const t of [0, 1]) g += `<g${t ? ' transform="matrix(-1 0 0 1 100 0)"' : ''}>` + osz.map((d, i) => P(d, i === 1 ? fe : ko)).join('') + (szint >= 2 ? P(`M3 ${(S + H) / 2}h8v3H3Z`, ko) : '') + (szint >= 4 ? K(7, (S + H) / 2 + 1.5, 2.4, gonosz ? fe : '#e8384f', fe) : '') + '</g>';
    // sarokdíszek (timpanon)
    const sarok = (x, y) => szint >= 4 ? karej(x, y, 10, 6) : szint === 3 ? karej(x, y, 9, 4) : szint === 2 ? karej(x, y, 8, 3) : szint === 1 ? K(x, y, 5, u1, ko, 1.8) + K(x, y, 1.6, fe) : '';
    g += sarok(15, 17) + sarok(85, 17);
    // csúcsdísz
    if (szint === 0) g += P(`M45 ${A - 4}h10l-2 7h-6Z`, ko);
    if (szint >= 1) g += P(`M50 ${A - 13}l4 6l-4 8l-4 -8Z`, fe);
    if (szint >= 2) g += P(`M46 ${A - 5}q-8 -1 -9 -7q7 0 9 4M54 ${A - 5}q8 -1 9 -7q-7 0 -9 4`, ko);
    if (szint >= 3) g += [[26, A + 6], [34, A - 1], [66, A - 1], [74, A + 6]].map(([x, y]) => P(`M${x} ${y + 2}q-4 -1 -3 -6q3 0 3 3q0 -3 3 -3q1 5 -3 6Z`, ko, so, .6)).join('');
    if (szint >= 4) for (const x of [2.5, 97.5]) g += P(`M${x - 2.5} ${S - 3}V${S - 13}L${x} ${S - 24}L${x + 2.5} ${S - 13}V${S - 3}Z`, ko) + K(x, S - 25, 1.6, fe);
    if (szint >= 5) g += P(`M37 11L36 1L43 5L50 0L57 5L64 1L63 11Z`, ko) + P('M38 11h24v3H38Z', fe) + K(50, 8, 2.6, '#e8384f', fe) + K(42, 9, 1.5, '#5ad2ff', fe, .5) + K(58, 9, 1.5, '#5ad2ff', fe, .5);
    // könyöklő
    g += P(`M0 ${H - 8}H100V${H}H0Z`, ko) + P(`M1 ${H - 6}H99`, 'none', fe, .8);
    if (szint >= 2) g += [14, 32, 50, 68, 86].map(x => P(`M${x - 6} ${H - .5}v-1.5q6 -6 12 0v1.5`, 'none', so, 1)).join('');
    if (szint >= 5) g += [23, 41, 59, 77].map(x => K(x, H - 4, 1.4, '#e8384f', fe, .4)).join('');
    // a kórokozóké tüskés
    if (gonosz) {
      const t = (x, y, dx, dy) => P(`M${x - dy * .35} ${y + dx * .35}L${x + dx} ${y + dy}L${x + dy * .35} ${y - dx * .35}Z`, ko, so, .6);
      g += t(22, A + 11, -8, -9) + t(78, A + 11, 8, -9);
      if (szint >= 2) g += t(8, S + 26, 8, -3) + t(92, S + 26, -8, -3) + t(8, H - 36, 8, -3) + t(92, H - 36, -8, -3);
      if (szint >= 4) g += t(36, A + 3, -5, -12) + t(64, A + 3, 5, -12);
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 ${H}" preserveAspectRatio="none">${g}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }
  function hosKeretek() {
    const d = KARTYA_TAR.betolt(ki), szint = Math.min(5, KARTYA.ellenfelek.filter(e => d.legyozott[e.id]).length), i = Math.max(0, KARTYA.ellenfelek.indexOf(ellen));
    const rak = (sel, sz, szin, H, gonosz) => { const e = $(sel); e.classList.add('ablak'); e.classList.toggle('teljes', !gonosz && sz >= 5); e.style.setProperty('--keret', hosKeret(sz, szin, H, gonosz)); e.style.setProperty('--ko', szin[1]); e.style.setProperty('--sotet', szin[4]); };
    rak('#eh', i + 1, ELLEN_SZIN[i], 210, true);
    rak('#sh', szint, HOS_SZIN[szint], 146, false);
  }
  const JUTALMAS = 2;
  // a hallgatónál az ellenfelek a beolvasott órákkal is nyílnak
  const diak = typeof TEST_STUDENT === 'string' && ki === TEST_STUDENT;
  // a belgyógyászati ellenfelek (oktato) csak az oktatóknak látszanak; a lista végén állnak
  const ellenDb = KARTYA.ellenfelek.filter(e => !(diak && e.oktato)).length;
  const eletE = e => (!diak && e.oktatoElet) || e.elet;   // az oktatóknál néhány ellenfél kevesebb életerővel indul
  const oraKell = i => diak ? Math.max(0, diakNeed(i)) : 0;
  const oraMegvan = i => !diak || diakLessons().have >= oraKell(i);
  const nyitvaE = (d, i) => (i === 0 || !!d.legyozott[KARTYA.ellenfelek[i - 1].id]) && oraMegvan(i);
  // ---------- shop (hallgatóknak): az összes lap és a pörgetés ----------
  function bolt() {
    jatekSzam++; A = null; foglalt = false; hatter('ej');
    const d = KARTYA_TAR.betolt(ki), gorg = $('.gorget')?.scrollTop, itt = !!$('.bolt');
    let hiany = 0;
    const csoport = KARTYA.keszletek.filter(k => k.gyujtheto !== false && !(k.oktato && diak)).map(k => {
      const lapok = k.lapok.map(l => KARTYA.lapok[l.id]).filter(l => l.gyujtheto).sort((a, b) => a.ar - b.ar);
      const van = lapok.reduce((s, l) => s + Math.min(d.gy[l.id] || 0, KARTYA.maxPeldany(l.id)), 0), ossz = lapok.reduce((s, l) => s + KARTYA.maxPeldany(l.id), 0);
      hiany += ossz - van;
      return `<h3>${k.nev} – ${van}/${ossz}</h3><div class="racs">` + lapok.map(l => {
        const t = Math.min(d.gy[l.id] || 0, KARTYA.maxPeldany(l.id));
        return `<div>${lapHtml(l.id, null, t ? '' : 'nincs', `data-a="leiras" data-id="${l.id}"`)}<div class="db"><span style="margin:auto;opacity:${t ? 1 : .6}">${t ? `${t}/${KARTYA.maxPeldany(l.id)}` : 'hiányzik'}</span></div></div>`;
      }).join('') + '</div>';
    }).join('');
    const penz = diakBalance(), ar = DIAK.porgetes, lehet = penz >= ar && hiany > 0 && !d.var;
    kep.innerHTML = fej('🛒 Shop', 'kilep', `<b class="penz">🪙 ${penz}</b>`) +
      `<div class="gorget bolt"><div class="lista">${d.var ? '<button class="g f" data-a="sorsol">🎁 Új lap vár rád – válassz!</button>' : ''}<button class="g f" data-a="porget" ${lehet ? '' : 'disabled'}>🎰 Pörgetés – ${ar} tallér</button><button class="g f" data-a="diszek">✨ Díszek${diszNyitva(d) ? '' : ' 🔒'}</button>` +
      `<p style="text-align:center">${!hiany ? 'Minden lapot összegyűjtöttél!' : `Még ${hiany} lap hiányzik.${penz < ar ? ' Tallért az órák achievementjeiért kapsz.' : ''}`}</p></div>` +
      `<p id="leiras" style="text-align:center">Koppints egy lapra a leírásához.</p>${csoport}</div>`;
    if (itt) $('.gorget').scrollTop = gorg;
  }
  function porget() {
    const d = KARTYA_TAR.betolt(ki);
    if (d.var || !diakSpend()) return;
    KARTYA_TAR.jutalom(ki, 1);
    bolt();
    sorsKepernyo(null);
  }

  // ---------- díszek: csak kinézet; akkor vehetők meg, ha már minden ellenfelet legyőzött ----------
  const disz = d => d.disz ||= { veve: {}, lap: '', hat: '' };
  const diszMegvan = (d, x) => diak ? !!disz(d).veve[x.id] : bought(ki).includes('disz.' + x.id);
  const diszNyitva = d => KARTYA.ellenfelek.slice(0, ellenDb).every(e => d.legyozott[e.id]);
  const penzem = () => diak ? diakBalance() : balance(ki) / 10;
  const penzSzoveg = n => String(n).replace('.', ',');
  // a viselt dísz csak akkor látszik, ha tényleg megvette
  function viselt(d, fajta) { const x = DISZEK.find(x => x.fajta === fajta && x.id === disz(d)[fajta]); return x && diszMegvan(d, x) ? x.id : ''; }
  function diszFrissit() { const h = viselt(KARTYA_TAR.betolt(ki), 'hat'); for (const x of DISZEK) if (x.fajta === 'hat') kep.classList.toggle('hat-' + x.id, x.id === h); }
  function diszek() {
    hatter('ej');
    const d = KARTYA_TAR.betolt(ki), nyitva = diszNyitva(d), gorg = $('.gorget')?.scrollTop, itt = !!$('.diszek');
    const vert = KARTYA.ellenfelek.slice(0, ellenDb).filter(e => d.legyozott[e.id]).length;
    const sor = x => {
      const van = diszMegvan(d, x), rajta = van && disz(d)[x.fajta] === x.id;
      const minta = x.fajta === 'lap' ? lapHtml('varazslo', null, '', '', x.id) : `<div class="hatlap minta-${x.id}"></div>`;
      const gomb = rajta ? `<button class="g" data-a="disz-le" data-id="${x.id}">✓ Viseled – levétel</button>`
        : van ? `<button class="g f" data-a="disz-fel" data-id="${x.id}">Felveszem</button>`
        : `<button class="g f" data-a="disz-vesz" data-id="${x.id}" ${nyitva && penzem() >= x.ar ? '' : 'disabled'}>${nyitva ? '' : '🔒 '}${x.ar} tallér</button>`;
      return `<div class="diszelem${nyitva ? '' : ' zarva'}">${minta}<b>${x.nev}</b><small>${x.leiras}</small>${gomb}</div>`;
    };
    kep.innerHTML = fej('✨ Díszek', 'menu', `<b class="penz">🪙 ${penzSzoveg(penzem())}</b>`) +
      `<div class="gorget diszek"><p style="text-align:center">${nyitva ? 'A díszek csak a kinézetet változtatják, a harcban nem adnak előnyt.' : `🔒 Akkor vásárolhatók, ha minden ellenfelet legyőztél (${vert}/${ellenDb}).`}</p>` +
      `<h3>Lapdíszek</h3><div class="racs">${DISZEK.filter(x => x.fajta === 'lap').map(sor).join('')}</div><h3>Hátlapok</h3><div class="racs">${DISZEK.filter(x => x.fajta === 'hat').map(sor).join('')}</div></div>`;
    if (itt) $('.gorget').scrollTop = gorg;
  }
  function diszMuvelet(a, id) {
    const d = KARTYA_TAR.betolt(ki), x = DISZEK.find(x => x.id === id);
    if (!x) return;
    if (a === 'disz-vesz') {
      if (!diszNyitva(d) || diszMegvan(d, x) || penzem() < x.ar) return;
      if (diak ? !diakSpend(x.ar) : !buy(ki, 'disz.' + x.id, x.ar * 10)) return;
      if (diak) disz(d).veve[x.id] = 1;
      disz(d)[x.fajta] = x.id;
    } else if (a === 'disz-fel' && diszMegvan(d, x)) disz(d)[x.fajta] = x.id;
    else if (a === 'disz-le') disz(d)[x.fajta] = '';
    KARTYA_TAR.ment(); diszFrissit(); diszek();
  }

  // ---------- kihívások: ha már minden ellenfél elesett; két ellenfél egymás után, a hős életereje átjön ----------
  const KIHIVASOK = [
    { id: 'kettos', nev: 'Kettős fertőzés', par: ['mssa', 'mrsa'] },
    { id: 'lazas', nev: 'Lázas ügyelet', par: ['blast', 'covid'] },
    { id: 'immun', nev: 'Immunszupprimált beteg', par: ['cre', 'ra'] },
    { id: 'neutro', nev: 'Neutropéniás láz', par: ['cre', 'all'] },
    { id: 'vizit', nev: 'Nagyvizit', par: ['sle', 'colon'] }];
  const KIH_GYOGYUL = 10, KIH_EROSEBB = 1.15;   // a kihívásban az ellenfélnek 15%-kal több az életereje
  let kihivas = null;   // { k, n: hányadik ellenfél, elet: ennyi életerővel indul }
  const ellenfel = id => KARTYA.ellenfelek.findIndex(e => e.id === id);
  const kihLista = () => KIHIVASOK.filter(k => k.par.every(id => ellenfel(id) >= 0 && ellenfel(id) < ellenDb));
  function kihSorok(d, n) {
    const nyitva = diszNyitva(d);
    return `<h3>⚔️ Kihívások</h3><p>${nyitva ? `Két ellenfél egymás után. Az életerőd átjön a második harcra, és közben ${KIH_GYOGYUL}-et gyógyulsz. Itt az ellenfelek erősebbek: 15%-kal több az életerejük.` : '🔒 Akkor nyílnak meg, ha minden ellenfelet legyőztél.'}</p>` +
      kihLista().map(k => `<button class="g ell${nyitva ? '' : ' zarva'}" data-a="kihivas" data-id="${k.id}" ${nyitva && n === KARTYA.szabaly.pakli ? '' : 'disabled'}>${rajz(KARTYA.ellenfelek[ellenfel(k.par[0])].kep)}${rajz(KARTYA.ellenfelek[ellenfel(k.par[1])].kep)}<span>${k.nev}${d.kihivas?.[k.id] ? ' 🏆' : ''}<small>${k.par.map(id => KARTYA.ellenfelek[ellenfel(id)].nev).join(' → ')}</small></span></button>`).join('');
  }
  function kihIndul(id) {
    const k = kihLista().find(k => k.id === id);
    if (!k || !diszNyitva(KARTYA_TAR.betolt(ki))) return;
    kihivas = { k, n: 0, elet: null };
    harc(ellenfel(k.par[0]), true);
  }
  function kihTovabb() {
    if (!kihivas) return menu();
    harc(ellenfel(kihivas.k.par[kihivas.n]), true);
  }
  function kihVege(gy) {
    const { k, n } = kihivas, kesz = gy && n === k.par.length - 1;
    const t = document.createElement('div'); t.className = 'takaro';
    let gombok = '';
    if (kesz) {
      const d = KARTYA_TAR.betolt(ki); (d.kihivas ||= {})[k.id] = 1; KARTYA_TAR.ment(); KARTYA_TAR.osszevet(ki);
      t.innerHTML = `<h2>🏆 Kihívás teljesítve!</h2><p>${k.nev}</p>`;
      kihivas = null;
    } else if (gy) {
      kihivas.n++; kihivas.elet = Math.min(A.j[0].maxElet, A.j[0].elet + KIH_GYOGYUL);
      const kov = KARTYA.ellenfelek[ellenfel(k.par[kihivas.n])];
      t.innerHTML = `<h2>${kihivas.n}/${k.par.length} kész</h2><p>Következik: ${kov.nev}. ${kihivas.elet} életerővel indulsz.</p>`;
      gombok = '<button class="g f" data-a="kih-tovabb">Tovább</button>';
    } else {
      t.innerHTML = `<h2>A kihívás most nem sikerült</h2><p>${k.nev}: elölről kezdheted.</p>`;
      gombok = `<button class="g f" data-a="kihivas" data-id="${k.id}">Újra</button>`;
      kihivas = null;
    }
    t.innerHTML += `<div class="sor"><button class="g" data-a="menu">Aréna</button>${gombok}</div>`;
    kep.append(t);
  }

  // ---------- menü ----------
  function menu() {
    if (meghivas) {
      const kod = meghivas; meghivas = '';
      if (jatszmak().some(p => p.kod === kod)) return parbajCsatlakozik(kod);
      beirt = kod.slice(0, PARBAJ.HOSSZ);
      return parbajMenu('Meghívást kaptál. A kód be van írva, koppints lent a „Belépek” gombra.');
    }
    if (opt?.bolt) return bolt();
    if (opt?.porget) {   // az oktatói Shop polcáról: csak a sorsolás
      hatter('ej'); kep.innerHTML = fej('🎁 Pörgetés', 'kilep');
      if (!sorsKepernyo(null)) kilep();
      return;
    }
    parbajZar(); jatekSzam++; A = null; foglalt = false; hatter('ej');
    const d = KARTYA_TAR.betolt(ki), n = KARTYA_TAR.db(d.pakli);
    const sorok = KARTYA.ellenfelek.slice(0, ellenDb).map((e, i) => {
      const nyitva = nyitvaE(d, i), gyozelem = d.legyozott[e.id] || 0;
      const mi = !(i === 0 || d.legyozott[KARTYA.ellenfelek[i - 1].id]) ? 'Előbb győzd le az előzőt'
        : !oraMegvan(i) ? `🔒 A ${oraKell(i)}. órától (most: ${diakLessons().have})`
        : `${eletE(e)} életerő · ${gyozelem < JUTALMAS ? `még ${JUTALMAS - gyozelem} győzelem ad lapot` : 'több lapot nem ad'}`;
      return `<button class="g ell" data-a="harc" data-i="${i}" ${nyitva && n === KARTYA.szabaly.pakli ? '' : 'disabled'}>${rajz(e.kep)}<span>${e.nev}<small>${mi}</small></span></button>`;
    }).join('');
    kep.innerHTML = fej('🃏 Aréna', 'kilep', '<button class="g" data-a="sugo">?</button>') +
      `<div class="gorget"><div class="lista">${d.var ? '<button class="g f" data-a="sorsol">🎁 Új lap vár rád – válassz!</button>' : ''}<div class="gombsor">${diak ? '' : `<button class="g f" data-a="parbaj">⚔️ Párbaj egymás ellen${jatszmak().some(p => !p.rejtve) ? '<small>vannak játszmáid</small>' : ''}</button>`}<button class="g f" data-a="gyujtemeny">📚 Pakli (${n}/${KARTYA.szabaly.pakli})</button>${diak ? '' : `<button class="g f" data-a="felszereles">🛡️ Felszerelés (${Object.keys(valasztott(d)).length}/3)</button>`}</div>${n === KARTYA.szabaly.pakli ? '' : '<p>A harchoz állíts össze egy teljes paklit.</p>'}${sorok}${kihSorok(d, n)}</div></div>`;
  }
  function sugo() {
    const t = document.createElement('div'); t.className = 'takaro';
    const S = KARTYA.szabaly;
    t.innerHTML = `<h2>Szabályok</h2><p>Nyersz, ha az ellenfél hőse 0 életerőre fogy. A tied ${S.hosElet} életerővel indul.</p>
<p>A manád körönként eggyel nő (legfeljebb ${S.maxMana}). A lapok bal felső száma az ár.</p>
<p>Az asztalon legfeljebb ${S.helyek} egység lehet. A frissen kijátszott egység csak a következő körtől támad. Koppints a zölden világító egységre, majd a célpontra.</p>
<p>🛡️ védő: amíg él, a hőse nem támadható · ✨ egyszer feltámad · ☠️ mérgezett · ❄️ fagyott · ➕ regenerál</p>
${diak ? '' : '<p>Felszerelés: a Shopban vett tárgyakból helyenként egyet vihetsz. A pajzspontok (🛡) az életerő előtt fogynak. A fegyverre koppintva körönként egyszer sebezhetsz, amíg van töltete.</p>'}
<p>Győzelem után három lapot sorsol a játék, és egyet elvihetsz. Egy ellenfél legyőzése kétszer ad új lapot, utána már nem.</p><button class="g" data-a="bezar">Rendben</button>`;
    kep.append(t);
  }
  // ---------- gyűjtemény ----------
  function gyujtemeny() {
    hatter('ej');
    const d = KARTYA_TAR.betolt(ki), n = KARTYA_TAR.db(d.pakli), gorg = $('.gorget')?.scrollTop, itt = !!$('.racs');
    const csoport = KARTYA.keszletek.filter(k => k.gyujtheto !== false && !(k.oktato && diak)).map(k => {
      const lapok = k.lapok.map(l => KARTYA.lapok[l.id]).filter(l => l.gyujtheto).sort((a, b) => a.ar - b.ar);
      const van = lapok.reduce((s, l) => s + Math.min(d.gy[l.id] || 0, KARTYA.maxPeldany(l.id)), 0), ossz = lapok.reduce((s, l) => s + KARTYA.maxPeldany(l.id), 0);
      return `<h3>${k.nev} – ${van}/${ossz} lap összegyűjtve</h3>` + (lapok.every(l => KARTYA.sorsolhato(l, d)) ? '' : '<p style="text-align:center">🔒 Ezek a lapok a COVID-19 hullám legyőzése után sorsolhatók.</p>') + `<div class="racs">` + lapok.map(l => {
        const t = d.gy[l.id] || 0, p = d.pakli[l.id] || 0;
        return `<div>${lapHtml(l.id, null, t ? '' : 'nincs', `data-a="leiras" data-id="${l.id}"`)}<div class="db">` +
          (t ? `<button class="g" data-a="le" data-id="${l.id}" ${p ? '' : 'disabled'}>−</button><span>${p}/${t}</span><button class="g" data-a="fel" data-id="${l.id}" ${p < t && n < KARTYA.szabaly.pakli ? '' : 'disabled'}>+</button>` : '<span style="margin:auto;opacity:.6">hiányzik</span>') + '</div></div>';
      }).join('') + '</div>';
    }).join('');
    kep.innerHTML = fej(`Pakli: ${n}/${KARTYA.szabaly.pakli}`, 'menu', `<button class="g" data-a="auto" ${n < KARTYA.szabaly.pakli ? '' : 'disabled'}>Kiegészít</button>`) +
      `<div class="gorget"><p id="leiras" style="text-align:center">Koppints egy lapra a leírásához. A − és + gombbal rakd össze a paklit.</p>${csoport}</div>`;
    if (itt) $('.gorget').scrollTop = gorg;
  }
  function kiegeszit() {
    const d = KARTYA_TAR.betolt(ki);
    const sor = Object.keys(d.gy).filter(id => KARTYA.lapok[id]).sort((a, b) => KARTYA.lapok[a].ar - KARTYA.lapok[b].ar);
    for (let volt = true; volt && KARTYA_TAR.db(d.pakli) < KARTYA.szabaly.pakli;) {
      volt = false;
      for (const id of sor) if (KARTYA_TAR.db(d.pakli) < KARTYA.szabaly.pakli && (d.pakli[id] || 0) < d.gy[id]) { d.pakli[id] = (d.pakli[id] || 0) + 1; volt = true; }
    }
    KARTYA_TAR.ment();
  }
  // ---------- párbaj egy másik játékos ellen ----------
  // A saját hős mindig a 0. helyen látszik; a vendég oldalán ehhez az állást és a lépéseket tükrözzük.
  const PARBAJ_KULCS = 'orarend.parbajok';
  let duel = null;   // { kod, en: 'h'|'v', tukros, n: eddigi lépések, fordulo: a mostani kör kezdetét jelző időbélyeg kulcsa, ora: határidő, szoba, stop }
  const HATAROK = [[0, 'Élő játék', 'mindketten most játszotok'], [12, 'Levelező – 12 óra', 'körönként'], [24, 'Levelező – 1 nap', 'körönként'], [72, 'Levelező – 3 nap', 'körönként']];
  const NAP = 864e5;
  // a saját játszmáim ezen a készüléken
  const osszesJatszma = () => { try { const l = JSON.parse(localStorage.getItem(PARBAJ_KULCS)); return Array.isArray(l) ? l : []; } catch { return []; } };
  const jatszmak = () => osszesJatszma().filter(p => p.ki === ki);
  const jatszmaMent = (kod, adat) => {
    const l = osszesJatszma(), i = l.findIndex(p => p.ki === ki && p.kod === kod);
    if (!adat) { if (i >= 0) l.splice(i, 1); } else if (i >= 0) Object.assign(l[i], adat); else l.unshift({ kod, ki, t: Date.now(), ...adat });
    try { localStorage.setItem(PARBAJ_KULCS, JSON.stringify(l)); } catch {}
  };
  function parbajZar() { duel?.stop?.(); clearInterval(duel?.ora_); duel = null; }
  let parbajFelsz = true, parbajOra = 24, beirt = '', meghivas = opt?.parbaj || '';
  const kodMezo = () => Array.from({ length: PARBAJ.HOSSZ }, (_, i) => `<span>${beirt[i] || ''}</span>`).join('');
  // saját betűgombok: az elforgatott arénában a telefon billentyűzete félreállna
  function betu(b) { beirt = b ? (beirt + b).slice(0, PARBAJ.HOSSZ) : beirt.slice(0, -1); $('.kodbe').innerHTML = kodMezo(); }
  const hatraSzoveg = ms => ms <= 0 ? 'lejárt' : ms >= 2 * NAP ? `${Math.floor(ms / NAP)} nap` : ms >= 3600e3 ? `${Math.floor(ms / 3600e3)} óra ${Math.floor(ms / 60000) % 60} perc` : `${Math.max(1, Math.floor(ms / 60000))} perc`;
  const ertesit = () => typeof parbajPush === 'object' ? parbajPush : null;
  let ertesitUzenet = '';
  const ertesitSor = () => {
    const p = ertesit(); if (!p) return '';
    return (p.be() ? '<p>🔔 Értesítést kapsz, ha te jössz, és a levelező játékban kb. 1 órával a határidő előtt.</p><button class="g" data-a="pb-ertesit-ki">Értesítés kikapcsolása</button>'
      : p.lehet() ? '<button class="g f" data-a="pb-ertesit">🔔 Szólj, ha én jövök</button>'
      : '<p>Értesítés ebben a böngészőben nem kérhető. iPhone-on a Főképernyőre tett appból lehet.</p>') + (ertesitUzenet ? `<p role="status">${ertesitUzenet}</p>` : '');
  };
  function parbajMenu(uzen = '') {
    parbajZar(); jatekSzam++; A = null; foglalt = false; hatter('ej');
    const d = KARTYA_TAR.betolt(ki), teli = KARTYA_TAR.db(d.pakli) === KARTYA.szabaly.pakli, lista = jatszmak().filter(p => !p.rejtve);
    kep.innerHTML = fej('⚔️ Párbaj', 'menu') + `<div class="gorget"><div class="lista parbaj">
<p>Ketten játszhattok, mindenki a saját telefonján, a saját paklijával. A párbajért nem jár lap és tallér.</p>
${uzen ? `<p role="alert"><b>${uzen}</b></p>` : ''}
${lista.length ? '<h3>Játszmáim</h3>' + lista.map(p => `<div class="jatszma"><button class="g f" data-a="pb-folytat" data-id="${p.kod}"><b>${p.kod}</b><small data-allapot="${p.kod}">…</small></button><button class="g" data-a="pb-rejt" data-id="${p.kod}" aria-label="Eltávolítás a listából" hidden>✕</button></div>`).join('') : ''}
${ertesitSor()}
${teli ? '' : '<p>A párbajhoz állíts össze egy teljes paklit.</p>'}
<h3>Meghívok valakit</h3>
<div class="valaszto">${HATAROK.map(([o, nev, al]) => `<button class="g${parbajOra === o ? ' f' : ''}" data-a="pb-ora" data-id="${o}" aria-pressed="${parbajOra === o}">${nev}<small>${al}</small></button>`).join('')}</div>
<button class="g" data-a="pb-felsz" aria-pressed="${parbajFelsz}">${parbajFelsz ? '🛡️ Felszereléssel' : '✋ Felszerelés nélkül'} – koppintásra vált</button>
<button class="g f" data-a="pb-nyit" ${teli ? '' : 'disabled'}>Szobát nyitok</button>
<h3>Meghívtak</h3>
${typeof atvScan === 'function' ? `<button class="g f" data-a="pb-qr" ${teli ? '' : 'disabled'}>📷 QR-kód beolvasása</button><p>vagy írd be a kódot:</p>` : ''}
<div class="kodbe" role="status" aria-label="A beírt szobakód">${kodMezo()}</div>
<div class="betuk">${[...PARBAJ.BETUK].map(b => `<button class="g" data-a="betu" data-id="${b}">${b}</button>`).join('')}<button class="g torol" data-a="betu-le" aria-label="Utolsó betű törlése">⌫</button></div>
<button class="g f" data-a="pb-belep" ${teli ? '' : 'disabled'}>Belépek</button></div></div>`;
    jatszmaAllapotok(lista);
  }
  // a lista feliratai: minden szobát lekérünk és végigszámolunk; a 30 napnál régebbieket töröljük
  async function jatszmaAllapotok(lista) {
    const sz = jatekSzam;
    for (const p of lista) {
      let szoba, szoveg = 'most nem érhető el', kesz = false, teJossz = false;
      try {
        szoba = await PARBAJ.olvas(p.kod);
        if (Date.now() - p.t > 30 * NAP + 3600e3) { await PARBAJ.torol(p.kod); jatszmaMent(p.kod, null); szoveg = 'törölve (30 napnál régebbi)'; }
        else if (!szoba?.host) { szoveg = 'már nem létezik'; kesz = true; }
        else {
          const x = allas(szoba, p.en);
          kesz = !!x.vege || x.rossz;
          if (x.rossz) szoveg = 'a lapok azóta változtak, nem folytatható';
          else if (x.vege) szoveg = x.vege.elmarad ? 'visszavonva' : x.vege.gy === null ? 'döntetlen' : (x.vege.gy ? '🏆 győzelem' : 'vereség') + (x.vege.ok === 'ido' ? ' (lejárt az idő)' : x.vege.ok === 'feladas' ? ' (feladás)' : '');
          else if (!x.A) szoveg = p.en === 'h' ? 'még nem lépett be senki' : 'csatlakozás…';
          else { teJossz = x.A.soron === 0; szoveg = (teJossz ? '➡️ Te jössz' : 'Az ellenfél jön') + (x.ora && x.kezdet ? ` · ${hatraSzoveg(x.kezdet + x.ora * 3600e3 - Date.now())}` : ' · élő'); }
        }
      } catch {}
      if (!el || sz !== jatekSzam) return;
      const s = $(`[data-allapot="${p.kod}"]`); if (!s) continue;
      s.textContent = szoveg; s.parentElement.classList.toggle('mehet', teJossz);
      s.parentElement.nextElementSibling.hidden = !kesz;
    }
  }
  const sajatCsomag = felszereles => {
    const d = KARTYA_TAR.betolt(ki);
    return { p: { ...d.pakli }, f: felszereles ? Object.values(valasztott(d)) : [] };
  };
  // a másik féltől érkező pakli és felszerelés ellenőrzése
  function jo(c) {
    const p = Object.entries(c?.p || {});
    return p.every(([id, n]) => KARTYA.lapok[id]?.gyujtheto && n > 0 && n <= KARTYA.maxPeldany(id)) && p.reduce((a, [, n]) => a + n, 0) === KARTYA.szabaly.pakli &&
      Array.isArray(c.f) && c.f.every(id => FELSZ[id]) && new Set(c.f.map(id => FELSZ[id].hely)).size === c.f.length;
  }
  // a szoba teljes állása az én szemszögemből (a saját hős a 0. helyen)
  function allas(szoba, en) {
    let h, v;
    try { h = JSON.parse(szoba.host); v = szoba.vendeg ? JSON.parse(szoba.vendeg) : null; } catch { return { rossz: true }; }
    const feladta = szoba.felad?.[en === 'h' ? 'v' : 'h'] ? true : szoba.felad?.[en] ? false : null;
    if (!v) return { h, ora: h.o || 0, vege: feladta !== null ? { elmarad: true } : null };
    if (h.v !== PARBAJ.verzio() || !jo(h) || !jo(v)) return { rossz: true };
    // ki kezd: a sorsolt magon múlik; a 0. játékos kezd
    const hostHely = h.mag & 1, paklik = [], felsz = [];
    paklik[hostHely] = h.p; paklik[1 - hostHely] = v.p; felsz[hostHely] = h.f; felsz[1 - hostHely] = v.f;
    const tukros = (en === 'h' ? hostHely : 1 - hostHely) === 1;
    const A_ = MOTOR.uj({ paklik, mag: h.mag, felsz: felsz.map(l => l.map(id => FELSZ[id])) });
    if (tukros) PARBAJ.tukorAllas(A_);
    const x = { h, v, A: A_, tukros, ora: h.o || 0, n: 0, fordulo: 'v', vege: null };
    for (let s; A_.gyoztes === null && (s = szoba.lepesek?.['l' + x.n]); x.n++) {
      if (PARBAJ.lejart(szoba.ido?.[x.fordulo], szoba.ido?.['l' + x.n], x.ora)) { x.vege = { gy: A_.soron === 1, ok: 'ido' }; break; }
      const ki_ = A_.soron;
      let m; try { m = JSON.parse(s); } catch {}
      if (!m || !MOTOR.lep(A_, tukros ? PARBAJ.tukor(m) : m)) return { rossz: true };
      if (A_.soron !== ki_) x.fordulo = 'l' + x.n;
    }
    x.kezdet = szoba.ido?.[x.fordulo];
    if (!x.vege) {
      if (A_.gyoztes !== null) x.vege = { gy: A_.gyoztes === -1 ? null : A_.gyoztes === 0, ok: 'jatek' };
      else if (feladta !== null) x.vege = { gy: feladta, ok: 'feladas' };
      else if (PARBAJ.lejart(x.kezdet, Date.now() - PARBAJ.RAHAGY, x.ora)) x.vege = { gy: A_.soron === 1, ok: 'ido' };
    }
    return x;
  }
  let pbDolgozik = false;
  async function pbMuvelet(f) {
    if (pbDolgozik) return;
    pbDolgozik = true; const sz = jatekSzam;
    root.querySelectorAll('[data-a^=pb-]').forEach(g => g.disabled = true);
    try { await f(() => el && sz === jatekSzam); }
    catch (e) { if (el && sz === jatekSzam) parbajMenu(e.message || 'Nem sikerült.'); }
    finally { pbDolgozik = false; }
  }
  // értesítés: sosem akaszthatja meg a játékot
  const ertesitoFel = (kod, en) => ertesit()?.regisztral(kod, en).catch(() => {});
  const ertesitoSzol = (kod, en, mit, ora) => ertesit()?.szol(kod, en, mit, ora).catch(() => {});
  const pbNyit = () => pbMuvelet(async meg => {
    const adat = JSON.stringify({ v: PARBAJ.verzio(), felsz: parbajFelsz, o: parbajOra, mag: Math.random() * 1e9 | 0, t: Date.now(), ...sajatCsomag(parbajFelsz) });
    let kod = '';
    for (let i = 0; i < 5 && !kod; i++) { const k = PARBAJ.ujKod(); if (!await PARBAJ.olvas(k) && await PARBAJ.tesz(k, 'host', 'h', adat)) kod = k; }
    if (!kod) throw new Error('Nem sikerült szobát nyitni. Próbáld újra.');
    jatszmaMent(kod, { en: 'h', t: Date.now() });
    await ertesitoFel(kod, 'h');
    if (meg()) parbajCsatlakozik(kod);
  });
  const pbBelep = () => {
    const kod = beirt;
    if (kod.length !== PARBAJ.HOSSZ) return parbajMenu(`A szobakód ${PARBAJ.HOSSZ} betű.`);
    if (jatszmak().some(p => p.kod === kod)) return parbajCsatlakozik(kod);
    return pbMuvelet(async meg => {
      const szoba = await PARBAJ.olvas(kod);
      if (!szoba?.host) throw new Error(`Nincs ${kod} kódú szoba.`);
      const h = JSON.parse(szoba.host);
      if (Date.now() - h.t > (h.o ? 7 * NAP : NAP / 2)) throw new Error('Ez a meghívás már lejárt.');
      if (h.v !== PARBAJ.verzio()) throw new Error('A két készüléken más az app változata. Zárjátok be és nyissátok meg újra mindkettőn.');
      if (szoba.vendeg || szoba.felad) throw new Error('Ebbe a szobába már nem lehet belépni.');
      const adat = JSON.stringify(sajatCsomag(h.felsz));
      if (!await PARBAJ.tesz(kod, 'vendeg', 'v', adat)) throw new Error('Valaki megelőzött: ebbe a szobába már beléptek.');
      beirt = ''; jatszmaMent(kod, { en: 'v', t: h.t });
      await ertesitoFel(kod, 'v');
      ertesitoSzol(kod, 'v', 'belepett', h.o || 0);
      if (meg()) parbajCsatlakozik(kod);
    });
  };
  const meghivoLink = kod => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}#parbaj=${kod}`;
  const meghivoSzoveg = (kod, ora) => `Hívlak egy kártyapárbajra a Belgyógyászat appban! ${ora ? `Levelező játék, körönként ${ora} óra.` : 'Élő játék.'}\n\nKód: ${kod}\n${meghivoLink(kod)}\n\niPhone-on a Főképernyőre tett appban: Aréna → Párbaj → írd be a kódot.`;
  // várakozás a másik játékosra: kód, QR-kód, küldés
  function varoKepernyo(kod, ora) {
    kep.innerHTML = fej('⚔️ Meghívás', 'pb-vissza') + `<div class="gorget"><div class="lista parbaj"><p>Küldd el a másiknak, vagy olvassa be a QR-kódot az appban (Aréna → Párbaj).</p><div class="kod">${kod}</div><img class="qr" alt="QR-kód a meghíváshoz" hidden>
${navigator.share ? '<button class="g f" data-a="pb-megoszt">📤 Meghívó küldése…</button>' : ''}<button class="g f" data-a="pb-email">✉️ Küldés e-mailben</button><button class="g" data-a="pb-masol">📋 Link másolása</button>
<p role="status" class="jelzes">${ora ? `Levelező játék: körönként ${ora} óra. Bezárhatod az appot, a játszma a Párbaj menüben vár. A meghívás 7 napig él.` : 'Élő játék: maradj ezen a képernyőn, amíg belép.'}</p>
<button class="g" data-a="pb-megse">Meghívás visszavonása</button></div></div>`;
    duel.link = { kod, ora };
    (async () => {
      try { if (!window.qrcode) await loadScript('vendor/qrcode.js'); } catch { return; }
      const q = qrcode(0, 'M'); q.addData(meghivoLink(kod)); q.make();
      const img = $('.qr'); if (img && duel?.kod === kod) { img.src = q.createDataURL(6, 12); img.hidden = false; }
    })();
  }
  function meghivoKuld(hogyan) {
    const l = duel?.link; if (!l) return;
    const szoveg = meghivoSzoveg(l.kod, l.ora), kesz = t => { const j = $('.jelzes'); if (j) j.textContent = t; };
    // az e-mail a saját levelezőből megy; a címzettet az app nem látja és nem tárolja
    if (hogyan === 'email') location.href = `mailto:?subject=${encodeURIComponent('Kártyapárbaj – meghívó')}&body=${encodeURIComponent(szoveg)}`;
    else if (hogyan === 'megoszt') navigator.share({ text: szoveg }).catch(() => {});
    else navigator.clipboard.writeText(meghivoLink(l.kod)).then(() => kesz('A link a vágólapon van.'), () => kesz(meghivoLink(l.kod)));
  }
  async function qrBeolvas() {
    const sz = jatekSzam, talalt = await atvScan('Párbaj meghívó', location.origin);
    const kod = talalt?.match(/#parbaj=([A-Z]+)$/)?.[1];
    if (!el || sz !== jatekSzam) return;
    if (!kod) return talalt ? parbajMenu('Ez nem párbaj-meghívó.') : null;
    beirt = kod.slice(0, PARBAJ.HOSSZ); pbBelep();
  }
  function parbajCsatlakozik(kod) {
    const p = jatszmak().find(p => p.kod === kod); if (!p) return parbajMenu();
    parbajZar(); jatekSzam++; A = null; foglalt = false; hatter('ej');
    const sajat = duel = { kod, en: p.en, n: 0, szoba: {}, dolgozik: false, vege: false };
    kep.innerHTML = fej('⚔️ Párbaj', 'pb-vissza') + '<div class="gorget"><div class="lista parbaj"><p>Csatlakozás…</p></div></div>';
    ertesitoFel(kod, p.en);
    let var_ = false;
    sajat.stop = PARBAJ.figyel(kod, szoba => {
      if (duel !== sajat) return;
      sajat.szoba = szoba;
      if (!szoba.host) { if (!Object.keys(szoba).length) { jatszmaMent(kod, null); parbajMenu('Ez a szoba már nem létezik.'); } return; }
      if (A) return parbajPumpa();
      if (szoba.vendeg) return parbajKezd();
      if (szoba.felad) { jatszmaMent(kod, null); return parbajMenu('A meghívást visszavonták.'); }
      if (!var_) { var_ = true; let ora = 0; try { ora = JSON.parse(szoba.host).o || 0; } catch {} varoKepernyo(kod, ora); }
    }, uzen => { if (duel === sajat) parbajMenu(uzen); });
  }
  function parbajKezd() {
    const d = duel, x = allas(d.szoba, d.en);
    if (x.rossz) return parbajMenu('Ez a játszma ezen a készüléken nem folytatható (a lapok azóta változtak). Frissítsétek az appot, és nyissatok új szobát.');
    Object.assign(d, { tukros: x.tukros, n: x.n, fordulo: x.fordulo, ora: x.ora });
    kihivas = null; mozog = {}; volt = null; sugoSzoveg = ''; valasztas = null;
    sajatFelsz = (d.en === 'h' ? x.h : x.v).f;
    ellen = { id: 'parbaj', nev: 'Ellenfél', kep: 'u10', hatter: ['kor', 'dzsungel', 'ocean', 'ho', 'lava'][x.h.mag % 5], felsz: (d.en === 'h' ? x.v : x.h).f };
    A = x.A;
    const uj = !x.n;
    if (!uj) volt = A.j.map(j => j.pakli.length);
    hatter(ellen.hatter);
    if (typeof stat === 'function' && uj) stat('parbaj-indul');
    kep.innerHTML = fej('⚔️ ' + d.kod, 'pb-vissza', '<button class="g" data-a="sugo">?</button>') + HARCTER;
    hosKeretek();
    foglalt = A.soron !== 0;
    rajzol(A.soron === 0 ? (uj ? 'Te kezdesz!' : 'Te jössz!') : (uj ? 'Az ellenfél kezd.' : 'Az ellenfél köre'));
    if (x.vege) return parbajBefejez(x.vege);   // lezárt játszmánál az óra már nem számít
    d.ora_ = setInterval(parbajOraFriss, 10000); parbajOraFriss();
    parbajPumpa();
  }
  // a fejlécben a hátralévő idő; ha letelt, vége
  function parbajOraFriss() {
    const d = duel;
    if (!d || !A || d.vege || !d.ora || A.gyoztes !== null) return;
    const kezdet = d.szoba.ido?.[d.fordulo], cim = $('.fej h2');
    if (cim) cim.textContent = `⚔️ ${d.kod}` + (kezdet ? ` · ⏳ ${hatraSzoveg(kezdet + d.ora * 3600e3 - Date.now())}` : '');
    if (!d.dolgozik && !d.szoba.lepesek?.['l' + d.n] && PARBAJ.lejart(kezdet, Date.now() - PARBAJ.RAHAGY, d.ora)) parbajBefejez({ gy: A.soron === 1, ok: 'ido' });
  }
  // a hálózaton az állás eredeti számozása szerint mennek a lépések
  function parbajLepes(s) {
    let m; try { m = JSON.parse(s); } catch {}
    return !m ? {} : duel.tukros ? PARBAJ.tukor(m) : m;
  }
  function parbajHiba() { parbajMenu('A két készülék állása eltért, a párbaj megszakadt. Nyissatok új szobát.'); }
  // az ellenfél megérkezett lépései, egyenként
  async function parbajPumpa() {
    const d = duel;
    if (!d || !A || d.dolgozik || d.vege) return;
    d.dolgozik = true;
    const sz = jatekSzam;
    for (let s; A.gyoztes === null && A.soron === 1 && (s = d.szoba.lepesek?.['l' + d.n]);) {
      const n = d.n;
      if (PARBAJ.lejart(d.szoba.ido?.[d.fordulo], d.szoba.ido?.['l' + n], d.ora)) { d.dolgozik = false; return parbajBefejez({ gy: true, ok: 'ido' }); }
      d.n++; valasztas = null;
      await varj(350);
      if (!el || sz !== jatekSzam || duel !== d) return;
      if (!await vegrehajt(parbajLepes(s))) { if (el && sz === jatekSzam) parbajHiba(); return; }
      if (A.soron === 0) d.fordulo = 'l' + n;
    }
    d.dolgozik = false;
    const feladta = d.szoba.felad?.[d.en === 'h' ? 'v' : 'h'];
    foglalt = A.soron !== 0; rajzol(); parbajOraFriss();
    if (A.gyoztes !== null) parbajBefejez({ gy: A.gyoztes === -1 ? null : A.gyoztes === 0, ok: 'jatek' });
    else if (feladta) parbajBefejez({ gy: true, ok: 'feladas' });
  }
  async function parbajLep(m) {
    const d = duel, sz = jatekSzam;
    if (!d || d.vege || d.dolgozik) return;
    if (PARBAJ.lejart(d.szoba.ido?.[d.fordulo], Date.now() - PARBAJ.RAHAGY, d.ora)) return parbajBefejez({ gy: false, ok: 'ido' });
    d.dolgozik = true; valasztas = null; foglalt = true; rajzol();
    const kuld = JSON.stringify(d.tukros ? PARBAJ.tukor(m) : m), n = d.n;
    if (!await vegrehajt(m)) { if (el && sz === jatekSzam) { d.dolgozik = false; foglalt = false; rajzol(); } return; }
    d.n = n + 1;
    const atadta = A.soron !== 0, vegeLett = A.gyoztes !== null;
    if (atadta) d.fordulo = 'l' + n;
    // értesítés csak a kör átadásakor és a játszma végén megy, nem minden egyes lapnál
    parbajKuld(d, () => PARBAJ.tesz(d.kod, 'lepesek/l' + n, 'l' + n, kuld), vegeLett ? 'vege' : atadta ? 'jossz' : '');
    d.dolgozik = false;
    parbajPumpa();
  }
  // a saját lépés elküldése; net nélkül addig próbálja, amíg sikerül (sorrendben)
  function parbajKuld(d, muvelet, mit) {
    d.sor = (d.sor || Promise.resolve()).then(async () => {
      for (let proba = 0; proba === 0 || (el && proba < 300); proba++) {
        try {
          if (!await muvelet()) return parbajHiba();
          if (mit) ertesitoSzol(d.kod, d.en, mit, d.ora || 0);
          return;
        }
        catch { if (duel === d && $('#uzenet')) $('#uzenet').textContent = 'Nincs kapcsolat, újrapróbálom…'; await varj(2000); }
      }
    });
  }
  async function parbajBefejez(vege) {
    const d = duel, sz = jatekSzam;
    if (!d || d.vege) return;
    d.vege = true; foglalt = true; valasztas = null; rajzol();
    if (vege.ok !== 'ido') ertesit()?.kesz?.(d.kod, d.en)?.catch(() => {});   // lezárt játszmára ne jöjjön emlékeztető
    if (vege.ok === 'jatek') await varj(900);
    if (!el || sz !== jatekSzam) return;
    if (typeof stat === 'function') stat('parbaj-vege');
    kep.querySelector('.takaro')?.remove();
    const t = document.createElement('div'); t.className = 'takaro';
    const miert = vege.ok === 'ido' ? (vege.gy ? 'A másik játékos kifutott az időből.' : 'Lejárt a köröd ideje.') : vege.ok === 'feladas' ? (vege.gy ? 'A másik játékos feladta.' : 'Feladtad.') : '';
    t.innerHTML = `<h2>${vege.gy === null ? 'Döntetlen' : vege.gy ? '🏆 Győzelem!' : 'Vereség'}</h2>${miert ? `<p>${miert}</p>` : ''}<div class="sor"><button class="g" data-a="menu">Aréna</button><button class="g f" data-a="parbaj">Párbaj menü</button></div>`;
    kep.append(t);
  }
  // kilépés a párbajból: feladás csak megerősítés után
  function parbajVissza() {
    if (!duel || duel.vege) return menu();
    if (!A) return parbajMenu();
    const t = document.createElement('div'); t.className = 'takaro';
    t.innerHTML = '<h2>Kilépsz a párbajból?</h2><p>A „Később folytatom” után a Párbaj menüben visszatérhetsz.</p><div class="sor"><button class="g f" data-a="bezar">Maradok</button><button class="g" data-a="parbaj">Később folytatom</button><button class="g" data-a="pb-felad">Feladom</button></div>';
    kep.append(t);
  }
  function parbajFelad() {
    const d = duel;
    if (d) parbajKuld(d, () => PARBAJ.ir(`${d.kod}/felad/${d.en}`, true), 'vege');
    parbajMenu();
  }
  // a még be nem lépett meghívás visszavonása
  function parbajMegse() {
    const d = duel;
    if (d) { parbajKuld(d, () => PARBAJ.ir(`${d.kod}/felad/${d.en}`, true), 'vege'); jatszmaMent(d.kod, null); }
    parbajMenu();
  }
  function ertesitValt(be) {
    const p = ertesit(); if (!p) return;
    // az engedélykérésnek közvetlenül a koppintásból kell indulnia
    (be ? p.bekapcsol() : p.kikapcsol()).then(uz => { ertesitUzenet = uz || ''; if (be && p.be()) for (const j of jatszmak()) ertesitoFel(j.kod, j.en); },
      () => { ertesitUzenet = 'Nem sikerült.'; }).then(() => { if (el && $('.kodbe')) parbajMenu(); });
  }
  // ---------- meccs ----------
  const HARCTER = '<div class="meccs"><div class="hos" id="eh" data-hos="1"></div><div class="pakli" id="ep"></div><div class="tabla" id="et"></div><div id="koz"><div id="uzenet"></div><button class="g f" id="vege" data-a="vege">Kör vége</button><div id="info"></div></div><div class="pakli" id="sp"></div><div class="tabla" id="st"></div><div class="hos" id="sh" data-hos="0"></div><div id="kez"></div></div>';
  function harc(i, folyik) {
    parbajZar();
    if (!folyik) kihivas = null;
    jatekSzam++; mozog = {}; volt = null; sugoSzoveg = ''; ellen = KARTYA.ellenfelek[i]; valasztas = null; foglalt = false; hatter(ellen.hatter);   // ellenfelenként más táj a kőkör körül
    if (typeof stat === 'function') stat('csata-indul-' + ellen.id);
    const d = KARTYA_TAR.betolt(ki);
    sajatFelsz = Object.values(valasztott(d));
    A = MOTOR.uj({ paklik: [d.pakli, ellen.pakli], elet: [KARTYA.szabaly.hosElet, kihivas ? Math.round(ellen.elet * KIH_EROSEBB) : eletE(ellen)], mag: Math.random() * 1e9 | 0,
      felsz: [sajatFelsz, diak ? [] : ellen.felsz || []].map(l => l.map(id => FELSZ[id])), kezdoElet: [kihivas?.elet] });   // a maximum marad a teljes életerő, addig lehet gyógyulni
    kep.innerHTML = fej(ellen.nev, 'felad', '<button class="g" data-a="sugo">?</button>') + HARCTER;
    hosKeretek();
    rajzol(kihivas ? `${kihivas.k.nev}: ${kihivas.n + 1}. ellenfél` : 'Te kezdesz!');
  }
  const celE = c => c.hos !== undefined ? $(`[data-hos="${c.hos}"]`) : $(`[data-u="${c.u}"]`);
  function celok() {
    if (!valasztas || A.soron !== 0 || foglalt) return [];
    if (valasztas.f) return MOTOR.fegyverCelok(A);
    if (valasztas.i !== undefined) return MOTOR.lapCelok(A, valasztas.i) || [];
    return MOTOR.tamadCelok(A, valasztas.u);
  }
  let uzenet = '', volt = null, sugoSzoveg = '';
  // a buborék csak akkor csúszik be újra, ha más a szövege
  function buborek(html) {
    const i = $('#info'); i.innerHTML = html;
    if (html === sugoSzoveg) return;
    sugoSzoveg = html; i.classList.remove('uj'); void i.offsetWidth; i.classList.add('uj');
  }
  // húzás: hátlap repül a pakliból a kézbe (ellenfélnél a hőséhez)
  function huzas(elozo) {
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    A.j.forEach((j, s) => {
      const n = elozo[s] - j.pakli.length, honnan = $(s ? '#ep .hatlap' : '#sp .hatlap');
      for (let k = 0; k < n; k++) {
        const cel = s ? $('#eh img') : $(`#kez [data-k="${j.kez.length - n + k}"]`);
        if (!cel || !honnan) continue;
        const p = hely(honnan), q = hely(cel), d = document.createElement('div');
        d.className = 'hatlap repul'; d.style.cssText = `position:absolute;left:${p.left}px;top:${p.top}px;width:${p.width}px`;
        kep.append(d);
        if (!s) cel.style.visibility = 'hidden';
        d.animate([{ transform: 'none' }, { transform: `translate(${q.left + q.width / 2 - p.left - p.width / 2}px,${q.top + q.height / 2 - p.top - p.height / 2}px) scale(${s ? .5 : q.width / p.width})` }],
          { duration: 600, delay: k * 150, easing: 'ease-in-out', fill: 'forwards' }).onfinish = () => { d.remove(); cel.style.visibility = ''; };
      }
    });
  }
  function rajzol(u) {
    if (u !== undefined) uzenet = u;
    const [en, o] = A.j, en_kor = A.soron === 0 && !foglalt && A.gyoztes === null;
    const hos = (j, nev, ik) => `${ik}<span><b>🩸 ${Math.max(0, j.elet)}</b>${j.pajzs ? ` <b class="paj">🛡${j.pajzs}</b>` : ''}</span><span>💧 ${j.mana}/${j.maxMana}</span>${nev ? `<span title="lap a kezében">✋ ${j.kez.length}</span>` : ''}`;
    const kupac = j => `<div class="kupac${j.pakli.length ? '' : ' ures'}" style="width:100%;display:flex;justify-content:center"><div class="hatlap"></div></div><b title="lap a pakliban">${j.pakli.length}</b>`;
    root.querySelectorAll('.cel').forEach(e => e.classList.remove('cel'));
    $('#eh').innerHTML = hos(o, true, rajz(ellen.kep)) + felszSor(1, diak ? [] : ellen.felsz || [], o);
    $('#sh').innerHTML = hos(en, false, sajatHos()) + felszSor(0, sajatFelsz, en);
    $('#ep').innerHTML = kupac(o); $('#sp').innerHTML = kupac(en);
    const tabla = (s, id) => $(id).innerHTML = Array.from({ length: KARTYA.szabaly.helyek }, (_, i) => {
      const x = A.j[s].tabla[i];
      if (!x) return '<div class="hely"></div>';
      const mehet = s === 0 && en_kor && MOTOR.tamadCelok(A, x.u).length;
      return `<div class="hely">${lapHtml(x.id, x, (mehet ? 'mehet' : s === 0 && en_kor ? 'halvany' : ''), `data-u="${x.u}"`)}</div>`;
    }).join('');
    tabla(1, '#et'); tabla(0, '#st');
    $('#kez').innerHTML = en.kez.map((id, i) => lapHtml(id, null, (en_kor && MOTOR.lapCelok(A, i) !== false ? 'mehet' : 'halvany') + (KARTYA.lapok[id].ar > en.mana ? ' draga' : ''), `data-k="${i}"`)).join('');
    $('#vege').disabled = !en_kor;
    $('#vege').classList.toggle('mehet', en_kor && !GEP.lepesek(A).length);
    $('#uzenet').textContent = uzenet;
    for (const c of celok()) celE(c)?.classList.add('cel');
    info();
    const most = A.j.map(j => j.pakli.length);
    if (volt) huzas(volt); else huzas(most.map((n, s) => n + A.j[s].kez.length));   // kezdéskor a kezdőkéz
    volt = most;
  }
  function info() {
    const v = valasztas;
    if (v?.t) return buborek(`<div><b>${ITEMS[v.t].name}</b>${v.s ? ' (az ellenfélé)' : ''} – ${FELSZ[v.t].szoveg}</div>`);
    if (v?.f) { root.querySelector('[data-f="0"][data-t="' + v.id + '"]')?.classList.add('kivalasztott'); return buborek(`<div><b>${ITEMS[v.id].name}</b> – ${FELSZ[v.id].szoveg}<br><i>Koppints a célpontra.</i></div>`); }
    if (!v) return buborek(A.soron !== 0 ? 'Az ellenfél lép…' : foglalt || A.gyoztes !== null ? '' : 'Válassz egy lapot vagy egy egységet.');
    const x = v.i === undefined ? MOTOR.keres(A, v.u) : null, id = x ? x.x.id : A.j[0].kez[v.i], l = KARTYA.lapok[id];
    if (!l) return buborek('');
    const c = celok(), el_ = $(x ? `[data-u="${v.u}"]` : `[data-k="${v.i}"]`); el_?.classList.add('kivalasztott');
    let s = `<div><b>${l.nev}</b>${l.szoveg ? ' – ' + l.szoveg : ''}`, g = '';
    const enyem = A.soron === 0 && !foglalt;
    if (!x && enyem) {
      const lc = MOTOR.lapCelok(A, v.i);
      if (lc === false) s += `<br><i>${l.ar > A.j[0].mana ? 'Nincs elég manád.' : 'Nincs szabad hely.'}</i>`;
      else if (lc === null) g = '<button class="g f" data-a="kijatsz">Kijátszom</button>';
      else { s += '<br><i>Koppints a célpontra.</i>'; if (l.tipus === 'egyseg') g = '<button class="g" data-a="kijatsz">Cél nélkül</button>'; }
    } else if (x && x.s === 0 && enyem) s += `<br><i>${c.length ? 'Koppints a célpontra.' : x.x.fagy ? 'Fagyott, most nem támad.' : 'Ebben a körben már nem támadhat.'}</i>`;
    buborek(s + '</div>' + g);
  }
  const hely = e => { let x = 0, y = 0; for (let n = e; n && n !== kep; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { left: x, top: y, width: e.offsetWidth, height: e.offsetHeight }; };
  function szam(r, szoveg, szin) {
    if (!r) return;
    const d = document.createElement('div'); d.className = 'szam'; d.textContent = szoveg; d.style.color = szin;
    d.style.cssText += `position:absolute;left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px`;
    kep.append(d); setTimeout(() => d.remove(), 1000);
  }
  // ütközés: rázkódás és villanás; elpusztulás: elhalványulás a helyén
  const HALAL = 800, nyugi = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  function talalat(e) {
    if (!e || nyugi()) return;
    e = e.closest('.hely') || e;
    e.animate([0, -7, 6, -5, 3, 0].map(x => ({ translate: x + 'px 0' })), { duration: 320 });
    e.animate([{ filter: 'brightness(2.4) saturate(.4)' }, { filter: 'none' }], { duration: 320, easing: 'ease-out' });
  }
  const elhal = e => e?.animate([{ opacity: 1 }, { opacity: .9, offset: .4 }, { opacity: 0, scale: .8, filter: 'grayscale(1)' }], { duration: HALAL, fill: 'forwards' });
  const MOZGAS = 2600;
  const asztalon = () => A.j.flatMap(j => j.tabla.filter(Boolean).map(x => x.u));
  const mozgoKep = id => matchMedia('(prefers-reduced-motion:reduce)').matches ? null : KARTYA_KEPEK[KARTYA.lapok[id].kep + '_a'];
  function elevenit(u) {
    mozog[u] = Date.now() + MOZGAS;
    setTimeout(() => {   // lejárt: visszaáll állóképre, újrarajzolás nélkül
      const img = root.querySelector(`[data-u="${u}"] .mk img`), x = A && MOTOR.keres(A, u);
      if (img && x && mozog[u] <= Date.now()) img.src = KARTYA_KEPEK[KARTYA.lapok[x.x.id].kep];
    }, MOZGAS + 50);
  }
  function varazsol(id, r) {
    const src = mozgoKep(id); if (!src) return;
    const d = document.createElement('img'); d.className = 'varazs'; d.src = src; d.alt = '';
    const t = r || hely($('.meccs'));
    d.style.left = (t.left + t.width / 2) + 'px'; d.style.top = (t.top + t.height / 2) + 'px';
    kep.append(d); setTimeout(() => d.remove(), 1300);
  }
  async function vegrehajt(m) {
    const sz = jatekSzam, s = A.soron;
    const helyek = () => { const t = {}; root.querySelectorAll('[data-u]').forEach(e => t['u' + e.dataset.u] = hely(e)); root.querySelectorAll('[data-hos]').forEach(e => t['h' + e.dataset.hos] = hely(e)); return t; };
    const elotte = helyek();
    if (m.l === 'tamad') {
      const a = $(`[data-u="${m.u}"]`), c = celE(m.cel);
      if (a && c) { const p = hely(a), q = hely(c); a.style.zIndex = 5; a.style.transform = `translate(${(q.left - p.left + (q.width - p.width) / 2) * .7}px,${(q.top - p.top + (q.height - p.height) / 2) * .7}px)`; await varj(230); }
    }
    if (m.l === 'kijatsz' && s === 1) {
      const d = document.createElement('div'); d.className = 'lapfel'; d.innerHTML = lapHtml(A.j[1].kez[m.i]); d.firstChild.style.width = '100%';
      kep.append(d); await varj(750); d.remove();
    }
    if (!el || sz !== jatekSzam) return false;
    const voltak = asztalon(), lapId = m.l === 'kijatsz' ? A.j[s].kez[m.i] : null;
    if (!MOTOR.lep(A, m)) return false;
    const maradt = asztalon(), holtak = voltak.filter(u => !maradt.includes(u));
    for (const u of maradt) if (!voltak.includes(u)) elevenit(u);
    const esem = A.esemeny;
    const uzenet = m.l === 'vege' ? (A.soron === 0 ? 'Te jössz!' : 'Az ellenfél köre') : undefined;
    const kulcs = c => c.hos !== undefined ? 'h' + c.hos : 'u' + c.u;
    const varazslat = lapId && KARTYA.lapok[lapId].tipus !== 'egyseg' ? lapId : null;
    // a találatok kiírása; ami még nincs az asztalon, azt visszaadja
    const jelez = (lista, hol) => lista.filter(e => {
      const c = e.e === 'feltamad' ? { u: e.u } : e.cel;
      if (!c) return false;
      const r = hol(c); if (!r) return true;
      if (e.e === 'sebez') { szam(r, '−' + e.n, '#ff6a55'); talalat(celE(c)); }
      else if (e.e === 'fagy') szam(r, '❄️', '#9fd8ff');
      else if (e.e === 'gyogyit') szam(r, '+' + e.n, '#6dff8f');
      else if (e.e === 'feltamad') szam(r, 'Feltámad!', '#ffd23c');
      return false;
    });
    // ha valaki elpusztul, a sebzés még a régi helyeken látszik, a sor csak utána rendeződik át
    let hatra = esem;
    if (holtak.length) {
      const regi = c => elotte[kulcs(c)];
      if (m.l === 'tamad') { const a = $(`[data-u="${m.u}"]`); if (a) setTimeout(() => a.style.transform = '', 120); }
      if (varazslat) varazsol(varazslat, m.cel && regi(m.cel));
      hatra = jelez(esem, regi);
      for (const u of holtak) elhal($(`[data-u="${u}"]`));
      await varj(HALAL);
      if (!el || sz !== jatekSzam) return false;
    }
    rajzol(uzenet);
    const utana = helyek(), hol = c => utana[kulcs(c)] || elotte[kulcs(c)];
    if (varazslat && !holtak.length) varazsol(varazslat, m.cel && hol(m.cel));
    jelez(hatra, hol);
    return sz === jatekSzam;
  }
  async function lepes(m) {
    if (foglalt || A.soron !== 0 || A.gyoztes !== null) return;
    if (duel) return parbajLep(m);
    const sz = jatekSzam;
    valasztas = null; foglalt = true;
    rajzol();   // a gombok eltűnnek, amíg a lap felvillan
    await vegrehajt(m);
    // az ellenfél köre; a könnyebb ellenfelek néha kapkodnak
    const gy = [.35, .2, .1, .05, 0][KARTYA.ellenfelek.indexOf(ellen)] ?? 0;
    for (let n = 0; el && sz === jatekSzam && A.soron === 1 && A.gyoztes === null && n < 40; n++) {
      await varj(650);
      if (!el || sz !== jatekSzam) return;
      if (!await vegrehajt(GEP.valaszt(A, gy))) break;
    }
    if (!el || sz !== jatekSzam) return;
    foglalt = false; rajzol();
    if (A.gyoztes !== null) { await varj(900); if (el && sz === jatekSzam) vegeKepernyo(); }
  }
  function vegeKepernyo() {
    const gy = A.gyoztes === 0, i = KARTYA.ellenfelek.indexOf(ellen);
    let jutalmazva = true;
    if (typeof stat === 'function') stat(`csata-${gy ? 'nyert' : A.gyoztes === -1 ? 'dontetlen' : 'vesztett'}-${ellen.id}`);
    if (kihivas) return kihVege(gy);   // kihívásban nem jár lap
    if (gy) {
      const d = KARTYA_TAR.betolt(ki), eddig = d.legyozott[ellen.id] || 0;
      d.legyozott[ellen.id] = eddig + 1; KARTYA_TAR.ment(); KARTYA_TAR.osszevet(ki);
      if (eddig < JUTALMAS) { KARTYA_TAR.jutalom(ki, 1); if (sorsKepernyo(i)) return; }
      jutalmazva = eddig < JUTALMAS;
    }
    const t = document.createElement('div'); t.className = 'takaro';
    t.innerHTML = `<h2>${gy ? '🏆 Győzelem!' : A.gyoztes === -1 ? 'Döntetlen' : 'Vereség'}</h2>` +
      (gy ? `<p>${jutalmazva ? 'Már minden lapot összegyűjtöttél.' : 'Ezért az ellenfélért már nem jár lap.'}</p>` : '<p>Próbáld újra, vagy alakíts a paklidon.</p>') + tovabbGombok(i, gy);
    kep.append(t);
  }
  const tovabbGombok = (i, gy) => {
    const kov = gy && i + 1 < ellenDb && oraMegvan(i + 1);
    return `<div class="sor"><button class="g" data-a="menu">${opt?.bolt ? 'Shop' : 'Aréna'}</button>` +
      (i === null ? '' : `<button class="g f" data-a="harc" data-i="${kov ? i + 1 : i}">${kov ? 'Következő ellenfél' : 'Újra'}</button>`) + '</div>';
  };
  // ---------- sorsolás: három lap pörög ki, egyet lehet elvinni ----------
  // i: a legyőzött ellenfél sorszáma (null, ha az arénából nyitották meg a függő jutalmat)
  function sorsKepernyo(i) {
    const harom = KARTYA_TAR.sorsol(ki);
    if (!harom.length) return false;
    kep.querySelector('.takaro')?.remove();
    const t = document.createElement('div'); t.className = 'takaro sorsolas'; t.dataset.i = i ?? '';
    const hatra = KARTYA_TAR.betolt(ki).var.db;
    t.innerHTML = `<h2>🏆 ${i === null ? 'Új lap vár rád' : 'Győzelem!'}</h2><p class="mit">Sorsolás…</p><div class="sor">` +
      harom.map(() => '<div class="rekesz"><div class="elol"></div><div class="hatul"><div class="hatlap"></div></div></div>').join('') + '</div>' +
      `<button class="g f" data-a="elvisz" disabled>Ezt viszem</button>${hatra > 1 ? `<small>Még ${hatra} lapot választhatsz</small>` : ''}`;
    kep.append(t);
    const rekeszek = [...t.querySelectorAll('.rekesz')], mind = Object.values(KARTYA.lapok).filter(l => KARTYA.jar(l, ki) && KARTYA.sorsolhato(l, KARTYA_TAR.betolt(ki)));
    const nyugodt = matchMedia('(prefers-reduced-motion:reduce)').matches;
    // a lap a saját tengelye körül forog; amíg a hátlapja látszik, az előlapja észrevétlenül cserélődik
    const mutat = (r, id) => { r.querySelector('.elol').innerHTML = lapHtml(id, null, '', `data-a="valaszt" data-id="${id}"`); };
    const megall = k => {
      const id = harom[k], r = rekeszek[k];
      mutat(r, id);
      r.style.transform = ''; r.classList.remove('hata'); r.classList.add('kesz');
      const mozgo = mozgoKep(id); if (mozgo) r.querySelector('.mk').innerHTML = `<img src="${mozgo}" alt="">`;
      if (rekeszek.every(x => x.classList.contains('kesz'))) t.querySelector('.mit').textContent = 'Válaszd ki, melyiket viszed el!';
    };
    rekeszek.forEach((r, k) => {
      if (nyugodt) return megall(k);
      const ido = 2200 + k * 700, fokok = 360 * (4 + k) + 180;   // hátlappal indul, előlappal áll meg
      let kezd = null, fordulat = -1, kov = k * 4;
      mutat(r, mind[kov % mind.length].id);
      const porog = most => {
        if (!t.isConnected) return;
        kezd ??= most;
        const u = Math.min(1, (most - kezd) / ido), szog = 180 + fokok * (1 - (1 - u) ** 3);
        if (u >= 1) return megall(k);
        const hata = Math.cos(szog * Math.PI / 180) < 0, f = Math.floor((szog + 90) / 360);
        if (hata && f !== fordulat) { fordulat = f; mutat(r, 180 + fokok - szog < 360 ? harom[k] : mind[++kov % mind.length].id); }
        r.classList.toggle('hata', hata);
        r.style.transform = `perspective(700px) rotateY(${szog % 360}deg)`;
        requestAnimationFrame(porog);
      };
      r.classList.add('hata');
      requestAnimationFrame(porog);
    });
    return true;
  }
  function jelol(g) {
    const t = g.closest('.takaro');
    if (t.querySelector('.rekesz:not(.kesz)')) return;   // pörgés közben még nem lehet választani
    for (const r of t.querySelectorAll('.rekesz')) r.classList.toggle('valasztott', r.contains(g));
    const b = t.querySelector('[data-a="elvisz"]'); b.disabled = false; b.dataset.id = g.dataset.id;
  }
  function elvisz(g) {
    const t = g.closest('.takaro'), i = t.dataset.i === '' ? null : +t.dataset.i, id = g.dataset.id;
    if (!KARTYA_TAR.valaszt(ki, id)) return;
    if (sorsKepernyo(i)) return;
    t.className = 'takaro sorsolas';
    t.innerHTML = `<h2>A gyűjteményedbe került</h2><div class="sor">${lapHtml(id)}</div><p>A paklidba a „Pakli” gombnál teheted be.</p>` + (opt?.porget ? '<div class="sor"><button class="g f" data-a="kilep">Vissza a Shopba</button></div>' : tovabbGombok(i, true));
    const mozgo = mozgoKep(id); if (mozgo) t.querySelector('.mk').innerHTML = `<img src="${mozgo}" alt="">`;
  }
  // ---------- koppintások ----------
  function koppint(e) {
    const g = e.target.closest('[data-a]'), a = g?.dataset.a;
    if (a) {
      if (g.disabled) return;
      if (a === 'zene') return zeneValt();
      if (a === 'kilep') return kilep();
      if (a === 'menu' || a === 'felad') return menu();
      if (a === 'parbaj') return parbajMenu();
      if (a === 'pb-felsz') { parbajFelsz = !parbajFelsz; return parbajMenu(); }
      if (a === 'pb-nyit') return pbNyit();
      if (a === 'pb-belep') return pbBelep();
      if (a === 'pb-ora') { parbajOra = +g.dataset.id; const y = $('.gorget').scrollTop; parbajMenu(); $('.gorget').scrollTop = y; return; }
      if (a === 'pb-rejt') { jatszmaMent(g.dataset.id, { rejtve: true }); return parbajMenu(); }
      if (a === 'pb-qr') return qrBeolvas();
      if (a === 'pb-megoszt' || a === 'pb-email' || a === 'pb-masol') return meghivoKuld(a.slice(3));
      if (a === 'pb-ertesit' || a === 'pb-ertesit-ki') return ertesitValt(a === 'pb-ertesit');
      if (a === 'pb-folytat') return parbajCsatlakozik(g.dataset.id);
      if (a === 'pb-vissza') return parbajVissza();
      if (a === 'betu') return betu(g.dataset.id);
      if (a === 'betu-le') return betu('');
      if (a === 'pb-felad') return parbajFelad();
      if (a === 'pb-megse') return parbajMegse();
      if (a === 'sugo') return sugo();
      if (a === 'bezar') return g.closest('.takaro').remove();
      if (a === 'valaszt') return jelol(g);
      if (a === 'elvisz') return elvisz(g);
      if (a === 'sorsol') return sorsKepernyo(null);
      if (a === 'gyujtemeny') return gyujtemeny();
      if (a === 'diszek') return diszek();
      if (a === 'felszereles') return felszereles();
      if (a === 'felsz-valt') return felszValt(g.dataset.id);
      if (a === 'kihivas') return kihIndul(g.dataset.id);
      if (a === 'kih-tovabb') return kihTovabb();
      if (a.startsWith('disz-')) return diszMuvelet(a, g.dataset.id);
      if (a === 'porget') return porget();
      if (a === 'auto') { kiegeszit(); return gyujtemeny(); }
      if (a === 'le' || a === 'fel') {
        const d = KARTYA_TAR.betolt(ki), id = g.dataset.id;
        d.pakli[id] = (d.pakli[id] || 0) + (a === 'fel' ? 1 : -1); if (!d.pakli[id]) delete d.pakli[id];
        KARTYA_TAR.ment(); return gyujtemeny();
      }
      if (a === 'leiras') { const l = KARTYA.lapok[g.dataset.id]; $('#leiras').innerHTML = `<b>${l.nev}</b> (${RITKA[l.ritkasag]}, ${l.ar} mana)${l.szoveg ? ' – ' + l.szoveg : ''}`; return; }
      if (a === 'harc') return harc(+g.dataset.i);
      if (a === 'vege') return lepes({ l: 'vege' });
      if (a === 'kijatsz') return valasztas && lepes({ l: 'kijatsz', i: valasztas.i });
    }
    if (!A || foglalt || A.gyoztes !== null) return;
    const t = e.target.closest('[data-f]');
    if (t && !(t.dataset.f === '1' && $('#eh').classList.contains('cel'))) {   // célzáskor az ellenfél tárgyai is a hősnek számítanak
      // saját fegyver: célpontot lehet választani; más tárgy: csak a leírása
      const id = t.dataset.t, s = +t.dataset.f;
      if (s === 0 && FELSZ[id].fegyver && MOTOR.fegyverCelok(A).length) valasztas = valasztas?.f ? null : { f: true, id };
      else valasztas = valasztas?.t === id && valasztas.s === s ? null : { t: id, s };
      return rajzol();
    }
    const u = e.target.closest('[data-u]'), h = e.target.closest('[data-hos]'), k = e.target.closest('[data-k]');
    const cel = u ? { u: +u.dataset.u } : h ? { hos: +h.dataset.hos } : null;
    if (valasztas?.u !== undefined && cel?.hos === 1 && !celE(cel)?.classList.contains('cel')) {
      const vedo = A.j[1].tabla.find(x => x && KARTYA.lapok[x.id].kulcs.includes('vedo'));
      if (vedo && MOTOR.tamadCelok(A, valasztas.u).length) { buborek(`<div><b>Előbb ezt kell legyőznöd: ${KARTYA.lapok[vedo.id].nev}</b> (Védő). Amíg él, a hős nem támadható.</div>`); return; }
    }
    if (cel && celE(cel)?.classList.contains('cel')) return lepes(valasztas.f ? { l: 'fegyver', cel } : valasztas.i !== undefined ? { l: 'kijatsz', i: valasztas.i, cel } : { l: 'tamad', u: valasztas.u, cel });
    if (k) valasztas = valasztas?.i === +k.dataset.k ? null : { i: +k.dataset.k };
    else if (u) valasztas = valasztas?.u === +u.dataset.u ? null : { u: +u.dataset.u };
    else valasztas = null;
    rajzol();
  }
  // A harctéren a böngésző "kattintása" helyett mi figyeljük az érintést: ha az ujj koppintás közben kicsit elcsúszik,
  // a böngésző nem küld kattintást, és a lap látszólag nem reagál.
  const CSUSZAS = 45;   // ennyi képpontig még koppintásnak számít
  let nyomas = null, elintezve = 0;
  root.addEventListener('pointerdown', e => { nyomas = e.isPrimary && e.button === 0 && e.target.closest('.meccs') ? { x: e.clientX, y: e.clientY, cel: e.target } : null; });
  root.addEventListener('pointercancel', () => { nyomas = null; });
  root.addEventListener('pointerup', e => {
    const n = nyomas; nyomas = null;
    if (!n || !e.isPrimary || !n.cel.isConnected || Math.hypot(e.clientX - n.x, e.clientY - n.y) > CSUSZAS) return;
    elintezve = Date.now(); koppint({ target: n.cel });
  });
  // a böngésző csak érintésre engedi elindítani a hangot
  root.addEventListener('click', () => { if (zeneBe && !document.hidden) hang?.resume(); }, true);
  root.addEventListener('click', e => { if (!(e.detail && Date.now() - elintezve < 400)) koppint(e); });
  diszFrissit();
  menu();
  return () => { el = false; jatekSzam++; parbajZar(); document.removeEventListener('visibilitychange', lathatosag); hang?.close(); };
}
