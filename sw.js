// Keeps Luma's window on this device, so that it opens without internet. The models are kept by the engine itself (engine/worker.js).
const shell = 'luma-3.3.0-f37dd5df31', files = ["./","LICENSE.txt","engine-worker.js","fonts.css","fonts/assistant-hebrew.woff2","fonts/assistant-latin.woff2","fonts/frank-ruhl-libre-hebrew.woff2","fonts/frank-ruhl-libre-latin.woff2","fonts/heebo-hebrew.woff2","fonts/heebo-latin.woff2","fonts/plex-hebrew-400.woff2","fonts/plex-hebrew-500.woff2","fonts/plex-hebrew-600.woff2","fonts/plex-hebrew-700.woff2","fonts/plex-latin-400.woff2","fonts/plex-latin-500.woff2","fonts/plex-latin-600.woff2","fonts/plex-latin-700.woff2","fonts/rubik-hebrew.woff2","fonts/rubik-latin.woff2","fonts/secular-one-hebrew.woff2","fonts/secular-one-latin.woff2","home.css","home.js","icon-180.png","icon-192.png","icon-512.png","icon-full.png","icon.png","manifest.webmanifest","mark.svg","notices.txt","ort-wasm-simd-threaded.mjs","ort-wasm-simd-threaded.wasm","page.css","page.js","pcm-worklet.js","titles.css"]
addEventListener('install', event => {
  event.waitUntil(caches.open(shell).then(store => store.addAll(files.map(name => new Request(name, { cache:'reload' })))).then(() => skipWaiting()))
})
addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names.filter(name => /^luma-\d/.test(name) && name !== shell).map(name => caches.delete(name)))).then(() => clients.claim()))
})
addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== location.origin || /\/(models|ktuviti)\/|\/(mac|ktuviti)\.html$/.test(url.pathname)) return // the download page always comes from the internet
  event.respondWith((async () => (await (await caches.open(shell)).match(event.request.mode === 'navigate' && !url.pathname.endsWith('.html') ? './' : event.request, { ignoreSearch:true })) ?? fetch(event.request))())
})
