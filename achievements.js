// Achievmentek: a hallgató az appban olvassa be a jelenléti QR-kódot; minden óra ezen az eszközön tárolódik.
// [óra megnevezése, achievment] – az ikonok sorrendje az ach.png-ben ugyanez
const ACH = [["Közös bevezető",
  "James Webb"],
  ["Hema szeminárium A vérkép elemzés rutinja",
  "ISS"],
  ["Infektológia Bevezető szeminárium",
  "Plútó"],
  ["Hema szeminárium Sejtes terápiák",
  "Curiosity"],
  ["Propedeutika ismétlés",
  "Spirit"],
  ["Hema gyak SCT",
  "Space Shuttle"],
  ["Hema gyak acut leukaemia",
  "Parker Solar Probe"],
  ["Hema gyak anaemia",
  "Ingenuity"],
  ["Ágyrajáró 1.",
  "Apollo"],
  ["Lázas beteg OSCE gyakorló",
  "Uránusz"],
  ["Hema gyak kúra",
  "Opportunity"],
  ["Hema gyak neutropenia",
  "Tienkung"],
  ["Infekt gyak húgyúti",
  "Szaturnusz"],
  ["Infekt gyak bőr-lágyrész",
  "Vega–1"],
  ["Infekt gyak légúti",
  "Explorer–1"],
  ["Infekt szeminárium FUO",
  "Voyager 2"],
  ["Hema gyak lymphoma",
  "Gaia"],
  ["Hema szeminárium vérképelemzés",
  "Sencsou"],
  ["Hema szeminárium myeloma",
  "Falcon 9"],
  ["Hema szeminárium B tünetek, lymphadenomegalia",
  "Hubble űrtávcső"],
  ["Hema szeminárium friss VTE",
  "Pioneer Venus 2 – Day Probe"],
  ["Infekt gyak szituációs",
  "Neptunusz"],
  ["Hema szeminárium AIHA/ITP",
  "Perseverance"],
  ["Ágyrajáró 2.",
  "Voyager 1"],
  ["Felvételi osztály 1.",
  "Szputnyik–1"],
  ["Szórakoztató infektológia",
  "Chandra"],
  ["Hema szeminárium Trombózisos beteg kivizsgálása",
  "Mars"],
  ["Felvételi osztály 2.",
  "Vénusz"],
  ["Hema szeminárium Hodgkin",
  "Telstar–1"],
  ["Infekt szeminárium Szepszis",
  "Rosetta"],
  ["Ágyrajáró 3.",
  "Galileo"],
  ["Hema szeminárium fehérvérsejt rendellenességek",
  "Venyera–9"],
  ["Hema szeminárium CML/MPN",
  "Venyera–7"],
  ["Infektológia IE szeminárium",
  "Jupiter"],
  ["Hema szeminárium csontvelő mintavétel",
  "Masat–1"],
  ["Hema szeminárium ágyrajáró megbeszélés",
  "Skylab"],
  ["Hema szeminárium Coagulopathiák",
  "Föld"],
  ["Infektológia szeminárium Nosocomiális, multirezisztens",
  "Hold"],
  ["Blokk lezáró megbeszélés",
  "Ariane–1"]];
