// dates are whole days counted from 1970-01-01
const day = (iso) => Math.round(Date.parse(iso + 'T00:00:00Z') / 864e5);
const today = () => { const d = new Date(); return mk(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const ymd = (n) => { const d = new Date(n * 864e5); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };
const wd = (n) => (((n + 4) % 7) + 7) % 7;
const mk = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 864e5);
const long = (n) => { const [, m, d] = ymd(n); return `${m}월 ${d}일 ${WD[wd(n)]}`; };
const hm = (v) => Math.floor(v) + ':' + String(Math.round((v % 1) * 60)).padStart(2, '0');
let T0 = today();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'abcdefghijklmnopqrstuvwxyz012345'[b & 31]).join('');

const GOOGLE = []; // filled from Google Calendar later

// the three main tags keep their role (board columns, the filter) under any name
const tagBy = (key) => (S.tags.find((t) => t.key === key) || {}).n;
const NOMAN = { c: Object.fromEntries(['가치관', '관계', '일', '재테크', '', '건강', '미뤘던 도전', '새로운 도전', '자기관리'].map((n, i) => ['f-' + i, { name: n }]).filter((x) => x[1].name)), p: {} };
const init = () => ({ tab: 'task', view: 'today', sel: null, tasks: [], lists: [{ id: 'inbox', n: '기본함', e: '', c: '' }], tags: [], setm: null, lots: {}, cfg: {}, hold: {}, shut: {}, text: '', col: null, colText: '', subText: '', drag: null, over: null, ldrag: null, lover: null,
  ctx: null, slash: null, sg: null, pk: null, habits: [], man: NOMAN, dia: { e: {}, a: {} }, dm: ymd(T0).slice(0, 2), dd: T0, dv: 'day', da: null, pg: null, dr: false, qa: null, qt: '', find: null, ms: 0, mf: null, mshow: false, calm: null, pn: null, wd: {}, mm: ymd(T0)[0] > 2027 ? 12 : ymd(T0)[0] < 2027 ? 1 : ymd(T0)[1], msel: null, mhov: null, hsel: null, href: T0, hctx: null, hdlg: null, hdrag: null, hov: null, lctx: null, tctx: null, tdlg: null, menu: null, date: null, dlg: null, toast: null, undo: null,
  cal: { vw: 'week', ref: T0, tray: true, set: false, sets: { done: true, sub: true, rep: true, wk: true }, off: {}, pop: null, more: null, draft: null, pick: null, act: null, ghost: null, make: null } });
let S = init();
const up = (o) => { S = { ...S, ...o }; paint(); changed(); };
const cal = (o) => up({ cal: { ...S.cal, ...o } });

// ---- rules
const L = (id) => S.lists.find((x) => x.id === id) || S.lists[0];
const over = (t) => !t.done && t.b !== null && t.b < T0;
const group = (t) => t.a === null ? 3 : t.b < T0 ? 0 : t.a <= T0 ? 1 : 2;
const when = (t) => {
  if (t.a === null) return '';
  const [y, m, d] = ymd(t.a), far = y !== ymd(T0)[0] && Math.abs(t.a - T0) > 90 ? y + '. ' : '', h = t.h === null || t.h === undefined ? '' : hm(t.h);
  if (t.b > t.a) { const [, m2, d2] = ymd(t.b); return `${far}${m}월 ${d}–${m2 === m ? '' : m2 + '월 '}${d2}일`; }
  if (t.a === T0) return h || '오늘';
  return ({ [T0 + 1]: '내일', [T0 - 1]: '어제' }[t.a] || `${far}${m}월 ${d}일`) + (h ? ' ' + h : '');
};
const whenLong = (t) => t.a === null ? '날짜 정하기' : t.b > t.a ? `${long(t.a)} – ${long(t.b)}` : long(t.a) + (t.h === null || t.h === undefined ? '' : ` ${hm(t.h)} – ${hm(t.h + t.n)}`);
const tone = (t) => t.done ? '' : over(t) ? 'r' : t.a !== null && t.a <= T0 ? 'b' : '';
const hits = (r, a, d) => d > a && (r.ty === 'day' || (r.ty === 'wd' && wd(d) > 0 && wd(d) < 6) || (r.ty === 'week' && (d - a) % 7 === 0) || (r.ty === 'month' && ymd(d)[2] === Math.min(r.md || ymd(a)[2], ymd(mk(ymd(d)[0], ymd(d)[1] + 1, 1) - 1)[2])) || (r.ty === 'days' && r.ds.includes(wd(d))));
const nextDay = (t) => { for (let d = Math.max(t.a + 1, T0); d < T0 + 800 || d < t.a + 800; d++) if (hits(t.rep, t.a, d)) return d; return null; };
const repName = (r) => !r ? '안 함' : { day: '매일', wd: '평일마다', week: '매주', month: '매월', days: '매주 ' + (r.ds || []).map((d) => WD[d]).join('·') }[r.ty];

