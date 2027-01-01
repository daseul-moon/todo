// ---- saving. Screen state (S) -> changed fields -> this device (IndexedDB) -> server, and back.
// R holds every row as this device knows it. dirty holds the fields the server has not confirmed yet.
const R = new Map(), seen = new Map(); let dirty = new Map(), sending = new Map(), cursor = 0, hydrated = false, uidNow = null, mail = '';
const net = { state: 'idle', err: '', at: 0 };
const KINDS_ = { task: 'tasks', list: 'lists', tag: 'tags', habit: 'habits' };
// the server may return the keys of an object in another order
const canon = (v) => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x);
const same = (a, b) => a === b || (a !== null && b !== null && typeof a === 'object' && typeof b === 'object' && canon(a) === canon(b));
const shown_ = new WeakMap(); // row -> the thing on screen made from it

// --- this device
let db = null; const idb = (mode, f) => new Promise((ok, no) => { if (!db) return ok(null); const t = db.transaction(['rows', 'meta'], mode), r = f(t.objectStore('rows'), t.objectStore('meta')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); });
const openDb = () => new Promise((ok) => { let r; try { r = indexedDB.open('todo', 1); } catch { return ok(); } r.onupgradeneeded = () => { r.result.createObjectStore('rows', { keyPath: 'id' }); r.result.createObjectStore('meta'); }; r.onsuccess = () => { db = r.result; db.onversionchange = () => db.close(); ok(); }; r.onerror = () => ok(); });
const waiting = (id) => { const a = sending.get(id), b = dirty.get(id); return a || b ? { ...(a && a.patch), ...(b && b.patch) } : null; };
const keep = (ids) => idb('readwrite', (rows, meta) => { for (const id of ids) { const r = R.get(id); if (r) rows.put({ ...r, patch: waiting(id) }); } meta.put(cursor, 'cursor'); meta.put(uidNow, 'uid'); }).catch((e) => console.warn('local save failed', e));
const wipe = () => idb('readwrite', (rows, meta) => { rows.clear(); meta.clear(); }).catch(() => {});

// --- one row <-> one thing on screen
const flat = (kind, x) => { const { id, log, ...d } = x; if (kind === 'habit') for (const k in log) if (log[k]) d['@' + k] = 1; return d; };
const thing = (r) => { const x = { id: r.id }; if (r.kind === 'habit') x.log = {}; for (const k in r.data) { if (k === '_o') continue; if (k[0] === '@') { if (r.data[k]) x.log[k.slice(1)] = 1; } else x[k] = r.data[k]; } if (r.kind === 'task') for (const k in BLANK) if (x[k] === undefined) x[k] = BLANK[k]; if (r.kind === 'task' && !Array.isArray(x.k)) x.k = []; if (r.kind === 'task' && !Array.isArray(x.subs)) x.subs = []; return x; };
const BLANK = { t: '', m: '', l: 'inbox', k: [], a: null, b: null, h: null, n: 1, rep: null, al: '', done: false, subs: [] };
const prefs = () => { const d = { sets: S.cal.sets }; for (const k in S.cfg) d['c:' + k] = S.cfg[k]; for (const k in S.cal.off) d['o:' + k] = !!S.cal.off[k]; return d; };

