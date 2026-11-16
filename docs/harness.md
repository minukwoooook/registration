# 개발 Harness

작업 분류, 변경 유형별 검증, `scripts/verify.py`의 상세 규칙이다. 항상 지킬 규칙은 [루트 CLAUDE.md](../CLAUDE.md)(Rules everywhere, Tests and verification by change type, Done and the report)에 있고, 이 문서는 예시와 이유, 한계만 적는다. 단계 완료 기준은 [implementation-plan.md](implementation-plan.md) → 단계 완료 기준이 원본이다.

## 목표

1. 작업 복잡도에 맞는 만큼만 문서를 쓴다(QUICK·STANDARD는 plan 없이 `notes.md` 한 항목, COMPLEX만 단계 파일).
2. 기존 아키텍처(불변식, Query executor, 상태 엔진)와 변경 범위를 지킨다.
3. 모든 수정에 TDD를 강제하지 않고 변경 유형에 맞는 테스트와 검증을 한다.
4. 완료는 실제로 실행한 검증 결과로 판단한다.
5. 여러 세션에 걸친 작업은 단계 기록(`docs/progress/PN-*.md`)으로 이어 간다.

## 작업 분류

분류는 수고(effort)이고 위험(risk)은 따로 본다. 에이전트가 분류를 제안하지만, 낮은 분류로 필수 검사를 건너뛸 수는 없다.

| 분류 | 이 저장소의 예 | 기록 |
|---|---|---|
| QUICK | 버튼 문구, 여백·색(`theme.ts` 안에서), 주석, 문서 오타, 테스트로 덮인 이름 바꾸기 | plan 없음. [progress/notes.md](progress/notes.md) 한 항목(무엇을, 어떤 검사를) |
| STANDARD | 한 화면의 필터 동작 수정, 문서대로 동작하지 않는 버그 수정, 한 API의 검증 메시지 보완 | plan은 대화 안에서만(인수 조건 포함). `notes.md` 한 항목 |
| COMPLEX = 단계 | 새 화면·엔드포인트·테이블·마이그레이션·배치, `spec.md` 규칙 변경, API 모양 변경, 여러 세션 작업 | `docs/plan/PN-*.md` + `docs/progress/PN-*.md` + 현황 표 행 |

- **크기가 작아도 QUICK이 아닌 것**: 상태 엔진, Link sync, Query executor, System Version, auth adapter, clock, 배치, Sync, 권한, 마이그레이션, `db/company/`. 그 규칙을 부르는 서비스(Registration 생성·값 저장, 일괄 적용, Default System 등록, S5-E 저장, 메일, Query executor에 넘기는 바인드, 배치: `services/registrations.py`, `defaults.py`, `embed.py`, `version_apply.py`, `ready_mail.py`, `runtime.py`, `health.py`, `alarms.py`, `job_runner.py`)도 같다. 화면용 조회만 하는 서비스(`hub.py`, `overview.py` 등)는 넣지 않는다(자주 바뀌어 경고가 묻힌다). 이 경로는 `harness/commands.json`의 `review_paths`에 있고 `verify.py`가 `REVIEW REQUIRED`를 출력한다. 경고일 뿐 승인을 강제하지 않는다. 사용자에게 알리고, 필요하면 [../harness/prompts/test-reviewer.md](../harness/prompts/test-reviewer.md)로 독립 리뷰를 받는다. 리뷰어도 LLM이므로 실행 결과와 문서 기준을 함께 준다.
- 별도의 `docs/tasks/` 파일은 쓰지 않는다. 단계 계획·진행 파일이 그 역할을 한다. 진행 파일에는 한 일, 남은 일, 실제로 돌린 검사와 결과, 다음에 할 일을 적어 다른 세션이 이어 갈 수 있게 한다. 여러 세션이 동시에 작업하면 `progress.md`는 현황 표 행만 고치고, 내용은 각자의 단계 파일에 쓴다.

## 검증 명령 (`scripts/verify.py`)

`harness/commands.json`에 적힌 명령만 결정적으로 실행한다. 변경을 의미로 분류하는 AI가 아니다. `python3 scripts/verify.py <mode>`로 실행한다(이 PC의 `python`은 Windows pyenv shim이다).

| 모드 | 실행 | 언제 |
|---|---|---|
| `doctor` | 컴포넌트 감지와 실행 파일 확인만 | 처음 설치, 환경이 바뀐 뒤 |
| `quick` | 바뀐 컴포넌트의 lint·타입·DB 규칙·링크 검사 + `git diff --check` | QUICK, 수정 중 빠른 확인 |
| `focused` | quick + 단위·컴포넌트 테스트 | STANDARD, 단계 작업 중 |
| `full` | 모든 컴포넌트의 전부(`tests/db` 전체, `npm run build` 포함) | 단계 완료 기준 2~3, CI |