// a task that gains a day or an hour also gains the usual alarm; one that loses its hour drops an alarm counted from it
const usualAl = (h) => (h === null || h === undefined ? S.cal.sets.al0 : S.cal.sets.al) ?? (h === null || h === undefined ? '' : '10분 전');
const gain = (t, o) => { if ('al' in o || L(t.l).note) return o; const a = 'a' in o ? o.a : t.a, h = 'h' in o ? o.h : t.h, had = t.h !== null && t.h !== undefined, has = h !== null && h !== undefined; if (a === null) return t.al ? { ...o, al: '' } : o; if (!t.al && (t.a === null || (!had && has))) return { ...o, al: usualAl(h) }; if (had && !has && t.al && !/9:00/.test(t.al)) return { ...o, al: usualAl(null) }; return o; };
const setT = (id, o) => up({ tasks: S.tasks.map((t) => t.id === id ? { ...t, ...gain(t, o), ...(o.a !== undefined && !o.rep && t.rep && t.rep.md ? { rep: 'rep' in o ? o.rep : { ...t.rep, md: undefined } } : {}) } : t) });
let toastTimer; const say = (text, o = {}, undo = true) => { clearTimeout(toastTimer); const keep = undo ? ['tasks', 'lists', 'tags', 'habits'].map((k) => [k, S[k], o[k] || S[k]]).concat(o.man ? [['man', S.man, o.man]] : []) : null; up({ ...o, toast: text, undo: keep }); toastTimer = setTimeout(() => up({ toast: null, undo: null }), 5000); };
// puts back only what that action changed, so later changes (also from another device) stay
const undo = () => { clearTimeout(toastTimer); const o = {}; for (const [k, B, A] of S.undo || []) { if (A === B) continue; if (k === 'man') { o.man = B; continue; } const b = new Map(B.map((x) => [x.id, x])), a = new Map(A.map((x) => [x.id, x])); const now = S[k].filter((x) => !(a.has(x.id) && !b.has(x.id))).map((x) => b.has(x.id) && a.get(x.id) !== b.get(x.id) ? b.get(x.id) : x), have = new Set(now.map((x) => x.id)); B.forEach((x, i) => { if (!a.has(x.id) && !have.has(x.id)) now.splice(Math.min(i, now.length), 0, x); }); o[k] = now; } up({ ...o, hold: {}, toast: null, undo: null }); };
const tick = (id) => {
  const t = S.tasks.find((x) => x.id === id); if (!t) return;
  if (t.done) { setT(id, { done: false, doneAt: null }); return; }
  if (t.rep && t.a !== null) { const d = nextDay(t), w = t.b - t.a; if (d !== null) { say(`완료했습니다. 다음은 ${long(d)}`, { tasks: S.tasks.map((x) => x.id === id ? { ...x, a: d, b: d + w, ...(t.rep.ty === 'month' ? { rep: { ...t.rep, md: t.rep.md || ymd(t.a)[2] } } : {}), subs: x.subs.map((s) => ({ ...s, done: false })) } : x).concat({ ...t, id: uid(), rep: null, done: true, doneAt: T0 }) }); return; } }
  say('완료했습니다', { tasks: S.tasks.map((x) => x.id === id ? { ...x, done: true, doneAt: T0 } : x), hold: { ...S.hold, [id]: 1 } });
  setTimeout(() => { const h = { ...S.hold }; delete h[id]; up({ hold: h }); }, 900);
};
const removeT = (id) => say('휴지통으로 옮겼습니다', { tasks: S.tasks.map((t) => t.id === id ? { ...t, del: true } : t), sel: S.sel === id ? null : S.sel, cal: { ...S.cal, pop: null } });
// calendar items can be sub-tasks ("task#sub") or later turns of a repeating task ("task@day")
const baseId = (id) => id.split('@')[0];
const getIt = (id) => { const [t, s] = baseId(id).split('#'), x = S.tasks.find((y) => y.id === t); if (!x) return null; if (!s) return x; const u = x.subs.find((y) => y.id === s); return u && { m: '', rep: null, al: '', k: [], n: 1, h: null, ...u, a: u.a ?? null, b: u.a ?? null, id: baseId(id), l: x.l, sub: x.t }; };
const setIt = (id, o) => { const [t, s] = baseId(id).split('#'); if (!s) return setT(t, o); const x = S.tasks.find((y) => y.id === t); setT(t, { subs: x.subs.map((y) => y.id === s ? { ...y, ...o } : y) }); };
const tickIt = (id) => id.includes('#') ? setIt(id, { done: !getIt(id).done }) : tick(baseId(id));

