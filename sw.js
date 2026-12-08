/* Maak service worker: only shows follow-up notifications and opens Maak when tapped. No caching.
   8 Dec: English default text; opens /app/ (the old /agent page is no longer linked). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Maak', {
    body: d.body || 'Maak: you have a follow-up today',
    icon: 'icons/maak-192.png', badge: 'icons/maak-badge.png', dir: 'auto',
    data: { url: d.url || 'https://maaksign.com/app/' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || 'https://maaksign.com/app/';
  if (!/^https:\/\/(www\.)?maaksign\.com\//.test(url)) return;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.includes('maaksign.com') && 'focus' in c) { c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
