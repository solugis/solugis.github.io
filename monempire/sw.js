/* MonEmpire (SoluGis) — cache limité à l'interface (fichiers statiques, non sensibles).
   Les données ne transitent jamais par ce cache : les appels au service Apps Script partent directement au réseau.
   - la page (index.html) : réseau d'abord, mais au plus 3 secondes ; sinon la copie gardée (ouverture rapide même en réseau faible) ;
   - les autres fichiers portent leur version dans l'adresse (?v=…) : la copie gardée sert tout de suite, sans attendre le réseau. */
var VERSION = 'le-88078a02';
var FICHIERS = ['./', 'index.html', 'style.css?v=88078a02', 'marque.js?v=88078a02', 'config.js?v=88078a02', 'moteur.js?v=88078a02', 'demo-donnees.js?v=88078a02', 'sons.js?v=88078a02', 'js/base.js?v=88078a02', 'js/ecrans.js?v=88078a02', 'js/actions.js?v=88078a02', 'js/demarrage.js?v=88078a02', 'manifest.webmanifest', 'icones/icone-192.png', 'icones/favicon.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return Promise.all(FICHIERS.map(function (f) { return c.add(f).catch(function () { }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  // Adresse partagée possible (solugis.github.io) : on ne supprime que les anciens caches de cette application.
  e.waitUntil(caches.keys().then(function (l) {
    return Promise.all(l.filter(function (k) { return k.indexOf('le-') === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function garder(req, r) { if (r && r.ok) { var copie = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, copie); }); } return r; }
self.addEventListener('fetch', function (e) {
  var req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== self.location.origin) return;   // service de données : jamais mis en cache
  var page = req.mode === 'navigate' || /\/(index\.html)?$/.test(u.pathname);
  if (page) {
    e.respondWith(new Promise(function (ok) {
      var fini = false, gardee = function () { return caches.match(req).then(function (r) { return r || caches.match('index.html', { cacheName: VERSION }); }); };
      var minuteur = setTimeout(function () { gardee().then(function (r) { if (r && !fini) { fini = true; ok(r); } }); }, 3000);
      fetch(req).then(function (r) { garder(req, r); if (!fini) { fini = true; clearTimeout(minuteur); ok(r); } }, function () {
        clearTimeout(minuteur); gardee().then(function (r) { if (!fini) { fini = true; ok(r || Response.error()); } });
      });
    }));
    return;
  }
  e.respondWith(caches.match(req).then(function (r) { return r || fetch(req).then(function (x) { return garder(req, x); }); }));
});
