// KÁRTYAJÁTÉK – LAPOK. Új lap vagy kiegészítő felvételéhez elég ezt a fájlt szerkeszteni.
//
// Lap:  { id:'egyedi', nev:'Név', ar:mana, t:támadás, e:élet,      (varázslatnál t és e nincs)
//         ritkasag:'alap'|'ritka'|'epikus'|'legendas', kep:'u0' (egységkép) | 'm0' (kórokozó) | '🔥' | 'kepek/valami.png',
//         kulcs:['vedo','roham','ujjaszuletes','mereg','rezisztens','regeneral'],
//         cel:'ellenseg'|'barat'|'sajat-egyseg'   (ha kijátszáskor célpontot kell választani)
//         hatas:[{ mikor:'kijatszas'|'korvege'|'halal', mit:'sebez'|'gyogyit'|'fagyaszt'|'huz'|'erosit'|'idez',
//                  kire:'cel'|'ellenfelek'|'ellenseg-egysegek'|'sajat-egysegek'|'szomszedok'|'sajat-hos'|'ellenseg-hos'|'veletlen-ellenseg'|'veletlen-ellenfel' (egység vagy hős),
//                  mennyi:2, mitIdez:'lap-id' }],
//         szoveg:'A lapon olvasható leírás' }
//
// Kiegészítő: KARTYA.kiegeszito({ id:'tel', nev:'Téli kiegészítő', lapok:[ ...lapok ] });
// A győzelemért kapott lapok a gyűjthető (gyujtheto ≠ false) kiegészítőkből jönnek.
'use strict';
const KARTYA = {
  keszletek: [], lapok: {}, ellenfelek: [],
  kiegeszito(k) {
    this.keszletek.push(k);
    for (const l of k.lapok) {
      if (this.lapok[l.id]) throw new Error('Kétszer szereplő lapazonosító: ' + l.id);
      this.lapok[l.id] = { kulcs: [], hatas: [], ...l, keszlet: k.id, tipus: l.t === undefined ? 'varazslat' : 'egyseg', gyujtheto: k.gyujtheto !== false && l.gyujtheto !== false, oktato: !!k.oktato };
    }
  },
  // gyűjtheti-e ez a játékos: a klinikai lapok csak az oktatóknak járnak
  jar(l, ki) { return l.gyujtheto && !(l.oktato && typeof TEST_STUDENT === 'string' && ki === TEST_STUDENT); },
  // ebből a lapból legfeljebb ennyi lehet a gyűjteményben és a pakliban
  // a klinikai lapok csak a COVID-19 hullám legyőzése után sorsolhatók; 'd' a játékos mentett állása
  sorsolhato(l, d) { return l.keszlet !== 'klinika' || !!d.legyozott.covid; },
  maxPeldany(id) { return this.lapok[id]?.ritkasag === 'legendas' ? 1 : 2; },
};
// szabályok egy helyen
KARTYA.szabaly = { hosElet: 20, pakli: 20, helyek: 4, maxMana: 8, maxKez: 7, kezdoLap: 3 };

