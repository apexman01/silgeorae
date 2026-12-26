#!/usr/bin/env node
/*
 * 시험판 새 기능(지도 홈·상승/하락·내 집 진단·시세 그룹)용 자료 만들기
 *
 *   node scripts/build_beta.js            → docs/gongryak/data/x/ (시험판)
 *   node scripts/build_beta.js --out docs/data/x --no-patch   (정식 반영 시)
 *
 * 만드는 파일 (docs/data/·summary/ 형식은 건드리지 않음, 새 파일만)
 *  - map.json  : 서울 25개 구 SVG 경계 (data/geo/seoul_gu_2013.geojson → 화면 좌표)
 *  - gu.json   : 구별 84㎡ 월별 시세(3개월 이동 중간값, 매매·전세 신규) + 전고점·전저점·회복률·전세가율
 *  - cx.json   : 생활권별 대표 단지(시세 요약 파일과 같은 단지) 59·84㎡ 지표
 *  - cx_pool.json : 생활권 후보 전체 중 대표가 아닌 단지(zone_pool.json) — cx.json과 같은 지표, 내집마련 검색용
 *  - apt.json  : 아파트 지도·챗봇용 단지 목록 + 법정동 안 대략 위치(data/geo/seoul_dong_2015_simple.geojson)
 *  - gap.json  : 매전갭 화면용 — 오늘의 갭 + 하락기(22.08~23.12) 갭 복기 + 생활권별 갭 중간값
 *  - trade.json: 거래 잘되는 아파트용 — 단지별 59·84㎡ 달마다 매매 건수
 *  - all.json  : 상승·하락·매전갭의 단지 검색용 — 서울 모든 단지(생활권 밖·작은 단지·거래 없는 K-apt 단지 포함)
 *       시세 = 4층 이상 매매(분양권·입주권 포함) 최근 12개월 중 최근 3건 중간값 (4층 이상이 없으면 전체 층)
 *       전고점 = 2021~2022년 일반 매매 최고가, 전저점 = 전고점 이후 일반 매매 최저가(2건 이상이면 가장 낮은 1건은 급매로 보고 제외)
 *         분양권·입주권은 분양가·조합원 가격이라 사이클 판단에서 뺌. 판단 못 하면 사이클 = {판정:"불가", 이유}
 *         이유: 신축(21~22 일반 매매 2건 미만 + 분양권 거래 있음/2021년 이후 준공) · 입주권(거래의 절반 이상이 입주권)
 *               · 신축입주권(입주권 위주였지만 이미 준공: 준공(사용승인) 연월 ≤ 자료 기준월이거나 일반 매매가 있음)
 *                 준공 연월 = data/master/kapt_usedate.json(K-apt 자동) → data/master/usedate.json(손 확인) 순. 연도만 알면 그 해가 기준월보다 앞일 때만 준공으로 봄
 *               · 거래부족(구축인데 21~22 일반 매매 2건 미만, 또는 전고점 뒤 거래 없음) · 저≥고
 *  - 마지막 달(자료의 마지막 월)은 신고기한(30일)이 남아 '잠정'. 구 대표 숫자(현재·회복률·전세가율)는 그 직전 달(확정월) 기준
 *       전세 = 신규 계약 4층 이상 최근 6개월 중간값(3건 미만이면 12개월, 같은 보증금 3건 이상 반복=임대 물량 제외)
 *       월별 = 월별 중간값 [연월, 만원] (그래프용)
 *  - 생활권 서열 2가지: 대장(84㎡ 12개월 최고가 중 최대) / 중간(대표 단지 84㎡ 시세의 중간값)
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const argVal = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const OUT = path.resolve(ROOT, argVal("--out") || "docs/gongryak/data/x");
const USE_PATCH = !args.includes("--no-patch");
const SUMMARY = path.resolve(ROOT, USE_PATCH ? "docs/gongryak/data/summary" : "docs/data/summary");

const AREAS = { "84": [80, 90], "59": [55, 66] };   // 서울 기준선(사이클·구별)용 좁은 구간
const AREAS_GU = { "59": [55, 66], "74": [70, 80], "100": [95, 999] };   // 구별 지도의 다른 평형(84는 AREAS["84"]=80~90)
const AREAS_CX = { "84": [70, 95], "59": [50, 70] };   // 단지 대표 평형 구간(넓힘): 84=전용 70~95㎡, 59=50~70㎡ (대형 95㎡↑은 제외)
const norm = s => String(s).replace(/\s+/g, "").toLowerCase();
const read = p => fs.readFileSync(path.join(ROOT, p), "utf8");
function runInto(win, file) { const ctx = { window: win, console }; vm.createContext(ctx); vm.runInContext(read(file), ctx); }
const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const key = r => r[2] * 100 + r[3];

const win = {};
runInto(win, "docs/data/index.js");
runInto(win, "docs/lifezones.js");
if (USE_PATCH && fs.existsSync(path.join(ROOT, "data/site/lifezones_patch.js"))) runInto(win, "data/site/lifezones_patch.js");
const INDEX = win.DATA_INDEX, LZ = win.LIFEZONES;
const MASTER = {}, MASTER_BY_ZONE = {};   // 단지 마스터 (id·세대수) · 생활권별 목록(가격순 선정 결과, build_master.js가 순서까지 정함)
const MASTER_FILE = path.join(ROOT, "docs/gongryak/data/master/complexes.json");
if (USE_PATCH && fs.existsSync(MASTER_FILE)) JSON.parse(fs.readFileSync(MASTER_FILE, "utf8")).단지.forEach(x => {
  MASTER[x.구 + "|" + x.생활권이름 + "|" + x.이름] = x;
  (MASTER_BY_ZONE[x.구 + "|" + x.생활권이름] = MASTER_BY_ZONE[x.구 + "|" + x.생활권이름] || []).push(x);
});
const months = INDEX.months, lastYm = months[months.length - 1];
const idxOf = {}; months.forEach((m, i) => idxOf[m] = i);
const from6 = months[Math.max(0, months.length - 6)], from12 = months[Math.max(0, months.length - 12)];
const PEAK_FROM = 202101, PEAK_TO = 202212;
const MIN_SOLD = 3;   // 하락기 거래가 이보다 적으면 하락기 성적을 매기지 않음 (1~2건으로 순위가 튀는 것 방지)
const DOWN = [202208, 202312];   // 하락기: 모든 화면이 같이 쓰는 고정 기간(2026-12-24 사용자 확정). 바꿀 때는 여기만 고치면 됨
// 최근 한 달 = 자료 갱신일까지 30일
const FROM30 = (() => { const d = new Date(INDEX.updated + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 29); return +d.toISOString().slice(0, 10).replace(/-/g, ""); })();
// 준공(사용승인) 연월 YYYYMM: K-apt 자동(전체 날짜) → 손 확인 파일(예정 제외)
const USE_YM = {};
{
  const rd = f => { const p = path.join(ROOT, f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")).단지 || {} : {}; };
  for (const [id, v] of Object.entries(rd("data/master/usedate.json"))) if (!v.예정 && /^\d{6}$/.test(v.연월)) USE_YM[id] = { 연월: +v.연월, 출처: "손 확인(" + v.기준 + ")" };
  const ka = rd("data/master/kapt_usedate.json");
  Object.values(MASTER).forEach(x => (x.kapt || []).forEach(k => { const d = ka[k.코드]; if (d && /^\d{6}/.test(d)) USE_YM[x.id] = { 연월: +d.slice(0, 6), 출처: "K-apt 사용승인일 " + d }; }));
}

/* ---------- 1) 지도 ---------- */
function buildMap() {
  const g = JSON.parse(read("data/geo/seoul_gu_2013.geojson"));
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const lat0 = 37.55, kx = Math.cos(lat0 * Math.PI / 180);
  const P = ([lon, lat]) => [lon * kx, -lat];
  g.features.forEach(f => f.geometry.coordinates.flat(f.geometry.type === "MultiPolygon" ? 1 : 0).forEach(ring => ring.forEach(c => {
    const [x, y] = P(c); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  })));
  const W = 1000, s = W / (x1 - x0), H = Math.round((y1 - y0) * s);
  const T = c => { const [x, y] = P(c); return [Math.round((x - x0) * s * 10) / 10, Math.round((y - y0) * s * 10) / 10]; };
  const gu = {};
  g.features.forEach(f => {
    const polys = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [f.geometry.coordinates];
    let d = "", sx = 0, sy = 0, n = 0;
    polys.forEach(poly => poly.forEach(ring => {
      const pts = ring.map(T);
      d += "M" + pts.map(p => p.join(",")).join("L") + "Z";
      pts.forEach(p => { sx += p[0]; sy += p[1]; n++; });
    }));
    gu[f.properties.name] = { d, cx: Math.round(sx / n), cy: Math.round(sy / n) };
  });
  // 라벨 위치 손보기 (경계 평균점이 한쪽으로 쏠리는 구)
  const nudge = { "종로구": [0, 18], "강서구": [20, 10], "은평구": [0, 10], "중구": [0, 2], "서초구": [-12, 34], "강남구": [0, -10] };
  for (const [k, [dx, dy]] of Object.entries(nudge)) if (gu[k]) { gu[k].cx += dx; gu[k].cy += dy; }
  return { 설명: "서울 25개 구 경계 SVG (통계청 2013 경계, southkorea/seoul-maps 간략판)", 출처: ["통계청 행정구역 경계 2013(github.com/southkorea/seoul-maps, data/geo/seoul_gu_2013.geojson)"], 기준일: { 자료: "2013" }, 만든곳: "scripts/build_beta.js", viewBox: `0 0 ${W} ${H}`, 구: gu };
}

