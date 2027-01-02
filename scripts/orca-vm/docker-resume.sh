#!/usr/bin/env bash
# Orca 레시피 resume: 컨테이너를 다시 띄우고 새 SSH 접속 정보를 출력한다.
# 재시작하면 게시 포트가 바뀔 수 있으므로 known_hosts를 다시 기록하고 결과를 새로 낸다.
set -euo pipefail
# shellcheck source=docker-lib.sh
. "$(dirname "$0")/docker-lib.sh"

payload="$(cat)"
require_docker
resource_id="$(payload_value "$payload" 'd.recipeResult && d.recipeResult.userData && d.recipeResult.userData.resourceId')"
[ -n "$resource_id" ] || die "lifecycle payload에 resourceId가 없습니다"
container_exists "$resource_id" || die "컨테이너가 없습니다: $resource_id"

user="$(env_value ORCA_DOCKER_SSH_USER sshUser node)"
project_root="$(payload_value "$payload" 'd.recipeResult.connection && d.recipeResult.connection.projectRoot')"
[ -n "$project_root" ] || project_root="$(env_value ORCA_DOCKER_PROJECT_ROOT projectRoot /home/node/ipjuhae)"

log "컨테이너 재개: $resource_id"
docker start "$resource_id" >/dev/null
port="$(published_port "$resource_id")"
[ -n "$port" ] || die "게시된 SSH 포트를 찾지 못했습니다"
hostkey="$(container_host_key "$resource_id")"
# 포트가 바뀌었으면 이 컨테이너 키로 남아 있는 옛 엔드포인트 항목을 정리한다
old_port="$(payload_value "$payload" 'd.recipeResult.connection && d.recipeResult.connection.target.port')"
if [ -n "$old_port" ] && [ "$old_port" != "$port" ]; then forget_known_host "$old_port" "$hostkey"; fi
record_known_host "$port" "$hostkey"
wait_for_ssh "$port" "$user"

emit_ssh_result "$resource_id" "$port" "$user" "$project_root" "$hostkey"
