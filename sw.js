/* Maak service worker: only shows follow-up notifications and opens Maak when tapped. No caching.
   8 Dec: English default text; opens /app/ (the old /agent page is no longer linked).
   9 Dec: a tap focuses an open /app/ tab or opens one; it never takes over another Maak tab such as /try. */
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
  // Only ever the app (gate #7): focus an open /app/ tab, else open a new one. Other Maak tabs (/try in the middle of a
  // recording, the tests page) are never navigated. A url from the push is used only when it is under /app/.
  const APP = 'https://maaksign.com/app/';
  const want = (e.notification.data && e.notification.data.url) || APP;
  const url = /^https:\/\/(www\.)?maaksign\.com\/app\//.test(want) ? want : APP;
  const isApp = u => { try { const x = new URL(u); return /^(www\.)?maaksign\.com$/.test(x.hostname) && x.pathname.startsWith('/app/'); } catch (_) { return false; } };
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const tab = list.find(c => isApp(c.url) && 'focus' in c);
    if (tab) return tab.focus();
    return self.clients.openWindow(url);
  }));
});