// az angol órarend óracímei, ugyanabban a sorrendben, mint az ACH lista
const ACH_EN = [
  'Introduction',
  'Hema seminar (Routine blood count analysis)',
  'Infect insights (seminar)',
  'Hema lecture (Cellular therapies)',
  'Propedeutics revival',
  'Hema practice (SCT)',
  'Hema practice (acute leukemia)',
  'Hema practice (anemia)',
  'Hema practice (bed hunting 1)',
  'Patient with fever (OSCE prep)',
  'Hema practice (One day clinic)',
  'Hema practice (neutropenia)',
  'Infect practice (UTI)',
  'Infect practice (skin)',
  'Infect practice (airway)',
  'Infect seminar (FUO)',
  'Hema practice (lymphoma)',
  'Hema seminar (blood count cases)',
  'Hema seminar (Myeloma)',
  'Hema lecture (B signs, lymphadenomegaly)',
  'Hema seminar (new VTE)',
  'Infect practice (situation)',
  'Hema seminar (AIHA/ITP)',
  'Hema practice (bed hunting 2)',
  '"ER 1"',
  'Amusing infectology',
  'Hema seminar (evaluation of pt w/thrombosis)',
  '"ER 2"',
  'Hema seminar (Hodgkin/NHL)',
  'Infect seminar (Sepsis)',
  'Hema practice (bed hunting 3)',
  'Hema lecture (WBC abnormalities)',
  'Hema seminar (CML/MPN)',
  'Infect lecture (Infective endocarditis)',
  'Bone marrow sampling',
  'Bed hunting discussion',
  'Hema seminar (coagulopathies)',
  'Infect seminar (Nosocomial, multiresistant)',
  'End of block discussion',
];
const ACH_STORE = 'orarend.ach', ACH_PENDING = 'orarend.achPending', ACH_MILE = 'orarend.achMile';
// mérföldkövek: a saját órarend achievmentes órafajtáinak hányada; ikonjuk az ach.png végén
const MILES = [
  { id:'third', part:1/3, name:'Saturn V', label:'Az órák egyharmada megvan' },
  { id:'twothirds', part:2/3, name:'Merkúr', label:'Az órák kétharmada megvan' },
  { id:'all', part:1, name:'Szupernóva', label:'Minden óra megvan' },
].map((m, k) => ({ ...m, icon: ACH.length + k }));
const achKey = t => String(t).toLocaleLowerCase('hu').replace(/[^\p{L}\p{N}]/gu, '');
const achIndex = title => {   // a tesztóra is ad achievmentet
  const key = achKey(title.replace(/^Teszt – /, '')), hu = ACH.findIndex(a => achKey(a[0]) === key);
  return hu >= 0 ? hu : ACH_EN.findIndex(t => achKey(t) === key);
};
const achTitle = i => (program === 'en' && ACH_EN[i]) || ACH[i][0];
// az angol és a német órarend óracímeihez még nincs achievment, a jelenlétet viszont ott is be kell tudni olvasni
const canScan = e => achIndex(e.title) >= 0 || (program !== 'hu' && e.title !== 'Ebédszünet');
const lessonKey = e => `${e.date}|${e.start}|${e.title}`;
// a próba hallgató gyűjteménye külön tárolódik, hogy a készülék igazi achievementjeit ne érintse
const achStore = key => testStudent() ? key + '.teszt' : key;
function achDone() { try { return JSON.parse(store.get(achStore(ACH_STORE))) || {}; } catch { return {}; } }

function achIcon(i, size) {
  const s = el('span', 'achicon' + (i === MILES[2].icon ? ' star' : ''));
  s.style.width = s.style.height = size + 'px';
  s.style.backgroundSize = `${(ACH.length + MILES.length) * size}px ${size}px`;
  s.style.backgroundPosition = `${-i * size}px 0`;
  s.setAttribute('aria-hidden', 'true');
  return s;
}

// hány achievmentes órafajta van a hallgató órarendjében, és ebből mennyi van meg
function achProgress() {
  const mineTypes = new Set(myEvents().map(e => achIndex(e.title)).filter(i => i >= 0));
  const earned = new Set(Object.keys(achDone()).map(k => achIndex(k.split('|')[2])).filter(i => i >= 0));
  return { earned, total: mineTypes.size, have: [...earned].filter(i => mineTypes.has(i)).length };
}
const mileNeed = (m, total) => Math.ceil(total * m.part - 1e-9);
function mileDone() { try { return JSON.parse(store.get(achStore(ACH_MILE))) || {}; } catch { return {}; } }

// az óra mellett: hallgatónál a megszerzett achievment, oktatónál az, amit a hallgatók az óráért kapnak (koppintásra az animáció)
function achLine(e) {
  const i = achIndex(e.title);
  if (i < 0 || (!teacher && !(lessonKey(e) in achDone()))) return null;
  const line = el(teacher ? 'button' : 'span', 'achline');
  line.append(achIcon(i, 26), el('small', '', `${teacher ? 'A hallgató kapja' : 'Teljesítve'} · ${ACH[i][1]}`));
  if (teacher) line.onclick = ev => { ev.stopPropagation(); celebrate(i, 'Ezt kapja a hallgató ezért az óráért', ACH[i][1], ACH[i][0], line.firstChild); };
  return line;
}

