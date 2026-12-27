// Avatár oldal háttere: a mágustorony szobája (pixel art, vásznon rajzolva).
// Az ablakban Budapest órája és időjárása szerint változik az ég, a hold a valódi fázisában látszik. Az avatár a szoba közepére, a szőnyegre kerül majd.
const TW = 180, TH = 270, FLOOR = 196;
const WIN = { x: 57, y: 30, w: 66, h: 92 };

function towerRandom(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const box = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const dot = (g, x, y, c) => box(g, x, y, 1, 1, c);
function disc(g, cx, cy, r, c) { for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y + r * .8)); box(g, cx - w, cy + y, w * 2 + 1, 1, c); } }
function line(g, x0, y0, x1, y1, c) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) dot(g, Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c);
}
// az ablaknyílás: téglalap, felül félkörívvel
function windowPath(g, grow = 0) {
  const r = WIN.w / 2 + grow, cx = WIN.x + WIN.w / 2, cy = WIN.y + WIN.w / 2;
  g.beginPath(); g.moveTo(cx - r, WIN.y + WIN.h + grow); g.lineTo(cx - r, cy); g.arc(cx, cy, r, Math.PI, 0); g.lineTo(cx + r, WIN.y + WIN.h + grow); g.closePath();
}

// ---------- az állandó rész (egyszer rajzoljuk meg) ----------
function paintWall(g, rnd) {
  box(g, 0, 0, TW, FLOOR, '#1c1826');
  for (let row = 0, y = 0; y < FLOOR; row++, y += 10) {
    for (let x = row % 2 ? -9 : 0; x < TW; x += 19) {
      const c = ['#3a3346', '#403849', '#352f42', '#453c50'][Math.floor(rnd() * 4)];
      box(g, x + 1, y + 1, 17, 8, c);
      box(g, x + 1, y + 1, 17, 1, '#544a62');
      for (let i = 0; i < 5; i++) dot(g, x + 2 + rnd() * 15, y + 2 + rnd() * 6, rnd() < .5 ? '#2c2637' : '#4d445a');
      if (rnd() < .06) line(g, x + 4, y + 2, x + 4 + rnd() * 8, y + 8, '#1c1826');
    }
  }
  // tetőgerendák
  box(g, 0, 0, TW, 9, '#2a1a14'); box(g, 0, 8, TW, 2, '#140c0a'); box(g, 0, 2, TW, 1, '#4a2e1e');
  for (const x of [14, 90, 166]) { box(g, x - 4, 0, 9, 15, '#33201a'); box(g, x - 4, 14, 9, 1, '#140c0a'); dot(g, x, 6, '#8a7a6a'); }
}
function paintFloor(g, rnd) {
  box(g, 0, FLOOR, TW, TH - FLOOR, '#2b1b16');
  for (let y = FLOOR, h = 6; y < TH; y += h, h += 2) {
    box(g, 0, y, TW, 1, '#140c0a'); box(g, 0, y + 1, TW, 1, '#4a2f22');
    for (let x = rnd() * 40; x < TW; x += 35 + rnd() * 30) box(g, x, y, 1, h, '#140c0a');
    for (let i = 0; i < 30; i++) box(g, rnd() * TW, y + 2 + rnd() * (h - 2), 2 + rnd() * 5, 1, '#37231b');
  }
  // kerek szőnyeg – itt fog állni az avatár
  [['#3d0f1c', 38], ['#c8a04a', 35], ['#5c1828', 33], ['#c8a04a', 24], ['#4a1222', 22]].forEach(([c, r]) => {
    for (let y = -r; y <= r; y += 1) { const w = Math.sqrt(r * r - y * y); box(g, 88 - w, 232 + y * .36, w * 2, 1, c); }
  });
  for (let a = 0; a < 16; a++) dot(g, 88 + Math.cos(a / 16 * 2 * Math.PI) * 29, 232 + Math.sin(a / 16 * 2 * Math.PI) * 29 * .36, '#e8c46a');
}
function paintWindowFrame(g) {
  const cx = WIN.x + WIN.w / 2, cy = WIN.y + WIN.w / 2;
  for (let a = 0; a <= 12; a++) {   // boltív kövei
    const t = Math.PI + a / 12 * Math.PI;
    box(g, cx + Math.cos(t) * 37 - 3, cy + Math.sin(t) * 37 - 3, 7, 7, a % 2 ? '#6a6078' : '#5a5168');
  }
  for (let y = cy; y < WIN.y + WIN.h; y += 9) for (const x of [WIN.x - 7, WIN.x + WIN.w]) box(g, x, y, 7, 8, (y / 9 & 1) ? '#6a6078' : '#5a5168');
  box(g, WIN.x - 10, WIN.y + WIN.h, WIN.w + 20, 6, '#766b86'); box(g, WIN.x - 10, WIN.y + WIN.h + 6, WIN.w + 20, 2, '#1c1826');
  g.save(); windowPath(g); g.globalCompositeOperation = 'destination-out'; g.fill(); g.restore();
}
function paintWeb(g, x, y, sx, sy, r) {
  const c = 'rgba(220,220,235,.45)';
  const rays = [0, .22, .45, .68, .9, 1].map(k => [Math.cos(k * Math.PI / 2), Math.sin(k * Math.PI / 2)]);
  rays.forEach(([a, b]) => line(g, x, y, x + sx * a * r, y + sy * b * r, c));
  for (let d = .3; d <= .95; d += .21) for (let i = 0; i < rays.length - 1; i++) {
    const [a, b] = rays[i], [e, f] = rays[i + 1], m = d * .86;
    line(g, x + sx * a * r * d, y + sy * b * r * d, x + sx * (a + e) / 2 * r * m, y + sy * (b + f) / 2 * r * m, c);
    line(g, x + sx * (a + e) / 2 * r * m, y + sy * (b + f) / 2 * r * m, x + sx * e * r * d, y + sy * f * r * d, c);
  }
}
function paintFireplace(g, rnd) {
  box(g, 0, 140, 56, 62, '#4e4458');
  for (let row = 0; row < 8; row++) for (let x = row % 2 ? -5 : 0; x < 56; x += 11) {
    box(g, x, 140 + row * 8, Math.min(10, 56 - x), 7, ['#655a72', '#5a5066', '#6e627a'][Math.floor(rnd() * 3)]);
  }
  box(g, 8, 164, 38, 38, '#0d0809'); box(g, 11, 160, 32, 4, '#0d0809'); box(g, 16, 157, 22, 3, '#0d0809');
  box(g, 0, 134, 60, 7, '#5a3a26'); box(g, 0, 134, 60, 2, '#80552f'); box(g, 0, 141, 60, 2, '#1c1010');
  box(g, 0, 200, 62, 6, '#71667f'); box(g, 0, 206, 62, 2, '#1c1826');
  line(g, 13, 199, 40, 193, '#4a2a18'); line(g, 13, 198, 40, 192, '#6b3f22'); line(g, 14, 193, 41, 199, '#5a331d'); line(g, 14, 192, 41, 198, '#7a4a28');
  // koponya és könyvek a párkányon
  disc(g, 13, 128, 5, '#d9d2bd'); box(g, 10, 131, 7, 3, '#d9d2bd'); box(g, 10, 127, 2, 3, '#1c1010'); box(g, 15, 127, 2, 3, '#1c1010'); dot(g, 13, 131, '#1c1010');
  [['#6b2b2b', 30, 13], ['#2b4a6b', 34, 15], ['#2f5a37', 38, 11]].forEach(([c, x, h]) => { box(g, x, 134 - h, 4, h, c); box(g, x, 137 - h, 4, 1, '#d8b45a'); });
  // piszkavas
  line(g, 59, 170, 59, 200, '#171219'); box(g, 57, 168, 5, 2, '#171219');
}
const SHELVES = [92, 122, 152];
// [x, polc, fajta, szín]
const BOTTLES = [
  [134, 0, 'round', '#54e07a'], [148, 0, 'tall', '#e8497a'], [160, 0, 'flask', '#4fb8ff'], [172, 0, 'tall', '#c77bff'],
  [135, 1, 'flask', '#ffb03a'], [149, 1, 'round', '#7a6cff'], [169, 1, 'round', '#ff5b4a'],
  [133, 2, 'tall', '#38e0d0'], [145, 2, 'tall', '#f2e14c'], [170, 2, 'flask', '#8ee84a'],
];
function paintBottle(g, x, base, kind, color) {
  const glass = '#cfe6f0';
  if (kind === 'round') { disc(g, x, base - 5, 5, glass); disc(g, x, base - 5, 4, '#2a2438'); box(g, x - 4, base - 5, 9, 4, color); box(g, x - 3, base - 1, 7, 1, color); box(g, x - 1, base - 13, 3, 4, glass); box(g, x - 1, base - 15, 3, 2, '#8a5a32'); dot(g, x - 2, base - 7, '#fff'); }
  else if (kind === 'tall') { box(g, x - 3, base - 12, 7, 12, glass); box(g, x - 2, base - 11, 5, 10, '#2a2438'); box(g, x - 2, base - 7, 5, 6, color); box(g, x - 1, base - 15, 3, 3, glass); box(g, x - 1, base - 17, 3, 2, '#8a5a32'); dot(g, x - 1, base - 9, '#fff'); }
  else { for (let i = 0; i < 10; i++) { const w = 1 + Math.floor(i / 2); box(g, x - w, base - 10 + i, w * 2 + 1, 1, i > 4 ? color : '#2a2438'); dot(g, x - w - 1, base - 10 + i, glass); dot(g, x + w + 1, base - 10 + i, glass); } box(g, x - 1, base - 14, 3, 4, glass); box(g, x - 1, base - 16, 3, 2, '#8a5a32'); box(g, x - 5, base, 11, 1, glass); }
}
function paintShelves(g) {
  box(g, 126, 62, 3, 94, '#3b2417');
  for (const y of SHELVES) {
    box(g, 126, y, 54, 4, '#6b4328'); box(g, 126, y, 54, 1, '#94643c'); box(g, 126, y + 4, 54, 1, '#140c0a');
    for (const x of [130, 172]) { line(g, x, y + 5, x + 4, y + 9, '#3b2417'); line(g, x, y + 5, x, y + 10, '#3b2417'); }
  }
  BOTTLES.forEach(([x, s, kind, color]) => paintBottle(g, x, SHELVES[s], kind, color));
  // könyv és kristálygömb a középső polcon, kis koponya alul
  box(g, 155, 117, 9, 5, '#5a2a66'); box(g, 155, 119, 9, 1, '#d8b45a'); disc(g, 159, 112, 4, '#9fd8ff'); dot(g, 158, 110, '#fff');
  disc(g, 158, 147, 3, '#d9d2bd'); box(g, 156, 149, 5, 3, '#d9d2bd'); dot(g, 157, 147, '#1c1010'); dot(g, 159, 147, '#1c1010');
}
function paintScroll(g, x, y, w) {
  box(g, x, y, w, 5, '#e6d3a3'); box(g, x, y + 3, w, 2, '#c4ab73');
  box(g, x - 1, y - 1, 2, 7, '#a8844c'); box(g, x + w - 1, y - 1, 2, 7, '#a8844c'); box(g, x + w / 2 - 1, y, 2, 5, '#9a2f35');
}
function paintTable(g) {
  // lábak és asztallap
  for (const x of [119, 171]) { box(g, x, 226, 7, 36, '#4a2c1a'); box(g, x, 226, 2, 36, '#6d4327'); box(g, x - 1, 260, 9, 3, '#2a180e'); }
  box(g, 126, 246, 45, 4, '#3b2314');
  box(g, 110, 214, 70, 8, '#8a5830'); box(g, 110, 214, 70, 2, '#b07a46'); box(g, 110, 222, 70, 6, '#5c381f'); box(g, 110, 228, 70, 1, '#140c0a');
  for (const x of [118, 133, 150, 166]) box(g, x, 217, 8, 1, '#6e4526');
  // tekercsek halomban
  paintScroll(g, 112, 209, 20); paintScroll(g, 117, 204, 17); paintScroll(g, 114, 199, 13);
  paintScroll(g, 119, 238, 18); paintScroll(g, 141, 240, 22); paintScroll(g, 128, 233, 15);
  // kiterített pergamen az asztal szélén
  box(g, 134, 212, 16, 3, '#efe0b4'); box(g, 136, 215, 12, 11, '#efe0b4'); box(g, 136, 226, 12, 2, '#c4ab73');
  for (let y = 217; y < 225; y += 2) box(g, 138, y, 7 + (y % 4), 1, '#7a5c38');
  // háromlábak a lombikokhoz
  for (const x of [156, 172]) { box(g, x - 6, 201, 13, 1, '#9a96a8'); line(g, x - 5, 202, x - 7, 213, '#6e6a7c'); line(g, x + 5, 202, x + 7, 213, '#6e6a7c'); }
  paintBottle(g, 156, 201, 'flask', '#4cf0a0'); paintBottle(g, 172, 201, 'round', '#ff6ad0');
  // tintatartó és toll
  box(g, 144, 209, 5, 5, '#20243a'); line(g, 146, 208, 150, 196, '#e8e4f0'); line(g, 147, 208, 152, 198, '#b9b4c8');
}
function paintStand(g) {   // álló gyertyatartó a kandalló mellett
  box(g, 66, 172, 2, 36, '#b08a3a'); box(g, 61, 208, 12, 2, '#b08a3a'); box(g, 63, 206, 8, 2, '#d8b45a');
  box(g, 59, 175, 16, 2, '#b08a3a'); for (const x of [59, 74]) box(g, x, 172, 2, 3, '#b08a3a');
}
// gyertyák: [x, a kanóc magassága, a gyertya hossza]
const CANDLES = [[40, 80, 11], [46, 84, 8], [132, 45, 10], [138, 49, 7], [60, 163, 9], [67, 158, 13], [75, 164, 8], [45, 123, 10], [113, 205, 9]];
function paintCandles(g) {
  for (const [x, y] of [[43, 95], [135, 59]]) { box(g, x - 7, y, 15, 3, '#2e2a34'); box(g, x - 1, y + 3, 3, 7, '#2e2a34'); }
  for (const [x, y, h] of CANDLES) { box(g, x - 1, y + 2, 3, h, '#efe3c2'); box(g, x + 1, y + 2, 1, h, '#c9b88c'); dot(g, x - 1, y + 3, '#fff8e0'); dot(g, x, y + 1, '#3a2a20'); }
}
function towerStatic() {
  const c = document.createElement('canvas'); c.width = TW; c.height = TH;
  const g = c.getContext('2d'), rnd = towerRandom(4127);
  paintWall(g, rnd);
  paintWindowFrame(g);
  paintFloor(g, rnd);
  paintFireplace(g, rnd);
  paintShelves(g);
  paintStand(g);
  paintCandles(g);
  paintTable(g);
  paintWeb(g, 0, 10, 1, 1, 42); paintWeb(g, 180, 10, -1, 1, 34); paintWeb(g, 126, 97, 1, 1, 9);
  return c;
}

