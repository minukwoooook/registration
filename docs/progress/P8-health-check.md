# P8. Health Check · 시스템 현황

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 317 · DB 통합 383 · Frontend 329), `make e2e`(P0~P7 45 + P8 3 = 48)가 통과했다. S6을 Playwright로 열어 캔버스 H3·H4와 배치를 비교했다.

**문서와 달라진 점** (사용자 결정, spec·api·erd·architecture·implementation-plan에 반영)
- D6 확정: 진행률은 `JOB_RUN`. 실행 중인 전체 체크가 있으면 그 `jobId`를 돌려주고, 30분 지난 RUNNING은 다음 실행 때 FAILED("중단됨"), 90일 보관(`purge-history`).
- 결과 판정: 0행은 OK("문제 없음"), 여러 행은 가장 나쁜 상태와 그 메시지들을 " / "로, 규약 밖 STATUS는 FAIL("체크 쿼리 실행 실패: 알 수 없는 STATUS …").
- 바인드: `:project_code`, `:revision`(PR만), 공통 Section 단일 값 `:in_<key>`(빈 값은 NULL). `:item_name`·Item Section `:in_*`는 저장할 때 422. Scope를 P로 바꿀 때 `:revision`을 쓰는 체크 쿼리가 있으면 409.
- 한 건 즉시 체크는 누구나, 결과·연속 횟수·메일이 배치와 같다. 대상이 아니면 409.
- S8 [테스트 실행]은 `POST /admin/queries/test`의 `sampleRegId`(HEALTH)로, 판정 `health`를 돌려주고 저장하지 않는다.
- API 추가: `GET /admin/systems/{id}/health-query`(`recent`·`items`·`samples`), PUT 본문 `{ sqlText | null, use }`, System 응답의 `healthCheck`, 히트맵의 `state` 필터와 `projectOptions`, 작업 응답 `{ checked }`·`{ healthHist, jobRuns }`.
- FAIL 메일: System Owner에게, 제목 `[상태 체크 오류] <Project>/<Revision> · <System>`, 본문에 메시지·연속 횟수·마지막 체크·입력 화면 링크.

**구현 메모**
- 판정·연속 횟수·칸 상태·우선순위는 `app/engine/health.py`(순수 함수), 쿼리 저장·체크 실행·이력·정리는 `services/health.py`, 히트맵은 `services/heatmap.py`, 작업 진행률은 `services/job_runner.py`(작업 전용 연결에서 단계마다 commit)다. 바인드 검사는 `draft_validator.health_bind_violations`(공통 Section Input과 같은 규칙).
- `run-all`은 FastAPI BackgroundTasks로 돈다. 시작 행을 먼저 commit해야 작업 연결이 본다. `JOB_RUN` 시작은 `LOCK TABLE`로 직렬화한다.
- 시각은 서버 벽시계(`CAST(SYSTIMESTAMP AS TIMESTAMP)`)로 비교한다. TIMESTAMP와 SYSTIMESTAMP를 바로 비교하면 세션 시간대 때문에 9시간 어긋난다.
- 체크 전인 지원 중 Registration은 히트맵에서 정상으로 보인다. 쿼리를 끄면 이전 결과가 있어도 "체크 없음"이다.
- Frontend: S6 `features/health`(HealthPage·HeatTable·CellDrawer, 필터는 URL), S8 `HealthTab`, 공용 `HealthBadge`·`HeatSquare`·`heatText`, `QueryEditor`의 `samples`(샘플 등록 선택). 히트맵 머리에 P/PR 그룹 라벨이 있다.
- E2E의 타임아웃 시나리오는 끝나면 그 System의 체크를 끈다(이후 `health-check` 실행이 5초씩 걸리지 않게).

**남은 일**
- 히트맵 열 머리 → S12는 P9라 아직 링크가 없다(툴팁만).
- `recompute-status`는 P9.

**다음 단계 전에 정할 것**: 없음(D1~D10 모두 확정).
