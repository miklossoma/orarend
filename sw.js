// Először a hálózatról tölt (friss órarend), internet nélkül a mentett másolatot adja
const CACHE = 'belgy5-v243';
const FILES = ['./','index.html','style.css','common.js','i18n.js','app.js','achievements.js','tanar.js','diak.js','atvitel.js','gg-500.woff2','gg-500-ext.woff2','gg-700.woff2','gg-700-ext.woff2','avatar.js','city.js','csata.js','kartyak.js','kartya-motor.js','kartya-kepek.js','kartya-arena.js','game.js','vizsgak.js','stat.js','tach.png','anim.png','ach.png','jsQR.js','vendor/read-excel-file.min.js','orarend.enc','map.svg','semmelweis-1.jpg','semmelweis-2.jpg','semmelweis-3.jpg','vendor/pdfjs/pdf.js','vendor/pdfjs/pdf.worker.js','manifest.webmanifest','icons/app-192.png','fonts/montserrat-latin-400-normal.woff2','fonts/montserrat-latin-ext-400-normal.woff2','fonts/montserrat-latin-600-normal.woff2','fonts/montserrat-latin-ext-600-normal.woff2','fonts/montserrat-latin-700-normal.woff2','fonts/montserrat-latin-ext-700-normal.woff2','fonts/noto-serif-latin-700-normal.woff2','fonts/noto-serif-latin-ext-700-normal.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy))); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true })));
});
// Reggeli értesítés (Firebase Cloud Messaging): a cím és a szöveg az üzenet adatai között érkezik
self.addEventListener('push', e => {
  let data = {};
  try { data = e.data.json().data || {}; } catch {}
  // a párbaj értesítése a szoba kódját is hozza: koppintásra oda visz
  const parbaj = /^[A-Z]{6}$/.test(data.parbaj || '') ? data.parbaj : '';
  e.waitUntil(self.registration.showNotification(data.title || 'Mai programod', { body: data.body || 'Nyisd meg az appot a részletekért.', icon: 'icons/app-192.png', tag: parbaj ? 'parbaj-' + parbaj : 'napi', renotify: !!parbaj, data: { parbaj } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const parbaj = e.notification.data?.parbaj;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    if (!list.length) return self.clients.openWindow(parbaj ? './#parbaj=' + parbaj : './');
    if (parbaj) list[0].postMessage({ parbaj });
    return list[0].focus();
  }));
});
