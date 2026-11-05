# P9zo. Sync Query

**이 단계 세션의 작업 순서** ([P9zp](P9zp-transaction-boundary.md)는 2026-11-05 `완료`. 설계 리뷰(2026-11-04)로 커밋 후 넘기기를 P9zp의 `after_commit`으로, 대기 행을 변경 번호 방식으로 바꿨다. 2026-11-05 설계 수정으로 lost wakeup 방지, 요청 번호를 값보다 먼저 읽기, Item 삭제의 전체 교체 작성법, `sync-retry`는 넘기기만, Sync worker 크기·종료를 정했다. 같은 날 네 번째 설계 리뷰로 재계산의 Registration 행 잠금, 요청 번호를 실행 직전 확인보다 먼저 정하기, `LAST_RUN_ID` 조건부 갱신, System 멈춤, System별 실패 메일 묶기, 제한 시간 처리를 정했다)
1. 설계 문서([CONTEXT.md](../../CONTEXT.md), [spec.md](../spec.md), [erd.md](../erd.md), [api.md](../api.md), [ui/screens.md](../ui/screens.md), [architecture.md](../architecture.md))를 고치고 [ADR-0033](../adr/0033-sync-query-writes-to-system-db.md)을 추가한다(사용자 확인 2026-11-04).
2. 테스트를 먼저 쓰고 TDD로 만든다. 순서는 아래 "만드는 순서"를 따른다.
3. 통합 확인을 한다.
4. 결과를 보고하고 사용자 확인을 기다린다.
5. 확인을 받으면 커밋하고 `p9zo-done` 태그를 단 뒤, [progress.md](../progress.md)에서 P9zo를 `완료`로 바꾼다.

진행 기록: [progress/P9zo-sync-query.md](../progress/P9zo-sync-query.md)

**목표**: System 담당자가 S8에 쓰기 쿼리(Sync Query)를 등록해 두면, Registration이 등록 완료가 되거나 등록 완료 상태에서 값이 바뀔 때 Backend가 그 쿼리를 실행해 System 운영 테이블에 반영한다. 담당자가 `V_REG_*`를 읽는 배치를 따로 짜지 않아도 되게 한다.

**근거** (2026-11-04, 사용자 결정): ADMIN 요구. 운영 테이블은 부서 DB 안에 있고 서비스 계정에 쓰기 권한이 있다(없으면 담당자가 GRANT). 결정 과정과 기각한 선택지는 [ADR-0033](../adr/0033-sync-query-writes-to-system-db.md).

