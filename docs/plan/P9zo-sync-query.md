# P9zo. Sync Query

**이 단계 세션의 작업 순서** ([P9zn](P9zn-add-and-registered-wording.md)이 `완료`된 뒤 시작한다)
1. 설계 문서([CONTEXT.md](../../CONTEXT.md), [spec.md](../spec.md), [erd.md](../erd.md), [api.md](../api.md), [ui/screens.md](../ui/screens.md), [architecture.md](../architecture.md))를 고치고 [ADR-0033](../adr/0033-sync-query-writes-to-system-db.md)을 추가한다(사용자 확인 2026-11-04).
2. 테스트를 먼저 쓰고 TDD로 만든다. 순서는 아래 "만드는 순서"를 따른다.
3. 통합 확인을 한다.
4. 결과를 보고하고 사용자 확인을 기다린다.
5. 확인을 받으면 커밋하고 `p9zo-done` 태그를 단 뒤, [progress.md](../progress.md)에서 P9zo를 `완료`로 바꾼다.

진행 기록: [progress/P9zo-sync-query.md](../progress/P9zo-sync-query.md)

**목표**: System 담당자가 S8에 쓰기 쿼리(Sync Query)를 등록해 두면, Registration이 등록 완료가 되거나 등록 완료 상태에서 값이 바뀔 때 Backend가 그 쿼리를 실행해 System 운영 테이블에 반영한다. 담당자가 `V_REG_*`를 읽는 배치를 따로 짜지 않아도 되게 한다.

**근거** (2026-11-04, 사용자 결정): ADMIN 요구. 운영 테이블은 부서 DB 안에 있고 서비스 계정에 쓰기 권한이 있다(없으면 담당자가 GRANT). 결정 과정과 기각한 선택지는 [ADR-0033](../adr/0033-sync-query-writes-to-system-db.md).

**범위**: 규칙은 [spec.md](../spec.md) → Sync Query가 기준이다. 여기에는 만들 것만 적는다.
- DB: `SYS_SYSTEM.SYNC_USE_YN`, `SYS_SYNC_STMT`(`SECTION_ID` 포함), `SYNC_DEF_HIST`·`SYNC_DEF_HIST_STMT`, `SYNC_JOB`, `SYNC_REG_LOCK`, `SYNC_RUN`(`DEF_HIST_ID` 포함)([erd.md](../erd.md) 4·7). `ADMIN_QUERY.PURPOSE`에 `SYNC`. 마이그레이션 `V021__sync_query.sql`.
- 로컬 대상 스키마: docker-init이 Sync 대상 전용 스키마 `REG_SYNC_T`를 만들고(테이블 몇 개, View 1개, 그 테이블과 `R_` 테이블을 가리키는 synonym), `REG`·`REG_TEST`에 쓰기 권한을 준다. db 테스트와 통합 확인 모두 이 스키마에 쓴다. 앱 스키마(`REG`/`REG_TEST`)에는 쓰기가 막히므로 쓰지 않는다.
- Query executor: SYNC 용도(허용 형태 검사, DB 사전으로 쓰기 대상 확인, 실행 단위별 바인드 규칙, 문장 목록을 한 트랜잭션에서 실행, 전체 30초, 영향 행 수).
- 대기 행 넣기: 상태 재계산(`recompute()`)과 같은 트랜잭션에서 넣는다(등록 완료 메일과 같은 지점). 대기 중인 건이 이미 있으면 합친다.
- 커밋 후 넘기기: 대기 행 ID를 `request.state`에 모으고 `get_conn`이 커밋에 성공한 뒤에만 sync runner 스레드 풀에 넘긴다(`BackgroundTasks`는 커밋보다 먼저 돌 수 있어 쓰지 않는다, [architecture.md](../architecture.md) → sync runner).
- 실행: Registration별 잠금(`SYNC_REG_LOCK`), 실행 직전 확인과 `SKIPPED`, `SUPERSEDED`, 재시도, 실패 메일, 배치 작업 `POST /internal/jobs/sync-retry`(5분마다).
- API: Sync Query 조회·저장·바인드·테스트, 변경 이력, 실행 결과, 재실행, S7 목록의 실패 건수, Draft 경고 `SYNC_REF_MISSING`([api.md](../api.md)).
- 화면: S8 `Sync` 탭, S7 "Sync 실패" 열, 발행 확인의 경고([ui/screens.md](../ui/screens.md)).

