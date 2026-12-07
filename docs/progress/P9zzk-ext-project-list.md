# P9zzk. 외부 조회 API: Project 목록

계획: [plan/P9zzk-ext-project-list.md](../plan/P9zzk-ext-project-list.md)

## 한 일
- 2026-12-07: 사용자 결정(PLM 연결 여부는 저장된 SOURCE 기준, PRA Date·Revision 목록·Product Type 이름 포함, 증분 조회 없음, System별 Project·값은 기존 `/registrations` 사용). 계획, [api.md](../api.md#외부-조회), [ADR-0041](../adr/0041-external-read-api-shared-token.md)(API 목록에 한 줄) 작성.
- 테스트 먼저(`tests/db/test_ext_api.py` 7건). Red: 라우트 없음 `assert 404 == 401`·`assert 404 == 200`, `AttributeError: module 'app.services.ext' has no attribute 'projects'`.
- 구현: `app/repositories/ext.py`(`projects`: `R_PROJECT` + `PRODUCT_TYPE` LEFT JOIN, `revision_names`), `app/models/ext.py`(`ExtProject`, `ExtProjectList`), `app/services/ext.py`(`projects`, 읽기 전용 트랜잭션), `app/api/ext.py`(`projects_router`, 같은 `require_key`), `app/main.py`, `make gen-api`.
- 독립 검토([test-reviewer](../../harness/prompts/test-reviewer.md)): 결함 없음. 키 없이 닿는 경로 없음(끝 `/`는 307로 키 검사 경로로, HEAD·OPTIONS·POST는 405), Literal 타입은 쓰기 경로의 enum과 같음, Revision 순서·시각 형식은 허브·기존 ext와 같음. 후속:
  - 테스트 보강: `updatedAt`을 SQL 대신 실제 API로 확인(Revision 추가·Team·Alias 변경에는 그대로, `PATCH /projects/{id}`에는 바뀜), 같은 `SORT_ORDER`의 Revision은 `REVISION_ID` 순. 둘 다 지금 동작을 고정하는 테스트라 바로 통과.
  - 회사 `PRODUCT_TYPE` 코드 유일성 확인을 P10 열린 항목으로 넘김(추정 위험, 로컬은 PK).
  - 바꾸지 않음: 스냅샷 테스트는 `SET TRANSACTION READ ONLY`가 첫 쿼리보다 먼저인지는 증명하지 못한다(기존 registrations 테스트와 같은 한계, 코드 순서는 맞음).

## 확인
- `tests/db/test_ext_api.py` 33 passed(새 7건 포함).
- 검토 후속 뒤 `tests/db/test_ext_api.py` 34 passed.
- `verify.py focused` PASS(9/9). 처음 실행은 테스트 한 줄 E501로 FAIL, 줄을 나눈 뒤 통과.

- 검토 후속 뒤 `verify.py full` PASS(18/18: tests/unit 590, tests/db 857, Vitest 1057, build).
- E2E는 실행하지 않았다(사용자 결정 2026-12-07: 화면 변경 없음).

## 남은 일
- 없음. 사용자 확인(2026-12-07) 후 완료 처리, `p9zzk-done` 태그. 회사 `PRODUCT_TYPE` 코드 유일성 확인은 P10 열린 항목으로 넘겼다.
