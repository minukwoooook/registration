# P9zzu 진행 기록: PRA Date 30일 뒤 Project 자동 종료

계획: [plan/P9zzu-auto-close-projects.md](../plan/P9zzu-auto-close-projects.md)

## 한 일
- 2026-12-17: 결정 확인(새 job 분리, 조건 PRA + 1개월 · 모든 Registration DONE(DEACTIVATED는 막지 않음, 0건이면 닫음), 사람이 다시 연 Project는 다시 닫지 않음, PRA 비면 그대로, 배지 그대로). 계획 작성, 단계 등록.

- 2026-12-18: 문서(spec.md Project Status, architecture.md 배치 표, api.md 내부 job·PATCH, erd.md `AUTO_CLOSE_YN`, ADR-0049). 계획의 CHECK 제약은 뺐다(코드 값은 CHECK를 쓰지 않는다, db/CLAUDE.md).
- 2026-12-18: 구현(test-first).
  - Red: unit `ImportError: close_due`, tests/db 12건 실패(`404 Not Found`, `{'closed': 0}` 아님).
  - `V034`(`AUTO_CLOSE_YN CHAR(1) DEFAULT 'Y' NOT NULL`), `engine/project_rules.close_due`(PRA + 1개월, 달 끝), `repositories/projects`(후보 조회, 조건을 다시 건 UPDATE, `mark_reopened`), `services/project_close`, `POST /internal/jobs/close-projects`(`{closed}`), PATCH `CLOSED` → `ONGOING`이면 `AUTO_CLOSE_YN = 'N'`, `run-job.sh`, `make gen-api`, `db/company/007_auto_close_preview.sql`.
  - 검사: unit `test_project_rules.py` 24 통과, tests/db 새 파일 12 통과, 관련 tests/db(projects, recompute, alarms, ext, owner views, hub) 225 통과, `verify.py focused` 14/14.

- 2026-12-18: 단계 완료 검사. `verify.py full` 18/18 통과(backend unit 645, tests/db 982, Vitest 1078, build). `make e2e-smoke` 12/12 통과. 화면 변경이 없어 새 E2E와 화면 확인은 하지 않았다. 로컬 개발 DB(`REG`)에는 V033·V034를 적용하지 않아 `make job JOB=close-projects`는 돌리지 않았다.

- 2026-12-21: 독립 검토. 확인된 문제: 미리보기 SQL의 `ADD_MONTHS`가 달 마지막 날 PRA(2/28 → 3/31 등)에서 배치(3/28)보다 늦어 첫 실행 목록에서 빠질 수 있음; 조건을 다시 건 UPDATE를 지켜보는 테스트 없음; 계획의 테스트 위치·배포 실패 범위·되돌리기 순서 문구. 사용자 결정으로 기준을 **PRA + 30일**로 바꿨다(SQL `PRA_DATE + 30`과 Python이 같다).
  - 문서: spec.md ③, ADR-0049, plan(기준·테스트·배포 문구), implementation-plan·ADR 색인 제목.
  - Red: unit 4건(31일 달, 2월, 윤년, 연말), tests/db `test_a_pra_date_on_the_31st_closes_30_days_later`(`assert 1 == 0`, 3/1에 이미 닫힘), `test_the_company_preview_lists_what_the_job_would_close`(`date(2027, 3, 28)`: PRA 2/28 누락).
  - 구현: `close_due` = `today >= pra + 30일`, 007 SQL `p.PRA_DATE + 30 <= TRUNC(SYSDATE)`, 주석.
  - 새 테스트 `test_the_close_checks_the_conditions_again`(다시 열림, 미완료)은 UPDATE의 조건을 지우면 2건 실패함을 확인하고 되돌렸다.
  - 검사: unit `test_project_rules.py` 24 통과, tests/db close-projects 16, 관련(projects, recompute, alarms) 합계 115 통과, `verify.py full` 18/18 통과.
- 2026-12-21: 회사 DB `SYSDATE`는 KST(사용자 확인)라 007 주석을 고쳤다. Airflow 명세(`airflow-dag-spec.md`)에 `close-projects`를 넣었다(사용자 결정: `registry_recompute_status` DAG의 두 번째 task `recompute >> close_projects`, 이미 만든 DAG를 위해 맨 위에 변경 사항 절). architecture.md 배치 표, ADR-0049, plan, docs/README 색인도 맞췄다.
- 2026-12-21: 사용자 확인으로 완료(`p9zzu-done`).

## 남은 일
- 회사: V034 → 그날 `recompute-status` 뒤 미리보기 SQL 확인(필요하면 `AUTO_CLOSE_YN = 'N'`) → Backend → Airflow `registry_recompute_status`에 `close_projects` task 추가([airflow-dag-spec.md → 변경 사항](../airflow-dag-spec.md#변경-사항)).
