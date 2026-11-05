# P9zo. Sync Query: 진행 기록

계획: [plan/P9zo-sync-query.md](../plan/P9zo-sync-query.md)

## 한 일
- 2026-11-04: 설계 결정(사용자와 논의). 설계 문서 수정, [ADR-0033](../adr/0033-sync-query-writes-to-system-db.md) 추가.
- 2026-11-04: 설계 리뷰 반영(사용자 확인). Registration별 실행 직렬화와 `SKIPPED`·`SUPERSEDED`, `get_conn` 커밋 후 넘기기, 문장별 실행 단위(Item Section 명시), 쓰기 대상 문법 축소와 DB 사전 확인, 실행 직전 확인, 시도별 정의 이력 ID, 로컬 대상 스키마 `REG_SYNC_T`. 앞서 확인 요청한 다섯 가지(등록 완료 범위, ORA-00904, 문제 상태에서도 실행, ADMIN 누구나 재실행, 30분 끊김)는 제안대로 확정.
- 2026-11-04: 두 번째 설계 리뷰 반영(사용자 확인). 커밋 후 넘기기와 응답 전 커밋은 [P9zp](../plan/P9zp-transaction-boundary.md)로 먼저 한다. 대기 행(`SYNC_JOB`)을 Registration별 변경 번호(`SYNC_STATE`: 요청 번호·반영 번호)로 바꿈, 반영 기준은 현재 값. 트리거를 이유 코드 대신 결과(상태 전환, 값 지문)로 판정. 바인드 값 한 번 읽기, 큐 크기 제한, `GET /registrations/{id}/sync` 추가. 문장 안 함수 호출 위험은 수용. Sync 전용 DB 계정은 회사 DB에서 불가.
- 2026-11-05: P9zp 완료 뒤 세 번째 설계 수정(사용자 결정, 코드 없음). 질문할 때 기술 용어는 영어로 썼다(실행기 → Sync worker).
  - lost wakeup: 시도가 잠금을 **푼 뒤에** `SYNC_STATE`를 다시 읽고 남은 요청이 있으면 다시 시작. 잠금을 쥔 채 확인하면, 확인과 해제 사이에 커밋된 저장을 넘겨받은 worker가 SKIP LOCKED로 끝나 다음 `sync-retry`까지 늦어졌다. spec의 "기다렸다가 실행"과 architecture의 "그대로 둔다" 불일치도 함께 정리.
  - 요청 번호를 값보다 먼저 읽는다(반대 순서면 옛 값을 반영하고 반영 번호를 올릴 수 있음). 잠금 행 동시 생성의 ORA-00001은 이미 있는 것으로 본다.
  - Item 삭제·이름 변경: S5의 이름 변경은 삭제 + 추가다(`REG_ITEM` 이름을 UPDATE하지 않음). Registration 단위 DELETE + Item 단위 INSERT의 **전체 교체 작성법**을 spec·S8 안내 예시로 둔다. 그래서 "Item 삭제"를 미룬 목록에서 뺐다. 삭제된 Item 전용 문장은 기각(ADR-0033).
  - `sync-retry`는 Sync Query를 요청 안에서 실행하지 않고 Sync worker queue에 빈 자리만큼 넘긴 뒤 바로 응답(`{ recovered, queued, pending }`). time budget 방식은 기각(ADR-0033).
  - Sync worker: `SYNC_WORKERS`(기본 2), `SYNC_QUEUE_SIZE`(기본 1000), Sync pool 최대 worker 수 × 2, queue 중복 ID 안 넣음, 종료 때 새 넘기기 거부와 진행 중 시도 최대 30초 대기.
  - 고친 문서: spec.md(Sync Query), architecture.md(sync runner, 배치 작업), api.md(재실행, `sync-retry` 응답), erd.md(`SYNC_REG_LOCK`), ui/screens.md(S8 Sync 탭 예시), ADR-0033, ADR-0034(용어), 계획, progress.md.
