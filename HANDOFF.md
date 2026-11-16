# HANDOFF (2026-11-16)

다음 세션이 이어서 할 일이다. 시작 전에 [docs/progress.md](docs/progress.md)(현황 표·열린 항목)만 읽는다. 끝나면 이 파일을 지운다(또는 남은 일만 남긴다).

## 직전 상태

- **P9zz System 페이지 팝업 진입 URL** 완료(사용자 확인 2026-11-16, 태그 `p9zz-done`). 기록: [docs/progress/P9zz-embed-registration.md](docs/progress/P9zz-embed-registration.md), 결정: [ADR-0037](docs/adr/0037-system-page-popup-embed.md).
- P9zz 독립 리뷰에서 나왔지만 **P9zz 이전부터 있던** 500 오류 두 가지를 별도로 고친다(사용자 결정 2026-11-16). 아래 두 건이다.

## 할 일: 500 오류 두 건 (버그 수정)과 review_paths

**작업 분류**: 둘 다 버그 수정이라 루트 [CLAUDE.md](CLAUDE.md) → Tests and verification by change type에 따라 **test-first**(Red → Green, 실패 줄을 보고에 인용). 새 엔드포인트·테이블·마이그레이션이 없고 기존 오류 규약(api.md → 오류 응답) 안이면 STANDARD다. 오류 코드나 api.md 문구가 바뀌면 문서 먼저, 고치기 전에 사용자에게 한 줄로 확인한다. Registration 생성은 cross-module 경로(status engine 앞단)이므로 QUICK이 아니다. 끝나면 [docs/progress/notes.md](docs/progress/notes.md)에 항목 하나씩.

### 1. 같은 대상을 동시에 추가하면 409가 아니라 500

- **증상**: 두 요청이 같은 (System, Project, Revision)을 거의 동시에 추가하면, 둘 다 `repo.find`에서 없음을 보고 `repo.insert`로 가고, 늦은 쪽이 `R_UK_REGISTRATION`(`db/migrations/V005__registration.sql:23`, UNIQUE (SYSTEM_ID, PROJECT_ID, REVISION_ID)) 위반 `oracledb.IntegrityError`로 500이 된다. 순차 경우는 이미 409 `RULE_VIOLATION` "이미 추가된 System입니다"다.
- **위치**: `backend/app/services/registrations.py` → `create`(`check_target` 다음의 `repo.find` … `repo.insert`). 경로는 `POST /registrations`(S4)와 `POST /embed/registrations`(S5-E, `backend/app/services/embed.py`가 `registrations.create`를 부름) 둘 다.
- **기대**: 늦은 쪽도 409 `RULE_VIOLATION`. S5-E 화면(`frontend/src/features/embed/EmbedEntryPage.tsx`의 `onConflict`)은 409면 판정을 다시 불러 "다른 사용자가 먼저 추가했습니다" + 그 S5로 간다. S4는 지금처럼 메시지를 보인다.
- **재현 테스트 아이디어**: `backend/tests/db/test_embed_api.py`의 `test_a_revision_committed_while_saving_is_reused`처럼 `monkeypatch`로 `repo.insert` 직전에 다른 연결(`admin_conn`)이 같은 Registration을 넣고 commit하게 한다. 기대: 409, Registration 1건. P System(REVISION_ID NULL)도 Oracle 복합 UNIQUE가 같은 NULL 행을 중복으로 보는지 테스트로 확인한다(확인하지 않았다).
- **주의**: ORA-00001은 문장만 롤백되고 트랜잭션은 계속된다. 409로 바꿀 때 IntegrityError 중 이 UK 위반만 잡는다(다른 제약은 그대로 올린다, `embed.py`의 `_add_revision`과 같은 방식). 409 응답에 `fields`(`detail`: 그 Registration ID)를 넣을지는 api.md와 맞춘다. `POST /embed/registrations`의 기존 409는 `{field: "systemId", reason: "ALREADY_ADDED", detail}`이다.

### 2. 51자 이상 Revision 이름이 500