// ---------- a valódi budapesti időjárás (Open-Meteo, kulcs és személyes adat nélkül) ----------
const METEO = 'https://api.open-meteo.com/v1/forecast?latitude=47.4979&longitude=19.0402&current=weather_code,cloud_cover,wind_speed_10m&daily=sunrise,sunset&forecast_days=1&timezone=Europe%2FBudapest';
let weather = null, weatherAt = 0;
function weatherFrom(j) {
  const c = j.current, code = c.weather_code, hours = v => { const m = String(v).match(/^(\S+)T(\d\d):(\d\d)/); return m && { date: m[1], h: +m[2] + m[3] / 60 }; };
  const level = (light, heavy) => heavy.includes(code) ? 3 : light.includes(code) ? 1 : 2;
  const rain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95 ? level([51, 53, 56, 61, 66, 80], [65, 67, 82, 96, 99]) : 0;
  const snow = (code >= 71 && code <= 77) || code === 85 || code === 86 ? level([71, 77, 85], [75, 86]) : 0;
  const fog = code === 45 || code === 48, storm = code >= 95;
  const cloud = Math.max(c.cloud_cover / 100, rain || snow ? .85 : 0);
  return { rain, snow, fog, storm, cloud, wind: c.wind_speed_10m, rise: hours(j.daily?.sunrise?.[0]), set: hours(j.daily?.sunset?.[0]) };
}
async function loadWeather() {
  if (Date.now() - weatherAt < 15 * 60000) return;
  weatherAt = Date.now();
  try {
    const res = await fetch(METEO, { cache: 'no-store' });
    weather = weatherFrom(await res.json());
  } catch { weather = null; weatherAt = Date.now() - 14 * 60000; }   // egy perc múlva újra próbálja
}
// a budapesti falióra (akkor is, ha a készülék más időzónában van)
function budapest(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(now).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, h: +p.hour + p.minute / 60 };
}

