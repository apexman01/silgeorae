#!/usr/bin/env python3
"""서울 구별 84㎡ 시세 TOP 5 — 릴스용 카드 이미지 + 세로 영상.

데이터: docs/beta/data/x/gu.json(구별 84㎡ 3개월 이동 중간값), apt.json(대표 단지)
결과:   insta/<YYYY-MM>_top5_84/cards/*.png, top5_84.mp4, caption.txt
사용:   python3 insta/scripts/top5_84.py [--month 202611] [--brand "@계정"]
        --month 생략 시 gu.json의 '확정월'(사이트 '현재' 값과 같음)을 씀.
"""
import argparse, json, math, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
W, H, FPS = 1080, 1920, 30

# ── 스타일 ───────────────────────────────────────────────
BG = (12, 20, 34)
PANEL = (22, 34, 56)
TEXT = (244, 246, 250)
MUTED = (138, 151, 173)
GOLD = (255, 181, 71)
UP = (255, 92, 92)      # 상승 = 빨강(국내 관례)
DOWN = (76, 154, 255)   # 하락 = 파랑
RANK_COL = {1: GOLD, 2: (205, 214, 228), 3: (222, 152, 98), 4: (120, 190, 255), 5: (120, 190, 255)}
FONT_DIR = "/usr/share/fonts/opentype/noto"


def _font_index(path, want="KR"):
    for i in range(10):
        try:
            f = ImageFont.truetype(path, 10, index=i)
        except OSError:
            break
        if want in f.getname()[0]:
            return i
    return 0


_FCACHE, _IDX = {}, {}


def F(size, weight="Bold"):
    key = (size, weight)
    if key not in _FCACHE:
        path = os.path.join(FONT_DIR, f"NotoSansCJK-{weight}.ttc")
        if path not in _IDX:
            _IDX[path] = _font_index(path)
        _FCACHE[key] = ImageFont.truetype(path, size, index=_IDX[path])
    return _FCACHE[key]


# ── 데이터 ───────────────────────────────────────────────
def load(month):
    gu = json.load(open(os.path.join(ROOT, "docs/beta/data/x/gu.json"), encoding="utf-8"))
    apt = json.load(open(os.path.join(ROOT, "docs/beta/data/x/apt.json"), encoding="utf-8"))["단지"]
    months = gu["월"]
    month = month or gu["확정월"]
    i = months.index(month)
    rows = []
    for name, v in gu["구"].items():
        s = v["매매"]
        if not s[i]:
            continue
        yoy = (s[i] / s[i - 12] - 1) * 100 if i >= 12 and s[i - 12] else None
        peak = (s[i] / v["전고점"] - 1) * 100 if v.get("전고점") else None
        reps = sorted([a for a in apt if a["g"] == name and a.get("r") == 1 and a.get("84") and a["84"][0]],
                      key=lambda a: -a["84"][0])
        rows.append(dict(gu=name, price=s[i], yoy=yoy, peak=peak, jeonse=v["전세"][i],
                         rep=(reps[0]["n"], reps[0]["84"][0]) if reps else None))
    rows.sort(key=lambda r: -r["price"])
    for k, r in enumerate(rows, 1):
        r["rank"] = k
    meta = dict(month=month, provisional=month > gu["확정월"], updated=gu["자료갱신"])
    return rows[:5], meta


def eok(man):  # 만원 → '32.5억'
    v = man / 10000
    return (f"{v:.1f}".rstrip("0").rstrip(".")) + "억"


def pct(p):
    return ("▲" if p >= 0 else "▼") + f"{abs(p):.1f}%"


