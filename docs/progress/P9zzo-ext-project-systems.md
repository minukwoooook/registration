# P9zzo. 외부 조회 API: Project에 등록된 System 목록

계획: [plan/P9zzo-ext-project-systems.md](../plan/P9zzo-ext-project-systems.md)

## 한 일
- 2026-12-09: 사용자 요청(Project Code나 PLM Code로 등록된 System 목록). 결정(단건 확인과 같은 Project 키, 기본 모든 상태 + `status` 필터, System별로 묶고 그 아래 Registration, 입력 값 없음). 계획, [api.md](../api.md#외부-조회), [ADR-0041](../adr/0041-external-read-api-shared-token.md)(API 목록에 한 줄) 작성.
- 테스트 먼저(`tests/db/test_ext_api.py` 10건). Red: 라우트 없음 `assert 404 == 401`·`assert 404 == 200`, `AttributeError: module 'app.services.ext' has no attribute 'project_systems'`.
- 구현: `app/models/ext.py`(`ExtProjectRef`, `ExtSystemRegistration`, `ExtProjectSystem`, `ExtProjectSystems`), `app/repositories/ext.py`(`project_registrations`: `R_V_REG_SUMMARY`를 `PROJECT_ID`로, System 이름·Scope는 `R_SYS_SYSTEM`), `app/services/ext.py`(`project_systems`, Project 판정은 `project_ref.resolve`), `app/api/ext.py`(`projects_router`의 `/systems`), `make gen-api`.
- 테스트 기대값 정정: 필수 Input이 없는 P System(APSYS)은 등록하면 `IN_PROGRESS`다(처음 테스트는 `INCOMPLETE`로 잘못 가정). 상태 필터 테스트도 그에 맞춰 `DEACTIVATED`+`INCOMPLETE`, `IN_PROGRESS`로 확인한다.
- 독립 검토([test-reviewer](../../harness/prompts/test-reviewer.md)): 결함 없음. 키 없이 닿는 경로 없음(router 단위 키 검사가 query 검증보다 먼저), `/ext/projects`·`/ext/systems/{system_code}`와 충돌 없음, `SYSTEM_CODE` 유일이라 조인 중복 없음, `SET TRANSACTION READ ONLY`가 첫 SQL. 후속:
  - 테스트 보강: `status` 없이 4개 상태가 모두 나오는지(INCOMPLETE·DONE 포함), 저장된 `SUPPORT_START`·`SUPPORT_END`가 고정 날짜로 나오는지, 404의 `field`(`plmCode`·`projectId`·`projectCode`), 키 없이 틀린 `status`는 400이 아니라 401.
  - 바꾸지 않음(기록만): 사용 중지된 System의 Registration도 포함한다(`/ext/systems`와 같은 기준, `inUse`는 이 응답에 없음). 사용자 확인(2026-12-09): System이 사용 중지돼도 그 Project에서 지원 중이면 따로 표시할 필요 없음. 나중에 `/ext/projects/{x}` 경로를 더하면 `/systems`보다 뒤에 선언해야 한다. View가 Registration마다 서브쿼리 2개를 쓰지만 Project 하나 범위라 그대로 둔다.

## 확인
- `tests/db/test_ext_api.py` 62 passed(새 10건 포함), ruff 통과.
- `make gen-api`, `verify.py focused` PASS(9/9).
- 검토 후속 뒤 `tests/db/test_ext_api.py` 64 passed, ruff 통과.
- 커밋 `82cde9a` push 뒤 `verify.py full` PASS(18/18: tests/unit 607, tests/db 927, Vitest 1076, build).
- E2E는 실행하지 않았다(화면 변경 없음, P9zzk·P9zzl과 같음).

## 남은 일
- 없음. 사용자 확인(2026-12-09: full 통과 후 완료 처리, URL은 `/ext/projects/systems` 유지) 후 완료 처리, `p9zzo-done` 태그.
