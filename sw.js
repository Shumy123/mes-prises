// Fait marcher l'appli sans réseau. Répond avec la copie locale, puis la met à jour en arrière-plan.
const PREFIXE = 'mes-prises-';
const CACHE = `${PREFIXE}3`;
const FICHIERS = ['./', 'style.css', 'app.js', 'journal.js', 'manifest.webmanifest', 'icons/icone.svg', 'icons/icone-180.png', 'icons/icone-192.png', 'icons/icone-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // D'autres applis peuvent partager la même adresse : ne supprimer que nos anciens caches.
  e.waitUntil(caches.keys()
    .then(async (noms) => {
      const anciens = noms.filter((n) => n.startsWith(PREFIXE) && n !== CACHE);
      await Promise.all(anciens.map((n) => caches.delete(n)));
      await self.clients.claim();
      if (!anciens.length) return;
      // Mise à jour : recharger les pages ouvertes. Le paramètre force un vrai rechargement
      // même si l'adresse contient un #. Ne pas attendre : la page attend elle-même l'activation.
      for (const page of await self.clients.matchAll({ type: 'window' })) {
        page.navigate(`./?maj=${CACHE}${new URL(page.url).hash}`).catch(() => {});
      }
    }));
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
