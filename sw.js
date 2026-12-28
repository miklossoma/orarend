// Először a hálózatról tölt (friss órarend), internet nélkül a mentett másolatot adja
const CACHE = 'belgy5-v98';
const FILES = ['./','index.html','style.css','common.js','app.js','achievements.js','tanar.js','gg-500.woff2','gg-500-ext.woff2','gg-700.woff2','gg-700-ext.woff2','avatar.js','game.js','vizsgak.js','tach.png','anim.png','ach.png','jsQR.js','vendor/read-excel-file.min.js','orarend.enc','map.svg','semmelweis-1.jpg','semmelweis-2.jpg','semmelweis-3.jpg','vendor/pdfjs/pdf.js','vendor/pdfjs/pdf.worker.js','manifest.webmanifest','icons/app-192.png','fonts/montserrat-latin-400-normal.woff2','fonts/montserrat-latin-ext-400-normal.woff2','fonts/montserrat-latin-600-normal.woff2','fonts/montserrat-latin-ext-600-normal.woff2','fonts/montserrat-latin-700-normal.woff2','fonts/montserrat-latin-ext-700-normal.woff2','fonts/noto-serif-latin-700-normal.woff2','fonts/noto-serif-latin-ext-700-normal.woff2'];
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
// Reggeli értesítés: az üzenet üresen érkezik, a szövegét az értesítési szolgáltatástól kérjük le
async function morning() {
  let title = 'Mai programod', body = 'Nyisd meg az appot a részletekért.';
  try {
    const conf = await (await fetch('ertesites.json', { cache: 'no-cache' })).json();
    const sub = await self.registration.pushManager.getSubscription();
    const out = await (await fetch(conf.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'msg', endpoint: sub.endpoint }) })).json();
    if (out.ok) ({ title, body } = out);
  } catch {}
  await self.registration.showNotification(title, { body, icon: 'icons/app-192.png', tag: 'napi' });
}
self.addEventListener('push', e => e.waitUntil(morning()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => list.length ? list[0].focus() : self.clients.openWindow('./')));
});
