#!/usr/bin/env bash
# 수동 실행: Claude Code 로그인을 구운 인증 이미지를 만든다 (Docker판 "auth snapshot").
#
#   1) scripts/orca-vm/docker-base-auth.sh start
#   2) 사람이 직접 로그인 (대화형, URL을 브라우저로 열고 코드를 붙여넣음):
#        docker exec -it -u node orca-ipjuhae-auth claude auth login
#   3) scripts/orca-vm/docker-base-auth.sh commit
#
# commit은 로그인 상태를 종료 코드로 확인하고, 로그인 안 됐으면 이미지를 만들지 않는다.
# 이 컨테이너에는 GitHub 토큰을 넣지 않는다 → 인증 이미지에는 Claude 로그인만 담긴다.
set -euo pipefail
# shellcheck source=docker-lib.sh
. "$(dirname "$0")/docker-lib.sh"

require_docker
base_image="$(env_value ORCA_DOCKER_BASE_IMAGE baseImage orca-ipjuhae-base:latest)"
auth_image="$(env_value ORCA_DOCKER_IMAGE authImage orca-ipjuhae-auth:latest)"
auth_container="$(env_value ORCA_DOCKER_AUTH_CONTAINER authContainer orca-ipjuhae-auth)"
user="$(env_value ORCA_DOCKER_SSH_USER sshUser node)"

case "${1:-}" in
  start)
    docker image inspect "$base_image" >/dev/null 2>&1 || die "베이스 이미지가 없습니다. docker-base-image.sh 먼저"
    if container_exists "$auth_container"; then
      log "이미 있는 인증 컨테이너를 사용합니다: $auth_container"
      docker start "$auth_container" >/dev/null
    else
      docker run -d --name "$auth_container" --label orca.recipe=docker-ssh-auth "$base_image" >/dev/null
    fi
    log "이제 직접 실행하세요 (대화형):"
    log "  docker exec -it -u $user $auth_container claude auth login"
    log "로그인이 끝나면: scripts/orca-vm/docker-base-auth.sh commit"
    printf '{"authContainer":"%s","status":"awaiting-login"}\n' "$auth_container"
    ;;
  commit)
    container_exists "$auth_container" || die "인증 컨테이너가 없습니다. 'start' 먼저"
    # 종료 코드로 판정 (문자열 매칭 금지: "not logged in"도 'logged in'을 포함한다)
    if ! docker exec -u "$user" "$auth_container" claude auth status --json >/dev/null 2>&1; then
      die "Claude Code가 로그인되어 있지 않습니다. 인증 이미지를 만들지 않습니다"
    fi
    logged_in="$(docker exec -u "$user" "$auth_container" claude auth status --json 2>/dev/null \
      | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{try{process.stdout.write(String(JSON.parse(s).loggedIn===true))}catch{process.stdout.write("false")}})')"
    [ "$logged_in" = "true" ] || die "claude auth status가 loggedIn:true가 아닙니다. 인증 이미지를 만들지 않습니다"

    # 호스트 키·런타임 흔적 제거 후 커밋 (워크스페이스마다 새 호스트 키를 갖게)
    docker exec "$auth_container" sh -c 'rm -f /etc/ssh/ssh_host_* /home/node/.ssh/authorized_keys'
    docker stop "$auth_container" >/dev/null
    docker commit \
      --change='ENTRYPOINT ["/usr/local/bin/orca-docker-ssh-entrypoint"]' \
      --change='CMD []' \
      "$auth_container" "$auth_image" >/dev/null
    docker rm -f "$auth_container" >/dev/null
    entrypoint="$(docker image inspect "$auth_image" --format '{{json .Config.Entrypoint}}')"
    [ "$entrypoint" = '["/usr/local/bin/orca-docker-ssh-entrypoint"]' ] || die "인증 이미지 엔트리포인트가 이상합니다: $entrypoint"
    log "인증 이미지 생성 완료: $auth_image"
    node -e 'process.stdout.write(JSON.stringify({authImage:process.argv[1],authSourceImage:process.argv[2],imageId:process.argv[3]})+"\n")' \
      "$auth_image" "$base_image" "$(docker image inspect -f '{{.Id}}' "$auth_image")"
    ;;
  *)
    die "사용법: $0 start|commit"
    ;;
esac
