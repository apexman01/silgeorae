// 내 집(최대 3, 활성 1) · 가고 싶은 집(최대 5, 비교 2) 목록에 넣기 — 내집마련(mine.html)과 같은 저장 모양.
// 아파트 지도·챗봇처럼 mine.html 밖에서 단지를 담을 때 씀. item = { id: "구|생활권|단지", name, gu, zone, area }
const Lists = (() => {
  const MK = "silgeorae_mine_v1", TK = "silgeorae_target_v1", MAXM = 3, MAXT = 5;
  const get = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} if (window.AptSync) AptSync.push(); };
  const listOf = (v, withArea) => (v.list || (v.id ? [withArea ? { id: v.id, area: v.area } : { id: v.id }] : [])).filter(x => x && x.id);
  const fav = it => { if (window.Fav && !Fav.has("cx", it.id)) Fav.toggle("cx", { id: it.id, gu: it.gu, zone: it.zone, name: it.name }); };
  // 결과: "added" | "exists" | "full"
  function addTarget(it) {
    const v = get(TK), list = listOf(v);
    if (list.some(x => x.id === it.id)) return "exists";
    if (list.length >= MAXT) return "full";
    list.push({ id: it.id }); const cmp = (v.cmp || []).filter(id => list.some(x => x.id === id)); if (cmp.length < 2) cmp.push(it.id);
    set(TK, { id: it.id, list, cmp }); fav(it); return "added";
  }
  // 내 집 목록에 넣고 활성으로 (이미 있으면 활성만)
  function addMine(it) {
    const v = get(MK), list = listOf(v, true);
    let m = list.find(x => x.id === it.id), r = "exists";
    if (!m) { if (list.length >= MAXM) return "full"; m = { id: it.id, area: it.area || "84" }; list.push(m); r = "added"; }
    set(MK, { id: m.id, area: m.area, list }); return r;
  }
  const count = () => ({ mine: listOf(get(MK)).length, target: listOf(get(TK)).length });
  return { addTarget, addMine, count, MAXM, MAXT };
})();
window.Lists = Lists;
