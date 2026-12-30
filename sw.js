/* Mérce: háttérfolyamat. Fogadja az értesítést, és térerő nélkül is megnyitja az appot. */
const HEJ = 'merce-hej-4', ADAT = 'merce-adat';
const FAJLOK = ['./', 'index.html', 'manifest.webmanifest', 'ikon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(HEJ).then((c) => c.addAll(FAJLOK)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Az azonos címen futó többi app tárát nem bántja, csak a sajátját takarítja.
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('merce-hej-') && n !== HEJ).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});

/* Előbb a hálózat, hogy a frissítés rögtön látszódjon; ha nincs, a mentett változat. */
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL('./', location).pathname)) return;
  const kulcs = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => {
    if (r.ok) { const m = r.clone(); caches.open(HEJ).then((c) => c.put(kulcs, m)); }
    return r;
  }).catch(() => caches.match(kulcs, { ignoreSearch: true }).then((r) => r || Response.error())));
});

/* ---- Értesítés: a kapott üzenet üres, a szöveg itt készül a telefonon tárolt ütemezésből. ---- */

const ket = (n) => ('0' + n).slice(-2);
const ssz = (d) => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5);

async function adat() {
  try { const r = await (await caches.open(ADAT)).match('ertesites.json'); return r ? await r.json() : null; } catch (e) { return null; }
}
function hianyzik(a, most) {
  const d = most.getFullYear() + '-' + ket(most.getMonth() + 1) + '-' + ket(most.getDate()), n = (ssz(d) + 3) % 7 + 1, este = most.getHours() >= 15, nsz = este ? 'Este' : 'Reggel';
  const kesz = (t) => a.datum === d && a.kesz.includes(nsz + t), ki = [];
  if (!este && !kesz('suly')) {
    if (a.sulyNapok.includes(n)) ki.push('súly');
    if (a.zsirNapok.includes(n)) ki.push('testzsír');
  }
  if (este && a.kozerzet && !kesz('kozerzet')) ki.push('közérzet');
  if (este && !kesz('kerdoiv') && (a.kerdoiv || []).some((x) => x && x <= d)) ki.push('kérdőív');
  const het = (ssz(d) - n + 1 - ssz(a.kezdet)) / 7;
  if (het >= 0 && het % a.gyakorisag === 0 && !kesz('vernyomas')) ki.push('vérnyomás');
  return ki;
}

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    const a = await adat();
    let mit = [];
    try { mit = a ? hianyzik(a, new Date()) : []; } catch (h) {}
    const s = mit.join(', ');
    if (self.navigator.setAppBadge && mit.length) self.navigator.setAppBadge(mit.length).catch(() => {});
    await self.registration.showNotification(mit.length && mit.every((x) => x === 'közérzet' || x === 'kérdőív') ? 'Milyen napod volt?' : 'Ideje mérni', { body: s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Koppints az értékek beírásához.', icon: 'ikon.png', tag: 'merce', renotify: true });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const nyitva = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of nyitva) if ('focus' in c) return c.focus();
    const a = await adat();
    return self.clients.openWindow(a && a.url ? a.url : './');
  })());
});
