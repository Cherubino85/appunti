importScripts('./db.js');

const CACHE = 'appunti-v6';
const SHELL = ['./', './index.html', './db.js', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function handleShare(request) {
  const target = new URL('./?shared=1', self.registration.scope).href;
  try {
    const form = await request.formData();
    const files = form.getAll('files').filter(f => f && typeof f.name === 'string');
    const item = {
      createdAt: Date.now(),
      title: form.get('title') || '',
      text: form.get('text') || '',
      url: form.get('url') || '',
      files: files.map(f => ({ name: f.name || 'file', type: f.type || '', blob: f })),
    };
    await DB.add('inbox', item);
  } catch (e) {
    // Se la condivisione fallisce apriamo comunque l'app, senza perdere il contesto.
  }
  return Response.redirect(target, 303);
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (event.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    event.respondWith(handleShare(event.request));
    return;
  }

  if (event.request.method !== 'GET') return;

  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        return await fetch(event.request);
      } catch (e) {
        const cached = await caches.match('./index.html');
        return cached || new Response('Offline', { status: 503 });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    try {
      const res = await fetch(event.request);
      if (res && res.ok && url.origin === self.location.origin) {
        const c = await caches.open(CACHE);
        c.put(event.request, res.clone());
      }
      return res;
    } catch (e) {
      return new Response('', { status: 504 });
    }
  })());
});
