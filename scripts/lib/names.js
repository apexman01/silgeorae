/*
 * 단지 이름 비교 규칙 (실거래 단지명 ↔ K-apt 단지명) — build_master.js와 check_master.js가 같이 씀
 *
 * 같은 단지인지 0~100점. 60점 이상이면 같은 단지로 봄.
 *  1) 앞에 붙은 동네 이름 떼기: 그 구의 모든 동 이름 + 구 이름 (예: '고덕아르테온' → '아르테온').
 *     (예전에는 그 단지의 '자기 동' 이름만 떼서, 상일동 단지의 '고덕' 접두어가 남아 이름이 비슷해 보였음)
 *  2) 브랜드(아이파크·푸르지오·래미안·힐스테이트·자이 …)와 나머지('핵심 이름')를 나눔
 *  3) 브랜드가 서로 다르면 다른 단지 (센트럴푸르지오 ≠ 센트럴아이파크)
 *  4) 핵심 이름이 한쪽만 비어 있으면 다른 단지 (고덕아이파크 ≠ 고덕센트럴아이파크 ≠ 고덕숲아이파크)
 *  5) 핵심 이름 비교: 같음 > 한쪽이 다른 쪽에 포함(길이 절반 이상) > 글자 유사도 0.6 이상 (브랜드 글자는 빼고 비교)
 *  6) '1단지↔2단지'처럼 숫자가 다르면 0점
 *  7) (ctx를 주면) 동네 이름을 떼야 같아지는 '느슨한' 연결은 두 가지를 더 확인
 *       - 준공 연도(실거래 준공 vs K-apt 사용승인)가 4년 넘게 다르면 0점
 *       - 법정동이 다르면 0점 (가양1차보람더하임 ≠ 염창1차보람더하임, 현대 ≠ 공릉현대)
 *     동네 이름 떼기 없이도 이름이 똑같은 연결(exact)은 이 확인을 건너뜀
 */
const BRANDS = ["e편한세상", "아이파크", "푸르지오", "래미안", "힐스테이트", "롯데캐슬", "센트레빌", "한라비발디", "호반써밋", "꿈에그린", "디에이치", "리슈빌", "아너스빌", "데시앙", "포레나", "아크로", "더샵", "두산위브", "위브", "자이", "sk뷰", "써밋", "캐슬"].sort((a, b) => b.length - a.length);
const digits = s => (String(s).match(/\d+/g) || []).map(Number);
const dkey = d => String(d || "").replace(/\d+가$/, "");

function bigrams(s) { const a = []; for (let i = 0; i < s.length - 1; i++) a.push(s.slice(i, i + 2)); return a; }
function dice(a, b) { const A = bigrams(a), B = bigrams(b); if (!A.length || !B.length) return 0; let m = 0; const bb = B.slice(); A.forEach(x => { const i = bb.indexOf(x); if (i >= 0) { m++; bb.splice(i, 1); } }); return 2 * m / (A.length + B.length); }

// 구의 동네 이름 목록(동 이름에서 '동'·'N가' 뗌, 2글자 이상) + 구 이름. 긴 것부터.
function makeStems(gu, kaptList) {
  const set = new Set();
  (kaptList || []).forEach(k => { const d = dkey(k.dong).replace(/동$/, ""); if (d.length >= 2) set.add(d); });
  const g = String(gu || "").replace(/구$/, ""); if (g.length >= 2) set.add(g);
  return [...set].sort((a, b) => b.length - a.length);
}
function clean(s, stems) {
  let t = String(s || "").toLowerCase().replace(/[\s()·.,'’\-_&\[\]]/g, "")
    .replace(/에스케이/g, "sk").replace(/ipark/g, "아이파크").replace(/이편한세상|e-편한세상/g, "e편한세상").replace(/엘지/g, "lg")
    .replace(/아파트|apt|임대|분양|신시가지|서울|총세대기준/g, "").replace(/제(\d)/g, "$1").replace(/(\d+)(단지|차)/g, "$1");
  for (const st of stems || []) if (t.startsWith(st) && t.length - st.length >= 2) { t = t.slice(st.length); break; }
  return t;
}
function parts(t) {   // 브랜드 목록 + 핵심 이름
  let core = t; const brands = [];
  for (const b of BRANDS) if (core.includes(b)) { brands.push(b); core = core.replace(b, ""); }
  return { brands: brands.sort(), core };
}
function baseScore(t, k, stems) {
  const a = clean(t, stems), b = clean(k, stems);
  if (!a || !b) return { s: 0, coreLen: 0 };
  const td = digits(String(t).replace(/\(.*?\)/g, "")), kd = digits(String(k).replace(/\(.*?\)/g, ""));
  if (td.length && kd.length && !td.every(x => kd.includes(x))) return { s: 0, coreLen: 0 };   // 1단지 ↔ 2단지 같은 오연결 막기
  const A = parts(a), B = parts(b), coreLen = Math.min(A.core.length, B.core.length);
  if (a === b) return { s: 100, coreLen };
  const pen = td.length !== kd.length ? 8 : 0;
  if (A.brands.length && B.brands.length && A.brands.join() !== B.brands.join()) return { s: 0, coreLen };   // 브랜드가 다르면 다른 단지
  if (!A.core || !B.core) return { s: 0, coreLen };                                                          // 한쪽이 브랜드뿐이면 완전히 같을 때만(위에서 처리)
  if (A.core === B.core) return { s: 92 - pen, coreLen };
  const [sh, lo] = A.core.length <= B.core.length ? [A.core, B.core] : [B.core, A.core];
  if (sh.length >= 2 && lo.includes(sh) && sh.length / lo.length >= 0.5) return { s: 88 - (lo.length - sh.length) * 2 - pen, coreLen };
  const d = dice(A.core, B.core);
  return { s: d >= 0.6 ? Math.round(45 + 40 * d - pen) : 0, coreLen };
}
function pairScore(t, k, stems, ctx) {
  const { s, coreLen } = baseScore(t, k, stems);
  if (!s || !ctx || clean(t, []) === clean(k, [])) return s;   // 이름이 그대로 같으면 확인 생략
  if (ctx.tYear && ctx.kYear && Math.abs(ctx.tYear - ctx.kYear) > 3) return 0;
  if (ctx.tDong && ctx.kDong && dkey(ctx.tDong) !== dkey(ctx.kDong)) return 0;   // 동네 이름을 떼야 같아지는 연결은 법정동도 같아야 함 (가양1차보람더하임 ≠ 염창1차보람더하임)
  return s;
}
module.exports = { makeStems, pairScore, clean, parts, dice, digits, dkey };
