#!/usr/bin/env bash
# Orca 레시피 suspend: 컨테이너를 멈춘다 (디스크·호스트 키는 유지)
set -euo pipefail
# shellcheck source=docker-lib.sh
. "$(dirname "$0")/docker-lib.sh"

payload="$(cat)"
require_docker
resource_id="$(payload_value "$payload" 'd.recipeResult && d.recipeResult.userData && d.recipeResult.userData.resourceId')"
[ -n "$resource_id" ] || die "lifecycle payload에 resourceId가 없습니다"
container_exists "$resource_id" || die "컨테이너가 없습니다: $resource_id"

log "컨테이너 정지: $resource_id"
docker stop "$resource_id" >/dev/null
printf '{"ok":true}\n'
