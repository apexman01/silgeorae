// 로그인(구글) + 관심 목록·내 집 계정 저장. Firebase(Auth·Firestore)를 쓰며, 로그인하지 않으면 아무것도 서버로 보내지 않는다.
// - 맨 위 검정 바 오른쪽에 '로그인' 글자(로그인하면 이름 첫 글자 원)를 만든다.
// - 서버에 올리는 것: 관심 목록(fav), 내 집(mine), 가고 싶은 집(target), 등급(plan), 알림 설정(notify). 자본·소득 같은 입력값은 올리지 않는다.
// - Firebase 라이브러리는 로그인 버튼을 누르거나, 전에 로그인한 기기에서만 불러온다(첫 화면을 가볍게 유지).
(function () {
  const CFG = window.APT_FIREBASE;
  if (!CFG) return;
  const V = "10.12.2";
  const LS = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };
  const KEYS = { fav: "silgeorae_fav_v1", mine: "silgeorae_mine_v1", target: "silgeorae_target_v1" };
  const HINT = "apt_auth_hint";   // 전에 로그인한 기기 표시
  try { if (localStorage.getItem("apt_auth_hint")) document.documentElement.classList.add("apt-in"); } catch (e) {}   // 로그인 확인 전에도 문구가 깜빡이지 않게 미리 켬
  const inApp = /Instagram|FBAN|FBAV|KAKAOTALK|NAVER\(inapp|; wv\)|Line\//i.test(navigator.userAgent || "");
  let auth = null, db = null, user = null, ready = null, merging = false, pushT = null, menuEl = null, btn = null;
  const toast = m => { try { if (window.X && X.toast) return X.toast(m); } catch (e) {} };
  const json = k => { try { return JSON.parse(LS.get(KEYS[k])); } catch (e) { return null; } };
  const loadScript = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("load " + src)); document.head.appendChild(s); });

  function init() {
    if (ready) return ready;
    const b = `https://www.gstatic.com/firebasejs/${V}/`;
    ready = loadScript(b + "firebase-app-compat.js").then(() => loadScript(b + "firebase-auth-compat.js")).then(() => loadScript(b + "firebase-firestore-compat.js")).then(() => {
      firebase.initializeApp(CFG); auth = firebase.auth(); auth.languageCode = "ko"; db = firebase.firestore();
      auth.onAuthStateChanged(onUser);
    }).catch(e => { ready = null; throw e; });
    return ready;
  }

  // ---- 합치기: 이 기기 목록 + 계정 목록(같은 id는 한 번만) ----
  const mergeList = (a, b) => { const seen = new Set(), out = []; [].concat(a || [], b || []).forEach(x => { if (x && x.id && !seen.has(x.id)) { seen.add(x.id); out.push(x); } }); return out; };
  const selList = v => v ? (Array.isArray(v.list) ? v.list : v.id ? [v.area ? { id: v.id, area: v.area } : { id: v.id }] : []) : [];
  const hasSel = v => selList(v).length > 0;
  function mergeSel(l, c, max) {
    if (!hasSel(l)) return hasSel(c) ? c : (l || null);
    if (!hasSel(c)) return l;
    const list = mergeList(selList(l), selList(c)).slice(0, max), o = Object.assign({}, c, l, { list });
    if (o.id && !list.some(x => x.id === o.id)) o.id = list[0].id;
    if (Array.isArray(o.cmp)) o.cmp = o.cmp.filter(id => list.some(x => x.id === id));
    return o;
  }
  function localFav() { const f = json("fav"); return f && f.v === 1 ? f : { v: 1, zone: [], cx: [], t: 0 }; }
  function applyFav(f) {
    if (window.Fav && Fav.replace) { Fav.replace(f); try { Fav.refresh(); } catch (e) {} } else { LS.set(KEYS.fav, JSON.stringify(f)); window.dispatchEvent(new CustomEvent("fav:change")); }
  }
  async function pullMerge() {
    merging = true;
    try {
      const ref = db.collection("users").doc(user.uid), snap = await ref.get(), cloud = snap.exists ? snap.data() : {};
      const lf = localFav(), cf = cloud.fav || {};
      const fav = { v: 1, zone: mergeList(lf.zone, cf.zone), cx: mergeList(lf.cx, cf.cx), t: Date.now() };
      // 내 집(최대 3)·가고 싶은 집(최대 5)은 목록끼리 합침. 활성/보고 있는 단지(id)는 이 기기 것을 우선
      const lm = json("mine"), lt = json("target");
      const mine = mergeSel(lm, cloud.mine, 3), target = mergeSel(lt, cloud.target, 5);
      let changedMine = false;
      if (mine && JSON.stringify(mine) !== JSON.stringify(lm)) { LS.set(KEYS.mine, JSON.stringify(mine)); changedMine = true; }
      if (target && JSON.stringify(target) !== JSON.stringify(lt)) { LS.set(KEYS.target, JSON.stringify(target)); changedMine = true; }
      applyFav(fav);
      const payload = { fav, mine, target, t: Date.now() };
      if (!snap.exists) { payload.plan = "free"; payload.notify = false; payload.created = Date.now(); }
      await ref.set(payload, { merge: true });
      if (changedMine && /(mine|fav)\.html/.test(location.pathname) && !sessionStorage.getItem("apt_sync_reload")) { sessionStorage.setItem("apt_sync_reload", "1"); location.reload(); }
    } catch (e) { console.error(e); toast("계정 저장 연결에 실패했어요. 잠시 뒤 다시 시도해 주세요."); }
    finally { merging = false; }
  }
  function push() {
    if (!user || !db || merging) return;
    clearTimeout(pushT);
    pushT = setTimeout(() => {
      db.collection("users").doc(user.uid).set({ fav: localFav(), mine: json("mine"), target: json("target"), t: Date.now() }, { merge: true }).catch(e => console.error(e));
    }, 800);
  }

  // ---- 로그인·로그아웃·삭제 ----
  async function login() {
    if (inApp) { toast("지금은 앱 안에서 열려 있어 로그인이 막힙니다. 오른쪽 위 ⋯ → 기본 브라우저로 열기 후 로그인해 주세요."); return; }
    try {
      await init();
      const p = new firebase.auth.GoogleAuthProvider();
      p.setCustomParameters({ prompt: "select_account" });
      try { await auth.signInWithPopup(p); }
      catch (e) {
        if (e && (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment")) await auth.signInWithRedirect(p);
        else if (e && (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request")) return;
        else throw e;
      }
    } catch (e) { console.error(e); toast("로그인하지 못했어요. 브라우저 팝업 차단을 풀고 다시 눌러 주세요."); }
  }
  async function logout() { try { await init(); await auth.signOut(); LS.del(HINT); toast("로그아웃했어요. 이 기기의 목록은 그대로 남아 있어요."); } catch (e) { console.error(e); } closeMenu(); }
  async function deleteAccount() {
    if (!confirm("계정과 서버에 저장된 내 데이터(관심 목록 등)를 모두 삭제합니다.\n이 기기에 있는 목록은 남습니다. 계속할까요?")) return;
    try {
      await init();
      const u = auth.currentUser, ref = db.collection("users").doc(u.uid);
      const run = async () => { await ref.delete(); await u.delete(); };
      try { await run(); }
      catch (e) {
        if (e && e.code === "auth/requires-recent-login") { const p = new firebase.auth.GoogleAuthProvider(); await u.reauthenticateWithPopup(p); await run(); } else throw e;
      }
      LS.del(HINT); toast("계정과 서버 데이터를 삭제했어요.");
    } catch (e) { console.error(e); toast("삭제하지 못했어요. 다시 시도해 주세요."); }
    closeMenu();
  }

  // ---- 화면 ----
  function render() {
    document.documentElement.classList.toggle("apt-in", !!user);   // 저장 안내 문구가 이 클래스로 바뀜(.sv-on/.sv-off)
    if (!btn) return;
    if (user) {
      const n = (user.displayName || user.email || "?").trim();
      btn.textContent = n.charAt(0).toUpperCase(); btn.className = "xlogin on"; btn.setAttribute("aria-label", "내 계정 메뉴");
    } else { btn.textContent = "로그인"; btn.className = "xlogin"; btn.setAttribute("aria-label", "구글로 로그인"); }
  }
  function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } }
  function openMenu() {
    closeMenu();
    menuEl = document.createElement("div"); menuEl.className = "xmenu";
    const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    menuEl.innerHTML = `<div class="who"><b>${esc(user.displayName || "내 계정")}</b><small>${esc(user.email || "")}</small></div><p>관심 목록과 내 집이 이 계정에 저장됩니다. 자본·소득 입력값은 서버에 올리지 않습니다.</p><button type="button" data-a="out">로그아웃</button><button type="button" data-a="del" class="dng">계정·서버 데이터 삭제</button>`;
    menuEl.onclick = e => { const a = e.target.dataset && e.target.dataset.a; if (a === "out") logout(); else if (a === "del") deleteAccount(); e.stopPropagation(); };
    document.body.appendChild(menuEl);
    setTimeout(() => document.addEventListener("click", function h(e) { if (menuEl && !menuEl.contains(e.target) && e.target !== btn) { closeMenu(); document.removeEventListener("click", h); } }), 0);
  }
  function onUser(u) {
    user = u || null; render(); closeMenu();
    if (user) { LS.set(HINT, "1"); pullMerge(); }
    window.dispatchEvent(new CustomEvent("apt:user", { detail: user ? { uid: user.uid } : null }));
  }
  function build() {
    const bar = document.querySelector(".brandbar"); if (!bar) return;
    btn = document.createElement("button"); btn.type = "button";
    btn.onclick = () => { if (user) (menuEl ? closeMenu() : openMenu()); else login(); };
    bar.appendChild(btn); render();
    const st = document.createElement("style");
    st.textContent = `.xlogin{margin-left:auto;background:none;border:1.5px solid #3a3f47;color:#d3f60b;font:inherit;font-size:13px;font-weight:700;border-radius:999px;min-height:34px;padding:0 14px;cursor:pointer}
.xlogin.on{width:34px;padding:0;background:#d3f60b;color:#0f1013;border-color:#d3f60b;font-size:15px}
.xmenu{position:fixed;top:58px;right:12px;z-index:90;width:min(300px,calc(100vw - 24px));background:#fff;color:#1d1f23;border:1px solid #e1e4e8;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.2);padding:12px;font-family:inherit}
.xmenu .who b{display:block;font-size:15px}.xmenu .who small{display:block;color:#5b616b;font-size:12.5px;margin-top:2px;word-break:break-all}
.xmenu p{font-size:12.5px;color:#5b616b;line-height:1.5;margin:8px 0}
.xmenu button{display:block;width:100%;min-height:40px;margin-top:6px;border:1px solid #d5d9de;background:#fff;border-radius:10px;font:inherit;font-size:14px;cursor:pointer;color:#1d1f23}
.xmenu button.dng{color:#c0392b;border-color:#efc6c0}`;
    document.head.appendChild(st);
    if (LS.get(HINT)) init().catch(() => {});   // 전에 로그인한 기기: 로그인 상태를 되살리려고 미리 불러옴
  }
  window.addEventListener("fav:change", push);
  window.AptSync = { push, login, logout, get user() { return user; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(build, 0)); else setTimeout(build, 0);
})();