- **증상**: `PROJECT_REVISION.REVISION_NAME`은 `VARCHAR2(50)`(`db/migrations/V004__project.sql:39`)인데 이름 길이를 검사하지 않아 ORA-12899로 500.
- **경로**: 허브·S4의 `POST /projects/{id}/revisions`, `PATCH /revisions/{rid}`(`backend/app/api/revisions.py`의 `_name`), S5-E 저장 `POST /embed/registrations`(`registrations.named_revision`). `GET /embed/registration`과 new-form·`/runtime/*`의 `revisionName`은 쓰지 않으므로 지금은 통과한다(저장할 때만 터진다).
- **기대(제안, 사용자 확인 필요)**: 정규화(`backend/app/engine/project_rules.py` → `normalize_revision`) 뒤 UTF-8 50바이트를 넘으면 400 `VALIDATION_FAILED`(reason 예: `TOO_LONG`). 한 곳(정규화 근처)에서 검사해 세 경로가 같이 쓰게 한다. 바이트 기준 검사는 System Group(`R_CK_SYS_SYSTEM_GROUP`, erd.md → `SYS_SYSTEM`)의 앞선 예를 따른다. 화면 문구(허브 Revision 추가 대화상자, S5-E 저장)는 Vitest로 확인한다.
- 같은 종류의 열린 항목: S8 Input 라벨 200바이트 초과 500([docs/progress.md](docs/progress.md) → 보완이 필요한 오류). 함께 할지 사용자에게 묻는다.

### 3. `review_paths`에 불변식 진입점 추가 (하네스 설정, QUICK)

- **배경**: `harness/commands.json`의 `review_paths`는 규칙을 판정하는 파일(`status_engine.py`, `query_executor.py`, `link_sync.py`, `sync_*`, `versioning.py` 등)만 담는다. 그 규칙을 실제로 부르는 서비스는 빠져 있어서, P9zz(Registration 생성과 Default System 등록을 한 트랜잭션으로 묶음)가 `REVIEW REQUIRED`에 걸리지 않았다(사용자 지적 2026-11-16).
- **`services/` 전체를 넣지 않는 이유(검토 결과)**: 절반은 화면용 조회만 하고, 그중 일부는 화면 문구나 배치 때문에 자주 바뀐다(2026-10-01 이후 커밋 수: `hub.py` 10, `overview.py` 9). 전체를 넣으면 경고가 거의 매번 떠서 무시하게 된다. 기준은 "Registration 상태·값을 쓰거나, ADMIN SQL을 실행하거나, 배치로 도는가"다.
- **추가 제안** (`backend/app/services/` 아래):

  | 파일 | 이유 |
  |---|---|
  | `registrations.py` | 생성·값 저장·`recompute`, Link sync·Sync 요청의 진입점(6주 12커밋으로 잦지만 핵심) |
  | `defaults.py` | Default System 자동 등록(`registrations.create`) |
  | `embed.py` | Revision 추가 + Default 등록 + 저장을 한 트랜잭션으로(P9zz) |
  | `version_apply.py` | 일괄 적용, `recompute(VERSION_APPLY)` |
  | `ready_mail.py` | 상태 변경과 같은 트랜잭션의 메일 행 |
  | `runtime.py` | Query executor에 넘기는 바인드를 만든다(보안 경계) |
  | `health.py` | HEALTH 쿼리 실행·판정·메일 |
  | `alarms.py`, `job_runner.py` | 배치(`api/jobs.py`는 이미 목록에 있음) |

- **넣지 않음**: 조회만 하는 `hub.py`, `overview.py`, `heatmap.py`, `system_view.py`, `recommendations.py`, `registration_plans.py`, `predecessors.py`, `pivot_sql.py`. `copy_values.py`는 미리보기만 하고 적용은 values PATCH(`registrations.py`)로 간다. `sync_*`·`link_sync.py`·`versioning.py`는 이미 있다.
- **할 일**: 사용자에게 위 표로 확인을 받은 뒤 `harness/commands.json` → `review_paths`에 추가한다. `docs/harness.md:23`의 경로 설명에 "그 규칙을 부르는 서비스(생성·저장·일괄 적용·Default 등록·메일·바인드·배치)"를 한 줄 더한다. `python3 scripts/verify.py quick`(tooling 테스트 포함)으로 확인하고, `services/registrations.py`를 건드린 상태에서 `REVIEW REQUIRED`가 나오는지 본다. 기록은 [docs/progress/notes.md](docs/progress/notes.md).

## 검증

- 관련 `tests/db`: `test_registrations*_api.py`, `test_revisions_api.py`, `test_embed_api.py` (`uv --directory backend run pytest -c pyproject.toml -q tests/db/<파일>`, `make up` 필요).
- `python3 scripts/verify.py focused`. 화면 문구를 바꾸면 Vitest 해당 파일.
- E2E는 버그 수정이라 필수 아님. 화면 흐름을 바꾸면 `make e2e-stage S=p9zz`.

## 그 밖에 열려 있는 것

- 각 System 담당자에게 팝업 URL 형식·`userId` 규칙·우리 Project Code 전달([docs/progress.md](docs/progress.md) → 외부 전달). 사람이 할 일.
- 다른 origin iframe 안에서 앱이 뜨는지 실제 확인은 못 했다(임시 호스트 서버 재시작이 권한 검사에서 막힘). 회사 웹 서버의 `X-Frame-Options`는 이관 때 확인(ADR-0037).
