#!/usr/bin/env bash
# 수동 실행: 베이스 이미지(sshd + Node 20 + gh + Claude Code, 로그인 전)를 빌드한다.
#   scripts/orca-vm/docker-base-image.sh
# 다음 단계: scripts/orca-vm/docker-base-auth.sh start
set -euo pipefail
# shellcheck source=docker-lib.sh
. "$(dirname "$0")/docker-lib.sh"

require_docker
base_image="$(env_value ORCA_DOCKER_BASE_IMAGE baseImage orca-ipjuhae-base:latest)"
claude_version="${CLAUDE_CODE_VERSION:-latest}"

log "베이스 이미지 빌드: $base_image (claude-code@$claude_version)"
docker build --pull \
  --build-arg "CLAUDE_CODE_VERSION=$claude_version" \
  -t "$base_image" -f "$ORCA_VM_DIR/Dockerfile" "$ORCA_VM_DIR" >&2

# 빌드 결과 검증: 호스트 키가 이미지에 구워지지 않았는지, 도구가 있는지
docker run --rm --entrypoint bash "$base_image" -c '
  set -e
  if ls /etc/ssh/ssh_host_* >/dev/null 2>&1; then echo "host keys baked into image" >&2; exit 1; fi
  git --version; node --version; npm --version; gh --version | head -n1; claude --version
' >&2

node -e 'process.stdout.write(JSON.stringify({baseImage:process.argv[1],imageId:process.argv[2]})+"\n")' \
  "$base_image" "$(docker image inspect -f '{{.Id}}' "$base_image")"
