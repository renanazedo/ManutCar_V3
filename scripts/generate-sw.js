const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const outputDirectory = path.resolve(__dirname, '../dist');
const serviceWorkerPath = path.join(outputDirectory, 'sw.js');
const files = [];

function collectFiles(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      collectFiles(absolutePath);
    } else if (absolutePath !== serviceWorkerPath) {
      files.push(absolutePath);
    }
  }
}

if (!fs.existsSync(path.join(outputDirectory, 'index.html'))) {
  throw new Error('Web export is missing dist/index.html; cannot generate offline precache.');
}

collectFiles(outputDirectory);
files.sort();

const hash = crypto.createHash('sha256');
for (const file of files) {
  hash.update(path.relative(outputDirectory, file));
  hash.update(fs.readFileSync(file));
}

const cacheName = `manutcar-static-${hash.digest('hex').slice(0, 16)}`;
const precacheUrls = files.map(file => `/${path.relative(outputDirectory, file).split(path.sep).join('/')}`);
const serviceWorker = `
const CACHE_NAME = ${JSON.stringify(cacheName)};
const PRECACHE_URLS = ${JSON.stringify(precacheUrls)};

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith('manutcar-static-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request))
  );
});
`;

fs.writeFileSync(serviceWorkerPath, serviceWorker.trimStart());
console.log(`Generated ${serviceWorkerPath} with ${precacheUrls.length} precached files.`);
