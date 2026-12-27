// Fait marcher l'appli sans réseau. Répond avec la copie locale, puis la met à jour en arrière-plan.
const PREFIXE = 'mes-prises-';
const CACHE = `${PREFIXE}1`;
const FICHIERS = ['./', 'style.css', 'app.js', 'journal.js', 'manifest.webmanifest', 'icons/icone.svg', 'icons/icone-180.png', 'icons/icone-192.png', 'icons/icone-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // D'autres applis peuvent partager la même adresse : ne supprimer que nos anciens caches.
  e.waitUntil(caches.keys()
    .then((noms) => Promise.all(noms.filter((n) => n.startsWith(PREFIXE) && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const cle = e.request.mode === 'navigate' ? './' : e.request.url;
  const reseau = caches.open(CACHE).then(async (c) => {
    const reponse = await fetch(cle, { cache: 'no-cache' });
    if (reponse.ok) await c.put(cle, reponse.clone());
    return reponse;
  });
  e.waitUntil(reseau.catch(() => {}));
  e.respondWith(caches.open(CACHE).then((c) => c.match(cle)).then((copie) => copie || reseau));
});
