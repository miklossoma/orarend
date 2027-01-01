// Névtelen használati statisztika (GoatCounter). Csak egy esemény neve megy ki: név, Neptun-kód, jelenléti adat nem.
// Külső kód nem töltődik be, egy 1×1 képet kérünk le a számlálótól.
const STAT_KOD = 'bhkbelgyogy';
const statKihagy = () => {
  try {
    if (location.hostname !== (window.STAT_HOST || 'miklossoma.github.io')) return true;   // helyi próbákat nem számolunk
    if (typeof testStudent === 'function' && testStudent()) return true;
    return typeof teacher !== 'undefined' && !!teacher && isTest(teacher.name);         // T. Teszt nem torzítja a számokat
  } catch { return true; }
};
function stat(nev, oldal) {
  if (statKihagy()) return;
  try {
    const q = new URLSearchParams({ p: oldal ? '/' + nev : nev, s: [screen.width, screen.height, devicePixelRatio || 1].join(','), rnd: Math.random().toString(36).slice(2) });
    if (!oldal) q.set('e', 'true');
    const kep = new Image();
    kep.referrerPolicy = 'no-referrer';
    kep.src = `https://${STAT_KOD}.goatcounter.com/count?${q}`;
  } catch {}
}
let statNyitva = '', statFul = '';
function statNezet(ful, oktato) {
  const ki = oktato ? 'oktato' : 'hallgato';
  if (statNyitva !== ki) { statNyitva = ki; statFul = ''; stat(ki, true); }   // megnyitás
  if (statFul !== ful) { statFul = ful; stat(`ful-${ki}-${ful}`); }
}