// a date without a year is this year's, or next year's when it passed more than two months ago
const soonest = (m, d) => { const y = ymd(T0)[0], n = mk(y, m, d); return n < T0 - 60 ? mk(y + 1, m, d) : n; };
// "내일 3시 거래처 통화 #일정" -> title, day, time, tags
const parse = (text) => {
  let s = ' ' + text + ' ', a = null, b = null, h = null; const k = [], on = []; let kind = '';
  // what was understood is blanked out, not removed, so its place in the text can be marked
  const cut = (re, f) => { const m = s.match(re); if (m) { s = s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index + m[0].length); on.push({ a: m.index + m[0].search(/\S/) - 1, b: m.index + m[0].length - 1, kind }); const r = f(m); if (kind === '#') on[on.length - 1].n = r; } return !!m; };
  // known names first, longest first, so that names with spaces work
  const named = (c, A, f) => { for (const x of A.slice().sort((p, q) => q.n.length - p.n.length)) while (cut(new RegExp('\\s' + c + x.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=\\s)', 'i'), () => f(x))); };
  let l = null; kind = '~'; named('~', S.lists.filter((x) => !x.folder), (x) => { l = x.id; }); kind = '#'; named('#', S.tags, (x) => { k.push(x.n); return x.n; }); while (cut(/\s#([^\s#]+)/, (m) => { k.push(m[1]); return m[1]; })); kind = 'd';
  // a span: "1월 1일~1월 2일", "1/3-1/5", "오늘부터 금요일까지", "1월 3일~5일"
  const D = '(오늘|내일|모레|(?:다음 ?주 ?)?[월화수목금토일]요일|\\d{1,2}월 ?\\d{1,2}일|\\d{1,2}\\/\\d{1,2})', md = (x) => { const m = x.match(/^(\d{1,2})(?:월 ?|\/)(\d{1,2})일?$/); return m && [+m[1], +m[2]]; }, rel = (x, from) => x === '오늘' ? T0 : x === '내일' ? T0 + 1 : x === '모레' ? T0 + 2 : (() => { const w = WD.indexOf(x.slice(-3)[0]); return /^다음/.test(x) ? T0 - wd(T0) + 7 + w : from + (w - wd(from) + 7) % 7; })();
  const span = s.match(new RegExp('\\s' + D + ' ?(?:~|-|–|—|부터) ?' + D.replace('\\d{1,2}일|', '\\d{1,2}일|\\d{1,2}일|') + '(?:까지)?(?:에)?(?=\\s)'));
  if (span) { const [, x, y] = span, p = md(x), q = md(y), only = y.match(/^(\d{1,2})일$/); let u, v; if (q) { v = soonest(...q); if (p) { const Y = ymd(v)[0]; u = mk(Y, ...p); if (u > v) u = mk(Y - 1, ...p); } else { u = rel(x, T0); if (v < u) v = mk(ymd(v)[0] + 1, ...q); } } else { u = p ? soonest(...p) : rel(x, T0); if (only) { const [Y, M] = ymd(u); v = mk(Y, M, +only[1]); if (v < u) v = mk(Y, M + 1, +only[1]); } else v = rel(y, u); }
    if (v > u && v - u < 367) cut(new RegExp(span[0].replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&')), () => { a = u; b = v; }); }
  if (b === null) cut(/\s(오늘|내일|모레)(까지|에)?(?=\s)/, (m) => { a = T0 + { 오늘: 0, 내일: 1, 모레: 2 }[m[1]]; }) || cut(/\s(다음 ?주 ?)?([월화수목금토일])요일(까지|에)?(?=\s)/, (m) => { const w = WD.indexOf(m[2]); a = m[1] ? T0 - wd(T0) + 7 + w : T0 + ((w - wd(T0) + 7) % 7 || 7); })
    || cut(/\s(\d{1,2})월 ?(\d{1,2})일(까지|에)?(?=\s)/, (m) => { a = soonest(+m[1], +m[2]); }) || cut(/\s(\d{1,2})\/(\d{1,2})(까지|에)?(?=\s)/, (m) => { a = soonest(+m[1], +m[2]); });
  if (b === null) cut(/\s(오전|오후|아침|저녁|밤)? ?(\d{1,2})시( ?반| ?(\d{1,2})분)?(에)?(?=\s)/, (m) => { h = +m[2] + (m[3] ? (m[4] ? m[4] / 60 : .5) : 0); if (/오후|저녁|밤/.test(m[1] || '') ? h < 12 : !m[1] && h < 8) h += 12; }) || cut(/\s(\d{1,2}):(\d{2})(에)?(?=\s)/, (m) => { h = +m[1] + m[2] / 60; });
  if (h !== null && (h >= 24 || h < 0)) h = null; if (h !== null && a === null) a = T0;
  return { t: s.replace(/\s+/g, ' ').trim(), a, b: b ?? a, h, k, l, on: on.sort((p, q) => p.a - q.a) };
};
const newTask = (o) => ({ id: uid(), t: '', m: '', l: 'inbox', k: [], a: null, b: null, h: null, n: 1, rep: null, al: '', done: false, subs: [], ...(o.a !== null && o.a !== undefined ? { al: usualAl(o.h) } : {}), ...o });
const learnTags = (ks) => S.tags.concat([...new Set(ks)].filter((k) => !S.tags.some((t) => t.n === k)).map((n) => ({ id: uid(), n, c: '' })));