// ---------- az ég: a nap és a hold a napszak szerint ----------
function sunTimes(now) {
  const doy = (now - new Date(now.getFullYear(), 0, 1)) / 864e5, c = Math.cos(2 * Math.PI * (doy + 10) / 365);
  const dst = (new Date(now.getFullYear(), 0, 1).getTimezoneOffset() - now.getTimezoneOffset()) / 60;
  return { rise: 5.9 + 1.55 * c + dst, set: 18.15 - 2.15 * c + dst };
}
const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - k) + parseInt(b.substr(i, 2), 16) * k).toString(16).padStart(2, '0')).join('');
function skyState(now) {
  const { date, h } = budapest(now), approx = sunTimes(now);
  const rise = weather?.rise?.date === date ? weather.rise.h : approx.rise, set = weather?.set?.date === date ? weather.set.h : approx.set;
  const day = h >= rise && h < set;
  const way = day ? (h - rise) / (set - rise) : ((h - set + 24) % 24) / (24 - set + rise);   // 0 → 1: keltétől nyugtáig
  const near = Math.min(Math.abs(h - rise), Math.abs(h - set));   // pirkadat és alkony
  const dusk = Math.max(0, 1 - near / 1.2);
  let top = day ? '#4d8fe0' : '#0a0c24', low = day ? '#bfe3ff' : '#26285a';
  top = mix(top, '#3b2a66', dusk); low = mix(low, '#ff8a4c', dusk);
  const gray = Math.max(0, ((weather?.cloud || 0) - .45) / .55) * (weather?.rain || weather?.storm ? 1 : .8);   // borús ég
  top = mix(top, day ? '#6d7686' : '#15161f', gray); low = mix(low, day ? '#aab2bd' : '#2b2c3a', gray);
  return { day, way, dusk, top, low };
}
function paintSky(g, sky, t, now, stars) {
  g.save(); windowPath(g); g.clip();
  const bottom = WIN.y + WIN.h;
  for (let y = WIN.y; y < bottom; y += 4) box(g, WIN.x, y, WIN.w, 4, mix(sky.top, sky.low, (y - WIN.y) / WIN.h));
  const w = weather || { rain: 0, snow: 0, fog: false, storm: false, cloud: .15, wind: 8 };
  if (!sky.day && w.cloud < .6 && !w.fog) for (const [x, y, p] of stars) if ((t * .7 + p) % 3 > .5) dot(g, x, y, (t + p) % 5 < 2 ? '#fff' : '#9aa4d8');
  // égitest: balról jobbra, ívben
  const x = WIN.x + 6 + sky.way * (WIN.w - 12), y = bottom - 30 - Math.sin(sky.way * Math.PI) * 46;
  g.save(); g.globalAlpha = w.fog ? .35 : 1 - .9 * Math.max(0, (w.cloud - .5) * 2);   // felhő mögött halvány
  if (sky.day) {
    disc(g, x, y, 10, mix(sky.top, '#ffe27a', .3)); disc(g, x, y, 7, sky.dusk > .4 ? '#ff9a3c' : '#ffd84a'); disc(g, x - 1, y - 1, 4, sky.dusk > .4 ? '#ffc56a' : '#fff3b0');
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + t * .4; dot(g, x + Math.cos(a) * 12, y + Math.sin(a) * 12, '#ffe27a'); }
  } else {
    disc(g, x, y, 11, mix(sky.top, '#cfd8ff', .18)); disc(g, x, y, 8, '#e9ecff');
    // valódi holdfázis: a sötét rész takarása
    const age = (((+now - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % 29.5306) / 29.5306;
    for (let dy = -8; dy <= 8; dy++) {
      const w = Math.floor(Math.sqrt(64 - dy * dy + 6)), edge = Math.cos(2 * Math.PI * age) * w;
      for (let dx = -w; dx <= w; dx++) {
        const lit = age < .5 ? dx >= edge : dx <= -edge;
        if (!lit) dot(g, Math.round(x) + dx, Math.round(y) + dy, '#2c3060');
      }
    }
    dot(g, x + 3, y - 2, '#b9bfe0'); dot(g, x + 4, y + 3, '#b9bfe0'); dot(g, x + 1, y + 1, '#b9bfe0');
  }
  g.restore();
  // felhők: annyi, amennyire borult; a széllel gyorsulnak
  const drift = 1 + w.wind / 12;
  const CLOUDS = [[2.2, 52, 0], [1.3, 76, 60], [1.7, 40, 30], [1.1, 63, 95], [2, 88, 15], [1.5, 48, 75], [1.2, 70, 45], [1.9, 34, 5]];
  CLOUDS.slice(0, Math.round(w.cloud * 8)).forEach(([speed, cy, o]) => {
    const cx = WIN.x - 20 + ((t * speed * drift + o) % (WIN.w + 40));
    const dull = w.rain || w.snow || w.storm || w.fog || w.cloud > .85;
    const c = sky.day ? (dull ? '#7d8696' : mix(sky.low, '#ffffff', .75)) : (dull ? '#242636' : '#3a3f72');
    box(g, cx - 9, cy, 18, 3, c); box(g, cx - 5, cy - 2, 9, 2, c); box(g, cx - 12, cy + 2, 14, 2, c);
  });
  // távoli dombok és kastély
  let hill = sky.day ? '#46704f' : '#111433', far = sky.day ? '#6f8fa8' : '#1a1d45';
  if (w.snow) { hill = sky.day ? '#dfe6f2' : '#59618c'; far = sky.day ? '#9aabc4' : '#282d58'; }
  for (let i = 0; i < WIN.w; i++) box(g, WIN.x + i, 100 + Math.sin(i / 11) * 6, 1, 30, far);
  box(g, 96, 86, 16, 18, far); box(g, 94, 78, 5, 26, far); box(g, 110, 82, 5, 22, far); line(g, 94, 77, 96, 72, far); line(g, 96, 72, 98, 77, far);
  for (let i = 0; i < 5; i++) box(g, 96 + i * 4, 84, 2, 2, far);
  if (!sky.day) { dot(g, 101, 91, '#ffcf5a'); dot(g, 96, 84, '#ffcf5a'); dot(g, 107, 95, '#ffcf5a'); }
  for (let i = 0; i < WIN.w; i++) box(g, WIN.x + i, 110 + Math.sin(i / 8 + 2) * 4, 1, 20, hill);
  if (w.fog) for (let y = 70; y < bottom; y += 6) box(g, WIN.x, y, WIN.w, 6, `rgba(${sky.day ? '214,219,228' : '110,116,150'},${.25 + .5 * (y - 70) / (bottom - 70)})`);
  if (w.rain) {   // eső a szélnek megfelelő dőléssel, és lecsorgó cseppek az üvegen
    const slant = Math.min(.6, w.wind / 50), c = sky.day ? '#dbe8ff' : '#8fa4e0';
    for (let i = 0; i < 18 * w.rain; i++) {
      const p = (t * (1.3 + (i % 5) * .12) + i * .618) % 1;
      const rx = WIN.x + ((i * 37) % (WIN.w + 30)) - 20 + p * WIN.h * slant, ry = WIN.y + p * WIN.h;
      line(g, rx, ry, rx + 5 * slant, ry + 5, c);
    }
    for (let i = 0; i < 3 + 2 * w.rain; i++) {
      const p = (t * (.09 + (i % 3) * .03) + i * .41) % 1, dx = WIN.x + 4 + ((i * 23) % (WIN.w - 8)), dy = WIN.y + 12 + p * (WIN.h - 14);
      box(g, dx, dy, 2, 2, '#eef6ff'); box(g, dx, dy - 4, 1, 4, 'rgba(220,235,255,.45)');
    }
  }
  if (w.snow) {
    for (let i = 0; i < 26 * w.snow; i++) {
      const p = (t * (.09 + (i % 4) * .025) + i * .618) % 1, big = i % 5 === 0;
      const sx = WIN.x + ((i * 29 + t * w.wind * .5 + Math.sin(t * 1.4 + i) * 4) % WIN.w), sy = WIN.y + p * WIN.h;
      box(g, sx, sy, big ? 2 : 1, big ? 2 : 1, '#ffffff');
    }
    for (let i = 0; i < WIN.w; i++) box(g, WIN.x + i, bottom - 3 - Math.round(2 + 2 * Math.sin(i / 7)), 1, 8, '#eef3ff');   // hó a párkányon
  }
  if (w.storm) {
    const f = lightning(t);
    if (f) {
      box(g, WIN.x, WIN.y, WIN.w, WIN.h, `rgba(235,240,255,${f * .65})`);
      let lx = WIN.x + 16 + (Math.floor(t / 6) * 23) % 34, ly = WIN.y;
      for (let i = 0; i < 6; i++) { const nx = lx + (i % 2 ? 6 : -4), ny = ly + 11; line(g, lx, ly, nx, ny, '#fff'); line(g, lx + 1, ly, nx + 1, ny, '#cfe0ff'); lx = nx; ly = ny; }
    }
  }
  // denevérek
  if (!w.rain && !w.snow && (!sky.day || sky.dusk > 0)) for (const [o, y0] of [[0, 62], [23, 84]]) {
    const p = (t * 14 + o * 6) % 260;
    if (p > WIN.w + 20) continue;
    const bx = WIN.x + WIN.w + 10 - p, by = y0 + Math.sin(t * 3 + o) * 4, up = Math.floor(t * 7 + o) % 2;
    box(g, bx - 1, by, 3, 2, '#05040a');
    line(g, bx - 1, by, bx - 5, by + (up ? -2 : 2), '#05040a'); line(g, bx + 1, by, bx + 5, by + (up ? -2 : 2), '#05040a');
  }
  g.restore();
}
function paintLattice(g) {   // ólomkeret az ablakon
  g.save(); windowPath(g); g.clip();
  box(g, WIN.x + WIN.w / 2 - 1, WIN.y, 3, WIN.h, '#2a1c18'); box(g, WIN.x, WIN.y + 34, WIN.w, 3, '#2a1c18'); box(g, WIN.x, WIN.y + 65, WIN.w, 2, '#2a1c18');
  g.restore();
}

// 6 másodpercenként kettős villanás
const lightning = t => { const p = t % 6; return p < .12 ? 1 : p > .25 && p < .34 ? .6 : 0; };

// ---------- mozgó részek ----------
function glow(g, x, y, r, color, alpha) {
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, color); f.addColorStop(1, 'rgba(0,0,0,0)');
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha; g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
}
function flame(g, x, y, t, seed) {
  const wild = weather?.wind > 25 ? 2 : 1;   // viharos szélben jobban lobog
  const f = Math.floor(t * 9 * wild + seed * 7) % 4, sway = [0, 1, 0, -1][f] * wild, tall = 5 + [0, 1, 2, 1][f];
  box(g, x - 1, y - 2, 3, 3, '#ff9a2e'); box(g, x, y - tall + 2, 1, tall - 2, '#ffb23c'); dot(g, x + sway, y - tall + 1, '#ff7a1e'); box(g, x, y - 2, 1, 2, '#fff2a8');
}
function paintFire(g, t) {
  const step = Math.floor(t * 11);
  for (const [layer, color, tall] of [[0, '#c2301c', 24], [1, '#ff7a1e', 18], [2, '#ffc53c', 12], [3, '#fff2a8', 6]]) {
    for (let x = 14 + layer * 3; x <= 40 - layer * 3; x++) {
      const n = Math.abs(Math.sin(x * 12.9898 + step * (3.3 + layer) + layer * 7) * 43758.5453) % 1;
      const h = tall * (.55 + .45 * n) * (1 - Math.abs(x - 27) / 22);
      box(g, x, 196 - h, 1, h, color);
    }
  }
  for (let i = 0; i < 7; i++) {   // szikrák
    const p = (t * (.5 + i * .07) + i * .37) % 1;
    dot(g, 17 + i * 3 + Math.sin(t * 3 + i) * 3, 188 - p * 30, p < .6 ? '#ffb23c' : '#c2301c');
  }
}
function paintBubbles(g, t) {
  // polcon: apró buborékok a folyadékban
  BOTTLES.forEach(([x, s, kind, color], n) => {
    const base = SHELVES[s], tall = kind === 'tall' ? 6 : 4;
    for (let i = 0; i < 2; i++) { const p = (t * (.6 + (n % 3) * .2) + i * .5 + n * .13) % 1; dot(g, x - 1 + ((n + i * 2) % 3), base - 2 - p * tall, mix(color, '#ffffff', .75)); }
    glow(g, x, base - 5, 9, color, .16 + .1 * Math.sin(t * 1.6 + n * 2));
  });
  // lombikok a láng fölött
  [[156, '#4cf0a0', 0], [172, '#ff6ad0', .4]].forEach(([x, color, o]) => {
    flame(g, x, 212, t * 1.4, o + 1); glow(g, x, 209, 11, '#ff8a2e', .45);
    for (let i = 0; i < 4; i++) { const p = (t * 1.3 + i * .25 + o) % 1; dot(g, x - 2 + ((i * 3) % 5), 199 - p * 6, mix(color, '#ffffff', .65)); }
    for (let i = 0; i < 6; i++) {   // felszálló színes buborékok
      const p = (t * .35 + i / 6 + o) % 1, bx = x + Math.sin(p * 9 + i) * (1 + p * 4), by = 184 - p * 34, r = i % 3 ? 1 : 2;
      g.globalAlpha = 1 - p;
      if (r === 2) { box(g, bx - 1, by - 1, 3, 3, color); dot(g, bx - 1, by - 1, '#fff'); } else box(g, bx, by, 2, 2, mix(color, '#ffffff', .25));
      g.globalAlpha = 1;
    }
    glow(g, x, 195, 16, color, .3);
  });
  glow(g, 159, 112, 12, '#9fd8ff', .25 + .2 * Math.sin(t * 2));   // kristálygömb
}
function paintSpider(g, x, y, t, moving) {
  const k = moving ? Math.floor(t * 8) % 2 : 0;
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const up = (i + k) % 2;
    line(g, x + s, y - 1 + i, x + s * 4, y - 3 + i * 2 - up, '#08060c'); dot(g, x + s * 5, y - 2 + i * 2 - up, '#08060c');
  }
  disc(g, x, y + 2, 2, '#08060c'); box(g, x - 1, y - 2, 3, 3, '#08060c'); dot(g, x - 1, y - 2, '#ff3b30'); dot(g, x + 1, y - 2, '#ff3b30');
}
// a falon mászó pók útja: megáll, majd továbbindul
const CRAWL = [[10, 52], [28, 62], [20, 90], [8, 108], [30, 116], [24, 72]];
function paintSpiders(g, t) {
  const leg = 3.2, i = Math.floor(t / leg) % CRAWL.length, p = Math.min(1, (t % leg) / 1.9);
  const [ax, ay] = CRAWL[i], [bx, by] = CRAWL[(i + 1) % CRAWL.length];
  paintSpider(g, Math.round(ax + (bx - ax) * p), Math.round(ay + (by - ay) * p), t, p < 1);
  const y = Math.round(34 + Math.sin(t * .7) * 14);   // a másik a fonalán leng
  line(g, 160, 12, 160, y - 2, 'rgba(220,220,235,.55)'); paintSpider(g, 160, y, t * .5, true);
}
function paintGhost(g, t) {
  const p = (t + 16) % 22;   // időnként átlebeg a szobán
  if (p > 9) return;
  const x = Math.round(-14 + p / 9 * 208), y = Math.round(126 + Math.sin(t * 2) * 5), a = .34 * Math.min(1, p, 9 - p);
  g.save(); g.globalAlpha = a;
  disc(g, x, y, 8, '#dfe9ff'); box(g, x - 8, y, 17, 12, '#dfe9ff');
  for (let i = 0; i < 17; i++) box(g, x - 8 + i, y + 12, 1, 2 + Math.round(2 * Math.sin(i * 1.1 + t * 5)), '#dfe9ff');
  g.globalAlpha = a * 2.4; box(g, x - 1, y - 2, 2, 3, '#141230'); box(g, x + 4, y - 2, 2, 3, '#141230'); box(g, x + 1, y + 4, 3, 3, '#141230');
  g.restore();
}
function paintTower(g, base, t, now, stars, hero) {
  g.clearRect(0, 0, TW, TH);
  const sky = skyState(now);
  paintSky(g, sky, t, now, stars);
  g.drawImage(base, 0, 0);
  paintLattice(g);
  // félhomály: nappal világosabb, éjjel sötétebb
  box(g, 0, 0, TW, TH, sky.day ? 'rgba(14,8,30,.16)' : 'rgba(8,6,28,.38)');
  g.save(); windowPath(g); g.clip(); paintSky(g, sky, t, now, stars); g.restore(); paintLattice(g);
  // az ablakon beeső fény
  g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = sky.day ? (sky.dusk > .4 ? 'rgba(255,140,80,.09)' : 'rgba(255,236,170,.08)') : 'rgba(120,150,255,.07)';
  g.beginPath(); g.moveTo(WIN.x, WIN.y + WIN.h + 6); g.lineTo(WIN.x + WIN.w, WIN.y + WIN.h + 6); g.lineTo(130, 252); g.lineTo(40, 252); g.closePath(); g.fill(); g.restore();
  paintFire(g, t);
  glow(g, 27, 185, 62 + Math.sin(t * 9) * 3, '#ff7a1e', .34 + .05 * Math.sin(t * 13));
  CANDLES.forEach(([x, y], i) => { glow(g, x, y - 3, 15 + Math.sin(t * 8 + i * 2), '#ffb23c', .36); flame(g, x, y, t, i * .37); });
  paintBubbles(g, t);
  paintSpiders(g, t);
  hero?.(g, t);   // az avatár
  // szempár a gerendák sötétjében
  if (t % 7 < 5 && (t % 2.3) > .15) { for (const x of [118, 122]) dot(g, x, 16, '#c8ff5a'); }
  paintGhost(g, t);
  if (weather?.storm && lightning(t)) box(g, 0, 0, TW, TH, `rgba(200,215,255,${lightning(t) * .16})`);   // a villám a szobát is bevilágítja
}
// a jelenet beillesztése: addig mozog, amíg az oldalon van
function towerScene(chosen = () => '', who = '') {
  const canvas = document.createElement('canvas');
  canvas.width = TW; canvas.height = TH; canvas.className = 'tower';
  canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Középkori mágustorony szobája');
  const g = canvas.getContext('2d'), base = towerStatic(), rnd = towerRandom(99);
  const stars = Array.from({ length: 34 }, () => [WIN.x + Math.floor(rnd() * WIN.w), WIN.y + Math.floor(rnd() * 58), rnd() * 6]);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, start = performance.now();
  let last = -1e9, shown = false, at = 0;
  const wizard = avatarPainter(), scene = document.createElement('div');
  const hero = (c, t) => { paintChest(c, 6, 222, !!scene.querySelector('.painting.open')); if (chosen()) wizard(c, chosen(), t, heroOf(who).gear); };
  // a licenc megköveteli a forrás linkjét: egy apró jel a kép sarkában
  const source = document.createElement('a');
  source.className = 'meteo'; source.href = 'https://open-meteo.com/'; source.target = '_blank'; source.rel = 'noopener'; source.textContent = 'i';
  source.title = 'Időjárásadatok: Open-Meteo.com'; source.setAttribute('aria-label', source.title);
  loadWeather();
  const tick = ms => {
    if (canvas.isConnected) shown = true; else if (shown) return;
    requestAnimationFrame(tick);   // előre kérjük a következő képkockát, hogy egy hiba se állíthassa le az animációt
    loadWeather();
    if (ms - last >= (calm ? 60000 : 83)) { last = ms; at = Math.max(0, ms - start) / 1000; paintTower(g, base, at, new Date(), stars, hero); }
  };
  paintTower(g, base, 0, new Date(), stars, hero);
  requestAnimationFrame(tick);
  scene.className = 'towerbox';
  const frame = document.createElement('div');
  frame.className = 'frame';
  frame.append(canvas, source);
  if (who && chosen()) frame.append(...heroLinks(who, chosen));
  scene.append(frame);
  return scene;
}

