# P9zzu. PRA Date 30일 뒤 Project 자동 종료 (`close-projects` 배치)

**목표**: PRA Date가 지난 Project를 사람이 하나씩 닫지 않아도 되게 한다. 조건을 채운 Project를 매일 배치가 Closed로 바꾼다. 사람이 다시 연 Project는 배치가 다시 닫지 않는다(사용자 요청, 2026-12-17).

**결정(사용자 확인 2026-12-17)**
1. 새 job `POST /internal/jobs/close-projects`. 응답은 `{"closed": N}`(이번 실행에서 Closed로 바꾼 Project 수). 판정과 변경은 Backend가 하고 Airflow는 호출만 한다([ADR-0004](../adr/0004-airflow-calls-backend.md)).
2. 자동 종료 조건(모두 만족):
   - Project Status가 `ONGOING`이다.
   - PRA Date가 있다(비어 있으면 그대로 둔다).
   - 오늘(KST, `clock.today()`) ≥ PRA Date + 30일. 예: PRA 2025-09-01 → 2025-10-01부터, 2026-01-31 → 2026-03-02부터 대상. (처음엔 + 1개월이었으나 독립 검토에서 Oracle `ADD_MONTHS`의 달 끝 처리가 달라 미리보기 SQL이 배치보다 적게 보이는 문제가 나와, 2026-12-21 사용자 결정으로 30일로 바꿨다.)
   - 그 Project의 모든 Registration(Project 공통·Revision별 전부)이 `DONE` 또는 `DEACTIVATED`다. `DEACTIVATED`는 막지 않는다. Registration이 하나도 없으면 날짜 조건만으로 닫는다.
   - 사람이 다시 연 Project가 아니다(아래 3).
3. 사람이 [Mark as ongoing]으로 `CLOSED` → `ONGOING`으로 바꾸면, 배치는 그 Project를 다시 닫지 않는다. 사람이 다시 닫는 것은 언제든 된다. 다시 연 표시는 지우지 않는다.
4. 자동 종료의 효과는 사람이 닫은 것과 같다(알람·추천 중지, S1 기본 필터에서 빠짐, 담당자 View `PROJECT_STATUS`, 외부 API `projectStatus`). Registration Status와 Health Check에는 영향이 없다.
5. S2 "Close this Project?" 배지는 지금 그대로(PRA Date가 지나면) 보인다.

**범위**
- DB: `migrations/V034__project_auto_close.sql`. `R_PROJECT.AUTO_CLOSE_YN CHAR(1) DEFAULT 'Y' NOT NULL`(다른 `_YN` 열처럼 CHECK 없음, [db/CLAUDE.md](../../db/CLAUDE.md)). 기존 행은 모두 `'Y'`.
- `db/company/007_auto_close_preview.sql`(회사 DB에서 손으로 실행): 첫 실행 때 닫힐 Project 목록. 배포 전에 사용자가 확인하고, 닫히면 안 되는 Project는 `AUTO_CLOSE_YN = 'N'`으로 둔다(지금까지 다시 연 기록이 없으므로).
- Backend:
  - `app/engine/`: `close_due(pra_date, today)`(PRA + 30일 ≤ 오늘)와 순수 판정 함수. Python 3.10, 새 의존성 없음.
  - `app/repositories/projects.py`: 후보 조회(`ONGOING`, `AUTO_CLOSE_YN = 'Y'`, PRA 있음, `DONE`·`DEACTIVATED`가 아닌 Registration이 없음)와 조건을 다시 건 UPDATE(`STATUS = 'CLOSED'`, `UPDATED_BY = 'SYSTEM'`). 날짜는 바인드로 넘기지 않고 후보마다 `close_due`로 판정한 뒤, UPDATE의 WHERE에 상태·표시·Registration 조건을 다시 넣어 그 사이의 변경을 이긴다.
  - `app/services/`: `close_projects(conn) -> int`.
  - `app/api/jobs.py`: `close-projects`(`_logged`로 시작·끝·건수 로그). 닫은 Project ID를 로그에 남긴다.
  - `app/api/projects.py` PATCH: `status`가 `CLOSED` → `ONGOING`이면 `AUTO_CLOSE_YN = 'N'`.
  - `scripts/run-job.sh` 사용법에 `close-projects`. `make gen-api`(내부 job도 `schema.d.ts`에 있다).
- 문서: [spec.md](../spec.md) Project Status 규칙(수동 전환 → 자동 종료 조건과 다시 열기), [architecture.md](../architecture.md) 배치 표(6종, 주기), [api.md](../api.md) 내부 job, [erd.md](../erd.md) `PROJECT.AUTO_CLOSE_YN`, ADR-0049(자동 종료와 다시 연 Project 제외).
- 바뀌지 않는 것: `recompute-status`, Registration Status 판정, 화면(배지·메뉴), 담당자 View 열, 외부 API 모양.

