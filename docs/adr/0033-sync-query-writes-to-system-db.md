# Sync Query: 등록 완료·변경을 System 운영 테이블에 쓰는 쿼리를 커밋 후 실행

**배경**: System 담당자들이 `V_REG_*` View를 읽어 자기 운영 테이블에 반영하는 배치를 System마다 따로 짜야 했고, 입력이 바로 운영에 반영되지 않았다(ADMIN 요구, 2026-11-04). 운영 테이블은 모두 부서 DB 안의 각 System 스키마에 있고, 서비스 계정에 쓰기 권한이 있거나 담당자가 GRANT한다.

**결정**:
- System마다 **Sync Query**(쓰기 문장 목록)를 둔다. Registration이 등록 완료(IN_PROGRESS)가 되거나 등록 완료 상태에서 값이 바뀌면 실행한다. 규칙은 [spec.md](../spec.md) → Sync Query.
- 문장은 `INSERT INTO`·`UPDATE`·`MERGE INTO`·`DELETE FROM` 한 대상짜리 형태만 허용하고, 순서대로 **한 트랜잭션**에서 실행한다. `INSERT ALL`, 서브쿼리 대상, DB link, PL/SQL 블록, DDL, COMMIT·ROLLBACK은 받지 않는다. 쓰기 대상은 DB 사전으로 synonym까지 따라가 최종 객체가 TABLE이고 우리 테이블(앱 스키마, `R_` 접두어)이 아닌지 저장할 때와 실행할 때 확인하며, 판별할 수 없으면 거부한다. 상태와 이력이 status engine을 거치지 않고 바뀌는 것을 막기 위해서다.
- 문장마다 실행 단위(Registration당 1번 / 고른 Item Section의 Item마다)를 명시한다. 바인드에서 추론하지 않는다.
- 실행 경로는 기존 **Query executor**의 새 용도(SYNC)다. 실행기를 하나로 두는 원칙([ADR-0005](0005-admin-query-execution-policy.md))은 그대로이고, SELECT만 허용하던 규칙의 예외가 이 용도 하나다. 타임아웃은 문장 목록 전체에 30초다.
- 저장 트랜잭션에서는 **실행 대기 행**(`SYNC_JOB`)만 넣고, `get_conn`이 커밋에 성공한 뒤에만 실행기에 넘긴다. FastAPI `BackgroundTasks`는 의존성 종료(커밋)보다 먼저 돌 수 있어(FastAPI 0.141.1에서 응답 → background → 커밋 순서를 확인) 쓰지 않는다. 실행할 때 그 Registration의 **최신 저장 값**을 바인딩하므로, 대기 중인 건이 여러 번 바뀌면 한 번만 실행한다. 재시작으로 놓친 건과 재시도는 Airflow가 부르는 배치 작업이 처리한다([ADR-0004](0004-airflow-calls-backend.md)).
- 같은 Registration의 실행은 잠금 행(`SYNC_REG_LOCK`)으로 **한 번에 하나**만 한다. 옛 값을 읽은 실행이 나중에 커밋되어 최신 값을 덮어쓰는 일을 막는다. 저장 트랜잭션은 잠금 행을 건드리지 않아 PM 저장은 기다리지 않는다. 실행 직전에 조건(Sync 사용, IN_PROGRESS, Registration 존재)을 다시 확인해 맞지 않으면 `SKIPPED`로 끝내고, 새 대기 행이 있는데 옛 행을 되돌려야 하면 `SUPERSEDED`로 끝낸다.
- 정의도 값처럼 실행 시점의 최신 저장본을 쓰고, 시도마다 쓴 정의의 변경 이력 ID를 남긴다.
- 운영 테이블이 같은 DB에 있으므로, Sync 문장과 대기 행의 완료 표시를 **같은 트랜잭션**에서 커밋한다. 실패하면 둘 다 롤백되고 실패 기록만 따로 남는다.
- Sync Query는 System Version에 속하지 않는다. 상태 체크 쿼리처럼 바로 저장되며, 저장할 때마다 이전 내용을 변경 이력으로 남긴다.

## Considered Options

- **이벤트 View를 두고 담당자가 가져가기(pull)**: 기각. 담당자가 배치를 짜야 하는 지금의 불편이 그대로 남는다.
- **저장 요청 안에서 바로 실행(동기)**: 기각. 운영 테이블이 잠기거나 느리면 PM의 저장이 멈추고, 실패하면 PM 저장까지 실패한다.
- **메모리 background만 쓰기(대기 테이블 없음)**: 기각. 재시작·배포 중의 건이 조용히 사라지고, 재시도·중복 실행 방지·실패 기록을 할 수 없다.
- **앱 안 스케줄러로 재시도**: 기각. uvicorn worker가 여럿이면 중복 실행된다([ADR-0004](0004-airflow-calls-backend.md)).
- **PL/SQL 블록 허용**: 기각. `EXECUTE IMMEDIATE`로 무엇이든 실행할 수 있어 실행기가 검사할 수 없다. 여러 테이블에 쓰는 경우는 문장 목록으로 처리한다.
- **System Version(Draft → 발행)에 묶기**: 기각. 쿼리를 고칠 때마다 발행과 일괄 적용이 필요하고, 옛 버전을 따르는 Registration은 일괄 적용 전까지 실행되지 않는다. 상태 체크 쿼리가 버전 밖에서 `:in_*`를 문제없이 쓰고 있다.

## Consequences

- 우리 앱이 처음으로 다른 System의 데이터에 쓴다. 운영 테이블에 무엇을 쓰는지는 Sync Query를 저장한 ADMIN의 책임이다. ADMIN이면 누구나 모든 System의 Sync Query를 고칠 수 있고([ADR-0016](0016-open-edit-with-history.md)), 대신 변경 이력과 실행 이력을 남긴다.
- 반영은 수 초 늦을 수 있다. 실패는 Registration Status에 영향을 주지 않고, System Owner 메일과 S8 Sync 탭으로 알린다.
- 같은 이벤트가 재시도·재실행으로 여러 번 실행될 수 있으므로, 담당자는 다시 실행해도 결과가 같은 문장(MERGE 등)을 써야 한다.
- 새 버전에서 Sync Query가 참조하는 Input이나 실행 단위 Section이 빠질 수 있다. 발행은 막지 않고 경고하며, Sync 탭에 문제 상태로 보인다.
- 운영 테이블에 걸린 트리거가 하는 일(우리 테이블에 쓰기 포함)은 검사할 수 없다. 남는 위험으로 받아들인다.
- `get_conn`이 커밋 뒤의 일(실행기에 넘기기)을 맡게 된다. 커밋 시점을 직접 부르는 경로(Health Check 전체 실행 등)는 이 넘기기를 따로 하지 않으므로, Registration을 바꾸는 경로가 직접 커밋하려면 같은 넘기기를 불러야 한다.
- Item 삭제, 비활성화, 지원 종료, Registration 삭제는 아직 Sync 이벤트가 아니다([progress.md](../progress.md) 열린 항목).