/* ---------- 2·3) 구별·단지별 ---------- */
function rolling(rows, area) {   // 3개월 이동 중간값
  const by = months.map(() => []);
  rows.forEach(r => { if (r[1] >= area[0] && r[1] < area[1] && idxOf[r[2]] != null) by[idxOf[r[2]]].push(r[4]); });
  return months.map((m, i) => {
    const pool = [].concat(by[i], by[i - 1] || [], by[i - 2] || []);
    return pool.length >= 5 ? median(pool) : null;
  });
}
const LAST_OK = months.length - 2;   // 확정월 = 마지막 달 바로 앞
function peakTrough(series) {   // 월별 값 [..] → 전고점(21~22) · 이후 최저
  let pi = -1;
  months.forEach((m, i) => { if (m >= PEAK_FROM && m <= PEAK_TO && series[i] != null && (pi < 0 || series[i] > series[pi])) pi = i; });
  if (pi < 0) return null;
  let ti = -1;
  for (let i = pi + 1; i < months.length; i++) if (series[i] != null && (ti < 0 || series[i] < series[ti])) ti = i;
  let ci = LAST_OK; while (ci >= 0 && series[ci] == null) ci--;
  const peak = series[pi], low = ti >= 0 ? series[ti] : null, cur = ci >= 0 ? series[ci] : null;
  return {
    전고점: peak, 전고점월: months[pi], 전저점: low, 전저점월: ti >= 0 ? months[ti] : null, 현재: cur, 현재월: ci >= 0 ? months[ci] : null,
    고점대비: cur && peak ? Math.round((cur / peak - 1) * 1000) / 10 : null,
    회복률: cur && peak && low != null && peak > low ? Math.round((cur - low) / (peak - low) * 1000) / 10 : null,
  };
}
function cleanJeonse(rs) { const c = {}; rs.forEach(r => c[r[4]] = (c[r[4]] || 0) + 1); const k = rs.filter(r => c[r[4]] < 3); return k.length ? k : rs; }
function cxArea(sale, jeon, lo, hi, built, win, useYm) {
  const rs = sale.filter(r => r[1] >= lo && r[1] < hi).sort((a, b) => key(a) - key(b));
  if (!rs.length) return null;
  const out = {};
  // 시세: 4층 이상 최근 12개월 최근 3건 중간값
  const r12 = rs.filter(r => r[2] >= from12);
  const up = r12.filter(r => r[5] >= 4);
  const use = (up.length ? up : r12).slice(-3);
  if (use.length) {
    const last = use[use.length - 1];
    out.시세 = median(use.map(r => r[4]));
    out.시세근거 = { 건수: use.length, 층조건: up.length ? "4층 이상" : "전체 층", 최근: last[2] * 100 + last[3], 거래: use.map(r => [r[2] * 100 + r[3], r[4], r[5], typeof r[6] === "string" ? r[6] : "매매"]) };
    out.확정전 = last[2] === lastYm;   // 이번 달 신고분: 해제될 수 있음
  }
  out.건수12 = r12.length;
  out.건수1 = rs.filter(r => key(r) >= FROM30).length;
  // 전고점 · 전저점 (일반 매매만)
  const gen = rs.filter(r => typeof r[6] !== "string");
  const pk = gen.filter(r => r[2] >= PEAK_FROM && r[2] <= PEAK_TO);
  const nIp = rs.filter(r => r[6] === "입주권").length;
  let why = null;
  if (pk.length < 2) {
    if (nIp / rs.length >= 0.5) {
      // 입주권 위주: 이미 준공(사용승인 연월 ≤ 자료 기준월, 연월을 모르면 준공 연도 < 기준월 연도, 또는 일반 매매 있음)이면 '신축(입주권 시절)', 아직이면 '정비사업 진행'
      const done = (useYm ? useYm <= lastYm : !!(built && +built < Math.floor(lastYm / 100))) || gen.length > 0;
      why = done ? "신축입주권" : "입주권";
    }
    else if (rs.some(r => r[6] === "분양권" && r[2] <= PEAK_TO) || (built && +built >= 2021)) why = "신축";
    else why = "거래부족";
  } else {
    const p = pk.reduce((a, b) => (b[4] > a[4] ? b : a));
    let after = gen.filter(r => key(r) > key(p));
    if (after.length >= 2) { const mn = after.reduce((a, b) => (b[4] < a[4] ? b : a)); after = after.filter(r => r !== mn); }
    if (!after.length) why = "거래부족";
    else {
      const t = after.reduce((a, b) => (b[4] < a[4] ? b : a));
      if (t[4] >= p[4]) why = "저≥고";
      else { out.전고점 = [p[4], p[2] * 100 + p[3], p[5]]; out.전저점 = [t[4], t[2] * 100 + t[3], t[5]]; }
    }
  }
  out.사이클 = why ? { 판정: "불가", 이유: why } : { 판정: "가능" };
  // 하락기(고정 기간) 거래 건수 — 모든 층, 분양권·입주권까지 모든 매매
  if (win) out.하락기 = { 구간: win, 거래: rs.filter(r => r[2] >= win[0] && r[2] <= win[1]).length };
  // 하락기 낙폭: 그 기간 안에 실제로 팔린 일반 매매 최저가(가장 싼 1건은 급매로 보고 뺌). 3건이 안 되면 평가하지 않음
  if (win && out.전고점) {
    const pkKey = out.전고점[1], dl = gen.filter(r => r[2] >= win[0] && r[2] <= win[1] && r[2] * 100 + r[3] > pkKey).sort((a, b) => a[4] - b[4]);
    if (dl.length >= MIN_SOLD) { const t = dl[1]; out.하락기.저 = [t[4], t[2] * 100 + t[3], t[5]]; out.하락기.낙폭 = Math.round((t[4] / out.전고점[0] - 1) * 1000) / 10; }
  }
  if (!why && out.시세) {
    out.낙폭 = Math.round((out.전저점[0] / out.전고점[0] - 1) * 1000) / 10;      // 전고점 → 전저점 (%)
    out.상승률 = Math.round((out.시세 / out.전저점[0] - 1) * 1000) / 10;          // 전저점 → 지금 (%)
  }
  // 전세
  const js = jeon.filter(r => r[1] >= lo && r[1] < hi && !r[6]);
  const jup = js.filter(r => r[5] >= 4).length >= 3 ? js.filter(r => r[5] >= 4) : js;
  let ju = jup.filter(r => r[2] >= from6), span = 6;
  if (ju.length < 3) { ju = jup.filter(r => r[2] >= from12); span = 12; }
  ju = cleanJeonse(ju);
  if (ju.length) out.전세 = [median(ju.map(r => r[4])), ju.length, span];
  // 월별 중간값 (그래프)
  const bm = {}; rs.forEach(r => (bm[r[2]] = bm[r[2]] || []).push(r[4]));
  out.월별 = Object.keys(bm).sort().map(m => [+m, median(bm[m])]);
  return out;
}