// kamera ikon a hallgató órái mellett (egész napos külső gyakorlathoz nincs jelenléti kód)
function cameraIcon(e) {
  if (teacher || e.allDay || !canScan(e) || lessonKey(e) in achDone()) return null;
  const today = e.date === iso(new Date()), b = el('button', 'camicon' + (today ? '' : ' off'), '📷');
  b.title = 'Jelenléti QR-kód beolvasása';
  b.setAttribute('aria-label', `Jelenléti QR-kód beolvasása: ${e.title}`);
  b.onclick = ev => { ev.stopPropagation(); today ? openScanner() : toast('A kamera az óra napján használható.'); };
  return b;
}

function scanButton() {
  const b = el('button', 'primary scan', '📷 Jelenléti QR-kód beolvasása');
  b.onclick = ev => { ev.stopPropagation(); openScanner(); };
  return b;
}

function achCard(icon, has, name, sub, cls = '') {
  const card = el('div', 'achcard' + cls + (has ? '' : ' locked'));
  card.append(achIcon(icon, 52), el('strong', '', name), el('small', '', sub));
  return card;
}

function renderAchievements() {
  if (teacher) return renderTeacherAchievements();
  if (testStudent()) return renderDiakAchievements();
  const { earned, total, have } = achProgress(), got = mileDone();
  const miles = el('div', 'achgrid miles'), grid = el('div', 'achgrid');
  MILES.forEach(m => {
    const has = !!got[m.id];
    miles.append(achCard(m.icon, has, has ? m.name : '???', has ? m.label : `${m.label.replace(' megvan', '')}: ${Math.min(have, mileNeed(m, total))} / ${mileNeed(m, total)}`, ' mile'));
  });
  ACH.forEach(([, name], i) => grid.append(achCard(i, earned.has(i), earned.has(i) ? name : '???', earned.has(i) ? achTitle(i) : 'Még nem szerezted meg')));
  $('list').replaceChildren(scanButton(), ...openRatings(), el('h2', 'achcount', `Achievements: ${have} / ${total}`),
    el('p', 'empty', 'Az eredményeid ezen a készüléken tárolódnak.'), miles, grid);
}

// ---------- QR-olvasó ----------
async function openScanner() {
  const d = $('scanner'), video = el('video'), msg = el('p', 'empty', 'Irányítsd a kamerát a kivetített kódra.'), close = el('button', 'primary', 'Mégse');
  video.muted = true; video.playsInline = true; video.setAttribute('playsinline', '');
  let stream, timer, closed = false;
  const stop = () => { closed = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); };
  d.onclose = stop;
  close.onclick = () => d.close();
  d.replaceChildren(el('h3', '', 'QR-kód beolvasása'), video, msg, close);
  d.showModal();
  try {
    if (!window.jsQR) await loadScript('jsQR.js');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    if (closed) return stop();
    video.srcObject = stream; await video.play();
  } catch {
    msg.textContent = 'A kamera nem indítható el. Engedélyezd a kamerahasználatot a böngésző beállításaiban, majd próbáld újra.';
    return;
  }
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true });
  const look = () => {
    if (closed) return;
    const w = video.videoWidth, h = video.videoHeight;
    if (w) {
      const side = Math.min(w, h), size = Math.min(side, 1080);
      canvas.width = canvas.height = size;
      g.drawImage(video, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size);
      const found = jsQR(g.getImageData(0, 0, size, size).data, size, size, { inversionAttempts: 'dontInvert' });
      if (found?.data) {
        const r = checkCode(found.data);
        if (r.error) msg.textContent = r.error;
        else { d.close(); return confirmScan(r); }
      }
    }
    timer = setTimeout(look, 200);
  };
  look();
}

// A kód aláírását itt nem lehet ellenőrizni (a titok csak az oktatóknál van): a frissességet, a napot és az órát nézzük.
function checkCode(text) {
  let url; try { url = new URL(text); } catch { return { error: 'Ez nem jelenléti QR-kód.' }; }
  if (url.protocol !== 'https:' || !/^forms\.(cloud\.microsoft|office\.com)$/.test(url.hostname)) return { error: 'Ez nem jelenléti QR-kód.' };
  let m;
  for (const v of url.searchParams.values())
    if ((m = v.match(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d)–\d\d:\d\d \| (.*?) \| (.*) \| K:([0-9a-z]+)\.[\w-]{10}$/))) break;
  if (!m) return { error: 'Ez nem jelenléti QR-kód.' };
  const [, date, start, title, who, t] = m, end = m[0].slice(17, 22);
  if (Math.abs(Date.now() / 1000 - parseInt(t, 36)) > 120) return { error: 'Ez a kód már lejárt. Olvasd be a most kivetített kódot (és ellenőrizd a telefon óráját).' };
  if (title === 'Próba óra') return { url: url.href, demo: true, lesson: { title, date, start, end, teacher: who } };
  if (date !== iso(new Date())) return { error: 'Ez a kód nem a mai órához tartozik.' };
  const lesson = myEvents().find(e => e.date === date && e.start === start && e.title.replace(/\|/g, '/').slice(0, 50) === title);
  if (!lesson) return { error: 'Ez a kód nem a te alcsoportod órájához tartozik.' };
  return { url: url.href, lesson: { date: lesson.date, start: lesson.start, end: lesson.end, title: lesson.title, teacher: who } };
}

