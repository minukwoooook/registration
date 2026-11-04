# P9zp. 트랜잭션 경계: 응답 전 커밋 · 커밋 후 작업

**진행 순서**: [P9zn](P9zn-add-and-registered-wording.md) 다음, [P9zo](P9zo-sync-query.md) 앞에 진행한다(사용자 결정 2026-11-04). P9zo는 이 단계가 `완료`된 뒤 이어서 한다.

**이 단계 세션의 작업 순서**
1. 설계 문서를 고치고 [ADR-0034](../adr/0034-commit-before-response-and-after-commit.md)를 추가한다: [architecture.md](../architecture.md) → Backend 모듈, [api.md](../api.md) → 규약, [backend/CLAUDE.md](../../backend/CLAUDE.md).
2. 아래 "만드는 순서"를 TDD로 진행한다. 끝낸 항목은 진행 기록에 바로 적는다.
3. 전체 테스트(`make test`, `make lint`) → 결과 보고 → 사용자 확인 → 커밋, `p9zp-done` 태그, progress.md `완료`.

진행 기록: [progress/P9zp-transaction-boundary.md](../progress/P9zp-transaction-boundary.md)

**목표**: 다른 시스템이 Backend API를 호출해도 다음 두 가지가 지켜지게 한다.
- 2xx 응답은 **커밋이 끝난 뒤에만** 나간다. 커밋이 실패하면 호출자는 오류 응답을 받는다.
- 커밋 뒤에 할 일(P9zo의 Sync 실행기에 넘기기 등)을 HTTP 요청과 관계없이 등록할 수 있다. 커밋에 성공했을 때만 실행되고, 롤백되면 버린다.

**근거** (P9zo 설계 리뷰, 2026-11-04):
- 지금은 `get_conn`이 응답을 보낸 **뒤에** 커밋한다. FastAPI 0.141.1에서 yield 의존성의 기본 scope가 `request`이기 때문이다. 커밋 단계에서 예외를 내는 재현에서 기본 scope는 200(순서: handler → 응답 → commit), `scope="function"`은 500(handler → commit)이었다. 그래서 커밋이 실패해도 호출자는 성공으로 알고, 응답 직후 다시 조회하면 커밋 전 상태를 읽을 수도 있다.
- P9zo 계획은 실행기에 넘길 대기 행 ID를 `request.state`에 모으려 했다. 대기 행을 넣는 `recompute(conn, …)`는 Request를 모르고, `get_conn`을 거치지 않는 진입점(job runner, 앞으로 생길 연동 경로)에서는 넘기기가 조용히 빠진다.

## 범위

**응답 전 커밋**
- 모든 `Depends(get_conn)`을 `Depends(get_conn, scope="function")`로 바꾼다(auth adapter 포함). 엔드포인트 함수가 끝나면 응답을 만들기 전에 커밋하고, 실패하면 롤백한 뒤 그 오류로 응답한다.
- 같은 요청 안의 `get_conn`은 연결 하나다. 엔드포인트와 auth adapter가 같은 연결을 받는지 확인한다.
- 새 엔드포인트가 기본 scope로 `get_conn`을 쓰지 못하게, 앱의 모든 라우트를 훑어 `get_conn` 의존성의 scope를 검사하는 테스트를 둔다.
- `BackgroundTasks`는 이제 커밋 뒤에 돈다. `POST /health/run-all`이 job 연결에 `JOB_RUN` 행을 보이려고 요청 중간에 하던 `conn.commit()`은 필요 없어지므로 뺀다.

**커밋 후 작업** (`app/db.py`)
- `unit_of_work(pool)`: 연결 하나와 트랜잭션 하나. 정상 종료면 커밋하고, 그 뒤 등록된 작업을 등록 순서대로 실행한다. 예외면 롤백하고 작업을 버린다. 끝나면 연결을 돌려준다. 연결이 닫혀 롤백할 수 없을 때의 처리는 지금 `get_conn`과 같다.
- `after_commit(conn, fn)`: 이 연결의 트랜잭션이 커밋에 성공하면 `fn()`을 부른다. 서비스는 연결만 알면 되고 Request를 몰라도 된다. `unit_of_work` 밖의 연결이면 `RuntimeError`다(조용히 빠지지 않게).
- 커밋 후 작업이 실패하면 로그만 남기고 응답은 바꾸지 않는다(데이터는 이미 커밋됨). 그래서 커밋 후 작업은 놓쳐도 다른 경로(예: P9zo의 `sync-retry` 배치)가 회복할 수 있는 일만 맡는다.
- 한 연결에서 커밋을 여러 번 하는 job runner는 커밋할 때마다 그때까지 등록된 작업을 실행한다. `get_conn`과 `job_runner.execute`가 모두 `unit_of_work`를 쓴다.

**범위 밖**: 서비스 계층의 시그니처 변경(`conn`을 그대로 받는다), 외부 호출자 인증(ADR-0022), P9zo의 Sync 실행기.

## 만드는 순서 (각 줄이 테스트 → 구현)

1. 응답 전 커밋(db, `test_db_transaction.py`): 커밋이 실패하면 500이고 데이터가 남지 않음, 응답을 받은 시점에 다른 연결에서 커밋된 값이 보임. 기존 네 테스트(성공 커밋, ApiError 롤백, 타임아웃으로 닫힌 연결, 예외 롤백)는 그대로 통과.
2. scope 검사(unit): 앱의 모든 라우트에서 `get_conn` 의존성이 `scope="function"`이다. 엔드포인트와 auth adapter가 같은 연결을 받는다(db).
3. 커밋 후 작업(db): 커밋에 성공하면 등록 순서대로 실행, 롤백이면 실행 안 함, 커밋 자체가 실패하면 실행 안 함, 작업이 실패해도 응답은 성공이고 다음 작업은 실행, `unit_of_work` 밖의 연결이면 `RuntimeError`.
4. job runner(db): 단계마다 커밋할 때 그때까지 등록된 작업이 실행됨, 실패로 끝나면 남은 작업은 버림. `POST /health/run-all`이 요청 중간 커밋 없이도 job이 `JOB_RUN` 행을 봄(기존 `test_job_runner_api.py` 통과).

## 통합 확인

- `make test` 전체 통과, `make lint` 통과.
- 앱을 띄워 S5에서 값을 저장하고, 응답 직후 화면을 다시 불러와도 저장한 값이 보인다. [지금 체크]가 끝까지 진행된다.