**Airflow(회사, 사용자 작업)**: `recompute-status`(00:10) **뒤에** 실행한다. 이 job은 저장된 Registration Status를 읽으므로, 그날 DONE이 된 건이 반영된 뒤 돌아야 같은 날 닫힌다. 기존 `registry_recompute_status` DAG에 두 번째 task로 붙인다(`recompute >> close_projects`, 사용자 결정 2026-12-21). 명세: [airflow-dag-spec.md](../airflow-dag-spec.md#close-projects).

**완료 기준**
1. 조건을 모두 채운 Project가 `close-projects` 한 번에 `CLOSED`가 되고 응답 `closed`에 세어진다. `UPDATED_BY = 'SYSTEM'`.
2. 날짜 경계: PRA 2025-09-01이면 2025-09-30에는 닫히지 않고 2025-10-01에 닫힌다. PRA 2026-01-31이면 2026-03-01에는 닫히지 않고 2026-03-02에 닫힌다.
3. `IN_PROGRESS`나 `INCOMPLETE` Registration이 하나라도 있으면(Project 공통·Revision별 어느 쪽이든) 닫히지 않는다. `DEACTIVATED`만 남은 경우는 닫힌다. Registration이 없으면 닫힌다.
4. PRA Date가 비어 있으면 닫히지 않는다.
5. 사람이 PATCH로 `CLOSED` → `ONGOING`으로 바꾼 Project는 조건을 채워도 닫히지 않는다. 사람이 다시 닫으면 `CLOSED`가 된다.
6. 이미 `CLOSED`인 Project는 세지 않는다. 같은 날 두 번 실행하면 두 번째는 0이다.
7. 토큰 없이 부르면 401.
8. 자동으로 닫힌 Project에는 알람 메일과 추천이 나가지 않는다(사람이 닫은 것과 같음).
9. 기존 테스트가 통과한다.

**테스트 (먼저 쓴다)**
- `tests/unit`: `close_due` 날짜 경계(전날·당일, 31일 달, 2월, 윤년, 12월 → 1월).
- `tests/db/test_close_projects_job.py`(새 파일): 기준 1~7(DB를 거친 9/1·1/31 경계 포함), 후보를 읽은 뒤 다시 열리거나 미완료가 생기면 UPDATE가 닫지 않는지, 미리보기 SQL(`db/company/007`)이 `close_due`와 같은 Project를 고르는지. 날짜는 `clock.set_fixed`로 고정. 기준 8은 같은 `STATUS = 'CLOSED'`를 쓰므로 `test_alarms_api.py`의 종료 Project 알람 테스트가 덮는다.
- 다시 연 Project의 표시(기준 5의 앞 절반)는 PATCH로 다시 연 뒤 job을 돌리는 `test_close_projects_job.py`에서 함께 본다.
- E2E: 화면 변경이 없어 새 시나리오는 두지 않는다. 단계 완료 때 `make e2e-smoke`.

**위험과 배포 순서**
- **첫 실행에 한꺼번에 닫힌다.** 다시 연 기록이 지금까지 없으므로, 예전에 사람이 일부러 다시 연 Project도 조건을 채우면 닫힌다. 배포 전에 회사 DB에서 미리보기 SQL로 목록을 확인하고, 닫히면 안 되는 것은 `AUTO_CLOSE_YN = 'N'`으로 둔다.
- 순서: V034 적용 → Backend 배포 → Airflow DAG(또는 task) 추가. Backend만 먼저 배포하면 `AUTO_CLOSE_YN`이 없어 job과 다시 여는 PATCH(`CLOSED` → `ONGOING`)가 ORA-00904로 실패한다(다른 PATCH는 이 열을 쓰지 않는다).
- 동시성: 닫는 UPDATE와 같은 순간에 커밋되지 않은 새 Registration이 있으면 Project가 닫힐 수 있다. 종료는 표시·필터용이고 사람이 다시 열 수 있으므로 받아들인다.
- 되돌리기: Airflow task를 끈다. 닫힌 Project는 필요하면 사람이 다시 연다(그러면 `AUTO_CLOSE_YN = 'N'`이 된다). 열은 남겨 두어도 이전 Backend에 영향이 없다(기본값 있음). 지우려면 이전 Backend로 먼저 되돌린 **뒤에** `ALTER TABLE R_PROJECT DROP COLUMN AUTO_CLOSE_YN`과 `DELETE FROM R_SCHEMA_VERSION WHERE VERSION = 'V034'`.

**검증**: 위 테스트, `verify.py focused` + 관련 `tests/db`, `make job JOB=close-projects`로 로컬 호출, 단계 완료 때 `verify.py full`과 `make e2e-smoke`.