// ---------- a Shop: középkori bolt, egyelőre üres polcokkal (a termékek később kerülnek rájuk) ----------
function paintPlank(g, rnd, x, y, w, h, color, light, dark) {
  box(g, x, y, w, h, color); box(g, x, y, w, 1, light); box(g, x, y + h - 1, w, 1, dark);
  for (let i = 0; i < w / 6; i++) box(g, x + 1 + rnd() * (w - 7), y + 1 + rnd() * Math.max(1, h - 2), 2 + rnd() * 5, 1, rnd() < .5 ? dark : light);
}
// a bolt magasabb a toronynál: az oldal görgethető a pultig
const SHOP_H = 580, SHOP_DROP = 310;   // ennyivel került lejjebb a pult és a padló
function paintShopRoom(g, rnd) {
  // deszkafal, fagerendás vázzal
  const floor = FLOOR + 10 + SHOP_DROP;
  for (let x = 0; x < TW; x += 12) paintPlank(g, rnd, x, 0, 12, floor, ['#4b3226', '#533829', '#462f24'][Math.floor(rnd() * 3)], '#5f4130', '#35221a');
  for (let x = 0; x < TW; x += 12) box(g, x, 0, 1, floor, '#241610');
  box(g, 0, 0, TW, 11, '#2a1a12'); box(g, 0, 10, TW, 2, '#120a07'); box(g, 0, 2, TW, 1, '#5a3a26');
  for (const x of [0, 174]) { box(g, x, 0, 6, floor, '#2f1d13'); box(g, x + 1, 0, 1, floor, '#4e3220'); }
  line(g, 6, 30, 24, 11, '#2f1d13'); line(g, 6, 31, 25, 11, '#2f1d13'); line(g, 173, 30, 155, 11, '#2f1d13'); line(g, 173, 31, 154, 11, '#2f1d13');
  // padló
  box(g, 0, floor, TW, SHOP_H - floor, '#2b1b16');
  for (let y = floor, h = 7; y < SHOP_H; y += h, h += 2) {
    box(g, 0, y, TW, 1, '#120a07'); box(g, 0, y + 1, TW, 1, '#4a2f22');
    for (let x = rnd() * 40; x < TW; x += 30 + rnd() * 30) box(g, x, y, 1, h, '#120a07');
  }
  // cégér: érme a láncon
  line(g, 78, 11, 78, 18, '#8a8694'); line(g, 101, 11, 101, 18, '#8a8694');
  paintPlank(g, rnd, 68, 18, 44, 20, '#7a4f2c', '#a06c3e', '#4a2e18'); box(g, 68, 18, 2, 20, '#4a2e18'); box(g, 110, 18, 2, 20, '#4a2e18');
  disc(g, 90, 28, 7, '#c8942c'); disc(g, 90, 28, 5, '#ffd766'); box(g, 89, 24, 2, 9, '#c8942c'); dot(g, 87, 26, '#fff3c4');
}
function paintShopShelves(g, rnd) {
  // 1. láncon lógó, egyenes deszka (bal fent)
  for (const x of [13, 58]) for (let y = 11; y < 66; y += 3) box(g, x, y, 2, 2, y % 6 < 3 ? '#9a96a8' : '#5e5a6a');
  paintPlank(g, rnd, 9, 66, 55, 5, '#9a6a3a', '#c08c52', '#5c3c1e');
  // 2. boltíves falifülke két rekesszel (jobb fent)
  disc(g, 143, 54, 27, '#6b3f26'); box(g, 116, 54, 55, 54, '#6b3f26');
  disc(g, 143, 54, 23, '#24140d'); box(g, 120, 54, 47, 50, '#24140d');
  paintPlank(g, rnd, 118, 73, 51, 4, '#8a5432', '#b07044', '#4e2c16'); paintPlank(g, rnd, 114, 104, 59, 6, '#8a5432', '#b07044', '#4e2c16');
  for (const x of [121, 165]) { dot(g, x, 57, '#d8b45a'); dot(g, x, 90, '#d8b45a'); }
  // 3. vastag, göcsörtös rönkdeszka háromszög tartókkal (bal középen)
  for (let x = 8; x < 82; x++) { const top = 109 + Math.round(Math.sin(x / 7) * 1.2), h = 8 + Math.round(Math.sin(x / 5 + 1) * 1.5); box(g, x, top, 1, h, '#7b5531'); dot(g, x, top, '#a9794a'); dot(g, x, top + h - 1, '#3f2914'); }
  for (const x of [24, 49, 70]) { disc(g, x, 113, 2, '#4a3018'); dot(g, x, 113, '#2a1a0c'); }
  disc(g, 8, 113, 4, '#c49a62'); disc(g, 8, 113, 2, '#8a6238'); dot(g, 8, 113, '#c49a62');
  for (const x of [17, 66]) for (let i = 0; i < 12; i++) box(g, x, 118 + i, 12 - i, 1, i === 0 ? '#6b4328' : '#4a2c1a');
  // 4. lépcsős polc (jobb középen)
  paintPlank(g, rnd, 138, 129, 36, 4, '#b58a52', '#dbae70', '#6e5028'); paintPlank(g, rnd, 92, 147, 50, 4, '#b58a52', '#dbae70', '#6e5028');
  box(g, 138, 129, 3, 22, '#8a6738'); box(g, 92, 151, 3, 9, '#6e5028'); box(g, 171, 133, 3, 25, '#6e5028'); line(g, 94, 159, 106, 151, '#6e5028'); line(g, 172, 157, 152, 133, '#6e5028');
  // 5. hosszú, faragott tartós polc (lent)
  paintPlank(g, rnd, 8, 167, 164, 7, '#5e2f22', '#8c4a34', '#35170f'); box(g, 8, 174, 164, 2, '#1c0c08');
  for (const x of [16, 62, 112, 158]) { box(g, x, 176, 7, 4, '#4a241a'); disc(g, x + 3, 182, 3, '#4a241a'); disc(g, x + 3, 182, 1, '#8c4a34'); box(g, x + 2, 185, 3, 4, '#4a241a'); }
  for (let x = 12; x < 170; x += 8) dot(g, x, 170, '#d8b45a');
  // 6. rekeszes szekrény: hat fakk (bal oldalt)
  box(g, 9, 194, 80, 76, '#6e4526'); box(g, 7, 191, 84, 4, '#8a5830'); box(g, 7, 191, 84, 1, '#b98250'); box(g, 7, 270, 84, 3, '#4a2c14');
  for (const y of [197, 234]) for (const x of [12, 37, 62]) {
    box(g, x, y, 22, 33, '#24140d'); box(g, x, y, 22, 2, '#120a07');
    paintPlank(g, rnd, x, y + 30, 22, 3, '#9a6a3a', '#c08c52', '#5c3c1e');
  }
  for (const x of [12, 86]) for (const y of [193, 232, 269]) dot(g, x, y, '#d8b45a');
  // 7. kötélen függő kétszintes polc (jobb oldalt)
  for (const x of [104, 164]) {
    for (let y = 186; y < 262; y++) { dot(g, x + (y % 4 < 2 ? 0 : 1), y, '#c9a86a'); }
    disc(g, x, 186, 2, '#5a5668');
  }
  for (const y of [224, 260]) { paintPlank(g, rnd, 97, y, 75, 5, '#a9793f', '#d29c58', '#66441e'); for (const x of [104, 164]) { disc(g, x + 1, y + 6, 2, '#c9a86a'); } }
  // középső gerenda
  paintPlank(g, rnd, 0, 278, TW, 9, '#33201a', '#5a3a26', '#140c0a');
  for (let x = 10; x < TW; x += 34) dot(g, x, 282, '#8a7a6a');
  // 8. sötét tölgypolc kovácsoltvas tartókkal
  paintPlank(g, rnd, 8, 320, 164, 6, '#4a3020', '#76503a', '#26150c');
  for (const x of [20, 90, 160]) { box(g, x, 326, 2, 16, '#25222c'); line(g, x + 2, 340, x + 12, 327, '#25222c'); line(g, x - 1, 340, x - 11, 327, '#25222c'); dot(g, x, 343, '#6e6a7c'); disc(g, x, 323, 1, '#9a96a8'); }
  // 9. falnak döntött létrapolc (bal oldalt)
  line(g, 22, 334, 8, 440, '#7a5230'); line(g, 23, 334, 9, 440, '#5c3c1e'); line(g, 62, 334, 76, 440, '#7a5230'); line(g, 61, 334, 75, 440, '#5c3c1e');
  for (const [y, x, w] of [[362, 14, 56], [394, 10, 64], [428, 6, 72]]) paintPlank(g, rnd, x, y, w, 4, '#b58a52', '#dbae70', '#6e5028');
  // 10. két rövid, lekerekített polc (jobb oldalt)
  for (const [x, y] of [[92, 366], [116, 408]]) {
    paintPlank(g, rnd, x + 2, y, 52, 4, '#8a3f34', '#b8604a', '#4e1f18'); paintPlank(g, rnd, x + 5, y + 4, 46, 2, '#6e3028', '#8a3f34', '#35170f');
    disc(g, x + 2, y + 2, 2, '#8a3f34'); disc(g, x + 53, y + 2, 2, '#8a3f34');
    for (const bx of [x + 10, x + 42]) for (let i = 0; i < 8; i++) box(g, bx + i / 2, y + 6 + i, 6 - i * .7, 1, '#4e1f18');
  }
  // 11. görbe ágból faragott polc
  for (let x = 6; x < 174; x++) {
    const top = 462 + Math.round(Math.sin(x / 19) * 2), h = 7 + Math.round(Math.sin(x / 9) * 1.4);
    box(g, x, top, 1, h, '#6a5138'); dot(g, x, top, '#9c7c56'); dot(g, x, top + h - 1, '#33251a'); if (x % 11 === 3) box(g, x, top + 2, 4, 1, '#4a3724');
  }
  for (const [x, d] of [[34, 1], [142, -1]]) { line(g, x, 470, x + d * 12, 492, '#4a3724'); line(g, x + 1, 470, x + d * 12 + 1, 492, '#33251a'); line(g, x + d * 4, 477, x - d * 4, 488, '#4a3724'); }
  for (const [x, y] of [[5, 462], [52, 459], [118, 460], [175, 462]]) { disc(g, x, y, 2, '#4f7a3a'); dot(g, x - 1, y - 1, '#7fae58'); }
}
function paintShopProps(g, rnd) {
  // pult
  paintPlank(g, rnd, 40, 208, 102, 7, '#8a5830', '#b98250', '#4a2c14');
  box(g, 44, 215, 94, 47, '#4e2f1c');
  for (const x of [48, 79, 110]) { box(g, x, 220, 24, 36, '#3a2113'); box(g, x + 2, 222, 20, 32, '#5c3820'); box(g, x + 2, 222, 20, 1, '#7a4e2e'); }
  box(g, 44, 262, 94, 3, '#2a180e');
  // mérleg
  box(g, 56, 206, 13, 2, '#b08a3a'); box(g, 61, 190, 3, 16, '#b08a3a'); box(g, 50, 191, 25, 1, '#d8b45a'); dot(g, 62, 188, '#ffd766');
  for (const x of [51, 73]) { line(g, x, 192, x - 4, 199, '#8a8694'); line(g, x, 192, x + 4, 199, '#8a8694'); box(g, x - 4, 200, 9, 2, '#d8b45a'); }
  // erszény és érmék
  disc(g, 122, 202, 6, '#7a4a2a'); box(g, 119, 193, 7, 4, '#7a4a2a'); box(g, 118, 196, 9, 1, '#d8b45a');
  for (const [x, y] of [[108, 206], [112, 207], [131, 206], [110, 204]]) { box(g, x, y, 4, 2, '#ffd766'); dot(g, x + 1, y, '#fff3c4'); }
  // hordó
  box(g, 6, 220, 30, 40, '#6e4526'); box(g, 9, 217, 24, 3, '#8a5830'); box(g, 4, 228, 34, 24, '#6e4526');
  for (let x = 10; x < 36; x += 6) box(g, x, 220, 1, 40, '#4a2c16');
  for (const y of [225, 251]) box(g, 4, y, 34, 3, '#5a5668');
  // ládák
  for (const [x, y, w, h] of [[146, 236, 30, 26], [152, 217, 22, 19]]) {
    paintPlank(g, rnd, x, y, w, h, '#8a6238', '#b58a52', '#543a1c');
    box(g, x, y, 3, h, '#63441f'); box(g, x + w - 3, y, 3, h, '#63441f'); line(g, x + 3, y + 2, x + w - 4, y + h - 3, '#63441f');
  }
  // gyertya a pulton
  box(g, 91, 198, 3, 10, '#efe3c2'); box(g, 93, 198, 1, 10, '#c9b88c'); box(g, 88, 207, 9, 1, '#b08a3a'); dot(g, 92, 197, '#3a2a20');
}
function paintCat(g, t) {   // a hordón alvó macska: szuszog, néha megmozdul a farka
  const up = Math.sin(t * 1.8) > 0 ? 1 : 0, c = '#17131c';
  box(g, 12, 209 - up, 17, 8 + up, c); box(g, 14, 208 - up, 12, 1, c);
  disc(g, 29, 211, 4, c); box(g, 26, 205, 2, 3, c); box(g, 31, 205, 2, 3, c);
  box(g, 27, 211, 2, 1, '#8a8694'); box(g, 31, 211, 2, 1, '#8a8694');   // csukott szemek
  const flick = t % 6 < 1 ? Math.round(Math.sin(t * 18) * 3) : 0;
  line(g, 12, 215, 7, 217, c); line(g, 7, 217, 6 + flick, 227, c); line(g, 8, 217, 7 + flick, 227, c);
  const z = (t * .4) % 1;   // z
  g.globalAlpha = 1 - z; const x = 34 + z * 6, y = 203 - z * 14; box(g, x, y, 4, 1, '#dfe9ff'); line(g, x + 3, y, x, y + 3, '#dfe9ff'); box(g, x, y + 3, 4, 1, '#dfe9ff'); g.globalAlpha = 1;
}
function paintLantern(g, t, x0) {   // lengő lámpás a mennyezetről
  const x = Math.round(x0 + Math.sin(t * 1.3 + x0) * 2.5), y = 40;
  line(g, x0, 11, x, y, '#8a8694');
  box(g, x - 4, y, 9, 2, '#3a3644'); box(g, x - 3, y + 2, 7, 9, '#ffcf5a'); box(g, x - 4, y + 2, 1, 9, '#3a3644'); box(g, x + 4, y + 2, 1, 9, '#3a3644'); box(g, x, y + 2, 1, 9, '#3a3644'); box(g, x - 4, y + 11, 9, 2, '#3a3644');
  glow(g, x, y + 6, 34 + Math.sin(t * 7 + x0) * 2, '#ffb23c', .34);
}
function paintShop(g, base, t) {
  g.clearRect(0, 0, TW, SHOP_H);
  g.drawImage(base, 0, 0);
  box(g, 0, 0, TW, SHOP_H, 'rgba(20,8,10,.14)');
  paintLantern(g, t, 66); paintLantern(g, t, 112);
  for (const [x, i] of [[48, 1], [92, 2], [134, 3]]) glow(g, x, 272, 30 + Math.sin(t * 6 + i) * 2, '#ffb23c', .2);   // a középső gerenda gyertyái
  for (const x of [48, 92, 134]) { box(g, x - 1, 271, 3, 7, '#efe3c2'); flame(g, x, 270, t, x * .13); }
  g.save(); g.translate(0, SHOP_DROP);
  flame(g, 92, 197, t, .3); glow(g, 92, 194, 26 + Math.sin(t * 8) * 2, '#ffb23c', .34);
  paintCat(g, t);
  g.restore();
  for (let i = 0; i < 34; i++) {   // porszemek a lámpafényben
    const p = (t * .012 + i * .618) % 1, x = 20 + (i * 47) % 140 + Math.sin(t * .6 + i) * 4;
    dot(g, x, 40 + p * 500, `rgba(255,230,170,${.55 * Math.sin(p * Math.PI)})`);
  }
}
function shopScene() {
  const canvas = document.createElement('canvas');
  canvas.width = TW; canvas.height = SHOP_H; canvas.className = 'tower shop';
  canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Középkori bolt fapolcokkal');
  const base = document.createElement('canvas'); base.width = TW; base.height = SHOP_H;
  const b = base.getContext('2d'), rnd = towerRandom(811), g = canvas.getContext('2d');
  paintShopRoom(b, rnd); paintShopShelves(b, rnd);
  b.save(); b.translate(0, SHOP_DROP); paintShopProps(b, rnd); b.restore();
  paintWeb(b, 180, 11, -1, 1, 24);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, start = performance.now();
  let last = -1e9, shown = false;
  const tick = ms => {
    if (canvas.isConnected) shown = true; else if (shown) return;
    requestAnimationFrame(tick);
    if (ms - last >= (calm ? 60000 : 83)) { last = ms; paintShop(g, base, Math.max(0, ms - start) / 1000); }
  };
  paintShop(g, base, 0);
  requestAnimationFrame(tick);
  const scene = document.createElement('div');
  scene.className = 'towerbox';
  scene.append(canvas);
  return scene;
}

