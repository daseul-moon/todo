// ---- sign-in page and the settings window
const Gate = () => { const [e, setE] = useState(''), [p, setP] = useState(''), [err, setErr] = useState(''), [go, setGo] = useState(false);
  const send = async (v) => { v.preventDefault(); if (go) return; setGo(true); setErr(''); const { data, error } = await sb.auth.signInWithPassword({ email: e.trim(), password: p }); setGo(false); if (error) { setErr(/invalid/i.test(error.message) ? '이메일이나 비밀번호가 맞지 않습니다' : /fetch|network/i.test(error.message) ? '인터넷 연결을 확인해 주세요' : '로그인하지 못했습니다. 잠시 뒤 다시 해 주세요'); return; } enterAs(data.session); };
  return html`<form class="gate" onSubmit=${send}><img src="icon-192.png" width="56" height="56" alt="" /><h1>할 일</h1><p class="sub">한 번 로그인하면 이 기기에서는 계속 열려 있습니다</p>
    <label>이메일<input class="inp" type="email" name="email" autocomplete="username" required value=${e} onInput=${(v) => setE(v.target.value)} /></label><label>비밀번호<input class="inp" type="password" name="password" autocomplete="current-password" required value=${p} onInput=${(v) => setP(v.target.value)} /></label>
    <p class="gerr" role="alert">${err}</p><button class="btn pri" disabled=${go}>${go ? '로그인하는 중' : '로그인'}</button></form>`; };
const netText = () => ({ ok: '모두 저장됨', wait: '저장하는 중', off: dirty.size ? `인터넷이 끊김. 이 기기에 ${dirty.size}개 보관 중` : '인터넷이 끊김. 이 기기에서 보는 중', bad: '저장하지 못함. 다시 시도하는 중', idle: '불러오는 중' }[net.state]);
const SetPop = () => { const shut = () => up({ setm: null }), M = ({ i, n, go }) => html`<button class="mi" onClick=${() => { shut(); go(); }}><${Ic} i=${i} s=19 />${n}</button>`;
  const out = async () => { flushNow(); await sync(); if (dirty.size && !confirm(`아직 서버에 저장하지 못한 내용이 ${dirty.size}개 있습니다. 지금 로그아웃하면 사라집니다. 로그아웃할까요?`)) return; await pushOff(); await sb.auth.signOut({ scope: 'local' }).catch(() => {}); leave(); };
  return html`<${Back} go=${shut} /><div class="pop" role="dialog" aria-label="설정" style=${{ left: '60px', bottom: '12px', width: '300px', padding: '8px 0' }}><div style="padding:8px 16px 10px;border-bottom:1px solid var(--line);margin-bottom:6px"><div class="nm" style="font-weight:600">${mail}</div><div class="sub" style="font-size:13px;margin-top:2px"><span class=${'nd n-' + net.state}></span>${netText()}</div>${net.state === 'bad' && html`<div style="font-size:12px;color:var(--red);margin-top:4px;user-select:text">${net.err}</div>`}</div>
    <${PushSet} /><div style="border-top:1px solid var(--line);margin:6px 0"></div><${M} i="rep" n="지금 맞추기" go=${() => { flushNow(); soon(0); }} /><${M} i="listv" n="할 일을 엑셀 파일로 받기" go=${exportCsv} /><${M} i="inbox" n="전체 백업 파일 받기" go=${exportAll} /><div style="border-top:1px solid var(--line);margin:6px 0"></div><${M} i="x" n="로그아웃" go=${out} /></div>`; };

// only the first drawing clears the page; clearing again would throw away scroll positions
let gate = false, drawn = false; const firstDraw = () => { if (!drawn) root.textContent = ''; drawn = true; };
const enterAs = async (s) => { const u = s.user.id; if (uidNow && uidNow !== u) { await wipe(); R.clear(); seen.clear(); dirty = new Map(); cursor = 0; hydrated = false; } uidNow = u; mail = s.user.email || ''; gate = false; try { localStorage.setItem('todo-mail', mail); } catch {} firstDraw(); paint.reset(); paint(); await sync(); listen(); pushCheck(); };
const leave = async () => { if (live) sb.removeChannel(live); live = null; await wipe(); R.clear(); seen.clear(); dirty = new Map(); sending = new Map(); cursor = 0; hydrated = false; uidNow = null; net.state = 'idle'; S = init(); gate = true; paint(); };
const boot = async () => {
  await openDb(); loadUi(); const token = localStorage.getItem('todo-login'); let rows = null;
  if (token) { [rows] = [await idb('readonly', (r) => r.getAll()).catch(() => null)]; cursor = (await idb('readonly', (_, m) => m.get('cursor')).catch(() => 0)) || 0; uidNow = (await idb('readonly', (_, m) => m.get('uid')).catch(() => null)) || null; mail = localStorage.getItem('todo-mail') || ''; }
  if (rows && rows.length && uidNow) { for (const { patch, ...r } of rows) { R.set(r.id, r); if (patch) dirty.set(r.id, { kind: r.kind, patch, gone: r.gone }); } rebuild(); hydrated = true; firstDraw(); paint(); } else cursor = 0;
  const { data, error } = await sb.auth.getSession(); if (data && data.session) return enterAs(data.session);
  if (hydrated && localStorage.getItem('todo-login')) { setNet('off'); return; } // no connection: keep working from this device
  gate = true; firstDraw(); paint();
};
sb.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_OUT' && uidNow && !gate) { gate = true; paint(); } if (s && !uidNow && hydrated) setTimeout(() => enterAs(s), 0); if (ev === 'TOKEN_REFRESHED') soon(0); });
