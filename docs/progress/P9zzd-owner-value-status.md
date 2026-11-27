# P9zzd 담당자 값 View에 상태 열 · 빈 행 — 진행 기록

계획: [plan/P9zzd-owner-value-status.md](../plan/P9zzd-owner-value-status.md)

## 한 일 (2026-11-27)
- 문서: erd.md §8(`V_REG_VALUE` 열 목록 끝에 `STATUS`, `MISSING_CNT`, 설명 한 줄, 조회 예시를 한 View 조건으로). 단계 등록: 계획 파일, implementation-plan.md, progress.md.
- `tests/db/test_owner_views_db.py` 먼저: 상태·누락 수 변화(INCOMPLETE 1 → IN_PROGRESS 0, `V_REG_SUMMARY`와 같음), 열 순서(기존 16개 + 끝 2개), 담당자 계정 조회. Red 확인: `KeyError: 'STATUS'`, 열 목록 "Right contains 2 more items, first extra item: 'STATUS'", 담당자 조회 `ORA-00904: "MISSING_CNT": invalid identifier`.
- `db/migrations/V026__owner_value_status.sql`: `V013` 정의에 `r.STATUS`, `r.MISSING_CNT`만 더해 다시 만듦(권한 유지). 로컬 DB에 `migrate.py apply --dev`로 적용.

## 확인
- `test_owner_views_db.py`·`test_pivot_sql.py`·`test_version_apply_api.py`·`test_registration_only_system_api.py`: 35 passed.
- `verify.py focused`: PASS(9/9), `REVIEW REQUIRED`(V026).
- `verify.py full`(열 추가까지): PASS(18/18), tests/db 755 passed, unit 519 passed, Vitest 104파일 1006 passed, build.

## 빈 행 (A안, 사용자 결정 2026-11-27)
- 문서 먼저: ADR-0015 갱신(빈 행, 격자형을 택하지 않은 이유), erd.md §8(행 단위, 빈 행 정의, `UPDATED_AT` 한계), 계획 결정 3, progress.md 열린 항목(저장된 SQL 점검, 담당자 공지).
- 코드에서 이 View를 읽는 곳 확인: PIVOT SQL(`SECTION_KEY` 조건 JOIN이라 빈 행이 붙지 않음), E2E p9 비교(값 있는 건), tests. 값을 비우면 `R_REG_VALUE` 행이 지워진다(`registrations.py`), 그래서 모두 비우면 빈 행이 다시 생긴다.
- 테스트 먼저: 값 없는 건(생김·없어짐·다시 생김), Input 없는 System, 삭제된 Item에만 값, 값 있는 건은 빈 행 없음. 담당자 조회 테스트와 `test_registration_only_system_api.py`의 `== []`는 새 정의로 기대값을 바꿈. Red: `not enough values to unpack (expected 1, got 0)`, `assert [] == ['EVT0', 'EVT1']`, "Right contains one more item: ('PSYS', None, None, 'IN_PROGRESS', 0)".
- `V026`에 `UNION ALL` 빈 행(조건은 첫 부분과 같은 '삭제된 Item 제외' 값 행이 없음). 로컬 DB에는 이미 적용된 `V026`이라 View DDL만 다시 실행(VALID).
- 관련 tests/db·unit(owner views, registration-only, pivot api, version apply, pivot unit) 44 passed. `verify.py focused` PASS(9/9), `REVIEW REQUIRED`(V026).

## 독립 리뷰 반영 (2026-11-27)
- 리뷰(test-reviewer): 빈 행 조건이 첫 부분과 맞물림(INNER JOIN 대상이 모두 NOT NULL·FK), UNION ALL 타입(둘 다 TIMESTAMP), SUMMARY와 같은 Registration 집합, PIVOT 무영향, 권한 유지를 확인. 리뷰어의 DB 테스트 실행은 진행 중이던 full과 같은 스키마를 초기화해 충돌(ORA-00001) → 그 full은 중단하고 다시 실행.
- 반영: 되돌리기 안내를 "`V013`의 `R_V_REG_VALUE` 문만"으로(V026 주석, 계획). erd.md에 버전에서 빠진 Input 값만 남은 건(빈 행 없음, `IN_VERSION_YN='Y'`로 거르면 안 보임) 한 줄. 테스트 3개(SUMMARY와 1:1·상태 일치, DEACTIVATED 빈 행, 버전에서 빠진 Input만 남은 건) — 지금 동작을 고정하는 회귀 테스트라 처음부터 통과.
- 관련 tests/db·unit 47 passed.
- 리뷰와 다른 판단: "마이그레이터로 처음 적용하는 경로 미검증"은 `tests/db`가 세션마다 `migrate.reset`으로 스키마를 만들므로 이미 검증됨. 마이그레이터에 체크섬이 없고 첫 판 V026은 로컬 DB에만 적용됐으며 그곳은 DDL을 다시 실행함.
- `verify.py full`(리뷰 반영 후): PASS(18/18), tests/db 762 passed, unit 519 passed, Vitest 104파일 1006 passed, build.
- 완료 기준 1(`make db-reset`)은 로컬 개발 데이터를 지우므로 돌리지 않았다. `tests/db`가 세션마다 같은 `migrate.reset --dev` 경로로 빈 스키마에 모든 마이그레이션·stub·seed를 적용한다.

- 전체 E2E(`make e2e`, 마이그레이션 변경이라 전체 회귀): 99 passed(16.8m), 실패·flaky 없음.

## 남은 일
- 회사 DB `V026` 적용 전 저장된 SQL 점검과 담당자 공지 → progress.md 열린 항목.
- 사용자 확인(2026-11-27) 후 완료.
