# 2026-12-27 — Orca 워크스페이스별 환경(로컬 Docker + SSH) 레시피

## 한 일
- `orca.yaml`에 `environmentRecipes: docker-ssh` 추가 (create/suspend/resume/destroy, timeoutSeconds, passEnv)
- `scripts/orca-vm/`: Dockerfile(Node 20 + sshd + gh + Claude Code), 엔트리포인트, 베이스 이미지·인증 이미지 스크립트, 라이프사이클 스크립트, 공용 lib, state, README
- `scripts.setup`(`npm ci`)은 바꾸지 않음 — 컨테이너 안에서 exit 0 확인

## 검증
| 항목 | 결과 |
| --- | --- |
| `orca vm recipe doctor docker-ssh` (정적) | fail 0 / warn 0 |
| `--provision` (베이스 이미지로) | create → SSH 결과 검증 → destroy 통과 |
| 컨테이너 안 `orca vm env doctor --run-setup` | git·node·npm·fetch·push(dry-run)·setup·disk 통과, `agent.claude` warn(로그인 전 — 인증 이미지로 해소 예정) |
| suspend/resume | 재개 시 포트 변경, 호스트 키 유지, 옛 known_hosts 항목 정리 |
| 컨테이너 2개 | 호스트 키 서로 다름 |
| destroy (recipeResult 없음, instanceId만) | 컨테이너·known_hosts 정리 |
| typecheck / lint | 통과 (lint 기존 warning만) |
| test:run | 1510 통과 / 1 실패 — `app-config-google-services` 는 `.worktreeinclude`로 복사된 `mobile/google-services.json` 때문(파일 치우면 5/5 통과). 이번 변경과 무관 |

## 테스트 중 고친 것
- macOS 기본 bash 3.2에 `mapfile` 없음 → 전역 배열로 교체
- resume 후 옛 포트 known_hosts 항목 잔존 → 정리 추가
- OpenSSH `UpdateHostKeys`가 rsa/ecdsa 항목을 추가 → `UpdateHostKeys=no`

## 남은 일
- [ ] 사용자: `docker exec -it -u node orca-ipjuhae-auth claude auth login`
- [ ] `docker-base-auth.sh commit` → 인증 이미지로 `--provision`·`env doctor` 재실행
- [ ] PR 리뷰 후 main 병합 (병합돼야 "Run on" 목록에 나타남)

## 메모
- 컨테이너에는 `orca` CLI가 없다. env doctor 검증은 앱 번들(out/cli·shared·main + node_modules)과 Node 22를 일회용 테스트 컨테이너에 복사해 실행했다(이미지에는 넣지 않음).
- GitHub 토큰은 컨테이너 수명 동안 그 안의 gh 설정에만 있고 destroy 때 사라진다.
