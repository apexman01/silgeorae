#!/usr/bin/env python3
"""연기 배경 한 화면형: 서울 25개 구 '거래 1등 아파트' 2년 상승률 (24.11 → 26.11)

데이터: insta/2026-11_return2y/reels25_by_return.csv (return2y.py 결과, 3개월 중앙값 기준)
배경: top5_smoke.py 의 Smoke(3초 주기로 끊김 없이 반복)
사용: python3 insta/scripts/return25_smoke.py [--keyword 시세] [--sec 3]
결과: insta/2026-11_return25_smoke/return25.mp4(3초 루프), return25_15s.mp4, return25.png, caption.txt
"""
import argparse, csv, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(__file__))
from top5_smoke import F, Smoke, W, H, FPS  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "insta", "2026-11_return2y", "reels25_by_return.csv")
OUT = os.path.join(ROOT, "insta", "2026-11_return25_smoke")

WHITE, GRAY, DIM = (245, 245, 245, 255), (175, 175, 175, 235), (140, 140, 140, 220)
UP, DOWN = (255, 140, 140, 255), (140, 180, 255, 255)
X0, X1 = 78, 912          # 오른쪽 좋아요·댓글 버튼(약 x 940~) 피함


def fit(d, s, size, maxw, weight="Regular"):
    """칸 너비에 맞게 글자 크기를 줄이고, 그래도 넘치면 끝을 '…'로."""
    while size > 22 and d.textlength(s, font=F(size, weight)) > maxw:
        size -= 1
    f = F(size, weight)
    while d.textlength(s, font=f) > maxw and len(s) > 2:
        s = s[:-2] + "…"
    return s, f


def short(n):
    n = n.replace("아파트", "").strip()
    return n


def text_layer(rows, keyword):
    L = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(L)

    def ctext(y, s, f, fill):
        d.text(((W - d.textlength(s, font=f)) / 2, y), s, font=f, fill=fill)

    ctext(200, "구마다 거래 제일 많은 아파트,", F(50), WHITE)
    ctext(266, "2년 동안 얼마나 올랐을까?", F(50), WHITE)
    ctext(340, "2024년 11월 → 2026년 11월 · 서울 25개 구", F(28), DIM)

    # 칸: 순위 | 구 | 단지(평형) | 24→26 가격 | 상승률
    cx_rank, cx_gu, cx_name, cx_price_r, cx_rate_r = X0, X0 + 52, X0 + 160, X1 - 140, X1
    y, lh = 404, 37
    pmax = max(d.textlength(f"{float(r['24.11 가격(억)']):g}→{float(r['26.11 가격(억)']):g}억", font=F(26)) for r in rows)
    for k, r in enumerate(rows, 1):
        f = F(30)
        d.text((cx_rank + (16 if k < 10 else 0), y), f"{k}.", font=f, fill=WHITE)
        d.text((cx_gu, y), r["구"].removesuffix("구") if len(r["구"]) > 2 else r["구"], font=f, fill=WHITE)
        price = f"{float(r['24.11 가격(억)']):g}→{float(r['26.11 가격(억)']):g}억"
        pf = F(26)
        pw = d.textlength(price, font=pf)
        d.text((cx_price_r - pw, y + 4), price, font=pf, fill=GRAY)
        nm = f"{short(r['단지명'])}"
        area = f" {r['대표 평형']}"
        aw = d.textlength(area, font=F(22))
        nm, nf = fit(d, nm, 30, (cx_price_r - pmax - 24) - cx_name - aw)
        d.text((cx_name, y + (30 - nf.size) * 0.6), nm, font=nf, fill=WHITE)
        d.text((cx_name + d.textlength(nm, font=nf), y + 7), area, font=F(22), fill=DIM)
        rate = float(r["상승률(%)"])
        rs = f"{'+' if rate >= 0 else ''}{rate:.1f}%"
        rf = F(30, "Bold")
        d.text((cx_rate_r - d.textlength(rs, font=rf), y), rs, font=rf, fill=UP if rate >= 0 else DOWN)
        y += lh
    y += 18
    d.text((X0, y), f"26. 댓글 '{keyword}' 쓰면 우리 구 전체 단지 보내드림", font=F(34), fill=WHITE)
    d.text((X0 + 14, y + 50), "→ 서울 전체 단지 2년 상승률 엑셀 <우리 아파트는 몇 %?>", font=F(27), fill=GRAY)
    d.text((X0 + 14, y + 92), "※ 국토부 실거래, 3개월(9~11월) 중간값 · 구별 2년 거래량 1위 단지", font=F(22), fill=DIM)
    sh = L.split()[3].filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * 0.6))
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0)); shadow.putalpha(sh)
    return Image.alpha_composite(shadow, L)


def caption(rows, keyword):
    top = rows[0]
    low = rows[-1]
    txt = f"""이거 진짜야? 우리 동네 아파트는 2년 동안 몇 % 올랐을까

⬇️ 댓글 '{keyword}' 남기면 <서울 전체 단지 2년 상승률 엑셀> 보내 줄게

구마다 2년 동안 거래가 제일 많았던 아파트 25곳
1위 {top['구']} {top['단지명']} {top['상승률(%)']}% · 25위 {low['구']} {low['단지명']} {low['상승률(%)']}%

※ 국토부 아파트 매매 실거래가, 2024년 9~11월 vs 2026년 9~11월 같은 평형 중간값, 해제 거래 제외. 11월 거래 일부는 신고 지연으로 미반영될 수 있음.

#서울아파트 #아파트시세 #부동산 #내집마련 #실거래가 #부동산공부 #아파트상승률
"""
    open(os.path.join(OUT, "caption.txt"), "w", encoding="utf-8").write(txt)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--keyword", default="시세")
    ap.add_argument("--sec", type=float, default=3.0)
    a = ap.parse_args()
    rows = list(csv.DictReader(open(SRC, encoding="utf-8-sig")))
    rows = [r for r in rows if r["상승률(%)"]]
    os.makedirs(OUT, exist_ok=True)
    txt = text_layer(rows, a.keyword)
    smoke = Smoke(a.sec)
    frames = [Image.alpha_composite(smoke.frame(f / FPS).convert("RGBA"), txt).convert("RGB")
              for f in range(int(round(a.sec * FPS)))]
    frames[0].save(os.path.join(OUT, "return25.png"))
    for name, reps in (("return25.mp4", 1), ("return25_15s.mp4", 5)):
        ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                               "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                               "-crf", "18", "-movflags", "+faststart", os.path.join(OUT, name)], stdin=subprocess.PIPE)
        for _ in range(reps):
            for fr in frames:
                ff.stdin.write(fr.tobytes())
        ff.stdin.close(); ff.wait()
    caption(rows, a.keyword)
    print("→", OUT, len(rows))


if __name__ == "__main__":
    main()
