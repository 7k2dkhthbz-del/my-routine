const WORKER_URL = 'https://conditioning-push.7k2dkhthbz.workers.dev';

function getFallbackBody() {
  const jstHour = (new Date().getUTCHours() + 9) % 24;
  if (jstHour >= 4 && jstHour < 11) return '朝ルーティン：水・プロテイン・ケア・6:4';
  if (jstHour >= 11 && jstHour < 17) return '昼チェック：昼食・サプリ・水分補給';
  return '夜リセット：入浴保湿・8割ドライ・就寝準備';
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let title = 'コンディショニング';
    let body = getFallbackBody();
    try {
      const res = await fetch(`${WORKER_URL}/latest`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.title) title = data.title;
        if (data.body) body = data.body;
      }
    } catch (_) {}

    await self.registration.showNotification(title, {
      body,
      icon: './icon.png',
      badge: './icon.png',
      tag: 'conditioning-reminder',
      renotify: true,
      data: { url: './' },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of list) {
      if ('focus' in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow('./');
  })());
});