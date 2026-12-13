# P9zzr. Project Status를 담당자 View와 외부 조회 API에 함께

계획: [plan/P9zzr-project-status-everywhere.md](../plan/P9zzr-project-status-everywhere.md)

## 한 일
- 2026-12-11: 사용자 요청(Project 정보를 주는 API·View에 Project Status도). 결정(View 3개 + 외부 API 3곳, 이름은 View `PROJECT_STATUS`·Registration 한 건 `projectStatus`·`project` 블록 `status`). 계획, [erd.md](../erd.md#8-system-담당자-제공-view), [api.md](../api.md#외부-조회), progress 미결 사항(회사 DB `V031`) 작성.
- 테스트 먼저: `tests/db/test_owner_views_db.py`(열 목록 3건을 끝에 한 열 붙는 것으로 수정, 새 2건), `tests/db/test_ext_api.py`(정확한 dict 비교 2건에 필드 추가, 새 1건). Red: `Right contains one more item: 'PROJECT_STATUS'`, `ORA-00904: "PROJECT_STATUS": invalid identifier`, `KeyError: 'projectStatus'`.
- 구현: `db/migrations/V031__project_status_in_views.sql`(V030의 세 View에 `p.STATUS AS PROJECT_STATUS`를 맨 끝에, `V_REG_VALUE`는 두 갈래 모두), `app/repositories/ext.py`(`SummaryRow.project_status`), `app/models/ext.py`(`ExtProjectStatus`, `ExtRegistration.project_status`, `ExtProjectRef.status`), `app/services/ext.py`, `tests/unit/test_ext_grouping.py`(`SummaryRow` 위치 인자), `make gen-api`.

## 확인
- `tests/unit/test_ext_grouping.py`, `tests/db/test_owner_views_db.py`, `tests/db/test_ext_api.py` 105 passed.
- `tests/db/test_pivot_sql_api.py`, `tests/db/test_migrate_db.py` 18 passed.
- `make db-reset` 두 번 모두 성공. `make gen-api`, `verify.py focused` PASS(12/12, `REVIEW REQUIRED`: migration).
- 독립 검토(`harness/prompts/test-reviewer.md`): 결함 없음(V031은 V030과 `PROJECT_STATUS` 네 줄만 다름, SELECT↔`SummaryRow` 순서 일치, 문서 일치, 115 passed). 보완: Project 두 개를 한 번에 닫던 View 테스트를 PRJ1만 닫고 PRJ2는 ONGOING인지 본 뒤 PRJ2를 닫도록 나눔(2 passed, `verify.py quick` PASS 9/9). 메모(변경 없음): Project 종료는 `UPDATED_AT`을 움직이지 않으므로 `updatedSince` 증분 조회는 `projectStatus` 변경을 다음 전체 조회 때 봄.
- 2026-12-11 사용자 결정: Project 편집(종료 포함)도 `updatedAt`을 움직인다(`R_PROJECT.UPDATED_AT`, 어떤 편집이든). 계획 결정 4·기준 5, [erd.md](../erd.md#8-system-담당자-제공-view), [api.md](../api.md#외부-조회) 먼저 고침. V031은 회사 DB 적용 전이라 V031의 `GREATEST`에 `p.UPDATED_AT` 추가. 테스트 먼저 `test_closing_a_project_brings_only_its_registrations_into_updated_since`. Red: `AssertionError: assert [] == [('EVT0', 'CL...1', 'CLOSED')]`. `make db-reset` 후 ext·owner views·grouping·pivot·migrate 124 passed, registration_only·pivot unit 통과, `verify.py focused` PASS 9/9.
- `verify.py full`(커밋 `8470ae2`, P9zzq·P9zzr 함께): PASS 18/18 (backend unit 607, tests/db 943, Vitest 1076, build).
- E2E: 화면 변경이 없어 생략(P9zzo·P9zzp와 같음).
- 완료(사용자 확인, 2026-12-14). 회사 DB `V031`은 운영에 적용됨([notes.md](notes.md) 「회사 운영 환경 적용 확인」).
