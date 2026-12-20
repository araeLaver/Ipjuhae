# 입주해 (rentme) — 에이전트 작업 가이드

Claude Code, Codex 등 코딩 에이전트가 이 저장소에서 작업할 때 따르는 규칙입니다.
(이전 내용은 claude-mem 플러그인이 자동 생성한 세션 기록이라 제거했습니다.)

## 스택
- 웹: Next.js 15 (App Router) + React 18 + TypeScript, 커스텀 서버 `server.js`
- DB: PostgreSQL 16 (`docker-compose.yml`의 `db`), 마이그레이션은 `db/`·`migrations/`
- 테스트: Vitest(`__tests__/`), Playwright(`e2e/`)
- 배포: Fly.io (`fly.toml`, `.github/workflows/fly.yml`)
- 모바일: `mobile/` (Expo, 별도 package.json)

## 완료 전에 반드시 통과시킬 명령
```bash
npm run typecheck
npm run lint
npm run test:run
```
- UI 흐름을 바꿨다면 관련 `e2e/` 테스트도 실행: `npx playwright test <파일>`
- 바뀐 동작은 테스트로 남길 것

## 규칙
- 작업 범위 밖의 파일은 수정하지 않는다.
- `.env*` 파일은 읽기만 하고 수정·커밋하지 않는다.
- DB 마이그레이션 추가·실행은 작업 지시에 있을 때만 한다.
- 실제 SMS·이메일·결제·외부 AI API를 호출하는 코드를 실행하지 않는다(로컬 provider 설정 유지).
- 브랜치 이름을 `auto/`로 시작하지 않는다. `auto/*` 브랜치는 CI가 자동 머지한다(`.github/workflows/auto-merge.yml`).
- `git push`, PR 생성·머지는 사람이 리뷰한 뒤에 한다. PR은 draft로 연다.
- 루트에 임시 스크립트(`.xxx.py`, `.xxx.json` 등)를 만들지 않는다. 필요하면 `scripts/` 아래에 정식으로 추가하거나 작업 후 지운다.

## Orca worktree
- 새 worktree는 `origin/main`에서 만들어지고, `orca.yaml`의 setup(`npm ci`)이 끝난 뒤 에이전트가 시작된다.
- `.env.local` 등 gitignore된 로컬 파일은 `.worktreeinclude`에 따라 메인 체크아웃에서 복사된다.
- `next dev`는 포트 3000이 사용 중이면 3001, 3002…로 넘어간다. dev 서버는 동시에 하나만 띄우는 것을 원칙으로 한다.
