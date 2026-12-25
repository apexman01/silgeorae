// 아파트PT — 시장 보기 화면들 공통 함수 (g.js 다음에 불러옴)
const M = (() => {
  const { $, esc, eok } = G;
  // 시장 보기 = 질문 4개. 카드를 누르면 묶음의 첫 화면이 열리고, 화면 위에는 같은 질문의 화면끼리만 바꾸는 버튼이 나옴
  const ASK = [
    { q: "지금 어디가 오르나?", hint: "지역 흐름으로", c: "g", i: "chart", t: [["seoul", "서울 시세 지도"], ["cycle", "상승·하락"]] },
    { q: "어느 동네가 비싼가?", hint: "순위로", c: "b", i: "building", t: [["zones", "생활권 비교"], ["dong", "동별 순위"]] },
    { q: "내 돈이면 어디까지?", hint: "금액으로", c: "n", i: "wallet", t: [["level", "같은 돈 사다리"], ["gap", "매전갭"]] },
    { q: "새 아파트가 될 곳은?", hint: "재개발·재건축", c: "z", i: "zone", t: [["redev", "정비사업"]] },
    { q: "거래 잘되는 아파트는?", hint: "거래량으로", c: "g", i: "star", w: 1, s: "하락기에도 잘 팔린 단지 순위", t: [["trade", "거래량 순위"]] },
  ];
  function shell(k) {
    G.shell("home", { back: "market.html" });
    const a = ASK.find(x => x.t.some(t => t[0] === k)), n = document.createElement("nav"); n.className = "mq"; n.setAttribute("aria-label", "시장 보기");
    n.innerHTML = `<a class="ask ${a.c}" href="market.html" aria-label="${a.q} 다른 질문 고르기">${G.I[a.i]}<b>${a.q}</b><span>다른 질문</span></a>` +
      (a.t.length > 1 ? `<div class="mw">${a.t.map(([q, t]) => `<a href="${q}.html" class="${q === k ? "on" : ""}"${q === k ? ' aria-current="page"' : ""}>${t}</a>`).join("")}</div>` : "");
    document.querySelector("main").prepend(n);
  }
  // 버튼 묶음: opts=[[값, 글], ...]
  function seg(id, opts, cur, cb) {
    const el = $(id); el.setAttribute("role", "group");
    el.innerHTML = opts.map(([v, t]) => `<button type="button" data-v="${esc(v)}" class="${String(v) === String(cur) ? "on" : ""}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join("");
    el.onclick = e => { const b = e.target.closest("button"); if (!b || b.classList.contains("on")) return; [...el.children].forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); cb(b.dataset.v); };
  }
  const opt = (L, cur) => L.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(cur) ? " selected" : ""}>${esc(t)}</option>`).join("");
  // 전고점·전저점·지금 막대 (lo~hi: 축)
  function db(pk, low, cur, lo, hi) {
    const P = v => Math.max(0, Math.min(100, (v - lo) / (hi - lo || 1) * 100)).toFixed(1), a = Math.min(pk, low), b = Math.max(pk, low);
    return `<div class="db" aria-hidden="true"><i></i><u style="left:${P(a)}%;width:${(P(b) - P(a)).toFixed(1)}%"></u><s style="left:${P(low)}%"></s><s class="pk" style="left:${P(pk)}%"></s><s class="nw ${cur > pk ? "up" : ""}" style="left:${P(cur)}%"></s></div>`;
  }
  const LGD = '<div class="lgd"><span><i style="border:2px solid var(--sub)"></i>전저점</span><span><i style="border:2px solid var(--warn)"></i>전고점</span><span><i style="background:var(--down)"></i>지금(전고점 아래)</span><span><i style="background:var(--up)"></i>지금(전고점 위)</span></div>';
  // 지도 색: 낮음=파랑 ~ 높음=빨강
  const mix = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return "#" + A.map((x, i) => Math.round(x + (B[i] - x) * t).toString(16).padStart(2, "0")).join(""); };
  const C = ["#2c5c9e", "#7fa6d6", "#e4e4dc", "#eeb0a4", "#d8604f", "#a8322a"];
  const ramp = t => { t = Math.max(0, Math.min(1, t)); const n = C.length - 1, i = Math.min(n - 1, Math.floor(t * n)); return mix(C[i], C[i + 1], t * n - i); };
  const ink = h => { const p = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return p[0] * .299 + p[1] * .587 + p[2] * .114 > 150 ? "#1a1e1c" : "#fff"; };
  const pal = () => document.documentElement.dataset.theme === "light" ? ["#2f6b4c", "#b0782a", "#2f69b3", "#c4473b", "#7a5aa8"] : ["#9cccb1", "#e6c98f", "#82b3e6", "#ec8b7f", "#c3a6e6"];
  // 여러 줄 그래프: ser=[{n, c, pts:[[월, 만원, 정보]]}]
  const idx = m => Math.floor(m / 100) * 12 + (m % 100) - 1;
  function lines(ser, o = {}) {
    ser = ser.filter(s => s.pts.length); const all = ser.flatMap(s => s.pts);
    if (new Set(all.map(p => p[0])).size < 2) return '<p class="mute" style="font-size:13px">이 조건에는 거래가 적어 그래프를 그리지 않았어요.</p>';
    const W = 340, H = o.h || 210, L = 28, R = 36, T = 8, B = 22, xs = all.map(p => idx(p[0])), ys = all.map(p => p[1]).concat((o.ref || []).map(r => r.y));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) * .94, y1 = Math.max(...ys) * 1.04;
    const X = m => L + (idx(m) - x0) / (x1 - x0 || 1) * (W - L - R), Y = y => T + (1 - (y - y0) / (y1 - y0 || 1)) * (H - T - B);
    const dg = y1 - y0 < 4e4 ? 1 : 0;
    const grid = [0, 1, 2, 3, 4].map(i => y0 + (y1 - y0) / 4 * i).map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--line)" stroke-dasharray="2 4"/><text class="ax" x="${L - 4}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end">${(v / 1e4).toFixed(dg)}</text>`).join("");
    const long = x1 - x0 > 30; let ax = "";
    for (let k = x0; k <= x1; k++) { const mm = k % 12 + 1; if (long ? mm === 1 : mm % 3 === 1) ax += `<text class="ax" x="${X(Math.floor(k / 12) * 100 + mm).toFixed(1)}" y="${H - 6}" text-anchor="middle">${mm === 1 ? String(Math.floor(k / 12)).slice(2) + "년" : mm + "월"}</text>`; }
    const ref = (o.ref || []).map(r => `<line x1="${L}" x2="${W - R}" y1="${Y(r.y).toFixed(1)}" y2="${Y(r.y).toFixed(1)}" stroke="${r.c}" stroke-dasharray="4 4"/><text class="ax" x="${L + 2}" y="${(Y(r.y) - 4).toFixed(1)}" style="fill:${r.c}">${esc(r.t)}</text>`).join("");
    const ends = ser.map(s => { const l = s.pts[s.pts.length - 1]; return { c: s.c, v: l[1], x: X(l[0]), y: Y(l[1]), ly: Y(l[1]) }; }).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].ly - ends[i - 1].ly < 12) ends[i].ly = ends[i - 1].ly + 12;
    const over = ends[ends.length - 1].ly - (H - B); if (over > 0) ends.forEach(e => e.ly -= over);
    const P = ser.map(s => `<path d="${s.pts.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1)).join("")}" fill="none" stroke="${s.c}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`).join("");
    const E = ends.map(e => `<circle cx="${e.x.toFixed(1)}" cy="${e.y.toFixed(1)}" r="3.4" fill="${e.c}"/><text class="lb" x="${W - R + 5}" y="${(e.ly + 4).toFixed(1)}" fill="${e.c}">${Math.round(e.v / 1000) / 10}</text>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}"${G.track({ W, H, T, B, X, Y, ser })} role="img" aria-label="${esc(o.label || "가격 흐름")}">${grid}${ax}${ref}${P}${E}</svg>`;
  }
  // 단지 이름 찾기(초성 가능)
  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ", nz = t => String(t || "").replace(/\s+/g, "").toLowerCase();
  const cho = t => [...t].map(c => { const k = c.charCodeAt(0) - 0xAC00; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : c; }).join("");
  function search(inp, box, L, pick) {   // L=[{id, n 이름, q 검색명, s 덧붙일 글}]
    let P = null, F = typeof L === "function" ? L : null;   // L이 함수면 칸을 누를 때 자료를 받음
    const prep = l => { P = l.map(x => { const k = nz(x.n + (x.q || "")); return { x, k, c: cho(k) }; }); };
    if (!F) prep(L); else $(inp).onfocus = () => load();
    const load = () => F && !P && F().then(l => { if (!P) { prep(l); if ($(inp).value) $(inp).oninput(); } }).catch(() => { $(box).innerHTML = '<li><button type="button" disabled>자료를 불러오지 못했어요</button></li>'; });
    $(inp).oninput = () => { const t = nz($(inp).value); if (t && !P) { $(box).innerHTML = '<li><button type="button" disabled>찾는 중이에요…</button></li>'; return load(); } const isC = /^[ㄱ-ㅎ]+$/.test(t); $(box).innerHTML = t ? P.map(p => ({ x: p.x, i: (isC ? p.c : p.k).indexOf(t) })).filter(p => p.i >= 0).sort((a, b) => (a.i > 0) - (b.i > 0) || (b.x.w || 0) - (a.x.w || 0)).slice(0, F ? 12 : 8).map(p => `<li><button type="button" data-id="${esc(p.x.id)}">${esc(p.x.n)}<small>${esc(p.x.s)}</small></button></li>`).join("") || '<li><button type="button" disabled>찾는 단지가 없어요</button></li>' : ""; };
    $(box).onclick = e => { const b = e.target.closest("button[data-id]"); if (!b) return; $(inp).value = ""; $(box).innerHTML = ""; pick(b.dataset.id); };
  }
  // 서울 모든 단지(all.json): 생활권 밖·작은 단지·거래 없는 단지까지
  let AL = null;
  const all = () => AL || (AL = G.get("all.json").then(d => { d.by = Object.fromEntries(d.단지.map(x => [x.id, x])); return d; }));
  const allList = () => all().then(d => d.단지.map(x => ({ id: x.id, n: x.n, q: x.q, w: (x.r ? 1e5 : 0) + (x.h || x.t[0]), s: `${x.g} ${x.d || x.z}${x.y ? " · " + String(x.y).slice(0, 4) + "년" : ""}${x.t[0] || x.a ? "" : " · 매매 없음"}` })));
  const inZone = x => !/^[xk]\|/.test(x.id);   // 단지 화면이 있는 단지
  // 이름이 달라 연결하지 못한 단지: 같은 동·같은 시기 단지로 이어 줌
  const same = (x, by) => x.a ? `<p>이 이름으로 연결된 실거래가 없어요. 실거래 자료에는 <b>다른 이름</b>으로 올라 있을 수 있어요. 가까운 이름이나 같은 동에서 비슷한 때 지은 단지예요.</p><div class="act">${x.a.map(id => by[id]).filter(Boolean).map(y => `<button type="button" data-go="${esc(y.id)}">${esc(y.n)}${y.y ? ` (${String(y.y).slice(0, 4)})` : ""}</button>`).join("")}</div>` : "<p>2021년 이후 이 단지의 매매·전세 실거래를 찾지 못했어요.</p>";
  const rules = () => fetch("data/rules.json", { cache: "no-cache" }).then(r => r.json()).catch(() => null);
  // 내 가용 현금(만원): 1분 PT에 넣은 값
  const cash = R => { try { const c = CAP.cashOf(R, G.store.get("gongryak_cap", null) || {}); return c > 0 ? Math.round(c * 1e4) : null; } catch (e) { return null; } };
  const apt = (id, a) => `apt.html?id=${encodeURIComponent(id)}${a ? "&a=" + a : ""}`, zone = (g, z) => `zone.html?g=${encodeURIComponent(g)}&z=${encodeURIComponent(z)}`;
  const saveBtn = (id, a) => { const on = G.isSaved(id); return `<button type="button" data-sv="${esc(id)}" data-a="${a}" class="${on ? "on" : ""}" aria-pressed="${on}">${on ? "★ 담았어요" : "☆ 이 단지 담기"}</button>`; };
  document.addEventListener("click", e => { const b = e.target.closest("[data-sv]"); if (!b) return; const on = G.toggleSave(b.dataset.sv, b.dataset.a); G.toast(on ? "담은 단지에 넣었어요" : "담은 단지에서 뺐어요"); document.querySelectorAll("[data-sv]").forEach(q => { if (q.dataset.sv === b.dataset.sv) q.outerHTML = saveBtn(q.dataset.sv, q.dataset.a); }); });
  const fail = id => e => { console.warn(e); $(id).innerHTML = '<p class="empty">자료를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>'; };
  return { all, allList, inZone, same, ASK, shell, seg, opt, db, LGD, ramp, ink, pal, lines, search, rules, cash, apt, zone, saveBtn, fail, idx };
})();
