#!/usr/bin/env python3
"""apt.json 단지 1,646곳의 실제 좌표를 네이버 클라우드 Geocoding API로 1회 조회해
docs/gongryak/data/x/apt_coords.json(캐시)에 저장한다. 다음 빌드(scripts/build_beta.js)는 이 캐시만 읽고 API를 다시 부르지 않음.

인증 값은 환경변수로만 받음(코드·파일·커밋에 남기지 않음):
  NAVER_CLIENT_ID=... NAVER_CLIENT_SECRET=... python3 scripts/geocode_apt.py [--limit N] [--retry-failed]

쿼리 순서: J 서울특별시 {구} {법정동} {지번} → R 서울특별시 {구} {도로명}   (data/geo/apt_jibun.json에 주소가 있을 때)
        → ① 서울특별시 {구} {법정동} {검색명} → ② 서울특별시 {구} {검색명} → ③ 서울특별시 {구} {법정동} {단지명}
네이버 Geocoding은 주소 검색이라 단지 이름(①②③)만으로는 거의 찾지 못함 → 국토부 실거래 지번·도로명(fetch_apt_jibun.py)을 먼저 씀.
결과의 구(SIGUGUN)가 단지의 구와 다르면 버림.
서울 범위(위도 37.41~37.71, 경도 126.76~127.19) 밖 결과는 버리고 다음 쿼리로. 요청 간 0.4초(초당 2.5건 이하), 실패 시 1회 재시도.
이미 캐시에 있는 단지는 건너뜀(--retry-failed면 실패 단지만 다시)."""
import json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APT = os.path.join(ROOT, "docs/gongryak/data/x/apt.json")
OUT = os.path.join(ROOT, "docs/gongryak/data/x/apt_coords.json")
JIB = os.path.join(ROOT, "data/geo/apt_jibun.json")
MASTER = os.path.join(ROOT, "docs/gongryak/data/master/complexes.json")
URL = "https://maps.apigw.ntruss.com/map-geocode/v2/geocode"
LA, LO = (37.41, 37.71), (126.76, 127.19)
GAP = 0.4

def clean(s):
    return re.sub(r"\s+", " ", re.sub(r"\(.*?\)", " ", s or "")).strip()

def nk(s):   # 이름 비교용: 괄호·공백·'아파트'·끝 '단지' 제거
    s = re.sub(r"\(.*?\)|아파트|\s", "", s or "")
    return re.sub(r"단지$", "", s).lower()

def jibun_index():
    """(구, 법정동, 이름키) → 주소, (구, 이름키) → 주소. 같은 키면 거래가 많은 쪽."""
    if not os.path.exists(JIB): return {}, {}
    A, B = {}, {}
    for k, v in json.load(open(JIB, encoding="utf-8"))["단지"].items():
        g, d, n = k.split("|", 2)
        if not (v.get("지번") or v.get("도로명")): continue
        for key, M in (((g, d, nk(n)), A), ((g, nk(n)), B)):
            if key not in M or M[key]["n"] < v["n"]: M[key] = dict(v, 동=d)
    return A, B

def master_names():
    if not os.path.exists(MASTER): return {}
    out = {}
    for c in json.load(open(MASTER, encoding="utf-8"))["단지"]:
        out[(c["구"], c["이름"])] = [x["이름"] for x in c.get("실거래", [])] + c.get("별칭", [])
    return out

def call(q, cid, sec):
    req = urllib.request.Request(URL + "?" + urllib.parse.urlencode({"query": q}),
                                 headers={"x-ncp-apigw-api-key-id": cid, "x-ncp-apigw-api-key": sec, "Accept": "application/json"})
    for t in range(2):   # 1회 재시도
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                raise SystemExit(f"인증 오류 HTTP {e.code}: Geocoding 사용 신청·키를 확인하세요 ({e.read()[:200]!r})")
            err = e
        except Exception as e:
            err = e
        time.sleep(1.5)
    print("  요청 실패:", type(err).__name__, file=sys.stderr)
    return None