// A reggeli összefoglaló e-mailhez: az űrlap „Óranapok” mezőjébe a hallgató hátralévő óranapjai kerülnek,
// leiratkozáskor a NEM, visszairatkozáskor az IGEN. A mezőazonosítók az űrlap előre kitöltött linkjéből valók.
const MAIL_FORM = {
  url: 'https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=uJCuuvE5TUOrpmTr1YljVzV99iuoNM5Iszbxyhx1zupUQUlMQ0Q3RlNZMjZEVEZHNVhEVlk0WTlBNS4u',
  ora: 'r24e62953149a4b6ea310087fab578d6d', days: 'r35f6b01c1a314a45b2666667c5e29540'
};
function withClassDays(href) {
  const url = new URL(href);
  if (url.searchParams.get('id') !== new URL(MAIL_FORM.url).searchParams.get('id')) return href;
  const today = iso(new Date());   // az alcsoport dönti el, melyik levelet kapja; az előtag miatt az Excel szövegként kezeli
  const days = [...new Set(myEvents().filter(e => e.date >= today && e.title !== 'Ebédszünet').map(e => e.date))].sort();
  return days.length ? `${href}&${MAIL_FORM.days}=${encodeURIComponent(`cs:${mine[0]};nap:${days.join(',')}`)}` : href;
}
const mailOptLink = on => `${MAIL_FORM.url}&${MAIL_FORM.ora}=${encodeURIComponent(on ? 'Feliratkozás' : 'Leiratkozás')}&${MAIL_FORM.days}=${on ? 'IGEN' : 'NEM'}`;

const FORM_TIME = 8000;   // ennyi idő alatt nem lehet kitölteni az űrlapot

function confirmScan(r) {
  if (!r.demo) store.set(ACH_PENDING, JSON.stringify({ ...r, day: iso(new Date()) }));
  const d = $('scanner');
  const form = el('a', 'primary formlink', '1. Jelenléti űrlap megnyitása');
  form.href = withClassDays(r.url); form.target = '_blank'; form.rel = 'noopener';
  const sent = el('button', 'primary', '2. Beküldtem'), later = el('button', 'ghostbtn', 'Később');
  sent.disabled = true;
  // az űrlap után az appba visszatérve az achievment magától megérkezik; a „Beküldtem” gomb tartalék
  let opened = r.opened || 0, done = false;
  const cleanup = () => { document.removeEventListener('visibilitychange', back); removeEventListener('focus', back); };
  const finish = async () => {
    if (done) return;
    done = true; cleanup(); d.close(); store.set(ACH_PENDING, '');
    const key = r.lesson.teacher ? allowRating(r.lesson) : null;
    await award(r);
    if (key) { render(); await openRating(key); render(); }
  };
  // ha valaki pár másodpercen belül visszalép, az űrlapot még nem küldhette be
  const back = () => { if (opened && d.open && document.visibilityState === 'visible' && Date.now() - opened >= FORM_TIME) finish(); };
  form.onclick = () => {
    sent.disabled = false; opened = Date.now();
    if (!r.demo) store.set(ACH_PENDING, JSON.stringify({ ...r, opened, day: iso(new Date()) }));
  };
  sent.onclick = finish;
  later.onclick = () => d.close();
  d.onclose = cleanup;
  d.replaceChildren(el('h3', '', 'Kód beolvasva'), el('p', '', r.lesson.title),
    el('p', 'empty', 'Küldd be a jelenléti űrlapot, majd térj vissza ide: az achievment magától megérkezik. A jelenlétet csak a beküldött űrlap igazolja.'), form, sent, later);
  d.showModal();
  document.addEventListener('visibilitychange', back); addEventListener('focus', back);
  if (opened) { sent.disabled = false; back(); }   // az app időközben újraindult
}

