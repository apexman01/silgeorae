#!/usr/bin/env python3
"""'연기 배경 + 한 화면 목록' 스타일 릴스 (계정 샘플 스타일 따라 만든 것)

화면: 어두운 연기 배경 위에 제목 2줄 + 번호 목록(굵은 흰 줄 + '→ 회색 설명' 줄), 마지막 항목은 댓글 보상 CTA.
영상: 한 화면을 3초 동안 보여 주고, 연기는 3초 주기로 끊김 없이 이어짐(릴스에서 자동 반복될 때 이음매가 안 보이게).

사용: python3 insta/scripts/top5_smoke.py [--month 202611] [--keyword 시세] [--sec 3]
결과: insta/<YYYY-MM>_top5_smoke/top5_smoke.mp4 (3초 루프), top5_smoke_15s.mp4(같은 화면 5번 반복), top5_smoke.png, caption.txt
"""
import argparse, json, os, subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
W, H, FPS = 1080, 1920, 30
FONT_DIR = "/usr/share/fonts/opentype/noto"
_F = {}


def F(size, w="Regular"):
    if (size, w) not in _F:
        p = os.path.join(FONT_DIR, f"NotoSansCJK-{w}.ttc")
        idx = next(i for i in range(10) if "KR" in ImageFont.truetype(p, 10, index=i).getname()[0])
        _F[(size, w)] = ImageFont.truetype(p, size, index=idx)
    return _F[(size, w)]


def eok(man):
    return f"{man / 10000:.1f}".rstrip("0").rstrip(".") + "억"


# ── 데이터 ─────────────────────────────────────────────
def load(month):
    gu = json.load(open(os.path.join(ROOT, "docs/beta/data/x/gu.json"), encoding="utf-8"))
    month = month or gu["확정월"]
    i = gu["월"].index(month)
    rows = []
    for name, v in gu["구"].items():
        s = v["매매"]
        if s[i] and s[i - 12]:
            rows.append(dict(gu=name, now=s[i], ago=s[i - 12], yoy=(s[i] / s[i - 12] - 1) * 100))
    rows.sort(key=lambda r: -r["now"])
    return rows, month


# ── 연기 배경 (주기 경계가 이어지는 스펙트럼 노이즈 → 3초 루프가 끊기지 않음) ──
class Smoke:
    def __init__(self, sec, seed=7, gw=216, gh=384):
        rng = np.random.default_rng(seed)
        self.gw, self.gh, self.T = gw, gh, sec
        ky = np.fft.fftfreq(gh)[:, None] * gh
        kx = np.fft.fftfreq(gw)[None, :] * gw
        k = np.sqrt(kx ** 2 + ky ** 2)
        k[0, 0] = 1
        amp = 1 / k ** 1.75
        amp[k > 34] = 0                  # 아주 잘게 부서지는 결은 없앰(부드러운 연기)
        amp[0, 0] = 0
        self.amp = amp
        self.phase = rng.uniform(0, 2 * np.pi, (gh, gw))
        # 각 성분이 정수 바퀴만큼 돌아야 루프가 이어짐 (0~2바퀴, 큰 결일수록 천천히)
        self.turns = rng.integers(-1, 2, (gh, gw))   # 3초에 최대 한 바퀴 → 천천히 흐름
        yy, xx = np.mgrid[0:H, 0:W]
        d = np.sqrt(((xx - W / 2) / (W * 0.75)) ** 2 + ((yy - H * 0.45) / (H * 0.7)) ** 2)
        self.vignette = np.clip(1.15 - d * 0.75, 0.35, 1.0)

    def frame(self, t):
        ph = self.phase + 2 * np.pi * self.turns * (t / self.T)
        n = np.real(np.fft.ifft2(self.amp * np.exp(1j * ph)))
        n = (n - n.mean()) / (n.std() + 1e-9)
        # 연기: 밝은 줄기만 살리고 나머지는 어둡게
        wisp = np.clip(1 - np.abs(n - 0.3) / 2.2, 0, 1) ** 2.2   # 부드러운 연기 줄기
        body = np.clip((n + 0.8) / 3.0, 0, 1) ** 1.5            # 넓게 퍼진 연기
        v = 0.6 * body + 0.45 * wisp
        g = (16 + 105 * np.clip(v, 0, 1)).astype(np.float32)
        im = Image.fromarray(g.astype(np.uint8)).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(7))
        a = np.asarray(im, np.float32) * self.vignette
        a = np.stack([a, a, a * 1.02], -1)
        return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