**범위**: 규칙은 [spec.md](../spec.md) → Sync Query가 기준이다. 여기에는 만들 것만 적는다.
- DB: `SYS_SYSTEM.SYNC_USE_YN`·`SYNC_STOP_AT`·`SYNC_STOP_RUN_ID`, `SYNC_STATE.FAIL_MAIL_YN`·`LAST_RUN_ID`, `SYS_SYNC_STMT`(`SECTION_ID` 포함), `SYNC_DEF_HIST`·`SYNC_DEF_HIST_STMT`, `SYNC_STATE`, `SYNC_REG_LOCK`, `SYNC_RUN`(`REQ_SEQ`·`DEF_HIST_ID` 포함)([erd.md](../erd.md) 4·7). `ADMIN_QUERY.PURPOSE`에 `SYNC`. 마이그레이션 `V021__sync_query.sql`.
- 로컬 대상 스키마: docker-init이 Sync 대상 전용 스키마 `REG_SYNC_T`를 만들고(테이블 몇 개, View 1개, 그 테이블과 `R_` 테이블을 가리키는 synonym), `REG`·`REG_TEST`에 쓰기 권한을 준다. db 테스트와 통합 확인 모두 이 스키마에 쓴다. 앱 스키마(`REG`/`REG_TEST`)에는 쓰기가 막히므로 쓰지 않는다.
- Query executor: SYNC 용도(허용 형태 검사, DB 사전으로 쓰기 대상 확인, 실행 단위별 바인드 규칙, 문장 목록을 한 트랜잭션에서 실행, 전체 30초, 영향 행 수).
- 재계산 잠금: `recompute()`가 `R_REGISTRATION` 행을 먼저 `FOR UPDATE`로 잠그고 잠근 뒤 읽은 값으로 판정한다(지금 코드는 잠그기 전에 읽는다. [spec.md](../spec.md) → Registration Status).
- 요청 번호 올리기: 상태 재계산(`recompute()`)이 `R_REGISTRATION`을 갱신한 뒤 같은 트랜잭션에서 반영 대상 값의 지문을 계산하고, 트리거 조건(IN_PROGRESS로 바뀜, 또는 IN_PROGRESS 그대로이고 지문이 다름)이면 `SYNC_STATE`를 MERGE한다. 재계산 이유 코드는 보지 않는다. [사용]으로 바꿔 저장하면 기준 지문만 적는다.
- 커밋 후 넘기기: `after_commit(conn, …)`([P9zp](P9zp-transaction-boundary.md))으로 Backend 프로세스 안의 Sync worker에 넘긴다. 기다리지 않는 put, 넘치면 버림, queue에 있는 ID는 다시 넣지 않음. `SYNC_WORKERS`(기본 2)·`SYNC_QUEUE_SIZE`(기본 1000) 설정, Sync용 연결은 요청용과 다른 pool(같은 계정, 최대 worker 수 × 2). lifespan 종료 때 새 넘기기 거부, 진행 중 시도 최대 30초 대기([architecture.md](../architecture.md) → sync runner).
- 실행: Registration별 잠금(`SYNC_REG_LOCK`), 요청 번호를 실행 직전 확인보다 먼저 정하기, 실행 직전 확인과 건너뜀, 바인드 값 한 번 읽기, `SYNC_STATE` 갱신은 커밋 바로 전, 잠금을 푼 뒤 남은 요청 다시 확인, `LAST_RUN_ID` 조건부 실패 처리, 재시도(새 변경이면 시도 횟수 0), 남은 시간 기준 제한 시간, System 멈춤과 `[Sync 멈춤]` 메일, System별로 묶은 `[Sync 실패]` 메일, 배치 작업 `POST /internal/jobs/sync-retry`(5분마다, 실행하지 않고 끊긴 시도 처리·실패 메일·Sync worker에 넘기기만).
- API: Sync Query 조회·저장·바인드·테스트, 변경 이력, 실행 결과(Registration별 Sync 상태, 시도 기록), 재실행, Sync 멈춤 재개(`POST …/sync-resume`), `GET /registrations/{id}/sync`, S7 목록의 실패 건수, Draft 경고 `SYNC_REF_MISSING`([api.md](../api.md)).
- 화면: S8 `Sync` 탭(문장 영역과 샘플로 테스트 2열, 전체 교체 예시와 [이 예시로 작성], Sync 멈춤 안내와 [재개], 실행 결과 검색·건수와 [기록] 대화상자 포함), S7 "Sync 실패" 열(멈춤 태그), 발행 확인의 경고([ui/screens.md](../ui/screens.md)). 배치는 사용자가 준 Sync 탭 시안(2026-11-05, 저장소에 두지 않음)을 따르고, 규칙은 screens.md에 옮겨 두었다.

**범위 밖** ([progress.md](../progress.md) 열린 항목): 비활성화, 지원 종료(DONE), Registration 삭제를 운영 테이블에 반영하는 것. Sync Query를 처음 켤 때 기존 등록 완료 건을 한꺼번에 반영하는 것.

**만드는 순서** (각 줄이 테스트 → 구현)
1. executor SYNC 검사(unit): 허용 형태(alias 포함), `INSERT ALL`·`INSERT FIRST`·서브쿼리 대상·DB link·PL/SQL·DDL·COMMIT·끝의 `;` 거부, 실행 단위별 바인드 규칙(`:user_id` 금지, P System `:revision` 금지, 다중 값 `:in_*` 허용, Registration 단위의 `:item_name`·Item `:in_*` 거부, Item 단위의 다른 Section `:in_*` 거부).
   대상 확인(db, `REG_SYNC_T`): 테이블 허용, View 거부, synonym → 테이블 허용, synonym → `R_` 테이블 거부, 없는 이름 거부, 앱 스키마 테이블 거부, 저장 뒤 synonym을 바꾸면 실행 때 거부.
