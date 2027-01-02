// KÁRTYAJÁTÉK – SZABÁLYMOTOR. A képernyőtől független: az állás sima adat (JSON), és csak lépésekkel változik.
// Ugyanabból a magból és lépéssorból mindig ugyanaz a játék jön ki, ezért később két játékos között is használható.
// Lépés: {l:'kijatsz', i:kézbeli sorszám, cel} | {l:'tamad', u:egység, cel} | {l:'vege'};  cel: {hos:0|1} vagy {u:egység}
'use strict';
const MOTOR = (K => {
  const SZ = K.szabaly;
  function rnd(a) { a.mag = (a.mag + 0x6D2B79F5) | 0; let t = a.mag; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const kever = (a, x) => { for (let i = x.length - 1; i > 0; i--) { const j = rnd(a) * (i + 1) | 0; [x[i], x[j]] = [x[j], x[i]]; } return x; };
  const pakliLista = p => Object.entries(p).flatMap(([id, n]) => Array(n).fill(id));
  const jelez = (a, e) => a.esemeny && a.esemeny.push(e);

  // a hős felszerelése: a tárgyak hatásai összeadva
  function felszerel(j, lista) {
    for (const f of lista) {
      j.maxElet += f.elet || 0; j.elet += f.elet || 0; j.pajzs += f.pajzs || 0; j.tompit += f.tompit || 0;
      if (f.fegyver) j.fegyver = { ...f.fegyver, kesz: false };
      if (f.huzKor) j.huzKor = f.huzKor;
      if (f.gyogyKor) j.gyogyKor = f.gyogyKor;
      if (f.manaKor) j.manaKor = f.manaKor;
    }
  }
  function uj({ paklik, elet = [SZ.hosElet, SZ.hosElet], mag = 1, felsz = [], kezdoElet = [] }) {
    const a = { mag, kor: 0, soron: 0, gyoztes: null, uid: 1, esemeny: [],
      j: paklik.map((p, i) => ({ elet: elet[i], maxElet: elet[i], mana: 0, maxMana: 0, faradas: 0, pajzs: 0, tompit: 0, sajatKor: 0, fegyver: null, kez: [], pakli: [], tabla: [] })) };
    a.j.forEach((j, i) => { felszerel(j, felsz[i] || []); if (kezdoElet[i] != null) j.elet = Math.min(j.maxElet, kezdoElet[i]); });
    a.j.forEach((j, i) => { j.pakli = kever(a, pakliLista(paklik[i])); });
    for (let i = 0; i < SZ.kezdoLap; i++) { huz(a, 0); huz(a, 1); }
    huz(a, 1);   // a másodiknak lépő egy lappal többet kap
    a.j.forEach((j, s) => (felsz[s] || []).forEach(f => {
      for (let i = 0; i < (f.lap || 0); i++) huz(a, s);
      if (f.kezdoSeb) sebez(a, { hos: 1 - s }, f.kezdoSeb);
    }));
    korKezd(a, 0);
    return a;
  }
  function huz(a, s) {
    const j = a.j[s];
    if (!j.pakli.length) { j.faradas++; sebez(a, { hos: s }, j.faradas); return; }
    const id = j.pakli.pop();
    if (j.kez.length < SZ.maxKez) j.kez.push(id); else jelez(a, { e: 'eldob', s, id });
  }
  function egyseg(a, id) {
    const l = K.lapok[id];
    return { u: a.uid++, id, t: l.t, e: l.e, max: l.e, kesz: l.kulcs.includes('roham'), fagy: 0, mereg: false, feltamadt: false };
  }
  const keres = (a, u) => { for (let s = 0; s < 2; s++) { const i = a.j[s].tabla.findIndex(x => x.u === u); if (i >= 0) return { s, i, x: a.j[s].tabla[i] }; } return null; };
  const van = (l, k) => K.lapok[l.id].kulcs.includes(k);

  function sebez(a, cel, n, varazs) {
    if (n <= 0) return 0;
    if (cel.hos !== undefined) {
      const j = a.j[cel.hos], p = Math.min(j.pajzs, n);   // előbb a pajzspontok fogynak
      j.pajzs -= p; j.elet -= n - p; jelez(a, { e: 'sebez', cel, n }); return n; }
    const h = keres(a, cel.u); if (!h) return 0;
    if (varazs && van(h.x, 'rezisztens')) n = Math.floor(n / 2);
    if (n <= 0) return 0;
    h.x.e -= n; jelez(a, { e: 'sebez', cel, n }); return n;
  }
  function gyogyit(a, cel, n) {
    const x = cel.hos !== undefined ? a.j[cel.hos] : keres(a, cel.u)?.x; if (!x) return;
    const max = cel.hos !== undefined ? x.maxElet : x.max, k = cel.hos !== undefined ? 'elet' : 'e';
    const uj = Math.min(max, x[k] + n), kapott = uj - x[k]; x[k] = uj;
    if (cel.hos === undefined) x.mereg = false;
    if (kapott > 0) jelez(a, { e: 'gyogyit', cel, n: kapott });
  }
  function celpontok(a, s, h, cel, forras) {
    const en = a.j[s].tabla, o = 1 - s, ok = a.j[o].tabla;
    const egys = l => l.map(x => ({ u: x.u }));
    switch (h.kire) {
      case 'cel': return cel ? [cel] : [];
      case 'ellenfelek': return [...egys(ok), { hos: o }];
      case 'ellenseg-egysegek': return egys(ok);
      case 'sajat-egysegek': return egys(en);
      case 'szomszedok': { const i = en.findIndex(x => x.u === forras); return egys([en[i - 1], en[i + 1]].filter(Boolean)); }
      case 'sajat-hos': return [{ hos: s }];
      case 'ellenseg-hos': return [{ hos: o }];
      case 'veletlen-ellenfel': { const l = [...egys(ok), { hos: o }]; return [l[rnd(a) * l.length | 0]]; }
      case 'veletlen-ellenseg': return ok.length ? [{ u: ok[rnd(a) * ok.length | 0].u }] : [];
      default: return [];
    }
  }
  function hatas(a, s, id, mikor, cel, forras, hely) {
    const l = K.lapok[id];
    for (const h of l.hatas) {
      if (h.mikor !== mikor) continue;
      if (h.mit === 'huz') { for (let i = 0; i < (h.mennyi || 1); i++) huz(a, s); continue; }
      if (h.mit === 'idez') {
        const t = a.j[s].tabla;
        for (let i = 0; i < (h.mennyi || 1) && t.length < SZ.helyek; i++) { const e = egyseg(a, h.mitIdez); t.splice(Math.min(hely ?? t.length, t.length), 0, e); jelez(a, { e: 'idez', u: e.u }); }
        continue;
      }
      for (const c of celpontok(a, s, h, cel, forras)) {
        if (h.mit === 'sebez') sebez(a, c, h.mennyi, l.tipus === 'varazslat');
        else if (h.mit === 'gyogyit') gyogyit(a, c, h.mennyi);
        else if (h.mit === 'fagyaszt' && c.u) { const x = keres(a, c.u)?.x; if (x) { x.fagy = 1; jelez(a, { e: 'fagy', cel: c }); } }
        else if (h.mit === 'erosit' && c.u) { const x = keres(a, c.u)?.x; if (x) { x.t += h.mennyi || 1; x.e += h.mennyi || 1; x.max += h.mennyi || 1; } }
      }
    }
  }
  function takarit(a) {
    for (let volt = true; volt;) {
      volt = false;
      for (const s of [a.soron, 1 - a.soron]) {
        const t = a.j[s].tabla, i = t.findIndex(x => x.e <= 0);
        if (i < 0) continue;
        const x = t[i]; volt = true;
        if (van(x, 'ujjaszuletes') && !x.feltamadt) { Object.assign(x, { e: Math.min(2, x.max), feltamadt: true, mereg: false, fagy: 0 }); jelez(a, { e: 'feltamad', u: x.u }); continue; }
        t.splice(i, 1); jelez(a, { e: 'meghal', u: x.u }); hatas(a, s, x.id, 'halal', null, x.u, i);
      }
    }
    const [p, q] = a.j;
    if (a.gyoztes === null && (p.elet <= 0 || q.elet <= 0)) a.gyoztes = p.elet <= 0 && q.elet <= 0 ? -1 : p.elet <= 0 ? 1 : 0;
  }
  function korKezd(a, s) {
    a.soron = s; a.kor++;
    const j = a.j[s];
    j.maxMana = Math.min(SZ.maxMana, j.maxMana + 1); j.sajatKor++;
    j.mana = j.maxMana + (j.sajatKor <= (j.manaKor || 0) ? 1 : 0);
    if (j.fegyver) j.fegyver.kesz = true;
    if (j.huzKor && j.sajatKor % j.huzKor === 0) huz(a, s);
    if (j.gyogyKor && j.sajatKor % j.gyogyKor[0] === 0) gyogyit(a, { hos: s }, j.gyogyKor[1]);
    for (const x of j.tabla) { x.kesz = true; if (van(x, 'regeneral')) gyogyitMereg(a, x, 2); }
    huz(a, s);
    takarit(a);
  }
  const gyogyitMereg = (a, x, n) => { const uj = Math.min(x.max, x.e + n); if (uj > x.e) jelez(a, { e: 'gyogyit', cel: { u: x.u }, n: uj - x.e }); x.e = uj; };
  function korVege(a) {
    const s = a.soron, j = a.j[s];
    for (const x of [...j.tabla]) hatas(a, s, x.id, 'korvege', null, x.u);
    for (const x of j.tabla) { if (x.mereg) sebez(a, { u: x.u }, 1); if (x.fagy) x.fagy = 0; }
    takarit(a);
    if (a.gyoztes === null) korKezd(a, 1 - s);
  }

  // a lapot kijátszhatja-e most, és mik a lehetséges célpontok (null = nem kell célpont)
  function lapCelok(a, i) {
    const s = a.soron, j = a.j[s], l = K.lapok[j.kez[i]];
    if (!l || l.ar > j.mana || a.gyoztes !== null) return false;
    if (l.tipus === 'egyseg' && j.tabla.length >= SZ.helyek) return false;
    if (!l.cel) return null;
    const o = 1 - s, oldal = l.cel === 'barat' || l.cel === 'sajat-egyseg' ? s : o;
    // csak saját egységre: egység nélkül nem játszható ki
    if (l.cel === 'sajat-egyseg') return j.tabla.length ? j.tabla.map(x => ({ u: x.u })) : false;
    return [...a.j[oldal].tabla.map(x => ({ u: x.u })), { hos: oldal }];
  }
  function tamadCelok(a, u) {
    const h = keres(a, u);
    if (!h || h.s !== a.soron || !h.x.kesz || h.x.fagy || h.x.t <= 0 || a.gyoztes !== null) return [];
    const o = 1 - h.s, t = a.j[o].tabla, vedok = t.filter(x => van(x, 'vedo'));
    // Védő: csak a hőst óvja, az egységek közben is támadhatók
    return vedok.length ? t.map(x => ({ u: x.u })) : [...t.map(x => ({ u: x.u })), { hos: o }];
  }
  // a fegyver lehetséges célpontjai; a védő a hőst itt is óvja
  function fegyverCelok(a) {
    const s = a.soron, f = a.j[s].fegyver, o = 1 - s, t = a.j[o].tabla;
    if (!f || !f.kesz || f.toltes <= 0 || a.gyoztes !== null) return [];
    const egys = t.map(x => ({ u: x.u }));
    return f.mind || t.some(x => van(x, 'vedo')) ? egys : [...egys, { hos: o }];
  }
  const egyezik = (c, d) => c && d && c.hos === d.hos && c.u === d.u;
  // végrehajt egy lépést; hibás lépésnél false, és nem változik semmi
  function lep(a, m) {
    if (a.gyoztes !== null) return false;
    a.esemeny = [];
    const s = a.soron, j = a.j[s];
    if (m.l === 'vege') { korVege(a); return true; }
    if (m.l === 'kijatsz') {
      const celok = lapCelok(a, m.i);
      if (celok === false) return false;
      const id = j.kez[m.i], l = K.lapok[id];
      // egységnél a célpont elmaradhat (ha nincs értelmes), varázslatnál kötelező
      if (celok && !(l.tipus === 'egyseg' && !m.cel) && !celok.some(c => egyezik(c, m.cel))) return false;
      j.mana -= l.ar; j.kez.splice(m.i, 1);
      jelez(a, { e: 'lap', s, id });
      let forras;
      if (l.tipus === 'egyseg') { const e = egyseg(a, id);
        // aki a szomszédait erősíti, középre áll, hogy két szomszédja lehessen
        const kozepre = l.hatas.some(h => h.mikor === 'kijatszas' && h.kire === 'szomszedok');
        j.tabla.splice(kozepre ? Math.ceil(j.tabla.length / 2) : j.tabla.length, 0, e); forras = e.u; jelez(a, { e: 'idez', u: e.u }); }
      hatas(a, s, id, 'kijatszas', m.cel, forras);
      takarit(a); return true;
    }
    if (m.l === 'fegyver') {
      if (!fegyverCelok(a).some(c => egyezik(c, m.cel))) return false;
      const f = j.fegyver; f.kesz = false; f.toltes--;
      jelez(a, { e: 'fegyver', s, cel: m.cel });
      for (const c of f.mind ? a.j[1 - s].tabla.map(x => ({ u: x.u })) : [m.cel]) {
        sebez(a, c, f.seb);
        if (f.fagy && c.u) { const x = keres(a, c.u)?.x; if (x) { x.fagy = 1; jelez(a, { e: 'fagy', cel: c }); } }
      }
      takarit(a); return true;
    }
    if (m.l === 'tamad') {
      if (!tamadCelok(a, m.u).some(c => egyezik(c, m.cel))) return false;
      const x = keres(a, m.u).x, y = m.cel.u ? keres(a, m.cel.u).x : null;
      x.kesz = false;
      jelez(a, { e: 'tamad', u: x.u, cel: m.cel });
      const adott = sebez(a, m.cel, y ? x.t : Math.max(0, x.t - a.j[m.cel.hos].tompit));
      if (y) {
        if (adott && van(x, 'mereg')) y.mereg = true;
        if (sebez(a, { u: x.u }, y.t) && van(y, 'mereg')) x.mereg = true;
      }
      takarit(a); return true;
    }
    return false;
  }
  return { uj, lep, lapCelok, tamadCelok, fegyverCelok, keres, pakliLista };
})(typeof KARTYA !== 'undefined' ? KARTYA : require('./kartyak.js'));

// ---------- gépi játékos ----------
const GEP = (K => {
  function ertek(a, s) {
    const o = 1 - s;
    if (a.gyoztes !== null) return a.gyoztes === s ? 1e6 : a.gyoztes === o ? -1e6 : 0;
    const egyseg = x => { const k = K.lapok[x.id].kulcs; return x.t * 1.6 + x.e + 1 + (k.includes('vedo') ? 1.5 : 0) + (k.includes('ujjaszuletes') && !x.feltamadt ? 3 : 0) - (x.mereg ? 1.5 : 0) - (x.fagy ? x.t * .6 : 0); };
    const fel = i => { const j = a.j[i]; return Math.sqrt(Math.max(0, j.elet + j.pajzs)) * 7 + (j.elet + j.pajzs) * .25 + (j.fegyver ? j.fegyver.toltes * j.fegyver.seb * .5 : 0) + j.tabla.reduce((n, x) => n + egyseg(x), 0) + j.kez.length * 1.2; };
    return fel(s) - fel(o);
  }
  function lepesek(a) {
    const s = a.soron, j = a.j[s], out = [];
    j.kez.forEach((id, i) => {
      if (j.kez.indexOf(id) !== i) return;
      const c = MOTOR.lapCelok(a, i);
      if (c === false) return;
      if (c === null) out.push({ l: 'kijatsz', i });
      else { c.forEach(cel => out.push({ l: 'kijatsz', i, cel })); if (K.lapok[id].tipus === 'egyseg') out.push({ l: 'kijatsz', i }); }
    });
    for (const x of j.tabla) for (const cel of MOTOR.tamadCelok(a, x.u)) out.push({ l: 'tamad', u: x.u, cel });
    for (const cel of MOTOR.fegyverCelok(a)) { out.push({ l: 'fegyver', cel }); if (j.fegyver.mind) break; }
    return out;
  }
  // a legjobb következő lépés; 'gyengeseg' (0–1): ennyi eséllyel kapkodva választ
  function valaszt(a, gyengeseg = 0) {
    const s = a.soron, most = ertek(a, s), lista = [];
    for (const m of lepesek(a)) {
      const b = JSON.parse(JSON.stringify(a)); b.esemeny = null;
      if (!MOTOR.lep(b, m)) continue;
      let v = ertek(b, s) - most;
      if (m.l === 'kijatsz') v += K.lapok[a.j[s].kez[m.i]].ar * (K.lapok[a.j[s].kez[m.i]].tipus === 'egyseg' ? 1 : .15) - (K.lapok[a.j[s].kez[m.i]].tipus === 'varazslat' ? 1.5 : 0);
      else v += .3;
      if (v > 0) lista.push([v, m]);
    }
    if (!lista.length) return { l: 'vege' };
    lista.sort((x, y) => y[0] - x[0]);
    if (lista[0][0] > 1e5 || Math.random() >= gyengeseg) return lista[0][1];
    return lista[Math.random() * lista.length | 0][1];
  }
  return { valaszt, lepesek, ertek };
})(typeof KARTYA !== 'undefined' ? KARTYA : require('./kartyak.js'));
if (typeof module !== 'undefined') module.exports = { MOTOR, GEP };
