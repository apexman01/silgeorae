#!/usr/bin/env python3
"""새 사이트(docs/gongryak/)의 이름을 한 번에 바꾸는 도구. 메뉴 이름(1분 PT·단지 비교 등), 주소, 저장값은 건드리지 않는다.

  python3 scripts/site_name.py              지금 이름 보기
  python3 scripts/site_name.py 아파트PT
  python3 scripts/site_name.py 아파트공략집

문구는 아래 PAIRS, 아이콘·공유 이미지는 dev/site_name/<이름>/ 에 두 벌 보관.
"""
import re, shutil, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE, KEEP = ROOT / "docs/gongryak", ROOT / "dev/site_name"
NAMES = ["아파트공략집", "아파트PT"]
# 순서대로 바꿈: 긴 문장 먼저, 이름은 마지막
PAIRS = [
    ("서울 아파트 실거래로 만든 공략집이에요.", "실거래로 봐 주는 서울 아파트 1:1 PT예요."),
    ("이 공략집을 쓰는 법", "이 사이트를 쓰는 법"),
    ("공략집 쓰는 법", "사이트 쓰는 법"),
    tuple(NAMES),
]

files = [p for p in sorted(SITE.iterdir()) if p.suffix in (".html", ".js", ".css")] + [ROOT / "docs/index.html"]
now = next(n for n in NAMES if f'index.html">{n}<' in (SITE / "g.js").read_text(encoding="utf8"))
if len(sys.argv) < 2:
    sys.exit(f"지금 이름: {now}")
to = sys.argv[1]
if to not in NAMES:
    sys.exit(f"쓸 수 있는 이름: {', '.join(NAMES)}")
if to == now:
    sys.exit(f"이미 {to}입니다")

a, b = NAMES.index(now), NAMES.index(to)
for p in files:
    s = old = p.read_text(encoding="utf8")
    for q in PAIRS:
        s = s.replace(q[a], q[b])
    if p.suffix == ".html":   # 방문자 브라우저가 새 파일을 받도록 버전을 올림
        s = re.sub(r"(g\.js|g\.css)\?v=(\d+)", lambda m: f"{m[1]}?v={int(m[2]) + 1}", s)
        s = re.sub(r"(img/(?:og|icon-\d+)\.png)(?:\?v=(\d+))?", lambda m: f"{m[1]}?v={int(m[2] or 1) + 1}", s)
    if s != old:
        p.write_text(s, encoding="utf8")
for f in (KEEP / to).glob("*.png"):
    shutil.copy(f, SITE / "img" / f.name)
print(f"{now} → {to}")
