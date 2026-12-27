# Orca 워크스페이스별 환경 — 로컬 Docker + SSH

Orca의 "Run on" 에서 **Local Docker (SSH)** 를 고르면 워크스페이스마다 이 Mac의 Docker(colima)
컨테이너가 하나씩 뜨고, Orca는 SSH로 접속한다. 클라우드 비용은 없다.

| 파일 | 역할 |
| --- | --- |
| `Dockerfile`, `docker-entrypoint.sh` | 베이스 이미지: Node 20(CI·운영과 동일) + sshd + gh + Claude Code |
| `docker-base-image.sh` | (수동) 베이스 이미지 빌드 |
| `docker-base-auth.sh start\|commit` | (수동) Claude 로그인을 구운 인증 이미지 생성 |
| `docker-create.sh` | 레시피 create: 컨테이너 기동 → known_hosts 기록 → 저장소 clone/fetch → SSH 접속 정보 JSON |
| `docker-suspend.sh` / `docker-resume.sh` | 정지 / 재개 (재개 시 포트가 바뀌므로 JSON을 새로 냄) |
| `docker-destroy.sh` | 컨테이너 삭제 + 해당 known_hosts 항목 정리 |
| `docker-lib.sh` | 공용 함수 |
| `docker-state.json` | 비밀이 아닌 설정만: 이미지 태그, 저장소 URL·ref, projectRoot |

## 처음 한 번 준비

```bash
colima start                                   # Docker 데몬
scripts/orca-vm/docker-base-image.sh           # 베이스 이미지 (몇 분)
scripts/orca-vm/docker-base-auth.sh start      # 인증용 컨테이너
docker exec -it -u node orca-ipjuhae-auth claude auth login   # ← 사람이 직접 (URL 열고 코드 붙여넣기)
scripts/orca-vm/docker-base-auth.sh commit     # 로그인 확인 후 orca-ipjuhae-auth:latest 생성
orca vm recipe doctor docker-ssh --json        # 정적 검사
orca vm recipe doctor docker-ssh --provision --json   # create → 검증 → destroy 자체 시험
```

`commit` 은 `claude auth status` 의 **종료 코드**와 `loggedIn:true` 를 둘 다 확인하고, 로그인이
안 돼 있으면 이미지를 만들지 않는다. Claude 로그인 토큰이 만료되면 `start` → 로그인 → `commit` 을
다시 하면 된다.

## 자격 증명

- **GitHub**: `GH_TOKEN` → `GITHUB_TOKEN` → `gh auth token` 순서로 읽어 `docker exec` 의 일회성
  환경변수로만 넘긴다(명령행 인자에 안 나옴). 컨테이너 안에서 `gh auth login --with-token`(stdin) +
  `gh auth setup-git` 으로 등록되어 그 컨테이너의 fetch/push에 쓰이고, destroy 때 컨테이너와 함께
  사라진다. 이미지·state·스크립트·커밋에는 남지 않는다.
- **Claude Code**: 인증 이미지(`orca-ipjuhae-auth:latest`)에만 들어 있다. 이 이미지는 로컬에만 두고
  레지스트리에 push 하지 않는다.
- **SSH 키**: `scripts/orca-vm/.ssh/` 에 레시피 전용 키를 자동 생성한다(gitignore). 레시피를 실행한
  체크아웃 기준이므로 create·resume·destroy는 같은 체크아웃에서 돈다.
- **호스트 키**: 컨테이너마다 첫 기동 때 새로 만들고(이미지에는 없음), `docker exec` 로 읽은 공개키를
  `~/.ssh/known_hosts` 의 `[127.0.0.1]:<포트>` 에 기록한다. 호스트 키 검사는 끄지 않는다.

## 알아둘 점

- Orca 컴포저의 "Run on" 목록은 **기본 체크아웃(main)** 의 `orca.yaml` 을 읽는다. 이 레시피는 main에
  병합된 뒤에 목록에 나타난다. (`orca vm recipe doctor` 는 어느 브랜치에서나 동작)
- `.worktreeinclude` 의 `.env.local` 등은 컨테이너 안 체크아웃에 없다. DB·외부 API가 필요한 작업은
  로컬 워크스페이스에서 하거나, 필요한 값을 그 컨테이너에서 직접 설정한다(커밋 금지).
- colima VM 디스크 기본값은 30GiB다. 워크스페이스마다 `npm ci` 로 node_modules(약 1GB)가 생기므로
  컨테이너가 쌓이면 `orca vm env doctor` 의 `disk.free` 를 확인한다.