# ── 글씨 레이어 ───────────────────────────────────────
def text_layer(rows, month, keyword):
    L = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(L)
    WHITE, GRAY = (245, 245, 245, 255), (185, 185, 185, 235)
    ym = f"{month // 100}년 {month % 100}월"

    def ctext(y, s, f, fill):
        d.text(((W - d.textlength(s, font=f)) / 2, y), s, font=f, fill=fill)

    ctext(330, "서울에서 제일 비싼", F(56, "Medium") if os.path.exists(os.path.join(FONT_DIR, "NotoSansCJK-Medium.ttc")) else F(56), WHITE)
    ctext(402, "84㎡ 아파트 동네 TOP 5", F(56), WHITE)

    x, y = 150, 560
    fh, fs = F(44), F(32)
    for k, r in enumerate(rows[:5], 1):
        sign = "+" if r["yoy"] >= 0 else ""
        d.text((x, y), f"{k}. {r['gu']} {eok(r['now'])} (1년 새 {sign}{r['yoy']:.1f}%)", font=fh, fill=WHITE)
        diff = r["now"] - r["ago"]
        verb = "올랐다" if diff >= 0 else "내렸다"
        d.text((x + 14, y + 62), f"→ 1년 전 {eok(r['ago'])}에서 지금 {eok(r['now'])}, {eok(abs(diff))} {verb}.",
               font=fs, fill=GRAY)
        y += 142
    d.text((x, y), f"6. 댓글 '{keyword}' 쓰면 전체 순위 보내드림", font=fh, fill=WHITE)
    d.text((x + 14, y + 62), "→ 6~25위 + 구별 단지 시세표 <우리 동네는 몇 위?>", font=fs, fill=GRAY)
    y += 142
    d.text((x + 14, y + 6), f"※ {ym} 국토부 실거래 · 전용 84㎡ 구별 3개월 중간값", font=F(26), fill=(150, 150, 150, 220))
    # 글씨 가독성: 아주 옅은 그림자
    sh = L.split()[3].filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * 0.55))
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0)); shadow.putalpha(sh)
    return Image.alpha_composite(shadow, L)


def caption(rows, month, keyword, out):
    ym = f"{month // 100}년 {month % 100}월"
    lines = ["이거 진짜야? 우리 동네는 몇 위일까", "",
             f"⬇️ 댓글 '{keyword}' 남기면 <서울 25개 구 84㎡ 시세 전체 순위 + 구별 단지 시세표> 보내 줄게", ""]
    for k, r in enumerate(rows[:5], 1):
        lines.append(f"{k}. {r['gu']} {eok(r['now'])}")
    lines += ["", f"※ 국토부 아파트 매매 실거래가({ym}), 전용 80~90㎡ 구별 3개월 이동 중간값, 해제·직거래 제외", "",
              "#서울아파트 #아파트시세 #국평 #84제곱미터 #부동산 #내집마련 #실거래가 #부동산공부"]
    open(os.path.join(out, "caption.txt"), "w", encoding="utf-8").write("\n".join(lines) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--month", type=int)
    ap.add_argument("--keyword", default="시세")
    ap.add_argument("--sec", type=float, default=3.0)
    a = ap.parse_args()
    rows, month = load(a.month)
    out = os.path.join(ROOT, "insta", f"{month // 100}-{month % 100:02d}_top5_smoke")
    os.makedirs(out, exist_ok=True)
    txt = text_layer(rows, month, a.keyword)
    smoke = Smoke(a.sec)
    n = int(round(a.sec * FPS))
    frames = []
    for f in range(n):
        frames.append(Image.alpha_composite(smoke.frame(f / FPS).convert("RGBA"), txt).convert("RGB"))
    frames[0].save(os.path.join(out, "top5_smoke.png"))
    for name, reps in (("top5_smoke.mp4", 1), ("top5_smoke_15s.mp4", 5)):
        ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                               "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                               "-crf", "18", "-movflags", "+faststart", os.path.join(out, name)], stdin=subprocess.PIPE)
        for _ in range(reps):
            for fr in frames:
                ff.stdin.write(fr.tobytes())
        ff.stdin.close(); ff.wait()
    caption(rows, month, a.keyword, out)
    print("→", out)


if __name__ == "__main__":
    main()
