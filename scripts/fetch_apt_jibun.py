#!/usr/bin/env python3
"""서울 아파트 단지별 지번·도로명 주소 모으기 (1회성, 아파트 지도 실좌표 보정용 → scripts/geocode_apt.py가 읽음).

국토부 매매·전월세 실거래 원자료에는 jibun·도로명 칸이 있지만 data/cache는 가볍게 하려고 이 칸을 뺐음.
그래서 최근 매매 36개월 + 전월세 24개월을 다시 받아 (구, 법정동, 단지명)마다 가장 많이 나온 지번·도로명만 남긴다.
결과: data/geo/apt_jibun.json  { "구|법정동|단지명": {"지번": "720", "도로명": "노해로 508", "n": 거래수} }
DATA_GO_KR_KEY 환경변수 필요(GitHub Actions secrets). 실행: python3 scripts/fetch_apt_jibun.py"""
import json, os, sys, time
from collections import Counter, defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_molit import APIS, call, month_list   # 같은 호출 방식(페이지 넘김·재시도) 재사용

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "geo", "apt_jibun.json")

def road(it):
    nm = (it.get("roadNm") or "").strip()
    if not nm: return ""
    b = (it.get("roadNmBonbun") or "").lstrip("0") or "0"
    s = (it.get("roadNmBubun") or "").lstrip("0")
    return f"{nm} {b}" + (f"-{s}" if s and s != "0" else "") if b != "0" else ""

def main():
    key = os.environ.get("DATA_GO_KR_KEY", "").strip()
    if not key: sys.exit("DATA_GO_KR_KEY 환경변수가 없습니다.")
    cfg = json.load(open(os.path.join(ROOT, "config.json"), encoding="utf-8"))
    gus = cfg["regions"]["서울특별시"]
    ms = month_list(cfg["start_ym"])
    plan = [("sale", m) for m in ms[-36:]] + [("rent", m) for m in ms[-24:]]
    J, R, N = defaultdict(Counter), defaultdict(Counter), Counter()
    fails = 0   # 연속 실패 수: 서버가 아예 응답하지 않으면 몇 시간 헛돌지 않도록 일찍 멈춘다
    for gu, lawd in gus.items():
        t0 = time.time(); n0 = sum(N.values())
        for kind, ym in plan:
            try:
                items = call(APIS[kind], key, lawd, ym)
            except Exception as e:
                print(f"  건너뜀 {gu} {kind} {ym}: {e}", file=sys.stderr, flush=True)
                fails += 1
                if fails >= 6: sys.exit("국토부 API가 연속 6번 응답하지 않아 멈춥니다. 잠시 뒤 다시 실행하세요.")
                continue
            fails = 0
            for it in items:
                nm, dong = (it.get("aptNm") or "").strip(), (it.get("umdNm") or "").strip()
                if not nm or not dong: continue
                k = f"{gu}|{dong}|{nm}"; N[k] += 1
                jb = (it.get("jibun") or "").strip()
                if jb: J[k][jb] += 1
                rd = road(it)
                if rd: R[k][rd] += 1
        print(f"{gu}: 단지 {len([k for k in N if k.startswith(gu + '|')])} · 거래 {sum(N.values()) - n0} · {time.time() - t0:.0f}초", flush=True)
    out = {k: {"지번": J[k].most_common(1)[0][0] if J[k] else "", "도로명": R[k].most_common(1)[0][0] if R[k] else "", "n": N[k]} for k in sorted(N)}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump({"설명": "서울 아파트 (구|법정동|단지명) → 최근 거래에서 가장 많이 나온 지번·도로명. 국토부 매매(36개월)·전월세(24개월) 실거래. scripts/fetch_apt_jibun.py",
                   "갱신": time.strftime("%Y-%m-%d"), "단지": out}, f, ensure_ascii=False, indent=0)
    print("완료:", len(out), "단지 · 지번 있음", sum(1 for v in out.values() if v["지번"]), "· 도로명 있음", sum(1 for v in out.values() if v["도로명"]))

if __name__ == "__main__":
    main()