def save(cache):
    cache["설명"] = "apt.json 단지 실제 좌표 캐시(네이버 클라우드 Geocoding, scripts/geocode_apt.py가 만듦). 좌표.k = 성공한 쿼리(J 구+동+지번, R 구+도로명 — 국토부 실거래 주소 / 1 구+동+검색명, 2 구+검색명, 3 구+동+단지명). 실패 단지는 build_beta.js가 법정동 안 대략 위치로 채움."
    cache["갱신"] = time.strftime("%Y-%m-%d")
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False, indent=0, sort_keys=True)

def main():
    cid, sec = os.environ.get("NAVER_CLIENT_ID"), os.environ.get("NAVER_CLIENT_SECRET")
    if not cid or not sec:
        raise SystemExit("환경변수 NAVER_CLIENT_ID, NAVER_CLIENT_SECRET이 필요합니다.")
    lim = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
    retry = "--retry-failed" in sys.argv
    rows = json.load(open(APT, encoding="utf-8"))["단지"]
    JA, JB = jibun_index(); MN = master_names()
    print(f"지번 자료: {'있음 ' + str(len(JA)) + '곳' if JA else '없음(이름 쿼리만)'}")
    cache = json.load(open(OUT, encoding="utf-8")) if os.path.exists(OUT) else {"좌표": {}, "실패": {}}
    C, F = cache["좌표"], cache["실패"]
    todo = [r for r in rows if r["id"] not in C and (retry or r["id"] not in F)]
    if lim: todo = todo[:lim]
    print(f"전체 {len(rows)} · 캐시 {len(C)} · 이번 조회 {len(todo)}")
    for i, r in enumerate(todo, 1):
        g, d, q, n = r["g"], (r.get("d") or "").split("·")[0], clean(r.get("q") or r["n"]), clean(r["n"])
        # 국토부 실거래 주소 찾기: 법정동(“A·B”면 둘 다) × 이름 후보(단지명·검색명·마스터 실거래명·별칭)
        names = [r["n"], r.get("q") or ""] + MN.get((g, r["n"]), [])
        ad = None
        for dd in (r.get("d") or "").split("·"):
            for nm in names:
                ad = ad or JA.get((g, dd, nk(nm)))
        for nm in names:
            ad = ad or JB.get((g, nk(nm)))
        qs = []
        if ad and ad.get("지번"): qs.append(("J", f"서울특별시 {g} {ad['동']} {ad['지번']}"))
        if ad and ad.get("도로명"): qs.append(("R", f"서울특별시 {g} {ad['도로명']}"))
        qs += [(1, f"서울특별시 {g} {d} {q}"), (2, f"서울특별시 {g} {q}"), (3, f"서울특별시 {g} {d} {n}")]
        hit, seen = None, set()
        for k, s in qs:
            if s in seen: continue
            seen.add(s)
            j = call(s, cid, sec); time.sleep(GAP)
            if j is None:   # 네트워크·서버 오류: 실패로 기록하지 않고 멈춤(다시 실행하면 이어서 조회)
                save(cache); raise SystemExit(f"네트워크 오류로 중단 ({r['n']}). 다시 실행하면 이어서 조회합니다.")
            for a in (j or {}).get("addresses", []):
                la, lo = float(a["y"]), float(a["x"])
                sgg = next((e.get("longName") for e in a.get("addressElements", []) if "SIGUGUN" in e.get("types", [])), g)
                if LA[0] <= la <= LA[1] and LO[0] <= lo <= LO[1] and sgg == g:
                    hit = {"la": round(la, 6), "lo": round(lo, 6), "k": k, "주소": a.get("roadAddress") or a.get("jibunAddress") or ""}
                    break
            if hit: break
        if hit:
            C[r["id"]] = hit; F.pop(r["id"], None)
        else:
            F[r["id"]] = {"구": g, "이름": r["n"], "지번자료": bool(ad), "쿼리": [s for _, s in qs]}
        if i % 25 == 0 or i == len(todo):
            save(cache)
            print(f"  {i}/{len(todo)} · 성공 {len(C)} · 실패 {len(F)}", flush=True)
    ks = {}
    for v in C.values(): ks[str(v["k"])] = ks.get(str(v["k"]), 0) + 1
    print("완료 · 성공", len(C), "실패", len(F), "· 쿼리별", dict(sorted(ks.items())))

if __name__ == "__main__":
    main()