# ── 그리기 도우미 ─────────────────────────────────────────
def ease(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3


def text_c(d, y, s, font, fill, x=W // 2):
    w = d.textlength(s, font=font)
    d.text((x - w / 2, y), s, font=font, fill=fill)


def blend(c, a, bg=BG):
    return tuple(int(bg[k] + (c[k] - bg[k]) * a) for k in range(3))


def chip(d, x, y, label, value, col, a=1.0):
    f1, f2 = F(36, "Regular"), F(44, "Bold")
    w = d.textlength(label, font=f1) + d.textlength(value, font=f2) + 84
    d.rounded_rectangle((x, y, x + w, y + 84), radius=42, fill=blend(PANEL, a))
    d.text((x + 34, y + 18), label, font=f1, fill=blend(MUTED, a))
    d.text((x + 50 + d.textlength(label, font=f1), y + 10), value, font=f2, fill=blend(col, a))
    return w


def header(d, meta, brand, a=1.0):
    ym = f"{meta['month'] // 100}년 {meta['month'] % 100}월"
    tag = " 잠정" if meta["provisional"] else ""
    text_c(d, 250, "서울 구별 84㎡ 시세 TOP 5", F(46, "Bold"), blend(TEXT, a))
    text_c(d, 316, f"{ym}{tag} · 전용 80~90㎡ 매매", F(34, "Regular"), blend(MUTED, a))
    if brand:
        text_c(d, 180, brand, F(32, "Bold"), blend(GOLD, a))


def footer(d, a=1.0):
    text_c(d, 1440, "국토부 실거래가 · 구별 3개월 이동 중간값", F(30, "Regular"), blend(MUTED, a))
    text_c(d, 1484, "해제·직거래 제외", F(30, "Regular"), blend(MUTED, a))


# ── 장면 ─────────────────────────────────────────────────
def scene_cover(t, rows, meta, brand):
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    a1, a2, a3 = ease(t / 0.35), ease((t - 0.25) / 0.35), ease((t - 0.5) / 0.35)
    ym = f"{meta['month'] // 100}년 {meta['month'] % 100}월" + (" 잠정" if meta["provisional"] else "")
    if brand:
        text_c(d, 380, brand, F(40, "Bold"), blend(GOLD, a1))
    text_c(d, 520 - 30 * (1 - a1), "서울에서 가장 비싼 구는?", F(64, "Bold"), blend(TEXT, a1))
    text_c(d, 700 - 30 * (1 - a2), "84㎡", F(220, "Black") if os.path.exists(
        os.path.join(FONT_DIR, "NotoSansCJK-Black.ttc")) else F(220, "Bold"), blend(GOLD, a2))
    text_c(d, 960 - 30 * (1 - a2), "시세 TOP 5", F(130, "Bold"), blend(TEXT, a2))
    text_c(d, 1170, f"{ym} 실거래 기준", F(44, "Regular"), blend(MUTED, a3))
    # 순위 점 미리보기
    for k in range(5):
        x = W // 2 + (k - 2) * 56
        d.ellipse((x - 12, 1280 - 12, x + 12, 1280 + 12), fill=blend(RANK_COL[5 - k], a3))
    return im


def scene_rank(t, r, rows, meta, brand):
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    header(d, meta, brand)
    col = RANK_COL[r["rank"]]
    a1, a2, a3, a4 = (ease((t - s) / 0.3) for s in (0.0, 0.12, 0.35, 0.5))
    # 순위
    text_c(d, 400 - 40 * (1 - a1), f"{r['rank']}위", F(150, "Bold"), blend(col, a1))
    # 구 이름
    text_c(d, 600 - 30 * (1 - a2), r["gu"], F(170, "Bold"), blend(TEXT, a2))
    # 가격 카운트업
    p = r["price"] * ease(t / 0.55)
    text_c(d, 830, eok(round(p / 500) * 500 if t < 0.55 else r["price"]), F(190, "Bold"), blend(col, a2))
    # 1위 대비 막대
    top = rows[0]["price"]
    bx, by, bw = 140, 1090, W - 280
    d.rounded_rectangle((bx, by, bx + bw, by + 22), radius=11, fill=PANEL)
    fill_w = bw * r["price"] / top * ease((t - 0.1) / 0.5)
    if fill_w > 22:
        d.rounded_rectangle((bx, by, bx + fill_w, by + 22), radius=11, fill=col)
    # 칩
    chips = []
    if r["yoy"] is not None:
        chips.append(("1년 전보다", pct(r["yoy"]), UP if r["yoy"] >= 0 else DOWN))
    if r["peak"] is not None:
        chips.append(("전고점 대비", pct(r["peak"]), UP if r["peak"] >= 0 else DOWN))
    f1, f2 = F(36, "Regular"), F(44, "Bold")
    widths = [d.textlength(l, font=f1) + d.textlength(v, font=f2) + 84 for l, v, _ in chips]
    x = (W - (sum(widths) + 24 * (len(chips) - 1))) / 2
    for (l, v, c), w in zip(chips, widths):
        chip(d, x, 1160, l, v, c, a3)
        x += w + 24
    if r["rep"]:
        text_c(d, 1300, f"대표 단지  {r['rep'][0]} {eok(r['rep'][1])}", F(40, "Regular"), blend(TEXT, a4))
    footer(d)
    return im


def scene_summary(t, rows, meta, brand):
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    header(d, meta, brand)
    text_c(d, 440, "한눈에 보기", F(72, "Bold"), TEXT)
    top = rows[0]["price"]
    x0, bw = 350, W - 350 - 220
    for k, r in enumerate(rows):
        y = 600 + k * 150
        a = ease((t - 0.08 * k) / 0.4)
        col = RANK_COL[r["rank"]]
        d.text((90, y), f"{r['rank']}", font=F(56, "Bold"), fill=blend(col, a))
        d.text((150, y + 4), r["gu"], font=F(52, "Bold"), fill=blend(TEXT, a))
        w = bw * r["price"] / top * a
        if w > 30:
            d.rounded_rectangle((x0, y + 14, x0 + w, y + 62), radius=14, fill=col)
        d.text((x0 + w + 20, y + 4), eok(r["price"]), font=F(52, "Bold"), fill=blend(TEXT, a))
    gap = rows[0]["price"] / rows[4]["price"]
    text_c(d, 1340, f"1위 {rows[0]['gu']}는 5위 {rows[4]['gu']}의 {gap:.1f}배",
           F(44, "Bold"), blend(GOLD, ease((t - 0.55) / 0.3)))
    footer(d)
    return im


# ── 출력 ─────────────────────────────────────────────────
def build(month, brand, out_dir, video=True):
    rows, meta = load(month)
    os.makedirs(os.path.join(out_dir, "cards"), exist_ok=True)
    order = sorted(rows, key=lambda r: -r["rank"])  # 5위 → 1위
    scenes = [("00_cover", 3.0, lambda t: scene_cover(t, rows, meta, brand))]
    for r in order:
        scenes.append((f"{r['rank']:02d}_rank{r['rank']}", 3.4,
                       (lambda rr: lambda t: scene_rank(t, rr, rows, meta, brand))(r)))
    scenes.append(("06_summary", 4.5, lambda t: scene_summary(t, rows, meta, brand)))

    # 카드(각 장면 완성 상태)
    for i, (name, _, fn) in enumerate(scenes):
        fn(1.0).save(os.path.join(out_dir, "cards", f"{i:02d}_{name.split('_', 1)[1]}.png"))

    caption(rows, meta, out_dir)
    if not video:
        return rows, meta

    mp4 = os.path.join(out_dir, "top5_84.mp4")
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                           "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium",
                           "-movflags", "+faststart", mp4], stdin=subprocess.PIPE)
    fade = 0.25
    for name, dur, fn in scenes:
        n = int(dur * FPS)
        for f in range(n):
            sec = f / FPS
            im = fn(sec / (dur * 0.8))  # 마지막 20%는 완성 상태로 멈춤
            if sec > dur - fade and name != scenes[-1][0]:  # 장면 끝 페이드아웃
                im = Image.blend(Image.new("RGB", (W, H), BG), im, (dur - sec) / fade)
            ff.stdin.write(im.tobytes())
    ff.stdin.close()
    ff.wait()
    return rows, meta