// félbehagyott beküldés: ugyanazon a napon újraindítás után is folytatható
function resumeScan() {
  let p; try { p = JSON.parse(store.get(ACH_PENDING)); } catch {}
  if (p?.day === iso(new Date()) && !teacher) confirmScan(p);
}

async function award(r) {
  if (r.demo) { const n = Math.floor(Math.random() * ACH.length); return celebrate(n, 'Próba – ez nem kerül a gyűjteményedbe', ACH[n][1], achTitle(n)); }
  const done = achDone(), key = lessonKey(r.lesson), i = achIndex(r.lesson.title);
  if (i < 0) return toast('Beküldve. Ehhez az órához nem jár achievment.');
  if (key in done) return toast('Ezt az órát már teljesítetted.', i);
  done[key] = i; store.set(achStore(ACH_STORE), JSON.stringify(done));
  const { total, have } = achProgress(), got = mileDone();
  const reached = MILES.filter(m => !got[m.id] && total && have >= mileNeed(m, total));
  reached.forEach(m => got[m.id] = Date.now());
  store.set(achStore(ACH_MILE), JSON.stringify(got));
  render();
  const n = Object.keys(done).length;
  if (n === 1 || n % 5 === 0) await celebrate(i, n === 1 ? 'Az első teljesített órád!' : `${n} teljesített óra!`, ACH[i][1], achTitle(i));
  else toast(`Új achievment: ${ACH[i][1]}`, i);
  for (const m of reached) await celebrate(m.icon, 'Mérföldkő!', m.name, m.label);
}

function toast(text, i) {
  const t = el('div', 'toast'); t.setAttribute('role', 'status');
  if (i >= 0) t.append(achIcon(i, 52));
  t.append(el('span', '', text));
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}

// ---------- nagy animáció: berepül, tűzijáték, 5 mp múlva a fülbe repül ----------
function celebrate(i, headline, name, sub, target) {
  return new Promise(closed => {
  const d = $('celebrate'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = el('canvas', 'fireworks'), box = el('div', 'celebox'), icon = typeof i === 'function' ? i(192) : achIcon(i, 192), close = el('button', 'primary', 'Bezárás');
  box.append(el('p', 'celehead', headline), icon, el('h3', '', name), el('p', '', sub), close);
  d.replaceChildren(canvas, box);
  d.showModal(); close.focus();
  let frame, timer, leaving = false;

  if (!calm) {
    // kicsiben (1/3) indul a bal alsó sarokból, ívben repül középre
    const r = icon.getBoundingClientRect();
    const dx = -(r.left + r.width / 2) + 30, dy = innerHeight - (r.top + r.height / 2) - 30;
    icon.animate([
      { transform: `translate(${dx}px,${dy}px) scale(.33) rotate(-35deg)` },
      { transform: `translate(${dx * .35}px,${dy * .05 - 90}px) scale(.7) rotate(15deg)`, offset: .6 },
      { transform: 'none' }], { duration: 1200, easing: 'cubic-bezier(.3,.6,.3,1)' });

    const g = canvas.getContext('2d'), W = canvas.width = innerWidth, H = canvas.height = innerHeight;
    const colors = ['#ffe66b', '#f6c6dd', '#a9e4cf', '#cfe7fb', '#c9b6ee', '#f8a25a'];
    let sparks = [], last = 0;
    const burst = () => {
      const x = W * (.12 + Math.random() * .76), y = H * (.08 + Math.random() * .45), c = colors[Math.random() * colors.length | 0];
      for (let k = 0; k < 46; k++) {
        const a = k / 46 * Math.PI * 2, v = 1.5 + Math.random() * 3.2;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c });
      }
    };
    const paint = now => {
      if (now - last > 420) { burst(); last = now; }
      g.clearRect(0, 0, W, H);
      sparks = sparks.filter(s => s.life > 0);
      for (const s of sparks) {
        s.x += s.vx; s.y += s.vy; s.vy += .045; s.vx *= .985; s.life -= .014;
        g.globalAlpha = Math.max(s.life, 0); g.fillStyle = s.c; g.fillRect(s.x, s.y, 4, 4);   // pixeles szikra
      }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
  }

  const leave = () => {
    if (leaving) return;
    leaving = true; clearTimeout(timer); cancelAnimationFrame(frame);
    const tab = target?.isConnected ? target : document.querySelector('[data-view=ach]');
    const done = () => { d.close(); tab.classList.add('pop'); setTimeout(() => tab.classList.remove('pop'), 900); closed(); };
    if (calm || tab.closest('[hidden]')) return done();
    const from = icon.getBoundingClientRect(), to = tab.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
    canvas.hidden = true; d.classList.add('leaving');
    icon.animate([{ transform: 'none' }, { transform: `translate(${dx}px,${dy}px) scale(.12) rotate(360deg)` }],
      { duration: 800, easing: 'cubic-bezier(.5,0,.7,.4)', fill: 'forwards' }).onfinish = done;
  };
  d.classList.remove('leaving');
  close.onclick = leave;
  d.oncancel = ev => { ev.preventDefault(); leave(); };
  timer = setTimeout(leave, calm ? 5000 : 6200);   // a berepülés után még 5 másodperc
  });
}

