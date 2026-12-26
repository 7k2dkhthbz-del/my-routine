const WORKER_URL = 'https://conditioning-push.7k2dkhthbz.workers.dev';
const CACHE_NAME = 'conditioning-offline-v1';
const APP_ASSETS = ['./', './index.html', './manifest.json', './icon.png'];

function getFallbackBody() {
  const jstHour = (new Date().getUTCHours() + 9) % 24;
  if (jstHour >= 4 && jstHour < 11) return '朝ルーティン：水・プロテイン・ケア・6:4';
  if (jstHour >= 11 && jstHour < 17) return '昼チェック：昼食・サプリ・水分補給';
  return '夜リセット：入浴保湿・8割ドライ・就寝準備';
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      await Promise.all(APP_ASSETS.map(async (asset) => {
        try {
          const res = await fetch(asset, { cache: 'no-cache' });
          if (res && res.ok) await cache.put(asset, res);
        } catch (_) {}
      }));
    } catch (_) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    } catch (_) {}
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  event.respondWith((async () => {
    try {
      const networkRes = await fetch(req);
      if (networkRes && networkRes.ok && networkRes.type === 'basic') {
        const copy = networkRes.clone();
        const navCopy = req.mode === 'navigate' ? networkRes.clone() : null;
        event.waitUntil(
          caches.open(CACHE_NAME).then((cache) => Promise.all([
            cache.put(req, copy).catch(() => {}),
            navCopy ? cache.put('./index.html', navCopy).catch(() => {}) : Promise.resolve(),
          ])).catch(() => {})
        );
      }
      return networkRes;
    } catch (_) {
      const cached = await caches.match(req, { ignoreSearch: true });
      if (cached) return cached;
      if (req.mode === 'navigate') {
        const fallback = (await caches.match('./index.html')) || (await caches.match('./'));
        if (fallback) return fallback;
      }
      return new Response('オフラインです。電波のある場所で一度アプリを開いてください。', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  })());
});

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let title = 'コンディショニング';
    let body = getFallbackBody();
    let timer = null;
    try {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      if (controller) timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(`${WORKER_URL}/latest`, {
        cache: 'no-store',
        signal: controller ? controller.signal : undefined,
      });
      if (res.ok) {
        const data = await res.json();
        if (data.title) title = data.title;
        if (data.body) body = data.body;
      }
    } catch (_) {
    } finally {
      if (timer) clearTimeout(timer);
    }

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