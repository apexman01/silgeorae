# insta/ — 인스타그램 콘텐츠

사이트 데이터(`docs/beta/data/x/*.json`)를 **읽기만** 해서 만든 릴스·카드 결과물. 사이트 파일은 수정하지 않음.

## 준비
- Python 3 + Pillow, ffmpeg
- 한글 폰트: Noto Sans CJK (`apt-get install -y fonts-noto-cjk`)

## 서울 구별 84㎡ 시세 TOP 5 — `scripts/top5_84.py`
```bash
python3 insta/scripts/top5_84.py                 # gu.json 확정월 기준
python3 insta/scripts/top5_84.py --month 202612  # 잠정월로 (카드에 '잠정' 표시)
python3 insta/scripts/top5_84.py --brand "@계정"  # 상단에 계정명
```
결과: `insta/<YYYY-MM>_top5_84/`
- `cards/00_cover.png ~ 06_summary.png` — 1080×1920 카드 7장 (표지 → 5위…1위 → 한눈에 보기)
- `top5_84.mp4` — 1080×1920, 30fps, 약 24.5초, 무음(인스타에서 음악 추가)
- `caption.txt` — 본문·해시태그

기준: 구별 84㎡(전용 80~90㎡) 매매 3개월 이동 중간값, 국토부 실거래(해제·직거래 제외). 대표 단지 = apt.json 대표(r=1) 단지 중 84㎡ 시세 최고.
