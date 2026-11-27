# P9zzd. 담당자 값 View에 상태 열 · 빈 행

**목표**: System 담당자가 `V_REG_VALUE` 하나만으로 등록 완료(IN_PROGRESS) 건의 값을 고를 수 있게, 그 View 끝에 `STATUS`와 `MISSING_CNT` 열을 더한다(사용자 요청, 2026-11-27). 지금은 상태를 보려면 `V_REG_SUMMARY`와 묶어야 한다. 보이는 값이 없는 Registration(Input이 없는 System 포함)도 빈 행 1개로 나오게 해, 담당자가 System에 상관없이 같은 조건으로 조회하게 한다. 세로형 View 두 개라는 결정은 그대로이고 행 단위만 넓힌다([ADR-0015](../adr/0015-long-format-owner-views.md) 갱신).

**결정(사용자 확인 2026-11-27)**
1. 새 View를 만들지 않고 기존 View에 열을 더한다. View가 상태로 행을 거르지는 않는다. 고르는 조건은 담당자 SQL에 둔다.
2. 열은 `UPDATED_AT` 뒤, 맨 끝에 `STATUS`, `MISSING_CNT` 순서로 붙인다. 기존 열의 이름·순서는 그대로다.
3. 빈 행(A안): 보이는 값 행이 없는 Registration마다 1행. `UPDATED_AT` = Registration 생성 시각, `IN_VERSION_YN` = `Y`, Section·Item·Input·값 열은 NULL. 격자형(B안)은 택하지 않는다. 정의는 [erd.md](../erd.md#8-system-담당자-제공-view).

**범위**: 마이그레이션 `V026`(`CREATE OR REPLACE VIEW R_V_REG_VALUE`, 권한 유지), `docs/erd.md` §8, ADR-0015, `tests/db/test_owner_views_db.py`, `tests/db/test_registration_only_system_api.py`. 백엔드 코드, PIVOT SQL, 화면, 권한 템플릿은 바뀌지 않는다.

**완료 기준**
- `R_V_REG_VALUE`의 각 행에 그 Registration의 `STATUS`, `MISSING_CNT`가 나오고 `V_REG_SUMMARY`의 값과 같다.
- 필수 값이 비면 INCOMPLETE와 누락 수, 채우면 IN_PROGRESS와 0으로 따라 바뀐다.
- 열 순서: 기존 16개 열이 그대로이고 그 뒤에 `STATUS`, `MISSING_CNT`.
- 담당자 계정(`REG_OWNER`)이 새 열을 조회할 수 있다(재생성 뒤에도 권한 유지).
- 빈 행: Input이 없는 System, 값이 아직 없는 건, 값이 모두 삭제된 Item에만 있던 건은 각각 1행(정의대로 채운 열과 NULL 열). 값을 저장하면 빈 행이 없어지고, 모두 비우면 다시 생긴다. 값이 있는 Registration에는 빈 행이 없다.
- PIVOT SQL 결과는 그대로다(값이 없는 Registration은 빈 칸 1행, 빈 행이 붙어 행이 늘지 않음).
- 기존 View·PIVOT 테스트가 그대로 통과한다. 단, Input이 없는 System을 `V_REG_VALUE`에서 `[]`로 단언하던 테스트와 담당자 조회 테스트는 새 정의에 맞춰 기대값을 바꾼다.

**테스트 (먼저 쓴다)**: `tests/db/test_owner_views_db.py`에 위 기준(상태·누락 수 변화, 열 순서, 담당자 조회, 빈 행 세 경우와 생김·없어짐, 빈 행이 있을 때 PIVOT 결과).

**위험·배포**
- 담당자 SQL이 `INSERT INTO … SELECT * FROM R_V_REG_VALUE`처럼 열 개수에 기대면 열 추가로 깨진다. 회사 적용 전에 담당자에게 공지하고 그런 SQL이 있는지 묻는다.
- 빈 행으로 행 수가 바뀐다: Registration별 `COUNT(*)`, `GROUP BY INPUT_KEY`의 NULL 그룹, `VALUE_TEXT IS NULL` 조건, 행 단위 동기화(첫 값 저장 때 빈 행이 없어짐)를 공지한다. DB에 저장된 SQL(ADMIN Query·Health Check·Sync Query)에서 이 View를 쓰는 것이 있는지 적용 전에 점검한다.
- 배포 순서 제약 없음(백엔드는 이 View를 읽지 않는다). 되돌리기는 `V013`의 `R_V_REG_VALUE` 문만 실행한다. 파일 전체를 실행하면 `R_V_REG_SUMMARY`가 V018 이전 정의(MTO_DATE)로 돌아간다.

**검증**: 관련 `tests/db`(`test_owner_views_db.py`, `test_pivot_sql`), `verify.py focused`, 단계 완료 때 `verify.py full`. 화면 변화가 없어 E2E 추가는 없다(단계 완료 기준의 E2E는 따른다).
