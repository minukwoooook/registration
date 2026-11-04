# 응답 전에 커밋하고, 커밋 뒤의 작업은 연결에 등록한다

**배경**: 요청 트랜잭션은 yield 의존성 `get_conn`이 커밋한다. FastAPI 0.141.1에서 yield 의존성의 기본 scope(`request`)는 응답을 보낸 뒤에 종료 코드를 실행하므로, 커밋이 실패해도 호출자는 이미 2xx를 받는다(P9zo 설계 리뷰에서 재현, 2026-11-04). Backend API는 이 Web이 아닌 다른 시스템도 호출할 수 있으므로 2xx가 곧 커밋이어야 한다. 또 P9zo의 Sync는 "커밋에 성공하면 실행기에 넘긴다"가 필요한데, 그 일을 `request.state`에 묶으면 Request를 모르는 서비스 계층과 HTTP가 아닌 진입점(job runner 등)에서 빠진다.

**결정**:
- 모든 `get_conn`은 `scope="function"`이다. 엔드포인트 함수가 끝나면 응답을 만들기 전에 커밋하고, 커밋이 실패하면 오류로 응답한다. 이를 모든 라우트에 대해 테스트로 검사한다.
- 트랜잭션 경계는 `unit_of_work(pool)` 한 곳이다. `get_conn`과 job runner가 이를 쓴다. 커밋 뒤에 할 일은 `after_commit(conn, fn)`으로 그 연결에 등록하며, 커밋에 성공했을 때만 등록 순서대로 실행되고 롤백되면 버려진다. `unit_of_work` 밖의 연결에 등록하면 오류다.
- 커밋 후 작업은 실패해도 응답을 바꾸지 않는다. 그래서 놓쳐도 회복할 경로가 있는 일(힌트, 깨우기)만 맡긴다. 반드시 일어나야 하는 일은 같은 트랜잭션의 테이블 행(outbox)으로 남긴다.

## Considered Options

- **기본 scope 유지, 커밋 후 작업을 `request.state`에 모으기**: 기각. 2xx 뒤 커밋 실패가 그대로 남고, 서비스가 Request에 의존하거나 HTTP 밖 경로에서 작업이 빠진다.
- **서비스 시그니처를 `conn` 대신 Unit of Work 객체로 바꾸기**: 기각. 서비스 전부를 고쳐야 하는데 얻는 것은 `after_commit` 하나다. 연결로 Unit of Work를 찾는다.
- **contextvar로 현재 트랜잭션 전달**: 기각. sync 엔드포인트와 의존성이 스레드 풀에서 돌아 문맥 전파가 보장되지 않고, 숨은 상태라 찾기 어렵다.

## Consequences

- 응답은 커밋 시간만큼 늦어진다(보통 수 ms).
- `BackgroundTasks`는 커밋 뒤에 돈다. 요청 중간에 커밋해 background 작업에 행을 보이던 코드(`POST /health/run-all`)는 그 커밋이 필요 없다.
- 새 엔드포인트가 기본 scope로 `get_conn`을 쓰면 테스트가 실패한다.
- [ADR-0033](0033-sync-query-writes-to-system-db.md)의 Sync worker 넘기기는 `after_commit`으로 한다.