- 2026-11-05: 네 번째 설계 리뷰 반영(사용자 확인, 다른 세션 리뷰 2건 포함, 코드 없음).
  - 재계산 잠금: `recompute()`가 잠그기 전에 읽은 값으로 판정해, 동시 저장이 옛 값으로 계산한 상태(INCOMPLETE)를 덮어쓰면 Sync가 건너뛰었다. `R_REGISTRATION` 행을 먼저 `FOR UPDATE`로 잠근다(spec Registration Status, backend/CLAUDE.md).
  - 요청 번호 `r`을 실행 직전 확인보다 먼저(④에서) 정한다. 확인 뒤에 읽으면 INCOMPLETE를 보고 건너뛰는 순간 커밋된 IN_PROGRESS 요청이 지워졌다.
  - `LAST_RUN_ID` fencing: 실패·끊긴 시도 처리는 `LAST_RUN_ID = 자기 시도 AND DONE_SEQ < r`일 때만. 롤백으로 잠금이 풀린 뒤 다른 시도가 성공했는데 옛 시도가 실패로 덮어쓰던 문제. savepoint 방식은 기각(ADR-0033).
  - System 멈춤: ORA-00942·01031·00904·검사 위반은 System 단위로 멈추고 `[Sync 멈춤]` 메일 1통, 요청은 대기로 남김, 저장이나 [재개]로 풀림(`POST /admin/systems/{id}/sync-resume`). `SYS_SYSTEM.SYNC_STOP_AT`·`SYNC_STOP_RUN_ID`.
  - 실패 메일은 System별로 묶어 `sync-retry` 때 1통(`SYNC_STATE.FAIL_MAIL_YN`). 응답에 `failMails`.
  - 제한 시간은 남은 시간을 매 호출에 건다. 연결이 끊긴 뒤 DB 세션이 잠금을 늦게 푸는 것은 받아들임. `SYNC_STATE` 갱신은 커밋 바로 전.
  - 고친 문서: spec.md, architecture.md, erd.md, api.md, ui/screens.md, ADR-0033, backend/CLAUDE.md, 계획, progress.md.
- 2026-11-05: S8 Sync 탭 화면을 사용자가 준 시안(저장소에 두지 않음)에 맞춤(사용자 확인, 코드 없음).
  - 배치: 머리 줄(상태 태그, 실행 결과·변경 이력 바로가기), Sync 설정 카드(문장 영역 + 샘플로 테스트 2열, 850px 이하 아래로), 저장 상태·[변경 취소]·사용 안 함 확인, 전체 교체 예시의 [이 예시로 작성], 실행 결과 카드, 접힌 변경 이력.
  - 정한 것: 시도 기록은 행 펼침 대신 [기록] 대화상자, 바인드 표는 문장마다가 아니라 고른 문장 기준 하나, Item 단위 Input 샘플 값은 Item별 칸에서 고칠 수 있음(테스트 `itemBinds`, 바인드 응답 `items`에 저장 값), 실행 결과에 검색 `q`와 `counts { all, fail }`.
  - 고친 문서: ui/screens.md(S8 Sync), ui/style.md(850px), api.md(sync-query binds·test, sync-states), 계획.

- 2026-11-05: 구현 시작(현황 `진행 중`). 만드는 순서 1 완료.
  - `query_executor.validate_sync(sql)`: 네 가지 DML 형태와 대상 이름(대문자, `[스키마.]이름`), `;`는 끝에 있어도 거부, DDL·PL/SQL·트랜잭션 제어 키워드 거부, `:user_id` 거부. 대상의 따옴표 식별자(`"SYNC_ITEM"`)는 받지 않는다(`NOT_DML`). DB link는 쓰기 대상에만 막고 읽는 쪽은 막지 않는다(spec "읽는 쪽은 제한하지 않는다").
  - `query_executor.resolve_sync_target(conn, target)`: `ALL_SYNONYMS` → `ALL_OBJECTS` 순서로 끝까지 따라가 최종 `OWNER.NAME`을 돌려준다. 다른 스키마의 synonym은 `ALL_OBJECTS`에 보이지 않아 `ALL_SYNONYMS`를 먼저 본다. 이름만 쓰면 현재 스키마, 그다음 PUBLIC.
  - `draft_validator.sync_bind_violations(binds, section_key, defn, scope)`: 실행 단위별 바인드 규칙(`SYNC_UNIT_MISMATCH`, P System `:revision`·없는 Input은 `BIND_NOT_ALLOWED`, 다중 값 허용).
  - 로컬 대상 스키마 `db/docker-init/03_sync_target.sql`(`REG_SYNC_T`: `SYNC_REG`, `SYNC_ITEM`, 권한 없는 `SYNC_NOGRANT`, `R_LEGACY`, View `SYNC_REG_V`, synonym 3개, `REG_TEST`에 `CREATE SYNONYM`). docker-init은 volume을 만들 때만 돌므로 기존 volume에는 파일 머리의 명령으로 한 번 적용한다(이 세션에서 적용함).

