// Riceve gli avvisi della scheda. Arrivano senza contenuto: il testo e' tutto qui
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function eProva() {
  try {
    const c = await caches.open('termo'), r = await c.match('prova');
    if (!r) return false;
    await c.delete('prova');
    return Date.now() - Number(await r.text()) < 120000;
  } catch (e) { return false; }
}

self.addEventListener('push', e => e.waitUntil(eProva().then(prova => self.registration.showNotification(
  prova ? 'Prova riuscita' : 'In casa fa freddo',
  {
    body: prova ? 'Gli avvisi di Termo funzionano su questo telefono.' : 'La temperatura è scesa sotto quella che hai scelto. Tocca per accendere il riscaldamento.',
    icon: 'icona-192.png', tag: prova ? 'prova' : 'freddo', lang: 'it'
  }))));

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./')));
});