KARTYA.kiegeszito({ id: 'alap', nev: 'Alapkészlet', lapok: [
  { id: 'inas', nev: 'Varázslóinas', ar: 1, t: 1, e: 2, ritkasag: 'alap', kep: 'inas', szoveg: '' },
  { id: 'tanult', nev: 'Tanult inas', ar: 2, t: 2, e: 2, ritkasag: 'alap', kep: 'tanult', cel: 'ellenseg', hatas: [{ mikor: 'kijatszas', mit: 'sebez', kire: 'cel', mennyi: 1 }], szoveg: 'Kijátszáskor 1 sebzés.' },
  { id: 'ijasz', nev: 'Íjász', ar: 2, t: 2, e: 1, ritkasag: 'alap', kep: 'ijasz', kulcs: ['roham'], szoveg: 'Azonnal támadhat.' },
  { id: 'fuves', nev: 'Füvesasszony', ar: 3, t: 1, e: 4, ritkasag: 'alap', kep: 'fuves', hatas: [{ mikor: 'korvege', mit: 'gyogyit', kire: 'szomszedok', mennyi: 1 }], szoveg: 'Köröd végén gyógyítja a szomszédait (+1).' },
  { id: 'alkimista', nev: 'Alkimista', ar: 3, t: 2, e: 3, ritkasag: 'ritka', kep: 'alkimista', kulcs: ['mereg'], szoveg: 'Mérgez: akit megsebez, körönként még 1-et veszít.' },
  { id: 'fegyvernok', nev: 'Fegyvernök', ar: 4, t: 3, e: 7, ritkasag: 'alap', kep: 'fegyvernok', kulcs: ['vedo'], szoveg: 'Védő: amíg él, a hősöd nem támadható.' },
  { id: 'fonix', nev: 'Főnix', ar: 5, t: 4, e: 4, ritkasag: 'epikus', kep: 'fonix', kulcs: ['ujjaszuletes'], szoveg: 'Egyszer feltámad 2 élettel.' },
  { id: 'varazslo', nev: 'Varázsló', ar: 6, t: 5, e: 5, ritkasag: 'epikus', kep: 'varazslo', szoveg: '' },
  { id: 'sarkany', nev: 'Ifjú sárkány', ar: 8, t: 8, e: 8, ritkasag: 'legendas', kep: 'sarkany', szoveg: 'A legerősebb lapod.' },
  { id: 'gyogyitas', nev: 'Gyógyítás', ar: 2, ritkasag: 'alap', kep: 'gyogyitas', cel: 'barat', hatas: [{ mikor: 'kijatszas', mit: 'gyogyit', kire: 'cel', mennyi: 5 }], szoveg: '+5 életerő a hősödnek vagy egy egységednek.' },
  { id: 'jegnyil', nev: 'Jégnyíl', ar: 2, ritkasag: 'alap', kep: 'jegnyil', cel: 'ellenseg', hatas: [{ mikor: 'kijatszas', mit: 'sebez', kire: 'cel', mennyi: 2 }, { mikor: 'kijatszas', mit: 'fagyaszt', kire: 'cel' }], szoveg: '2 sebzés, és a célpont egy körig nem támad.' },
  { id: 'tuzgolyo', nev: 'Tűzgolyó', ar: 4, ritkasag: 'ritka', kep: 'tuzgolyo', cel: 'ellenseg', hatas: [{ mikor: 'kijatszas', mit: 'sebez', kire: 'cel', mennyi: 6 }], szoveg: '6 sebzés egy ellenfélnek.' },
  { id: 'tuzvihar', nev: 'Tűzvihar', ar: 6, ritkasag: 'epikus', kep: 'tuzvihar', hatas: [{ mikor: 'kijatszas', mit: 'sebez', kire: 'ellenfelek', mennyi: 3 }], szoveg: '3 sebzés minden ellenfélnek.' },
] });

