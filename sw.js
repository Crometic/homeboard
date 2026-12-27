// 앱 파일만 다룬다. 인터넷이 되면 새 파일을, 안 되거나 느리면 보관한 파일을 쓴다.
const CACHE = 'homeboard-app';
const WAIT_MS = 4000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(load(request));
});

async function load(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request, { cache: 'no-cache', signal: AbortSignal.timeout(WAIT_MS) });
    if (!response.ok) throw new Error(String(response.status));
    await cache.put(request.url.split(/[?#]/)[0], response.clone());
    return response;
  } catch {
    return (await cache.match(request, { ignoreSearch: true })) ?? Response.error();
  }
}
