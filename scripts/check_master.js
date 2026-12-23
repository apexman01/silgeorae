#!/usr/bin/env node
/*
 * 단지 마스터 점검 — "다른 단지를 한 단지로 합쳤거나, 한 단지를 두 번 뽑지 않았는지" 전체 생활권을 검사
 *
 *   node scripts/check_master.js [마스터 폴더, 기본 docs/gongryak/data/master]
 *
 * 검사 항목 (모두 0이면 좋음)
 *  ① 중복   : 같은 생활권 목록에 같은 이름 단지가 둘 이상이거나, 같은 거래 단지가 두 항목에 들어 있음
 *  ② 합쳐짐 : 한 항목에 묶인 실거래 단지 이름들끼리 서로 다른 단지로 보임 (이름 규칙 scripts/lib/names.js 기준)
 *  ③ 동 불일치 : 실거래 단지의 법정동과 연결된 K-apt 단지의 법정동이 다름
 *  ④ 연도 불일치 : 실거래 준공 연도와 K-apt 사용승인 연도가 4년 넘게 다름 (같은 이름의 다른 단지일 수 있음)
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const ROOT = path.resolve(__dirname, "..");
const DIR = path.resolve(ROOT, process.argv[2] || "docs/gongryak/data/master");
const NAMES = require("./lib/names.js");
const read = p => fs.readFileSync(path.join(ROOT, p), "utf8");
const KLIST = JSON.parse(read("data/cache/hh_list.json")), KBASIC = JSON.parse(read("data/cache/hh_basic.json"));
const win = {}; vm.runInContext(read("docs/data/index.js"), vm.createContext({ window: win }));
const REG = win.DATA_INDEX.regions["서울특별시"];
const kdong = {}; Object.values(KLIST).flat().forEach(k => kdong[k.code] = k.dong);
const built = {};   // 구|이름|동 → 준공
for (const [gu, code] of Object.entries(REG)) {
  const w = {}; vm.runInContext(read(`docs/data/${code}.js`), vm.createContext({ window: w }));
  w.DATA_GU[gu].complexes.forEach(c => built[gu + "|" + c[0] + "|" + c[3]] = c[4]);
}
const stems = {}; const st = gu => stems[gu] || (stems[gu] = NAMES.makeStems(gu, KLIST[gu]));

function audit(label, groups) {   // groups: [{구, 생활권, 이름, id, 실거래:[[이름,동]], kapt:[코드]}]
  const dup = [], merged = [], dongBad = [], yearBad = [];
  const byZone = {};
  groups.forEach(g => (byZone[g.구 + "|" + g.생활권] = byZone[g.구 + "|" + g.생활권] || []).push(g));
  for (const [zk, list] of Object.entries(byZone)) {
    const names = {}, trades = {};
    list.forEach(g => {
      names[g.이름] = (names[g.이름] || 0) + 1;
      g.실거래.forEach(([n, d]) => { const k = n + "|" + d; (trades[k] = trades[k] || []).push(g.이름); });
    });
    Object.entries(names).filter(([, c]) => c > 1).forEach(([n, c]) => dup.push(`${zk} · 이름 '${n}' ${c}번`));
    Object.entries(trades).filter(([, v]) => v.length > 1).forEach(([k, v]) => dup.push(`${zk} · 거래 단지 '${k}'가 ${v.join(" / ")}에 중복`));
  }
  groups.forEach(g => {
    const s = st(g.구), tn = g.실거래.map(r => r[0]);
    for (let i = 0; i < tn.length; i++) for (let j = i + 1; j < tn.length; j++)
      if (NAMES.pairScore(tn[i], tn[j], s) < 60) { merged.push(`${g.구} ${g.생활권} · ${g.이름}: '${tn[i]}' + '${tn[j]}'`); i = j = tn.length; }
    (g.kapt || []).forEach(code => {
      const kd = kdong[code], kb = (KBASIC[code] || {}).use;
      g.실거래.forEach(([n, d]) => {
        if (kd && NAMES.dkey(d) !== NAMES.dkey(kd)) dongBad.push(`${g.구} ${g.생활권} · ${g.이름}: 실거래 '${n}'(${d}) ↔ K-apt ${code}(${kd})`);
        const by = built[g.구 + "|" + n + "|" + d];
        if (by && kb && Math.abs(+by - +kb) > 3) yearBad.push(`${g.구} ${g.생활권} · ${g.이름}: 실거래 '${n}' 준공 ${by} ↔ K-apt ${kb}`);
      });
    });
  });
  console.log(`\n## ${label}  (항목 ${groups.length}곳)`);
  [["① 중복", dup], ["② 합쳐짐 의심", merged], ["③ 동 불일치", dongBad], ["④ 연도 불일치", yearBad]].forEach(([t, a]) => {
    console.log(`${t}: ${a.length}`); a.slice(0, 12).forEach(x => console.log("   - " + x));
    if (a.length > 12) console.log(`   … 외 ${a.length - 12}건`);
  });
  return { dup: dup.length, merged: merged.length, dongBad: dongBad.length, yearBad: yearBad.length };
}

const master = JSON.parse(fs.readFileSync(path.join(DIR, "complexes.json"), "utf8")).단지;
const pool = JSON.parse(fs.readFileSync(path.join(DIR, "zone_pool.json"), "utf8")).생활권;
audit("생활권 대표 단지 (complexes.json)", master.map(x => ({ 구: x.구, 생활권: x.생활권이름, 이름: x.이름, id: x.id, 실거래: (x.실거래 || []).map(r => [r.이름, r.동]), kapt: (x.kapt || []).map(k => k.코드) })));
audit("생활권 후보 전체 (zone_pool.json)", Object.values(pool).flatMap(z => z.단지.map(c => ({ 구: z.구, 생활권: z.이름, 이름: c.이름, id: c.id, 실거래: c.실거래, kapt: /^A\d/.test(c.id) ? [c.id.split("-")[0]] : [] }))));
