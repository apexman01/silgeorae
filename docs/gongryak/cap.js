// 자본 계산기 — 규칙(data/rules.json)으로 매수 가능 가격 계산. 단위: 억 원.
// 화면(mine.html '갈 수 있는 곳')과 검증 스크립트가 같이 씀. 규칙 값은 여기 쓰지 않고 rules.json에서만 읽음.
const CAP = (() => {
  const r1 = v => Math.round(v * 1e4) / 1e4;
  // "(가격억×2/3−3)%" 같은 식 → P(억)를 넣어 비율(소수)을 돌려주는 함수
  function formula(s) {
    const e = String(s).replace(/가격억/g, "P").replace(/×/g, "*").replace(/÷/g, "/").replace(/[−–]/g, "-").replace(/%\s*$/, "").trim();
    if (!/^[\dP+\-*/(). ]+$/.test(e)) throw new Error("취득세 식을 읽을 수 없음: " + s);
    const f = new Function("P", "return (" + e + ")");
    return P => f(P) / 100;
  }
  const pctOf = s => { const m = String(s).match(/([\d.]+)\s*%/); if (!m) throw new Error("비율을 읽을 수 없음: " + s); return +m[1] / 100; };
  // 원리금균등: 월 상환액 1당 빌릴 수 있는 원금
  const annuity = (rate, years) => { const i = rate / 12, n = years * 12; return i === 0 ? n : (1 - Math.pow(1 + i, -n)) / i; };

  function make(R) {
    const T = R.취득세_1주택, mid = formula(T["6~9억"]), edu = pctOf(T.지방교육세);
    const regulated = !!(R.규제지역 && R.규제지역.서울);
    const ltv = regulated ? R.LTV.규제지역 : R.LTV.비규제;
    const tiers = R.주담대캡_수도권규제.구간;
    const capOf = P => { if (!regulated) return Infinity; const t = tiers.find(t => t.상한가 == null || P <= t.상한가 + 1e-9); return t ? t.한도 : 0; };
    const taxRate = P => P <= 6 + 1e-9 ? T["6억이하"] : P <= 9 + 1e-9 ? mid(P) : T["9억초과"];
    // 생애최초 감면: 취득가액 상한 이하면 산출 취득세에서 공제액만큼 뺌(지방교육세·농특세는 감면 전 기준)
    const FC = R.취득세_생애최초감면;
    const tax = (P, over85, first) => {
      const base = P * taxRate(P), cut = first && FC && P <= FC.취득가액상한 + 1e-9 ? Math.min(base, FC.공제) : 0;
      return { 본세: base - cut, 교육세: base * edu, 농특세: over85 ? P * T.농특세_85초과 : 0, 율: taxRate(P), 감면: cut };
    };
    const feeRate = P => { const b = R.중개보수_매매.구간; const t = b.find(([lo, hi]) => P >= lo - 1e-9 && (hi == null || P < hi - 1e-9)); return t ? t[2] : b[0][2]; };
    // 중개보수(부가세 포함): 가격 × 상한 요율(한도액이 있는 구간은 한도까지) × (1 + 부가세). 일반과세 10% 기준
    const fee = P => { const b = R.중개보수_매매.구간, t = b.find(([lo, hi]) => P >= lo - 1e-9 && (hi == null || P < hi - 1e-9)) || b[0]; const base = t[3] != null ? Math.min(P * t[2], t[3]) : P * t[2]; return { 본: base, 부가세: base * (R.중개보수_매매.부가세 || 0), 합: base * (1 + (R.중개보수_매매.부가세 || 0)) }; };
    return { R, ltv, regulated, capOf, taxRate, tax, feeRate, fee, tiers };
  }

  // inp: {자본(억), 연소득(억), 기타연상환(억), 월상환(억, 없으면 null), 금리(소수), 전용85초과(bool)}
  function calc(R, inp, opt = {}) {
    const M = make(R), D = R.DSR;
    if (inp.생애최초 && R.LTV.생애최초 != null && M.regulated) M.ltv = R.LTV.생애최초;   // 규제지역 생애최초 구입: LTV 70%(주담대 한도는 그대로)
    const rate = inp.금리 != null ? inp.금리 : D.기본금리_가정;
    const dsrLimit = inp.연소득 != null ? Math.max(0, (inp.연소득 * D.은행 - (inp.기타연상환 || 0)) / 12 * annuity(rate + D.스트레스금리_수도권, D.만기년)) : Infinity;
    const monLimit = inp.월상환 != null ? inp.월상환 * annuity(rate, D.만기년) : Infinity;
    const capOf = opt.capOverride || M.capOf;
    function at(P) {
      const parts = { LTV: M.ltv * P, 캡: capOf(P), DSR: dsrLimit, 월상환: monLimit };
      const loan = Math.max(0, Math.min(...Object.values(parts)));
      const by = Object.keys(parts).filter(k => Math.abs(parts[k] - loan) < 1e-9).join("·") || "LTV";
      const t = M.tax(P, inp.전용85초과, inp.생애최초), fe = M.fee(P), fee = fe.합;
      const need = P - loan + t.본세 + t.교육세 + t.농특세 + fee;
      return { 가격: P, 대출: r1(loan), 제약: by, 한도들: parts, 취득세: r1(t.본세 + t.교육세 + t.농특세), 취득세율: t.율, 취득세감면: r1(t.감면), 중개보수: r1(fee), 중개보수본: r1(fe.본), 중개부가세: r1(fe.부가세), 부대비용: r1(t.본세 + t.교육세 + t.농특세 + fee), 필요현금: r1(need) };
    }
    // 0.1억 단위로 전 구간 스캔 (절벽 때문에 중간에 막혀도 끝까지 봄)
    const MAXK = opt.maxK || 1000;   // 100억까지
    let best = null, firstBlock = null;
    for (let k = 1; k <= MAXK; k++) {
      const a = at(k / 10);
      if (a.필요현금 <= inp.자본 + 1e-9) best = a;
      else if (!firstBlock && best) firstBlock = a;
    }
    const out = { ltv: M.ltv, 금리: rate, DSR한도: dsrLimit, 월상환한도: monLimit, 최대: best, 강의: inp.자본 / (1 - M.ltv), at };
    // 절벽: 캡 구간 경계 b 바로 위가 막혀서 b에 머무는 경우 — 경계 아래 한도가 계속된다면 어디까지 갔을지
    if (best && M.regulated && !opt.capOverride) {
      for (let j = 0; j < M.tiers.length - 1; j++) {
        const b = M.tiers[j].상한가, lowCap = M.tiers[j].한도, highCap = M.tiers[j + 1].한도;
        if (best.가격 > b + 1e-9) continue;
        const above = at(Math.round(b * 10 + 1) / 10);
        if (above.필요현금 <= inp.자본) continue;
        const free = calc(R, inp, { capOverride: P => (P <= b + 1e-9 ? M.capOf(P) : lowCap), maxK: MAXK });
        if (free.최대 && free.최대.가격 > best.가격 + 1e-9) {
          out.절벽 = { 경계: b, 한도전: lowCap, 한도후: highCap, 위: above, 부족: r1(above.필요현금 - inp.자본), 절벽없으면: free.최대.가격 };
        }
        break;
      }
    }
    return out;
  }
  // 저장된 입력값(mine.html '갈 수 있는 곳', 키 silgeorae_cap_v1)으로 매수 가능 가격(억)만 돌려줌. 입력이 모자라면 null.
  // 1주택 갈아타기: 예상 매도가 − 남은 주담대 − 매도 중개보수(부가세 포함) = 순 현금. (양도세는 넣지 않음: 1세대1주택 비과세 요건 충족 가정)
  function sellNet(R, IN) {
    const n = v => { const x = parseFloat(v); return isFinite(x) ? x : null; };
    if (!IN || !IN.갈) return null;
    const 매도 = n(IN.매도); if (!매도) return null;
    const 잔대 = n(IN.잔대) || 0, f = make(R).fee(매도);
    return { 매도, 잔대, 중개: r1(f.합), 중개본: r1(f.본), 중개부가세: r1(f.부가세), 순: r1(매도 - 잔대 - f.합) };
  }
  // 계산에 쓰는 총 가용 현금 = 직접 입력한 현금 + (갈아타기면) 매도 후 순 현금
  function cashOf(R, IN) {
    const n = v => { const x = parseFloat(v); return isFinite(x) ? x : null; };
    const s = sellNet(R, IN);
    return (n(IN && IN.자본) || 0) + (s ? Math.max(0, s.순) : 0);
  }
  function budget(R, IN) {
    const n = v => { const x = parseFloat(v); return isFinite(x) ? x : null; };
    const 자본 = cashOf(R, IN) || null, 소득 = n(IN && IN.소득);
    if (!R || !자본 || !소득) return null;
    const rate = n(IN.금리) != null ? n(IN.금리) / 100 : R.DSR.기본금리_가정;
    const r = calc(R, { 자본, 연소득: 소득 / 1e4, 기타연상환: (n(IN.기타) || 0) / 1e4, 월상환: n(IN.월) != null ? n(IN.월) / 1e4 : null, 금리: rate, 생애최초: !!IN.첫 && !IN.갈 });
    return r.최대 ? r.최대.가격 : null;
  }
  // 이 집(시세, 만원)을 사고 남는(+)·모자란(−) 현금(만원). 단지 화면 '내 돈으로 사면'과 같은 계산이라 모든 화면의 여유·부족이 같음
  function room(R, IN, man) {
    const n = v => { const x = parseFloat(v); return x > 0 ? x : null; }, cash = R && IN ? cashOf(R, IN) : 0, 소득 = n(IN && IN.소득);
    if (!man || !(cash > 0) || !소득) return null;
    const q = calc(R, { 자본: cash, 연소득: 소득 / 1e4, 기타연상환: (n(IN.기타) || 0) / 1e4, 월상환: n(IN.월) ? n(IN.월) / 1e4 : null, 금리: n(IN.금리) ? n(IN.금리) / 100 : R.DSR.기본금리_가정, 생애최초: !!IN.첫 && !IN.갈 }, { maxK: 1 }).at(Math.round(man / 1e3) / 10);
    return Math.round((cash - q.필요현금) * 1e3) * 10;
  }
  return { make, calc, annuity, budget, room, sellNet, cashOf };
})();
if (typeof module !== "undefined") module.exports = CAP;