// places: each row carries a number; only what really moved gets a new one
const places = (A) => {
  const o = A.map((x) => { const r = R.get(x.id); return r && !r.gone && typeof r.data._o === 'number' ? r.data._o : null; });
  let fine = true; for (let i = 0, p = -Infinity; i < o.length && fine; i++) { if (o[i] === null || o[i] <= p) fine = false; p = o[i]; } if (fine) return o;
  const tail = [], back = new Array(o.length).fill(-1); // longest run already in order stays
  for (let i = 0; i < o.length; i++) { if (o[i] === null) continue; let lo = 0, hi = tail.length; while (lo < hi) { const m = (lo + hi) >> 1; if (o[tail[m]] < o[i]) lo = m + 1; else hi = m; } back[i] = lo ? tail[lo - 1] : -1; tail[lo] = i; }
  const stay = new Set(); for (let i = tail.length ? tail[tail.length - 1] : -1; i >= 0; i = back[i]) stay.add(i);
  const out = o.map((v, i) => stay.has(i) ? v : null);
  for (let i = 0; i < out.length; i++) { if (out[i] !== null) continue; let j = i; while (j < out.length && out[j] === null) j++; const n = j - i, a = i ? out[i - 1] : null, b = j < out.length ? out[j] : null, step = a === null ? 1 : b === null ? 1 : (b - a) / (n + 1), from = a === null ? (b === null ? 0 : b - n - 1) : a; if (step < 1e-7) return A.map((_, q) => q + 1); for (let q = 0; q < n; q++) out[i + q] = from + step * (q + 1); i = j - 1; }
  return out;
};
const note = (id, kind, next, gone, ids) => { const r = R.get(id), old = r ? r.data : {}, patch = {}; let n = 0; for (const k in next) if (!same(next[k], old[k])) { patch[k] = next[k] === undefined ? null : next[k]; n++; } if (!gone) for (const k in old) if (!(k in next) && old[k] !== null) { patch[k] = null; n++; } if (!n && r && r.gone === gone) return; const d = dirty.get(id); dirty.set(id, { kind, patch: { ...(d && d.patch), ...patch }, gone }); R.set(id, { id, kind, data: { ...old, ...patch }, gone }); ids.add(id); };
// compare the screen with what was last known and remember every difference
const collect = () => {
  if (!hydrated) return; const ids = new Set();
  for (const kind in KINDS_) { const A = S[KINDS_[kind]], o = places(A), here = new Set(); A.forEach((x, i) => { if (!x.id) x.id = uid(); here.add(x.id); const r = R.get(x.id); if (seen.get(x.id) === x && r && !r.gone && r.data._o === o[i]) return; note(x.id, kind, { ...flat(kind, x), _o: o[i] }, false, ids); seen.set(x.id, x); shown_.set(R.get(x.id), x); });
    const lost = []; for (const r of R.values()) if (r.kind === kind && !r.gone && !here.has(r.id)) lost.push(r.id); if (kind === 'task' && lost.length > 5) { console.error('refused to drop', lost.length, 'tasks'); rebuild(); continue; } for (const id of lost) { note(id, kind, {}, true, ids); seen.delete(id); } }
  if (prefs.a !== S.cfg || prefs.b !== S.cal.off || prefs.c !== S.cal.sets) { prefs.a = S.cfg; prefs.b = S.cal.off; prefs.c = S.cal.sets; note('pref', 'pref', prefs(), false, ids); }
  if (S.man !== prefs.m && S.man !== NOMAN) { prefs.m = S.man; const d = {}; for (const k in S.man.c) d['c:' + k] = S.man.c[k]; for (const k in S.man.p) d['p:' + k] = S.man.p[k]; note('man', 'man', d, false, ids); } // one field for each cell and month
  for (const [A, kind, pre] of [[S.dia.e, 'diary', 'd-'], [S.dia.a, 'advice', 'w-']]) for (const k in A) { const id = pre + iso(+k); if (seen.get(id) !== A[k]) { note(id, kind, { ...A[k] }, false, ids); seen.set(id, A[k]); if (R.get(id)) shown_.set(R.get(id), A[k]); } } // one row for each day
  if (ids.size) { keep(ids); if (net.state !== 'off' && net.state !== 'bad') setNet('wait'); soon(); }
};
let cTimer; const changed = () => { if (!hydrated) return; clearTimeout(cTimer); cTimer = setTimeout(() => { collect(); saveUi(); }, 250); };
const flushNow = () => { clearTimeout(cTimer); collect(); saveUi(); };