- 2026-11-05: 만드는 순서 2 완료.
  - `V021__sync_query.sql`: erd 4·7의 Sync 테이블 전부와 `SYS_SYSTEM` Sync 칸, 코드(`QUERY_PURPOSE` SYNC, `SYNC_EVENT`, `SYNC_RUN_STATUS`, `SYNC_SKIP_REASON`). 결과·이력이 대상보다 오래 남으므로 `SYNC_STATE`·`SYNC_RUN`·`SYNC_DEF_HIST`·`SYNC_STOP_RUN_ID`에는 FK를 걸지 않았고, Draft 폐기가 Section을 지울 수 있어 `SECTION_ID`에도 걸지 않았다(문제 상태로 다룸).
  - `GET`·`PUT /admin/systems/{id}/sync-query`(`app/services/sync_query.py`, `app/repositories/sync_query.py`): 400(문장 없이 사용, 최신 정의의 Item Section이 아님) → 422(문장별 `seq`, 정적 검사를 통과한 문장만 바인드·대상 확인) 순서, 목록 전체 교체와 이력 1건, 저장하면 Sync 멈춤 해제. System 삭제는 Sync 문장과 그 쿼리를 함께 지우고 이력은 남긴다.
  - Sync 문장도 `ADMIN_QUERY` 행(PURPOSE `SYNC`)이지만 `/admin/queries` 목록·조회·수정·삭제에서는 뺀다(그 System의 sync-query API로만 고친다). `QueryPurpose` enum에는 넣지 않았다(일반 쿼리 API가 SYNC를 받지 않게).
  - `health._latest_definition`을 `latest_definition`으로 공개해 Sync에서도 쓴다.
  - 아직 안 한 것: GET의 `problems`(만드는 순서 5의 Draft 경고와 함께)와 `stop`(만드는 순서 4의 System 멈춤과 함께)은 지금 빈 값이다. [사용]으로 바꿀 때 기준 지문 적기는 만드는 순서 3(지문)에서 한다.
  - 로컬 `REG`에 V021 적용(`migrate.py apply`, 사용자 확인 2026-11-05).
  - DB link는 쓰기 대상에서만 막고 읽는 쪽은 막지 않는다(사용자 확인 2026-11-05). spec 「Sync Query」 문장 검사의 "받지 않는 것"을 그렇게 고쳤다.

- 2026-11-05: 만드는 순서 3 (lifespan 연결과 `sync-retry` 다시 넘기기는 뺌, 아래 남은 일).
  - 재계산 잠금: `recompute()`가 `registrations.lock()`(`SELECT … FOR UPDATE`)으로 시작한다. 값 저장끼리는 이미 `R_REG_VALUE` 쓰기(`replace_cell`)에서 서로 기다려 재현되지 않았고, 값을 쓰지 않는 재계산(일일 재계산 등)이 저장과 겹치면 옛 값으로 INCOMPLETE를 덮어쓰는 것을 테스트로 확인한 뒤 고쳤다(`tests/db/test_recompute_lock_db.py`).
  - 지문·트리거 판정은 `app/engine/sync_rules.py`(SHA-256, 칸은 (key, Item) 순, 빈 칸·Item 없는 Section은 없는 것과 같음). 지문에 넣는 칸은 공통 칸과 사용 중인 Item의 칸.
  - 요청 번호: `app/services/sync_request.on_recompute`가 재계산 끝에 같은 트랜잭션에서 MERGE한다(사용 중인 System만). 요청을 올리면 시도 횟수 0, 실패 해제, 바로 실행, `FAIL_MAIL_YN = 'Y'`. 반영되지 않은 REGISTERED가 있으면 REQ_EVENT는 REGISTERED로 남는다.
  - [사용]으로 바꿔 저장하면 그 System의 IN_PROGRESS Registration마다 행을 잠그고 현재 지문만 적는다(요청 번호 그대로). 이미 사용 중이면 다시 적지 않는다.
  - Sync worker(`app/services/sync_worker.py`): 기다리지 않는 넘기기(가득 차면 False), queue에 있는 ID는 다시 넣지 않음(실행 중인 ID는 다시 넣을 수 있음), run 예외는 로그만, 종료 때 새 넘기기 거부와 진행 중 시도만 제한 시간까지 대기(queue에 남은 건은 `sync-retry` 몫). 프로세스의 worker는 `install()`로 둔다.
  - 넘기기: 요청을 올렸고 System이 멈춤이 아니면 `after_commit`으로 `sync_worker.submit`. 커밋 전·롤백 때 넘어가지 않음, 별도 연결이 요청 번호를 봄, 멈춘 System은 요청만 남음(`tests/db/test_sync_handoff_db.py`).

