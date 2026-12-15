# P9zzs 진행 기록: 화면 구역 이름을 담당자 View와 외부 조회 API에

계획: [plan/P9zzs-input-group-name-for-owners.md](../plan/P9zzs-input-group-name-for-owners.md), 결정: [ADR-0047](../adr/0047-zone-name-for-owners.md).

## 한 것 (2026-12-15)

- 문서: spec(Input Group, 값 목록 SQL 열), erd(`INPUT_GROUP_NAME`), api(`groups`, `inputGroupName`, 예시), ADR-0047, ADR-0031 안내, 단계 등록.
- DB: `db/migrations/V032__input_group_name_in_view.sql`. `R_V_REG_VALUE` 끝에 `INPUT_GROUP_NAME`(공통 Section이면 `NVL(INPUT_GROUP, 'Common')`, Item Section이면 Section 이름, `IN_VERSION_YN='N'`이면 가장 최근 발행 버전, 빈 행 NULL).
- Backend: `app/engine/zones.py`(화면 `zonesOf`와 같은 구역 계산, 순수 함수), `app/services/ext.py`(`groups` 조립, 버전마다 정의 한 번 읽음, `/inputs`의 `inputGroupName`), `app/models/ext.py`, `app/engine/pivot_sql.py`(`longSql`에 열 추가, 정렬은 그대로). `make gen-api`.

## 검사

- 먼저 쓴 테스트의 실패 확인: View `ORA-00904: "INPUT_GROUP_NAME": invalid identifier`, 외부 API `KeyError: 'groups'`·`inputGroupName` 없음, `longSql` 열 없음.
- `tests/db/test_owner_views_db.py` 31 passed, `tests/db/test_ext_api.py` 77 passed, `tests/db/test_pivot_sql_api.py`+`tests/unit/test_pivot_sql.py` 21 passed, `tests/db/test_migrate_db.py` 8 passed, `tests/unit` 638 passed.
- `python3 scripts/verify.py focused`: PASS 12/12, `REVIEW REQUIRED`(V032).

## 독립 검토 반영 (2026-12-15)

- 치명적 결함 없음. 문서 불일치 1건: Item Section Input의 `IN_VERSION_YN='N'` 행은 그 행의 `SECTION_NAME`을 따른다로 erd·계획·ADR·V032 주석을 고쳤다(사용자 결정).
- `groups` 배정을 버전마다 만드는 조회표로 바꿨다(값마다 구역 전체를 훑지 않음).
- 보완 테스트: 목록 한 응답에 버전이 섞인 경우, View 마지막 버전에 Input Group 없음 → `Common`과 Draft 제외, Item Section 이름 변경과 빠진 Input 행, View와 API 구역 이름 교차 확인, Item Section 두 개의 배정(단위).
- `verify.py full`(조회표·보완 테스트 전 코드): PASS 18/18(backend 957, Vitest 1076, build). 그 뒤 `test_owner_views_db.py`·`test_ext_api.py`·`test_pivot_sql_api.py` 122 passed(교차 확인 테스트의 헬퍼 오류 1건을 고친 뒤), `verify.py focused` PASS 12/12.
- `verify.py full`(최종 코드, 2026-12-15): PASS 18/18. backend 단위 639 passed, `tests/db` 960 passed(14:20), Vitest 105 files / 1076 passed, `npm run build` 통과.

## 남은 것

- 단계 완료(2026-12-15): 사용자 확인, 상태 표 `완료`, `p9zzs-done` 태그. 화면 변경이 없어 E2E는 P9zzr처럼 생략했다.
- 회사 DB: V032를 손으로 적용한 뒤 Backend 배포.