// új lapok (gyűjthetők: a sorsolásból jönnek)
KARTYA.kiegeszito({ id: 'udvar', nev: 'Udvari kiegészítő', lapok: [
  { id: 'aprod', nev: 'Apród', ar: 1, t: 2, e: 1, ritkasag: 'alap', kep: 'aprod', szoveg: '' },
  { id: 'jod', nev: 'Jódos fertőtlenítő', ar: 1, ritkasag: 'alap', kep: 'jod', cel: 'ellenseg', hatas: [{ mikor: 'kijatszas', mit: 'sebez', kire: 'cel', mennyi: 2 }], szoveg: '2 sebzés egy ellenfélnek.' },
  { id: 'szteroid', nev: 'Szteroid kúra', ar: 2, ritkasag: 'alap', kep: 'szteroid', cel: 'sajat-egyseg', hatas: [{ mikor: 'kijatszas', mit: 'erosit', kire: 'cel', mennyi: 2 }], szoveg: 'Egy egységed +2/+2-t kap.' },
  { id: 'kesztyu', nev: 'Steril kesztyűk', ar: 3, ritkasag: 'alap', kep: 'kesztyu', hatas: [{ mikor: 'kijatszas', mit: 'huz', mennyi: 2 }], szoveg: 'Húzol 2 lapot.' },
  { id: 'kemmester', nev: 'Udvari kémmester', ar: 3, t: 2, e: 3, ritkasag: 'ritka', kep: 'kemmester', hatas: [{ mikor: 'kijatszas', mit: 'huz', mennyi: 1 }], szoveg: 'Kijátszáskor húzol 1 lapot.' },
  { id: 'varkapu', nev: 'Várkapu', ar: 3, t: 1, e: 6, ritkasag: 'ritka', kep: 'varkapu', kulcs: ['vedo'], szoveg: 'Védő: amíg él, a hősöd nem támadható.' },
  { id: 'vadasz', nev: 'Vadász', ar: 4, t: 2, e: 3, ritkasag: 'ritka', kep: 'vadasz', hatas: [{ mikor: 'kijatszas', mit: 'idez', mitIdez: 'vadaszkutya' }], szoveg: 'Kijátszáskor megidéz egy Vadászkutyát.' },
  { id: 'vadaszkutya', nev: 'Vadászkutya', ar: 2, t: 2, e: 2, ritkasag: 'alap', kep: 'kutya', gyujtheto: false, szoveg: 'A Vadász segédje.' },
  { id: 'hadtapos', nev: 'Hadtápos', ar: 5, t: 3, e: 4, ritkasag: 'epikus', kep: 'hadtapos', hatas: [{ mikor: 'kijatszas', mit: 'erosit', kire: 'szomszedok', mennyi: 2 }], szoveg: 'Kijátszáskor a két szomszédja +2/+2-t kap.' },
  { id: 'inkvizitor', nev: 'Inkvizítor', ar: 5, t: 3, e: 4, ritkasag: 'epikus', kep: 'inkvizitor', hatas: [{ mikor: 'halal', mit: 'sebez', kire: 'ellenseg-egysegek', mennyi: 2 }], szoveg: 'Halálakor 2 sebzés az ellenfél lapjainak.' },
  { id: 'golem', nev: 'Vízgólem', ar: 7, t: 5, e: 7, ritkasag: 'legendas', kep: 'golem', hatas: [{ mikor: 'korvege', mit: 'sebez', kire: 'veletlen-ellenfel', mennyi: 2 }], szoveg: 'A köröd végén 2 sebzés egy véletlen ellenfélnek.' },
] });

