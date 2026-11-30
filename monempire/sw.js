/* MonEmpire (SoluGis) — cache limité à l'interface (fichiers statiques, non sensibles).
   Les données ne transitent jamais par ce cache : les appels au service Apps Script partent directement au réseau.
   - la page (index.html) : réseau d'abord, mais au plus 3 secondes ; sinon la copie gardée (ouverture rapide même en réseau faible) ;
   - les autres fichiers portent leur version dans l'adresse (?v=…) : la copie gardée sert tout de suite, sans attendre le réseau. */
var VERSION = 'le-9d361c28';
var FICHIERS = ['./', 'index.html', 'style.css?v=9d361c28', 'marque.js?v=9d361c28', 'config.js?v=9d361c28', 'moteur.js?v=9d361c28', 'demo-donnees.js?v=9d361c28', 'sons.js?v=9d361c28', 'js/base.js?v=9d361c28', 'js/ecrans.js?v=9d361c28', 'js/actions.js?v=9d361c28', 'js/demarrage.js?v=9d361c28', 'manifest.webmanifest', 'icones/icone-192.png', 'icones/favicon.png'];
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
/* Notifications (30/11/2026) : le signal reçu est vide. Le téléphone lit ses messages en attente auprès du service, avec la clé
   de son abonnement gardée par la page, puis les affiche. Sans réseau, une notification générale s'affiche quand même (exigé par Apple). */
self.addEventListener('push', function (e) {
  var nom = 'Nouvelle alerte';
  e.waitUntil(caches.open('notif-abonnement').then(function (c) { return c.match('./abonnement'); })
    .then(function (r) { return r ? r.json() : null; })
    .then(function (a) {
      if (!a || !a.api) return [];
      nom = a.nom || nom;
      return fetch(a.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn: 'notifLire', args: { id: a.id, cle: a.cle } }) })
        .then(function (r) { return r.json(); }).then(function (o) { return o && o.ok ? o.messages || [] : []; });
    })
    .catch(function () { return []; })
    .then(function (L) {
      if (!L.length) L = [{ titre: nom, texte: 'Ouvrez l’application pour voir la nouvelle alerte.', url: '#/alertes', tag: 'alerte' }];
      if (L.length > 3) L = [{ titre: L.length + ' nouvelles notifications', texte: L.slice(0, 3).map(function (m) { return m.titre; }).join(' · '), url: '#/alertes', tag: 'groupe' }];
      return Promise.all(L.map(function (m) {
        return self.registration.showNotification(m.titre, { body: m.texte || '', icon: 'icones/icone-192.png', badge: 'icones/icone-192.png', tag: m.tag || undefined, data: { url: './' + (m.url || '#/accueil') } });
      }));
    }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || './#/alertes';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (L) {
    if (L.length) { L[0].postMessage({ le: 'aller', url: url }); return L[0].focus(); }
    return self.clients.openWindow(url);
  }));
});
