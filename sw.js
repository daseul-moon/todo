// the newest files when online, the kept copy when not
const C = 'todo-10', FILES = ['./', 'index.html', 'style.css', 'phone.css', 'supabase.js', 'preact-htm.js', 'config.js', 'data.js', 'parts.js', 'editor.js', 'tasks.js', 'calendar.js', 'habits.js', 'mandal.js', 'diary.js', 'phone.js', 'sync.js', 'account.js', 'notify.js', 'app.js', 'emoji.json', 'twemoji.woff2', 'icon-192.png', 'manifest.webmanifest'];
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
// notifications: t title, b text, g one per alarm, r what to open
self.addEventListener('push', (e) => { let d = {}; try { d = e.data.json(); } catch {} e.waitUntil(self.registration.showNotification(d.t || '할 일', { body: d.b || '', tag: d.g || undefined, icon: 'icon-192.png', badge: 'icon-192.png', lang: 'ko', data: { r: d.r || '' } })); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); const r = (e.notification.data || {}).r || ''; e.waitUntil((async () => { const A = await clients.matchAll({ type: 'window', includeUncontrolled: true }), c = A.find((x) => x.url.startsWith(self.registration.scope)); if (c) { await c.focus().catch(() => {}); if (r) c.postMessage({ open: r }); return; } await clients.openWindow('./' + (r ? '?open=' + encodeURIComponent(r) : '')); })()); });