// ---------- a megszerzett achievementek tömör alakja a telefoncseréhez ----------
// Óránként 5 bájt (nap, kezdés, achievment sorszáma), a végén a mérföldkövek és egy ellenőrző összeg.
const SAVE_HEAD = 'BGY1-', SAVE_EPOCH = Date.UTC(2026, 0, 1);
const saveMin = t => { const m = /(\d{1,2})[:.](\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : 0xFFFF; };
const saveSum = b => b.reduce((a, x) => (a * 31 + x) & 0xFFFF, 7);
function saveCode() {
  const out = [];
  for (const [key, i] of Object.entries(achDone())) {
    const [date, start] = key.split('|'), day = Math.round((Date.parse(date) - SAVE_EPOCH) / 864e5), min = saveMin(start);
    if (day >= 0 && day <= 0xFFFF) out.push(day >> 8, day & 255, min >> 8, min & 255, i);
  }
  const got = mileDone();
  out.push(MILES.reduce((bits, m, k) => bits | (got[m.id] ? 1 << k : 0), 0));
  const sum = saveSum(out); out.push(sum >> 8, sum & 255);
  return SAVE_HEAD + btoa(String.fromCharCode(...out)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
// hozzáadja a kódban lévőket a meglévőkhöz; a hozzáadottak száma, hibás kódnál -1
function loadCode(text) {
  const clean = String(text).replace(/\s+/g, '');
  const at = clean.toUpperCase().indexOf(SAVE_HEAD);
  if (at < 0) return -1;
  let b;
  try { b = [...atob(clean.slice(at + SAVE_HEAD.length).replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0)); } catch { return -1; }
  if (b.length < 3 || (b.length - 3) % 5 || saveSum(b.slice(0, -2)) !== (b.at(-2) << 8 | b.at(-1))) return -1;
  const done = achDone(), events = myEvents();
  const same = (date, min, i) => Object.entries(done).some(([k, v]) => { const [d, s] = k.split('|'); return d === date && saveMin(s) === min && v === i; });
  let added = 0;
  for (let p = 0; p + 5 <= b.length - 3; p += 5) {
    const date = new Date(SAVE_EPOCH + (b[p] << 8 | b[p + 1]) * 864e5).toISOString().slice(0, 10), min = b[p + 2] << 8 | b[p + 3], i = b[p + 4];
    if (!ACH[i] || same(date, min, i)) continue;
    const lesson = events.find(e => e.date === date && saveMin(e.start) === min && achIndex(e.title) === i);
    const start = min === 0xFFFF ? '' : `${String(min / 60 | 0).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
    done[lesson ? lessonKey(lesson) : `${date}|${start}|${ACH[i][0]}`] = i; added++;
  }
  store.set(achStore(ACH_STORE), JSON.stringify(done));
  const got = mileDone(), bits = b.at(-3);
  MILES.forEach((m, k) => { if (bits >> k & 1 && !got[m.id]) got[m.id] = Date.now(); });
  store.set(achStore(ACH_MILE), JSON.stringify(got));
  return added;
}

// ---------- telefoncsere (a hallgató oldala); a kódot csak az admin tudja elkészíteni ----------
const DEVICE_STORE = 'orarend.eszkoz';
const deviceId = fresh => { let id = fresh ? '' : store.get(DEVICE_STORE); if (!id) { id = atvB64(crypto.getRandomValues(new Uint8Array(12))); store.set(DEVICE_STORE, id); } return id; };
async function transferData() {
  const data = { t: Date.now(), m: testStudent() ? 1 : 0, s: saveCode() };
  if (testStudent()) { await loadCards(); data.d = diakState(); data.k = KARTYA_TAR.betolt(TEST_STUDENT); }
  return ATV.regi + atvB64(await atvPack(data));
}
async function showOldPhone() {
  const w = await atvShow('Régi telefon', 'Mutasd az adminnak. A kód 10 percig érvényes.', await transferData());
  const wipe = el('button', 'mailon', 'Átvitel kész: törlés erről a telefonról');
  wipe.type = 'button';
  wipe.onclick = async () => {
    if (!confirm('Csak akkor törölj, ha az új telefonon már megvan minden. Törlöd erről a telefonról?')) return;
    await clearProgress(); w.d.close(); render(); toast('Törölve erről a telefonról.');
  };
  w.add(wipe);
}
async function clearProgress() {
  for (const key of [achStore(ACH_STORE), achStore(ACH_MILE)]) store.set(key, '');
  if (testStudent()) { store.set(DIAK_STORE, ''); await loadCards(); KARTYA_TAR.torol(TEST_STUDENT); }
}
async function showNewPhone() {
  await atvShow('Új telefon', 'Mutasd az adminnak. Utána olvasd be az ő kódját.', ATV.uj + atvB64(await atvPack({ id: deviceId(), m: testStudent() ? 1 : 0, t: Date.now() })));
}
// jóváírás: a saját órarend már véget ért, még hiányzó órái, időrendben (próba módban a jövőbeliek is)
function creditLessons(count) {
  const done = achDone(), got = new Set(Object.keys(done).map(k => achIndex(k.split('|')[2]))), now = Date.now();
  let added = 0;
  for (const e of [...myEvents()].sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`))) {
    const i = achIndex(e.title);
    if (added >= count || i < 0 || got.has(i) || !(testStudent() || new Date(`${e.date}T${e.end}:00`).getTime() <= now)) continue;
    done[lessonKey(e)] = i; got.add(i); added++;
  }
  store.set(achStore(ACH_STORE), JSON.stringify(done));
  const { total, have } = achProgress(), miles = mileDone();
  MILES.forEach(m => { if (total && have >= mileNeed(m, total)) miles[m.id] ||= now; });
  store.set(achStore(ACH_MILE), JSON.stringify(miles));
  return added;
}
// az admin kódjának feldolgozása: átvitelnél a telefonon lévő állást lecseréli, jóváírásnál hozzáad
async function applyTransfer(text) {
  const res = await fetch('atvitel.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('Az átvitel még nincs beállítva (admin oldal).');
  const data = await atvVerify(text, (await res.json()).pub, deviceId());
  if (!!data.m !== testStudent()) throw new Error('Próba módban készült kód csak próba módban tölthető be, és fordítva.');
  if (data.g) {
    const added = creditLessons(data.g);
    if (!added) throw new Error('Nincs jóváírható óra az órarendedben.');
    deviceId(true);
    return { added, asked: data.g };
  }
  await clearProgress();
  const n = loadCode(data.s);
  if (data.m) { store.set(DIAK_STORE, JSON.stringify(data.d)); await loadCards(); KARTYA_TAR.csere(TEST_STUDENT, data.k); }
  deviceId(true);   // ezzel a kód elhasználódott
  return { added: n };
}
async function scanAdminCode() {
  const text = await atvScan('Az admin kódja', ATV.valasz);
  if (!text) return;
  try { const { added, asked } = await applyTransfer(text); render(); toast(!asked ? `Átvitel kész: ${added} óra` : added < asked ? `Jóváírva: ${added} óra a ${asked} órából` : `Jóváírva: ${added} óra`); }
  catch (err) { alert(tr(err.message)); }
}
function transferBox() {
  const box = el('div', 'pushbox savebox');
  const btn = (cls, text, on) => Object.assign(el('button', cls, text), { type: 'button', onclick: () => on().catch(err => alert(tr(err.message))) });
  box.append(el('b', '', 'Telefoncsere'), el('p', '', 'Az eredményeidet új telefonra csak az oktatásszervező segítségével viheted át. Mindkét telefon legyen nálad. Ha a régi elveszett, az „Új telefon” kódot mutasd.'),
    btn('primary', 'Régi telefon: QR-kód mutatása', showOldPhone), btn('primary', 'Új telefon: QR-kód mutatása', showNewPhone), btn('mailon', 'Az admin kódjának beolvasása', scanAdminCode));
  return box;
}