// put rows back on screen
const rebuild = () => {
  const o = {}; for (const kind in KINDS_) { const A = []; for (const r of R.values()) if (r.kind === kind && !r.gone) A.push(r); A.sort((a, b) => (a.data._o ?? 0) - (b.data._o ?? 0) || (a.id < b.id ? -1 : 1)); o[KINDS_[kind]] = A.map((r) => { let x = shown_.get(r); if (!x) { x = thing(r); shown_.set(r, x); } seen.set(r.id, x); return x; }); }
  if (!o.lists.some((l) => l.id === 'inbox')) o.lists.unshift({ id: 'inbox', n: '기본함', e: '', c: '' });
  const names = new Set(); o.tags = o.tags.filter((t) => { const k = (t.n || '').toLowerCase(); if (names.has(k)) return false; names.add(k); return true; }); // the same tag made on two devices
  const p = R.get('pref'), cfg = {}, off = {}; if (p) for (const k in p.data) { if (k.startsWith('c:') && p.data[k]) cfg[k.slice(2)] = p.data[k]; if (k.startsWith('o:')) off[k.slice(2)] = !!p.data[k]; }
  prefs.a = cfg; prefs.b = off; prefs.c = (p && p.data.sets) || S.cal.sets;
  const M = R.get('man'), man = M && !M.gone ? { c: {}, p: {} } : NOMAN, dia = { e: {}, a: {} }; if (man !== NOMAN) for (const k in M.data) if (M.data[k]) man[k[0]][k.slice(2)] = M.data[k]; prefs.m = man;
  for (const r of R.values()) { if (r.gone || r.kind !== 'diary' && r.kind !== 'advice') continue; let x = shown_.get(r); if (!x) { x = Object.fromEntries(Object.entries(r.data).filter((q) => q[1] !== null)); if (r.kind === 'diary') x.t = x.t || ''; shown_.set(r, x); } seen.set(r.id, x); dia[r.kind === 'diary' ? 'e' : 'a'][day(r.id.slice(2))] = x; }
  const v = S.view, lost = (v.startsWith('l:') && !o.lists.some((l) => l.id === v.slice(2))) || (v.startsWith('t:') && !o.tags.some((t) => t.n === v.slice(2)));
  S = { ...S, ...o, man, dia, cfg, cal: { ...S.cal, off, sets: prefs.c }, view: lost ? 'today' : v, undo: S.undo };
};
const take = (rows) => { // rows from the server; what is still unsent here wins
  flushNow(); const ids = new Set(); let moved = false;
  for (const w of rows) { cursor = Math.max(cursor, Number(w.rev)); const mine = waiting(w.id), d = dirty.get(w.id) || sending.get(w.id), r = R.get(w.id), data = { ...w.data, ...mine }, gone = d ? d.gone : w.gone; ids.add(w.id); if (r && r.gone === gone && same(sorted_(r.data), sorted_(data))) continue; R.set(w.id, { id: w.id, kind: w.kind, data, gone }); if (gone) seen.delete(w.id); moved = true; }
  keep(ids); if (moved) { rebuild(); paint(); } return moved;
};
const sorted_ = (d) => Object.keys(d).sort().filter((k) => d[k] !== null).map((k) => [k, d[k]]);

// --- server
const sb = supabase.createClient(CLOUD.url, CLOUD.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'todo-login' },
  global: { fetch: (...a) => fetch(...a).catch((e) => { if (uidNow) setNet('off'); throw e; }) } }); // the library retries quietly; say at once that the line is down
const setNet = (s, err = '') => { if (net.state === s && net.err === err) return; net.state = s; net.err = err; if (s === 'ok') net.at = Date.now(); paint(); };
let sTimer, wait = 1000, busyNet = null; const soon = (ms = 400) => { clearTimeout(sTimer); sTimer = setTimeout(sync, ms); };
const pull = async () => { for (;;) { const { data, error } = await sb.from('items').select('id,kind,data,gone,rev').gt('rev', cursor).order('rev').limit(1000); if (error) throw error; if (data.length) take(data); if (data.length < 1000) return; } };
const push = async () => {
  while (dirty.size) { sending = dirty; dirty = new Map(); const all = [...sending];
    try { for (let i = 0; i < all.length; i += 400) { const part = all.slice(i, i + 400), { error } = await sb.rpc('push_items', { changes: part.map(([id, d]) => ({ id, kind: d.kind, patch: d.patch, gone: d.gone })) }); if (error) throw error; for (const [id] of part) sending.delete(id); keep(part.map((x) => x[0])); } }
    catch (e) { for (const [id, d] of sending) { const n = dirty.get(id); dirty.set(id, n ? { kind: n.kind, patch: { ...d.patch, ...n.patch }, gone: n.gone } : d); } sending = new Map(); throw e; } sending = new Map(); }
};
const sync = () => { if (busyNet) { busyNet.again = true; return busyNet.p; } if (!uidNow) return Promise.resolve(); const job = busyNet = {}; job.p = (async () => {
  try { if (navigator.onLine === false) throw new TypeError('offline'); if (dirty.size && net.state !== 'off' && net.state !== 'bad') setNet('wait'); await pull(); seed(); if (nowPicks().some((p) => !p.made)) { ensure(); collect(); } await push(); await pull(); wait = 1000; setNet(dirty.size ? 'wait' : 'ok'); setTimeout(autoWeek, 300); }
  catch (e) { const lost = e instanceof TypeError || /fetch|network|offline|load failed/i.test(e.message || ''); if (!lost) console.error('sync', e); if (e.status === 401 || e.code === 'PGRST301' || e.code === 'PGRST303') await sb.auth.refreshSession().catch(() => {}); setNet(lost ? 'off' : 'bad', lost ? '' : e.message || String(e)); wait = Math.min(wait * 2, 60000); soon(wait); }
  finally { busyNet = null; if (job.again || dirty.size && net.state === 'ok') soon(); } })(); return job.p; };