// ---------- az avatár: varázsló vagy varázslónő, egyelőre alapruhában ----------
// Rétegekből épül (csizma, köpeny, öv, fej, haj, kalap), hogy a darabok később cserélhetők legyenek.
const AVATAR_STORE = 'orarend.avatar';
const WIZARDS = {
  m: { label: 'Varázsló', robe: '#55617e', fold: '#3f4860', light: '#6d7b9c', hat: '#4a5575', band: '#8a7a52', hair: '#6b4428', boot: '#4a2e1c' },
  f: { label: 'Varázslónő', robe: '#6a4a6e', fold: '#4e3452', light: '#86628a', hat: '#5a3e60', band: '#8a7a52', hair: '#8a4a26', boot: '#4a2e1c' },
};
const avatarKinds = () => { try { return JSON.parse(store.get(AVATAR_STORE)) || {}; } catch { return {}; } };
// a figura a saját kis vásznán: a láb alja (24, 70)
function drawWizard(g, kind, t, gear = {}) {
  const item = slot => ITEMS[gear[slot]];
  const c = WIZARDS[kind], she = kind === 'f', cx = 24, fy = 70, breath = Math.sin(t * 2.2) > .2 ? 1 : 0;
  const up = y => y - breath, skin = '#f2c29b', shade = '#d9a177';
  // hátsó réteg: köpeny
  const cape = item('kopeny');
  if (cape) for (let y = fy - 34; y < fy - 2; y++) {
    const half = Math.round(10 + (y - fy + 34) * .2) + (y > fy - 12 ? Math.round(Math.sin(t * 2.2 + y / 3)) : 0);
    box(g, cx - half, y, half * 2 + 1, 1, cape.color); dot(g, cx - half, y, cape.dark); dot(g, cx + half, y, cape.dark); dot(g, cx - half + 2, y, cape.dark);
  }
  // nadrág: a köpeny ilyenkor térdig ér
  const pants = item('nadrag');
  if (pants) for (const x of [cx - 6, cx + 2]) { box(g, x, fy - 14, 5, 12, pants.color); box(g, x + 4, fy - 14, 1, 12, pants.dark); }
  // csizma
  const boot = item('cipo')?.color || c.boot;
  box(g, cx - 8, fy - 3, 7, 3, boot); box(g, cx + 2, fy - 3, 7, 3, boot); dot(g, cx - 9, fy - 1, boot); dot(g, cx + 9, fy - 1, boot);
  if (item('cipo')) for (const x of [cx - 8, cx + 2]) { box(g, x, fy - 6, 7, 3, boot); box(g, x, fy - 6, 7, 1, item('cipo').dark); }
  // hosszú haj a köpeny mögött
  if (she) { box(g, cx - 9, up(fy - 43), 19, 16, c.hair); box(g, cx - 8, up(fy - 27), 4, 3, c.hair); box(g, cx + 5, up(fy - 27), 4, 3, c.hair); }
  // köpeny
  const top = fy - 34, hem = pants ? fy - 12 : fy - 3;
  for (let y = top; y < hem; y++) {
    const k = (y - top) / (hem - top);
    const half = Math.round(she ? (k < .42 ? 7 - k * 5 : 5 + (k - .42) * 15) : 7 + k * 5);
    const yy = y < fy - 6 ? up(y) : y;
    box(g, cx - half, yy, half * 2 + 1, 1 + breath, c.robe);
    dot(g, cx - half, yy, c.fold); dot(g, cx + half, yy, c.fold);
    if (k > .45) { dot(g, cx - Math.round(half * .45), yy, c.fold); dot(g, cx + Math.round(half * .55), yy, c.fold); dot(g, cx - Math.round(half * .45) + 1, yy, c.light); }
  }
  box(g, cx - (she ? 10 : 11), hem - 1, she ? 21 : 23, 1, c.fold);
  // felső ruházat
  const shirt = item('felso');
  if (shirt) for (let y = top; y < fy - 21; y++) {
    const half = she ? 6 : 8;
    box(g, cx - half, up(y), half * 2 + 1, 1, shirt.color); dot(g, cx - half, up(y), shirt.dark); dot(g, cx + half, up(y), shirt.dark);
    if ((y - top) % 3 === 1) dot(g, cx, up(y), '#ffd766');
  }
  // nyakkivágás és kötélöv
  for (let i = 0; i < 4; i++) box(g, cx - 3 + i, up(top + i), 7 - i * 2, 1, '#d9d2bd');
  const belt = up(fy - 21);
  box(g, cx - (she ? 5 : 9), belt, she ? 11 : 19, 2, '#b8975a'); box(g, cx - 3, belt + 2, 1, 7, '#b8975a'); box(g, cx - 2, belt + 2, 1, 5, '#9a7c46'); dot(g, cx - 3, belt, '#e0c384');
  // ujjak és kezek
  for (const s of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const x = cx + s * (6 + Math.round(i * (she ? .2 : .32))), w = i < 9 ? 4 : 5;
      box(g, s < 0 ? x - w + 1 : x, up(fy - 33 + i), w, 1, c.robe);
      dot(g, s < 0 ? x - w + 1 : x + w - 1, up(fy - 33 + i), c.fold);
    }
    const hx = cx + s * (she ? 11 : 13) - 1;
    box(g, hx - 1, up(fy - 18), 5, 1, c.light); box(g, hx, up(fy - 17), 3, 3, skin); dot(g, hx + 1, up(fy - 15), shade);
  }
  // páncél: mellvért és vállvasak
  const armor = item('pancel');
  if (armor) {
    for (let y = top + 1; y < fy - 21; y++) { const half = (she ? 5 : 7) - (y > fy - 26 ? 1 : 0); box(g, cx - half, up(y), half * 2 + 1, 1, armor.color); dot(g, cx - half, up(y), armor.dark); dot(g, cx + half, up(y), armor.dark); }
    box(g, cx, up(top + 3), 1, 9, armor.light); box(g, cx - 4, up(top + 3), 2, 5, armor.light);
    for (const s of [-1, 1]) { const x = s < 0 ? cx - (she ? 11 : 12) : cx + (she ? 6 : 7); box(g, x, up(top), 6, 4, armor.color); box(g, x, up(top), 6, 1, armor.light); box(g, x, up(top + 4), 6, 1, armor.dark); }
  }
  // fej
  box(g, cx - 2, up(fy - 36), 5, 3, shade);
  disc(g, cx, up(fy - 42), 7, skin);
  const blink = t % 4.3 < .14;
  for (const x of [cx - 3, cx + 2]) { if (blink) box(g, x, up(fy - 41), 2, 1, shade); else { box(g, x, up(fy - 42), 2, 2, '#22264a'); dot(g, x, up(fy - 42), '#8fa0d0'); } }
  box(g, cx - 1, up(fy - 37), 3, 1, she ? '#c0564e' : '#a8604a'); dot(g, cx, up(fy - 39), shade);
  if (she) { dot(g, cx - 5, up(fy - 39), '#f0a090'); dot(g, cx + 5, up(fy - 39), '#f0a090'); }
  // szemüveg
  const specs = item('szemuveg');
  if (specs) for (const x of [cx - 4, cx + 1]) { box(g, x, up(fy - 43), 4, 1, specs.color); box(g, x, up(fy - 40), 4, 1, specs.color); box(g, x, up(fy - 43), 1, 4, specs.color); box(g, x + 3, up(fy - 43), 1, 4, specs.color); dot(g, cx, up(fy - 42), specs.color); }
  // ékszer: medál a nyakban
  const jewel = item('ekszer');
  if (jewel) { line(g, cx - 3, up(top), cx, up(top + 5), '#ffd766'); line(g, cx + 3, up(top), cx, up(top + 5), '#ffd766'); box(g, cx - 1, up(top + 5), 3, 3, jewel.color); dot(g, cx - 1, up(top + 5), '#ffffff'); }
  // haj elöl
  box(g, cx - 7, up(fy - 49), 15, 3, c.hair);
  if (she) { box(g, cx - 8, up(fy - 47), 3, 17, c.hair); box(g, cx + 6, up(fy - 47), 3, 17, c.hair); box(g, cx - 5, up(fy - 46), 4, 2, c.hair); }
  else { box(g, cx - 8, up(fy - 47), 2, 7, c.hair); box(g, cx + 7, up(fy - 47), 2, 7, c.hair); box(g, cx - 5, up(fy - 46), 5, 1, c.hair); }
  // fegyverek a kezekben (bal oldalt kard vagy varázsbot, jobb oldalt pajzs)
  const hand = she ? 11 : 13, handY = up(fy - 16);
  const held = () => {
    // gyűrűk: aprócska csillanás a kezeken
    for (const [slot, s] of [['gyuru1', -1], ['gyuru2', 1]]) if (item(slot)) { const x = cx + s * hand; box(g, x - 1, handY + 1, 3, 1, '#ffd766'); dot(g, x, handY + 1, item(slot).color); }
    const weapon = item('fegyver'), shield = item('pajzs');
    if (weapon?.type === 'kard') {
      const x = cx - hand - 1, long = weapon.two ? 27 : 17, wide = weapon.two ? 3 : 2;
      box(g, x, handY - long - 2, wide, long, weapon.color); dot(g, x + 1, handY - long - 3, weapon.color); box(g, x + wide - 1, handY - long - 2, 1, long, weapon.light);
      box(g, x - 2, handY - 2, wide + 4, 2, '#c8942c'); box(g, x, handY + 3, 2, weapon.two ? 5 : 3, '#5a3a22'); dot(g, x, handY + (weapon.two ? 8 : 6), '#ffd766');
    }
    if (weapon?.type === 'bot') paintStaff(g, cx - hand - 1, fy - 1, cx - hand - (weapon.two ? 2 : 3), handY - (weapon.two ? 34 : 26), weapon, t);
    if (shield) {
      const x = cx + hand;
      for (let i = 0; i < 16; i++) { const w = i < 9 ? 6 : 6 - Math.ceil((i - 8) * .75); if (w < 0) break; box(g, x - w, handY - 7 + i, w * 2 + 1, 1, shield.color); dot(g, x - w, handY - 7 + i, shield.light); dot(g, x + w, handY - 7 + i, shield.light); }
      box(g, x - 6, handY - 7, 13, 1, shield.light); box(g, x - 1, handY - 4, 3, 9, '#ffd766'); box(g, x - 3, handY - 2, 7, 3, '#ffd766');
    }
  };
  const hat = item('sapka');
  if (hat) {
    const b = up(fy - 48);
    if (gear.sapka === 'korona') { box(g, cx - 7, b - 2, 15, 4, '#ffd766'); for (const x of [-7, -4, 0, 4, 7]) box(g, cx + x, b - (x === 0 ? 7 : 5), 1, x === 0 ? 5 : 3, '#ffd766'); dot(g, cx, b, '#e8495a'); dot(g, cx - 4, b, '#4fb8ff'); dot(g, cx + 4, b, '#4fb8ff'); }
    else { disc(g, cx, b - 1, 8, hat.color); box(g, cx - 9, b, 19, 4, skin); box(g, cx - 9, b - 1, 19, 2, hat.dark); box(g, cx - 1, b - 1, 3, 7, hat.color); box(g, cx - 8, b + 1, 3, 8, hat.color); box(g, cx + 6, b + 1, 3, 8, hat.color); dot(g, cx - 4, b - 6, hat.light); box(g, cx, b - 12, 1, 4, '#c0303a');
      for (const x of [cx - 3, cx + 2]) box(g, x, up(fy - 42), 2, 2, '#22264a'); }
    return held();
  }
  // hegyes kalap: a varázslóé magasabb és megtörik, a varázslónőé szélesebb karimájú
  const brim = up(fy - 48), wide = she ? 15 : 12, tall = 17;
  for (let i = 0; i < tall; i++) {
    const half = Math.max(0, Math.round(8 * (1 - i / tall))), bend = i > 10 ? Math.round((i - 10) * (she ? .5 : 1.1)) : 0;
    box(g, cx - half + bend, brim - 1 - i, half * 2 + 1, 1, c.hat);
    dot(g, cx - half + bend + 1, brim - 1 - i, c.light);
  }
  box(g, cx - 8, brim - 3, 17, 2, c.band);
  box(g, cx - wide, brim, wide * 2 + 1, 2, c.hat); box(g, cx - wide + 2, brim - 1, wide * 2 - 3, 1, c.hat); box(g, cx - wide, brim + 1, wide * 2 + 1, 1, c.fold);
  held();
}
function paintStaff(g, x0, y0, x1, y1, staff, t) {
  line(g, x0, y0, x1, y1, '#7a4a28'); line(g, x0 + 1, y0, x1 + 1, y1, '#4a2a18');
  disc(g, x1, y1 - 2, 3, staff.color); dot(g, x1 - 1, y1 - 3, '#ffffff');
  if (t % 1.6 < .8) { dot(g, x1 - 4, y1 - 5, staff.light); dot(g, x1 + 4, y1 - 1, staff.light); } else { dot(g, x1 + 3, y1 - 6, staff.light); dot(g, x1 - 4, y1, staff.light); }
}
// árnyék, sötét körvonal, majd a figura a szoba közepén, a szőnyegen
function avatarPainter() {
  const make = () => { const c = document.createElement('canvas'); c.width = 48; c.height = 72; return c; };
  const sprite = make(), edge = make(), s = sprite.getContext('2d'), e = edge.getContext('2d');
  return (g, kind, t, gear) => {
    s.clearRect(0, 0, 48, 72); drawWizard(s, kind, t, gear);
    e.clearRect(0, 0, 48, 72); e.globalCompositeOperation = 'source-over'; e.drawImage(sprite, 0, 0);
    e.globalCompositeOperation = 'source-in'; box(e, 0, 0, 48, 72, '#120a14');
    for (let y = -3; y <= 3; y++) { const w = Math.sqrt(1 - (y / 4) ** 2) * 16; box(g, 87 - w, 240 + y, w * 2, 1, 'rgba(0,0,0,.32)'); }
    const x = 87 - 24, y = 240 - 70;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.drawImage(edge, x + dx, y + dy);
    g.drawImage(sprite, x, y);
  };
}
// az Avatár oldal: a szoba a figurával, alatta a választó
function avatarPage(who) {
  let kind = avatarKinds()[who] || '';
  const scene = towerScene(() => kind, who), pick = document.createElement('div'), ask = document.createElement('p');
  pick.className = 'modes wizpick'; ask.className = 'empty';
  const draw = () => {
    ask.textContent = kind ? '' : 'Válaszd ki az avatárodat!';
    ask.hidden = !!kind;
    pick.replaceChildren(...Object.entries(WIZARDS).map(([id, w]) => {
      const b = document.createElement('button');
      b.textContent = w.label; b.className = id === kind ? 'on' : ''; b.setAttribute('aria-pressed', id === kind);
      b.onclick = () => {
        const all = avatarKinds(); all[who] = id; store.set(AVATAR_STORE, JSON.stringify(all));
        // az egész jelenet újraépül, már a figurával (telefonon a régi vászon nem mindig frissült azonnal)
        const fresh = avatarPage(who);
        scene.replaceWith(fresh);
        fresh.scrollIntoView({ block: 'end' });
      };
      return b;
    }));
  };
  draw();
  scene.append(ask, pick);
  return scene;
}