// a gép lapjai: nem gyűjthetők
KARTYA.kiegeszito({ id: 'korok', nev: 'Kórokozók', gyujtheto: false, lapok: [
  { id: 'mssa', nev: 'MSSA', ar: 1, t: 1, e: 2, kep: 'e_mssa', szoveg: '' },
  { id: 'mssa2', nev: 'MSSA-telep', ar: 2, t: 2, e: 3, kep: 'e_mssa2', szoveg: '' },
  { id: 'mrsa', nev: 'MRSA', ar: 3, t: 3, e: 3, kep: 'e_mrsa', kulcs: ['rezisztens'], szoveg: 'Rezisztens: a varázslatok fele sebzést okoznak.' },
  { id: 'csokiagar', nev: 'Csoki agar', ar: 2, t: 2, e: 3, kep: 'e_csokiagar', szoveg: '' },
  { id: 'veresagar', nev: 'Véres agar', ar: 3, t: 3, e: 3, kep: 'e_veresagar', kulcs: ['rezisztens'], szoveg: 'Rezisztens: a varázslatok fele sebzést okoznak.' },
  { id: 'blast', nev: 'Blaszt', ar: 3, t: 2, e: 3, kep: 'e_blast', hatas: [{ mikor: 'halal', mit: 'idez', mitIdez: 'klon' }], szoveg: 'Halálakor osztódik.' },
  { id: 'klon', nev: 'Klón', ar: 1, t: 1, e: 1, kep: 'e_klon', szoveg: '' },
  { id: 'covid', nev: 'COVID-19', ar: 4, t: 3, e: 4, kep: 'e_covid', hatas: [{ mikor: 'kijatszas', mit: 'fagyaszt', kire: 'veletlen-ellenseg' }], szoveg: 'Megbetegít egy egységet: az egy körig nem támad.' },
  { id: 'tumor', nev: 'Pancreasrák', ar: 5, t: 3, e: 8, kep: 'e_tumor', kulcs: ['vedo'], szoveg: 'Védő: amíg él, a hős nem támadható.' },
  { id: 'cre', nev: 'CRE', ar: 7, t: 6, e: 8, kep: 'e_cre', kulcs: ['rezisztens', 'regeneral'], szoveg: 'Rezisztens, és körönként 2-t regenerál.' },
  { id: 'laz', nev: 'Láz', ar: 2, kep: 'e_laz', hatas: [{ mikor: 'kijatszas', mit: 'sebez', kire: 'ellenseg-hos', mennyi: 2 }], szoveg: '2 sebzés a hősnek.' },
  { id: 'gyulladas', nev: 'Citokinvihar', ar: 4, kep: 'e_gyulladas', hatas: [{ mikor: 'kijatszas', mit: 'sebez', kire: 'ellenseg-egysegek', mennyi: 2 }], szoveg: '2 sebzés minden egységednek.' },
  // a belgyógyászati ellenfelek lapjai (csak oktatóknak nyíló ellenfelek)
  { id: 'anti', nev: 'Autoantitest', ar: 2, t: 2, e: 2, kep: 'e_anti', kulcs: ['mereg'], szoveg: 'Mérgez: akit megsebez, körönként még 1-et veszít.' },
  { id: 'pannus', nev: 'Pannus', ar: 4, t: 2, e: 7, kep: 'e_pannus', kulcs: ['vedo'], szoveg: 'Védő: amíg él, a hős nem támadható.' },
  { id: 'merevseg', nev: 'Reggeli merevség', ar: 4, kep: 'e_merevseg', hatas: [{ mikor: 'kijatszas', mit: 'fagyaszt', kire: 'ellenseg-egysegek' }], szoveg: 'Minden egységed egy körig nem támad.' },
  { id: 'immunkomplex', nev: 'Immunkomplex', ar: 3, t: 2, e: 5, kep: 'e_immunkomplex', kulcs: ['regeneral'], szoveg: 'Körönként 2-t regenerál.' },
  { id: 'flare', nev: 'Lupus fellángolás', ar: 5, kep: 'e_flare', hatas: [{ mikor: 'kijatszas', mit: 'sebez', kire: 'ellenfelek', mennyi: 2 }], szoveg: '2 sebzés a hősnek és minden egységednek.' },
  { id: 'polip', nev: 'Adenomatózus polip', ar: 2, t: 1, e: 4, kep: 'e_polip', szoveg: '' },
  { id: 'meta', nev: 'Májmetasztázis', ar: 4, t: 4, e: 4, kep: 'e_meta', hatas: [{ mikor: 'halal', mit: 'idez', mitIdez: 'polip' }], szoveg: 'Halálakor egy polipot hagy maga után.' },
  { id: 'verzes', nev: 'Bélvérzés', ar: 3, kep: 'e_verzes', hatas: [{ mikor: 'kijatszas', mit: 'sebez', kire: 'ellenseg-hos', mennyi: 4 }], szoveg: '4 sebzés a hősnek.' },
  { id: 'carcinoma', nev: 'Progenitor sejt', ar: 5, t: 3, e: 8, kep: 'e_progenitor', kulcs: ['vedo'], szoveg: 'Védő: amíg él, a hős nem támadható.' },
  { id: 'infiltracio', nev: 'Csontvelő-infiltráció', ar: 5, t: 3, e: 8, kep: 'e_infiltracio', kulcs: ['vedo'], szoveg: 'Védő: amíg él, a hős nem támadható.' },
  { id: 'hsm', nev: 'Hepatosplenomegalia', ar: 4, t: 4, e: 4, kep: 'e_hsm', hatas: [{ mikor: 'halal', mit: 'idez', mitIdez: 'klon' }], szoveg: 'Halálakor egy klónt hagy maga után.' },
  { id: 'hiperleuk', nev: 'Hiperleukocitózis', ar: 5, kep: 'e_hiperleuk', hatas: [{ mikor: 'kijatszas', mit: 'idez', mitIdez: 'blast', mennyi: 2 }], szoveg: 'Megidéz két Blasztot.' },
] });