| 컴포넌트 | quick | focused | full |
|---|---|---|---|
| backend | ruff, `make check-api` | `tests/unit` | `tests/db` |
| db | `check_rules.py`, ruff(`db/tools`) | `db/tools/tests` | `tests/db` |
| frontend | `npm run lint`, `npm run typecheck` | Vitest `--changed HEAD`(바뀐 파일과 그 파일을 import하는 테스트) | Vitest 전체, `npm run build` |
| e2e | `playwright test --list`(시나리오가 읽히는지만) | 없음 | 없음 |
| tooling (`scripts/`, `harness/`) | ruff(`scripts`) | `scripts/tests` | 없음 |
| docs (모든 `*.md`) | `check_md_links.py` | 없음 | 없음 |

- `full` = `make lint` + `make test` + `npm run build`. 같은 명령이 두 컴포넌트에 있으면(`tests/db`) 한 번만 돈다.
- 바뀐 파일은 `git diff HEAD`와 untracked 파일로 찾는다. 앱 컴포넌트는 `*.md`를 제외하므로 문서만 바꾸면 링크 검사만 돈다. `Makefile`, `docker-compose.yml`, `.env.example`이 바뀌면 모든 컴포넌트를 돈다. Git으로 찾지 못하거나 바뀐 파일이 없으면 모두 돈다.
- Vitest 전체는 9~12분이 걸리고 부하로 antd 대화상자 테스트가 가끔 시간 초과되어 `full`에만 둔다. `focused`의 `--changed HEAD`는 커밋하지 않은 변경(untracked 포함)과 그 파일을 import하는 테스트만 돌리고, `src/test/setup.ts`·`package.json`·`vite.config.*`가 바뀌면 전체를 돈다. 관련 테스트가 없으면 0개로 통과한다. `full`은 focused 단계도 포함하므로 바뀐 테스트가 한 번 더 돈다.
- `tests/db` 전체는 약 15분이 걸려 `full`에만 둔다. STANDARD에서 backend·SQL을 바꾸면 관련 `tests/db/test_<영역>*.py`를 직접 지정해 돌린다(`make up` 필요). 이 선택은 사람이 하는 속도 최적화이며 `full`과 CI를 대신하지 않는다.
- 실행 파일이 없거나 명령이 실패하면 실패다(종료 코드 1). 컴포넌트가 하나도 감지되지 않으면 종료 코드 2. `--dry-run`은 통과로 보고하지 않는다. `--json-report .harness-reports/<이름>.json`으로 결과를 남길 수 있다.
- `verify.py`에 넣지 않은 것: `make db-reset`(로컬 `REG` 데이터를 지운다), E2E 실행(compose `e2e` 프로필 필요). 둘 다 단계 완료 기준을 따른다.
- 이 Harness 자체의 테스트는 `scripts/tests/test_verify.py`이고 `make test-unit`에 들어 있다.

## 테스트 품질

- 테스트 실행은 검증의 일부일 뿐이다. 통과한 테스트는 그 안의 assertion만 증명하고, 커버리지는 정확성을 증명하지 않는다.
- 중요한 동작은 정상, 잘못된 값, 권한 없음, 없음, 경계를 **관련 있을 때** 다룬다. 목록을 기계적으로 채우지 않는다.
- 결과와 저장된 상태를 확인한다. 저장·연동이 요구사항이면 `not None`이나 mock 호출만 보는 assertion으로 끝내지 않는다(`tests/db`, E2E).
- 버그가 있는 동작에 맞추려고 테스트를 고치지 않는다. 명세가 틀려 보이면 사용자에게 묻는다.
- Mutation testing은 상태 엔진·Query executor 같은 핵심 모듈을 가끔 점검할 때만 쓴다. 매번 돌리는 검사가 아니다.

## 강제하지 않는 것

- 설계가 맞는지, 테스트가 요구사항을 모두 덮는지, 문서가 의미상 코드와 맞는지는 기계로 증명하지 않는다. 사람과 리뷰가 본다.
- `review_paths` 경고는 승인 게이트가 아니다. 필수 검사와 승인은 GitHub의 branch protection·required check로 설정해야 한다.
- 코드 파일을 고치는 도구도 제한하지 않는다. Edit/Write와 Bash(`sed -i`, 스크립트) 모두 쓸 수 있고, 어느 쪽이든 보고 전에 diff를 읽는다(사용자 결정 2026-11-13, [루트 CLAUDE.md](../CLAUDE.md)).
- Agent hook(Claude Code·Codex의 PreToolUse)은 쓰지 않는다(사용자 결정 2026-11-12). 어떤 테스트를 쓸지는 에이전트가 루트 CLAUDE.md의 변경 유형 표로 판단하고 완료 보고에 근거를 남긴다. 독립된 병합 게이트는 CI의 `full`이다.

## CI

GitHub Actions 예시와 PR 템플릿은 [../harness/ci/](../harness/ci/README.md)에 **비활성**으로 둔다. 활성화 방법과 확인할 점은 그 README에 있다.

## Harness가 도움이 되는지 보기

처음에는 다음만 본다: 검증에 걸린 시간, 실제 버그를 잡은 실패, 병합 뒤 회귀, flaky 테스트, 매번 불필요했던 검사. 근거에 따라 검사를 늘리거나 줄인다. 대시보드는 필요가 생길 때까지 만들지 않는다.
