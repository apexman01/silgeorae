// 아파트PT — 공통 함수
// 자료(data/)는 자동 갱신(.github/workflows/beta.yml)이 이 폴더에 직접 만든다. 구별 원자료만 ../data/에서 읽음.
const G = (() => {
  const D = "data/x/";
  const cache = {};
  const get = f => cache[f] || (cache[f] = fetch(D + f, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(f); return r.json(); }));
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // 만원 → "12.5억" (1억 미만은 "9,500만")
  const eok = man => man == null ? "-" : man < 10000 ? man.toLocaleString() + "만" : (Math.round(man / 1000) / 10).toString().replace(/\.0$/, "") + "억";
  const ym = v => { const s = String(v); return s.slice(2, 4) + "." + s.slice(4, 6); };
  const ymd = v => { const s = String(v); return s.slice(2, 4) + "." + s.slice(4, 6) + "." + s.slice(6, 8); };
  const pct = (v, d = 1) => v == null ? "-" : (v > 0 ? "+" : "") + v.toFixed(d) + "%";
  const qs = () => Object.fromEntries(new URLSearchParams(location.search));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };

  // 아이콘(선 아이콘, currentColor)
  const I = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-7 8 7v8.5a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M3.5 5.5C5.5 4.3 8.5 4.3 12 6v13c-3.5-1.7-6.5-1.7-8.5-.5zM20.5 5.5C18.5 4.3 15.5 4.3 12 6v13c3.5-1.7 6.5-1.7 8.5-.5z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
    starF: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 9.5h18M16 14h2"/><path d="M6 6l9-2.5 1 2.5"/></svg>',
    building: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M4 20.5V8l6-3.5v16M10 20.5V3.5l10 4v13M2.5 20.5h19"/><path d="M13 9h1.5M16.5 9H18M13 12.5h1.5M16.5 12.5H18M13 16h1.5M16.5 16H18M6.5 11h1M6.5 14.5h1"/></svg>',
    map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 20.5h17M6 16.5l4-5 3.5 3 5-7"/></svg>',
    calc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8 7h8M8.5 12h1M11.5 12h1M14.5 12h1M8.5 15.5h1M11.5 15.5h1M14.5 15.5h1"/></svg>',
    cmp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5v17M8 20.5h8M5 6.5h14M5 6.5l-2.5 7a2.8 2.8 0 0 0 5 0zM19 6.5l-2.5 7a2.8 2.8 0 0 0 5 0z"/></svg>',
    ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 16L16.5 7.5M9 7h8v8"/></svg>',
    zone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
    guide: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><circle cx="12" cy="8" r="3.5"/><path d="M5 20.5c.8-3.8 3.6-6 7-6s6.2 2.2 7 6"/></svg>',
  };

  // 테마: 기본 다크. <head>의 한 줄 스크립트가 그리기 전에 먼저 적용
  const TK = "gongryak_theme";
  function setTheme(t) { document.documentElement.dataset.theme = t; store.set(TK, t); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === "light" ? "#f4f2eb" : "#181b1a"; const b = $("thBtn"); if (b) { b.innerHTML = t === "light" ? I.moon : I.sun; b.setAttribute("aria-label", t === "light" ? "어두운 화면으로" : "밝은 화면으로"); } }

  // 머리줄 + 아래 탭바
  // embed=1: 지도 위 팝업(iframe) 안에서 열린 화면 — 머리줄·탭바 없이 본문만. 다른 화면으로 가는 링크는 바깥(지도 화면)에서 열림
  const EMB = new URLSearchParams(location.search).has("embed");
  function shell(tab, o = {}) {
    if (EMB) {
      document.body.classList.add("embed");
      const tt = document.createElement("div"); tt.className = "toast"; tt.id = "toast"; tt.setAttribute("role", "status"); document.body.append(tt);
      document.addEventListener("click", e => {
        const a = e.target.closest("a[href]"); if (!a || a.target === "_blank") return;
        const h = a.getAttribute("href"); if (h.startsWith("#")) return;
        e.preventDefault();
        if (h.startsWith("apt.html")) location.replace(h + (h.includes("?") ? "&" : "?") + "embed=1");
        else window.top.location.href = new URL(h, location.href).href;
      });
      return;
    }
    const head = document.createElement("header");
    head.className = "top";
    head.innerHTML = `<div class="wrap">${o.back ? `<a class="ib" href="${esc(o.back)}" aria-label="뒤로" onclick="if(history.length>1&&document.referrer.indexOf(location.host)>-1){history.back();return false}">${I.back}</a>` : ""}<a class="brand" href="index.html">아파트PT<small id="basis"></small></a>${tab === "find" && !o.back ? "" : `<a class="ib" href="find.html" aria-label="아파트 검색">${I.search}</a>`}<button class="ib" id="thBtn" type="button"></button><button class="ib" id="acBtn" type="button" hidden></button></div>`;
    document.body.prepend(head);
    const bar = document.createElement("nav");
    bar.className = "bar";
    bar.setAttribute("aria-label", "주요 메뉴");
    const T = [["home", "index.html", I.home, "홈"], ["map", "map.html", I.map, "지도"], ["zone", "zone.html", I.zone, "생활권"], ["me", "me.html", I.star, "담은 단지"]];
    bar.innerHTML = `<div class="wrap">${T.map(([k, h, ic, l]) => `<a href="${h}" class="${k === tab ? "on" : ""}"${k === tab ? ' aria-current="page"' : ""}>${ic}<span>${l}</span></a>`).join("")}</div>`;
    document.body.append(bar);
    const tt = document.createElement("div"); tt.className = "toast"; tt.id = "toast"; tt.setAttribute("role", "status"); document.body.append(tt);
    setTheme(document.documentElement.dataset.theme || "dark");
    $("thBtn").onclick = () => setTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");
    addEventListener("scroll", () => head.classList.toggle("sc", scrollY > 4), { passive: true });
    get("gu.json").then(g => { const b = $("basis"); if (b) b.textContent = `${String(g.기준월).slice(4)}월 기준`; }).catch(() => {});
  }
  let tmr;
  function toast(m) { const t = $("toast"); if (!t) return; t.textContent = m; t.classList.add("show"); clearTimeout(tmr); tmr = setTimeout(() => t.classList.remove("show"), 1900); }

  // 단지: apt.json(가벼운 전체 목록) + cx.json/cx_pool.json(시세근거·월별)
  let AP = null;
  const apts = () => AP || (AP = get("apt.json").then(a => { a.byId = {}; a.단지.forEach(x => a.byId[x.id] = x); return a; }));
  let CXP = null;
  function detail(id) {
    if (!CXP) CXP = Promise.all([get("cx.json"), get("cx_pool.json").catch(() => null)]);
    return CXP.then(([c, p]) => {
      const [g, z, n] = String(id).split("|");
      const zo = c.생활권.find(q => q.구 === g && q.이름 === z) || null;
      const pick = src => ((src && src.단지[g] || {})[z] || []).find(x => x.이름 === n);
      const x = pick(c) || pick(p);
      return x ? { z: zo, c: x, rep: !!pick(c) } : null;
    });
  }
  const has = (x, A) => !!(x && x[A] && x[A][0]);   // apt.json 행에 그 평형 시세가 있나
  const defA = x => has(x, "84") ? "84" : "59";

  // 담은 단지(담은 단지)·최근 본 단지
  const SK = "gongryak_v1";
  const S = () => Object.assign({ saved: [], recent: [] }, store.get(SK, {}));
  const saved = () => S().saved;
  const isSaved = id => S().saved.some(q => q.id === id);
  // 저장이 바뀌면 알림 → 로그인했으면 sync.js가 계정에도 저장. 뺀 단지는 뺀 때를 남겨 다른 기기에서도 빠지게
  const changed = () => dispatchEvent(new CustomEvent("gong:change"));
  function toggleSave(id, area) {
    const s = S(), i = s.saved.findIndex(q => q.id === id); s.del = (s.del || []).filter(q => q.id !== id);
    if (i > -1) { s.saved.splice(i, 1); s.del.unshift({ id, at: Date.now() }); s.del.length = Math.min(s.del.length, 200); } else { const t = Date.now(); s.saved.unshift({ id, area, at: t, on: t }); }   // at=마지막으로 바꾼 때(기기끼리 맞추기용), on=처음 담은 때(시세 비교용)
    store.set(SK, s); changed();
    return i === -1;
  }
  function setArea(id, area) { const s = S(), it = s.saved.find(q => q.id === id); if (it) { it.on = it.on || it.at; it.area = area; it.at = Date.now(); store.set(SK, s); changed(); } }
  function seen(id) { const s = S(); s.recent = [id].concat(s.recent.filter(q => q !== id)).slice(0, 12); store.set(SK, s); }
  const recent = () => S().recent;

  // 작은 선 그래프
  function spark(vals, o = {}) {
    const W = o.w || 72, H = o.h || 40, p = 4, v = vals.map((y, i) => [i, y]).filter(q => q[1] != null);
    if (v.length < 2) return "";
    const ys = v.map(q => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), n = vals.length - 1 || 1;
    const X = i => p + i / n * (W - p * 2), Y = y => H - p - (y - y0) / (y1 - y0 || 1) * (H - p * 2);
    const d = v.map((q, i) => (i ? "L" : "M") + X(q[0]).toFixed(1) + "," + Y(q[1]).toFixed(1)).join("");
    const L = v[v.length - 1];
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><path d="${d}" fill="none" stroke="${o.c || "var(--acc)"}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(L[0]).toFixed(1)}" cy="${Y(L[1]).toFixed(1)}" r="2.6" fill="${o.c || "var(--acc)"}"/></svg>`;
  }
  // 큰 선 그래프: pts=[[YYYYMM, 만원], ...], ref=[{y, t, c}] 점선 기준
  function chart(pts, o = {}) {
    pts = pts.filter(q => q[1] != null);
    if (pts.length < 2) return '<p class="mute" style="font-size:13px">거래가 적어 그래프를 그리지 않았어요.</p>';
    const W = 340, H = o.h || 170, L = 6, R = 40, T = 10, B = 22;
    const idx = m => Math.floor(m / 100) * 12 + (m % 100) - 1;
    const xs = pts.map(q => idx(q[0])), ys = pts.map(q => q[1]).concat((o.ref || []).map(r => r.y));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) * .96, y1 = Math.max(...ys) * 1.03;
    const X = m => L + (idx(m) - x0) / (x1 - x0 || 1) * (W - L - R), Y = y => T + (1 - (y - y0) / (y1 - y0 || 1)) * (H - T - B);
    const d = pts.map((q, i) => (i ? "L" : "M") + X(q[0]).toFixed(1) + "," + Y(q[1]).toFixed(1)).join("");
    const last = pts[pts.length - 1];
    const ref = (o.ref || []).map(r => `<line x1="${L}" x2="${W - R}" y1="${Y(r.y).toFixed(1)}" y2="${Y(r.y).toFixed(1)}" stroke="${r.c || "var(--sub)"}" stroke-dasharray="3 4" stroke-width="1"/><text class="ax" x="${W - R + 4}" y="${(Y(r.y) + 3.5).toFixed(1)}" style="fill:${r.c || "var(--sub)"}">${esc(r.t)}</text>`).join("");
    const yrs = []; for (let y = Math.floor(pts[0][0] / 100); y <= Math.floor(last[0] / 100); y++) { const m = y * 100 + 1; if (idx(m) >= x0 && idx(m) <= x1) yrs.push(m); }
    const step = Math.ceil(yrs.length / 5) || 1;
    const ax = yrs.filter((_, i) => i % step === 0).map(m => `<line x1="${X(m).toFixed(1)}" x2="${X(m).toFixed(1)}" y1="${T}" y2="${H - B}" stroke="var(--line)" stroke-width="1"/><text class="ax" x="${X(m).toFixed(1)}" y="${H - 6}" text-anchor="middle">${String(m).slice(2, 4)}년</text>`).join("");
    const area = `<path d="${d}L${X(last[0]).toFixed(1)},${H - B}L${X(pts[0][0]).toFixed(1)},${H - B}Z" fill="var(--acc)" opacity=".1"/>`;
    const tk = track({ W, H, T, B, X, Y, ser: [{ n: o.name || "중간값", c: "var(--acc)", pts }], sub: o.sub, start: o.start });
    return `<svg viewBox="0 0 ${W} ${H}"${tk} role="img" aria-label="${esc(o.label || "가격 흐름")}">${ax}${area}${ref}<path d="${d}" fill="none" stroke="var(--acc)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(last[0]).toFixed(1)}" cy="${Y(last[1]).toFixed(1)}" r="4" fill="var(--acc)"/><text class="ax" x="${W - R + 4}" y="${(Y(last[1]) + 3.5).toFixed(1)}" style="fill:var(--acc);font-weight:700">${eok(last[1])}</text></svg>`;
  }
  // ── 그래프 짚어 보기: 손가락·마우스를 따라 세로선 + 그 달 이력 상자 (아파트 데이터 그래프와 같은 동작) ──
  // o = {H,T,B,W, X(월), Y(값), ser:[{n 이름, c 색, pts:[[월, 만원, {who,fl,n,kind}?]]}], sub(월, 값, 계열) 덧붙일 글, start() 처음 짚을 때}
  const TK_ = {}; let TKN = 0;
  function track(o) { TK_[++TKN] = o; return ` data-tk="${TKN}"`; }
  const NS = "http://www.w3.org/2000/svg", trk = e => e.target.closest && e.target.closest("svg[data-tk]");
  function tkShow(svg, cx) {
    const o = TK_[svg.dataset.tk]; if (!o) return;
    if (o.start && !o.on) { o.on = 1; Promise.resolve(o.start()).then(() => { if (svg.isConnected && svg._x != null) tkShow(svg, svg._x); }).catch(() => {}); }
    svg._x = cx;
    const rc = svg.getBoundingClientRect(), sx = (cx - rc.left) / rc.width * o.W;
    const ms = o.ms || (o.ms = [...new Set(o.ser.flatMap(s => s.pts.map(p => p[0])))]);
    const m = ms.reduce((b, q) => Math.abs(o.X(q) - sx) < Math.abs(o.X(b) - sx) ? q : b, ms[0]), x = o.X(m);
    const rows = o.ser.map(s => ({ s, p: s.pts.find(p => p[0] === m) })).sort((a, b) => (b.p ? b.p[1] : 0) - (a.p ? a.p[1] : 0));
    let h = svg.querySelector(".tkl"); if (!h) { h = document.createElementNS(NS, "g"); h.setAttribute("class", "tkl"); svg.append(h); }
    h.innerHTML = `<line x1="${x}" x2="${x}" y1="${o.T}" y2="${o.H - o.B}"/>` + rows.filter(r => r.p).map(r => `<circle cx="${x}" cy="${o.Y(r.p[1])}" r="5" stroke="${r.s.c}"/>`).join("");
    const box = svg.parentNode; let t = box.querySelector(".tkt"); if (!t) { t = document.createElement("div"); t.className = "tkt"; box.append(t); }
    t.innerHTML = `<p>${Math.floor(m / 100)}년 ${m % 100}월</p>` + rows.map(({ s, p }) => { const q = p && p[2] || {};
      const d = p ? [q.who && q.who !== s.n ? esc(q.who) : "", q.fl ? q.fl + "층" : "", q.kind ? esc(q.kind) : "", q.n ? q.n + "건 거래" : "", o.sub ? o.sub(m, p[1], s) : ""].filter(Boolean).join(" · ") : "";
      return `<div class="${p ? "" : "no"}"><i style="background:${s.c}"></i><span><b>${esc(s.n)}</b>${d ? `<small>${d}</small>` : ""}</span><em>${p ? eok(p[1]) : "거래 없음"}</em></div>`; }).join("");
    // 선을 가리지 않게 그래프 위쪽에, 화면 위가 좁으면 아래쪽에
    const px = x / o.W * rc.width, w = t.offsetWidth, up = rc.top - t.offsetHeight - 8 > (EMB ? 0 : 56);
    t.style.left = Math.max(0, Math.min(rc.width - w, px - w / 2)) + "px";
    t.style.top = up ? "auto" : rc.height + 6 + "px"; t.style.bottom = up ? box.offsetHeight + 6 + "px" : "auto";
  }
  function tkHide(svg) { svg._x = null; const h = svg.querySelector(".tkl"), t = svg.parentNode.querySelector(".tkt"); if (h) h.remove(); if (t) t.remove(); }
  document.addEventListener("pointerdown", e => { const g = trk(e); document.querySelectorAll("svg[data-tk]").forEach(q => { if (q !== g) tkHide(q); }); if (g) tkShow(g, e.clientX); });
  document.addEventListener("pointermove", e => { const g = trk(e); if (g) tkShow(g, e.clientX); });
  document.addEventListener("pointerout", e => { const g = e.pointerType === "mouse" && trk(e); if (g && !g.contains(e.relatedTarget)) tkHide(g); });

  // ── 구별 원본 실거래에서 월 최고가: [[월, 만원, {who 단지, fl 층, kind 분양권·입주권, n 건수}]] ──
  // 평형 구간·자료는 시세(cx.json)와 같게: 84=전용 70~95㎡, 59=50~70㎡, 매매+분양권·입주권. 단지 연결은 실거래 이름·동
  const BAND = { "84": [70, 95], "59": [50, 70], "big": [95, 999] }, RAW = {}; let POOL = null;
  const getM = f => fetch("data/master/" + f, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
  const pool = () => POOL || (POOL = Promise.all([getM("zone_pool.json"), getM("complexes.json")]).then(([p, m]) => { const o = {}; Object.values(p.생활권).forEach(z => z.단지.forEach(x => { if (x.id) o[x.id] = (x.실거래 || []).map(q => q[0] + "|" + q[1]); })); m.단지.forEach(x => o[x.id] = [...new Set((o[x.id] || []).concat((x.실거래 || []).map(q => q.이름 + "|" + q.동)))]); return o; }).catch(e => { POOL = null; throw e; }));
  const raw = g => RAW[g] || (RAW[g] = get("gu.json").then(G => new Promise((ok, no) => { const have = () => (window.DATA_GU || {})[g]; if (have()) return ok(have()); const s = document.createElement("script"); s.src = `../data/${G.구[g].코드}.js`; s.onload = () => have() ? ok(have()) : no(new Error(g)); s.onerror = () => { s.remove(); no(new Error(g)); }; document.head.append(s); })).catch(e => { delete RAW[g]; throw e; }));
  // deals(구) → (단지들, 평형, 전세?) => 월 최고가. 전세는 신규 계약만
  const deals = g => Promise.all([pool(), raw(g)]).then(([M, R]) => (xs, A, jeon) => {
    const who = new Map(), nm = {}, by = {}, [lo, hi] = BAND[A];
    xs.forEach(x => (M[x.id] || (/^x\|/.test(x.id) ? [x.id.split("|").slice(3).join("|") + "|" + x.id.split("|")[2]] : [])).forEach(k => nm[k] = nm[k] || x.이름));
    R.complexes.forEach((c, i) => { const n = nm[c[0] + "|" + c[3]]; if (n) who.set(i, n); });
    const f = pre => r => { if (!who.has(r[0]) || r[1] < lo || r[1] >= hi) return; const b = by[r[2]] || (by[r[2]] = [r[2], 0, { n: 0 }]); b[2].n++; if (r[4] > b[1]) { b[1] = r[4]; b[2].who = who.get(r[0]); b[2].fl = r[5]; b[2].kind = pre ? (r[6] ? "입주권" : "분양권") : ""; } };
    if (jeon) R.jeonse.forEach(q => q[6] || f(0)(q)); else { R.sale.forEach(f(0)); (R.presale || []).forEach(f(1)); }
    return Object.values(by).sort((a, b) => a[0] - b[0]);
  });
  // 거래(구) → (단지 id(마스터), 평형) => [[YYYYMMDD, 만원, 층, 구분], ...] 날짜순. 분양권·입주권 포함(시세 계산과 같은 자료)
  const trades = g => Promise.all([pool(), raw(g)]).then(([M, R]) => (mid, A) => {
    const [lo, hi] = BAND[A], k = new Set(M[mid] || []), w = new Set(); R.complexes.forEach((c, i) => k.has(c[0] + "|" + c[3]) && w.add(i));
    const f = pre => r => w.has(r[0]) && r[1] >= lo && r[1] < hi ? [[r[2] * 100 + r[3], r[4], r[5], pre ? (r[6] ? "입주권" : "분양권") : ""]] : [];
    return R.sale.flatMap(f(0)).concat((R.presale || []).flatMap(f(1))).sort((a, b) => a[0] - b[0]);
  });
  // 그날 기준 시세: scripts/build_beta.js 와 같은 규칙(4층 이상 · 최근 12개월 · 최근 3건 중간값)
  function priceAt(rows, d) {
    const m = q => Math.floor(q / 10000) * 12 + Math.floor(q / 100) % 100, q = rows.filter(r => r[0] <= d && m(r[0]) >= m(d) - 11), u = q.filter(r => r[2] >= 4), v = (u.length ? u : q).slice(-3).map(r => r[1]).sort((a, b) => a - b), h = v.length >> 1;
    return v.length ? (v.length % 2 ? v[h] : Math.round((v[h - 1] + v[h]) / 2)) : null;
  }
  const naver = name => "https://m.land.naver.com/search/result/" + encodeURIComponent(name);

  // 내 예산(만원): 1분 PT에 넣은 값(gongryak_cap) 전체 — 기타 대출·월 상환·금리·갈아타기까지 — 로 계산. 입력이 모자라면 null
  // 끔=true면 금액은 남겨 두고 1분 PT 밖에서는 없는 것처럼 봄. all=true는 1분 PT에서 바로 넘어온 화면처럼 꺼져 있어도 쓸 때
  const CAPK = "gongryak_cap", capRaw = () => store.get(CAPK, null) || {}, capHas = () => { const c = capRaw(); return !!(+c.소득 > 0 && (c.갈 ? +c.매도 > 0 : +c.자본 > 0)); };
  const capOff = () => !!capRaw().끔 && capHas(), cap = all => { const c = store.get(CAPK, null); return c && c.끔 && !all ? null : c; };
  function capSet(on) { const c = capRaw(); if (on) delete c.끔; else c.끔 = true; store.set(CAPK, c); capSig = sig(); toast(on ? "내 예산을 다른 화면에도 반영해요" : "다른 화면에는 반영하지 않아요"); }
  // 서울 생활권 순위: 모든 화면이 같이 쓰는 한 가지 기준(최근 6개월 84㎡ 최고 거래가, 생활권 순위 화면의 처음 값). 거래가 없으면 순위 없음
  async function rank(Z) {
    const T = await fetch("data/tops.json", { cache: "no-cache" }).then(r => r.json()).catch(() => null);
    Z.forEach(z => { z.최고 = T ? (((T.생활권[z.구 + "|" + z.이름] || {})["84"] || {})["6"] || [])[0] || null : null; z.순위 = null; });
    Z.filter(z => z.최고).sort((a, b) => b.최고 - a.최고).forEach((z, i) => z.순위 = i + 1);
    return Z;
  }
  function capClear() {   // 보기 방식·평형만 남기고 금액은 모두 지움
    if (!confirm("넣은 현금·소득·대출 금액을 모두 지울까요?\n다른 화면에 나오던 내 예산도 함께 사라져요.")) return false;
    const c = capRaw(), n = {}; ["A", "보기"].forEach(k => { if (c[k]) n[k] = c[k]; }); store.set(CAPK, n); capSig = sig(); toast("내 예산을 초기화했어요"); return true;
  }
  const capSw = () => `<button class="csw" type="button" role="switch" aria-checked="${!capOff()}"><span><b>다른 화면에도 반영</b><small>${capOff() ? "꺼짐 · 금액은 남아 있고 이 결과만 볼 수 있어요" : "켜짐 · 지도·단지 비교·담은 단지 등에 나와요"}</small></span><i></i></button>`;
  // 뒤로 가기로 돌아온 화면에 옛 예산이 남아 있으면 새로 그림
  const sig = () => JSON.stringify(store.get(CAPK, null)); let capSig = sig();
  addEventListener("pageshow", e => { if (e.persisted && capSig !== sig()) location.reload(); });
  function budget(R, all) { const IN = cap(all); if (!R || !IN || typeof CAP === "undefined") return null; try { const p = CAP.budget(R, IN); return p ? Math.round(p * 1e4) : null; } catch (e) { return null; } }
  // 로그인·계정 저장(sync.js)
  addEventListener("DOMContentLoaded", () => { const ad = (src, f) => { const s = document.createElement("script"); s.src = src; s.onload = f; document.head.append(s); }; ad("firebase-config.js?v=1", () => ad("sync.js?v=3")); });
  // 구 시세 1년 변화: 신고가 끝난 달(현재월)의 값과 열두 달 전 값 (마지막 달은 신고 중이라 안 씀)
  const yoy = (g, s) => { const i = g.월.indexOf(s.현재월), p = i >= 12 ? s.매매[i - 12] : null; return { p, v: p && s.현재 ? (s.현재 / p - 1) * 100 : null }; };
  return { rank, changed, budget, cap, capOff, capSet, capClear, capSw, yoy, EMB, get, $, esc, eok, ym, ymd, pct, qs, store, I, shell, toast, apts, detail, has, defA, saved, isSaved, toggleSave, setArea, seen, recent, spark, chart, track, deals, trades, priceAt, raw, getM, naver };
})();