/* ---------- 매전갭: 하락기 갭 복기(백테스트) ----------
   진입 구간 = 하락기 DOWN(22.08~23.12)의 같은 평형
   · 진입 매매가 = 일반 매매(분양권·입주권은 분양가라 제외) 모든 층 중간값
   · 진입 전세가 = 신규 전세(갱신 제외) 모든 층 중간값 (같은 보증금 3건 이상 반복=임대 물량 제외)
   · 매매·전세가 3건씩 안 되면 표본:"부족"(순위에서 뺌). 1건 이상씩 있으면 참고 = {매, 전, 갭}만 남김
   · 진입 갭 = 매매 − 전세 (0 이하이면 표본 이상으로 봄)
   · 이후 최고가 = 진입 구간 뒤 일반 매매 4층 이상 최고가 */
const [BT_FROM, BT_TO] = DOWN;
function backtest(sale, jeon, lo, hi) {
  const gen = sale.filter(r => r[1] >= lo && r[1] < hi && typeof r[6] !== "string");
  const sU = gen.filter(r => r[2] >= BT_FROM && r[2] <= BT_TO);
  const jU = cleanJeonse(jeon.filter(r => r[1] >= lo && r[1] < hi && !r[6] && r[2] >= BT_FROM && r[2] <= BT_TO));
  const n = { 매n: sU.length, 전n: jU.length };
  if (!sU.length || !jU.length) return { 표본: "부족", ...n };
  const 매 = median(sU.map(r => r[4])), 전 = median(jU.map(r => r[4]));
  if (!(매 > 전)) return { 표본: "부족", ...n, 사유: "전세가 매매가 이상" };
  if (sU.length < 3 || jU.length < 3) return { 표본: "부족", ...n, 참고: { 매, 전, 갭: 매 - 전 } };
  const after = gen.filter(r => r[2] > BT_TO && r[5] >= 4);
  const top = after.length ? after.reduce((a, b) => (b[4] > a[4] ? b : a)) : null;
  return { 매, 전, 갭: 매 - 전, ...n, 최고: top ? top[4] : null, 최고월: top ? top[2] * 100 + top[3] : null };
}
const GAPROWS = [];   // gap.json 단지별 행
function gapRow(gu, zone, it, sale, jeon) {
  ["84", "59"].forEach(A => { const a = it[A]; if (!a) return; const [lo, hi] = AREAS_CX[A];
    const b = backtest(sale, jeon, lo, hi);
    if (b.표본 === "부족" && !(a.시세 && a.전세)) return;   // 오늘 갭도 복기도 못 내는 행은 뺌
    GAPROWS.push({ id: gu + "|" + zone + "|" + it.이름, 구: gu, 생활권: zone, 이름: it.이름, 검색명: it.검색명, A, 세대수: it.세대수 || null, 준공: it.준공 || null, 대표: it.비대표 ? 0 : 1,
      시세: a.시세 || null, 전세: a.전세 ? a.전세[0] : null, 전세n: a.전세 ? a.전세[1] : 0, 전세개월: a.전세 ? a.전세[2] : null, 복기: b }); });
}
/* ---------- 단지 검색용 all.json: 서울 모든 단지 ----------
   생활권 단지(대표·후보)는 위 지표를 줄여 담고, 나머지 실거래 단지와 거래가 한 건도 없는 K-apt 단지까지 넣음 */