// klinikai kiegészítő: csak az oktatók gyűjthetik (oktato)
KARTYA.kiegeszito({ id: 'klinika', nev: 'Klinikai kiegészítő', oktato: true, lapok: [
  { id: 'antibiotikum', nev: 'Empirikus antibiotikum', ar: 2, ritkasag: 'alap', kep: 'k_antibiotikum', cel: 'ellenseg', hatas: [{ mikor: 'kijatszas', mit: 'sebez', kire: 'cel', mennyi: 3 }], szoveg: '3 sebzés egy ellenfélnek.' },
  { id: 'rezidens', nev: 'Rezidens', ar: 2, t: 2, e: 2, ritkasag: 'alap', kep: 'k_rezidens', hatas: [{ mikor: 'kijatszas', mit: 'huz', mennyi: 1 }], szoveg: 'Kijátszáskor húzol 1 lapot.' },
  { id: 'veratomlesztes', nev: 'Vérátömlesztés', ar: 3, ritkasag: 'alap', kep: 'k_veratomlesztes', cel: 'barat', hatas: [{ mikor: 'kijatszas', mit: 'gyogyit', kire: 'cel', mennyi: 8 }], szoveg: '+8 életerő a hősödnek vagy egy egységednek.' },
  { id: 'metotrexat', nev: 'Metotrexát', ar: 3, ritkasag: 'ritka', kep: 'k_metotrexat', hatas: [{ mikor: 'kijatszas', mit: 'sebez', kire: 'ellenseg-egysegek', mennyi: 2 }], szoveg: '2 sebzés minden ellenséges egységnek.' },
  { id: 'gcsf', nev: 'G-CSF', ar: 3, ritkasag: 'ritka', kep: 'k_gcsf', hatas: [{ mikor: 'kijatszas', mit: 'idez', mitIdez: 'granulocita', mennyi: 2 }], szoveg: 'Megidéz két Granulocitát (2/2).' },
  { id: 'granulocita', nev: 'Granulocita', ar: 2, t: 2, e: 2, ritkasag: 'alap', kep: 'k_granulocita', gyujtheto: false, szoveg: 'A G-CSF segédje.' },
  { id: 'ugyeletes', nev: 'Ügyeletes orvos', ar: 4, t: 4, e: 4, ritkasag: 'ritka', kep: 'k_ugyeletes', kulcs: ['roham'], szoveg: 'Azonnal támadhat.' },
  { id: 'intenziv', nev: 'Intenzív osztály', ar: 5, t: 3, e: 9, ritkasag: 'epikus', kep: 'k_intenziv', kulcs: ['vedo'], szoveg: 'Védő: amíg él, a hősöd nem támadható.' },
  { id: 'kemoterapia', nev: 'Kemoterápia', ar: 7, ritkasag: 'epikus', kep: 'k_kemoterapia', hatas: [{ mikor: 'kijatszas', mit: 'sebez', kire: 'ellenfelek', mennyi: 4 }], szoveg: '4 sebzés minden ellenfélnek.' },
  { id: 'cart', nev: 'CAR-T sejt', ar: 7, t: 6, e: 6, ritkasag: 'legendas', kep: 'k_cart', kulcs: ['ujjaszuletes'], szoveg: 'Egyszer feltámad 2 élettel.' },
  { id: 'professzor', nev: 'Professzor', ar: 7, t: 4, e: 5, ritkasag: 'legendas', kep: 'k_professzor', hatas: [{ mikor: 'kijatszas', mit: 'erosit', kire: 'sajat-egysegek', mennyi: 2 }], szoveg: 'Kijátszáskor minden saját egységed +2/+2-t kap.' },
] });