2. 저장·이력(db): `PUT …/sync-query`가 문장 목록(실행 단위 포함)을 바꾸고 이력 1건을 남김, 검사 실패면 422이고 아무것도 바뀌지 않음, 없는 Item Section이면 400.
3. 재계산 잠금(db, 연결 여러 개): 같은 Registration에 저장 두 건이 동시에 와도 나중 커밋이 앞 커밋의 값을 보고 판정함(마지막 필수 값을 채운 저장과 다른 칸 저장이 겹쳐도 IN_PROGRESS가 남고, 지문이 커밋된 값 기준), 기존 재계산 테스트 전부 통과.
   요청 번호(db): 트리거별로 요청 번호가 오르는지(INCOMPLETE → IN_PROGRESS, DONE → IN_PROGRESS, 생성 직후 IN_PROGRESS, 등록 완료 상태의 값 저장·Item 추가·Link 동기화·일괄 적용, 지원 기간만 바꾸면 안 오름, 일일 재계산이면 안 오름, 사용 안 함이면 없음, INCOMPLETE 상태 값 저장이면 없음, 같은 값으로 다시 저장하면 안 오름), [사용]으로 바꾸면 기준 지문만 적고 실행 안 함, 실패로 멈춘 건에 새 변경이 오면 시도 횟수 0.
   커밋 순서(db): 요청이 커밋되기 전에는 Sync worker에 넘어가지 않음, 롤백되면 넘어가지 않음, 넘겨받은 worker의 별도 연결이 요청 번호를 봄, queue가 가득 차 버린 건을 `sync-retry`가 다시 넘김, queue에 있는 ID는 중복으로 들어가지 않음.
   Sync worker(unit): 넘기기가 기다리지 않음(가득 차면 False), 종료 뒤 넘기기 거부, 종료가 진행 중 시도를 기다림.
4. 실행(db, `REG_SYNC_T`): MERGE 반영과 반영 번호 갱신이 같은 트랜잭션, 전체 교체 작성법(Registration 단위 DELETE + Item 단위 INSERT)에서 Item 삭제·이름 변경 뒤 운영 테이블이 지금 Item 집합과 같고 Item 0개면 DELETE만 실행됨, 고른 Section의 Item마다 실행, 다중 값 쉼표 문자열, 모든 문장이 시작할 때 읽은 같은 값을 씀, 실패 시 전부 롤백과 `SYNC_RUN`(`REQ_SEQ`·`DEF_HIST_ID` 포함) 기록, 재시도 판정, 3번째 실패면 "실패"로 멈추고 실패 메일 대기 표시(`FAIL_MAIL_YN = 'N'`. 메일은 5번 `sync-retry`가 System별로 묶어 보냄), 실행 직전 확인의 건너뜀 3가지(Sync 끔, INCOMPLETE, Registration 삭제), 끊긴 시도 처리, 실행 중 정의를 바꾸면 다음 시도가 새 정의와 새 이력 ID를 씀.
   경쟁(db, 연결 여러 개): 시도 A가 잠금을 잡고 있는 동안 값이 바뀌면 A가 끝난 뒤 한 번 더 실행되어 운영 테이블에 최신 값이 남음, A가 실패하는 동안 값이 바뀌면 다음 시도가 새 값과 시도 횟수 0으로 실행됨(옛 값을 다시 보내지 않음), worker 두 개가 같은 Registration을 동시에 실행하지 않음, 실행 중에도 PM 값 저장이 기다리지 않음, worker의 실패 처리와 PM 저장이 겹쳐도 PM 저장이 실패하지 않음, lost wakeup 없음(A가 마지막 확인을 한 뒤 잠금을 풀기 전에 저장이 커밋되어 넘겨받은 B가 잠금을 못 잡아도, A가 잠금을 푼 뒤 다시 확인해 `sync-retry` 없이 실행), 요청 번호를 읽은 뒤 값을 읽음(두 읽기 사이에 커밋된 저장이 있어도 반영 번호가 그 요청까지 오르지 않고 한 번 더 실행됨), 잠금 행 동시 생성(ORA-00001)이 실패가 아님, 실행 직전 확인이 INCOMPLETE를 본 뒤 IN_PROGRESS 저장이 커밋되어도 그 요청이 건너뜀으로 지워지지 않고 한 번 더 실행됨, A가 롤백한 뒤 실패를 기록하기 전에 B가 같은 요청을 성공시키면 A의 처리가 0행이고 실패·메일이 생기지 않음(끊긴 시도 처리도 같음), 실행 중에 `SYNC_STATE` 행 잠금이 커밋 직전에만 잡힘(PM 저장이 문장 실행 시간만큼 기다리지 않음).
   제한 시간(db): 문장 여러 개의 합이 30초를 넘으면 실패이고 재시도 대상, 끊긴 실행 연결 대신 관리 연결이 실패를 기록.
   System 멈춤(db): ORA-00942·01031·00904·검사 위반이면 System이 멈추고 `[Sync 멈춤]` 메일 1통, 그 요청은 대기로 남고 시도 횟수 그대로, 두 worker가 동시에 같은 오류를 내도 메일 1통, 멈춘 동안 넘기기·`sync-retry`가 그 System을 빼고 worker가 시도 기록 없이 끝냄(건너뜀 아님), 저장이나 [재개]로 풀리면 남은 요청이 실행됨, 데이터 오류(ORA-01400 등)는 멈추지 않고 Registration 단위 재시도.
