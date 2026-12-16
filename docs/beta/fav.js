// 관심 목록(관심 생활권 · 관심 아파트) — 지금은 이 기기(localStorage)에만 저장.
// 나중에 로그인(Firebase)을 붙이면 Fav.snapshot()/Fav.replace()로 계정과 맞춘다. 화면은 이 파일의 함수만 쓴다.
const Fav = (() => {
  const K = "silgeorae_fav_v1";
  const empty = () => ({ v: 1, zone: [], cx: [], t: 0 });
  let D = empty();
  try { const s = JSON.parse(localStorage.getItem(K)); if (s && s.v === 1) D = Object.assign(empty(), s); } catch (e) {}
  const L = kind => (kind === "zone" ? D.zone : D.cx);
  const save = () => { D.t = Date.now(); try { localStorage.setItem(K, JSON.stringify(D)); } catch (e) {} window.dispatchEvent(new CustomEvent("fav:change")); };
  const has = (kind, id) => L(kind).some(x => x.id === id);
  // item: {id, ...표시용 사본(이름·구 등)}
  function toggle(kind, item) {
    const l = L(kind), i = l.findIndex(x => x.id === item.id);
    if (i >= 0) l.splice(i, 1); else l.unshift(Object.assign({ at: Date.now() }, item));
    save(); return i < 0;
  }
  const list = kind => L(kind).slice();
  // 관심 탭(fav.html)의 × 개별 삭제 · 전체 삭제
  function remove(kind, id) { const l = L(kind), i = l.findIndex(x => x.id === id); if (i < 0) return false; l.splice(i, 1); save(); return true; }
  function clear(kind) { if (kind === "zone" || kind === "cx") L(kind).length = 0; else { D.zone = []; D.cx = []; } save(); }
  const snapshot = () => JSON.parse(JSON.stringify(D));
  const replace = d => { if (d && d.v === 1) { D = Object.assign(empty(), d); save(); } };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // 별 모양 span을 만들어 주는 함수 (누르면 이 기기 목록에 넣고 뺌)
  function star(kind, item) {
    const on = has(kind, item.id);
    return `<span class="fstar${on ? " on" : ""}" role="button" tabindex="0" aria-pressed="${on}" aria-label="관심 ${on ? "해제" : "등록"}" data-fk="${kind}" data-fi="${esc(JSON.stringify(item))}">${on ? "★" : "☆"}</span>`;
  }
  function refresh() { document.querySelectorAll(".fstar").forEach(e => { let it; try { it = JSON.parse(e.dataset.fi); } catch (x) { return; } const on = has(e.dataset.fk, it.id); e.classList.toggle("on", on); e.textContent = on ? "★" : "☆"; e.setAttribute("aria-pressed", on); }); }
  function act(e) {
    const s = e.target.closest && e.target.closest(".fstar"); if (!s) return;
    e.preventDefault(); e.stopPropagation();
    let it; try { it = JSON.parse(s.dataset.fi); } catch (x) { return; }
    const added = toggle(s.dataset.fk, it); refresh();
    if (window.X && X.toast) X.toast(added ? "관심 목록에 넣었어요 (아래 관심 탭에서 볼 수 있어요)" : "관심 목록에서 뺐어요");
  }
  document.addEventListener("click", act, true);
  document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("fstar")) act(e); }, true);
  const st = document.createElement("style");
  st.textContent = ".fstar{display:inline-flex;align-items:center;justify-content:center;min-width:36px;min-height:36px;font-size:21px;line-height:1;color:#b6bcc4;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent}.fstar.on{color:#e0a800}";
  document.head.appendChild(st);
  return { has, toggle, list, remove, clear, star, refresh, snapshot, replace };
})();
window.Fav = Fav;   // 다른 스크립트(sync.js·내집마련)에서 window.Fav 로 찾을 수 있게
