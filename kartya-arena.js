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
  // n új lap a még hiányzók közül (a ritkábbak ritkábban jönnek)
  function ujLapok(ki, n) {
    const d = betolt(ki), kapott = [];
    const suly = { alap: 6, ritka: 3, epikus: 1.5, legendas: .7 };
    for (let i = 0; i < n; i++) {
      const hiany = Object.values(KARTYA.lapok).filter(l => l.gyujtheto && (d.gy[l.id] || 0) < KARTYA.maxPeldany(l.id));
      if (!hiany.length) break;
      let r = Math.random() * hiany.reduce((s, l) => s + (suly[l.ritkasag] || 1), 0);
      const l = hiany.find(l => (r -= suly[l.ritkasag] || 1) <= 0) || hiany[0];
      d.gy[l.id] = (d.gy[l.id] || 0) + 1; kapott.push(l.id);
    }
    ment(); return kapott;
  }
  return { betolt, ment, ujLapok, db };
})();

function kartyaArena(helyE, ki, kilep) {
  const host = document.createElement('div'); helyE.replaceChildren(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
:host{position:absolute;inset:0;display:block;container:arena/size;font:14px/1.25 system-ui,sans-serif;color:#f4ecd8;-webkit-user-select:none;user-select:none;touch-action:manipulation}
*{box-sizing:border-box;margin:0;padding:0}
button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}
.kep{position:absolute;top:0;bottom:0;left:var(--nt,0px);right:var(--nb,0px);display:flex;flex-direction:column;background:#171228 center/cover;overflow:hidden}
.fej{display:flex;align-items:center;gap:8px;padding:calc(8px + var(--pt,env(safe-area-inset-top,0px))) 10px 6px}
.fej h2{flex:1;font-size:17px;text-align:center;text-shadow:0 2px 3px #000}
.g{background:#3b2a58;border:2px solid #c9a44c;border-radius:10px;padding:7px 12px;font-weight:700;box-shadow:0 2px 4px #0007}
.g:disabled{opacity:.45;cursor:default}
.g.f{background:#8a5a14}
.gorget{flex:1;overflow:auto;padding:6px 12px calc(16px + var(--pb,env(safe-area-inset-bottom,0px)))}
.lista{display:flex;flex-direction:column;gap:8px;max-width:520px;margin:0 auto}
.ell{display:flex;align-items:center;gap:12px;text-align:left;padding:8px 12px}
.ell img{width:52px;height:52px;object-fit:contain;image-rendering:pixelated}
.ell small{display:block;font-weight:400;opacity:.8}
/* lap */
.lap{position:relative;container-type:size;aspect-ratio:5/7;border-radius:8px;background:linear-gradient(#4a3b6b,#261c3d);border:2px solid #b9b3c9;box-shadow:0 2px 5px #0009;flex:none;text-align:center}
.lap.ritka{border-color:#4aa3ff}.lap.epikus{border-color:#c466ff}.lap.legendas{border-color:#ffb42e}
.lap .mk{position:absolute;left:6%;right:6%;top:6%;height:56%;display:flex;align-items:center;justify-content:center;font-size:36cqw;background:radial-gradient(#8f7fb8,#3a2d59);border-radius:6px}
.lap .mk img{width:100%;height:100%;object-fit:contain;image-rendering:pixelated}
.lap .nv{position:absolute;left:1px;right:1px;top:64%;font-size:12cqw;font-weight:700;line-height:1.15;overflow:hidden;max-height:20%;padding-top:1px}
.lap .lr{position:absolute;left:5%;right:5%;top:83%;font-size:8cqw;opacity:.85}
.gomb{position:absolute;display:flex;align-items:center;justify-content:center;width:27cqw;height:27cqw;border-radius:50%;font-weight:800;font-size:17cqw;border:1px solid #0008;text-shadow:0 1px 2px #000}
.gomb.ar{left:-3%;top:-3%;background:#2668d9}
.gomb.t{left:-3%;bottom:-2%;background:#b06a12}
.gomb.e{right:-3%;bottom:-2%;background:#a82a2a}
.gomb.e.serult{color:#ffb0a0}
.jel{position:absolute;right:2%;top:1%;font-size:14cqw;line-height:1.1;display:flex;flex-direction:column}
/* meccs */
.meccs{display:grid;flex:1;min-height:0;gap:4px;padding:4px 6px calc(4px + var(--pb,env(safe-area-inset-bottom,0px)));grid-template:"eh" auto "et" 1fr "koz" auto "st" 1fr "sh" auto "kez" 1fr "info" 52px / 100%}
.hos{display:flex;align-items:center;gap:10px;justify-content:center;border-radius:12px;background:#0b0816b8;border:2px solid #6a5a8c;padding:4px 10px;white-space:nowrap;overflow:hidden}
.hos img{height:34px;width:34px;object-fit:contain;image-rendering:pixelated}
.hos b{font-size:18px}
#eh{grid-area:eh}#sh{grid-area:sh}
.tabla{display:flex;gap:6px;justify-content:center;align-items:center;min-height:0}
#et{grid-area:et}#st{grid-area:st}
.hely{height:100%;max-height:150px;aspect-ratio:5/7;border-radius:8px;border:2px dashed #ffffff2b;display:flex;max-width:23%;align-items:center;justify-content:center}
.hely .lap{width:100%;height:100%;transition:transform .2s}
#koz{grid-area:koz;display:flex;align-items:center;gap:8px;min-height:38px}
#uzenet{flex:1;text-align:center;font-weight:700;text-shadow:0 1px 3px #000,0 0 8px #000}
#kez{grid-area:kez;display:flex;justify-content:center;align-items:center;gap:4px;min-height:0}
#kez .lap{height:100%;max-height:140px;flex:0 1 auto;min-width:0}
#info{grid-area:info;display:flex;align-items:center;gap:8px;background:#0b0816d0;border-radius:10px;padding:4px 10px;font-size:13px}
#info div{flex:1}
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
@container arena (orientation:landscape){
 .meccs{grid-template:"eh et koz" 1fr "eh st koz" 1fr "sh kez koz" 1fr "sh info koz" 44px / 100px 1fr 110px}
 .hos{flex-direction:column;justify-content:center;gap:4px;padding:4px}
 #koz{flex-direction:column;justify-content:center}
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
</style><div class="kep"></div>`;
  const kep = root.querySelector('.kep');
  let el = true, A = null, ellen = null, valasztas = null, foglalt = false, jatekSzam = 0;
  const varj = ms => new Promise(r => setTimeout(r, ms));
  const $ = q => root.querySelector(q);
  const kepUrl = k => KARTYA_KEPEK[k] || (/\.(png|jpe?g|webp|svg)$/i.test(k) ? k : null);
  const rajz = k => kepUrl(k) ? `<img src="${kepUrl(k)}" alt="">` : `<span>${k}</span>`;
  const RITKA = { alap: 'alap', ritka: 'ritka', epikus: 'epikus', legendas: 'legendás' };
  function lapHtml(id, x, extra = '', attr = '') {
    const l = KARTYA.lapok[id], egys = l.tipus === 'egyseg';
    const jel = x ? [x.fagy && '❄️', x.mereg && '☠️', l.kulcs.includes('vedo') && '🛡️', l.kulcs.includes('ujjaszuletes') && !x.feltamadt && '✨', l.kulcs.includes('regeneral') && '➕'].filter(Boolean) : [];
    return `<div class="lap ${l.ritkasag || ''} ${extra}" ${attr} title="${l.nev}: ${l.szoveg}"><div class="mk">${rajz(l.kep)}</div><div class="nv">${l.nev}</div>` +
      (x ? '' : `<div class="gomb ar">${l.ar}</div>${egys ? '' : '<div class="lr">varázslat</div>'}`) +
      (egys ? `<div class="gomb t">${x ? x.t : l.t}</div><div class="gomb e ${x && x.e < x.max ? 'serult' : ''}">${x ? x.e : l.e}</div>` : '') +
      (jel.length ? `<div class="jel">${jel.map(j => `<span>${j}</span>`).join('')}</div>` : '') + '</div>';
  }
  const fej = (cim, vissza, jobb = '') => `<div class="fej"><button class="g" data-a="${vissza}">‹ Vissza</button><h2>${cim}</h2>${jobb || '<span style="width:80px"></span>'}</div>`;
  const hatter = h => kep.style.backgroundImage = h ? `linear-gradient(#0c081888,#0c081888),url(${KARTYA_KEPEK['bg_' + h]})` : '';

  // ---------- menü ----------
  function menu() {
    jatekSzam++; A = null; foglalt = false; hatter('atok');
    const d = KARTYA_TAR.betolt(ki), n = KARTYA_TAR.db(d.pakli);
    let nyitva = true;
    const sorok = KARTYA.ellenfelek.map((e, i) => {
      const s = `<button class="g ell" data-a="harc" data-i="${i}" ${nyitva && n === KARTYA.szabaly.pakli ? '' : 'disabled'}>${rajz(e.kep)}<span>${e.nev}<small>${!nyitva ? 'Előbb győzd le az előzőt' : `${e.elet} életerő${d.legyozott[e.id] ? ' · legyőzve ' + d.legyozott[e.id] + '×' : ' · még nem győzted le'}`}</small></span></button>`;
      nyitva = !!d.legyozott[e.id];
      return s;
    }).join('');
    kep.innerHTML = fej('🃏 Aréna', 'kilep', '<button class="g" data-a="sugo">?</button>') +
      `<div class="gorget"><div class="lista"><button class="g f" data-a="gyujtemeny">📚 Gyűjtemény és pakli (${n}/${KARTYA.szabaly.pakli})</button>${n === KARTYA.szabaly.pakli ? '' : '<p>A harchoz állíts össze egy teljes paklit.</p>'}${sorok}</div></div>`;
  }
  function sugo() {
    const t = document.createElement('div'); t.className = 'takaro';
    const S = KARTYA.szabaly;
    t.innerHTML = `<h2>Szabályok</h2><p>Nyersz, ha az ellenfél hőse 0 életerőre fogy. A tied ${S.hosElet} életerővel indul.</p>
<p>A manád körönként eggyel nő (legfeljebb ${S.maxMana}). A lapok bal felső száma az ár.</p>
<p>Az asztalon legfeljebb ${S.helyek} egység lehet. A frissen kijátszott egység csak a következő körtől támad. Koppints a zölden világító egységre, majd a célpontra.</p>
<p>🛡️ védő: előbb őt kell támadni · ✨ egyszer feltámad · ☠️ mérgezett · ❄️ fagyott · ➕ regenerál</p>
<p>Minden győzelemért új lapot kapsz, egy ellenfél első legyőzéséért kettőt.</p><button class="g" data-a="bezar">Rendben</button>`;
    kep.append(t);
  }
  // ---------- gyűjtemény ----------
  function gyujtemeny() {
    hatter('atok');
    const d = KARTYA_TAR.betolt(ki), n = KARTYA_TAR.db(d.pakli), gorg = $('.gorget')?.scrollTop, itt = !!$('.racs');
    const csoport = KARTYA.keszletek.filter(k => k.gyujtheto !== false).map(k => {
      const lapok = k.lapok.map(l => KARTYA.lapok[l.id]).filter(l => l.gyujtheto).sort((a, b) => a.ar - b.ar);
      const van = lapok.reduce((s, l) => s + Math.min(d.gy[l.id] || 0, KARTYA.maxPeldany(l.id)), 0), ossz = lapok.reduce((s, l) => s + KARTYA.maxPeldany(l.id), 0);
      return `<h3>${k.nev} – ${van}/${ossz} lap összegyűjtve</h3><div class="racs">` + lapok.map(l => {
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
  // ---------- meccs ----------
  function harc(i) {
    jatekSzam++; ellen = KARTYA.ellenfelek[i]; valasztas = null; foglalt = false; hatter(ellen.hatter);
    A = MOTOR.uj({ paklik: [KARTYA_TAR.betolt(ki).pakli, ellen.pakli], elet: [KARTYA.szabaly.hosElet, ellen.elet], mag: Math.random() * 1e9 | 0 });
    kep.innerHTML = fej(ellen.nev, 'felad', '<button class="g" data-a="sugo">?</button>') +
      '<div class="meccs"><div class="hos" id="eh" data-hos="1"></div><div class="tabla" id="et"></div><div id="koz"><div id="uzenet"></div><button class="g f" id="vege" data-a="vege">Kör vége</button></div><div class="tabla" id="st"></div><div class="hos" id="sh" data-hos="0"></div><div id="kez"></div><div id="info"></div></div>';
    rajzol('Te kezdesz!');
  }
  const celE = c => c.hos !== undefined ? $(`[data-hos="${c.hos}"]`) : $(`[data-u="${c.u}"]`);
  function celok() {
    if (!valasztas || A.soron !== 0 || foglalt) return [];
    if (valasztas.i !== undefined) return MOTOR.lapCelok(A, valasztas.i) || [];
    return MOTOR.tamadCelok(A, valasztas.u);
  }
  let uzenet = '';
  function rajzol(u) {
    if (u !== undefined) uzenet = u;
    const [en, o] = A.j, en_kor = A.soron === 0 && !foglalt && A.gyoztes === null;
    const hos = (j, nev, ik) => `${ik}<span><b>❤ ${Math.max(0, j.elet)}</b></span><span>💧 ${j.mana}/${j.maxMana}</span><span title="kézben / pakliban">🂠 ${nev ? j.kez.length + '/' : ''}${j.pakli.length}</span>`;
    root.querySelectorAll('.cel').forEach(e => e.classList.remove('cel'));
    $('#eh').innerHTML = hos(o, true, rajz(ellen.kep));
    $('#sh').innerHTML = hos(en, false, rajz('u10'));
    const tabla = (s, id) => $(id).innerHTML = Array.from({ length: KARTYA.szabaly.helyek }, (_, i) => {
      const x = A.j[s].tabla[i];
      if (!x) return '<div class="hely"></div>';
      const mehet = s === 0 && en_kor && MOTOR.tamadCelok(A, x.u).length;
      return `<div class="hely">${lapHtml(x.id, x, (mehet ? 'mehet' : s === 0 && en_kor ? 'halvany' : ''), `data-u="${x.u}"`)}</div>`;
    }).join('');
    tabla(1, '#et'); tabla(0, '#st');
    $('#kez').innerHTML = en.kez.map((id, i) => lapHtml(id, null, en_kor && MOTOR.lapCelok(A, i) !== false ? 'mehet' : 'halvany', `data-k="${i}"`)).join('');
    $('#vege').disabled = !en_kor;
    $('#vege').classList.toggle('mehet', en_kor && !GEP.lepesek(A).length);
    $('#uzenet').textContent = uzenet;
    for (const c of celok()) celE(c)?.classList.add('cel');
    info();
  }
  function info() {
    const i = $('#info'), v = valasztas;
    if (!v) { i.innerHTML = '<div>' + (A.soron === 0 && !foglalt ? 'Válassz egy lapot vagy egy egységet.' : 'Az ellenfél lép…') + '</div>'; return; }
    const x = v.i === undefined ? MOTOR.keres(A, v.u) : null, id = x ? x.x.id : A.j[0].kez[v.i], l = KARTYA.lapok[id];
    if (!l) { i.innerHTML = ''; return; }
    const c = celok(), el_ = $(x ? `[data-u="${v.u}"]` : `[data-k="${v.i}"]`); el_?.classList.add('kivalasztott');
    let s = `<div><b>${l.nev}</b>${l.szoveg ? ' – ' + l.szoveg : ''}`, g = '';
    const enyem = A.soron === 0 && !foglalt;
    if (!x && enyem) {
      const lc = MOTOR.lapCelok(A, v.i);
      if (lc === false) s += `<br><i>${l.ar > A.j[0].mana ? 'Nincs elég manád.' : 'Nincs szabad hely.'}</i>`;
      else if (lc === null) g = '<button class="g f" data-a="kijatsz">Kijátszom</button>';
      else { s += '<br><i>Koppints a célpontra.</i>'; if (l.tipus === 'egyseg') g = '<button class="g" data-a="kijatsz">Cél nélkül</button>'; }
    } else if (x && x.s === 0 && enyem) s += `<br><i>${c.length ? 'Koppints a célpontra.' : x.x.fagy ? 'Fagyott, most nem támad.' : 'Ebben a körben már nem támadhat.'}</i>`;
    i.innerHTML = s + '</div>' + g;
  }
  const hely = e => { let x = 0, y = 0; for (let n = e; n && n !== kep; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { left: x, top: y, width: e.offsetWidth, height: e.offsetHeight }; };
  function szam(r, szoveg, szin) {
    if (!r) return;
    const d = document.createElement('div'); d.className = 'szam'; d.textContent = szoveg; d.style.color = szin;
    d.style.cssText += `position:absolute;left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px`;
    kep.append(d); setTimeout(() => d.remove(), 1000);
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
    if (!MOTOR.lep(A, m)) return false;
    const esem = A.esemeny;
    rajzol(m.l === 'vege' ? (A.soron === 0 ? 'Te jössz!' : 'Az ellenfél köre') : undefined);
    const utana = helyek(), hol = c => { const k = c.hos !== undefined ? 'h' + c.hos : 'u' + c.u; return utana[k] || elotte[k]; };
    for (const e of esem) {
      if (e.e === 'sebez') szam(hol(e.cel), '−' + e.n, '#ff6a55');
      else if (e.e === 'gyogyit') szam(hol(e.cel), '+' + e.n, '#6dff8f');
      else if (e.e === 'feltamad') szam(hol({ u: e.u }), 'Feltámad!', '#ffd23c');
    }
    return sz === jatekSzam;
  }
  async function lepes(m) {
    if (foglalt || A.soron !== 0 || A.gyoztes !== null) return;
    const sz = jatekSzam;
    valasztas = null; foglalt = true;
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
    let kapott = [];
    if (gy) {
      const d = KARTYA_TAR.betolt(ki), elso = !d.legyozott[ellen.id];
      d.legyozott[ellen.id] = (d.legyozott[ellen.id] || 0) + 1; KARTYA_TAR.ment();
      kapott = KARTYA_TAR.ujLapok(ki, elso ? 2 : 1);
    }
    const t = document.createElement('div'); t.className = 'takaro';
    t.innerHTML = `<h2>${gy ? '🏆 Győzelem!' : A.gyoztes === -1 ? 'Döntetlen' : 'Vereség'}</h2>` +
      (kapott.length ? `<p>Új lap a gyűjteményedben:</p><div class="sor">${kapott.map(id => lapHtml(id)).join('')}</div>` : gy ? '<p>Már minden lapot összegyűjtöttél.</p>' : '<p>Próbáld újra, vagy alakíts a paklidon.</p>') +
      `<div class="sor"><button class="g" data-a="menu">Aréna</button><button class="g f" data-a="harc" data-i="${gy && i + 1 < KARTYA.ellenfelek.length ? i + 1 : i}">${gy && i + 1 < KARTYA.ellenfelek.length ? 'Következő ellenfél' : 'Újra'}</button></div>`;
    kep.append(t);
  }
  // ---------- koppintások ----------
  function koppint(e) {
    const g = e.target.closest('[data-a]'), a = g?.dataset.a;
    if (a) {
      if (g.disabled) return;
      if (a === 'kilep') return kilep();
      if (a === 'menu' || a === 'felad') return menu();
      if (a === 'sugo') return sugo();
      if (a === 'bezar') return g.closest('.takaro').remove();
      if (a === 'gyujtemeny') return gyujtemeny();
      if (a === 'auto') { kiegeszit(); return gyujtemeny(); }
      if (a === 'le' || a === 'fel') {
        const d = KARTYA_TAR.betolt(ki), id = g.dataset.id;
        d.pakli[id] = (d.pakli[id] || 0) + (a === 'fel' ? 1 : -1); if (!d.pakli[id]) delete d.pakli[id];
        KARTYA_TAR.ment(); return gyujtemeny();
      }
      if (a === 'leiras') { const l = KARTYA.lapok[g.dataset.id]; $('#leiras').innerHTML = `<b>${l.nev}</b> (${RITKA[l.ritkasag]}, ${l.ar} mana)${l.szoveg ? ' – ' + l.szoveg : ''}`; return; }
      if (a === 'harc') return harc(+g.dataset.i);
      if (a === 'vege') return lepes({ l: 'vege' });
      if (a === 'kijatsz') return lepes({ l: 'kijatsz', i: valasztas.i });
    }
    if (!A || foglalt || A.gyoztes !== null) return;
    const u = e.target.closest('[data-u]'), h = e.target.closest('[data-hos]'), k = e.target.closest('[data-k]');
    const cel = u ? { u: +u.dataset.u } : h ? { hos: +h.dataset.hos } : null;
    if (cel && celE(cel)?.classList.contains('cel')) return lepes(valasztas.i !== undefined ? { l: 'kijatsz', i: valasztas.i, cel } : { l: 'tamad', u: valasztas.u, cel });
    if (k) valasztas = valasztas?.i === +k.dataset.k ? null : { i: +k.dataset.k };
    else if (u) valasztas = valasztas?.u === +u.dataset.u ? null : { u: +u.dataset.u };
    else valasztas = null;
    rajzol();
  }
  root.addEventListener('click', koppint);
  menu();
  return () => { el = false; jatekSzam++; };
}
