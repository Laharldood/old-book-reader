// Network-first: always fresh when online (so updates arrive), cached copy when offline.
const CACHE = 'oldbook-v3'
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/manuscript.css',
  'js/app.js', 'js/library.js', 'js/reader.js', 'js/annotate.js', 'js/store.js',
  'js/words.js', 'js/meta.js', 'js/book-style.js',
  'fonts/AtkinsonHyperlegible-Regular.woff2', 'fonts/AtkinsonHyperlegible-Italic.woff2', 'fonts/AtkinsonHyperlegible-Bold.woff2', 'fonts/AtkinsonHyperlegible-BoldItalic.woff2',
  'fonts/Lexend-Regular.woff2', 'fonts/Lexend-Bold.woff2',
  'fonts/OpenDyslexic-Regular.woff2', 'fonts/OpenDyslexic-Italic.woff2', 'fonts/OpenDyslexic-Bold.woff2', 'fonts/OpenDyslexic-BoldItalic.woff2', 'fonts/UnifrakturMaguntia-Book.ttf',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'vendor/foliate-js/view.js', 'vendor/foliate-js/epub.js', 'vendor/foliate-js/epubcfi.js',
  'vendor/foliate-js/paginator.js', 'vendor/foliate-js/overlayer.js', 'vendor/foliate-js/progress.js',
  'vendor/foliate-js/text-walker.js', 'vendor/foliate-js/fixed-layout.js', 'vendor/foliate-js/vendor/zip.js',
]

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('oldbook-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()))
})

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  // 'no-cache' revalidates with the server (cheap 304s), so the browser's HTTP
  // cache can't hand back an old file after an update.
  e.respondWith(fetch(e.request, { cache: 'no-cache' })
    .then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)) }
      return res
    })
    .catch(() => caches.match(e.request, { ignoreSearch: true })))
})
