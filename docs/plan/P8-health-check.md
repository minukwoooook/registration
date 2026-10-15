# P8. Health Check · 시스템 현황

**목표**: 지원 중인 Registration의 실제 상태를 주기적으로 확인하고 히트맵으로 보여준다.

**DB** (`V010`)
- `HEALTH_LATEST`, `HEALTH_HIST`, `JOB_RUN`(D6), 코드 그룹 `JOB_TYPE`·`JOB_STATUS`.

**Backend**
- `PUT /admin/systems/{id}/health-query`(`:user_id` 금지), `HEALTH_USE_YN`.
- **`health-check` 작업**: 대상(IN_PROGRESS + 쿼리 있음 + 사용), 연속 FAIL 횟수, 정확히 2가 될 때만 Owner에게 메일, OK·WARN이면 0, 쿼리 실행 오류는 FAIL + "체크 쿼리 실행 실패: …".
- `POST /health/{regId}/run`(동기), `POST /health/run-all`(202 + `jobId`), `GET /jobs/{jobId}`(job runner).
- `GET /health/heatmap`(칸 우선순위, Project·Revision 보기, 쓰지 않는 열 숨김, 상태별 건수), `GET /health/{regId}/history`, `purge-history` 작업(`HEALTH_HIST`·`JOB_RUN` 90일).

**Frontend**
- S8 상태 체크 탭(사용 여부, 쿼리 편집기, 샘플 등록으로 테스트, 최근 결과).
- S6 히트맵: 상태별 건수 카드(필터), 범례, 보기 전환, 필터, 고정 Project 열과 가로 스크롤, 칸 툴팁(Revision별 결과, 연속 횟수, 시각), 칸·행·열 머리 이동, [지금 체크]와 진행률.

**통합 테스트**
- 특정 Registration에 FAIL을 반환하는 쿼리를 걸고 작업을 두 번 실행하면 Owner 메일이 1건, 세 번째에는 추가되지 않는다. OK가 한 번 나오면 연속 횟수가 0이 된다.
- 쿼리가 타임아웃이면 FAIL과 "체크 쿼리 실행 실패"가 기록된다.
- 히트맵에서 PR System 칸은 Revision 중 가장 우선순위가 높은 상태를 보이고, 쿼리 없는 System은 초록("체크 없음")이다.
- [지금 체크]를 누르면 진행률이 올라가고 끝나면 히트맵이 갱신된다.

---