- 2026-11-05: 만드는 순서 4.
  - `query_executor.execute_sync`: 문장마다 정적 검사와 대상 확인을 다시 하고 호출자의 트랜잭션에서 실행, 영향 행 수. DB 오류는 `SyncDbError`(ORA 코드, 제한 시간 여부).
  - 바인드 값은 `sync_rules.sync_binds`(공통 칸 + Item 단위면 그 Item의 칸, 다중 값은 `,`로 이음).
  - `app/services/sync_runner.py`(흐름)와 `app/repositories/sync_run.py`(SQL): architecture ③~⑦ 그대로. 실행 연결이 잠금 행과 문장을, 관리 연결이 시작 기록과 실패 처리를 맡는다. 시도가 끝나면 잠금을 푼 뒤 다시 확인해 남은 요청이 있으면 다시 시도한다. 끊긴 시도 처리는 `recover_cut_off(conn)`(5의 `sync-retry`가 부른다).
  - System 멈춤 오류: ORA-00942·01031·00904와 `QueryRejected`(정적 검사·대상 확인). 처음 멈추게 한 시도만 `[Sync 멈춤]` 메일. 실패 메일(`FAIL_MAIL_YN = 'N'`인 건)은 5에서 보낸다.
  - 시각 비교: DB는 UTC, 로컬 session은 +09:00이어서 `TIMESTAMP` 칸을 `SYSTIMESTAMP`와 바로 비교하면 9시간 어긋났다(5분 뒤 재시도가 바로 실행됨). `job_runner`처럼 `CAST(SYSTIMESTAMP AS TIMESTAMP)`와 비교한다.
  - lifespan: `main.py`가 요청 pool 다음에 Sync pool(`min=0`, `max=SYNC_WORKERS × 2`)과 worker를 시작하고, 종료 때 30초까지 기다린다. `SYNC_WORKERS=0`이면 worker를 띄우지 않는다. db 테스트의 `make_settings`가 0이다(테스트가 `sync_runner.run`을 직접 부름).
  - GET sync-query의 `stop`(멈추게 한 시도의 Registration, 문장 순번, 오류, 보는 사람 팀 기준 Project 이름).
  - 경쟁 테스트(`tests/db/test_sync_runner_race_db.py`)는 실행기 단계를 monkeypatch로 감싸 그 순간에 저장이나 다른 시도를 끼운다. 구현 뒤에 썼으므로 mutation(`LAST_RUN_ID` 조건 제거, 잠금 해제 뒤 재확인 제거)으로 5건이 실패하는 것을 확인했다.