**범위 밖** ([progress.md](../progress.md) 열린 항목): Item 삭제, 비활성화, 지원 종료(DONE), Registration 삭제를 운영 테이블에 반영하는 것. Sync Query를 처음 켤 때 기존 등록 완료 건을 한꺼번에 반영하는 것.

**만드는 순서** (각 줄이 테스트 → 구현)
1. executor SYNC 검사(unit): 허용 형태(alias 포함), `INSERT ALL`·`INSERT FIRST`·서브쿼리 대상·DB link·PL/SQL·DDL·COMMIT·끝의 `;` 거부, 실행 단위별 바인드 규칙(`:user_id` 금지, P System `:revision` 금지, 다중 값 `:in_*` 허용, Registration 단위의 `:item_name`·Item `:in_*` 거부, Item 단위의 다른 Section `:in_*` 거부).
   대상 확인(db, `REG_SYNC_T`): 테이블 허용, View 거부, synonym → 테이블 허용, synonym → `R_` 테이블 거부, 없는 이름 거부, 앱 스키마 테이블 거부, 저장 뒤 synonym을 바꾸면 실행 때 거부.
2. 저장·이력(db): `PUT …/sync-query`가 문장 목록(실행 단위 포함)을 바꾸고 이력 1건을 남김, 검사 실패면 422이고 아무것도 바뀌지 않음, 없는 Item Section이면 400.
3. 대기 행(db): 트리거별로 대기 행이 생기는지(INCOMPLETE → IN_PROGRESS, DONE → IN_PROGRESS, 등록 완료 상태의 값 저장·Item 추가·Link 동기화·일괄 적용, 사용 안 함이면 없음, INCOMPLETE 상태 값 저장이면 없음), `PENDING`에 합치기, `RUNNING`만 있으면 새 `PENDING`.
   커밋 순서(db): 요청이 커밋되기 전에는 실행기에 넘어가지 않음, 롤백되면 넘어가지 않음, 넘어간 실행기의 별도 연결이 대기 행을 봄.
4. 실행(db, `REG_SYNC_T`): MERGE 반영과 대기 행 `DONE`이 같은 트랜잭션, 고른 Section의 Item마다 실행, 다중 값 쉼표 문자열, 실패 시 전부 롤백과 `SYNC_RUN`(`DEF_HIST_ID` 포함) 기록, 재시도 판정, 3회 또는 재시도 안 하는 오류에서 메일 1통, 실행 직전 확인의 `SKIPPED` 3가지(Sync 끔, INCOMPLETE, Registration 삭제), 끊긴 `RUNNING` 처리와 `SUPERSEDED`, 실행 중 정의를 바꾸면 다음 시도가 새 정의와 새 이력 ID를 씀.
   경쟁(db, 연결 여러 개): 실행 A가 잠금을 잡고 있는 동안 값이 바뀌어 생긴 대기 행 B는 A가 끝난 뒤 실행되어 운영 테이블에 최신 값이 남음, 실행기 두 개가 같은 Registration을 동시에 실행하지 않음, 실행 중에도 PM 값 저장이 기다리지 않음.
5. 배치·재실행 API(db), 실행 결과·실패 건수 조회(db), Draft 경고(db).
6. 화면(Vitest): S8 Sync 탭(문장 편집, 바인드 표, 테스트 결과, 문제 상태 안내, 실행 결과 필터·재실행, 변경 이력), S7 열, 발행 확인 경고.

**테스트 시나리오 (통합)**
- 로컬 대상 스키마 `REG_SYNC_T`의 테이블을 쓴다. Sync Query로 MERGE를 저장한 뒤, PM이 마지막 필수 값을 저장하면 몇 초 안에 그 테이블에 행이 생긴다. 값을 바꾸면 행이 바뀐다.
- 권한을 뺀 테이블로 바꾸면 실패가 기록되고 System Owner에게 `[Sync 실패]` 메일 1통이 간다. S7에 실패 건수가 보이고, S8 Sync 탭의 [재실행]으로 다시 실행된다.
- 새 버전에서 참조 Input을 빼면 발행 확인에 경고가 나오고, 발행 뒤 Sync 탭에 문제 상태가 보인다.
- `make job JOB=sync-retry`로 남은 대기 행이 처리된다.
- E2E는 로컬 DB를 초기화하므로 돌릴지 사용자에게 묻는다.
