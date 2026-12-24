// 아파트PT — 화면의 칸(카드)을 사진으로 저장 (g.js 다음에 불러옴, lib/html2canvas는 저장할 때만 받음)
const SHOT = (() => {
  const css = document.createElement("style");
  css.textContent = `.shot{position:absolute;left:-9999px;top:0;padding:14px;background:var(--bg)}
.shot .card{margin:0 0 12px}
.shot .src{margin:0;padding:0 4px;color:var(--sub);font-size:11.5px;line-height:1.6}
.shot .tw{overflow:visible}.shot .tw th{position:static!important}.shot .tw thead th span.n{display:block;overflow:visible}
.sv{float:right;display:inline-flex;align-items:center;gap:5px;min-height:34px;margin:-5px -6px 4px 8px;padding:0 11px;border:1px solid var(--line);border-radius:10px;background:none;color:var(--txt);font:600 12.5px/1 var(--sans);letter-spacing:0}
.sv svg{width:15px;height:15px}.sv:disabled{opacity:.5}`;
  document.head.append(css);
  const IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/></svg>';
  // 카드 제목 옆 저장 버튼
  const btn = name => `<button class="sv" type="button" data-shot="${G.esc(name)}" aria-label="${G.esc(name)} 이미지로 저장">${IC}저장</button>`;
  // 화면에만 필요한 것(버튼·안내)을 떼고, 그래프 색(변수)을 실제 색으로 바꾼 복사본
  function clone(el) {
    const c = el.cloneNode(true), P = ["fill", "stroke", "font-size", "font-family", "font-weight"];
    const A = el.querySelectorAll("svg[role=img],svg[role=img] *"), B = c.querySelectorAll("svg[role=img],svg[role=img] *");
    A.forEach((x, i) => { const q = getComputedStyle(x); P.forEach(p => B[i].style.setProperty(p, q.getPropertyValue(p))); });
    c.querySelectorAll(".sv,.mt,.mtn,.per,.tkh,.tkt,.tkl,.swipe,.txb,.noshot,.lg .off").forEach(x => x.remove());
    c.querySelectorAll("[id]").forEach(x => x.removeAttribute("id")); c.removeAttribute("id");
    return c;
  }
  const lib = () => window.html2canvas ? Promise.resolve() : new Promise((ok, no) => { const j = document.createElement("script"); j.src = "lib/html2canvas.min.js"; j.onload = ok; j.onerror = no; document.head.append(j); });
  // box(.shot)를 사진으로: 휴대폰은 공유 창(사진 저장·카톡), 컴퓨터는 내려받기
  async function save(box, name, scale) {
    document.body.append(box);
    try {
      await lib(); await document.fonts.ready;
      const cv = await html2canvas(box, { scale: scale || 2, backgroundColor: getComputedStyle(document.body).backgroundColor, logging: false }), bl = await new Promise(r => cv.toBlob(r, "image/png"));
      const file = new File([bl], name.replace(/[^가-힣A-Za-z0-9_]/g, "") + ".png", { type: "image/png" });
      if (matchMedia("(pointer:coarse)").matches && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === "AbortError") return false; }   // 공유 창을 못 열면 내려받기로
      }
      const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      G.toast("이미지로 저장했어요"); return true;
    } catch (e) { console.warn(e); G.toast("이미지를 만들지 못했어요. 다시 눌러 주세요"); return false; }
    finally { box.remove(); }
  }
  // 카드 하나를 보이는 그대로. 옆으로 넘기는 표는 끝까지 다 나오게 폭을 넓힘
  async function card(b, foot) {
    const el = b.closest("section.card"); if (el.querySelector(".skel")) return G.toast("계산하는 중이에요. 잠시 뒤 다시 눌러 주세요");
    b.disabled = true;
    const box = document.createElement("div"), tw = el.querySelector(".tw"); box.className = "shot";
    box.style.width = Math.max(el.offsetWidth, tw ? tw.scrollWidth + 2 : 0) + 28 + "px";
    box.append(clone(el)); box.insertAdjacentHTML("beforeend", `<p class="src">${foot}</p>`);
    await save(box, b.dataset.shot, 3); b.disabled = false;
  }
  return { btn, clone, save, card };
})();
