// Telefoncsere az adminon keresztül, szerver nélkül.
// Régi telefon QR (adatok) + új telefon QR (eszközazonosító) → az admin aláírt QR-t ad, amely csak az új telefonon, egyszer használható.
// Elveszett telefonnál az admin az új telefon QR-kódjára órákat ír jóvá (ugyanilyen aláírt, egyszer használható kóddal).
// A titkos kulcs csak az admin böngészőjében van; a tárhelyen (atvitel.json) csak a nyilvános párja.
const ATV = { regi: 'BGYT1:', uj: 'BGYN1:', valasz: 'BGYA1:', ervenyes: 10 * 60000 };
const atvAlg = { name: 'ECDSA', namedCurve: 'P-256' }, atvSig = { name: 'ECDSA', hash: 'SHA-256' };
const atvB64 = b => btoa(Array.from(new Uint8Array(b), c => String.fromCharCode(c)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const atvBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const atvPipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const atvPack = async obj => atvPipe(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('deflate-raw'));
const atvUnpack = async bytes => JSON.parse(new TextDecoder().decode(await atvPipe(bytes, new DecompressionStream('deflate-raw'))));
const atvFresh = t => Math.abs(Date.now() - t) < ATV.ervenyes;

async function atvKeyPair() {
  const pair = await crypto.subtle.generateKey(atvAlg, true, ['sign', 'verify']);
  return { priv: await crypto.subtle.exportKey('jwk', pair.privateKey), pub: await crypto.subtle.exportKey('jwk', pair.publicKey) };
}
// admin: a régi telefon adatait az új telefonhoz köti és aláírja
async function atvAnswer(oldText, newText, privJwk) {
  if (!oldText.startsWith(ATV.regi)) throw new Error('Az első nem a régi telefon kódja.');
  if (!newText.startsWith(ATV.uj)) throw new Error('A második nem az új telefon kódja.');
  const data = await atvUnpack(atvBytes(oldText.slice(ATV.regi.length))), to = await atvUnpack(atvBytes(newText.slice(ATV.uj.length)));
  if (!atvFresh(data.t) || !atvFresh(to.t)) throw new Error('Az egyik kód 10 percnél régebbi (vagy rossz a telefon órája). Kérj újat.');
  return atvSign({ ...data, to: to.id, t: Date.now() }, privJwk);
}
// admin: óraszám jóváírása az új telefon kódjára
async function atvGrant(newText, count, privJwk) {
  if (!newText.startsWith(ATV.uj)) throw new Error('Ez nem az új telefon kódja.');
  if (!Number.isInteger(count) || count < 1 || count > 60) throw new Error('Az órák száma 1 és 60 között legyen.');
  const to = await atvUnpack(atvBytes(newText.slice(ATV.uj.length)));
  if (!atvFresh(to.t)) throw new Error('A kód 10 percnél régebbi (vagy rossz a telefon órája). Kérj újat.');
  return atvSign({ g: count, m: to.m || 0, to: to.id, t: Date.now() }, privJwk);
}
async function atvSign(data, privJwk) {
  const body = await atvPack(data);
  const key = await crypto.subtle.importKey('jwk', privJwk, atvAlg, false, ['sign']);
  return ATV.valasz + atvB64(body) + '.' + atvB64(await crypto.subtle.sign(atvSig, key, body));
}
// új telefon: aláírás, eszköz és frissesség ellenőrzése
async function atvVerify(text, pubJwk, id) {
  if (!text.startsWith(ATV.valasz)) throw new Error('Ez nem az admin átviteli kódja.');
  const [body, sig] = text.slice(ATV.valasz.length).split('.').map(atvBytes);
  const key = await crypto.subtle.importKey('jwk', pubJwk, atvAlg, false, ['verify']);
  if (!sig || !await crypto.subtle.verify(atvSig, key, sig, body)) throw new Error('A kód aláírása nem érvényes.');
  const data = await atvUnpack(body);
  if (data.to !== id) throw new Error('Ez a kód nem ehhez a telefonhoz készült, vagy már felhasználtad.');
  if (!atvFresh(data.t)) throw new Error('A kód lejárt. Kérj újat az admintól.');
  return data;
}

// ---------- közös ablakok: QR mutatása és beolvasása ----------
const atvLoad = src => new Promise((ok, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); fail(new Error(src)); }; document.head.append(s); });
const atvNode = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
function atvDialog(title) {
  const d = atvNode('dialog', 'atvitel'), close = atvNode('button', 'primary', 'Bezárás');
  close.type = 'button'; close.onclick = () => d.close();
  d.style.cssText = 'text-align:center;width:min(94vw,460px);max-height:94vh;overflow:auto';
  d.append(atvNode('h3', '', title), close); d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
  return { d, add: (...n) => close.before(...n) };
}
async function atvShow(title, hint, text) {
  if (!window.qrcode) await atvLoad('vendor/qrcode.js');
  const qr = qrcode(0, 'L'); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), cell = Math.max(4, Math.floor(900 / (n + 8))), c = atvNode('canvas'), g = c.getContext('2d');
  c.width = c.height = cell * (n + 8); c.style.cssText = 'width:100%;height:auto;image-rendering:pixelated';
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + 4) * cell, (y + 4) * cell, cell, cell);
  c.dataset.text = text;
  const w = atvDialog(title); w.add(atvNode('p', 'empty', hint), c);
  return w;
}
// a beolvasott szöveg, vagy null, ha bezárták
function atvScan(title, prefix) {
  return new Promise(done => {
    const w = atvDialog(title), video = atvNode('video'), msg = atvNode('p', 'empty', 'Irányítsd a kamerát a QR-kódra.');
    video.muted = true; video.playsInline = true; video.setAttribute('playsinline', ''); video.style.cssText = 'width:100%;border-radius:10px';
    w.add(video, msg);
    let stream, timer, result = null, closed = false;
    w.d.addEventListener('close', () => { closed = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); done(result); });
    (async () => {
      try {
        if (!window.jsQR) await atvLoad('jsQR.js');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (closed) return stream.getTracks().forEach(t => t.stop());
        video.srcObject = stream; await video.play();
      } catch { msg.textContent = 'A kamera nem indítható el. Engedélyezd a kamerahasználatot, majd próbáld újra.'; return; }
      const canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true });
      const look = () => {
        if (closed) return;
        const vw = video.videoWidth, vh = video.videoHeight;
        if (vw) {
          const side = Math.min(vw, vh), size = Math.min(side, 1080);
          canvas.width = canvas.height = size;
          g.drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, size, size);
          const found = window.jsQR(g.getImageData(0, 0, size, size).data, size, size, { inversionAttempts: 'dontInvert' })?.data;
          if (found?.startsWith(prefix)) { result = found; return w.d.close(); }
          if (found) msg.textContent = 'Ez egy másik QR-kód.';
        }
        timer = setTimeout(look, 200);
      };
      look();
    })();
  });
}
