#!/usr/bin/env python3
"""서울 25개구 아파트 2년 수익률 (2024.11 → 2026.11)

원자료: data/cache/<구코드>_sale.json (국토부 아파트 매매 실거래가, 읽기만 함)
세대수: data/cache/hh_basic.json·hh_list.json (K-apt) — scripts/lib/names.js 규칙으로 자동 연결 (insta/scripts/kapt_match.js)

기준
- 매매만, 해제 거래(cdealType='O') 제외
- 시점 가격 = 기준월까지 3개월(9~11월) 실거래가 중앙값 — 12월은 신고 지연으로 불완전해 제외
    24.11 = 2024.09~11 / 26.11 = 2026.09~11
- 대표 평형 고정, 두 시점 같은 평형으로 비교
    84㎡ = 전용 83.00~85.99㎡ 를 한 묶음으로 봄
    그 밖의 평형 = 전용면적 정수(소수점 버림) 단위
    선택: 84㎡가 두 시점 모두 3건 이상이면 84㎡ → 아니면 두 시점 모두 3건 이상인 평형 중 2년 거래가 가장 많은 평형
          → 그런 평형이 없으면(거래 부족) 84㎡ 거래가 있으면 84㎡, 없으면 2년 거래가 가장 많은 평형
- 시점 거래 3건 미만 = '거래 부족' → 상승률 계산 안 함(빈칸 + 사유)
- 2년 거래량 = 2024.11~2026.11(25개월) 단지 전체 평형 매매 건수(해제 제외)
- 상승률 = (26.11 중앙값 − 24.11 중앙값) / 24.11 중앙값 × 100 — 만원 단위 중앙값으로 계산 후 소수 1자리 반올림
- 같은 단지가 실거래에서 이름이 조금씩 다르게(띄어쓰기·'아파트' 등) 올라온 경우 하나로 합침
- 대상 단지 = 2024.09~2026.11 사이 매매 거래가 1건 이상 있는 단지

DM용 전체 자료(all_complexes.*)는 '대표 거래 1건 비교' 기준 (릴스 25개는 위 중앙값 기준 그대로)
- 대표 평형 = 위와 같은 방식
- 24년 가격 = 같은 평형 2024.09.01~2025.01.31 거래 중 2024년 11월에 가장 가까운 1건
    (11월 15일과 날짜 차이가 가장 작은 거래 → 같으면 늦은 날짜 → 같은 날 여러 건이면 가운데 가격)
- 현재 가격 = 같은 평형 2025.02.01 이후 가장 최근 거래 1건(같은 날 여러 건이면 가운데 가격), 2026년 12월 신고분까지
- 해제 제외, 직거래 포함(표시)

사용: python3 insta/scripts/return2y.py
결과: insta/2026-11_return2y/
"""
import csv, glob, json, os, re, statistics, subprocess
from collections import Counter, defaultdict

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "insta", "2026-11_return2y")

W1 = ("202409", "202410", "202411")
W2 = ("202609", "202610", "202611")
P2Y = [f"{y}{m:02d}" for y in (2024, 2025, 2026) for m in range(1, 13)]
P2Y = [m for m in P2Y if "202411" <= m <= "202611"]
SCOPE = [m for m in [f"{y}{m:02d}" for y in (2024, 2025, 2026) for m in range(1, 13)] if "202409" <= m <= "202611"]
LOAD = [m for m in [f"{y}{m:02d}" for y in (2024, 2025, 2026) for m in range(1, 13)] if "202409" <= m <= "202612"]
import datetime as _dt
BASE_FROM, BASE_TO, BASE_REF = "20240901", "20250131", _dt.date(2024, 11, 15)
CUR_FROM = "20250201"
MIN_N = 3


def clean_name(s):  # names.js clean() 와 같은 정리(동네 이름 떼기 제외)
    t = str(s or "").lower()
    t = re.sub(r"[\s()·.,'’\-_&\[\]]", "", t)
    t = t.replace("에스케이", "sk").replace("ipark", "아이파크")
    t = re.sub(r"이편한세상|e-편한세상", "e편한세상", t).replace("엘지", "lg")
    t = re.sub(r"아파트|apt|분양|신시가지|서울|총세대기준", "", t)
    t = re.sub(r"제(\d)", r"\1", t)
    t = re.sub(r"(\d+)(단지|차)", r"\1", t)
    return t


def dkey(d):
    return re.sub(r"\d+가$", "", str(d or ""))


