# AGENTS.md

이 파일은 Codex가 이 저장소에서 작업할 때의 진입점이다. 프로젝트 공통 지침의 원본은 기존 `CLAUDE.md` 파일들이며, Claude Code와 Codex가 같은 규칙을 사용한다.

## 공통 지침

- 작업을 시작하기 전에 루트 [CLAUDE.md](CLAUDE.md)를 읽고 이 파일과 함께 적용한다. 해당 파일의 시작 절차, 문서 탐색 기준, 개발 규칙과 TDD 절차를 따른다.
- 공통 규칙은 해당 `CLAUDE.md`에서 관리한다. 여기에는 규칙을 복사하지 않고 Codex에 필요한 연결과 도구 차이만 기록한다.
- 아래 경로에서 작업하기 전에 해당 영역의 `CLAUDE.md`를 추가로 읽는다. 적용 범위는 그 디렉터리와 모든 하위 디렉터리이며, 여러 영역을 수정하면 각 영역의 지침을 모두 적용한다.

| 작업 영역 | 읽을 지침 |
|---|---|
| `backend/` | [backend/CLAUDE.md](backend/CLAUDE.md) |
| `frontend/` | [frontend/CLAUDE.md](frontend/CLAUDE.md), 해당 파일이 가져오는 [docs/ui/style.md](docs/ui/style.md) |
| `db/` | [db/CLAUDE.md](db/CLAUDE.md) |
| `e2e/` | [e2e/CLAUDE.md](e2e/CLAUDE.md) |
| `docs/` | [docs/CLAUDE.md](docs/CLAUDE.md) |

더 깊은 디렉터리에 `AGENTS.md` 또는 `CLAUDE.md`가 있으면 작업 전에 함께 읽고, 해당 범위에서는 더 구체적인 지침을 우선한다. 각 문서의 상대 경로는 그 문서가 있는 디렉터리를 기준으로 해석한다.

## Codex에서의 적용

- `CLAUDE.md`의 자동 로드 설명이나 `@경로` 가져오기 구문에 의존하지 않는다. 연결된 지침 파일을 직접 열어 읽는다. 예를 들어 `frontend/CLAUDE.md`의 `@../docs/ui/style.md`는 [docs/ui/style.md](docs/ui/style.md)를 읽으라는 뜻이다.
- 루트 `CLAUDE.md`의 코드 편집 도구 `Edit` / `Write`는 Codex에서는 `apply_patch`로 대응한다. Bash나 스크립트로 코드 파일을 생성·변경하지 않는 규칙과 기존 formatter 예외는 그대로 적용한다.
- [.claude/settings.json](.claude/settings.json)의 Claude Code hook이 Codex에서도 자동 실행된다고 가정하지 않는다. 코드 편집 전에 루트 `CLAUDE.md`의 TDD 절차와 테스트 대응 조건을 직접 확인한다. hook이나 [scripts/tdd-guard.sh](scripts/tdd-guard.sh)를 우회하거나 완화하지 않는다.
- `.claude/settings.json`의 읽기 제한도 지킨다. `docs/db-guide.html` 대신 [docs/erd.md](docs/erd.md)를 읽는다.
