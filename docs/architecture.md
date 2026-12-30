# Architecture

## 목차

| 절 | 언제 읽는가 |
|---|---|
| [구성](#구성) | 전체 구성도 |
| [Frontend](#frontend) | 앱 구조, 포털 iframe |
| [Backend 모듈](#backend-모듈) | 모듈 책임, 새 모듈의 자리 |
| [배치 작업 (Airflow → Backend)](#배치-작업-airflow--backend) | `/internal/jobs/*` 6종, 주기 |
| [로그](#로그) | Backend 로그 파일, 요청 ID, 남기는 것과 남기지 않는 것 |
| [연동 가정](#연동-가정) | 외부 시스템에 대해 가정한 것 |
| [개발·검증 환경](#개발검증-환경) | 로컬과 회사 환경의 차이, 이관 |


## 구성

```mermaid
flowchart LR
    Portal["기존 사내 포털<br/>(SSO 로그인)"] -- iframe + 사용자 ID --> FE["Frontend<br/>React (TypeScript)"]
    FE -- REST --> BE["Backend<br/>FastAPI (신규 서비스)"]
    BE -- python-oracledb<br/>동기 풀 --> DB[("Oracle 19c<br/>부서 DB (서비스 계정)")]
    Airflow -- "POST /internal/jobs/*" --> BE
    BE -- INSERT --> Mail[("메일 발송 테이블")]
    DB -. 읽기 전용 View .- ERP[("전사 Project / Milestone")]
    DB -. 읽기 전용 View .- HR[("인사 테이블")]
    Owners["각 System"] -- "SELECT V_REG_*" --> DB
    BE -- "Sync Query (INSERT/UPDATE/MERGE)" --> OwnerTbl[("각 System 운영 테이블<br/>(부서 DB의 System 스키마)")]
```

| 구성요소 | 선택 | 근거 |
|---|---|---|
| Frontend | React + TypeScript, 포털 안에 iframe으로 삽입 | [ADR-0002](adr/0002-iframe-and-separate-backend.md) |
| Backend | FastAPI 신규 서비스, 동기 `def` 엔드포인트, Python 3.10 | [ADR-0002](adr/0002-iframe-and-separate-backend.md), [ADR-0023](adr/0023-python-310-runtime.md) |
| DB 접근 | python-oracledb(thin) + 직접 작성한 SQL Repository, ORM 미사용 | [ADR-0001](adr/0001-python-oracledb-without-orm.md) |
| 스키마 변경 | 번호 SQL 파일(`V001__init.sql` …)을 수동으로 적용하고 `SCHEMA_VERSION`에 기록 | |
| 배치 | Airflow DAG가 Backend 내부 API를 호출 | [ADR-0004](adr/0004-airflow-calls-backend.md) |
| 메일 | 메일 발송 테이블에 INSERT (발송은 기존 인프라가 담당) | |

## Frontend

| 항목 | 선택 | 비고 |
|---|---|---|
| UI 라이브러리 | Ant Design | 톤과 컴포넌트는 [ui/style.md](ui/style.md) |
| 서버 상태 | TanStack Query | |
| 라우팅 | React Router | 화면과 라우트는 [screens.md](screens.md) |
| 폼 | react-hook-form | `INPUT_TYPE_ATTR_DEF` 기반 동적 폼 |
| 의존 그래프 | React Flow + dagre | 선행 → 후행을 왼쪽에서 오른쪽으로 자동 배치 |

- **포털 연동**([ADR-0022](adr/0022-portal-integration-contract.md)): 포털 `/common/v3/reg/<앱 경로>`가 iframe src `<앱 경로>?…&userId=`로 넘어온다. 앱은 `userId`를 메모리에 두고 주소에서 지운다. iframe 높이는 100% 고정이고 앱 안에서 스크롤한다. 라우트가 바뀔 때마다 `postMessage`(`reg:route`, `userId` 제외)로 앱 경로를 알리고, 포털은 `replaceState`로 주소창을 맞춘다.
- **서빙 경로**([ADR-0045](adr/0045-serve-under-base-path.md)): 운영 front는 `/registration` 아래에서 서빙하고(빌드 시점 `VITE_BASE_PATH`), ingress가 앞부분을 떼고 넘긴다. 앱 안의 경로는 모두 base 없는 앱 경로이고, base는 Vite(asset)·React Router `basename`(이동)·`src/app/basePath.ts`(`fetch`, `window.location`)에서만 붙이고 뗀다. 회사 쪽 요청 사항은 [company-handoff.md](company-handoff.md).
- **System 페이지 팝업 진입**([ADR-0037](adr/0037-system-page-popup-embed.md)): 각 System 페이지가 포털을 거치지 않고 `<앱 호스트>/embed/registration?…&userId=`를 팝업 iframe으로 연다. 그 페이지는 embed 모드(메뉴 없음, 경로 알림 없음, S5·S12만 열림)로 뜬다([screens.md](ui/screens.md#s5-e-system-페이지-팝업-진입)).
- 목록 화면의 필터, 정렬, 스크롤 상태는 URL 쿼리에 보관한다. 브라우저 뒤로 가기에 의존하지 않고, 화면 안의 [← 목록] 링크로 복원한다.

## Backend 모듈

| 모듈 | 책임 |
|---|---|
| **auth adapter** | `X-User-Id` 헤더에서 사용자 ID를 꺼내 `V_HR_USER`로 사용자를 조회하고(없으면 401), 사용자 ID가 `V_ADMIN`에 있으면 ADMIN으로 판별한다(팀과 무관. 회사 DB에서는 role `SYSTEM_ADMIN` 사용자, `db/company/006_admin_view.sql`). `/admin/*`은 ADMIN만 호출할 수 있다. ID는 포털이 iframe src 쿼리로 넘긴 값이고 위조 위험은 받아들였다([ADR-0022](adr/0022-portal-integration-contract.md)). 서명된 토큰으로 바뀌면 이 모듈만 바꾼다. |
| **트랜잭션 경계** (`app/db.py`) | 요청 하나 = 연결 하나 = 트랜잭션 하나. `unit_of_work(pool)`가 커밋·롤백·연결 반환을 맡고, `get_conn`(모든 라우트에서 `scope="function"`)과 job runner가 이를 쓴다. 엔드포인트가 끝나면 **응답 전에 커밋**하므로 2xx는 커밋된 뒤에만 나간다. 커밋 뒤에 할 일은 `after_commit(conn, fn)`으로 등록하고, 커밋에 성공했을 때만 실행된다(실패해도 응답은 그대로이므로 놓쳐도 회복되는 일만 맡긴다). [ADR-0034](adr/0034-commit-before-response-and-after-commit.md) |
| **screen queries** | 화면 단위 조회 API의 조합과 계산(추천, 칸 우선순위, 표시명). [ADR-0018](adr/0018-screen-level-read-apis.md) |
| **repositories** | 테이블 단위 SQL. 결과는 Pydantic 모델로 변환한다. |
| **query executor** | ADMIN Query와 Sync Query를 실행하는 유일한 경로. SELECT/WITH만 허용하고(Sync Query의 SYNC 용도만 쓰기 문장 목록, 30초, [ADR-0033](adr/0033-sync-query-writes-to-system-db.md)), 바인드 변수는 화이트리스트 방식, 타임아웃 5초, 최대 1000행으로 제한한다. [ADR-0005](adr/0005-admin-query-execution-policy.md) |
| **status engine** | `compute_status(reg)` 한 곳에서 상태와 누락 수를 계산하고, 바뀌면 저장과 이력 기록을 함께 한다. [ADR-0009](adr/0009-stored-status-single-engine.md) |
| **link sync** | 선행 값이 바뀌면 후행 Registration의 Link 값을 갱신하고(연쇄 전파), 비어 있는 Prefill 칸을 채우고, 상태를 다시 계산한다. 호출 경로는 spec의 '동기화 시점'이며, 원래 작업과 같은 트랜잭션에서 실행한다. [ADR-0010](adr/0010-materialize-link-values.md) |
| **default resolver** | 값 칸이 생길 때 기본값(고정 값 또는 쿼리)을 채운다. 참조 `:in_*`가 비어 채우지 못한 칸은, 저장 시 참조 값이 채워지고 칸이 비어 있으면 채운다. |
| **action plugins** | Checkbox Action. SQL Action은 query executor를 거치고, 외부 API(Jira 등)는 코드 플러그인으로 처리한다. [ADR-0014](adr/0014-checkbox-actions-sql-and-plugins.md) |
| **option APIs** (`app/option_apis/`) | Dropdown·Button의 옵션 출처 `API`. 코드에 등록된 외부 조회(Jira Project·Issue Type 목록 등)이고, query executor를 거치지 않는 별도 출처다. 연결 정보는 환경 설정에서만 읽는다. `/runtime/options`와 옵션 API 테스트는 정의와 참조 값을 읽은 뒤 **DB 연결을 돌려주고** 호출한다(외부 장애가 요청 pool을 붙잡지 않게). 저장 재확인은 저장 트랜잭션 안에서 호출하고, 저장 한 번 안에서 같은 인자의 결과를 재사용하며 실패한 Jira 연결은 다시 부르지 않는다. [spec.md](spec.md#옵션-api), [ADR-0042](adr/0042-predefined-option-apis.md) |
| **versioning** | System Version의 Draft 생성, 발행, 일괄 적용(미리보기 포함). [ADR-0008](adr/0008-input-definition-versioning.md) |
| **sync runner** | Sync Query 실행([spec.md](spec.md#sync-query), [ADR-0033](adr/0033-sync-query-writes-to-system-db.md)). ① 상태 재계산이 `R_REGISTRATION` 행을 먼저 `FOR UPDATE`로 잠그고 읽은 값으로 상태를 판정해 갱신한 뒤, 같은 트랜잭션에서 그 값으로 반영 대상 값의 지문을 계산해 트리거 조건이면 `SYNC_STATE`를 MERGE한다(요청 번호 +1, 지문, 시도 횟수 0. [spec.md](spec.md#registration-status)). 잠근 뒤에 읽으므로 동시에 온 저장이 옛 값으로 상태나 지문을 덮어쓰지 않는다. 그리고 System이 Sync 멈춤이 아니면 `after_commit(conn, …)`으로 그 Registration ID를 Sync worker에 넘기도록 등록한다([ADR-0034](adr/0034-commit-before-response-and-after-commit.md)). ② **Sync worker**는 Backend 프로세스 안의 thread pool과 크기가 정해진 queue다(uvicorn 프로세스마다 하나, Airflow와 무관). 넘기기는 기다리지 않는 put이고 queue가 가득 차면 버린다(`sync-retry`가 처리). queue에 이미 있는 Registration ID는 다시 넣지 않는다. 크기는 환경 변수로 받는다: `SYNC_WORKERS`(thread 수, 기본 2. 0이면 Sync pool과 worker를 띄우지 않아 저장해도 Sync가 실행되지 않는다. db 테스트가 실행기를 직접 부르려고 쓴다), `SYNC_QUEUE_SIZE`(기본 1000). Sync용 연결은 요청용과 다른 pool(같은 계정, 최대 `SYNC_WORKERS` × 2: 시도마다 실행 연결과 관리 연결)에서 받아 요청을 굶기지 않는다. ③ 실행 연결이 `SYNC_REG_LOCK` 행을 `FOR UPDATE SKIP LOCKED`로 잡는다. 행이 없으면 INSERT해 커밋한 뒤 다시 잡는다(다른 worker가 동시에 만들어 ORA-00001이면 이미 있는 것으로 본다). 못 잡으면 다른 시도가 이 Registration을 실행 중이므로 그대로 끝낸다(그 시도가 ⑦에서 남은 요청을 본다). ④ 관리 연결이 `SYNC_STATE`와 System의 Sync 멈춤 여부를 읽어, 반영할 것이 없거나, 실패로 멈췄거나, 실행 시각 전이거나, System이 멈춤이면 잠금을 풀고 끝낸다(시도 기록 없음). 아니면 이때 읽은 요청 번호를 이 시도의 `r`로 정하고, `SYNC_RUN`(`REQ_SEQ = r`)을 RUNNING으로 넣고 `SYNC_STATE.LAST_RUN_ID`를 그 시도로 바꿔 바로 커밋한다. `r`을 실행 직전 확인과 값 읽기보다 **먼저** 정한다: 확인이나 값 읽기 뒤에 읽으면, 그 사이에 커밋된 요청(INCOMPLETE를 보고 건너뛰려는 순간 IN_PROGRESS가 된 저장, 또는 옛 값을 읽은 뒤의 저장)을 반영한 것으로 적게 된다. 먼저 정하면 더 새 상태·값을 읽을 뿐이고 남는 요청은 한 번 더 실행된다. ⑤ 실행 연결이 실행 직전 확인과 대상 재확인을 하고 최신 정의·값을 한 번 읽는다. 건너뜀이면 반영 번호를 `GREATEST(DONE_SEQ, r)`로 올리고 `SYNC_RUN` SKIPPED로 커밋한다. 아니면 query executor SYNC 용도로 실행한다(전체 30초, 매 호출 전에 `call_timeout`을 남은 시간으로 건다). 모든 Sync 문장이 끝난 **뒤에**, 커밋 바로 전에 `SYNC_STATE`(`DONE_SEQ = GREATEST(DONE_SEQ, r)`, 시도 횟수 0)와 `SYNC_RUN` OK를 갱신하고 커밋해 잠금을 푼다. `SYNC_STATE` 행 잠금을 마지막에 잡으므로 PM 저장의 MERGE는 커밋 한 번만큼만 기다린다. ⑥ 실패하면 롤백한다(잠금이 풀림. 제한 시간 초과면 driver가 연결을 이미 끊었다). 롤백과 아래 처리 사이에 다른 worker가 잠금을 잡고 시작할 수 있으므로, 관리 연결의 처리는 모두 조건부 UPDATE 한 번이고 조건이 맞지 않으면 자기 `SYNC_RUN`만 FAIL로 닫는다. System 멈춤 오류(spec → Sync Query)이면 `SYS_SYSTEM`의 멈춤 칸을 `SYNC_STOP_AT IS NULL`일 때만 채우고, 1행이 바뀐 시도만 같은 트랜잭션에서 `[Sync 멈춤]` 메일을 넣는다. `SYNC_STATE`는 바꾸지 않는다(요청은 대기로 남음). 그 밖의 오류는 `UPDATE SYNC_STATE … WHERE REG_ID = :id AND LAST_RUN_ID = :run AND DONE_SEQ < :r`로 처리한다: 그사이 요청 번호가 `r`보다 커졌으면 시도 횟수 0·바로 실행, 아니면 시도 횟수 +1과 5분 뒤, 또는 3번째면 실패로 멈춤(실패 메일 대기 `FAIL_MAIL_YN = 'N'`). 0행이면 그사이 다른 시도가 시작했거나 반영한 것이다. `sync-retry`의 끊긴 시도 처리도 같은 조건을 쓴다. ⑦ 잠금을 **푼 뒤에** `SYNC_STATE`를 다시 읽어, 실행 시각이 된 남은 요청이 있으면 ③부터 다시 한다. 잠금을 쥔 채 확인하면 lost wakeup이 생긴다: 확인과 잠금 해제 사이에 커밋된 저장의 넘기기가 ③에서 잠금을 못 잡고 끝나, 그 요청이 다음 `sync-retry`까지 늦어진다. 풀고 나서 확인하면, 넘겨받은 쪽이 잠금을 못 잡은 경우 그 요청은 이미 커밋되어 있고 잠금 해제는 그 뒤이므로 다시 읽을 때 반드시 보인다. 저장 트랜잭션은 잠금 행을 건드리지 않으므로 PM 저장은 기다리지 않는다. ⑧ 종료(lifespan 끝) 때는 새 넘기기를 받지 않고 진행 중인 시도만 최대 30초 기다린 뒤 pool을 닫는다. queue에 남은 건은 `SYNC_STATE`가 남아 있어 `sync-retry`가 처리하고, 끊긴 시도는 DB가 롤백하며 끊긴 시도 규칙(30분)으로 실패 1번이 된다. |
| **jobs** | `/internal/jobs/*`: 상태 일일 재계산, Project 자동 종료, Milestone 알람, Health Check, 이력 정리, Sync 재시도 |
| **job runner** | 화면에서 요청한 장시간 작업(전체 Health Check)을 백그라운드로 실행하고 `GET /jobs/{id}`로 진행률을 제공한다. 진행률은 `JOB_RUN`에 저장한다(D6). |

## 배치 작업 (Airflow → Backend)

| 작업 | 주기 | 내용 |
|---|---|---|
| `recompute-status` | 매일 00:10 (KST) | 모든 Registration의 상태를 다시 계산한다. 날짜가 지나 DONE이 된 건과 전사 데이터 변경을 반영한다. |
| `close-projects` | 매일, `recompute-status`가 끝난 뒤(같은 DAG의 다음 task) | 자동 종료 조건([spec.md](spec.md) → Project Status)을 채운 진행 중 Project를 종료한다. 저장된 Registration Status를 읽으므로 그날의 `recompute-status`가 끝난 뒤 실행한다. |
| `milestone-alarm` | 매일 08:00 (KST) | Alarm Rule과 전사 Milestone을 대조해 대상에게 메일을 INSERT한다. `NOTI_LOG`로 중복을 막는다. |
| `health-check` | 매시간 | IN_PROGRESS이면서 Health Check 쿼리가 있는 System의 Registration을 체크한다. |
| `purge-history` | 매일 | 90일이 지난 `HEALTH_HIST`, `JOB_RUN`, `SYNC_RUN`과, 삭제된 Registration의 `SYNC_STATE` 중 마지막 시도 뒤 90일이 지난 것을 삭제한다. |
| `sync-retry` | 5분마다 | 30분이 지났고 잠금이 풀린 RUNNING 시도를 실패 1번으로 처리하고(그 시도가 `LAST_RUN_ID`일 때만), 새로 "실패"가 된 건을 System별로 묶어 `[Sync 실패]` 메일 1통씩 넣은 뒤(메일과 "보냄" 표시가 같은 트랜잭션), 반영할 것이 남았고 실행 시각이 된 Registration(재시도, Sync worker에 넘기지 못한 건, 재개된 System의 건. Sync 멈춤인 System은 빼고)을 찾아 호출을 받은 프로세스의 Sync worker queue에 빈 자리만큼 넘긴 뒤 바로 응답한다. Sync Query를 요청 안에서 실행하지 않으므로 쌓인 건이 많아도 호출이 길어지지 않는다. 못 넘긴 건은 다음 호출이 가져간다. 겹쳐 호출해도 `SYNC_REG_LOCK`으로 한 Registration은 한 번에 하나만 실행된다. |

내부 API는 Airflow만 호출할 수 있도록 공유 토큰으로 보호한다.

부서 시스템과 개인이 호출하는 외부 조회 API(`/api/v1/ext/*`)는 읽기 전용이고, ADMIN이 API Client마다 발행한 API Token으로 보호한다(내부 API 토큰과 다름). 호출은 모두 `EXT_CALL_LOG`에 남긴다. 응답을 보낸 뒤 별도 연결로 쓰고, 실패해도 호출 결과는 그대로다. 전환 기간에는 공유 키(`EXTERNAL_API_TOKEN`)도 받고 `LEGACY` 클라이언트로 기록한다. 공유 키가 설정되지 않았거나 `LEGACY`가 사용 중지면 공유 키 호출을 거부한다. [ADR-0041](adr/0041-external-read-api-shared-token.md), [ADR-0050](adr/0050-ext-api-client-tokens.md)

**외부 조회 API 전용 인스턴스**: 같은 소스를 `EXT_ONLY=true`로 띄우면 `/api/v1/ext/*`와 `/healthz`만 등록한다. 화면용 API, API 문서(`/docs`, `/redoc`, `/openapi.json`. 부서 시스템에는 [ext-api-guide.md](ext-api-guide.md)를 준다), `/internal/jobs/*`, `/internal/dev/*`는 404이고(화면용 API는 `X-User-Id`만으로 사용자를 정하므로 포털 밖에 열지 않는다), Checkbox Action 플러그인·옵션 API·Sync worker도 띄우지 않는다. 사내 폐쇄망에서 같은 DB로 외부 조회 API를 제공할 때 쓴다([폐쇄망 외부 조회 API 인스턴스](#폐쇄망-외부-조회-api-인스턴스), [P9zzx](plan/P9zzx-ext-only-instance.md)). 어느 환경으로 들어온 호출인지는 `EXT_CALL_LOG.REQUEST_HOST`(요청의 Host)로 구분한다.

**`EXT_ONLY`는 폐쇄망 인스턴스 전용이다. `true`는 폐쇄망에서만 넣는다.** 운영 Backend에 켜면 우리 프론트가 부르는 화면용 API, Airflow가 부르는 `/internal/jobs/*`, Sync worker까지 모두 멈춘다. 운영에서 외부 호출자가 외부 조회 API만 쓰게 하려면 이 환경변수 대신 공용 Backend Ingress 경로를 바꾼다([company-handoff.md 6절](company-handoff.md#6-공용-backend-https-ingress에서-화면용-api-막기--2026-12-24-요청-보류)).

## 로그

Backend 로그는 표준 출력(stderr, `kubectl logs`로 보인다)에 쓰고, 환경 변수 `LOG_DIR`가 있으면 같은 줄을 파일에도 쓴다(`app/logging_config.py`, [plan/P12-logging.md](plan/P12-logging.md)). 줄 모양: `2026-12-14 09:00:00.123 INFO [요청 ID] 로거 이름 메시지`. 시각은 KST다.

- **파일**: `$LOG_DIR/registration-YYYY-MM-DD.log`. 날짜는 그 줄을 쓴 실제 시각의 KST 날짜다(`app.clock`의 고정 날짜를 따르지 않는다). 자정 직후에 늦게 넘어온 전날 줄은 새 날짜 파일에 쓴다(지난 파일을 다시 만들지 않는다). 파일 이름을 바꾸지 않고 날짜 이름 파일에 이어 쓰므로 프로세스가 여럿이어도 깨지지 않는다. `LOG_DIR`를 만들거나 쓸 수 없으면 시작할 때 멈춘다.
- **정리**: 새 날짜 파일을 열 때(시작 포함) 백그라운드 thread가 한다. 지난 달들의 일별 파일을 달마다 `registration-YYYY-MM.tar.gz`로 묶고 원본을 지운다. 이번 달 기준 4개월 이상 지난 달(이번 달이 12월이면 8월과 그 이전)의 압축·일별 파일을 지운다. `$LOG_DIR/.housekeeping.lock`(`flock`)을 잡은 프로세스 하나만 한다.
- **요청 ID**: 요청마다 만들어 응답 헤더 `X-Request-Id`로 돌려주고, 그 요청에서 찍힌 모든 줄에 붙인다. 요청 밖(Sync worker, job runner thread, 시작·종료)의 줄은 `-`다.
- **남기는 것**: 요청마다 한 줄(method, 경로, 상태 코드, 걸린 시간, 사용자 ID. `/healthz` 제외. 걸린 시간에는 응답 뒤 같은 요청에서 도는 background task(전체 Health Check 시작 등)가 들어간다), 처리되지 않은 예외의 traceback, 오류 응답의 상태·코드·메시지·fields, 화면에는 빈 값이나 실패 문구로만 보이는 실패(Query executor 거부·시간 초과·SQL 오류, 옵션 API 실패, Action 플러그인 실패), 배치 작업의 시작·끝·실패, Sync 시도 중 예외, after-commit 작업 실패, 메일 수신자 제외.
- **남기지 않는 것**: 입력값 내용, 토큰, ADMIN SQL 전문, 요청 query string.

## 연동 가정

- 외부 테이블은 모두 `V_` 접두어의 읽기 전용 View 뒤에 둔다(물리 이름은 `R_V_…`, [ADR-0021](adr/0021-r-prefix-for-db-objects.md)). 실제 이름이 확정되면 View만 다시 정의한다.
- 전사 DB와 연결된 테이블에는 쓰지 않는다. [ADR-0003](adr/0003-snapshot-erp-project.md)
- 메일의 링크는 `MAIL_LINK_BASE`(포털 `…/common/v3/reg`) 뒤에 앱 경로를 인코딩하지 않고 그대로 붙인 형태다. 포털이 이 경로를 iframe의 src로 넘긴다. [ADR-0022](adr/0022-portal-integration-contract.md)

## 개발·검증 환경

이 환경에서 개발하고 동작을 확인한 뒤 회사 환경으로 옮긴다. 로컬 환경은 docker compose 하나로 전체를 띄운다. [ADR-0019](adr/0019-local-container-env-21c-xe.md)

| 서비스 | 구성 | 비고 |
|---|---|---|
| `oracle` | `gvenzl/oracle-xe:21` (PDB `XEPDB1`), 볼륨으로 데이터 유지 | 운영은 19c다. 19c에 없는 기능은 쓰지 않는다. |
| `db-init` | 마이그레이션(`db/migrations`) 적용 후, 개발용 stub(`db/dev`)과 seed 적용 | stub은 외부 테이블(`V_ERP_*`, `V_HR_USER`, `PRODUCT_TYPE`, 메일 발송 테이블)을 흉내 낸다. |
| `backend` | FastAPI (uvicorn), Python 3.10 | 접속 정보, 내부 API 토큰은 환경 변수로 받는다. |
| `frontend` | Vite 개발 서버, 또는 빌드 결과를 정적 서빙 | 포털이 없으므로 사용자 ID를 고르는 개발용 셸 페이지가 iframe으로 앱을 띄운다. |
| `backend-e2e` · `frontend-e2e` | 위와 같은 앱, 스키마 `REG_E2E`, 포트 8001 · 5174 (compose profile `e2e`) | E2E 전용. `make e2e*`가 띄우고, E2E는 `REG_E2E`만 초기화한다([P9zy](plan/P9zy-e2e-schema.md)). |

- **로컬 스키마**: `REG`(화면 확인, `make db-reset`), `REG_TEST`(Backend DB 테스트, D9), `REG_E2E`(E2E), `REG_OWNER`(owner View 확인용 계정), `REG_SYNC_T`(Sync Query 대상). `REG` 밖의 계정은 `db/docker-init/`이 XE 볼륨을 처음 만들 때 만든다.

- **19c 호환 규칙**: JSON 데이터 타입, SQL 매크로, Blockchain 테이블처럼 20c 이후에 나온 기능은 쓰지 않는다. 식별자는 30자 이내로 짓는다([erd.md](erd.md)).
- **Python 3.10 호환 규칙**: 회사 Backend 런타임이 Python 3.10이다. 3.11 이후에 나온 기능(`enum.StrEnum`, `datetime.UTC`, `tomllib`, `typing.Self`, `except*`, `asyncio.TaskGroup`, `type X = …` 같은 문법)은 쓰지 않는다. `StrEnum`은 `app.compat.StrEnum`을 쓴다. ruff `target-version`은 `py310`이다. [ADR-0023](adr/0023-python-310-runtime.md)
- **객체 이름 접두어**: 회사 DB는 공유 스키마라서 우리가 만드는 테이블·View·제약조건·인덱스 이름은 모두 `R_`로 시작한다. [ADR-0021](adr/0021-r-prefix-for-db-objects.md)
- Airflow는 로컬에 띄우지 않는다. 대신 `/internal/jobs/*`를 직접 호출하는 스크립트로 배치를 검증한다.

### 회사 환경으로 이관

코드와 마이그레이션 SQL은 그대로 쓰고, 아래 항목만 바꾼다.

| 항목 | 로컬 | 회사 |
|---|---|---|
| Python 패키지 설치 (둘 다 Python 3.10) | `uv sync` (`backend/uv.lock`) | `pip install -r backend/requirements.txt` (`make requirements`로 `uv.lock`에서 생성, 의존성을 바꾸면 다시 생성) |
| DB 접속 (DSN, 계정) | 컨테이너 XE | 부서 19c DB 서비스 계정 (환경 변수) |
| 외부 테이블 | `db/dev`의 stub 테이블과 `V_` View | 실제 전사·인사 테이블을 가리키도록 `V_` View만 다시 정의 |
| 메일 | stub 테이블에 INSERT만 함 | 실제 메일 발송 테이블 |
| 메일 링크 앞부분 (`MAIL_LINK_BASE`, 뒤에 앱 경로를 그대로 붙임) | dev-shell `http://localhost:5173/dev-shell/reg` | `https://<portal>/common/v3/reg` |
| 경로 알림 대상 (`VITE_PORTAL_ORIGIN`, Frontend 빌드 시점) | 없음(같은 origin의 dev-shell) | 포털 origin `https://<portal>` |
| 서빙 경로 (`VITE_BASE_PATH`, Frontend 빌드 시점, [ADR-0045](adr/0045-serve-under-base-path.md)) | 없음(`/`) | prod `/registration/`, dev 없음(`/`) |
| 사용자 ID | 개발용 셸 페이지에서 선택 | 포털이 iframe src 쿼리 `userId`로 넘김 (auth adapter) |
| 배치 | 스크립트로 내부 API 호출 | Airflow DAG |
| Jira 연동 (`JIRA_BASE_URL`, `JIRA_TOKEN`) | 없음(Jira 플러그인 미등록) | Jira Server 주소, `at.sec` 계정의 PAT |
| Jira 옵션 API 연결 (`JIRA_INSTANCES`=`JIRA_A,JIRA_B,…`, 키마다 `JIRA_A_URL`, `JIRA_A_NAME`, `JIRA_A_TOKEN`) | 가짜 연결 2개(로컬 설정에서만 등록되는 가짜 옵션 API) | Jira Data Center(10.3 이상) 5개의 주소, 표시 이름, `at.sec` PAT. 목록에 있는 키의 URL·토큰이 없으면 시작할 때 멈춘다. **연결 키는 저장된 값에 들어가므로 바꾸지 않는다.** Checkbox용 `JIRA_BASE_URL`과는 따로다 |
| 로그 파일 (`LOG_DIR`, [로그](#로그)) | 없음(표준 출력만) | PVC 마운트 경로 `/logs`. 컨테이너 사용자가 쓸 수 있어야 한다. |
| 외부 조회 API 토큰 암호화 키 (`EXT_TOKEN_KEY`, Fernet 키, [ADR-0050](adr/0050-ext-api-client-tokens.md)) | 로컬 전용 고정 키(compose 기본값) | k8s Secret. 한 번 만들고 바꾸지 않는다(바꾸면 그 전 토큰을 [보기]로 볼 수 없다. 인증은 그대로). 비어 있으면 토큰 발급·보기만 막힌다 |
| 외부 조회 API 브라우저 허용 origin (`CORS_ALLOWED_ORIGINS`, 콤마 구분, [ADR-0043](adr/0043-ext-api-browser-cors.md)) | 예시 2개(`https://dept-tool-a.example.com`, `https://dept-tool-b.example.com`). localhost는 설정 없이 늘 허용 | 부서 시스템 origin. 비밀이 아니므로 k8s ConfigMap에 넣는다. 바꾸면 Pod를 재시작한다(시작할 때 읽음). Ingress에서는 CORS를 켜지 않는다(헤더가 두 번 붙으면 브라우저가 거부) |
| 외부 조회 API 전용 (`EXT_ONLY`) | 없음(`false`) | 폐쇄망 인스턴스 전용. 운영 Backend는 넣지 않는다(`false`. 켜면 화면·배치·Sync가 멈춘다). 폐쇄망 인스턴스만 `true`([아래](#폐쇄망-외부-조회-api-인스턴스)). 운영의 화면용 API 제한은 Ingress로 한다([company-handoff.md 6절](company-handoff.md#6-공용-backend-https-ingress에서-화면용-api-막기--2026-12-24-요청-보류)) |
| System 담당자 계정 | `REG_OWNER`(docker-init이 만들고 `db/dev`가 View 권한을 줌) | 담당자 계정마다 `db/grants/owner_views.sql` 템플릿으로 권한 부여 |

- 이관할 때는 `db/dev`를 적용하지 않는다. 마이그레이션 적용 후 스모크 테스트로 확인한다.

#### 폐쇄망 외부 조회 API 인스턴스

폐쇄망은 k8s가 아니고 Linux에서 명령어로 띄운다. 운영과 같은 Oracle DB·계정에 접속한다. `backend/`에서 `pip install -r requirements.txt`(Python 3.10) 뒤:

```bash
EXT_ONLY=true \
DB_DSN=<운영과 같은 DSN> DB_USER=<계정> DB_PASSWORD=<비밀번호> \
INTERNAL_API_TOKEN=<Airflow 토큰과 다른 임의 값> \
EXTERNAL_API_TOKEN=<운영과 같은 공유 키> \
CORS_ALLOWED_ORIGINS=<폐쇄망 부서 시스템 origin, 콤마 구분> \
LOG_DIR=<로그 경로> \
uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8000
```

- 설정을 파일로 둘 때: 앱은 `.env`를 직접 읽지 않으므로 uvicorn에 넘긴다. 예시 [backend/ext-only.env.example](../backend/ext-only.env.example)을 `backend/ext-only.env`로 복사해 값을 채우고(`ext-only.env`는 git이 무시한다, 저장소의 로컬 `.env`와 따로 둔다) `chmod 600`으로 막은 뒤 `uvicorn app.main:create_app --factory --env-file ext-only.env --host 0.0.0.0 --port 8000`. 셸에 같은 이름의 변수가 이미 있으면 파일보다 셸 값이 먼저다(`EXT_ONLY`가 셸에 `false`로 남아 있으면 화면용 API가 열린다).
- **`EXT_ONLY=true`를 빠뜨리면 화면용 API가 모두 열린다.** 띄운 뒤 `curl -i http://<host>:8000/api/v1/me`가 404인지 확인한다.
- `EXTERNAL_API_TOKEN`은 운영과 같은 공유 키를 넣는다(사용자 결정 2026-12-24). 전환 기간에는 공유 키로 부르는 부서 시스템도 폐쇄망에서 통하고 `LEGACY`로 기록된다. 전환이 끝나 운영에서 비울 때 폐쇄망 설정에서도 비운다. `LEGACY` 행을 사용 중지하면 두 인스턴스 모두 바로 막힌다(같은 DB).
- `INTERNAL_API_TOKEN`은 필수 설정이라 넣지만 이 인스턴스에서는 쓰지 않는다. `EXT_TOKEN_KEY`, `JIRA_*`, `MAIL_LINK_BASE`는 넣지 않는다(토큰 인증에 `EXT_TOKEN_KEY`는 필요 없다). `SYNC_WORKERS`는 무시된다.
- 요청 pool(`DB_POOL_MAX`, 기본 10)만큼 운영 DB 연결이 늘어난다.
- 토큰은 S13에서 발급한 것이 그대로 통하고, 호출 기록은 같은 `EXT_CALL_LOG`에 `REQUEST_HOST`로 구분되어 남는다.

#### 실제 테이블 확정 전: 가정 테이블로 먼저 띄우기

외부 테이블의 실제 이름이 정해지기 전에도 회사 환경에서 동작을 확인할 수 있도록, 마이그레이션 다음에 `db/company/001_assumed_external.sql`을 한 번 직접 적용한다. 이 파일은 가정 테이블과 그 위의 `V_` View를 만든다. 초기 데이터(사용자, Product Type) INSERT 예시는 파일 끝에 주석으로 있다. ADMIN 목록 View `R_V_ADMIN`은 이 파일이 만들지 않는다. 회사에서는 `db/company/006_admin_view.sql`로 회사 role 테이블(`SDPUSER.TN_CF_USER`, `TN_CF_USER_ROLE`의 `SYSTEM_ADMIN`) 위에 만든다. 이 View를 먼저 만들고 백엔드를 배포한다(새 백엔드는 이 View를 읽는다). 예전 ADMIN 목록 테이블 `R_TMP_ADMIN`은 되돌릴 때를 위해 한동안 남겼다가 지운다.

| 외부 데이터 | 가정 테이블 | 앱이 읽는 곳 | 실제 테이블로 바꿀 때 |
|---|---|---|---|
| 인사 | `R_EXT_HR_USER` | `R_V_HR_USER` View | View만 다시 정의 |
| 전사 Project | `R_EXT_ERP_PROJECT` | `R_V_ERP_PROJECT` View | View만 다시 정의 |
| 전사 Milestone | `R_EXT_ERP_MILESTONE` | `R_V_ERP_MILESTONE` View | View만 다시 정의 |
| Block / Label 목록 | `R_EXT_BLOCK`, `R_EXT_LABEL` | ADMIN Query(S11 Sub Category 타입) | ADMIN Query의 SQL을 고침 |
| Product Type | `PRODUCT_TYPE`(접두어 없음) | 코드가 테이블 이름을 직접 씀: `backend/app/repositories/lookups.py`, `backend/app/repositories/defaults.py` | 실제 테이블이 이름·컬럼이 같으면 그대로, 다르면 이 두 곳을 고쳐 재배포 |
| 메일 발송 | `DEV_MAIL_OUTBOX`(접두어 없음) | 코드가 테이블 이름을 직접 씀: `backend/app/mail.py`(메일 adapter) | 이 한 곳을 고쳐 재배포 |

- `PRODUCT_TYPE`과 `DEV_MAIL_OUTBOX`는 코드가 그 이름을 쓰므로 접두어를 붙이지 않았다. 회사 DB에 `PRODUCT_TYPE`이 이미 있으면 그 `CREATE`는 건너뛴다.
- 가정 테이블의 `DEV_MAIL_OUTBOX`에 쌓인 메일은 발송되지 않는다.
- 회사 운영 배포본은 `mail.py`를 회사 `ANTS_EMAIL`에 쓰도록 고쳐 배포한다. 이 저장소에는 반영하지 않으므로 운영 이미지를 만들 때마다 그 수정을 다시 적용한다(사용자 결정, 2026-12-11. 현황은 [README.md](README.md) → 미결 사항).
- `RECIPIENT`에는 같은 내용의 메일 수신자를 `", "`로 이어 한 행으로 넣는다. 허용 도메인(`MAIL_ALLOWED_DOMAINS`, 기본 `samsung.com`, `partner.sec.co.kr`, `partner.samsung.com`)이 아닌 주소는 adapter가 뺀다([spec.md](spec.md) → 메일 수신자). 회사 테이블의 `RECIPIENT`는 길이 제한이 없어야 한다(CLOB).
- 교체를 마치면 쓰지 않게 된 가정 테이블을 지운다.
