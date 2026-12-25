#!/bin/sh
# 아파트PT 자료(docs/gongryak/data)를 예전 사이트 '아파트 데이터'(docs/beta/data)로 복사.
# 예전 사이트 화면과, docs/beta/data/summary·history 주소를 읽는 다른 프로젝트(임장기록)를 위한 것.
# 둘 다 필요 없어지면 이 파일과 beta.yml의 해당 단계만 지우면 된다. 아파트PT는 docs/beta를 읽지 않는다.
set -e
cd "$(dirname "$0")/.."
[ -d docs/beta/data ] || { echo "docs/beta 없음: 건너뜀"; exit 0; }
for d in x master summary history; do rm -rf "docs/beta/data/$d"; cp -r "docs/gongryak/data/$d" "docs/beta/data/$d"; done
rm -f docs/beta/data/x/all.json docs/beta/data/x/trade.json   # 아파트PT 단지 검색용(예전 사이트는 안 씀)
cp docs/gongryak/data/jb.js docs/gongryak/data/rules.json docs/beta/data/
echo "아파트 데이터로 복사 완료"