5. 배치(db: `sync-retry`가 끊긴 시도를 처리하고, 새로 실패가 된 건을 System별 메일 1통으로 묶고(50건 넘으면 "외 n건", 다음 호출에서 다시 넣지 않음), 실행할 때가 된 건을 빈 자리만큼만 넘긴 뒤 바로 응답 `{ recovered, failMails, queued, pending }`, Sync Query를 요청 안에서 실행하지 않음)·재실행·재개 API(db), 실행 결과(`q` 검색, `counts`)·시도 기록·실패 건수 조회(db), 바인드의 Item별 저장 값과 테스트의 `itemBinds`(db), `GET /registrations/{id}/sync`(db), Draft 경고(db).
6. 화면(Vitest): S8 Sync 탭(문장 카드 고르기·편집·순서·삭제, 고른 문장 기준 바인드 표와 Item별 값, 전체 문장 테스트 결과, 저장 상태·[변경 취소]·사용 안 함 확인, Sync 멈춤 안내·[재개], 문제 상태 안내·[문장 확인], 전체 교체 예시·[이 예시로 작성], 실행 결과 필터·검색·건수·[기록] 대화상자·재실행(멈춤이면 비활성), 변경 이력), S7 열(멈춤 태그), 발행 확인 경고.

**테스트 시나리오 (통합)**
- 로컬 대상 스키마 `REG_SYNC_T`의 테이블을 쓴다. Sync Query로 MERGE를 저장한 뒤, PM이 마지막 필수 값을 저장하면 몇 초 안에 그 테이블에 행이 생긴다. 값을 바꾸면 행이 바뀐다.
- 전체 교체 예시대로 저장한 System에서 PM이 Item을 지우거나 이름을 바꾸면, 운영 테이블의 그 Registration 행이 지금 Item과 같아진다.
- 권한을 뺀 테이블로 바꾸면 System이 Sync 멈춤이 되고 System Owner에게 `[Sync 멈춤]` 메일 1통이 간다. 그 상태로 여러 건을 바꿔도 메일은 더 가지 않는다. S7에 멈춤 태그가 보이고, 권한을 돌려준 뒤 S8 Sync 탭의 [재개]를 누르면 멈춘 동안의 변경이 반영된다.
- NOT NULL 컬럼에 빈 값을 넣는 문장으로 여러 건이 3번씩 실패하면 `sync-retry` 뒤 `[Sync 실패] <System> · n건` 메일 1통이 간다. S7에 실패 건수가 보이고, S8 Sync 탭의 [재실행]으로 다시 실행된다.
- 새 버전에서 참조 Input을 빼면 발행 확인에 경고가 나오고, 발행 뒤 Sync 탭에 문제 상태가 보인다.
- `make job JOB=sync-retry`가 바로 응답하고, 반영할 것이 남은 Registration이 그 뒤 Sync worker에서 처리된다.
- E2E는 로컬 DB를 초기화하므로 돌릴지 사용자에게 묻는다.
