// 아파트공략집 — 공통 함수
// 데이터는 '아파트 데이터'(../beta/data/x/)가 매일 갱신하는 파일을 그대로 읽음. 이 폴더에는 화면만 있음.
const G = (() => {
  const D = "../beta/data/x/";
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
    head.innerHTML = `<div class="wrap">${o.back ? `<a class="ib" href="${esc(o.back)}" aria-label="뒤로" onclick="if(history.length>1&&document.referrer.indexOf(location.host)>-1){history.back();return false}">${I.back}</a>` : ""}<a class="brand" href="index.html">아파트공략집<small id="basis"></small></a>${tab === "find" && !o.back ? "" : `<a class="ib" href="find.html" aria-label="단지 찾기">${I.search}</a>`}<button class="ib" id="thBtn" type="button"></button></div>`;
    document.body.prepend(head);
    const bar = document.createElement("nav");
    bar.className = "bar";
    bar.setAttribute("aria-label", "주요 메뉴");
    const T = [["home", "index.html", I.book, "공략"], ["map", "map.html", I.map, "지도"], ["zone", "zone.html", I.zone, "생활권"], ["me", "me.html", I.star, "내 공략"]];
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

  // 내 공략(담은 단지)·최근 본 단지
  const SK = "gongryak_v1";
  const S = () => Object.assign({ saved: [], recent: [] }, store.get(SK, {}));
  const saved = () => S().saved;
  const isSaved = id => S().saved.some(q => q.id === id);
  function toggleSave(id, area) {
    const s = S(), i = s.saved.findIndex(q => q.id === id);
    if (i > -1) s.saved.splice(i, 1); else s.saved.unshift({ id, area, at: Date.now() });
    store.set(SK, s);
    return i === -1;
  }
  function setArea(id, area) { const s = S(), it = s.saved.find(q => q.id === id); if (it) { it.area = area; store.set(SK, s); } }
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
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || "가격 흐름")}">${ax}${area}${ref}<path d="${d}" fill="none" stroke="var(--acc)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(last[0]).toFixed(1)}" cy="${Y(last[1]).toFixed(1)}" r="4" fill="var(--acc)"/><text class="ax" x="${W - R + 4}" y="${(Y(last[1]) + 3.5).toFixed(1)}" style="fill:var(--acc);font-weight:700">${eok(last[1])}</text></svg>`;
  }
  const naver = name => "https://m.land.naver.com/search/result/" + encodeURIComponent(name);

  // 내 예산(만원): 3분 공략에 넣은 값(gongryak_cap) 전체 — 기타 대출·월 상환·금리·갈아타기까지 — 로 계산. 입력이 모자라면 null
  function budget(R) { const IN = store.get("gongryak_cap", null); if (!R || !IN || typeof CAP === "undefined") return null; try { const p = CAP.budget(R, IN); return p ? Math.round(p * 1e4) : null; } catch (e) { return null; } }
  return { budget, EMB, get, $, esc, eok, ym, ymd, pct, qs, store, I, shell, toast, apts, detail, has, defA, saved, isSaved, toggleSave, setArea, seen, recent, spark, chart, naver };
})();
