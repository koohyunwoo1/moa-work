#!/usr/bin/env bash
# 서버에서 실행되는 배포 스크립트.
# GitHub Actions 가 화면 빌드 결과(tar.gz)를 표준입력으로 넘겨준다 (서버는 화면을 빌드하지 않음 → 메모리 절약)
#   직접 실행: bash deploy/deploy.sh            (백엔드만 갱신, 화면은 그대로)
#   화면까지:  bash deploy/deploy.sh < web.tar.gz
set -euo pipefail

# 함수로 감싸서 파일 전체를 먼저 읽게 함 (git pull 로 이 파일이 바뀌어도 안전)
main() {
  cd "$(dirname "$0")/.."
  local web_root=/var/www/moa

  if [ ! -f backend/.env ]; then
    echo "✖ backend/.env 가 없어요. deploy/README.md 의 '서버 준비'를 먼저 해 주세요."
    exit 1
  fi

  echo "▶ 최신 코드 받기"
  git pull --ff-only

  echo "▶ 백엔드 패키지 설치 + DB 스키마 반영"
  (cd backend && npm ci --omit=dev --no-audit --no-fund && npm run db:migrate)

  if [ ! -t 0 ]; then
    echo "▶ 화면 파일 교체"
    # 전역 변수로 둬야 스크립트가 끝날 때(EXIT) 정리 명령이 이 값을 볼 수 있다
    TMP_WEB=$(mktemp -d)
    trap 'rm -rf "${TMP_WEB:-}"' EXIT
    local tmp=$TMP_WEB
    tar -xzf - -C "$tmp"
    if [ ! -f "$tmp/index.html" ]; then
      echo "✖ 받은 화면 파일에 index.html 이 없어요"
      exit 1
    fi
    sudo mkdir -p "$web_root"
    # 임시 폴더는 권한이 700 이라 그대로 복사하면 Nginx 가 못 읽음 → 권한을 직접 지정
    sudo rsync -rlt --delete --chmod=D755,F644 "$tmp/" "$web_root/"
    sudo chmod 755 "$web_root"
  else
    echo "▶ 화면 파일을 받지 않아서 화면은 그대로 둡니다"
  fi

  echo "▶ 백엔드 (재)시작"
  pm2 startOrReload deploy/ecosystem.config.cjs --env production
  pm2 save

  sleep 2
  if curl -fsS http://127.0.0.1:5200/api/health >/dev/null; then
    echo "✔ 배포 완료 — 서버·DB 정상"
  else
    echo "✖ 헬스체크 실패. 로그 확인: pm2 logs moa-api --lines 50"
    exit 1
  fi
}

main "$@"
