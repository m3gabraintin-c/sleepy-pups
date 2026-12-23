// Keeps a copy of the app on the phone, so it opens at once and works with no signal.
// The copy is shown first and checked for updates after the page has loaded.
// Add new app files to APP, or they only work online.
const CACHE = 'sleepy-pups-1';
const APP = [
  './', 'style.css', 'manifest.json', 'icon.png',
  'js/app.js', 'js/badges.js', 'js/calendar.js', 'js/config.js', 'js/db.js', 'js/dom.js', 'js/dreams.js', 'js/drift.js', 'js/keep.js',
  'js/patterns.js', 'js/postcards.js', 'js/progress.js',
  'js/pups3d.js', 'js/reminder.js', 'js/room.js', 'js/sky.js', 'js/sleep.js', 'js/sounds.js', 'js/state.js', 'js/synth.js', 'js/sync.js', 'js/theme.js', 'js/tonight.js', 'js/wardrobe.js',
  'art/biscuit.svg', 'art/plum.svg', 'art/wardrobe.svg', 'art/moods.svg', 'art/jar.svg', 'art/dreams.svg',
];
// Versioned or slow-changing files from elsewhere. Keep the three.js version in step with index.html.
const THREE = 'https://cdn.jsdelivr.net/npm/three@0.188.0/build/';
const OUTSIDE = [`${THREE}three.module.min.js`, `${THREE}three.core.min.js`,
  'https://fonts.googleapis.com/css2?family=Nunito:wght@500;700;800&display=swap'];
const OUTSIDE_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

async function get(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(APP.map(async (path) => cache.put(path, await get(path, { cache: 'reload' }))));
    // A miss here shouldn't stop the install: these get another chance when the page asks for them.
    await Promise.all(OUTSIDE.map((url) => get(url).then((response) => cache.put(url, response)).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Other pages on this address have their own caches, so only clear old ones of ours.
    const old = (await caches.keys()).filter((name) => name.startsWith('sleepy-pups-') && name !== CACHE);
    await Promise.all(old.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  let key = request.url;
  if (request.url.startsWith(self.registration.scope)) {
    const path = request.url.slice(self.registration.scope.length).split(/[?#]/)[0];
    key = path === '' || path === 'index.html' ? './' : path;
    if (!APP.includes(key)) return; // test.html and the like come from the network as usual
  } else if (!OUTSIDE_HOSTS.includes(url.hostname)) return; // the shared jar is never cached
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(key, { ignoreVary: true });
    if (kept) return kept;
    const response = await fetch(request);
    if (response.ok) event.waitUntil(cache.put(key, response.clone()));
    return response;
  })());
});

const same = async (a, b) => {
  const [x, y] = await Promise.all([a, b].map(async (r) => new Uint8Array(await r.clone().arrayBuffer())));
  return x.length === y.length && x.every((byte, i) => byte === y[i]);
};

// Fetch the whole app again, and swap it in only if every file arrived, so versions never mix.
async function refresh() {
  const cache = await caches.open(CACHE);
  const fresh = await Promise.all(APP.map(async (path) => [path, await get(path, { cache: 'no-cache' })]));
  let updated = false;
  for (const [path, response] of fresh) {
    const kept = await cache.match(path, { ignoreVary: true });
    if (!kept || !await same(kept, response)) updated = true;
  }
  if (updated) await Promise.all(fresh.map(([path, response]) => cache.put(path, response)));
  return updated;
}

self.addEventListener('message', (event) => {
  if (event.data !== 'refresh') return;
  event.waitUntil(refresh().then((updated) => updated && event.source.postMessage('updated')).catch(() => {}));
});
