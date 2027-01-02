#!/usr/bin/env bash
# Orca Docker+SSH 레시피 공용 함수. 다른 스크립트가 source 한다.
# 규칙: stdout은 각 스크립트의 최종 JSON 한 줄 전용. 진행 메시지와 오류는 전부 stderr.

ORCA_VM_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ORCA_VM_STATE="${ORCA_VM_STATE:-$ORCA_VM_DIR/docker-state.json}"

log() { printf '[orca-vm] %s\n' "$*" >&2; }
die() { printf '[orca-vm] ERROR: %s\n' "$*" >&2; exit 1; }

# state 파일의 키 하나를 읽는다 (없으면 빈 문자열)
json_value() {
  [ -f "$ORCA_VM_STATE" ] || return 0
  node -e 'const fs=require("fs");const s=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));const v=s[process.argv[2]];if(v!==undefined&&v!==null)process.stdout.write(String(v))' \
    "$ORCA_VM_STATE" "$1"
}

# env → state → fallback 순서로 값을 정한다. 사용: env_value ENV_NAME stateKey [fallback]
env_value() {
  local env_name="$1" key="$2" fallback="${3:-}" v
  v="${!env_name:-}"
  [ -n "$v" ] || v="$(json_value "$key")"
  [ -n "$v" ] || v="$fallback"
  printf '%s' "$v"
}

# stdin으로 받은 lifecycle payload에서 JS 경로식 값을 꺼낸다. 사용: payload_value "$payload" 'd.instanceId'
payload_value() {
  node -e 'let d;try{d=JSON.parse(process.argv[1]||"{}")}catch{d={}};let v;try{v=(new Function("d","return ("+process.argv[2]+")"))(d)}catch{v=undefined};if(v!==undefined&&v!==null)process.stdout.write(String(v))' \
    "$1" "$2"
}

require_docker() {
  command -v docker >/dev/null 2>&1 || die "docker CLI가 없습니다"
  docker info >/dev/null 2>&1 || die "Docker 데몬에 연결할 수 없습니다. 'colima start'로 먼저 띄우세요"
}

# 인스턴스 id → 컨테이너 이름 (Docker 이름 규칙에 맞게 정리, 길이 제한)
container_name() {
  local prefix instance
  prefix="$(env_value ORCA_DOCKER_CONTAINER_PREFIX containerPrefix orca-ipjuhae)"
  instance="$(printf '%s' "$1" | tr -c 'A-Za-z0-9_.-' '-' | cut -c1-48)"
  [ -n "$instance" ] || die "인스턴스 id가 비어 있습니다"
  printf '%s-%s' "$prefix" "$instance"
}

container_exists() { docker container inspect "$1" >/dev/null 2>&1; }

# 레시피 전용 SSH 클라이언트 키 (repo-local, gitignore됨)
ssh_key_path() { printf '%s' "${ORCA_DOCKER_SSH_KEY:-$ORCA_VM_DIR/.ssh/id_ed25519}"; }

ensure_ssh_key() {
  local key; key="$(ssh_key_path)"
  if [ ! -f "$key" ]; then
    log "SSH 키 생성: $key"
    install -d -m 0700 "$(dirname "$key")"
    ssh-keygen -q -t ed25519 -N '' -C 'orca-ipjuhae-docker' -f "$key" >&2
  fi
  [ -f "$key.pub" ] || die "공개키가 없습니다: $key.pub"
}

# 컨테이너 22번 포트가 게시된 localhost 포트
published_port() {
  docker port "$1" 22/tcp 2>/dev/null | sed -n 's/^127\.0\.0\.1:\([0-9][0-9]*\)$/\1/p' | head -n1
}

# 신뢰 경로(docker exec)로 컨테이너의 ed25519 호스트 공개키를 읽는다: "ssh-ed25519 AAAA..."
container_host_key() {
  local i key=""
  for i in $(seq 1 30); do
    key="$(docker exec "$1" sh -c 'cat /etc/ssh/ssh_host_ed25519_key.pub 2>/dev/null' | awk '{print $1" "$2}')" || true
    [ -n "$key" ] && break
    sleep 1
  done
  [ -n "$key" ] || die "컨테이너 $1 의 호스트 키를 읽지 못했습니다"
  printf '%s' "$key"
}

known_hosts_file() { printf '%s' "${ORCA_DOCKER_KNOWN_HOSTS:-$HOME/.ssh/known_hosts}"; }

# [127.0.0.1]:port 항목을 이 컨테이너의 키로 기록한다.
# 같은 엔드포인트의 옛 항목(재사용된 포트)은 docker exec로 새 키를 확인한 뒤에만 교체한다.
record_known_host() {
  local port="$1" hostkey="$2" kh endpoint
  kh="$(known_hosts_file)"; endpoint="[127.0.0.1]:$port"
  install -d -m 0700 "$(dirname "$kh")"; touch "$kh"; chmod 0600 "$kh"
  if ssh-keygen -F "$endpoint" -f "$kh" 2>/dev/null | grep -qF "${hostkey#* }"; then
    return 0
  fi
  if ssh-keygen -F "$endpoint" -f "$kh" >/dev/null 2>&1; then
    log "known_hosts: $endpoint 의 옛 항목을 새 컨테이너 키로 교체"
    ssh-keygen -R "$endpoint" -f "$kh" >/dev/null 2>&1
    rm -f "$kh.old"
  fi
  printf '%s %s\n' "$endpoint" "$hostkey" >> "$kh"
}

