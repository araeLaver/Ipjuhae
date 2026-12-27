# Orca per-workspace 환경용 베이스 이미지 (로컬 Docker + SSH)
# 빌드: scripts/orca-vm/docker-base-image.sh
# - Node 20: CI(.github/workflows/ci.yml)·운영(Dockerfile)과 같은 메이저 버전
# - sshd: Orca가 SSH 릴레이로 접속한다
# - gh, claude: 컨테이너 안에서 Git 인증과 코딩 에이전트에 쓴다
FROM node:20-bookworm

ARG CLAUDE_CODE_VERSION=latest

RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
      openssh-server ca-certificates curl git gnupg procps less jq ripgrep; \
    install -d -m 0755 /etc/apt/keyrings; \
    curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
      -o /etc/apt/keyrings/githubcli-archive-keyring.gpg; \
    chmod a+r /etc/apt/keyrings/githubcli-archive-keyring.gpg; \
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list; \
    apt-get update; \
    apt-get install -y --no-install-recommends gh; \
    rm -rf /var/lib/apt/lists/*; \
    npm install -g "@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}"; \
    npm cache clean --force; \
    # openssh-server postinst가 만든 호스트 키를 지운다. 키는 컨테이너마다 첫 기동 때 새로 만든다.
    rm -f /etc/ssh/ssh_host_*; \
    # node 사용자: 비밀번호 로그인은 막고(잠금 아님) 공개키로만 접속
    usermod -p '*' node; \
    printf '%s\n' \
      'PasswordAuthentication no' \
      'KbdInteractiveAuthentication no' \
      'PermitRootLogin no' \
      'AllowUsers node' \
      > /etc/ssh/sshd_config.d/orca.conf

COPY docker-entrypoint.sh /usr/local/bin/orca-docker-ssh-entrypoint
RUN chmod 0755 /usr/local/bin/orca-docker-ssh-entrypoint

EXPOSE 22
ENTRYPOINT ["/usr/local/bin/orca-docker-ssh-entrypoint"]
