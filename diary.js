// ---- diary: a month that shows which days were written, the chosen day on the right.
// Each Sunday there is one piece of advice about the week before it (Sunday to Saturday), seen from the mandalart goals.
const dia = (o) => up({ dia: { ...S.dia, ...o } }), dayOf = (d) => S.dia.e[d] || { t: '' }, wrote = (d) => !!dayOf(d).t.trim();
const setD = (d, o) => dia({ e: { ...S.dia.e, [d]: { ...dayOf(d), ...o } } });
const flat1 = (t) => t.replace(/\*\*/g, '').replace(/^\s*(?:[-*]|\d+\.|#+)\s+/gm, '').replace(/^-{3,}$/gm, '').replace(/\s*\n\s*/g, ' ').trim();
const advAt = () => Object.keys(S.dia.a).map(Number).sort((a, b) => a - b), weekOf = (d) => { const [, m, a] = ymd(d - 7), [, n, b] = ymd(d - 1); return `${m}월 ${a}일 ~ ${n}월 ${b}일`; };
const openD = (d) => up({ dd: d, dv: 'day' }), openA = (d) => up({ da: d, dv: 'adv' });
const addDo = (t) => { if (!S.tasks.some((x) => x.t === t && !x.del)) say('오늘 할 일에 넣었습니다', { tasks: S.tasks.concat(newTask({ t, a: T0, b: T0 })) }); };
// ---- advice comes from Claude, which reads the week on Sunday morning and leaves its words here
// "a worry": Sunday's advice answers it too. "copy": everything needed to ask Claude right away.
const VOICE = `아래는 제 만다라트 목표와 일기입니다. 일기에 담긴 고민에 조언해 주세요.
- 나를 오래 지켜본 어른처럼 멀리 보고 말하되, 할머니나 엄마의 말투를 흉내 내지는 마세요. 담백한 존댓말로 짧게 써 주세요.
- 고민에 대한 답부터 말해 주세요. 어느 쪽이 나은지 물었다면 하나를 고르고 이유를 말해 주세요.
- 문장을 하나하나 짚지 말고 목표의 관점에서 큰 흐름을 봐 주세요. 피하고 있는 것이 보이면 솔직하게 말해 주세요.
- 마지막에 해볼 것 하나만 골라 주세요.`;
const goalText = () => ['올해 목표: ' + (cellOf('goal').t || ''), ...NINE.filter((b) => b !== 4).map((b) => { const A = NINE.filter((c) => c !== 4).map((c) => cellOf(`t-${b}-${c}`).t).filter(Boolean); return `[${cellOf('f-' + b).name || ''}] ${cellOf('f-' + b).t || ''}${A.length ? ' — ' + A.join(', ') : ''}`; })].join('\n');
const copyDay = async (d) => { const text = `${VOICE}\n\n## 만다라트\n${goalText()}\n\n## ${long(d)}요일 일기\n${dayOf(d).t.trim()}`; try { await navigator.clipboard.writeText(text); say('복사했습니다. Claude 대화에 붙여 넣으세요', {}, false); } catch { say('복사하지 못했습니다. 다시 눌러 주세요', {}, false); } };
// a dot on the menu until the newest advice has been opened
const seenAdv = () => { try { return localStorage.getItem('todo-adv') || ''; } catch { return ''; } }, newAdv = () => { const A = advAt(); return A.length > 0 && iso(A[A.length - 1]) > seenAdv(); }, sawAdv = (d) => { if (iso(d) > seenAdv()) try { localStorage.setItem('todo-adv', iso(d)); } catch {} };
const DoBtn = ({ t }) => { const on = S.tasks.some((x) => x.t === t && !x.del); return html`<button class=${'btn' + (on ? '' : ' pri')} style="width:100%;margin-top:12px" disabled=${on} onClick=${() => addDo(t)}>${on ? '할 일에 들어 있습니다' : '할 일에 넣기'}</button>`; };
const DCell = ({ d, off }) => { const w = wrote(d), e = dayOf(d), fut = d > T0, a = S.dia.a[d], [, , n] = ymd(d);
  return html`<div class=${'dc' + (w ? ' w' : '') + (off ? ' off' : '') + (fut ? ' fut' : '') + (S.dv === 'day' && S.dd === d ? ' on' : '')}><button class="dcb" disabled=${fut} aria-label=${`${long(d)}요일, ${fut ? '아직 오지 않은 날' : w ? '일기 씀' : '일기 안 씀'}`} onClick=${() => openD(d)}><span class="row" style="gap:5px"><b class=${d === T0 ? 'now' : ''}>${n}</b>${w && e.hide && html`<${Ic} i="lock" s=14 />`}${w && e.ask && !e.hide && html`<span class="dq">고민</span>`}</span>${w && html`<span class="dx">${e.hide ? '나만 보기' : flat1(e.t)}</span>`}</button>${a && html`<button class=${'dadv' + (S.dv === 'adv' && S.da === d ? ' on' : '')} aria-label=${weekOf(d) + ' 조언 보기'} onClick=${() => openA(d)}>조언</button>`}</div>`; };
const DayPane = () => { const d = S.dd, e = dayOf(d), w = wrote(d);
  return html`<div class="top dtop"><${Ib} i="left" t="전날" s=1 onClick=${() => openD(d - 1)} /><h2 class="grow" style="text-align:center;font-size:18px">${long(d)}요일</h2><${Ib} i="right" t="다음 날" s=1 disabled=${d >= T0} onClick=${() => openD(d + 1)} /></div>
    <div class="scr dscr"><${Editor} key=${'d' + d} id=${'d' + d} m=${e.t} cls="ded" ph=${d === T0 ? '있었던 일, 기분, 고민, 무엇이든 그대로 쏟아 내세요' : '이날은 쓰지 않았습니다. 지금 써도 됩니다'} save=${(t) => setD(d, { t })} sub=${() => {}} plainOnly=1 />
      ${e.adv && html`<section class="dad"><b>고민에 대한 조언</b>${(e.adv.p || []).map((x) => html`<p>${x}</p>`)}${e.adv.go && html`<div class="dgo"><small>해볼 것</small>${e.adv.go}</div><${DoBtn} t=${e.adv.go} />`}</section>`}</div>
    <div class="dft"><button class="btn" aria-pressed=${!!e.hide} title="나만 보기로 바꾸면 AI가 읽지 않습니다" onClick=${() => setD(d, { hide: !e.hide })}><${Ic} i=${e.hide ? 'lock' : 'eye'} s=18 /><span style="margin-left:6px">${e.hide ? '나만 보기' : 'AI도 읽음'}</span></button><button class=${'btn grow' + (e.ask && !e.hide ? ' on' : '')} disabled=${!w || e.hide} aria-pressed=${!!e.ask} title="표시해 두면 일요일 조언에서 답합니다" onClick=${() => setD(d, { ask: !e.ask })}>${e.ask && !e.hide ? (e.adv ? '고민 · 답 받음' : '일요일에 답합니다') : '고민 표시'}</button><button class="btn" disabled=${!w || e.hide} title="만다라트 목표와 함께 복사해서 Claude에 바로 물어봅니다" onClick=${() => copyDay(d)}>복사</button></div>`; };
const AdvPane = () => { const A = advAt(), d = S.dia.a[S.da] ? S.da : A[A.length - 1], i = A.indexOf(d), a = S.dia.a[d]; if (!a) return html`<p class="empty">일요일 아침마다 지난주 일기를 읽고 쓴 조언이 여기에 들어옵니다</p>`;
  sawAdv(d);
  return html`<div class="top dtop"><${Ib} i="left" t="이전 조언" s=1 disabled=${i < 1} onClick=${() => openA(A[i - 1])} /><h2 class="grow" style="text-align:center;font-size:18px">${weekOf(d)}</h2><${Ib} i="right" t="다음 조언" s=1 disabled=${i > A.length - 2} onClick=${() => openA(A[i + 1])} /></div>
    <div class="scr dscr"><section class="dst"><small>지금 서 있는 단계</small><h3>${a.at}</h3><p>${a.atp}</p></section>
      ${a.s.map(([h, f, p]) => html`<section class="das"><h3>${h}<small>${f}</small></h3>${p.map((x) => html`<p>${x}</p>`)}</section>`)}
      <section class="dst y"><small>이번 주에 하나만</small><h3>${a.go}</h3><${DoBtn} t=${a.go} /></section></div>`; };
const DiaTab = () => { const [y, m] = S.dm, f = mk(y, m, 1), s = f - wd(f), last = mk(y, m + 1, 1) - 1, rows = Math.ceil((last - s + 1) / 7), go = (k) => up({ dm: ymd(mk(y, m + k, 1)).slice(0, 2) }), upto = Math.min(last, T0), past = Math.max(0, upto - f + 1), n = Array.from({ length: past }, (_, i) => f + i).filter(wrote).length;
  return html`<main class="main"><div class="top"><h1>${y}년 ${m}월</h1><${Ib} i="left" t="이전 달" onClick=${() => go(-1)} /><${Ib} i="right" t="다음 달" onClick=${() => go(1)} /><span class="sub" style="margin-left:8px">${past ? html`${past}일 중 <b style="color:var(--acc)">${n}일</b> 썼습니다` : ''}</span><span class="grow"></span><button class="btn" onClick=${() => up({ dm: ymd(T0).slice(0, 2), dd: T0, dv: 'day' })}>오늘</button></div>
    <div class="dwd">${WD.map((x) => html`<span>${x}</span>`)}</div><div class="dg" style=${{ gridTemplateRows: `repeat(${rows},minmax(0,1fr))` }}>${Array.from({ length: rows * 7 }, (_, i) => html`<${DCell} key=${s + i} d=${s + i} off=${s + i < f || s + i > last} />`)}</div></main>
  <aside class="det dd"><div class="seg" style="margin-top:12px"><button class=${S.dv === 'day' ? 'on' : ''} onClick=${() => up({ dv: 'day' })}>일기</button><button class=${S.dv === 'adv' ? 'on' : ''} onClick=${() => up({ dv: 'adv' })}>조언</button></div>${S.dv === 'day' ? html`<${DayPane} />` : html`<${AdvPane} />`}</aside>`; };
