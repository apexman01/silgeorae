// 공통 아래 메뉴 — 각 화면에 <script src="nav.js"></script> 한 줄로 붙임
(function () {
  const items = [
    ["home.html", "서울 지도", '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>'],
    ["./", "생활권", '<path d="M4 19V5M4 19h16"/><path d="m7 15 4-4 3 3 5-6"/>'],
    ["dong.html", "동별 순위", '<path d="M5 20V10M12 20V4M19 20v-7"/><path d="M3 20h18"/>'],
    ["group.html", "시세 그룹", '<rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'],
    ["cycle.html", "상승·하락", '<path d="M3 17 9 9l4 5 8-10"/><path d="M15 4h6v6"/>'],
    ["mine.html", "내 집", '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>'],
  ];
  // 어느 화면이든 한 번 들어왔으면 기본 주소(생활권) 첫 진입 때 시작 화면(start.html)으로 돌리지 않음 (index.html 머리 부분 참고)
  try { localStorage.setItem("apt_start_seen", "1"); } catch (e) {}
  const here = location.pathname.split("/").pop() || "./";
  const isIdx = here === "" || here === "./" || here === "index.html";
  const nav = document.createElement("nav");
  nav.className = "bnav";
  nav.setAttribute("aria-label", "메뉴");
  nav.innerHTML = '<div class="in">' + items.map(([href, t, ic]) => {
    const on = href === "./" ? isIdx : here === href;
    return `<a href="${href}" class="${on ? "on" : ""}"${on ? ' aria-current="page"' : ""}><svg viewBox="0 0 24 24">${ic}</svg>${t}</a>`;
  }).join("") + "</div>";
  if (!document.querySelector('link[href^="x.css"]')) {   // 생활권 그래프 화면처럼 x.css가 없는 곳에서도 메뉴 모양만은 보이게
    const st = document.createElement("style");
    st.textContent = `.bnav{position:fixed;left:0;right:0;bottom:0;z-index:50;background:rgba(255,255,255,.96);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-top:1px solid #e6e8eb;padding:4px 4px calc(4px + env(safe-area-inset-bottom))}
.bnav .in{max-width:720px;margin:0 auto;display:flex}
.bnav a{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:5px 0 3px;color:#8b9199;text-decoration:none;font-size:11px;font-weight:600;font-family:"Pretendard","Noto Sans KR","Apple SD Gothic Neo",system-ui,sans-serif}
.bnav a svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.bnav a.on{color:#1d1f23}.bnav a.on svg{stroke:#2a6fdb}
body.has-bnav{padding-bottom:calc(64px + env(safe-area-inset-bottom))}
body.has-bnav .toast{bottom:calc(80px + env(safe-area-inset-bottom))}`;
    document.head.appendChild(st);
  }
  // 화면 맨 아래 안내 줄: 참고용 문구 + 정식 사이트 링크 (메뉴는 5칸 유지)
  const off = document.createElement("p");
  off.className = "xoff";
  off.style.cssText = "max-width:720px;margin:18px auto 0;padding:10px 16px 4px;border-top:1px solid #e6e8eb;font-size:12px;line-height:1.6;color:#6b7280;font-family:inherit";
  const VER = "2026-12-17";   // 화면(코드) 버전 — 고칠 때마다 날짜 갱신. 폰에 옛 화면이 남았는지 확인하는 용도
  off.innerHTML = '참고용 정보이며 투자 권유가 아닙니다. 최종 판단은 직접 확인하세요.<br><a href="terms.html" style="color:inherit">이용 안내·개인정보</a> · 화면 버전 ' + VER;
  // 브랜드 색(brand.css) + 맨 위 로고 바
  if (!document.querySelector('link[href^="brand.css"]')) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "brand.css?v=20261217"; document.head.appendChild(l); }
  const bar = document.createElement("div");
  bar.className = "brandbar";
  bar.innerHTML = '<a href="home.html" aria-label="아파트 데이터 홈"><img src="img/wordmark.png" alt="아파트 데이터" height="40"></a>';
  // 앱 설치(PWA) 등록 + 안내 줄: 인스타·카톡 등 앱 안에서 열었을 때 / 아이폰 사파리에서 홈 화면에 추가하는 법
  try { if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {}); } catch (e) {}
  const hint = (() => {
    const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
    const ua = navigator.userAgent || "", now = Date.now();
    const standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone;
    if (standalone) return null;
    let kind = null, msg = "";
    if (/Instagram|FBAN|FBAV|KAKAOTALK|NAVER\(inapp|; wv\)|Line\//i.test(ua)) { kind = "inapp"; msg = "지금은 앱 안에서 열려 있습니다. 오른쪽 위 <b>⋯</b> → <b>기본 브라우저로 열기</b>를 하면 앱 설치·로그인을 쓸 수 있어요."; }
    else if (/iPhone|iPad/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS/.test(ua)) {
      const n = (+ls.get("apt_visits") || 0) + 1; ls.set("apt_visits", String(n));
      if (n >= 3) { kind = "ios"; msg = "홈 화면에 앱처럼 추가: 아래 <b>공유(□↑)</b> → <b>홈 화면에 추가</b>"; }
    }
    if (!kind) return null;
    const until = +ls.get("apt_hint_" + kind) || 0; if (until > now) return null;
    const el = document.createElement("div"); el.className = "xhint";
    el.style.cssText = "background:#f3f9d2;color:#2a2f10;font-size:12.5px;line-height:1.5;padding:8px 40px 8px 16px;position:relative;border-bottom:1px solid #d9e58a;font-family:inherit";
    el.innerHTML = msg + '<button type="button" aria-label="닫기" style="position:absolute;right:4px;top:50%;transform:translateY(-50%);border:0;background:none;font-size:20px;width:36px;height:36px;color:#2a2f10;cursor:pointer">×</button>';
    el.querySelector("button").onclick = () => { ls.set("apt_hint_" + kind, String(now + (kind === "ios" ? 30 : 3) * 864e5)); el.remove(); };
    return el;
  })();
  const add = () => {
    document.body.prepend(bar);
    if (hint) bar.after(hint);
    (document.querySelector(".wrap") || document.body).appendChild(off);
    document.body.appendChild(nav); document.body.classList.add("has-bnav");
    // 로그인·계정 저장(sync.js): 설정값 파일을 먼저 읽고 이어서 불러옴
    const sj = document.createElement("script"); sj.src = "firebase-config.js?v=20261217"; sj.onload = () => { const s2 = document.createElement("script"); s2.src = "sync.js?v=20261217"; document.head.appendChild(s2); }; document.head.appendChild(sj);
  };
  if (document.body) add(); else document.addEventListener("DOMContentLoaded", add);
})();
