#!/usr/bin/env python3
"""apt.json 단지 1,646곳의 실제 좌표를 네이버 클라우드 Geocoding API로 1회 조회해
docs/beta/data/x/apt_coords.json(캐시)에 저장한다. 다음 빌드(scripts/build_beta.js)는 이 캐시만 읽고 API를 다시 부르지 않음.

인증 값은 환경변수로만 받음(코드·파일·커밋에 남기지 않음):
  NAVER_CLIENT_ID=... NAVER_CLIENT_SECRET=... python3 scripts/geocode_apt.py [--limit N] [--retry-failed]

쿼리 순서: ① 서울특별시 {구} {법정동} {검색명} → ② 서울특별시 {구} {검색명} → ③ 서울특별시 {구} {법정동} {단지명}
서울 범위(위도 37.41~37.71, 경도 126.76~127.19) 밖 결과는 버리고 다음 쿼리로. 요청 간 0.4초(초당 2.5건 이하), 실패 시 1회 재시도.
이미 캐시에 있는 단지는 건너뜀(--retry-failed면 실패 단지만 다시)."""
import json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APT = os.path.join(ROOT, "docs/beta/data/x/apt.json")
OUT = os.path.join(ROOT, "docs/beta/data/x/apt_coords.json")
URL = "https://maps.apigw.ntruss.com/map-geocode/v2/geocode"
LA, LO = (37.41, 37.71), (126.76, 127.19)
GAP = 0.4

def clean(s):
    return re.sub(r"\s+", " ", re.sub(r"\(.*?\)", " ", s or "")).strip()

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
    cache["설명"] = "apt.json 단지 실제 좌표 캐시(네이버 클라우드 Geocoding, scripts/geocode_apt.py가 만듦). 좌표.k = 성공한 쿼리 순서(1 구+동+검색명, 2 구+검색명, 3 구+동+단지명). 실패 단지는 build_beta.js가 법정동 안 대략 위치로 채움."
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
    cache = json.load(open(OUT, encoding="utf-8")) if os.path.exists(OUT) else {"좌표": {}, "실패": {}}
    C, F = cache["좌표"], cache["실패"]
    todo = [r for r in rows if r["id"] not in C and (retry or r["id"] not in F)]
    if lim: todo = todo[:lim]
    print(f"전체 {len(rows)} · 캐시 {len(C)} · 이번 조회 {len(todo)}")
    for i, r in enumerate(todo, 1):
        g, d, q, n = r["g"], (r.get("d") or "").split("·")[0], clean(r.get("q") or r["n"]), clean(r["n"])
        qs = [f"서울특별시 {g} {d} {q}", f"서울특별시 {g} {q}", f"서울특별시 {g} {d} {n}"]
        hit = None
        for k, s in enumerate(qs, 1):
            if k > 1 and s == qs[k - 2]: continue
            j = call(s, cid, sec); time.sleep(GAP)
            if j is None:   # 네트워크·서버 오류: 실패로 기록하지 않고 멈춤(다시 실행하면 이어서 조회)
                save(cache); raise SystemExit(f"네트워크 오류로 중단 ({r['n']}). 다시 실행하면 이어서 조회합니다.")
            for a in (j or {}).get("addresses", []):
                la, lo = float(a["y"]), float(a["x"])
                if LA[0] <= la <= LA[1] and LO[0] <= lo <= LO[1]:
                    hit = {"la": round(la, 6), "lo": round(lo, 6), "k": k, "주소": a.get("roadAddress") or a.get("jibunAddress") or ""}
                    break
            if hit: break
        if hit:
            C[r["id"]] = hit; F.pop(r["id"], None)
        else:
            F[r["id"]] = {"구": g, "이름": r["n"], "쿼리": qs}
        if i % 25 == 0 or i == len(todo):
            save(cache)
            print(f"  {i}/{len(todo)} · 성공 {len(C)} · 실패 {len(F)}", flush=True)
    ks = {}
    for v in C.values(): ks[v["k"]] = ks.get(v["k"], 0) + 1
    print("완료 · 성공", len(C), "실패", len(F), "· 쿼리별", dict(sorted(ks.items())))

if __name__ == "__main__":
    main()