# destroy 때: 기록된 키와 일치할 때만 엔드포인트 항목을 지운다 (다른 워크스페이스 항목 보존)
forget_known_host() {
  local port="$1" hostkey="$2" kh endpoint
  [ -n "$port" ] && [ -n "$hostkey" ] || return 0
  kh="$(known_hosts_file)"; endpoint="[127.0.0.1]:$port"
  [ -f "$kh" ] || return 0
  if ssh-keygen -F "$endpoint" -f "$kh" 2>/dev/null | grep -qF "${hostkey#* }"; then
    ssh-keygen -R "$endpoint" -f "$kh" >/dev/null 2>&1
    rm -f "$kh.old"
    log "known_hosts: $endpoint 항목 제거"
  fi
}

# macOS 기본 bash 3.2 호환을 위해 mapfile 대신 전역 배열 SSH_OPTS를 채운다
set_ssh_opts() {
  SSH_OPTS=(-i "$(ssh_key_path)" -p "$1" -o BatchMode=yes -o IdentitiesOnly=yes
    -o StrictHostKeyChecking=yes -o UpdateHostKeys=no -o "UserKnownHostsFile=$(known_hosts_file)" -o ConnectTimeout=5)
}

# sshd가 실제로 공개키 로그인을 받을 때까지 기다린다
wait_for_ssh() {
  local port="$1" user="$2" i
  set_ssh_opts "$port"
  for i in $(seq 1 30); do
    if ssh "${SSH_OPTS[@]}" "$user@127.0.0.1" true 2>/dev/null; then return 0; fi
    sleep 1
  done
  ssh "${SSH_OPTS[@]}" "$user@127.0.0.1" true || die "SSH 접속 실패 (127.0.0.1:$port)"
}

# GitHub 토큰: GH_TOKEN → GITHUB_TOKEN → gh auth token. 출력만 하고 어디에도 저장하지 않는다.
gh_token() {
  local t="${GH_TOKEN:-${GITHUB_TOKEN:-}}"
  if [ -z "$t" ] && command -v gh >/dev/null 2>&1; then t="$(gh auth token 2>/dev/null || true)"; fi
  [ -n "$t" ] || die "GitHub 토큰이 없습니다. GH_TOKEN을 export 하거나 'gh auth login' 하세요"
  printf '%s' "$t"
}

# 컨테이너 안 저장소를 준비한다: gh 인증(stdin으로 토큰 전달) → clone 또는 fetch → repoRef로 체크아웃.
# 토큰은 docker exec의 일회성 환경변수로만 넘기며 이미지·state·스크립트에 남지 않는다.
# (컨테이너 수명 동안 gh 설정에 보관되고 destroy 때 컨테이너와 함께 사라진다)
sync_repo() {
  local name="$1" user="$2" repo_url="$3" repo_ref="$4" project_root="$5"
  local token; token="$(gh_token)"
  # -e GH_TOKEN(값 없음)은 docker CLI 자신의 환경에서 값을 가져온다 → argv(ps)에 토큰이 안 보인다
  GH_TOKEN="$token" docker exec -i -u "$user" \
    -e GH_TOKEN -e GIT_TERMINAL_PROMPT=0 \
    -e REPO_URL="$repo_url" -e REPO_REF="$repo_ref" -e PROJECT_ROOT="$project_root" \
    "$name" bash -s >&2 <<'REMOTE'
set -euo pipefail
cd "$HOME"
# gh에 토큰을 등록하고 git credential helper로 연결 (fetch/push용)
printf '%s' "$GH_TOKEN" | env -u GH_TOKEN gh auth login --hostname github.com --git-protocol https --with-token
unset GH_TOKEN
gh auth setup-git --hostname github.com
git config --global user.useConfigOnly true
if [ ! -d "$PROJECT_ROOT/.git" ]; then
  git clone --quiet "$REPO_URL" "$PROJECT_ROOT"
fi
cd "$PROJECT_ROOT"
git remote set-url origin "$REPO_URL"
git fetch --quiet origin "$REPO_REF"
if git show-ref --verify --quiet "refs/heads/$REPO_REF"; then
  git checkout --quiet "$REPO_REF"
  git merge --quiet --ff-only "origin/$REPO_REF" || echo "[orca-vm] $REPO_REF 를 fast-forward 하지 못했습니다(로컬 변경 유지)" >&2
else
  git checkout --quiet -B "$REPO_REF" "origin/$REPO_REF"
fi
echo "[orca-vm] repo ready: $PROJECT_ROOT @ $(git rev-parse --short HEAD)" >&2
REMOTE
}

# Orca가 받을 SSH 레시피 결과 JSON (stdout 한 줄)
emit_ssh_result() {
  local name="$1" port="$2" user="$3" project_root="$4" hostkey="$5"
  node -e '
    const [name,port,user,root,key,hostKey]=process.argv.slice(1);
    process.stdout.write(JSON.stringify({
      schemaVersion: 1,
      connection: {
        type: "ssh",
        projectRoot: root,
        target: { label: name, host: "127.0.0.1", port: Number(port), username: user,
                  identityFile: key, identitiesOnly: true }
      },
      userData: { provider: "docker", resourceId: name, hostKey }
    })+"\n")' "$name" "$port" "$user" "$project_root" "$(ssh_key_path)" "$hostkey"
}