// ---------- karakterlap, tárgyak, láda ----------
const HERO_STORE = 'orarend.hero';
// tárgyhelyek; egy helyre csak az odaillő fajta kerülhet (a két gyűrűhely egyformán gyűrűt fogad)
const SLOTS = { sapka:'Sapka', szemuveg:'Szemüveg', ekszer:'Nyakék', kopeny:'Köpeny', fegyver:'Fegyver', gyuru1:'Gyűrű', felso:'Felsőruha', pancel:'Páncél', pajzs:'Pajzs', gyuru2:'Gyűrű', nadrag:'Nadrág', cipo:'Cipő' };
const slotKind = slot => slot.replace(/\d$/, '');
// a karakterlapon (300×340 egység) a hely bal felső sarka, és a testrész a figurán (a 48×72-es rajz pontja)
const SPOTS = {
  sapka:[0,0,24,12], ekszer:[0,56,24,40], kopeny:[0,112,14,50], fegyver:[0,168,10,40], gyuru1:[0,224,11,54],
  szemuveg:[242,0,27,28], felso:[242,56,27,39], pancel:[242,112,29,45], pajzs:[242,168,39,58], gyuru2:[242,224,37,54],
  nadrag:[86,290,21,62], cipo:[156,290,29,68],
};
const STATS = { hp:'Életerő', mana:'Manna', armor:'Páncélzat', int:'Intelligencia', str:'Erő' };
// a tárgyak (később a Shopban lehet megvenni őket); b: mennyivel növelik a tulajdonságokat
const ITEMS = {
  sisak:    { slot:'sapka', name:'Vas sisak', b:{ armor:3, hp:10 }, color:'#9aa0b4', light:'#dfe4f4', dark:'#565a6e' },
  korona:   { slot:'sapka', name:'Arany korona', b:{ int:3, mana:10 }, color:'#ffd766', light:'#fff3c4', dark:'#a8741c' },
  papaszem: { slot:'szemuveg', name:'Tudós szemüveg', b:{ int:2 }, color:'#e8c46a' },
  rubin:    { slot:'ekszer', name:'Rubin medál', b:{ hp:20 }, color:'#e8495a' },
  zafir:    { slot:'ekszer', name:'Zafír medál', b:{ mana:20 }, color:'#4fb8ff' },
  biborK:   { slot:'kopeny', name:'Bíbor köpeny', b:{ armor:1, mana:10 }, color:'#a82838', dark:'#6e1424' },
  erdeiK:   { slot:'kopeny', name:'Erdei köpeny', b:{ armor:1, hp:10 }, color:'#2f6a44', dark:'#1a4028' },
  brokat:   { slot:'felso', name:'Brokát mellény', b:{ int:1, mana:5 }, color:'#8a3a7a', dark:'#56204c' },
  mellvert: { slot:'pancel', name:'Acél mellvért', b:{ armor:6, hp:15 }, color:'#aab0c4', light:'#e8ecf8', dark:'#5c6076' },
  bornadr:  { slot:'nadrag', name:'Bőrnadrág', b:{ armor:2 }, color:'#8a5a32', dark:'#54341c' },
  csizma:   { slot:'cipo', name:'Vándorcsizma', b:{ armor:1, str:1 }, color:'#6b3f22', dark:'#c8942c' },
  kard:     { slot:'fegyver', type:'kard', name:'Lovagi kard', b:{ str:5 }, color:'#c8ccda', light:'#ffffff' },
  pallos:   { slot:'fegyver', type:'kard', two:true, name:'Kétkezes pallos', b:{ str:9 }, color:'#b8bccc', light:'#ffffff' },
  holdbot:  { slot:'fegyver', type:'bot', name:'Holdköves bot', b:{ int:4, mana:15 }, color:'#7ae8ff', light:'#d8fbff' },
  tuzbot:   { slot:'fegyver', type:'bot', two:true, name:'Nagy tűzbot', b:{ int:8, mana:20 }, color:'#ff7a2e', light:'#ffd23c' },
  pajzs:    { slot:'pajzs', name:'Címeres pajzs', b:{ armor:5 }, color:'#2b4a8b', light:'#c8ccda' },
  smaragd:  { slot:'gyuru', name:'Smaragd gyűrű', b:{ int:2 }, color:'#4ce08a' },
  verko:    { slot:'gyuru', name:'Vérkő gyűrű', b:{ str:2 }, color:'#e8495a' },
  ezust:    { slot:'gyuru', name:'Ezüst gyűrű', b:{ mana:10 }, color:'#d8e0f4' },
};
const LEVELS = [0, 100, 250, 450, 700];   // ennyi XP kell az 1–5. szinthez
function heroOf(who) {
  const h = readJson(HERO_STORE)[who] || {}, saved = { ...h.gear }, gear = {};
  saved.fegyver ||= saved.kard || saved.bot;   // a korábbi külön kard- és bothely
  for (const slot of Object.keys(SLOTS)) if (ITEMS[saved[slot]]?.slot === slotKind(slot)) gear[slot] = saved[slot];
  if (ITEMS[gear.fegyver]?.two) delete gear.pajzs;
  return { owned: h.owned || [], gear, xp: h.xp || 0 };
}
// felvétel: kétkezes fegyver mellől lekerül a pajzs, és mellé nem is vehető fel; a gyűrű a szabad helyre kerül
const blocked = (gear, id) => ITEMS[id].slot === 'pajzs' && !!ITEMS[gear.fegyver]?.two;
function equip(gear, id) {
  const it = ITEMS[id];
  if (blocked(gear, id)) return;
  const slot = it.slot === 'gyuru' ? (gear.gyuru1 && !gear.gyuru2 ? 'gyuru2' : 'gyuru1') : it.slot;
  gear[slot] = id;
  if (it.two) delete gear.pajzs;
}
function saveHero(who, hero) { const all = readJson(HERO_STORE); all[who] = hero; store.set(HERO_STORE, JSON.stringify(all)); }
function heroStats(who) {
  const hero = heroOf(who), level = LEVELS.filter(x => hero.xp >= x).length, up = level - 1;
  const base = { hp: 100 + 15 * up, mana: 80 + 12 * up, armor: 5 + 2 * up, int: 12 + 2 * up, str: 8 + up }, bonus = {};
  for (const id of Object.values(hero.gear)) for (const [k, v] of Object.entries(ITEMS[id]?.b || {})) bonus[k] = (bonus[k] || 0) + v;
  return { hero, level, base, bonus };
}
function itemIcon(id, size = 36) {
  const c = document.createElement('canvas'); c.width = c.height = 18; c.style.width = c.style.height = `${size}px`; c.className = 'itemicon';
  const g = c.getContext('2d'), it = ITEMS[id];
  switch (it.type || it.slot) {
    case 'gyuru': disc(g, 9, 11, 5, '#ffd766'); g.clearRect(7, 9, 5, 5); box(g, 6, 3, 7, 4, it.color); box(g, 7, 2, 5, 1, it.color); dot(g, 7, 3, '#ffffff'); break;
    case 'sapka':
      if (id === 'korona') { box(g, 3, 9, 12, 5, it.color); for (const [x, y] of [[3, 5], [8, 3], [14, 5]]) box(g, x, y, 1, 9 - y, it.color); dot(g, 8, 11, '#e8495a'); box(g, 3, 13, 12, 1, it.dark); }
      else { disc(g, 9, 8, 6, it.color); box(g, 3, 9, 13, 3, it.color); box(g, 3, 9, 13, 1, it.dark); box(g, 8, 9, 3, 7, it.color); box(g, 3, 12, 2, 4, it.color); box(g, 14, 12, 2, 4, it.color); box(g, 9, 0, 1, 3, '#c0303a'); dot(g, 6, 5, it.light); }
      break;
    case 'szemuveg': for (const x of [2, 10]) { box(g, x, 6, 6, 1, it.color); box(g, x, 11, 6, 1, it.color); box(g, x, 6, 1, 6, it.color); box(g, x + 5, 6, 1, 6, it.color); box(g, x + 1, 7, 4, 4, '#9fd8ff55'); } box(g, 8, 8, 2, 1, it.color); break;
    case 'ekszer': line(g, 3, 2, 9, 9, '#ffd766'); line(g, 15, 2, 9, 9, '#ffd766'); disc(g, 9, 12, 3, it.color); dot(g, 8, 11, '#fff'); break;
    case 'kopeny': for (let y = 2; y < 17; y++) { const w = 3 + Math.round(y / 3); box(g, 9 - w, y, w * 2, 1, it.color); dot(g, 9 - w, y, it.dark); dot(g, 8 + w, y, it.dark); } box(g, 6, 2, 6, 2, '#ffd766'); line(g, 7, 5, 5, 16, it.dark); line(g, 11, 5, 13, 16, it.dark); break;
    case 'felso': box(g, 5, 3, 9, 13, it.color); box(g, 2, 4, 3, 7, it.color); box(g, 14, 4, 3, 7, it.color); box(g, 7, 3, 5, 2, '#d9d2bd'); for (let y = 7; y < 15; y += 3) dot(g, 9, y, '#ffd766'); box(g, 5, 15, 9, 1, it.dark); break;
    case 'pancel': box(g, 4, 4, 11, 11, it.color); box(g, 5, 15, 9, 1, it.dark); box(g, 1, 3, 5, 4, it.color); box(g, 13, 3, 5, 4, it.color); box(g, 1, 3, 5, 1, it.light); box(g, 13, 3, 5, 1, it.light); box(g, 7, 3, 5, 2, it.dark); box(g, 9, 6, 1, 9, it.light); box(g, 6, 6, 2, 4, it.light); break;
    case 'nadrag': box(g, 4, 2, 11, 4, it.color); box(g, 4, 6, 5, 11, it.color); box(g, 10, 6, 5, 11, it.color); box(g, 4, 2, 11, 1, it.dark); box(g, 8, 6, 1, 11, it.dark); box(g, 14, 6, 1, 11, it.dark); dot(g, 9, 3, '#ffd766'); break;
    case 'cipo': for (const x of [2, 10]) { box(g, x, 3, 5, 11, it.color); box(g, x, 12, 7, 4, it.color); box(g, x, 3, 5, 2, it.dark); box(g, x, 16, 7, 1, '#2a180e'); } break;
    case 'kard': line(g, 5, 12, 15, 2, it.color); line(g, 6, 12, 16, 2, it.light); line(g, 5, 11, 14, 2, it.color); line(g, 3, 9, 8, 14, '#c8942c'); line(g, 2, 15, 5, 12, '#5a3a22'); line(g, 3, 16, 5, 14, '#5a3a22'); dot(g, 2, 16, '#ffd766'); break;
    case 'pajzs': for (let i = 0; i < 15; i++) { const w = i < 8 ? 7 : 7 - (i - 7); box(g, 9 - w, 2 + i, w * 2, 1, it.color); dot(g, 9 - w, 2 + i, it.light); dot(g, 8 + w, 2 + i, it.light); } box(g, 2, 2, 14, 1, it.light); box(g, 8, 4, 2, 10, '#ffd766'); box(g, 5, 6, 8, 2, '#ffd766'); break;
    case 'bot': line(g, 3, 16, 12, 6, '#7a4a28'); line(g, 4, 16, 13, 6, '#4a2a18'); disc(g, 13, 4, 3, it.color); dot(g, 12, 3, '#fff'); dot(g, 8, 3, it.light); dot(g, 16, 9, it.light); break;
  }
  return c;
}
function paintChest(g, x, y, open) {
  if (open) {
    box(g, x, y - 12, 34, 11, '#5a3418'); box(g, x + 2, y - 10, 30, 8, '#2a1408'); for (const dx of [3, 29]) box(g, x + dx, y - 12, 2, 11, '#c8942c');
    box(g, x + 1, y - 1, 32, 6, '#1c0c04');
    for (let i = 0; i < 12; i++) box(g, x + 3 + Math.round(i * 2.4), y + 1 + (i * 7) % 3, 3, 3, ['#ffd766', '#c8942c', '#ffd766', '#4fb8ff', '#ffd766', '#e8495a'][i % 6]);
    glow(g, x + 17, y - 2, 24, '#ffd23c', .5);
  } else {
    box(g, x + 2, y - 7, 30, 4, '#8a5430'); box(g, x, y - 3, 34, 8, '#7a4824'); box(g, x + 2, y - 7, 30, 1, '#b07a46');
    for (const dx of [3, 29]) box(g, x + dx, y - 7, 2, 12, '#c8942c');
  }
  box(g, x, y + 5, 34, 15, '#6b3f22'); box(g, x, y + 5, 34, 1, '#b07a46'); box(g, x, y + 12, 34, 1, '#4a2a14'); box(g, x, y + 19, 34, 1, '#2a1408');
  for (const dx of [3, 29]) box(g, x + dx, y + 5, 2, 15, '#c8942c');
  box(g, x + 14, y + 4, 6, 7, '#ffd766'); box(g, x + 16, y + 6, 2, 3, '#3a2408');
}
// a toronyban: a falon lebegő kis festmény, és a láda is koppintható
function heroLinks(who, chosen) {
  const painting = document.createElement('button');
  painting.type = 'button'; painting.className = 'painting'; painting.setAttribute('aria-label', 'Karakterlap megnyitása');
  const c = document.createElement('canvas'); c.width = 30; c.height = 40;
  const draw = () => {
    const g = c.getContext('2d'), sprite = document.createElement('canvas'), { level } = heroStats(who);
    sprite.width = 48; sprite.height = 72; drawWizard(sprite.getContext('2d'), chosen(), 1, heroOf(who).gear);
    box(g, 0, 0, 30, 40, '#3a1c0a'); box(g, 1, 1, 28, 38, '#ffd766'); box(g, 2, 2, 26, 36, '#a8741c'); box(g, 3, 3, 24, 34, '#e6d3a3');
    g.drawImage(sprite, 12, 6, 24, 34, 3, 3, 24, 34);
    ['#c0303a', '#2b6ad0', '#6a6e82'].forEach((color, i) => box(g, 5, 29 + i * 3, 20, 2, color));
    for (let i = 0; i < level; i++) box(g, 5 + i * 4, 5, 2, 2, '#c8942c');
  };
  draw();
  painting.append(c);
  const chest = document.createElement('button');
  chest.type = 'button'; chest.className = 'chesthit'; chest.setAttribute('aria-label', 'Láda és karakterlap megnyitása');
  painting.onclick = chest.onclick = () => openHero(who, chosen(), painting, draw);
  return [painting, chest];
}
function openHero(who, kind, painting, redraw) {
  const d = el('dialog', 'herosheet'), portrait = document.createElement('canvas'), body = el('div');
  portrait.width = 48; portrait.height = 72; portrait.className = 'heroportrait';
  d.style.borderImageSource = `url(${walletFrame()})`;
  const change = fn => { const hero = heroOf(who); fn(hero); saveHero(who, hero); draw(); };
  const slotButton = slot => {
    const id = heroOf(who).gear[slot], b = el('button', 'slot' + (id ? ' full' : ''));
    b.type = 'button';
    b.append(...(id ? [itemIcon(id, 34)] : []), el('small', '', SLOTS[slot]));
    b.setAttribute('aria-label', id ? `${SLOTS[slot]}: ${ITEMS[id].name} – levétel` : `${SLOTS[slot]}: üres`);
    b.disabled = !id;
    const [x, y] = SPOTS[slot];
    b.style.left = `${x / 3}%`; b.style.top = `${y / 3.4}%`;
    if (slot === 'pajzs' && ITEMS[heroOf(who).gear.fegyver]?.two) { b.classList.add('locked'); b.lastChild.textContent = 'Kétkezes!'; }
    b.onclick = () => change(h => delete h.gear[slot]);
    return b;
  };
  const draw = () => {
    const { hero, level, base, bonus } = heroStats(who);
    const next = LEVELS[level], xp = el('div', 'xp'), fill = el('span');
    fill.style.width = `${next ? Math.round((hero.xp - LEVELS[level - 1]) / (next - LEVELS[level - 1]) * 100) : 100}%`;
    xp.append(fill, el('b', '', next ? `${hero.xp} / ${next} XP` : `${hero.xp} XP · legmagasabb szint`));
    const stats = el('dl', 'stats');
    for (const [k, label] of Object.entries(STATS)) {
      const dd = el('dd', '', String(base[k] + (bonus[k] || 0)));
      if (bonus[k]) dd.append(el('em', '', ` (+${bonus[k]})`));
      stats.append(el('dt', '', label), dd);
    }
    const doll = el('div', 'doll'), ns = 'http://www.w3.org/2000/svg', lines = document.createElementNS(ns, 'svg');
    lines.setAttribute('viewBox', '0 0 300 340'); lines.setAttribute('aria-hidden', 'true');
    for (const [x, y, px, py] of Object.values(SPOTS)) {
      const bx = 75 + px * 3.125, by = 40 + py * 3.125, line_ = document.createElementNS(ns, 'line'), end = document.createElementNS(ns, 'circle');
      for (const [k, v] of Object.entries({ x1: x + 29, y1: y + 24, x2: bx, y2: by })) line_.setAttribute(k, v);
      for (const [k, v] of Object.entries({ cx: bx, cy: by, r: 2.5 })) end.setAttribute(k, v);
      lines.append(line_, end);
    }
    doll.append(portrait, lines, ...Object.keys(SLOTS).map(slotButton));
    const chest = el('div', 'chest'), lid = document.createElement('canvas'), inside = el('div', 'loot');
    lid.width = 34; lid.height = 18; lid.className = 'lid';
    paintChest(lid.getContext('2d'), 0, 12, true);
    const worn = Object.values(hero.gear), free = hero.owned.filter(id => ITEMS[id] && !worn.includes(id));
    inside.append(...free.map(id => {
      const it = ITEMS[id], b = el('button', 'loot-item');
      b.type = 'button';
      b.append(itemIcon(id, 40), el('strong', '', it.name), el('small', '', Object.entries(it.b).map(([k, v]) => `+${v} ${STATS[k].toLowerCase()}`).join(', ')));
      if (blocked(hero.gear, id)) { b.disabled = true; b.append(el('small', 'why', 'kétkezes fegyver mellé nem vehető fel')); }
      if (it.two) b.append(el('small', 'why', 'kétkezes'));
      b.onclick = () => change(h => equip(h.gear, id));
      return b;
    }));
    if (!free.length) inside.append(el('p', '', hero.owned.length ? 'Minden tárgyad rajtad van.' : 'A láda még üres. A Shopban vásárolhatsz majd bele tárgyakat.'));
    chest.append(lid, inside);
    const close = el('button', 'primary', 'Bezárás'); close.type = 'button'; close.onclick = () => d.close();
    const top = d.scrollTop;
    body.replaceChildren(el('h2', '', 'Karakterlap'), el('p', 'heroname', `${who} · ${WIZARDS[kind].label} · ${level}. szint`), xp, stats,
      el('h3', '', 'Felszerelés'), doll, el('h3', '', 'Láda'), chest, close);
    d.scrollTop = top;
    redraw();
  };
  d.append(body);
  d.onclose = () => { d.remove(); painting.classList.remove('open'); };
  d.onclick = ev => { if (ev.target === d) d.close(); };
  painting.classList.add('open');
  document.body.append(d);
  draw();
  d.showModal(); d.scrollTop = 0;
  const g = portrait.getContext('2d'), start = performance.now();
  const tick = ms => { if (!d.open) return; requestAnimationFrame(tick); g.clearRect(0, 0, 48, 72); drawWizard(g, kind, Math.max(0, ms - start) / 1000, heroOf(who).gear); };
  requestAnimationFrame(tick);
}
