#!/usr/bin/env python3
"""'한 화면 글씨형' 릴스: 서울 25개 구 84㎡ 시세 순위 — 우리 동네는 몇 위?

벤치마킹 포인트(@life_hackman 상위 릴스 캡션·지표에서 읽은 공식)
 1) 첫 줄 = 시청자에게 던지는 질문 훅 ("이거 진짜야?", "당신은 몇 등?")
 2) 한 화면에 정보를 빽빽하게 → 자기 항목을 찾느라 멈춰서 다시 봄(재생·체류시간↑)
 3) 참여형(내 순위 찾기) → 댓글로 자기 결과를 말하게 만듦
 4) 댓글 보상 CTA ("댓글 달면 ○○ 보내줄게")

사용: python3 insta/scripts/rank25_onescreen.py [--month 202611] [--sec 20]
결과: insta/<YYYY-MM>_rank25/rank25.png, rank25.mp4, caption.txt
"""
import argparse, json, os, subprocess
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
W, H, FPS = 1080, 1920, 30
FONT_DIR = "/usr/share/fonts/opentype/noto"

BG = (255, 255, 255)
INK = (17, 17, 17)
SUB = (110, 110, 110)
RED = (230, 40, 40)
MARK = (255, 228, 92)           # 형광펜
LINE = (225, 225, 225)
TIER = [  # (하한 만원, 색, 이름)
    (250000, (230, 40, 40), "25억↑"),
    (180000, (245, 130, 20), "18억↑"),
    (140000, (40, 150, 80), "14억↑"),
    (110000, (40, 110, 220), "11억↑"),
    (0, (120, 120, 120), "11억 미만"),
]

_F = {}


def F(size, w="Bold"):
    if (size, w) not in _F:
        p = os.path.join(FONT_DIR, f"NotoSansCJK-{w}.ttc")
        idx = next(i for i in range(10) if "KR" in ImageFont.truetype(p, 10, index=i).getname()[0])
        _F[(size, w)] = ImageFont.truetype(p, size, index=idx)
    return _F[(size, w)]


def eok(man):
    return f"{man / 10000:.1f}".rstrip("0").rstrip(".") + "억"


def tier(p):
    return next(t for t in TIER if p >= t[0])


def load(month):
    gu = json.load(open(os.path.join(ROOT, "docs/beta/data/x/gu.json"), encoding="utf-8"))
    month = month or gu["확정월"]
    i = gu["월"].index(month)
    rows = sorted(((v["매매"][i], k) for k, v in gu["구"].items() if v["매매"][i]), reverse=True)
    return rows, month, gu["자료갱신"]


def tc(d, y, s, f, fill, x=W / 2):
    d.text((x - d.textlength(s, font=f) / 2, y), s, font=f, fill=fill)


def marker(d, x, y, s, f, fill=INK, mark=MARK):
    w = d.textlength(s, font=f)
    asc = f.getbbox(s)
    d.rectangle((x - 6, y + asc[3] * 0.55, x + w + 6, y + asc[3] + 6), fill=mark)
    d.text((x, y), s, font=f, fill=fill)
    return w


def render(rows, month):
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    ym = f"{month // 100}년 {month % 100}월"

    # ── 훅 (질문형) ───────────────────────────
    tc(d, 100, "이거 진짜야?", F(46, "Bold"), RED)
    f = F(78, "Bold")
    tc(d, 165, "서울 84㎡ 집값 순위", f, INK)
    s1, s2 = "우리 동네는 ", "몇 위야?"
    w = d.textlength(s1 + s2, font=f)
    x = (W - w) / 2
    d.text((x, 265), s1, font=f, fill=INK)
    marker(d, x + d.textlength(s1, font=f), 265, s2, f)
    tc(d, 375, f"{ym} 국토부 실거래 · 전용 84㎡ 구별 중간값", F(30, "Regular"), SUB)

    # ── 25개 구 2열 표 ───────────────────────
    top, rh = 440, 62
    cols = [(60, rows[:13]), (560, rows[13:])]
    for cx, part in cols:
        for j, (p, g) in enumerate(part):
            r = rows.index((p, g)) + 1
            y = top + j * rh
            col = tier(p)[1]
            d.text((cx, y), f"{r}", font=F(40, "Bold"), fill=col if r > 3 else RED)
            d.text((cx + 70, y), g, font=F(40, "Bold"), fill=INK)
            pv = eok(p)
            d.text((cx + 460 - d.textlength(pv, font=F(40, "Bold")), y), pv, font=F(40, "Bold"), fill=col)
            d.line((cx, y + rh - 8, cx + 460, y + rh - 8), fill=LINE, width=2)
    # 열 구분선
    d.line((540, top, 540, top + 13 * rh - 8), fill=LINE, width=2)

    # ── 요약 한 줄 ────────────────────────────
    y = top + 13 * rh + 24
    gap = rows[0][0] / rows[-1][0]
    s = f"1위 {rows[0][1]} vs 25위 {rows[-1][1]} = {gap:.1f}배 차이"
    tc(d, y, s, F(44, "Bold"), INK)

    # ── 댓글 CTA ──────────────────────────────
    y += 84
    d.rounded_rectangle((70, y, W - 70, y + 170), radius=28, fill=INK)
    tc(d, y + 24, "댓글에 '시세' 남기면", F(44, "Bold"), (255, 255, 255))
    tc(d, y + 90, "우리 구 단지별 84㎡ 시세표 보내줄게", F(44, "Bold"), MARK)
    return im


def caption(rows, month, updated, out):
    ym = f"{month // 100}년 {month % 100}월"
    txt = f"""이거 진짜야? 우리 동네 몇 위인지 댓글로 알려줘 👇

⬇️ 댓글에 '시세' 남기면 <서울 25개 구 단지별 84㎡ 시세표> 보내 줄게

1위 {rows[0][1]} {eok(rows[0][0])} · 25위 {rows[-1][1]} {eok(rows[-1][0])}
같은 84㎡인데 {rows[0][0] / rows[-1][0]:.1f}배 차이..

※ 국토부 아파트 매매 실거래가({ym}), 전용 80~90㎡ 구별 3개월 이동 중간값, 해제·직거래 제외 / 자료 갱신 {updated}

#서울아파트 #아파트시세 #국평 #84제곱미터 #부동산 #내집마련 #실거래가 #부동산공부
"""
    open(os.path.join(out, "caption.txt"), "w", encoding="utf-8").write(txt)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--month", type=int)
    ap.add_argument("--sec", type=float, default=20)
    a = ap.parse_args()
    rows, month, updated = load(a.month)
    out = os.path.join(ROOT, "insta", f"{month // 100}-{month % 100:02d}_rank25")
    os.makedirs(out, exist_ok=True)
    base = render(rows, month)
    base.save(os.path.join(out, "rank25.png"))
    caption(rows, month, updated, out)

    # 영상: 한 화면 고정 + 아주 느린 줌인(정지화면 느낌 줄이기). 무음.
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264",
                           "-pix_fmt", "yuv420p", "-crf", "18", "-movflags", "+faststart",
                           os.path.join(out, "rank25.mp4")], stdin=subprocess.PIPE)
    n = int(a.sec * FPS)
    for k in range(n):
        z = 1 + 0.03 * k / n
        cw, ch = W / z, H / z
        x0, y0 = (W - cw) / 2, (H - ch) * 0.45
        fr = base.resize((W, H), Image.LANCZOS, box=(x0, y0, x0 + cw, y0 + ch))
        ff.stdin.write(fr.tobytes())
    ff.stdin.close()
    ff.wait()
    print("→", out)


if __name__ == "__main__":
    main()