def caption(rows, meta, out_dir):
    ym = f"{meta['month'] // 100}년 {meta['month'] % 100}월" + (" 잠정" if meta["provisional"] else "")
    lines = [f"📍 서울 구별 84㎡ 시세 TOP 5 ({ym})", ""]
    medal = {1: "🥇", 2: "🥈", 3: "🥉", 4: "4️⃣", 5: "5️⃣"}
    for r in rows:
        s = f"{medal[r['rank']]} {r['gu']} {eok(r['price'])}"
        if r["yoy"] is not None:
            s += f" (1년 전보다 {pct(r['yoy'])})"
        lines.append(s)
    lines += ["", f"1위 {rows[0]['gu']}는 5위 {rows[4]['gu']}의 {rows[0]['price'] / rows[4]['price']:.1f}배.",
              "여러분 동네는 몇 위일까요? 댓글로 알려 주세요 👇", "",
              "※ 국토부 아파트 매매 실거래가, 전용 80~90㎡, 구별 3개월 이동 중간값(해제·직거래 제외)",
              f"※ 자료 갱신 {meta['updated']}", "",
              "#서울아파트 #아파트시세 #84제곱미터 #국평 #부동산 #실거래가 #강남아파트 #서초아파트 #송파아파트 #내집마련"]
    open(os.path.join(out_dir, "caption.txt"), "w", encoding="utf-8").write("\n".join(lines) + "\n")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--month", type=int, help="YYYYMM (기본: gu.json 확정월)")
    ap.add_argument("--brand", default="", help="상단에 넣을 계정명, 예: @myaccount")
    ap.add_argument("--no-video", action="store_true")
    a = ap.parse_args()
    rows, meta = load(a.month)
    out = os.path.join(ROOT, "insta", f"{meta['month'] // 100}-{meta['month'] % 100:02d}_top5_84")
    rows, meta = build(a.month, a.brand, out, video=not a.no_video)
    for r in rows:
        print(r["rank"], r["gu"], eok(r["price"]), r["yoy"] and round(r["yoy"], 1), r["rep"])
    print("→", out)
