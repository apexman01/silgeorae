// 공략집 로그인(구글) + 내 보관함 계정 저장. 아파트 데이터와 같은 Firebase 프로젝트·계정을 쓴다(설정: firebase-config.js).
// - 서버에 올리는 것: 담은 단지, 마지막으로 비교한 단지. 현금·소득 같은 입력값과 최근 본 단지는 올리지 않는다.
// - 저장 자리: users/{uid} 문서의 fav.gong. 보안 규칙(firebase/firestore.rules)이 허용한 칸 안이고, 아파트 데이터가 fav를 저장해도(merge) 지워지지 않는다.
// - Firebase 라이브러리는 로그인 창을 열거나, 전에 로그인한 기기에서만 불러온다.
(function () {
  const CFG = window.APT_FIREBASE; if (!CFG || typeof G === "undefined") return;
  const { store, esc, toast, I } = G, V = "10.12.2", HINT = "apt_auth_hint", SK = "gongryak_v1", CK = "gongryak_cmp", MAXD = 200;
  const ua = navigator.userAgent || "", inApp = /Instagram|FBAN|FBAV|KAKAOTALK|NAVER\(inapp|; wv\)|Line\//i.test(ua);
  const hint = v => { try { if (v === undefined) return localStorage.getItem(HINT); v ? localStorage.setItem(HINT, "1") : localStorage.removeItem(HINT); } catch (e) {} };
  let auth, db, user = null, ready = null, isReady = false, busy = false, again = false, tm = null, sheet = null, ok = false;
  const load = src => new Promise((y, n) => { const s = document.createElement("script"); s.src = src; s.onload = y; s.onerror = () => n(new Error("load " + src)); document.head.append(s); });
  function init() {
    if (ready) return ready;
    const b = `https://www.gstatic.com/firebasejs/${V}/`;
    return ready = load(b + "firebase-app-compat.js").then(() => load(b + "firebase-auth-compat.js")).then(() => load(b + "firebase-firestore-compat.js")).then(() => {
      if (!firebase.apps.length) firebase.initializeApp(CFG);
      auth = firebase.auth(); auth.languageCode = "ko"; db = firebase.firestore(); isReady = true; auth.onAuthStateChanged(onUser);
    }).catch(e => { ready = null; throw e; });
  }

  // ---- 합치기: 단지마다 담은 때(at)와 뺀 때(del)를 견줘 나중 것을 따름 → 한 기기에서 뺀 단지가 다른 기기에서 되살아나지 않게 ----
  function merge(a, b) {
    const on = {}, off = {};
    [a, b].forEach(s => { ((s && s.saved) || []).forEach(x => { if (x && x.id && (!on[x.id] || (x.at || 0) > (on[x.id].at || 0))) on[x.id] = x; }); ((s && s.del) || []).forEach(x => { if (x && x.id) off[x.id] = Math.max(off[x.id] || 0, x.at || 0); }); });
    const saved = Object.values(on).filter(x => !(off[x.id] > (x.at || 0))).sort((p, q) => (q.at || 0) - (p.at || 0)).map(x => ({ id: x.id, area: x.area || "84", at: x.at || 0, on: x.on || x.at || 0 }));
    const has = new Set(saved.map(x => x.id)), del = Object.entries(off).filter(([id]) => !has.has(id)).map(([id, at]) => ({ id, at })).sort((p, q) => q.at - p.at).slice(0, MAXD);
    return { saved, del };
  }
  const local = () => { const s = store.get(SK, {}) || {}, c = store.get(CK, {}) || {}; return { saved: s.saved || [], del: s.del || [], cmp: { ids: c.ids || [], a: c.a || "84", t: c.t || 0 } }; };
  async function sync() {
    if (!user || !db) return;
    if (busy) { again = true; return; }
    busy = true; const u = user;
    try {
      const ref = db.collection("users").doc(u.uid), snap = await ref.get(), d = snap.exists ? snap.data() : {}, cloud = (d.fav && d.fav.gong) || {};
      if (user !== u) return;
      const L = local(), m = merge(L, cloud), cc = cloud.cmp || {}, cmp = (cc.t || 0) > L.cmp.t ? cc : L.cmp;
      const before = JSON.stringify([L.saved.map(x => [x.id, x.area])]), s = store.get(SK, {}) || {};
      store.set(SK, Object.assign(s, m));
      if (cmp !== L.cmp) store.set(CK, Object.assign(store.get(CK, {}) || {}, { ids: cmp.ids || [], a: cmp.a || "84", t: cmp.t }));
      const gong = { saved: m.saved, del: m.del, cmp: { ids: cmp.ids || [], a: cmp.a || "84", t: cmp.t || 0 } };
      if (!snap.exists || JSON.stringify([gong.saved, gong.del, gong.cmp.t]) !== JSON.stringify([cloud.saved, cloud.del, cc.t].map((v, i) => v === undefined ? (i < 2 ? null : 0) : v && Array.isArray(v) ? v.map(x => "area" in x ? { id: x.id, area: x.area, at: x.at, on: x.on } : { id: x.id, at: x.at }) : v))) {
        const p = { fav: { gong }, t: Date.now() };
        if (!snap.exists) Object.assign(p, { plan: "free", notify: false, created: Date.now() });
        await ref.set(p, { merge: true });
      }
      ok = true;
      if (cmp !== L.cmp || before !== JSON.stringify([m.saved.map(x => [x.id, x.area])])) dispatchEvent(new CustomEvent("gong:synced"));
    } catch (e) { console.error(e); ok = false; toast("계정에 저장하지 못했어요. 이 기기에는 그대로 남아 있어요"); }
    finally { busy = false; if (again) { again = false; later(); } }
  }
  const later = () => { clearTimeout(tm); tm = setTimeout(sync, 800); };

  // ---- 로그인·로그아웃·삭제 ----
  const prov = () => { const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" }); return p; };
  function login() {   // 라이브러리를 미리 받아 두고 누르는 즉시 창을 엶(사파리는 늦게 열면 팝업을 막음)
    if (!isReady) return;
    auth.signInWithPopup(prov()).catch(e => {
      const c = e && e.code;
      if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request") return;
      console.error(e);
      toast(c === "auth/popup-blocked" ? "팝업이 막혔어요. 브라우저 설정에서 팝업을 허용해 주세요" : c === "auth/unauthorized-domain" ? "이 주소는 아직 로그인 설정 전이에요" : "로그인하지 못했어요. 잠시 후 다시 눌러 주세요");
    });
  }
  async function logout() { try { await auth.signOut(); hint(""); toast("로그아웃했어요. 이 기기의 목록은 남아 있어요"); } catch (e) { console.error(e); toast("로그아웃하지 못했어요"); } close(); }
  async function removeAll() {
    if (!confirm("계정과 서버에 저장된 내용을 모두 지울까요?\n\n같은 계정을 쓰는 '아파트 데이터'의 관심 목록과 내 집도 서버에서 함께 지워져요. 이 기기에 있는 목록은 남아요.")) return;
    try {
      const u = auth.currentUser;
      // 오래전에 로그인했으면 계정 삭제가 거부되므로, 자료를 지우기 전에 먼저 다시 로그인
      if (Date.now() - new Date(u.metadata.lastSignInTime).getTime() > 4 * 60e3) await u.reauthenticateWithPopup(prov());
      clearTimeout(tm); busy = true;
      try { await db.collection("users").doc(u.uid).delete(); await u.delete(); } finally { busy = false; again = false; }
      hint(""); toast("계정과 서버 자료를 지웠어요"); close();
    } catch (e) { console.error(e); toast("지우지 못했어요. 다시 시도해 주세요"); }
  }

  // ---- 화면 ----
  const btn = () => document.getElementById("acBtn");
  function render() {
    document.documentElement.classList.toggle("gong-in", !!user);
    const b = btn(); if (b) { b.innerHTML = user ? `<i class="ava">${esc((user.displayName || user.email || "?").trim().charAt(0).toUpperCase())}</i>` : I.guide; b.setAttribute("aria-label", user ? "내 계정" : "로그인"); }
    dispatchEvent(new CustomEvent("gong:user", { detail: { in: !!user } }));
  }
  function onUser(u) { const was = user; user = u || null; render(); if (user) { hint("1"); if (!was && sheet) { close(); toast("로그인했어요. 이제 어느 기기에서든 이어서 볼 수 있어요"); } sync(); } }
  function close() { if (!sheet) return; sheet.remove(); sheet = null; const b = btn(); if (b) b.focus({ preventScroll: true }); }
  const GG = '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z"/></svg>';
  function open() {
    close();
    sheet = document.createElement("div"); sheet.className = "acs"; const n = local().saved.length;
    const url = location.href, and = /Android/i.test(ua), kk = /KAKAOTALK/i.test(ua);
    const ext = kk ? "kakaotalk://web/openExternal?url=" + encodeURIComponent(url) : and ? `intent://${url.replace(/^https?:\/\//, "").replace(/#.*$/, "")}#Intent;scheme=https;package=com.android.chrome;end` : "";
    sheet.innerHTML = `<div class="acb" role="dialog" aria-modal="true" aria-labelledby="acT">` + (user
      ? `<h2 id="acT">${esc(user.displayName || "내 계정")}</h2><p class="em">${esc(user.email || "")}</p><p>담은 단지 <b>${n}곳</b>과 마지막 비교 목록이 이 계정에 저장돼요. 현금·소득은 서버에 올리지 않아요.</p><a class="btn" href="me.html">내 보관함 보기</a><button class="btn ghost" type="button" data-a="out">로그아웃</button><button class="lnk dng" type="button" data-a="del">계정과 서버 자료 지우기</button>`
      : `<h2 id="acT">내 보관함 만들기</h2><p>로그인하면 담은 단지와 비교 목록이 계정에 저장돼, 휴대폰을 바꾸거나 PC로 봐도 그대로 이어져요.</p>${n ? `<p>지금 이 기기에 담은 <b>${n}곳</b>도 그대로 옮겨져요.</p>` : ""}` + (inApp
        ? `<div class="warn"><b>앱 안에서는 구글 로그인이 막혀 있어요.</b>${ext ? "아래 버튼으로 브라우저에서 연 다음 로그인해 주세요." : "화면 위나 아래의 메뉴(⋯)에서 <b>외부 브라우저에서 열기</b>를 누른 다음 로그인해 주세요."}</div>${ext ? `<a class="btn" href="${esc(ext)}">브라우저에서 열기</a>` : ""}<button class="btn ghost" type="button" data-a="copy">주소 복사하기</button>`
        : `<button class="btn goo" type="button" data-a="in" disabled>${GG}<span>준비하는 중…</span></button>`) + `<p class="nt">로그인하지 않아도 모든 기능을 쓸 수 있어요. 현금·소득은 서버에 올리지 않아요.<br><a href="terms.html">이용 안내·개인정보</a></p>`)
      + `<button class="lnk" type="button" data-a="x">닫기</button></div>`;
    sheet.onclick = e => { if (e.target === sheet) return close(); const b = e.target.closest("[data-a]"); if (!b) return; ({ x: close, in: login, out: logout, del: removeAll, copy: () => (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast("주소를 복사했어요. 브라우저에 붙여 넣어 주세요")).catch(() => toast("복사가 막혔어요. 메뉴에서 브라우저로 열어 주세요")) })[b.dataset.a](); };
    document.body.append(sheet); (sheet.querySelector(".btn:not([disabled])") || sheet.querySelector(".lnk")).focus({ preventScroll: true });
    if (!user && !inApp) { const g = sheet.querySelector(".goo"), lb = g.querySelector("span"); init().then(() => { g.disabled = false; lb.textContent = "Google로 로그인"; }).catch(() => { lb.textContent = "연결하지 못했어요. 닫고 다시 열어 주세요"; }); }
  }
  document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  addEventListener("gong:change", later);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") sync(); });
  window.GSync = { open, merge, get user() { return user; }, get ok() { return ok; } };
  const b = btn(); if (b) { b.hidden = false; b.onclick = open; } render();
  if (hint()) init().catch(() => {});
})();
