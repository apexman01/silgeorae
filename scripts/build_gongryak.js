#!/usr/bin/env node
/*
 * 아파트공략집 '비교 공략'용 생활권 상단 → docs/gongryak/data/tops.json
 *   node scripts/build_gongryak.js
 * 상단 = 생활권 대표 단지의 최근 6·12개월 매매(분양권·입주권 포함) 실제 최고 거래가.
 * 단지 연결은 docs/beta/index.html '상단 비교'와 같음. 평형 구간만 시세(cx.json)와 같은 84=70~95㎡, 59=50~70㎡
 *   (상단 비교의 80~90㎡로 하면 래미안대치팰리스 91㎡ 같은 대장이 빠져 '상단'이 '대장 시세'보다 낮아짐)
 * 형식: 생활권["구|이름"][평형][기간] = [만원, YYYYMMDD, 층, 단지, "분양권"|"입주권"|""]
 */
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.resolve(__dirname, ".."), OUT = path.join(ROOT, "docs/gongryak/data/tops.json");
const win = {}, ctx = vm.createContext({ window: win });
const run = f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx);
run("docs/data/index.js"); run("docs/lifezones.js");
if (fs.existsSync(path.join(ROOT, "data/site/lifezones_patch.js"))) run("data/site/lifezones_patch.js");
// 대표 단지 목록: 단지 마스터가 있으면 그걸로 (docs/beta/index.html의 patchZonesFromMaster와 같은 규칙)
const MF = path.join(ROOT, "docs/gongryak/data/master/complexes.json"), MZ = {};
if (fs.existsSync(MF)) JSON.parse(fs.readFileSync(MF, "utf8")).단지.forEach(x => (MZ[x.구 + "|" + x.생활권이름] = MZ[x.구 + "|" + x.생활권이름] || []).push(x));
for (const [gu, zs] of Object.entries(win.LIFEZONES["서울특별시"] || {})) zs.forEach(z => {
  const items = MZ[gu + "|" + z.name]; if (!items) return;
  z.short = {};
  z.complexes = items.map(x => {
    const names = x.실거래 && x.실거래.length ? x.실거래.map(t => t.이름) : [x.이름], tag = x.동 && x.동.length === 1 ? "@" + x.동[0] : "";
    const n = names.map(nm => nm + tag).join("|"); z.short[n] = x.이름; return n;
  });
});
const BANDS = { "84": [70, 95], "59": [50, 70] }, WINS = [6, 12];
const norm = s => String(s).replace(/\s+/g, "").toLowerCase();
const months = win.DATA_INDEX.months.map(Number), last = months[months.length - 1], out = {};
for (const [sido, gus] of Object.entries(win.LIFEZONES)) for (const [gu, zones] of Object.entries(gus)) {
  const code = (win.DATA_INDEX.regions[sido] || {})[gu]; if (!code) continue;
  run(`docs/data/${code}.js`);
  const D = win.DATA_GU[gu], rows = D.sale.concat((D.presale || []).map(r => [r[0], r[1], r[2], r[3], r[4], r[5], r[6] ? "입주권" : "분양권"]));
  zones.forEach(z => {
    const who = new Map();   // 실거래 단지 번호 → 화면 이름
    z.complexes.forEach(n => {
      const parts = n.split("|").map(p => { const [nm, dong] = p.split("@"); return { nm: norm(nm), dong }; });
      const label = (z.short && z.short[n]) || n.split("|")[0].split("@")[0];
      D.complexes.forEach((c, i) => { if (!who.has(i) && parts.some(p => p.nm === norm(c[0]) && (!p.dong || c[3].startsWith(p.dong)))) who.set(i, label); });
    });
    const o = {};
    for (const [A, [lo, hi]] of Object.entries(BANDS)) WINS.forEach(w => {
      const from = months[Math.max(0, months.length - w)]; let b = null;
      rows.forEach(r => { if (who.has(r[0]) && r[1] >= lo && r[1] < hi && r[2] >= from && r[2] <= last && (!b || r[4] > b[4])) b = r; });
      if (b) (o[A] = o[A] || {})[w] = [b[4], b[2] * 100 + b[3], b[5], who.get(b[0]), typeof b[6] === "string" ? b[6] : ""];
    });
    out[gu + "|" + z.name] = o;
  });
  delete win.DATA_GU[gu];
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ 기준월: last, 자료갱신: win.DATA_INDEX.updated, 만든곳: "scripts/build_gongryak.js", 생활권: out }));
console.log("tops.json", Object.keys(out).length, "생활권", fs.statSync(OUT).size, "bytes");
