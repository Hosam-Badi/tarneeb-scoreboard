/* يحفظ ملفات التطبيق في الهاتف ليفتح بدون إنترنت.
   عند كل إصدار جديد غيّر VERSION هنا ورقم ?v= في index.html معًا. */
const VERSION = '5.0';
const CACHE = `tarneeb-${VERSION}`;
const HOME = new URL('./', self.location).href;
const FILES = [
  './',
  `css/style.css?v=${VERSION}`,
  `js/rules.js?v=${VERSION}`,
  `js/log.js?v=${VERSION}`,
  `js/share.js?v=${VERSION}`,
  `js/app.js?v=${VERSION}`,
  'fonts/baloo-bhaijaan-2-arabic-wght-normal.woff2',
  'fonts/baloo-bhaijaan-2-latin-wght-normal.woff2',
  'img/logo.svg',
  'img/logo-on-red.svg',
  'img/word-on-red.svg',
  'img/favicon.png',
  'leaves.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('tarneeb-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** الصفحة نفسها: أحدث نسخة من الإنترنت، أو المحفوظة إذا انقطع أو تأخر أكثر من 3 ثوانٍ. */
async function openPage(url) {
  const network = fetch(url, { cache: 'no-cache', credentials: 'same-origin' });
  const late = new Promise((resolve) => { setTimeout(resolve, 3000); });
  try {
    const response = await Promise.race([network, late]);
    if (response && response.ok) return response;
  } catch { /* لا يوجد إنترنت */ }
  return (await caches.match(HOME)) || network;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    const page = url.origin + url.pathname;
    if (page === HOME || page === `${HOME}index.html`) event.respondWith(openPage(request.url));
    return;
  }
  event.respondWith(caches.match(request).then((saved) => saved || fetch(request)));
});
