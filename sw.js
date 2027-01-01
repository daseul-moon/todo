// the newest files when online, the kept copy when not
const C = 'todo-5', FILES = ['./', 'index.html', 'style.css', 'phone.css', 'supabase.js', 'preact-htm.js', 'config.js', 'data.js', 'parts.js', 'editor.js', 'tasks.js', 'calendar.js', 'habits.js', 'mandal.js', 'diary.js', 'phone.js', 'sync.js', 'account.js', 'app.js', 'emoji.json', 'twemoji.woff2', 'icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('todo-') && x !== C).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), font = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !font)) return; // the database is never cached here
  e.respondWith((async () => {
    const c = await caches.open(C), kept = await c.match(e.request, { ignoreSearch: !font });
    if (font && kept) return kept;
    const net = fetch(e.request, font ? {} : { cache: 'no-cache' }).then((r) => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; });
    if (!kept) return net;
    return Promise.race([net.catch(() => kept), new Promise((r) => setTimeout(() => r(kept), 2500))]);
  })());
});
