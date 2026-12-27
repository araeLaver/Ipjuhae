#!/usr/bin/env bash
# Orca 레시피 destroy: 컨테이너를 지우고 해당 known_hosts 항목을 정리한다.
# recipeResult가 없는 payload(create가 결과를 못 낸 경우)는 instanceId로 컨테이너 이름을 복원한다.
set -euo pipefail
# shellcheck source=docker-lib.sh
. "$(dirname "$0")/docker-lib.sh"

payload="$(cat)"
require_docker
resource_id="$(payload_value "$payload" 'd.recipeResult && d.recipeResult.userData && d.recipeResult.userData.resourceId')"
if [ -z "$resource_id" ]; then
  instance="$(payload_value "$payload" 'd.instanceId')"
  [ -n "$instance" ] || instance="${ORCA_VM_INSTANCE_ID:-}"
  [ -n "$instance" ] || die "payload에 resourceId도 instanceId도 없습니다"
  resource_id="$(container_name "$instance")"
fi

port="$(payload_value "$payload" 'd.recipeResult && d.recipeResult.connection && d.recipeResult.connection.target.port')"
hostkey="$(payload_value "$payload" 'd.recipeResult && d.recipeResult.userData && d.recipeResult.userData.hostKey')"

if container_exists "$resource_id"; then
  # payload에 없으면 살아 있는 컨테이너에서 직접 읽는다
  [ -n "$port" ] || port="$(published_port "$resource_id" || true)"
  if [ -z "$hostkey" ] && [ "$(docker inspect -f '{{.State.Running}}' "$resource_id")" = "true" ]; then
    hostkey="$(container_host_key "$resource_id" || true)"
  fi
  log "컨테이너 삭제: $resource_id"
  docker rm -f "$resource_id" >/dev/null
else
  log "컨테이너가 이미 없습니다: $resource_id"
fi
forget_known_host "$port" "$hostkey"
printf '{"ok":true}\n'