- 2026-11-05: 만드는 순서 5 완료(unit 502, db 677, `make lint` 통과).
  - 사용자 확인: architecture.md에 `SYNC_WORKERS=0`이면 worker 없음을 적음, 계획 4번 줄의 실패 메일을 5번(`sync-retry`)으로 옮겨 적음.
  - `sync-retry`(`app/services/sync_retry.py`): 끊긴 시도 처리 → System별 `[Sync 실패]`(`sync_rules.fail_mail`, 50건까지와 "외 n건", 같은 트랜잭션에서 `FAIL_MAIL_YN = 'Y'`, 삭제된 Registration은 표시만 하고 줄에서 뺌) → 커밋 → 실행할 때가 된 건을 worker의 빈 자리(`SyncWorker.free()`)만큼 넘김. 커밋한 뒤에 넘기는 것은 worker가 다른 연결로 읽기 때문이다. queue가 가득 차 버린 건을 다시 넘기는 테스트 포함(`tests/db/test_sync_retry_job_db.py`). `scripts/run-job.sh` 사용법에 추가.
  - 재개 `POST …/sync-resume`(멈춤이 아니면 409)과 재실행 `POST /admin/registrations/{regId}/sync-retry`(Registration 행을 잠근 뒤 확인, 409 네 가지, 커밋 후 넘기기): `app/services/sync_admin.py`, 라우트는 `app/api/sync.py`.
  - Sync 상태 판정은 `sync_rules.sync_state`(요청 번호 0이면 `null`). `GET /registrations/{id}/sync`, 실행 결과 `sync-states`(마지막 활동순, cursor는 (시각, Registration ID), `q`는 보는 사람 팀 기준 표시 이름과 Revision 이름), 시도 기록 `sync-runs`, 변경 이력 `sync-query/history`·`/admin/sync-def-hist/{histId}`: `app/services/sync_results.py`. 실행 결과에는 기준 지문만 적힌 행(요청 번호 0)을 넣지 않는다.
  - S7 System 응답에 `sync: { use, stopped, unresolvedFailures }`(목록과 단건 모두).
  - 바인드 표 `sync-query/binds`(Item Section별 `items`)와 테스트 실행 `sync-query/test`(`itemBinds`, 샘플 필수, 샘플에 없는 Item은 400, ORA 오류는 200 `ok: false`, 제한 시간 초과는 422 `TIMEOUT`, 끝나면 롤백): `app/services/sync_query.py`. PUT과 같은 400·422 검사(`_checked`)를 쓴다.
  - 문제 상태: `draft_validator.sync_ref_missing`. GET `problems`는 최신 정의(발행 전이면 Draft) 기준, Draft 경고 `SYNC_REF_MISSING`은 Draft 기준(`DraftContext.sync_refs`, 조회와 발행 응답 모두). `DraftWarning`의 `sectionKey`·`inputKey`를 null 허용으로 바꿨다.
  - `purge-history`: 90일 지난 시도와, 삭제된 Registration의 Sync 상태 중 90일 동안 바뀌지 않은 것(`UPDATED_AT` 기준). 응답에 `syncRuns`·`syncStates`.
  - frontend: System fixture 5곳에 `sync` 칸 추가(타입 검사).
  - 사용자 확인(2026-11-05)으로 정한 것. 문서에 적은 것: 실행 결과에서 요청 없는 기준 지문 행 제외(api.md sync-states), 테스트 실행의 제한 시간 초과는 422 `TIMEOUT`(api.md sync-query/test), 삭제된 Registration·Owner 없는 System의 실패는 메일 없이 "보냄"(spec 실패 메일). 문서에 적지 않은 것: 삭제 건 Sync 상태 보관 기준은 `UPDATED_AT`, PR System의 Revision 없는 테스트 실행은 막지 않음(`:revision` NULL), 메일 시각은 DB 시각 그대로.

- 2026-11-05: 만드는 순서 6 완료(Vitest 90파일 804건, `make lint` 통과, Playwright 1440·1100·820px 확인, 새 콘솔 오류 없음).
  - S8 `Sync` 탭(상태 체크 다음): `SyncTab`(머리 줄, Sync 멈춤 안내·[재개], 변경 이력), `SyncSettings`(문제 상태 안내·[문장 확인], 문장 카드 고르기·실행 단위·↑↓·삭제·추가, 저장 상태·[변경 취소]·사용 안 함 확인, 전체 교체 예시·[이 예시로 작성], 떠날 때 확인), `SyncTestPanel`(샘플, 고른 문장 기준 바인드 표, Item별 값, 전체 문장 테스트와 결과), `SyncResults`(전체/실패만 탭, 검색, 건수, [기록] 대화상자와 시도별 정의, [재실행]은 멈춤·사용 안 함이면 비활성), 순수 규칙은 `syncModel.ts`.
  - S7 "Sync 실패" 열(`-`·`0`·적색 숫자 → `tab=sync&result=fail`, 멈춤 태그 → `tab=sync`), 발행 확인 경고 `SYNC_REF_MISSING` 문구, `QUERY_REJECTED`의 Sync 사유 문구(TIMEOUT은 Sync에서 "문장 전체가 30초").
  - 문서에 없어 화면에서 정한 것: 예시의 자리 표시는 `<TARGET_TABLE>`·`<PROJECT_COLUMN>`·`<REVISION_COLUMN>`·`<ITEM_COLUMN>`·`<첫 Input 키_COLUMN>`, Item Section이 없는 System에는 예시를 두지 않음, 실행 단위 Section 목록은 최신 발행 버전(없으면 Draft), "재시도 대기"는 PENDING이면서 시도 횟수 1 이상, 변경 이력 건수는 불러온 수(더 있으면 `n+건`).

