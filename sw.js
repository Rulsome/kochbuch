// Macht die App ohne Internet startbar. Bei jeder Aenderung an der App PRUEF anpassen (Test "offline" nennt den Wert),
// sonst bemerken Handys die neue Fassung nicht. Rezepte liegen in IndexedDB und werden hier nie beruehrt.
const PRUEF = '3172d34ec86e';
const KERN = 'kern-' + PRUEF;
const SCHALE = ['./', 'stil.css', 'manifest.webmanifest', 'symbol-192.png', 'symbol-512.png',
  ...['app', 'kern', 'speicher', 'format', 'entwurf', 'mengen', 'erkennen', 'kochtext', 'ansage', 'einlesen', 'lesen', 'sicher', 'suche', 'teile', 'teilen', 'sicherung'].map(n => `js/${n}.js`),
  ...['sammlung', 'suche', 'import', 'kontrolle', 'kochen', 'mehr', 'sicherung'].map(n => `js/ansichten/${n}.js`)];
addEventListener('install', e => e.waitUntil(caches.open(KERN).then(c => c.addAll(SCHALE.map(u => new Request(u, { cache: 'reload' })))))); // ganz oder gar nicht
// Eine neue Fassung wartet, bis die App einmal ganz geschlossen war. So mischen sich nie zwei Fassungen.
addEventListener('activate', e => e.waitUntil((async () => { for (const n of await caches.keys()) if (n.startsWith('kern-') && n !== KERN) await caches.delete(n); await clients.claim(); })()));
addEventListener('fetch', e => {
  const u = new URL(e.request.url), wurzel = new URL('./', location.href); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(wurzel.pathname)) return;
  const rest = u.pathname.slice(wurzel.pathname.length), seite = rest === '' || rest === 'index.html';
  e.respondWith((async () => {
    if (u.searchParams.has('laden')) return fetch(e.request); // teile.js holt eine neue Fassung, nie aus dem alten Speicher
    if (rest.startsWith('lib/')) { for (const n of await caches.keys()) if (n.startsWith('teil-')) { const a = await (await caches.open(n)).match(u.href, { ignoreSearch: true }); if (a) return a; } }
    else { const a = await (await caches.open(KERN)).match(seite ? wurzel.href : u.href, { ignoreSearch: true }); if (a) return a; }
    return fetch(e.request);
  })());
});
