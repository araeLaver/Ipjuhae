#!/usr/bin/env bash
# 컨테이너 엔트리포인트: 호스트 키를 (없을 때만) 만들고, 주입된 공개키를 등록한 뒤 sshd를 띄운다.
set -euo pipefail

# 컨테이너 첫 기동 때만 생성 → 같은 컨테이너를 재시작하면 키가 유지되고,
# 컨테이너마다 서로 다른 키를 갖는다.
if ! ls /etc/ssh/ssh_host_*_key >/dev/null 2>&1; then
  ssh-keygen -A >&2
fi

if [ -n "${ORCA_SSH_PUBLIC_KEY:-}" ]; then
  install -d -m 0700 -o node -g node /home/node/.ssh
  printf '%s\n' "$ORCA_SSH_PUBLIC_KEY" > /home/node/.ssh/authorized_keys
  chown node:node /home/node/.ssh/authorized_keys
  chmod 0600 /home/node/.ssh/authorized_keys
fi

mkdir -p /run/sshd
exec /usr/sbin/sshd -D -e
