#!/usr/bin/env node
/* 실거래 단지 → K-apt(세대수) 연결. stdin: [{key, gu, dong, name, built}] → stdout: {key: {codes, kname, hh, use, score}}
 * 규칙은 사이트와 같은 scripts/lib/names.js (60점 이상 = 같은 단지). 같은 법정동 후보를 우선.
 * 읽기만 함 — 사이트 파일 수정 없음. */
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..", "..");
const NAMES = require(path.join(ROOT, "scripts/lib/names.js"));
const KLIST = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cache/hh_list.json"), "utf8"));
const KBASIC = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cache/hh_basic.json"), "utf8"));
const input = JSON.parse(fs.readFileSync(0, "utf8"));
const stems = {};
if (input.pairs) {   // 실거래 이름 둘이 같은 단지인지 점수: [[gu, a, b], …] → [score, …]
  const sc = input.pairs.map(([gu, a, b]) => { const st = stems[gu] || (stems[gu] = NAMES.makeStems(gu, KLIST[gu] || [])); return NAMES.pairScore(a, b, st); });
  process.stdout.write(JSON.stringify(sc)); process.exit(0);
}
const items = input;
const out = {};
for (const it of items) {
  const kl = KLIST[it.gu] || [];
  const st = stems[it.gu] || (stems[it.gu] = NAMES.makeStems(it.gu, kl));
  let sc = kl.map(k => ({ k, s: Math.max(...it.names.map(n => NAMES.pairScore(n, k.name, st,
    { tYear: +it.built || 0, kYear: +((KBASIC[k.code] || {}).use) || 0, tDong: it.dong, kDong: k.dong }))) }))
    .filter(x => x.s >= 60);
  const same = sc.filter(x => NAMES.dkey(x.k.dong) === NAMES.dkey(it.dong));
  if (same.length) sc = same;
  if (!sc.length) continue;
  const top = Math.max(...sc.map(x => x.s));
  let best = sc.filter(x => x.s === top);
  // 동점이 여럿이면 준공연도가 가장 가까운 것만
  if (best.length > 1 && +it.built) {
    const dy = x => Math.abs((+((KBASIC[x.k.code] || {}).use) || 9999) - +it.built);
    const m = Math.min(...best.map(dy)); best = best.filter(x => dy(x) === m);
  }
  const codes = [...new Set(best.map(x => x.k.code))];
  const hh = codes.reduce((t, c) => t + ((KBASIC[c] || {}).cnt || 0), 0) || null;
  out[it.key] = { codes, kname: codes.map(c => (KBASIC[c] || {}).name).join("+"), hh,
    use: codes.map(c => (KBASIC[c] || {}).use).filter(Boolean).sort()[0] || null, score: top };
}
process.stdout.write(JSON.stringify(out));
