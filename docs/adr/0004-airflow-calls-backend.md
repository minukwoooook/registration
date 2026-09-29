# 배치는 Airflow가 Backend 내부 API를 호출

**결정**: 상태 재계산, Milestone 알람, Health Check, 이력 정리 작업은 Airflow DAG가 `POST /internal/jobs/*`를 호출해 실행한다. 업무 로직은 Backend에만 둔다.

**근거**: 실행 이력, 재시도, 모니터링은 Airflow에 맡기고, 로직이 두 곳으로 나뉘는 것은 피한다. 앱 안에 스케줄러를 두면 uvicorn worker가 여러 개일 때 작업이 중복 실행되어 잠금이 필요한데, 그 문제도 생기지 않는다.

## Considered Options

- **APScheduler(앱 안의 스케줄러)**: 기각.
- **DAG 안에 로직 구현**: 기각. 상태 판정 로직이 두 벌이 된다.