// a brand-new account starts with the inbox and the three tags; fixed ids, so two devices cannot make them twice
const seed = () => { if (R.size) { if (!hydrated) { hydrated = true; rebuild(); paint(); } return; } hydrated = true; S.lists = [{ id: 'inbox', n: '기본함', e: '', c: '' }, { id: 'todo', n: '할 일', e: '', c: '' }]; S.tags = [{ id: 'tag-plan', n: '일정', c: '#15181E', key: 'plan' }, { id: 'tag-red', n: 'Red', c: '#C4382B', key: 'red' }, { id: 'tag-blue', n: 'Blue', c: '#8FB2F0', key: 'blue' }]; collect(); paint(); };
let live = null; const listen = () => { if (live) sb.removeChannel(live); live = sb.channel('items').on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: 'user_id=eq.' + uidNow }, () => soon(150)).subscribe((s) => { if (s === 'SUBSCRIBED') soon(0); }); };
addEventListener('online', () => { wait = 1000; soon(0); }); addEventListener('offline', () => setNet('off'));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { flushNow(); sync(); } else { newDay(); soon(0); } }); addEventListener('pagehide', flushNow);
setInterval(() => { newDay(); if (document.visibilityState === 'visible') soon(0); }, 60000);
addEventListener('beforeunload', (e) => { flushNow(); if (dirty.size && !db) e.preventDefault(); });

// --- midnight
const newDay = () => { const n = today(); if (n === T0) return; const was = T0; T0 = n; if (S.href === was) S.href = n; if (S.dd === was) { S.dd = n; S.dm = ymd(n).slice(0, 2); } if (S.mm === ymd(was)[1] && ymd(n)[0] === 2027) S.mm = ymd(n)[1]; if (S.cal.ref === was) S.cal = { ...S.cal, ref: n }; paint(); };
// --- what each device remembers for itself
const saveUi = () => { try { localStorage.setItem('todo-ui', JSON.stringify({ tab: S.tab, view: S.view, shut: S.shut, vw: S.cal.vw, tray: S.cal.tray })); } catch {} };
const loadUi = () => { try { const u = JSON.parse(localStorage.getItem('todo-ui') || '{}'); S = { ...S, tab: u.tab || 'task', view: u.view || 'today', shut: u.shut || {}, cal: { ...S.cal, vw: u.vw || 'week', tray: u.tray !== false } }; } catch {} };

// --- attached files
const FILES = new Map();
const shrink = async (f) => { if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size < 300000) return f; try { const b = await createImageBitmap(f), k = Math.min(1, 1800 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); const o = await new Promise((r) => c.toBlob(r, 'image/jpeg', .85)); return o && o.size < f.size ? o : f; } catch { return f; } };
const sendFile = async (f) => { if (f.size > 20 * 1048576) throw new Error('20MB까지만 올릴 수 있습니다'); const body = await shrink(f), ext = body !== f ? 'jpg' : (f.name.match(/\.([a-z0-9]{1,8})$/i) || [, 'bin'])[1].toLowerCase(), path = `${uidNow}/${uid()}.${ext}`, { error } = await sb.storage.from('files').upload(path, body, { contentType: body.type || 'application/octet-stream' }); if (error) throw error; FILES.set(path, Promise.resolve(URL.createObjectURL(body))); return path; };
const fileUrl = (path) => { if (!FILES.has(path)) FILES.set(path, sb.storage.from('files').download(path).then(({ data, error }) => { if (error) { FILES.delete(path); throw error; } return URL.createObjectURL(data); })); return FILES.get(path); };

// --- take everything out
const give = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); };
const iso = (n) => n === null || n === undefined ? '' : ymd(n).map((v, i) => i ? String(v).padStart(2, '0') : v).join('-');
const csvOf = (T) => '\ufeff' + [['제목', '내용', '목록', '태그', '시작일', '끝일', '시작 시간', '걸리는 시간', '반복', '알림', '완료', '완료한 날', '하위 할 일', '휴지통'], ...T.map((t) => [t.t, t.m, L(t.l).n, t.k.join(', '), iso(t.a), iso(t.b), t.h === null ? '' : hm(t.h), t.h === null ? '' : t.n + '시간', t.rep ? repName(t.rep) : '', t.al, t.done ? 'O' : '', iso(t.doneAt), t.subs.map((s) => (s.done ? '[x] ' : '[ ] ') + s.t).join('\n'), t.del ? 'O' : ''])].map((r) => r.map((v) => { v = String(v ?? ''); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n');
const exportCsv = () => give(`할일_${iso(T0)}.csv`, csvOf(S.tasks), 'text/csv'), exportAll = () => { flushNow(); give(`할일_전체백업_${iso(T0)}.json`, JSON.stringify({ app: 'todo', version: 1, at: new Date().toISOString(), rows: [...R.values()] }, null, 1), 'application/json'); };
