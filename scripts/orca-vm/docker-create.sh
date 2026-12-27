#!/usr/bin/env bash
# Orca 레시피 create: 인증된 이미지로 워크스페이스 컨테이너를 띄우고 SSH 접속 정보를 출력한다.
# ORCA_VM_INSTANCE_ID 단위로 멱등: 같은 id로 다시 불리면 기존 컨테이너를 재사용한다.
set -euo pipefail
# shellcheck source=docker-lib.sh
. "$(dirname "$0")/docker-lib.sh"

require_docker
instance="${ORCA_VM_INSTANCE_ID:-}"
[ -n "$instance" ] || die "ORCA_VM_INSTANCE_ID가 없습니다 (Orca가 설정하는 값)"

image="$(env_value ORCA_DOCKER_IMAGE authImage)"
user="$(env_value ORCA_DOCKER_SSH_USER sshUser node)"
repo_url="$(env_value ORCA_DOCKER_REPO_URL repoUrl)"
repo_ref="$(env_value ORCA_DOCKER_REPO_REF repoRef main)"
project_root="$(env_value ORCA_DOCKER_PROJECT_ROOT projectRoot /home/node/ipjuhae)"
[ -n "$image" ] && [ -n "$repo_url" ] || die "state에 authImage/repoUrl이 없습니다: $ORCA_VM_STATE"
docker image inspect "$image" >/dev/null 2>&1 \
  || die "이미지 $image 가 없습니다. docker-base-image.sh → docker-base-auth.sh start/commit 를 먼저 실행하세요"

name="$(container_name "$instance")"
ensure_ssh_key

created=0
cleanup_on_error() {
  local rc=$?
  if [ "$rc" -ne 0 ] && [ "$created" -eq 1 ]; then
    log "create 실패(rc=$rc) — 컨테이너 로그:"; docker logs --tail 50 "$name" >&2 2>&1 || true
    docker rm -f "$name" >/dev/null 2>&1 || true
  fi
}
trap cleanup_on_error EXIT

if container_exists "$name"; then
  log "기존 컨테이너 재사용: $name"
  docker start "$name" >/dev/null
else
  log "컨테이너 생성: $name ($image)"
  docker run -d --name "$name" --hostname "$name" \
    --label orca.recipe=docker-ssh --label "orca.instance=$instance" \
    -p 127.0.0.1::22 \
    -e "ORCA_SSH_PUBLIC_KEY=$(cat "$(ssh_key_path).pub")" \
    "$image" >/dev/null
  created=1
fi

port="$(published_port "$name")"
[ -n "$port" ] || die "게시된 SSH 포트를 찾지 못했습니다"
hostkey="$(container_host_key "$name")"
record_known_host "$port" "$hostkey"
wait_for_ssh "$port" "$user"

sync_repo "$name" "$user" "$repo_url" "$repo_ref" "$project_root"

trap - EXIT
emit_ssh_result "$name" "$port" "$user" "$project_root" "$hostkey"
