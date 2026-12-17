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

## 서울 25개구 아파트 2년 수익률 — `scripts/return2y.py`
```bash
python3 insta/scripts/return2y.py
```
결과: `insta/2026-11_return2y/`
- `reels25_by_return.csv`, `reels25_by_gu.csv` — 구별 대표 단지 25개(상승률순 / 구 이름순)
- `all_complexes.csv`, `all_complexes.xlsx` — DM용 25개구 전체 단지, **대표 거래 1건 비교**(24년 = 2024.11에 가장 가까운 1건, 현재 = 가장 최근 1건, 거래일·직거래 표시)
- `기준설명_릴스.txt`(중앙값 기준) · `기준설명_DM.txt`(1건 비교 기준) — 자료 첫 페이지용 문구

기준: 국토부 아파트 매매 실거래(해제 제외, 분양권·입주권 제외). 시점 가격 = 2024.09~11 / 2026.09~11 중앙값
(12월은 신고 지연으로 제외). 3건 미만 = 거래 부족(상승률 빈칸). 대표 평형 84㎡(전용 83~85㎡대) 우선.
세대수 = K-apt 자동 연결(`scripts/kapt_match.js`, 사이트 `scripts/lib/names.js` 규칙), 공동 등록·미연결은 빈칸+사유.

## 연기 배경 한 화면형 TOP 5 — `scripts/top5_smoke.py`
계정 샘플(어두운 연기 배경 + 번호 목록 + '→ 회색 설명' + 마지막 항목 댓글 CTA) 스타일.
```bash
python3 insta/scripts/top5_smoke.py [--keyword 시세] [--sec 3]
```
결과: `insta/<YYYY-MM>_top5_smoke/` — `top5_smoke.mp4`(3초, 끊김 없이 반복), `top5_smoke_15s.mp4`(같은 화면 15초), `top5_smoke.png`, `caption.txt`

## 연기 배경 한 화면형 25개 구 2년 상승률 — `scripts/return25_smoke.py`
`2026-11_return2y/reels25_by_return.csv`(중앙값 기준)를 한 화면에. 마지막 줄 = 댓글 CTA(DM 전체 자료).
```bash
python3 insta/scripts/return25_smoke.py [--keyword 시세]
```
결과: `insta/2026-11_return25_smoke/` — `return25.mp4`(3초 루프), `return25_15s.mp4`, `return25.png`, `caption.txt`