- 2026-11-05: 통합 확인(로컬 컨테이너, 백엔드 재시작 뒤, 확인용 System `SYNCIT855008`(ID 101)·Project `SY855008` EVT1·EVT2를 API로 만듦. E2E는 돌리지 않음). 계획의 시나리오 6개 모두 통과.
  - 마지막 필수 값 저장 → 약 1초 안에 `REG_SYNC_T.SYNC_REG` 행 생성(REGISTERED), 값 변경 → 행 갱신(CHANGED).
  - 전체 교체: Item 추가·삭제·이름 변경(삭제 + 추가) 뒤 `SYNC_ITEM`이 지금 Item과 같음, Item 0개면 MERGE + DELETE만.
  - `SYNC_REG` 권한 회수 → 실행 직전 대상 확인(`TARGET_UNRESOLVED`)으로 System 멈춤, `[Sync 멈춤]` 1통, 멈춘 동안 두 건 저장해도 메일 추가 없음·대기(시도 횟수 0), S7 "멈춤" 태그 → S8 안내. 권한 복구 뒤 화면 [재개] → `make job JOB=sync-retry`가 0.06초에 `{"queued":2}` 응답 → worker가 반영.
  - ORA-01400 문장으로 두 건이 3번 실패(재시도 5분은 `NEXT_RUN_AT`을 당겨 `sync-retry`로 앞당김) → 다음 `sync-retry`가 `[Sync 실패] … · 2건` 1통, 그다음 호출은 0통, S7 실패 2 → `result=fail` → 화면 [재실행] 뒤 반영.
  - 새 버전에서 `jira` Input 삭제 → 발행 결과에 `SYNC_REF_MISSING` 경고, Sync 탭 문제 상태 안내, 실행은 계속(빠진 Input은 저장된 값). 이 상태의 테스트 실행은 422 `BIND_NOT_ALLOWED`(저장과 같은 검사)로 거절되고 화면에 문장 번호와 함께 보임.
  - 확인 중 고친 화면 버그(테스트 먼저): 공통 Input 바인드의 `sectionKey`가 `"common"`이어서 바인드 표에서 빠지던 것, 실패 오류 칸이 줄바꿈되던 것(한 줄 줄임표). 새 Sync 화면의 `Alert`는 `message` 대신 `title`(antd 경고).
  - 확인 중 본 것: 실패 메일과 실행 결과의 ORA 메시지에 드라이버가 붙인 `\nHelp: https://docs.oracle.com/…` 줄이 그대로 들어가 메일의 "한 건 한 줄"이 두 줄이 됨. 사용자 결정(2026-11-05)으로 이번 단계에서 고침: `execute_sync`가 `SyncDbError`를 만들 때 그 줄을 잘라 실행 기록·멈춤·실패 메일·테스트 실행이 모두 한 줄 ORA 메시지를 씀(db 테스트 먼저). 이미 저장된 확인용 기록은 그대로 둠.
- 2026-11-05: 사용자 확인으로 단계 완료.

## 남은 일
- 4에서 테스트하지 않은 것: "모든 문장이 시작할 때 읽은 같은 값을 씀"은 값을 한 번 읽는 구조로만 보장한다(경쟁 테스트 "요청 번호를 값보다 먼저 읽음"이 값 읽기 시점을 다룸).
- 지금까지의 변경은 커밋하지 않았다(단계 완료 때 사용자 확인 후 커밋).