// a gép ellenfelei, nehézségi sorrendben; a pakli: { lap-id: darab }
KARTYA.ellenfelek = [
  { id: 'mssa', nev: 'MSSA-raj', elet: 20, hatter: 'kor', kep: 'e_mssa', pakli: { mssa: 3, mssa2: 5, csokiagar: 3, mrsa: 4, veresagar: 2, laz: 3 } },
  { id: 'mrsa', felsz: ['pajzs'], nev: 'MRSA-banda', elet: 22, hatter: 'dzsungel', kep: 'e_mrsa', pakli: { mssa2: 3, csokiagar: 3, mrsa: 5, veresagar: 3, tumor: 2, laz: 2, gyulladas: 2 } },
  { id: 'blast', felsz: ['kagylo'], nev: 'Blasztok', elet: 24, hatter: 'ocean', kep: 'e_blast', pakli: { mssa2: 3, mrsa: 2, blast: 8, tumor: 3, gyulladas: 2, laz: 2 } },
  { id: 'covid', felsz: ['rovidkard'], nev: 'COVID-19 hullám', elet: 22, oktatoElet: 18, hatter: 'ho', kep: 'e_covid', pakli: { mssa2: 5, mrsa: 5, covid: 6, tumor: 1, laz: 2, gyulladas: 1 } },
  { id: 'cre', felsz: ['rozsdas', 'bohoc'], nev: 'CRE', elet: 30, oktatoElet: 26, hatter: 'lava', kep: 'e_cre', pakli: { mssa2: 2, mrsa: 5, covid: 4, tumor: 3, cre: 4, gyulladas: 2 } },
  // a CRE után: csak az oktatóknak
  { id: 'ra', felsz: ['vasvert'], nev: 'Rheumatoid arthritis', elet: 38, oktatoElet: 34, hatter: 'dzsungel', kep: 'e_ra', oktato: true, pakli: { anti: 3, pannus: 4, merevseg: 3, covid: 3, cre: 3, gyulladas: 4 } },
  { id: 'sle', felsz: ['rozsdas', 'kard'], nev: 'SLE', elet: 44, hatter: 'ej', kep: 'e_sle', oktato: true, pakli: { anti: 4, immunkomplex: 5, flare: 4, covid: 2, cre: 4, gyulladas: 1 } },
  { id: 'colon', felsz: ['keresztes'], nev: 'Colon tumor', elet: 44, hatter: 'kor', kep: 'e_colon', oktato: true, pakli: { polip: 4, meta: 6, carcinoma: 3, verzes: 3, cre: 5, gyulladas: 2 } },
  { id: 'all', felsz: ['rozsdas', 'kagylo'], nev: 'T-ALL', elet: 58, hatter: 'ocean', kep: 'e_all', oktato: true, pakli: { blast: 5, hsm: 3, hiperleuk: 4, gyulladas: 3, covid: 2, cre: 5, infiltracio: 2 } },
];
// kezdő gyűjtemény (20 lap); a többit győzelmekkel lehet megszerezni
KARTYA.kezdo = { inas: 2, tanult: 2, ijasz: 2, fuves: 2, alkimista: 2, fegyvernok: 2, gyogyitas: 2, jegnyil: 2, tuzgolyo: 1, fonix: 1, varazslo: 1, tuzvihar: 1 };
if (typeof module !== 'undefined') module.exports = KARTYA;
