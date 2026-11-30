/*
 * Aulia Flow — service worker du mode hors ligne.
 *
 * - Pages : réseau d'abord ; sans réseau, dernière version consultée (sinon page hors ligne).
 * - Ressources statiques (/_next/static, icônes, polices) : cache d'abord, elles sont versionnées.
 * - L'API n'est jamais mise en cache : les écritures faites sans réseau sont gardées
 *   par l'application (IndexedDB) puis rejouées au retour du réseau.
 * - À la déconnexion, les pages gardées sont effacées de l'appareil.
 */
const VERSION = 'aulia-flow-v1';
const PAGES = `${VERSION}-pages`;
const ASSETS = `${VERSION}-assets`;
const OFFLINE_URL = '/offline.html';
const MAX_PAGES = 80;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(ASSETS)
      .then((cache) => cache.addAll([OFFLINE_URL, '/icon.svg', '/manifest.webmanifest']))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function trimPages() {
  const cache = await caches.open(PAGES);
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_PAGES))) await cache.delete(key);
}

async function pageRequest(request) {
  try {
    const response = await fetch(request);
    // On ne garde que les pages réussies de l'espace de travail, jamais les écrans de connexion.
    const url = new URL(request.url);
    if (response.ok && response.type === 'basic' && url.pathname.startsWith('/dashboard') && !response.redirected) {
      const copy = response.clone();
      caches.open(PAGES).then((cache) => cache.put(url.pathname + url.search, copy)).then(trimPages);
    }
    return response;
  } catch {
    const url = new URL(request.url);
    const cached = (await caches.match(url.pathname + url.search, { cacheName: PAGES })) || (await caches.match(url.pathname, { cacheName: PAGES }));
    return cached || (await caches.match(OFFLINE_URL)) || Response.error();
  }
}

async function assetRequest(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') {
    const copy = response.clone();
    caches.open(ASSETS).then((cache) => cache.put(request, copy));
  }
  return response;
}

async function signOut(request) {
  const response = await fetch(request);
  await caches.delete(PAGES);
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.method === 'POST' && url.pathname === '/api/auth/sign-out') {
    event.respondWith(signOut(request));
    return;
  }
  if (request.method !== 'GET' || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(pageRequest(request));
    return;
  }
  if (url.pathname.startsWith('/_next/static/') || /\.(?:css|js|woff2?|ttf|svg|png|jpg|jpeg|webp|ico)$/.test(url.pathname)) {
    event.respondWith(assetRequest(request));
  }
});

self.addEventListener('message', (event) => {
  if (event.data === 'aulia-clear') event.waitUntil(caches.delete(PAGES));
});

// Synchronisation en arrière-plan : on réveille l'application, qui rejoue sa file.
self.addEventListener('sync', (event) => {
  if (event.tag !== 'aulia-flow-sync') return;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) client.postMessage({ type: 'aulia-flow-sync' });
    })
  );
});