const NAMES = require("./lib/names.js");
const rdCache = f => { const p = path.join(ROOT, "data/cache", f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : {}; };
const KLIST = rdCache("hh_list.json"), KBASIC = rdCache("hh_basic.json");
const NOT_APT = /임대|상가|유치원|어린이집|경로당|관리동|근린|커뮤니티|주민공동|복지관|부대시설|기숙사/;
const ALLROWS = [], COVER = {};   // COVER: 구 → 생활권 단지에 이미 쓰인 실거래 단지 번호
function allRow(base, it, sale, jeon) {
  const r = { ...base }, cnt = f => sale.filter(f).length;
  r.t = [sale.length, cnt(x => x[2] >= DOWN[0] && x[2] <= DOWN[1]), cnt(x => x[2] >= from12), cnt(x => key(x) >= FROM30), jeon.filter(x => !x[6]).length];
  ["84", "59"].forEach(A => {
    const a = it[A], [lo, hi] = AREAS_CX[A], b = backtest(sale, jeon, lo, hi), v = b.표본 ? b.참고 : b, js = a ? null : cxArea(jeon.filter(x => !x[6]).map(x => x.slice(0, 6)), jeon, lo, hi, null, null);
    if (!a && !js) return;
    const o = r[A] = { n: a ? a.건수12 : 0, m: a ? a.건수1 : 0, d: a ? a.하락기.거래 : 0, b: [b.매n, b.전n].concat(v ? [v.매, v.전] : [], b.최고 ? [b.최고, b.최고월] : []) };
    if (a && a.시세) o.s = a.시세; const j = (a || js).전세; if (j) o.j = j[0];
    if (a && a.전고점) { o.pk = a.전고점.slice(0, 2); o.lo = a.전저점.slice(0, 2); } else o.w = a ? a.사이클.이유 : "매매없음";
    if (b.사유) o.x = 1;
  });
  ALLROWS.push(r); tradeRow(r, sale);
}
/* 거래 잘되는 아파트(trade.html)용 trade.json: 59·84㎡ 달마다 일반 매매 건수(모든 층, 해제·직거래·분양권·입주권 제외) */
const TRADES = new Map(), MIX = Object.fromEntries(months.map((m, i) => [m, i]));
// 한 단지가 동 번호로 나뉘어 올라온 경우(옥수파크힐스101동~116동·117동~125동)는 같은 구·동·준공이면 합침
const stem = n => n.replace(/\s*\(?\d+동\s*[~,∼].*$/, "") || n;
const CNTED = new Set();   // 한 실거래 단지가 이름만 다른 두 줄(노원센트럴푸르지오·노원 센트럴푸르지오)에 들어 있으면 먼저 나온 줄(대표 단지)에서만 셈
function tradeRow(r, sale) {
  sale = sale.filter(x => !x[6] && !CNTED.has(r.g + x[0]));   // x[6] = 분양권·입주권
  new Set(sale.map(x => x[0])).forEach(i => CNTED.add(r.g + i));
  const c = { "59": [], "84": [] };
  sale.forEach(x => { const A = Object.keys(AREAS_CX).find(a => x[1] >= AREAS_CX[a][0] && x[1] < AREAS_CX[a][1]), i = MIX[x[2]]; if (A && i != null) c[A][i] = (c[A][i] || 0) + 1; });
  if (!c["59"].length && !c["84"].length) return;
  const n = stem(r.n), k = [r.g, r.d, n, String(r.y || "").slice(0, 4)].join("|"), o = TRADES.get(k), tot = sale.length;
  if (!o) return void TRADES.set(k, { id: r.id, n, g: r.g, d: r.d, h: r.h || null, s: [(r["59"] || {}).s || null, (r["84"] || {}).s || null], c, tot });
  ["59", "84"].forEach((A, j) => { c[A].forEach((v, i) => { o.c[A][i] = (o.c[A][i] || 0) + v; }); if (!o.s[j]) o.s[j] = (r[A] || {}).s || null; });
  if (tot > o.tot) { o.id = r.id; o.tot = tot; }
  o.h = Math.max(o.h || 0, r.h || 0) || null;
}
function restRows(gu, D, byIdx, jbIdx) {   // 생활권 단지에 안 들어간 나머지
  const used = COVER[gu] || new Set(), kl = (KLIST[gu] || []).filter(k => !NOT_APT.test(k.name) && !/\d동$/.test(k.name.trim())), stems = NAMES.makeStems(gu, KLIST[gu]);
  const dz = {}, seenK = new Set();   // 법정동 → 생활권(한 곳뿐일 때만)
  ALLROWS.filter(r => r.g === gu).forEach(r => { (dz[r.d] = dz[r.d] || new Set()).add(r.z); });
  const zoneOf = d => dz[d] && dz[d].size === 1 ? [...dz[d]][0] : "";
  Object.values(MASTER).forEach(m => m.구 === gu && (m.kapt || []).forEach(k => seenK.add(k.코드)));
  ALLROWS.forEach(r => r.g === gu && r.kc && seenK.add(r.kc));
  D.complexes.forEach((c, i) => {
    let best = null, bs = 59;
    kl.forEach(k => { if (dk(k.dong) !== dk(c[3])) return; const v = NAMES.pairScore(c[0], k.name, stems, { tDong: c[3], kDong: k.dong, tYear: +c[4] || 0, kYear: +(KBASIC[k.code] || {}).use || 0 }); if (v > bs) { bs = v; best = k; } });
    if (best) seenK.add(best.code);
    if (used.has(i)) return;
    const sale = byIdx.get(i) || [], jeon = jbIdx.get(i) || []; if ((!sale.length && !jeon.length) || (!sale.length && NOT_APT.test(c[0]))) return;   // 임대동 전세만 있는 줄은 뺌
    const it = {}; for (const [A, [lo, hi]] of Object.entries(AREAS_CX)) { const v = cxArea(sale, jeon, lo, hi, c[4], DOWN, null); if (v) it[A] = v; }
    allRow({ id: `x|${gu}|${c[3]}|${c[0]}`, n: c[0], g: gu, z: zoneOf(c[3]), d: c[3], y: c[4] ? String(c[4]) : null, h: bs >= 90 ? (KBASIC[best.code] || {}).cnt || null : null }, it, sale, jeon);
  });
  // 이름으로 연결되지 않은 K-apt 단지: 실거래에 다른 이름으로 있을 수 있어(잠실5단지 ↔ 주공아파트 5단지) '거래 없음'으로 단정하지 않고 같은 동·준공 ±1년 단지를 후보(a)로 남김
  const own = ALLROWS.filter(x => x.g === gu);
  kl.forEach(k => { if (seenK.has(k.code)) return; const b = KBASIC[k.code] || {}, kd = (k.name.match(/\d+/g) || []);
    const a = own.filter(x => (dk(x.d) === dk(k.dong) || NAMES.dice(k.name.replace(/\s*아파트\s*$/, ""), x.n.replace(/\(.*?\)/g, "")) >= .8) && b.use && x.y && Math.abs(+String(x.y).slice(0, 4) - +String(b.use).slice(0, 4)) <= 1 && x.t[0] + x.t[4] > 0)
      .map(x => ({ x, s: ((x.n + (x.q || "")).match(/\d+/g) || []).some(d => kd.includes(d)) ? 1 : 0, c: NAMES.dice(k.name, x.n) })).sort((p, q) => q.s - p.s || q.c - p.c || q.x.t[4] - p.x.t[4]).slice(0, 5).map(o => o.x.id);
    ALLROWS.push({ id: "k|" + k.code, n: k.name.replace(/\s*아파트\s*$/, "").trim(), g: gu, z: zoneOf(k.dong), d: k.dong, y: b.use ? String(b.use).slice(0, 4) : null, h: b.cnt || null, t: [0, 0, 0, 0, 0], a: a.length ? a : undefined }); });
}
const dk = d => String(d || "").replace(/\d+가$/, "");
// 생활권 후보 전체(build_master.js → zone_pool.json) — '하락기에도 잘 팔린 단지'를 대표 단지가 아니라 생활권 안 모든 단지에서 고름
const POOL_FILE = path.join(ROOT, "docs/gongryak/data/master/zone_pool.json");
const ZPOOL = USE_PATCH && fs.existsSync(POOL_FILE) ? JSON.parse(fs.readFileSync(POOL_FILE, "utf8")).생활권 : {};
const cover = (gu, cxs) => { const c = COVER[gu] = COVER[gu] || new Set(); cxs.forEach(x => c.add(x.i)); };
const POOLCX = {};    // 구 → 생활권 이름 → 비대표 단지 지표 (cx_pool.json)
const POOLCY = {};    // 생활권 키 → { 범위, 후보수, 84: [...], 59: [...] }
function buildData() {
  const GU = {}, CX = {}, ZONES = [];
  for (const [gu, code] of Object.entries(INDEX.regions["서울특별시"])) {
    if (!fs.existsSync(path.join(ROOT, `docs/data/${code}.js`))) continue;
    const w = {}; runInto(w, `docs/data/${code}.js`);
    const D = w.DATA_GU[gu];
    const PRE = (D.presale || []).map(r => [r[0], r[1], r[2], r[3], r[4], r[5], r[6] ? "입주권" : "분양권"]);
    // 구 전체 84㎡ 월별
    const s = rolling(D.sale, AREAS["84"]), j = rolling(D.jeonse.filter(r => !r[6]), AREAS["84"]);
    const pt = peakTrough(s) || {};
    let ci = LAST_OK; while (ci >= 0 && (s[ci] == null || j[ci] == null)) ci--;
    const n6 = D.sale.filter(r => r[1] >= 80 && r[1] < 90 && r[2] >= from6).length;
    GU[gu] = { 코드: code, 매매: s, 전세: j, ...pt, 전세가율: ci >= 0 ? Math.round(j[ci] / s[ci] * 1000) / 10 : null, 거래6개월: n6, 평형: {} };
    for (const [A, ar] of Object.entries(AREAS_GU)) {   // 다른 평형(59·74·95㎡↑)도 같은 방식으로
      const s2 = rolling(D.sale, ar), j2 = rolling(D.jeonse.filter(r => !r[6]), ar), pt2 = peakTrough(s2) || {};
      let c2 = LAST_OK; while (c2 >= 0 && (s2[c2] == null || j2[c2] == null)) c2--;
      GU[gu].평형[A] = { 매매: s2, 전세: j2, ...pt2, 전세가율: c2 >= 0 ? Math.round(j2[c2] / s2[c2] * 1000) / 10 : null, 거래6개월: D.sale.filter(r => r[1] >= ar[0] && r[1] < ar[1] && r[2] >= from6).length };
    }

    // 생활권 대표 단지 (시세 요약 파일에서 단지 목록·세대수·준공을 그대로 씀)
    const SUM = JSON.parse(fs.readFileSync(path.join(SUMMARY, `${code}.json`), "utf8"));
    const CXS = D.complexes.map((c, i) => ({ i, name: c[0], dong: c[3] }));
    const byIdx = new Map(), jbIdx = new Map();
    D.sale.concat(PRE).forEach(r => { if (!byIdx.has(r[0])) byIdx.set(r[0], []); byIdx.get(r[0]).push(r); });
    D.jeonse.forEach(r => { if (!jbIdx.has(r[0])) jbIdx.set(r[0], []); jbIdx.get(r[0]).push(r); });
    const zones = (LZ["서울특별시"] || {})[gu] || [];
    CX[gu] = {};
    zones.forEach(z => {
      const sz = (SUM.생활권 || []).find(x => x.이름 === z.name);
      const list = [];
      // 생활권 대표 단지 목록 자체는 단지 마스터(build_master.js, 가격순 자동 선정)를 따름 — lifezones.js의 complexes는 이제 동 범위(마스터가 씀)만 정함
      (MASTER_BY_ZONE[gu + "|" + z.name] || []).forEach(mx => {
        const cxs = (mx.실거래 || []).map(r => CXS.find(x => x.name === r.이름 && x.dong === r.동)).filter(Boolean);
        if (!cxs.length) return;
        const base = mx.이름;
        const info = sz && sz.단지.find(c => c.이름 === base) || {};
        const sale = [], jeon = [];
        cxs.forEach(x => { (byIdx.get(x.i) || []).forEach(r => sale.push(r)); (jbIdx.get(x.i) || []).forEach(r => jeon.push(r)); });
        const item = { id: mx.id || null, 이름: base, 검색명: cxs[0].name, 준공: info.준공 || mx.준공 || null, 세대수: info.세대수 || mx.세대수 || null, 법정동: info.법정동 || cxs[0].dong };
        const uy = mx.id && USE_YM[mx.id]; if (uy) item.준공월 = uy;
        const win = DOWN;
        for (const [a, [lo, hi]] of Object.entries(AREAS_CX)) { const v = cxArea(sale, jeon, lo, hi, item.준공 || mx.준공 || D.complexes[cxs[0].i][4], win, uy && uy.연월); if (v) item[a] = v; }
        list.push(item);
        gapRow(gu, z.name, item, sale, jeon);
        cover(gu, cxs); allRow({ id: gu + "|" + z.name + "|" + base, n: base, q: item.검색명 === base ? undefined : item.검색명, g: gu, z: z.name, d: item.법정동 || "", y: item.준공, h: item.세대수, r: 1, kc: mx.id }, item, sale, jeon);
      });
      list.sort((a, b) => (b.세대수 || 0) - (a.세대수 || 0));
      CX[gu][z.name] = list;
      // 대표 단지가 아닌 생활권 후보 전체(zone_pool.json): 내집마련 검색용 cx_pool.json — 대표 단지와 같은 방식으로 지표 계산
      const PZ = ZPOOL[z.id || gu + "|" + z.name];
      if (PZ) {
        const seen = new Set(list.map(c => c.id || c.이름)), pl = [];
        PZ.단지.forEach(pc => {
          if (pc.대표 || seen.has(pc.id || pc.이름)) return;
          const cxs = (pc.실거래 || []).map(([n, d]) => CXS.find(x => x.name === n && x.dong === d)).filter(Boolean);
          if (!cxs.length) return;
          const sale = [], jeon = [];
          cxs.forEach(x => { (byIdx.get(x.i) || []).forEach(r => sale.push(r)); (jbIdx.get(x.i) || []).forEach(r => jeon.push(r)); });
          const built = cxs.map(x => D.complexes[x.i][4]).filter(Boolean).sort()[0] || null;
          const it = { id: pc.id || null, 이름: pc.이름, 검색명: cxs[0].name, 준공: built, 세대수: pc.세대수 || null, 법정동: cxs[0].dong, 비대표: 1 };
          const uy = pc.id && USE_YM[pc.id]; if (uy) it.준공월 = uy;
          for (const [a2, [lo, hi]] of Object.entries(AREAS_CX)) { const v = cxArea(sale, jeon, lo, hi, built, DOWN, uy && uy.연월); if (v) it[a2] = v; }
          if (it["84"] || it["59"]) { pl.push(it); gapRow(gu, z.name, it, sale, jeon);
            cover(gu, cxs); allRow({ id: gu + "|" + z.name + "|" + it.이름, n: it.이름, q: it.검색명 === it.이름 ? undefined : it.검색명, g: gu, z: z.name, d: it.법정동 || "", y: it.준공, h: it.세대수, kc: it.id }, it, sale, jeon); }
        });
        if (pl.length) { (POOLCX[gu] = POOLCX[gu] || {})[z.name] = pl.sort((a, b) => (b.세대수 || 0) - (a.세대수 || 0)); }
      }
      let top = 0; const mids = [];
      list.forEach(c => {
        const a = c["84"]; if (!a) return;
        const t = (a.월별 || []).filter(([m]) => Math.floor(m) >= from12).reduce((mx, [, v]) => Math.max(mx, v), 0);
        top = Math.max(top, t); if (a.시세) mids.push(a.시세);
      });
      ZONES.push({ id: z.id || null, 구: gu, 이름: z.name, 설명: z.note || "", 대장: top || null, 중간: median(mids) });
      // 생활권 후보 전체의 하락기 성적
      const zk = z.id || gu + "|" + z.name, P = ZPOOL[zk];
      if (P) {
        const res = { 범위: P.범위, 후보수: P.단지.length };
        ["84", "59"].forEach(A => {
          const [lo, hi] = AREAS_CX[A], L = [];
          P.단지.forEach(pc => {
            const cxs = (pc.실거래 || []).map(([n, d]) => CXS.find(x => x.name === n && x.dong === d)).filter(Boolean);
            if (!cxs.length) return;
            const sale = []; cxs.forEach(x => (byIdx.get(x.i) || []).forEach(r => sale.push(r)));
            const built = cxs.map(x => D.complexes[x.i][4]).filter(Boolean).sort()[0] || null;
            const a = cxArea(sale, [], lo, hi, built, DOWN, pc.id && USE_YM[pc.id] && USE_YM[pc.id].연월);
            if (!a || !a.사이클 || a.사이클.판정 !== "가능" || !a.하락기 || !a.시세) return;
            L.push({ id: pc.id, 이름: pc.이름, 세대수: pc.세대수, 대표: !!pc.대표, 거래: a.하락기.거래, 회전율: pc.세대수 ? Math.round(a.하락기.거래 / pc.세대수 * 1000) / 10 : null, 낙폭: a.낙폭, 상승률: a.상승률 });
          });
          const E = L.filter(x => x.거래 >= MIN_SOLD);
          const rk = (key) => { const s = E.slice().sort((x, y) => y[key] - x[key]); E.forEach(x => x[key + "순위"] = s.findIndex(y => y[key] === x[key]) + 1); };
          rk("거래"); rk("낙폭");
          res[A] = { 판단가능: L.length, 후보: E.length, 잘팔린: E.slice().sort((x, y) => (x.거래순위 + x.낙폭순위) - (y.거래순위 + y.낙폭순위) || y.거래 - x.거래).slice(0, 5) };
        });
        POOLCY[zk] = res;
      }
    });
    restRows(gu, D, byIdx, jbIdx);
  }
  const rankBy = k => ZONES.filter(z => z[k]).sort((a, b) => b[k] - a[k]).forEach((z, i) => z[k + "순위"] = i + 1);
  rankBy("대장"); rankBy("중간");
  return { GU, CX, ZONES };
}

fs.mkdirSync(OUT, { recursive: true });
const meta = { 기준월: lastYm, 확정월: months[LAST_OK], 잠정월: lastYm, 자료갱신: INDEX.updated, 월: months,
  출처: ["국토부 아파트 매매·전월세·분양권 실거래가(docs/data, 해제·직거래 제외, 전세는 신규 계약)", "생활권 설정 docs/lifezones.js(훨훨 강의자료)", "단지 마스터 docs/gongryak/data/master/complexes.json(세대수·ID)"],
  기준일: { 자료: lastYm, 확정: months[LAST_OK], 잠정: lastYm, 갱신: INDEX.updated }, 만든곳: "scripts/build_beta.js" };
fs.writeFileSync(path.join(OUT, "map.json"), JSON.stringify(buildMap()));
const { GU, CX, ZONES } = buildData();

/* ---------- 아파트 지도·챗봇용 apt.json: 단지별 위치 + 59·84㎡ 시세·전세 (대표 + 생활권 후보 전체) ----------
   위치: ① 실제 단지 좌표 = docs/gongryak/data/x/apt_coords.json(scripts/geocode_apt.py가 네이버 클라우드 Geocoding으로 1회 만든 캐시).
   ② 캐시에 없는 단지만 법정동 경계(data/geo/seoul_dong_2015_simple.geojson, 도로명주소 2015 — github.com/southkorea/seoul-maps)
   안에 단지 id 순서대로 고르게(할턴 수열) 나눠 찍은 '동 안 대략 위치'(p:"동"). 동을 못 찾으면 구 경계 안에 같은 방식(p:"구"). */
function buildApt() {
  const DONG = path.join(ROOT, "data/geo/seoul_dong_2015_simple.geojson");
  if (!fs.existsSync(DONG)) return null;
  const DG = JSON.parse(fs.readFileSync(DONG, "utf8")).features, GUG = JSON.parse(read("data/geo/seoul_gu_2013.geojson")).features;
  const codeOf = INDEX.regions["서울특별시"];
  const polys = f => f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const inside = (x, y, P) => P.some(pg => inRing(x, y, pg[0]) && !pg.slice(1).some(h => inRing(x, y, h)));
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  function spots(P, n) {   // 경계 안 고르게 n개 (가장자리 10%는 피함)
    const xs = [], ys = []; P.forEach(pg => pg[0].forEach(([x, y]) => { xs.push(x); ys.push(y); }));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), out = [];
    for (let i = 1; out.length < n && i < 20000; i++) {
      const x = x0 + (x1 - x0) * (0.06 + 0.88 * halton(i, 2)), y = y0 + (y1 - y0) * (0.06 + 0.88 * halton(i, 3));
      if (inside(x, y, P)) out.push([y, x]);
    }
    while (out.length < n) out.push([(y0 + y1) / 2, (x0 + x1) / 2]);
    return out;
  }
  const byDong = new Map(), rows = [];
  const add = (gu, zone, c, rep) => {
    const r = { id: gu + "|" + zone + "|" + c.이름, n: c.이름, q: c.검색명 || c.이름, g: gu, z: zone, d: c.법정동 || "", h: c.세대수 || null, y: c.준공 || null, r: rep ? 1 : 0 };
    ["59", "84"].forEach(A => { const a = c[A]; if (a && (a.시세 || a.전세)) r[A] = [a.시세 || null, a.전세 ? a.전세[0] : null]; });
    if (!r["59"] && !r["84"]) return;
    const dn = String(r.d).split("·")[0];
    const f = DG.find(x => x.properties.EMD_CD.slice(0, 5) === String(codeOf[gu]) && x.properties.EMD_KOR_NM === dn);
    const k = f ? "d|" + f.properties.EMD_CD : "g|" + gu;
    if (!byDong.has(k)) byDong.set(k, { P: f ? polys(f) : polys(GUG.find(x => x.properties.name === gu || x.properties.SIG_KOR_NM === gu) || GUG[0]), L: [], prec: f ? "동" : "구" });
    byDong.get(k).L.push(r); rows.push(r);
  };
  for (const [gu, zs] of Object.entries(CX)) for (const [zn, l] of Object.entries(zs)) l.forEach(c => add(gu, zn, c, true));
  for (const [gu, zs] of Object.entries(POOLCX)) for (const [zn, l] of Object.entries(zs)) l.forEach(c => add(gu, zn, c, false));
  const hash = s => { let h = 2166136261; for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  let nD = 0;
  for (const { P, L, prec } of byDong.values()) {
    L.sort((a, b) => hash(a.id) - hash(b.id));
    const sp = spots(P, L.length);
    L.forEach((r, i) => { r.la = Math.round(sp[i][0] * 1e5) / 1e5; r.lo = Math.round(sp[i][1] * 1e5) / 1e5; r.p = prec; });
  }
  // 실제 단지 좌표 캐시(scripts/geocode_apt.py가 네이버 Geocoding으로 1회 만든 apt_coords.json)가 있으면 그 값 우선.
  // 캐시에 없는 단지만 위의 '동 안 대략 위치'(p:"동"/"구")로 남음 → 빌드 때 API를 다시 부르지 않음
  const CF = path.join(OUT, "apt_coords.json");
  const RC = fs.existsSync(CF) ? JSON.parse(fs.readFileSync(CF, "utf8")).좌표 || {} : {};
  let nR = 0;
  rows.forEach(r => { const c = RC[r.id]; if (c && isFinite(c.la) && isFinite(c.lo)) { r.la = Math.round(c.la * 1e5) / 1e5; r.lo = Math.round(c.lo * 1e5) / 1e5; delete r.p; nR++; } else if (r.p === "동") nD++; });
  return { rows, nD, nR };
}
fs.writeFileSync(path.join(OUT, "gu.json"), JSON.stringify({ ...meta, 설명: "구별 84㎡(전용 80~90㎡) 3개월 이동 중간값(만원). 구.평형 = 다른 평형(59=55~66㎡, 74=70~80㎡, 100=95㎡↑) 같은 방식. 매매=해제·직거래 제외, 전세=신규 계약. 전고점=2021~22년 최고, 전저점=그 뒤 최저.", 구: GU }));
// 생활권 화면용 작은 파일: 생활권마다 사이클 성적(하락기 거래·낙폭·상승률·회복률)과 '하락기에도 잘 팔린 단지' 상위 3
const CY = {};
ZONES.forEach(z => {
  const list = CX[z.구][z.이름] || [], g = GU[z.구];
  const one = {};
  ["84", "59"].forEach(A => {
    const L = list.filter(c => c[A] && c[A].사이클 && c[A].사이클.판정 === "가능" && c[A].하락기).map(c => {
      const a = c[A], rec = (a.시세 - a.전저점[0]) / (a.전고점[0] - a.전저점[0]) * 100;
      return { id: c.id, 이름: c.이름, 세대수: c.세대수, 거래: a.하락기.거래, 회전율: c.세대수 ? Math.round(a.하락기.거래 / c.세대수 * 1000) / 10 : null, 낙폭: a.낙폭, 상승률: a.상승률, 회복률: Math.round(rec), 고: a.전고점[0], 저: a.전저점[0], 지금: a.시세 };
    });
    if (!L.length) return;
    const rankOf = (key, desc) => { const s = L.slice().sort((x, y) => desc ? y[key] - x[key] : x[key] - y[key]); L.forEach(x => x[key + "순위"] = s.findIndex(y => y[key] === x[key]) + 1); };
    rankOf("거래", true); rankOf("낙폭", true); rankOf("상승률", true);   // 낙폭은 음수라 큰 값(덜 빠짐)이 1위
    const avg = k => Math.round(L.reduce((t, x) => t + x[k], 0) / L.length * 10) / 10;
    const best = L.length >= 2 ? L.slice().sort((x, y) => (x.거래순위 + x.낙폭순위) - (y.거래순위 + y.낙폭순위) || y.거래 - x.거래).slice(0, 3).map(x => x.id) : [];
    one[A] = { 단지: L, 평균: { 거래: avg("거래"), 낙폭: avg("낙폭"), 상승률: avg("상승률"), 회복률: avg("회복률") }, 잘팔린: best };
  });
  const pk = POOLCY[z.id || z.구 + "|" + z.이름];
  if (Object.keys(one).length || pk) CY[z.id || z.구 + "|" + z.이름] = { 구: z.구, 이름: z.이름, ...one, 생활권전체: pk || null };
});
fs.writeFileSync(path.join(OUT, "cycle.json"), JSON.stringify({ ...meta, 월: undefined, 하락기: DOWN, 설명: "생활권별 사이클 성적. 하락기 = 22.08~23.12 고정. 거래 = 그 구간 모든 매매 건수(모든 층, 분양권·입주권 포함). 낙폭 = 단지 전고점→전저점(%), 상승률 = 전저점→지금 시세(%), 회복률 = (지금-저)/(고-저). 잘팔린 = 대표 단지 안 거래 순위 + 낙폭 순위 합이 작은 상위 3(단지 2곳 이상일 때, 성적표용). 생활권전체.84/59.잘팔린 = 생활권 동네 범위 안 모든 단지(80세대 이상) 중 사이클 판단 가능하고 하락기 거래 3건 이상인 단지에서 같은 기준 상위 5 (생활권 화면 카드).", 생활권: CY }));
{ const AP = buildApt(); if (AP) fs.writeFileSync(path.join(OUT, "apt.json"), JSON.stringify({ ...meta, 월: undefined,
    설명: "아파트 지도·챗봇용 단지 목록(대표 + 생활권 후보). n=이름 q=검색명 g=구 z=생활권 d=법정동 h=세대수 y=준공 r=대표(1) 59/84=[시세, 전세](만원) la/lo=위도/경도. 위치는 네이버 클라우드 Geocoding으로 찾은 실제 단지 좌표(apt_coords.json 캐시, scripts/geocode_apt.py). 좌표를 못 찾은 단지만 p 표시: p:'동' = 법정동 경계 안에 고르게 나눠 찍은 '동 안 대략 위치', p:'구' = 구 경계 안. 경계: 도로명주소 2015 법정동(github.com/southkorea/seoul-maps).",
    위치: { 실좌표: AP.nR, 동: AP.nD, 구: AP.rows.length - AP.nR - AP.nD }, 단지: AP.rows })); }
fs.writeFileSync(path.join(OUT, "cx.json"), JSON.stringify({ ...meta, 월: undefined, 하락기: DOWN, 설명: "생활권 대표 단지 59·84㎡ 지표 (scripts/build_beta.js 머리말 참고). 가격 만원, 날짜 YYYYMMDD.", 생활권: ZONES, 단지: CX }));
// 가벼운 판(첫 화면용): 생활권 목록만 (단지 상세 제외)
{ // 매전갭(gap.html): 단지별 오늘의 갭 + 하락기 갭 복기, 생활권별 지금 갭 중간값(서열 점프 계산용)
  const zg = {};
  GAPROWS.forEach(r => { if (r.A === "84" && r.대표 && r.시세 && r.전세) (zg[r.구 + "|" + r.생활권] = zg[r.구 + "|" + r.생활권] || []).push(r.시세 - r.전세); });
  const GZ = ZONES.map(z => ({ 구: z.구, 이름: z.이름, id: z.id, 순위: z.중간순위 || null, 중간: z.중간, 갭중간: median(zg[z.구 + "|" + z.이름] || []) }));
  const ok = GAPROWS.filter(r => r.복기 && r.복기.갭).length;
  fs.writeFileSync(path.join(OUT, "gap.json"), JSON.stringify({ ...meta, 월: undefined, 복기구간: [BT_FROM, BT_TO],
    설명: `매전갭 화면용. 오늘 = 시세(4층 이상 최근 12개월 최근 3건 중간값) − 전세(신규 4층 이상 최근 6개월 중간값). 복기 = 하락기 ${BT_FROM}~${BT_TO} 같은 평형 일반 매매 중간값(모든 층, 3건 이상)·신규 전세 중간값(3건 이상)으로 진입했다고 가정, 표본이 모자라면 표본:"부족"(1건 이상씩 있으면 참고에 값). 최고 = 그 뒤 4층 이상 일반 매매 최고가. 생활권.갭중간 = 대표 단지 84㎡ (시세 − 전세) 중간값. 만원.`,
    통계: { 단지행: GAPROWS.length, 복기가능: ok }, 생활권: GZ, 단지: GAPROWS }));
}
fs.writeFileSync(path.join(OUT, "cx_pool.json"), JSON.stringify({ ...meta, 월: undefined, 설명: "생활권 후보 전체(zone_pool.json) 중 대표 단지가 아닌 단지의 59·84㎡ 지표. 계산 방식은 cx.json과 같음(내집마련 검색용, 필요할 때만 불러옴).", 단지: POOLCX }));
fs.writeFileSync(path.join(OUT, "all.json"), JSON.stringify({ ...meta, 월: undefined, 하락기: DOWN,
  설명: "상승·하락·매전갭 단지 검색용 서울 모든 단지. id=생활권 단지는 구|생활권|이름, 그 밖은 x|구|동|이름, 거래 없는 K-apt 단지는 k|코드. n=이름 q=검색명 g=구 z=생활권 d=법정동 y=준공 h=세대수 r=대표. t=[2021년 이후 매매, 하락기 매매, 최근 1년 매매, 최근 30일 매매, 2021년 이후 신규 전세](모든 평형). 59/84: s=시세 j=전세 n=1년 매매 m=30일 매매 d=하락기 매매 pk=전고점 lo=전저점 w=전고점 판단 불가 이유 b=[하락기 일반매매 건수, 신규전세 건수, 매매 중간값, 전세 중간값, 그 뒤 최고, 최고일] x=전세가 매매가 이상. a=이름이 달라 실거래와 연결하지 못한 K-apt 단지의 후보(같은 동이거나 이름이 비슷한 준공 ±1년).",
  단지: ALLROWS.map(({ kc, ...r }) => r) }));
{
  // 6년 동안 전체 세대의 60% 넘게 팔렸으면 세대수가 다른 차수와 잘못 이어진 것(상계중앙하이츠 142세대)이라 세대수를 비움
  TRADES.forEach(t => { const n = [...t.c["59"], ...t.c["84"]].reduce((a, b) => a + (b || 0), 0); if (t.h && n > t.h * .6) { t.h = null; } });
  const enc = a => Array.from(a, v => String.fromCharCode(48 + Math.min(v || 0, 78))).join("");   // 달마다 한 글자: 문자코드 − 48 = 건수
  fs.writeFileSync(path.join(OUT, "trade.json"), JSON.stringify({ ...meta, 월: [months[0], months[months.length - 1]], 하락기: DOWN,
    설명: "거래 잘되는 아파트(trade.html)용. 단지=[id, 이름, 구, 법정동, 세대수, 시세59, 시세84, 월별59, 월별84]. 월별은 첫 달부터 한 달에 한 글자(문자코드−48=건수), 끝의 거래 없는 달은 생략. 59=전용 50~70㎡, 84=70~95㎡. 해제·직거래·분양권·입주권 제외.",
    단지: [...TRADES.values()].map(t => [t.id, t.n, t.g, t.d, t.h, t.s[0], t.s[1], enc(t.c["59"]), enc(t.c["84"])]) }));
}
fs.writeFileSync(path.join(OUT, "cx_zones.json"), JSON.stringify({ ...meta, 월: undefined, 설명: "cx.json 중 생활권 목록만(홈 화면용 경량판).", 생활권: ZONES }));
console.log(`→ ${path.relative(ROOT, OUT)} (기준월 ${lastYm}) 생활권 ${ZONES.length}곳`);