def area_type(a):
    return 84 if 83.0 <= a < 86.0 else int(a)


def eok(man):
    return None if man is None else round(man / 10000 + 1e-9, 1)


def main():
    gu_meta = json.load(open(os.path.join(ROOT, "docs/beta/data/x/gu.json"), encoding="utf-8"))["구"]
    code2gu = {v["코드"]: k for k, v in gu_meta.items()}

    # ── 1. 원자료 읽기 → 단지별 거래 ─────────────────────────
    groups = {}   # key → dict
    stat = Counter()
    for f in sorted(glob.glob(os.path.join(ROOT, "data/cache/*_sale.json"))):
        code = os.path.basename(f).split("_")[0]
        if code not in code2gu:
            continue
        gu = code2gu[code]
        d = json.load(open(f, encoding="utf-8"))
        for ym in LOAD:   # 12월은 '현재 가격(가장 최근 1건)'에만 씀 — 중앙값·대상 단지·2년 거래량에는 안 씀
            for r in d.get(ym, []):
                stat["전체"] += 1
                if (r.get("cdealType") or "").strip() == "O":
                    stat["해제 제외"] += 1
                    continue
                ym_r = f"{r['dealYear']}{int(r['dealMonth']):02d}"
                key = (gu, dkey(r["umdNm"]), clean_name(r["aptNm"]))
                g = groups.setdefault(key, dict(gu=gu, code=code, dongs=Counter(), names=Counter(),
                                                built=Counter(), deals=[]))
                g["dongs"][r["umdNm"]] += 1
                g["names"][r["aptNm"]] += 1
                g["built"][r.get("buildYear") or ""] += 1
                date8 = f"{ym_r}{int(r['dealDay']):02d}"
                g["deals"].append((ym_r, float(r["excluUseAr"]), int(r["dealAmount"].replace(",", "")),
                                   (r.get("dealingGbn") or "").strip(), date8, r.get("floor") or ""))
                stat["사용"] += 1

    # ── 2. K-apt 연결(세대수) ─────────────────────────────────
    keys = list(groups)
    req = []
    for i, k in enumerate(keys):
        g = groups[k]
        req.append(dict(key=str(i), gu=g["gu"], dong=g["dongs"].most_common(1)[0][0],
                        names=list(g["names"]), built=g["built"].most_common(1)[0][0]))
    res = json.loads(subprocess.run(["node", os.path.join(ROOT, "insta/scripts/kapt_match.js")],
                                    input=json.dumps(req, ensure_ascii=False), capture_output=True,
                                    text=True, check=True).stdout)
    for i, k in enumerate(keys):
        groups[k]["kapt"] = res.get(str(i))

    # ── 3. 이름 변형 합치기: 같은 구·법정동, 같은 K-apt로 연결, 준공 1년 이내, 그리고 두 실거래 이름이
    #       names.js 규칙으로도 같은 단지(60점↑)일 때만. (1단지↔2단지, 삼성↔롯데캐슬처럼 다르면 안 합침)
    merged_log = []
    by_code = defaultdict(list)
    for k in keys:
        g = groups[k]
        if g["kapt"]:
            by_code[(g["gu"], k[1], tuple(g["kapt"]["codes"]))].append(k)
    cand = []
    for ck, ks in by_code.items():
        for a in range(len(ks)):
            for b in range(a + 1, len(ks)):
                cand.append((ks[a], ks[b]))
    def top_name(k):
        return groups[k]["names"].most_common(1)[0][0]
    scores = json.loads(subprocess.run(["node", os.path.join(ROOT, "insta/scripts/kapt_match.js")],
                                       input=json.dumps({"pairs": [[groups[a]["gu"], top_name(a), top_name(b)] for a, b in cand]},
                                                        ensure_ascii=False), capture_output=True, text=True, check=True).stdout)
    parent = {}
    def find(k):
        while parent.get(k, k) != k:
            k = parent[k]
        return k
    for (a, b), sc in zip(cand, scores):
        ba = int(groups[a]["built"].most_common(1)[0][0] or 0); bb = int(groups[b]["built"].most_common(1)[0][0] or 0)
        if sc < 60 or (ba and bb and abs(ba - bb) > 1):
            continue
        ra, rb = find(a), find(b)
        if ra != rb:
            if len(groups[ra]["deals"]) < len(groups[rb]["deals"]):
                ra, rb = rb, ra
            parent[rb] = ra
    for k in list(keys):
        r = find(k)
        if r != k and k in groups:
            head, g = groups[r], groups.pop(k)
            merged_log.append(dict(구=head["gu"], 남긴이름=top_name(r), 합친이름=" / ".join(g["names"]), K_apt=head["kapt"]["kname"]))
            head["dongs"].update(g["dongs"]); head["names"].update(g["names"])
            head["built"].update(g["built"]); head["deals"] += g["deals"]

    # 한 K-apt 코드에 서로 다른 단지가 여럿 연결 = 공동 등록 → 단지별 세대수를 알 수 없음(합계만)
    code_use = Counter(c for g in groups.values() if g["kapt"] for c in g["kapt"]["codes"])
    for g in groups.values():
        kp = g["kapt"]
        if kp and any(code_use[c] > 1 for c in kp["codes"]):
            kp["joint"] = f"K-apt 공동 등록 '{kp['kname']}'(합계 {kp['hh']:,}세대) — 단지별 값 없음" if kp["hh"] else "K-apt 공동 등록"
    MANUAL = {  # 사이트 단지 마스터(report.json)에서도 세대수 없음으로 확인된 곳 — 사유만 적음(값 추정 안 함)
        ("성북구", "한진(609-1)"): "K-apt에 '돈암한신한진'(한신+한진 합계 3,929세대)으로 공동 등록 — 한진 단독 값 없음",
        ("관악구", "관악드림(동아)"): "K-apt에 '관악드림타운'(삼성+동아 합계 3,544세대)으로 공동 등록 추정 — 동아 단독 값 없음",
        ("중랑구", "신내6대주"): "K-apt에 '신내6단지'(합계 1,609세대)로 공동 등록 추정 — 대주 단독 값 없음",
    }

    # ── 4. 단지별 계산 ────────────────────────────────────────
    rows = []
    for k, g in groups.items():
        all_deals = g["deals"]
        deals = [d for d in all_deals if d[0] in SCOPE]
        if not deals:   # 대상 단지 = 2024.09~2026.11 거래 1건 이상 (12월 거래만 있는 단지는 제외)
            continue
        vol2y = sum(1 for d in deals if d[0] in P2Y)
        by_type = defaultdict(lambda: dict(w1=[], w2=[], p2y=0))
        for ym, a, p, *_ in deals:
            t = by_type[area_type(a)]
            if ym in W1: t["w1"].append(p)
            if ym in W2: t["w2"].append(p)
            if ym in P2Y: t["p2y"] += 1
        ok = lambda t: len(by_type[t]["w1"]) >= MIN_N and len(by_type[t]["w2"]) >= MIN_N
        comparable = [t for t in by_type if ok(t)]
        if 84 in comparable:
            rep = 84
        elif comparable:
            rep = sorted(comparable, key=lambda t: (-by_type[t]["p2y"], abs(t - 84)))[0]
        elif any(by_type[84]["w1"] or by_type[84]["w2"] or by_type[84]["p2y"] for _ in [0]) and 84 in by_type:
            rep = 84
        else:
            rep = sorted(by_type, key=lambda t: (-by_type[t]["p2y"], -(len(by_type[t]["w1"]) + len(by_type[t]["w2"])), abs(t - 84)))[0]
        t = by_type[rep]
        n1, n2 = len(t["w1"]), len(t["w2"])
        m1 = statistics.median(t["w1"]) if n1 >= MIN_N else None
        m2 = statistics.median(t["w2"]) if n2 >= MIN_N else None
        reason = []
        if n1 < MIN_N: reason.append(f"24.11 거래 부족({n1}건)")
        if n2 < MIN_N: reason.append(f"26.11 거래 부족({n2}건)")
        rate = round((m2 - m1) / m1 * 100 + 1e-9, 1) if (m1 and m2) else None
        # DM용: 대표 거래 1건 비교
        rd = [d for d in all_deals if area_type(d[1]) == rep]
        def pick_mid(ds):
            ds = sorted(ds, key=lambda d: d[2]); return ds[(len(ds) - 1) // 2]
        def dday(d8):
            return abs((_dt.date(int(d8[:4]), int(d8[4:6]), int(d8[6:])) - BASE_REF).days)
        bc = [d for d in rd if BASE_FROM <= d[4] <= BASE_TO]
        b = None
        if bc:
            best = min(dday(d[4]) for d in bc)
            bc = [d for d in bc if dday(d[4]) == best]
            last = max(d[4] for d in bc)
            b = pick_mid([d for d in bc if d[4] == last])
        cc = [d for d in rd if d[4] >= CUR_FROM]
        c = None
        if cc:
            last = max(d[4] for d in cc)
            c = pick_mid([d for d in cc if d[4] == last])
        one_reason = []
        if not b: one_reason.append("24년 기준 거래 없음(같은 평형 2024.9~2025.1)")
        if not c: one_reason.append("2025.2 이후 같은 평형 거래 없음")
        one_rate = round((c[2] - b[2]) / b[2] * 100 + 1e-9, 1) if (b and c) else None
        fmt = lambda d8: f"{d8[:4]}.{d8[4:6]}.{d8[6:]}"
        gbn = lambda d: "직거래" if d[3] == "직거래" else ("중개" if d[3] == "중개거래" else "구분 없음")
        cur_age = None
        if c:
            cd = _dt.date(int(c[4][:4]), int(c[4][4:6]), int(c[4][6:]))
            cur_age = (_dt.date(2026, 12, 13) - cd).days // 30
        one = {
            "24년 거래일": fmt(b[4]) if b else None, "24년 가격(억)": eok(b[2]) if b else None,
            "24년 거래 구분": gbn(b) if b else None, "24년 층": b[5] if b else None,
            "24년 전용면적": b[1] if b else None, "24년 가격(만원)": b[2] if b else None,
            "현재 거래일": fmt(c[4]) if c else None, "현재 가격(억)": eok(c[2]) if c else None,
            "현재 거래 구분": gbn(c) if c else None, "현재 층": c[5] if c else None,
            "현재 전용면적": c[1] if c else None, "현재 가격(만원)": c[2] if c else None,
            "1건 상승률(%)": one_rate, "계산 불가 사유": " / ".join(one_reason),
            "직거래 포함": "직거래 포함" if any(x and x[3] == "직거래" for x in (b, c)) else "",
            "현재 거래 경과": (f"{cur_age}개월 전 거래" if cur_age is not None and cur_age >= 6 else ""),
        }
        kp = g["kapt"]
        built = g["built"].most_common(1)[0][0] or (kp or {}).get("use") or ""
        name = g["names"].most_common(1)[0][0]
        rows.append({
            "구": g["gu"], "동": g["dongs"].most_common(1)[0][0], "단지명": name,
            "대표 평형": "84㎡" if rep == 84 else f"{rep}㎡",
            "세대수": kp["hh"] if kp and kp["hh"] and not kp.get("joint") else None,
            "준공연도": built,
            "2년 거래량": vol2y,
            "대표평형 2년 거래량": t["p2y"],
            "24.11 가격(억)": eok(m1), "26.11 가격(억)": eok(m2), "상승률(%)": rate,
            "거래 부족": "거래 부족" if reason else "",
            "빈칸 사유": " / ".join(reason),
            "24.11 계산 건수": n1, "26.11 계산 건수": n2,
            "24.11 중앙값(만원)": int(m1) if m1 is not None and m1 == int(m1) else m1,
            "26.11 중앙값(만원)": int(m2) if m2 is not None and m2 == int(m2) else m2,
            "세대수 사유": MANUAL.get((g["gu"], name)) or (kp.get("joint") if kp and kp.get("joint") else
                          ("" if kp and kp["hh"] else "K-apt 단지 목록에서 찾지 못함")),
            "K-apt 단지명": kp["kname"] if kp else "", "K-apt 코드": "+".join(kp["codes"]) if kp else "",
            "실거래 이름(합친 것)": " / ".join(g["names"]),
            **one,
        })
    return rows, stat, merged_log


def write_csv(path, rows, cols):
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({c: ("" if r.get(c) is None else r.get(c)) for c in cols})


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    rows, stat, mlog = main()
    rows.sort(key=lambda r: (r["구"], r["동"], r["단지명"]))

    # 릴스용 25개: 구별 비교 가능 단지 중 2년 거래량 최다(동률이면 세대수 큰 쪽)
    reels = []
    for gu in sorted({r["구"] for r in rows}):
        c = [r for r in rows if r["구"] == gu and r["상승률(%)"] is not None]
        c.sort(key=lambda r: (-r["2년 거래량"], -(r["세대수"] or 0)))
        if c:
            c[0]["선정 비고"] = ""
            reels.append(c[0])
            continue
        # 두 시점 모두 3건↑인 단지가 없는 구: 24.11 전후 거래(3건↑)가 있는 단지 중 2년 거래량 최다 → 26.11 빈칸 + 사유
        c = [r for r in rows if r["구"] == gu and r["24.11 계산 건수"] >= 3]
        c.sort(key=lambda r: (-r["2년 거래량"], -(r["세대수"] or 0)))
        if c:
            c[0]["선정 비고"] = "이 구에는 두 시점 모두 거래 3건 이상인 단지가 없음 — 24.11 거래가 있는 단지 중 2년 거래량 최다"
            reels.append(c[0])
    RC = ["구", "단지명", "대표 평형", "세대수", "2년 거래량", "24.11 가격(억)", "26.11 가격(억)", "상승률(%)",
          "24.11 계산 건수", "26.11 계산 건수", "빈칸 사유", "세대수 사유", "선정 비고"]
    by_ret = sorted(reels, key=lambda r: -(r["상승률(%)"] if r["상승률(%)"] is not None else -1e9))
    write_csv(os.path.join(OUT, "reels25_by_return.csv"), by_ret, RC)
    write_csv(os.path.join(OUT, "reels25_by_gu.csv"), reels, RC)

    AC = ["구", "동", "단지명", "대표 평형", "세대수", "준공연도", "2년 거래량",
          "24년 거래일", "24년 가격(억)", "24년 거래 구분", "현재 거래일", "현재 가격(억)", "현재 거래 구분",
          "1건 상승률(%)", "계산 불가 사유", "직거래 포함", "현재 거래 경과",
          "24년 층", "현재 층", "24년 전용면적", "현재 전용면적", "24년 가격(만원)", "현재 가격(만원)",
          "대표평형 2년 거래량", "세대수 사유", "K-apt 단지명", "K-apt 코드", "실거래 이름(합친 것)"]
    write_csv(os.path.join(OUT, "all_complexes.csv"), rows, AC)

    n_all = len(rows)
    n_ok = sum(1 for r in rows if r["상승률(%)"] is not None)
    n_short = n_all - n_ok
    n1_ok = sum(1 for r in rows if r["1건 상승률(%)"] is not None)
    n1_direct = sum(1 for r in rows if r["직거래 포함"])
    n1_old = sum(1 for r in rows if r["1건 상승률(%)"] is not None and r["현재 거래 경과"])
    n_hh = sum(1 for r in rows if not r["세대수"])
    head = (f"이 자료는 국토교통부 아파트 매매 실거래가 공개자료를 바탕으로 서울 25개 구 {n_all:,}개 단지의 "
            f"2년 가격 변화를 정리한 것입니다(단지는 실거래가에 신고된 단지명 기준이며 띄어쓰기 등 표기 차이만 하나로 합쳤고, "
            f"2024년 9월~2026년 11월에 매매가 1건 이상 있는 단지만 셌습니다). 전세·월세와 분양권·입주권 거래는 포함하지 않았고, "
            f"계약 후 해제된 거래는 제외했습니다. ")
    note_reels = head + (
            f"두 비교 시점(2024년 11월, 2026년 11월)의 가격은 각각 그 달까지 3개월(2024년 9~11월, 2026년 9~11월) "
            f"실거래가의 중앙값이며(12월 거래는 신고 지연으로 불완전해 제외), 단지마다 대표 평형 하나를 정해(전용 84㎡ 우선, 84㎡를 비교할 수 없으면 거래가 가장 많은 평형) "
            f"두 시점 모두 같은 평형으로 비교했습니다. 한 시점의 거래가 3건 미만인 단지는 '거래 부족'으로 표시하고 상승률을 계산하지 않았습니다"
            f"(상승률 계산 {n_ok:,}개, 거래 부족 {n_short:,}개). 가격은 억 원 단위 소수점 첫째 자리, 상승률은 만원 단위 중앙값으로 계산해 "
            f"소수점 첫째 자리까지 표시했습니다. 세대수는 공동주택관리정보시스템(K-apt) 자료를 연결했으며, 연결되지 않은 단지는 빈칸입니다. "
            f"실거래 신고는 계약 후 30일 이내에 하면 되므로, 11월 거래 일부는 신고 지연으로 미반영될 수 있습니다(자료 갱신일 2026년 12월 13일).")
    note = head + (
            f"단지마다 대표 평형 하나를 정하고(전용 84㎡ 우선, 84㎡를 비교할 수 없으면 거래가 가장 많은 평형), 같은 평형의 실거래 2건을 비교했습니다. "
            f"24년 가격은 2024년 9월~2025년 1월 거래 중 2024년 11월에 가장 가까운 1건(11월 15일과 날짜 차이가 가장 작은 거래)이고, "
            f"현재 가격은 2025년 2월 이후 가장 최근 거래 1건(2026년 12월 13일 자료 갱신분까지)이며, 두 거래의 계약일을 함께 적었습니다. "
            f"상승률은 (현재 가격 − 24년 가격) ÷ 24년 가격 × 100을 소수점 첫째 자리까지, 가격은 억 원 단위 소수점 첫째 자리로 표시했습니다. "
            f"직거래도 포함했으며 해당 거래는 '직거래'로 표시했습니다. 두 거래 중 하나라도 없는 단지는 상승률을 비우고 사유를 적었습니다"
            f"(상승률 계산 {n1_ok:,}개, 계산 불가 {n_all - n1_ok:,}개). "
            f"단지별 대표 거래 1건 비교이며 층·동·수리 상태에 따라 실제 시세와 다를 수 있습니다. "
            f"세대수는 공동주택관리정보시스템(K-apt) 자료를 연결했으며, 연결되지 않은 단지는 빈칸입니다. "
            f"실거래 신고는 계약 후 30일 이내에 하면 되므로 최근 거래 일부는 신고 지연으로 미반영될 수 있습니다.")
    open(os.path.join(OUT, "기준설명_DM.txt"), "w", encoding="utf-8").write(note + "\n")
    open(os.path.join(OUT, "기준설명_릴스.txt"), "w", encoding="utf-8").write(note_reels + "\n")
    if os.path.exists(os.path.join(OUT, "기준설명.txt")):
        os.remove(os.path.join(OUT, "기준설명.txt"))

    # 엑셀 (DM용)
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter
    wb = Workbook()
    ws = wb.active; ws.title = "기준 설명"
    ws["A1"] = f"서울 25개구 아파트 2년 수익률 · 전체 {n_all:,}개 단지 (상승률 계산 {n1_ok:,}개)"
    ws["A1"].font = Font(bold=True, size=14)
    ws["A3"] = note; ws["A3"].alignment = Alignment(wrap_text=True, vertical="top")
    ws.column_dimensions["A"].width = 120; ws.row_dimensions[3].height = 300
    ws["A5"] = (f"전체 단지 {n_all:,}개 · 상승률 계산 {n1_ok:,}개 · 계산 불가 {n_all - n1_ok:,}개 · "
                f"직거래 포함 {n1_direct:,}개 · 현재 거래가 6개월 이상 전 {n1_old:,}개 · 세대수 빈칸 {n_hh:,}개")

    def sheet(title, data, cols, gray_if):
        s = wb.create_sheet(title)
        s.append(cols)
        for c in s[1]:
            c.font = Font(bold=True); c.fill = PatternFill("solid", fgColor="EEEEEE")
        gray = PatternFill("solid", fgColor="F3F3F3")
        for r in data:
            s.append([r.get(c) for c in cols])
            if gray_if(r):
                for c in s[s.max_row]:
                    c.fill = gray
        for i, c in enumerate(cols, 1):
            s.column_dimensions[get_column_letter(i)].width = max(10, min(40, len(c) * 2 + 2))
        s.freeze_panes = "A2"; s.auto_filter.ref = s.dimensions
    sheet("전체 단지", rows, AC, lambda r: r["1건 상승률(%)"] is None)
    if mlog:
        sheet("이름 합친 단지(검증)", mlog, list(mlog[0]), lambda r: False)
    wb.save(os.path.join(OUT, "all_complexes.xlsx"))
    print(f"DM 1건 기준: 계산 {n1_ok} · 계산 불가 {n_all - n1_ok} · 직거래 포함 {n1_direct} · 현재거래 6개월↑ {n1_old}")

    print(dict(stat))
    print(f"전체 {n_all} · 계산 {n_ok} · 거래부족 {n_short} · 세대수 미연결 {n_hh} · 이름 합침 {len(mlog)}")
    for r in by_ret:
        print(r["구"], r["단지명"], r["대표 평형"], r["세대수"], r["2년 거래량"], r["24.11 가격(억)"], r["26.11 가격(억)"],
              r["상승률(%)"], r["24.11 계산 건수"], r["26.11 계산 건수"], r["세대수 사유"][:30], r["빈칸 사유"])
