#!/usr/bin/env node
/*
 * 단지별 월별 가격 흐름 (시험판, 임장기록 같은 다른 프로젝트가 읽는 용도)
 *
 *   node scripts/build_history.js        → docs/beta/data/history/
 *       index.json            구 → 파일 (25개 구)
 *       {구코드}.json         단지 찾기용(작음): 그 구의 생활권 → 단지 이름·별칭·ID, 가격 파일 위치
 *       z/{생활권id}.json      가격 데이터: 그 생활권 단지들의 평형별 월별 가격 흐름 (생활권 101개)
 *
 * "그 단지를 ○년 ○월에 샀다면 지금 팔 때 얼마 차이?" 같은 질문에 답하려고 만든다.
 *  - 대상: 생활권 후보 전체(docs/beta/data/master/zone_pool.json = 생활권 동네 범위 안 80세대 이상, 최근 12개월 거래 있음)
 *  - 평형: 59(55~66㎡) · 74(70~80) · 84(80~90) · 100+(95㎡ 이상) — 사이트 그래프와 같은 구간 (그 사이 구간은 빠짐)
 *  - 월별: [연월, 중간, 최저, 최고, 건수] — 그 달 일반 매매(해제·직거래 제외). 분양권·입주권은 따로 '분양권입주권' 월별
 *  - 지금: 4층 이상 일반 매매 최근 12개월 중 최근 3건 중간값(없으면 전체 층), 이번 달 신고분은 잠정
 *  - 가격 단위 만원. 세금·중개비·양도세는 들어 있지 않음
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "docs/beta/data/history");
const read = p => fs.readFileSync(path.join(ROOT, p), "utf8");
function runInto(win, file) { const ctx = { window: win, console }; vm.createContext(ctx); vm.runInContext(read(file), ctx); }
const median = a => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const BANDS = { "59": [55, 66], "74": [70, 80], "84": [80, 90], "100+": [95, 999] };
const key = r => r[2] * 100 + r[3];

const win = {};
runInto(win, "docs/data/index.js");
const INDEX = win.DATA_INDEX, months = INDEX.months, lastYm = months[months.length - 1];
const from12 = months[Math.max(0, months.length - 12)];
const POOL = JSON.parse(read("docs/beta/data/master/zone_pool.json"));
const MASTER = {};   // id → 마스터 항목(준공·세대수·별칭)
JSON.parse(read("docs/beta/data/master/complexes.json")).단지.forEach(x => MASTER[x.id] = x);

function monthly(rows) {
  const by = {};
  rows.forEach(r => (by[r[2]] = by[r[2]] || []).push(r[4]));
  return Object.keys(by).sort().map(m => [+m, median(by[m]), Math.min(...by[m]), Math.max(...by[m]), by[m].length]);
}

fs.mkdirSync(path.join(OUT, "z"), { recursive: true });
for (const f of fs.readdirSync(OUT)) if (/\.json$/.test(f)) fs.unlinkSync(path.join(OUT, f));
for (const f of fs.readdirSync(path.join(OUT, "z"))) fs.unlinkSync(path.join(OUT, "z", f));
const index = [];
let total = 0;
for (const [gu, code] of Object.entries(INDEX.regions["서울특별시"])) {
  if (!fs.existsSync(path.join(ROOT, `docs/data/${code}.js`))) continue;
  const w = {}; runInto(w, `docs/data/${code}.js`);
  const D = w.DATA_GU[gu];
  const CXS = D.complexes.map((c, i) => ({ i, name: c[0], dong: c[3], built: c[4] }));
  const gen = new Map(), pre = new Map();
  D.sale.forEach(r => { if (!gen.has(r[0])) gen.set(r[0], []); gen.get(r[0]).push(r); });
  (D.presale || []).forEach(r => { if (!pre.has(r[0])) pre.set(r[0], []); pre.get(r[0]).push([r[0], r[1], r[2], r[3], r[4], r[5], r[6] ? "입주권" : "분양권"]); });

  const list = [], seen = new Set();
  Object.entries(POOL.생활권).filter(([, z]) => z.구 === gu).forEach(([zk, z]) => {
    z.단지.forEach(pc => {
      if (seen.has(pc.id)) return; seen.add(pc.id);
      const cxs = (pc.실거래 || []).map(([n, d]) => CXS.find(x => x.name === n && x.dong === d)).filter(Boolean);
      if (!cxs.length) return;
      const g = [], p = []; cxs.forEach(x => { (gen.get(x.i) || []).forEach(r => g.push(r)); (pre.get(x.i) || []).forEach(r => p.push(r)); });
      const mx = MASTER[pc.id] || {};
      const item = {
        id: pc.id, 이름: pc.이름, 별칭: [...new Set(cxs.map(x => x.name))].filter(n => n !== pc.이름), 동: [...new Set(cxs.map(x => x.dong))],
        생활권: z.이름, 세대수: pc.세대수 || mx.세대수 || null, 준공: mx.준공 || cxs.map(x => x.built).filter(Boolean).sort()[0] || null, 평형: {},
      };
      for (const [bk, [lo, hi]] of Object.entries(BANDS)) {
        const gs = g.filter(r => r[1] >= lo && r[1] < hi), ps = p.filter(r => r[1] >= lo && r[1] < hi);
        if (!gs.length && !ps.length) continue;
        const o = {};
        if (gs.length) {
          const r12 = gs.filter(r => r[2] >= from12).sort((a, b) => key(a) - key(b));
          const up = r12.filter(r => r[5] >= 4), use = (up.length >= 1 ? up : r12).slice(-3);
          if (use.length) {
            const last = use[use.length - 1];
            o.지금 = { 시세: median(use.map(r => r[4])), 건수: use.length, 기준: up.length ? "4층 이상 일반 매매 최근 3건 중간값" : "전체 층 일반 매매 최근 3건 중간값", 최근거래: [key(last), last[4], last[5]], 잠정: last[2] === lastYm };
          }
          o.월별 = monthly(gs);
        }
        if (ps.length) o.분양권입주권 = { 월별: monthly(ps), 구분: [...new Set(ps.map(r => r[6]))] };
        item.평형[bk] = o;
      }
      if (Object.keys(item.평형).length) list.push(item);
    });
  });
  total += list.length;
  const zoneIdOf = name => { const e = Object.entries(POOL.생활권).find(([, z]) => z.구 === gu && z.이름 === name); return e ? e[0] : null; };
  const byZone = new Map(); list.forEach(c => { if (!byZone.has(c.생활권)) byZone.set(c.생활권, []); byZone.get(c.생활권).push(c); });
  const lookup = [];
  const common = {
    출처: ["국토부 아파트 매매 실거래가(docs/data, 계약일 기준, 해제·직거래 제외)", "단지 목록·세대수: 단지 마스터(K-apt, docs/beta/data/master)"],
    기준일: { 자료: lastYm, 시작월: months[0], 갱신: INDEX.updated }, 만든곳: "scripts/build_history.js",
  };
  let zoneKB = 0;
  for (const [zname, cs] of byZone) {
    const zid = zoneIdOf(zname) || (gu + "-" + zname), file = `z/${zid}.json`;
    cs.sort((a, b) => (b.세대수 || 0) - (a.세대수 || 0));
    fs.writeFileSync(path.join(OUT, file), JSON.stringify({
      설명: `${gu} ${zname} 단지별 월별 가격 흐름. '월별' = [연월, 중간, 최저, 최고, 건수] (그 달 일반 매매, 해제·직거래 제외, 만원). '지금'은 최근 12개월 중 최근 3건 중간값. '분양권입주권'은 분양권·입주권 거래(일반 매매와 따로).`,
      ...common, 평형구간: { "59": "전용 55~66㎡", "74": "전용 70~80㎡", "84": "전용 80~90㎡", "100+": "전용 95㎡ 이상" },
      주의: ["자료는 " + months[0] + " 이후 거래만 있음(그 이전 매수 시점은 계산 불가)", `마지막 달(${lastYm})은 신고기한(30일)이 남아 거래가 덜 들어온 잠정`, "세금·중개비·양도세·대출이자는 들어 있지 않음"],
      구: gu, 생활권: zname, 생활권id: zid, 단지: cs,
    }));
    const kb = Math.round(fs.statSync(path.join(OUT, file)).size / 1024); zoneKB = Math.max(zoneKB, kb);
    lookup.push({ 생활권: zname, 생활권id: zid, 가격파일: file, KB: kb, 단지: cs.map(c => ({ id: c.id, 이름: c.이름, 별칭: c.별칭.length ? c.별칭 : undefined, 동: c.동.join("·"), 준공: c.준공, 세대수: c.세대수 })) });
  }
  fs.writeFileSync(path.join(OUT, `${code}.json`), JSON.stringify({
    설명: `${gu}에서 단지를 찾는 목록. 단지 이름(또는 별칭)을 찾은 뒤, 그 생활권의 '가격파일'을 열어 단지 id로 가격 흐름을 읽는다.`,
    ...common, 구: gu, 구코드: code, 생활권: lookup,
  }));
  index.push({ 구: gu, 구코드: code, 파일: `${code}.json`, 단지수: list.length, 생활권수: lookup.length, 최대가격파일KB: zoneKB, KB: Math.round(fs.statSync(path.join(OUT, `${code}.json`)).size / 1024) });
}
fs.writeFileSync(path.join(OUT, "index.json"), JSON.stringify({
  설명: "단지별 월별 가격 흐름 파일 목록. 구 이름으로 파일을 찾고, 그 파일 안에서 단지 이름(이름·별칭)을 찾는다.",
  출처: ["국토부 아파트 매매 실거래가"], 기준일: { 자료: lastYm, 시작월: months[0], 갱신: INDEX.updated }, 만든곳: "scripts/build_history.js", 구: index,
}));
console.log(`단지 ${total}곳 · ${index.length}개 구 · 생활권 파일 ${index.reduce((t, x) => t + x.생활권수, 0)}개 · 구 목록 최대 ${Math.max(...index.map(x => x.KB))}KB · 생활권 가격 파일 최대 ${Math.max(...index.map(x => x.최대가격파일KB))}KB`);
