# 진행 기록

[implementation-plan.md](implementation-plan.md)의 단계별 진행 상황을 기록한다. 계획은 그 문서에, **실제로 된 일**은 이 문서에 적는다.

- 단계를 마치면(완료 기준 통과 + 사용자 확인) 상태를 `완료`로 바꾸고, 완료 커밋에 `pN-done` 태그를 단다(로컬 태그, push 하지 않음).
- 단계마다 아래 세 가지를 남긴다: **문서와 달라진 점**(문서는 이미 고쳤고 여기에는 요약만), **남은 일**(다음 단계로 넘긴 것), **다음 단계 전에 정할 것**.

## 현황

| 단계 | 상태 | 완료일 | 태그 |
|---|---|---|---|
| P0 환경 | 완료 | 2026-09-29 | `p0-done` |
| P1 기반 | 완료 | 2026-09-30 | `p1-done` |
| P2 System 정의 | 완료 | 2026-09-30 | `p2-done` |
| P3 Project | 완료 | 2026-09-30 | `p3-done` |
| P4 Registration 기본 | 완료 | 2026-09-30 | `p4-done` |
| P4a 화면 시안 정렬 | 완료 | 2026-09-30 | `p4a-done` |
| P4b 입력 정의 구조 정리 | 완료 | 2026-10-01 | `p4b-done` |
| P5 Registration 확장 | 완료 | 2026-10-01 | `p5-done` |
| P6 선후행 · Link | 완료 | 2026-10-02 | `p6-done` |
| P7 기본 System · 추천 · 알람 | 완료 | 2026-10-02 | `p7-done` |
| P8 Health Check | 완료 | 2026-10-05 | `p8-done` |
| P9 일괄 적용 · 비교 · View | 완료 | 2026-10-06 | `p9-done` |
| P9a System Group | 완료 | 2026-10-13 | `p9a-done` |
| P9b 허브 화면 정리 | 완료 | 2026-10-13 | `p9b-done` |
| P9c System 편집 정리 | 완료 | 2026-10-13 | `p9c-done` |
| P9d 디자인 적용 | 완료 | 2026-10-13 | `p9d-done` |
| P10 이관 준비 | 대기 | | |
| P11 배치 연동 (Airflow) | 대기 | | |

## P0. 환경 셋업

**결과**: 빈 볼륨에서 `make up`, `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 28 · DB 통합 17 · Frontend 12), `make e2e`(5)가 통과했다.

**문서와 달라진 점**
- 결정 D1~D4, D8~D10 확정.
- 사용자를 확인할 수 없으면 401 `UNAUTHENTICATED`(api.md). 요청 본문 형식 오류의 `fields`는 `{ field, reason }`(api.md).
- 적용기 기록용 테이블(`SCHEMA_VERSION`, 로컬 전용 `DEV_SCRIPT_LOG`)은 공통 컬럼 예외(erd.md).
- 메일 stub `DEV_MAIL_OUTBOX`를 P0에서 만들었다(D8, 원래 P7).

**구현 메모**
- `db/dev`는 `stub/` → `seed/` 순으로 적용하고 `DEV_SCRIPT_LOG`에 기록한다. `db-init`은 미적용분만, `make db-reset`은 스키마를 비우고 전부 적용한다.
- 테스트 스키마 `REG_TEST`는 XE 볼륨을 처음 만들 때 `db/docker-init`이 만든다.
- Frontend는 `/me`를 `AppLayout` 안에서 조회한다(아직 다른 사용처가 없음).

**남은 일**
- `make job`은 있지만 `/internal/jobs/*`가 P7에 생기기 전까지는 404다.
- 부모 창에 알리는 경로에 `?userId=`가 들어 있다. 포털 연동 방식이 정해지면 뺄지 정한다.

**다음 단계 전에 정할 것**: D5(API 타입 공유, 추천 `openapi-typescript`).

## P1. 기반: 권한 · 기준 데이터 · ADMIN Query 실행기

**결과**: 빈 볼륨에서 `make up`, `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 86 · DB 통합 76 · Frontend 39), `make e2e`(P0 5 + P1 4)가 통과했다.

**문서와 달라진 점**
- D5 확정(`openapi-typescript`, `make gen-api`). openapi-typescript가 TypeScript 5를 요구해서 Frontend TypeScript를 6 → 5.9로 내렸다.
- `QUERY_REJECTED`의 `fields`는 `{ reason, detail }`이고, 사유는 `NOT_SELECT`, `MULTIPLE_STATEMENTS`, `FORBIDDEN_KEYWORD`, `BIND_NOT_ALLOWED`, `MISSING_COLUMN`, `TIMEOUT`, `SQL_ERROR`다(api.md). 실행 중 Oracle 오류와 닫히지 않은 따옴표·주석도 422 `SQL_ERROR`다.
- `POST /admin/queries/test`는 `{ purpose, sqlText, sampleProjectId?, sampleRevisionId? }`를 받는다. P1에서는 `:user_id`만 요청자로 바인딩하고 나머지는 NULL이다. 샘플 Project 선택은 P3에서 연결한다(api.md).
- 참조 중인 쿼리 삭제 409는 P1에서 Sub Category 타입의 목록 쿼리 참조로 먼저 생겼다(implementation-plan.md).
- Block·Label stub은 [Project, Revision]별 `DEV_BLOCK`, `DEV_LABEL`이다(erd.md).

**구현 메모**
- 실행기(`app/engine/query_executor.py`)는 주석을 지우고 문자열(`q'…'` 포함)과 따옴표 식별자를 가린 사본으로 검사한다. 금지 키워드: INSERT, UPDATE, DELETE, MERGE, DROP, CREATE, ALTER, TRUNCATE, GRANT, REVOKE, BEGIN, DECLARE, EXECUTE, EXEC, CALL, COMMIT, ROLLBACK, SAVEPOINT, LOCK. 추가 차단(DB link, DBMS_ 패키지 등)은 하지 않기로 했다.
- 타임아웃은 연결의 `call_timeout`으로 걸고, 끝나면 원래 값으로 되돌린다. thin 드라이버의 타임아웃 코드는 `DPY-4024`이고, 타임아웃 뒤에도 연결은 계속 쓸 수 있다.
- 실행기는 요청의 연결(같은 트랜잭션)에서 돈다.
- 코드 그룹 저장(`PUT /admin/codes/{group}`)은 그룹을 지우고 다시 넣는다. 그래서 행의 생성자·생성 시각이 저장 시점으로 바뀐다.
- DB 테스트는 테스트마다 테이블을 비우되, 마이그레이션이 넣은 시스템 코드(`CODE.SYSTEM_YN='Y'`)와 `INPUT_TYPE_ATTR_DEF`는 남긴다.
- 포털 iframe은 높이가 고정이라, 내용이 긴 대화상자는 본문만 스크롤하고 하단 버튼은 항상 보이게 했다.

**남은 일**
- System 문맥 검사(P System의 `:revision`, `:in_*` 대상)는 P2에서 추가한다. 빈 함수 자리는 두지 않았다.
- Sub Category 타입 삭제 시 Section 참조 검사는 P2, 확장 속성 삭제 시 값 검사는 P3에서 추가한다.
- `ADMIN_QUERY.RESULT_SPEC`, `LAST_TEST_AT`, `LAST_TEST_RESULT`는 테이블에만 있고 아직 쓰지 않는다.
- S11의 "팀별 과제명 · 관련 팀" 탭은 P3에서 채운다.

**다음 단계 전에 정할 것**: 없음(P2에 필요한 결정 항목 없음).

## P2. System 정의와 버전 (ADMIN)

**결과**: 빈 볼륨에서 `make up`, `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 142 · DB 통합 112 · Frontend 97), `make e2e`(P0 5 + P1 4 + P2 5)가 통과했다.

**문서와 달라진 점**
- Draft 저장·발행 검사는 400(형식) → 409(구조) → 422(쿼리 문맥) 순서이고, 앞 단계에 위반이 있으면 그 단계의 위반만 모두 돌려준다. `fields`는 `{ sectionKey, inputKey, reason, detail }`이다(api.md).
- API 추가: `GET /admin/versions/{vid}`(버전 정의 조회), `GET /users?q=`(사용자 검색, 최대 20명)(api.md).
- System을 만들면 빈 Draft가 함께 생긴다. Draft가 이미 있는데 `POST …/draft`를 부르면 409다(api.md).
- 공통 Section의 Input은 Item Section의 Input을 `:in_<key>`로 참조할 수 없고, `:item_name`도 쓸 수 없다(spec.md).
- Input Key·Section Key는 영문 소문자로 시작하는 소문자·숫자·밑줄 30자 이내다. `:in_<key>` 바인드 규칙에서 따라 나왔다(spec.md).
- 포맷터(`npx prettier --write`, `uv run ruff format`)만은 Bash로 코드 파일을 바꿔도 된다(CLAUDE.md).

**구현 메모**
- 검사는 `app/engine/draft_validator.py`(순수 함수, DB가 필요한 정보는 `DraftContext`로 받음), 변경 요약은 `app/engine/version_diff.py`다.
- 논리 Section·Input 행은 어떤 버전이 쓰는 동안만 남긴다. Draft를 저장하거나 폐기하면 아무 버전도 쓰지 않는 논리 행을 지워 Key를 다시 쓸 수 있게 한다. 그래서 발행된 적 없는 Input은 Draft 안에서 타입을 바꿀 수 있고, 발행된 Input만 고정된다(`TYPE_CHANGED` 등은 Draft가 아닌 버전에 쓰인 논리 행과 비교).
- System당 Draft 하나는 함수 기반 유일 인덱스(`UX_SYS_VERSION_DRAFT`)로 막는다.
- 속성은 `INPUT_TYPE_ATTR_DEF.SORT_ORDER` 순서로 돌려준다. CODE 종류 속성의 값은 `CODE`의 그룹(속성 키를 대문자로 바꾼 이름, 예: `option_source` → `OPTION_SOURCE`)에서 검사한다.
- ADMIN Query는 버전에 속하지 않으므로(ADR-0008), 편집기에서 쿼리 SQL을 고치고 저장하면 그 쿼리를 쓰는 모든 버전에 바로 반영된다. 공유 쿼리를 고칠 때(`PATCH /admin/queries/{id}`) 그 쿼리를 쓰는 모든 Draft·발행 버전의 쿼리 문맥을 다시 검사한다.
- S8 입력 정의 탭은 Draft가 있어도 [Draft | 발행 버전 vN]을 전환해 발행 버전의 라벨·설명·이름을 바로 고칠 수 있다(서버가 Draft에도 반영). 저장하지 않은 Draft 변경이 있으면 전환을 막는다.
- dev-shell은 앱이 알린 경로를 자기 URL에 남겨, 새로고침해도 같은 화면으로 돌아온다.
- E2E의 테스트 한 건 제한 시간은 90초다. Ant Design은 로딩이 끝난 버튼에 보이지 않는 로딩 아이콘을 남기기도 해서, 접근성 이름이 "loading 저장"이 될 수 있다. E2E는 버튼을 보이는 글자로 찾는다. 화면 읽기 프로그램이 "loading"을 함께 읽을 수 있는 작은 접근성 문제로 남긴다.

**남은 일**
- Scope 변경·System 삭제 시 Registration 검사는 P4, PR→P 선후행·연결 원본 참조 검사는 P6에서 추가한다.
- 발행 시 옛 버전을 RETIRED로 바꾸는 규칙(따르는 Registration 0건)은 Registration이 생기는 P9 일괄 적용과 함께 만든다. 지금은 옛 버전이 PUBLISHED로 남는다.
- 미리보기의 "샘플 Project 선택"과 옵션 쿼리 실행은 P3·P5에서 연결한다.
- 플러그인 Action의 `action_param.<name>` 속성은 `INPUT_TYPE_ATTR_DEF`에 아직 없다(P5).

**다음 단계 전에 정할 것**: 없음(P3에 필요한 결정 항목 없음).

## P3. Project · Revision · 허브

**결과**: 빈 볼륨에서 `make up`, `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 153 · DB 통합 150 · Frontend 122), `make e2e`(P0 5 + P1 4 + P2 5 + P3 4)가 통과했다.

**문서와 달라진 점**
- API 추가: `GET /projects?q=`(우리 Project 검색, 공통명·모든 Alias·코드, 최대 20건, 이름은 조회자 팀 표시명)(api.md).
- `GET /lookups`에 팀 목록(`V_HR_USER`의 팀)을 더했다. 관련 팀·팀별 과제명 저장 때 없는 팀 코드는 400이다(api.md).
- Project Code를 전사 코드로 바꾸면 SOURCE가 ERP, 전사에 없는 코드면 LOCAL이 되고, 우리 값은 덮어쓰지 않는다. 비교·재동기화 필드는 Project 이름·PLM 코드·PLM 이름·Product Type·BOI 코드다(spec.md, api.md).

**구현 메모**
- Revision 이름 정규화·표시명·전사 차이 계산은 `app/engine/project_rules.py`(순수 함수), 허브 조합은 `app/services/hub.py`다. 전사 Milestone은 전사 Revision 이름을 같은 방식으로 정규화해 맞춘다(`Evt 1` → `EVT1`).
- `erpDiff`는 SOURCE가 ERP인 Project만 계산한다.
- 쿼리 테스트 실행은 샘플 Project·Revision을 고르면 `:project_code`·`:revision`을 바인딩한다(P1에서 미룬 것). `:item_name`·`:in_*`는 P5의 샘플 Registration에서 채운다.
- 팀별 과제명 입력 칸은 모든 팀이 아니라 관련 팀, 이미 과제명이 있는 팀, [다른 팀 과제명 추가]로 고른 팀만 보여준다(팀 수가 많을 수 있음).
- seed에 화면 확인용 A칩(PRJ1, EVT0·EVT1, 관련 팀 SoC개발팀·검증팀, 검증팀 Alias "A칩")과 Product Type별 Milestone 체계가 다른 전사 Project 4건(PRJ1~PRJ4)을 넣었다.
- E2E는 전사 stub 값을 바꿀 때만 DB에 직접 쓴다(`e2e/helpers/db.ts`의 `execute`, stub 테이블 전용).
- 값이 있는 Project 확장 속성 정의는 삭제할 수 없다(409, 사용 중지를 안내). P1에서 미룬 규칙이다.

**남은 일**
- Project·Revision 삭제 규칙(요청자가 지울 수 있는 Registration만 있을 때, `dryRun`)과 Revision 추가·삭제·MTO 변경 시 상태 재계산은 P4에서 만든다. 지금은 조건 없이 지운다.
- "종료 제안" 배지는 P7, Revision 추가 시 PR Default System 자동 등록도 P7이다.
- 허브의 공통 System 칩·Revision 매트릭스 칸은 P4(등록 건), P7(추천)에서 채운다.

**다음 단계 전에 정할 것**: D7(테스트용 날짜 고정, 추천 `POST /internal/dev/clock`)은 P4 전에 정해야 한다.

## P4. Registration 기본: 생성 · 입력 폼 · 상태 엔진

**결과**: 빈 볼륨에서 `make up`, `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 185 · DB 통합 185 · Frontend 151), `make e2e`(P0 5 + P1 4 + P2 5 + P3 4 + P4 6)가 통과했다.

**문서와 달라진 점**
- D7 확정: `POST /internal/dev/clock`(`{date | null}`)은 `DEV_CLOCK_ENABLED`가 켜진 로컬에서만 라우트를 등록한다(implementation-plan.md, api.md).
- API 추가: `GET /systems/{id}/new-form?projectId=&revisionId=`(S4 입력 단계, Registration 없이 기본값이 채워진 폼)(api.md).
- `POST /registrations`·values `PATCH` 응답에 `warnings`(`DEFAULT_NOT_IN_OPTIONS`)를 더했다. 화면은 경고 메시지로 보여준다(api.md).
- 폼의 Input `attrs`는 정의와 같은 `[{key, values}]` 모양이고, `dependsOn`(기본값 쿼리가 기다리는 `:in_*` Input)을 더했다(api.md).
- Project·Revision `DELETE ?dryRun=true` 응답은 `{deletable, registrations:[{id, systemName, revisionName, deletable}]}`이다. 값 검증 실패 사유 코드를 api.md에 적었다.

**구현 메모**
- 상태 판정은 `app/engine/status_engine.py`의 `compute_status(RegFacts, today)`(순수 함수), 값 검증·정적 기본값은 `app/engine/value_rules.py`다. 서비스(`app/services/registrations.py`)의 `recompute`가 저장 상태와 다르면 `REGISTRATION`을 고치고 `REG_EVENT_HIST`(STATUS, 사유)를 남긴다.
- 값 저장은 모든 칸을 먼저 검증하고, 하나라도 틀리면 아무것도 저장하지 않는다(400, 칸별 사유). 그다음 Item 삭제 → Item 추가·복원(새 칸에 기본값) → 값 변경 → 기다리던 쿼리 기본값 순서로 처리한다.
- DEACTIVATED는 따로 플래그를 두지 않고 저장된 상태 자체로 판단한다(P5의 비활성화가 이 값을 쓴다).
- 등록 건이 있는 System은 Scope 변경·삭제가 409다(P2에서 미룬 규칙).
- S4의 [저장하고 등록]은 바꾼 칸이 없어도 누를 수 있다(필수가 모두 기본값인 System, ADR-0012). 저장 후 이동은 이탈 경고가 풀린 뒤에 한다.
- 날짜 고정은 backend 프로세스 메모리에 있다. 로컬 compose는 worker 하나라서 문제없다. E2E는 테스트가 끝나면 고정을 푼다.
- 날짜만 바꿔서는 저장된 상태가 바뀌지 않는다. 이벤트(값 저장, MTO 변경 등)가 있어야 다시 계산한다. 매일 도는 재계산 배치는 P9다.

**남은 일**
- Block처럼 목록이 있는 Sub Category의 Item 고르기, 쿼리 옵션 목록, Action, 값 불러오기, 이력 화면, 비활성화, 삭제 화면은 P5다. P4 E2E의 MIN_ITEMS·Item 복원 시나리오는 User Defined Sub Category로 확인했다.
- Link 누락 판정과 동기화(`linkedUpdated`, `invalidated`)는 자리만 있고 P6에서 채운다.
- S4의 추천 카드·등록 계획 패널은 P6·P7이다.

**다음 단계 전에 정할 것**: 없음(P5에 필요한 결정 항목 없음).

## P4a. 화면 시안 정렬

**결과**: 빈 볼륨에서 `make up`, `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 185 · DB 통합 185 · Frontend 159), `make e2e`(P0 5 + P1 4 + P2 5 + P3 4 + P4 6)가 통과했다. S3·S4·S5·S7·S8·S11을 Playwright로 캡처해 캔버스 보드(F3·F4·F5·A1·A3·A4·A12)와 비교했다.

**문서와 달라진 점**
- 구현 계획에 "각 단계의 화면은 캔버스 시안 보드를 기준으로 구현한다"는 규칙과 P4a 단계를 더했다(implementation-plan.md).
- `system-candidates` 응답에 설명(`description`)과 담당자 이름(`ownerNames`)을 더했다(api.md). S4 표의 설명·담당 열에 쓴다.

**구현 메모**
- 색·글꼴·크기는 `frontend/src/app/theme.ts` 한 곳에 있다(`C` 토큰 + Ant Design 테마). 글꼴은 `@fontsource/ibm-plex-sans-kr`·`@fontsource/ibm-plex-mono`로 번들한다.
- 상태 배지는 둥근 알약, 허브 칩은 모양 기호(●/◐)와 System 이름을 함께 쓴다(`StatusBadge chip`). 값 출처 배지는 `SourceBadge`, 필수 누락 칸은 주황 테두리와 "필수 입력" 안내다.
- S3 Revision 열 머리(이름·MTO·Milestone·메뉴)는 System × Revision 표의 머리 행이다. MTO·Milestone 날짜는 시안처럼 `26-07-22`로 줄여 보여준다.
- S4는 표에서 라디오로 고르고 오른쪽 등록 계획 패널의 [다음]으로 입력 단계에 간다. 허브 칸에서 오면 Revision이 미리 골라져 있다.
- Project 정보 카드의 [코드 변경] [종료로 전환] [Project 삭제]는 ⋯ 메뉴로 옮기고, 관련 팀·팀별 과제명은 [관리] 링크로 연다.
- ADMIN 화면은 제목 줄("System 관리" + 전환 버튼 + 화면별 동작)을 함께 쓴다. 화면의 검색·버튼은 `AdminToolbar`로 제목 줄에 넣는다. S8 안에서는 전환 버튼 대신 [← System 목록]과 System 헤더를 보여준다.
- 문구는 문서 용어를 따랐다: 시안의 "게시"는 "발행", "누락 N"은 "입력 필요 N".

**남은 일**
- 시안의 뒤 단계 요소: S3 추천 행·기본 System 칩(P7), S4 추천 카드·선행 확인(P6·P7), S5 선행 배지·[다른 등록에서 불러오기]·[변경 이력](P5·P6), S7 등록 수·기본 적용·상태 체크 열(P7·P8·P9).
- S8 입력 정의 미리보기는 시안의 2열 격자가 아니라 한 열이다. 기능은 같아서 그대로 두었다.

**다음 단계 전에 정할 것**: 없음.

## P4b. 입력 정의 구조 정리

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, Backend 단위 186 · DB 통합 193, `make e2e`(P0 5 + P1 4 + P2 5 + P3 4 + P4 6 + P4b 5)가 통과했다. Frontend 182는 `--maxWorkers=4`로 모두 통과했다(기본 worker 수에서는 부하로 시간 초과가 났다). 그 뒤 `maxWorkers: 4`를 설정에 넣었고, 사용자 판단으로 설정을 넣은 뒤의 `make test-frontend` 재확인은 하지 않았다.

**문서와 달라진 점**
- 공통 Section은 모든 System에 항상 1개, 목록형 Sub Category의 Section은 타입별 1개, User Defined만 목록 쿼리 없는 타입으로 고정했다(ADR-0020, ADR-0007 수정, spec.md·erd.md·api.md·CONTEXT.md).
- Key 자동 생성 규칙과 Key 칸 안내 문구를 더했다(spec.md "Key 자동 생성", screens.md "입력 정의 트리").
- S8 미리보기에서 정적 옵션 Dropdown·Button을 펼쳐 골라 볼 수 있게 했다(screens.md "PM 화면 미리보기"). 사용자가 확인 중에 요청했다.
- 구현 계획에 P4b 단계를 더했다(implementation-plan.md).

**구현 메모**
- `V006`: `USER_DEFINED` 타입을 넣고, 공통 Section이 없는 기존 System의 모든 버전에 빈 공통 Section을 더한다. 공통 여부는 SUBCAT_TYPE_ID가 NULL인지로 판단한다.
- `db/dev/seed/004_subcat_types.sql`: 로컬 Block·Label 타입과 stub 목록 쿼리.
- Input이 없는 Section은 폼 응답(`_form_sections`)과 상태 엔진에서 빠진다.
- Draft의 Key 변경은 기존 전체 저장 구조로 처리된다(새 Key는 새 논리 행, 남은 행은 정리). 발행된 Key는 화면에서만 잠근다.
- Key 제안은 `frontend/src/features/systems/keyGen.ts`, 따라가기 여부는 `EInput`·`ESection`의 `keyFollowsName`이다. 불러온 항목은 따라가지 않는다.
- 30자 Key의 `:in_<key>`(33자) 바인드가 실행되는 것을 DB 테스트로 확인했다(XE 21c. 19c도 12.2 이후라 128바이트 식별자를 허용한다).
- Frontend Vitest는 `maxWorkers: 4`로 돌린다. Oracle·compose 스택과 메모리를 나눠 쓰는 환경에서 worker가 많으면 시간 초과가 난다.

**후속 (2026-10-01, 별도 커밋. `p4b-done` 태그는 후속까지 포함한 커밋으로 옮겼다)**: Sub Category 타입 이름도 코드처럼 겹칠 수 없게 했다(대소문자 무시). 사용자 결정.
- 문서: spec.md 기준 정보, erd.md `SUBCAT_TYPE`, api.md `/admin/subcat-types`, implementation-plan.md P4b. 이 후속이 `V007`을 쓰므로 P5~P9 계획의 마이그레이션 번호를 `V008`~`V012`로 바꿨다.
- `V007`: `UK_SUBCAT_TYPE_NAME`(`UPPER(TYPE_NAME)` 유일 인덱스). API는 먼저 검사해 409 "이미 있는 타입 이름입니다"를 돌려준다.
- P1 E2E가 seed와 같은 이름 "Block"으로 타입을 만들던 것을 고유한 이름으로 바꿨다.
- 결과: 빈 DB에서 db-reset(두 번), lint, Backend 단위 186 · DB 통합 196, Frontend 182(`maxWorkers: 4` 설정), `make e2e` 30(P4b 6)이 통과했다.
- 알려진 점: S11에서 저장할 때 목록 쿼리를 먼저 만들고 타입을 저장하므로, 타입 저장이 409로 막히면 그 쿼리가 참조 없이 남는다(코드 중복 때도 전부터 같음).

**남은 일**
- 미리보기의 쿼리 옵션 실행(샘플 Project)은 P5.

**다음 단계 전에 정할 것**: 없음.

## P5. Registration 확장: 런타임 쿼리 · Action · 값 불러오기 · 이력 · 비활성화 · 삭제

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 201 · DB 통합 251 · Frontend 218), `make e2e`(P0 5 + P1 4 + P2 5 + P3 4 + P4 6 + P4b 6 + P5 6)가 통과했다. S5를 Playwright로 열어 캔버스 F5와 배치를 비교했다.

**문서와 달라진 점** (사용자 결정, spec·api·erd·screens·implementation-plan에 반영)
- 플러그인 Action은 플러그인 코드가 인자 목록을 선언한다(`action_param.<name>`). Draft 검사가 없는 플러그인·선언 안 한 인자·빠진 필수 인자(400)와 `{{in.<key>}}` 문맥(422)을 막는다. `GET /admin/action-plugins` 추가.
- 쿼리 옵션 값은 저장할 때 서버가 옵션 쿼리를 다시 실행해 확인한다. 대상은 바뀐 칸과 참조 Input이 바뀐 칸이다(`NOT_IN_OPTIONS`, 쿼리 실패는 `OPTIONS_UNAVAILABLE`). 화면은 참조 칸이 바뀌어도 고른 값을 비우지 않는다. 처음에는 "바뀐 칸만"으로 적었다가, 참조 칸만 바꾼 경우를 거르도록 고쳤다.
- 새로 추가·복원하는 Block·Label Item은 목록 쿼리로 확인한다(`NOT_IN_LIST`, `LIST_UNAVAILABLE`). 쿼리 옵션 Input의 기본값도 옵션 쿼리 결과로 거른다.
- 값 불러오기의 Block·Label 매칭 대상은 대상 Project·Revision의 목록 쿼리 결과(+ 이미 고른 Item)다. 원본에서 값이 있는 칸만 가져온다.
- S8 미리보기는 `POST /admin/queries/test`에 `binds`(`:item_name`, `:in_*`)를 더해 샘플 Project로 실행한다.
- `/runtime/action`은 항상 200 `{status: OK|FAIL|ERROR, message}`. 폼 응답에 `versionId`를 더했다(S4 입력 단계가 runtime을 부르기 위해).
- 비활성화·해제는 `DEACTIVATE` 이벤트(`Y`/`N`) + 상태 이벤트(`MANUAL`), 응답 `{status, missingCount}`. 이력은 `{entries, nextCursor}`(값·이벤트 합본, 최신순).
- 후속(사용자 확인 중 요청): 허브의 [+ System 추가]를 하나로 합쳤다. S4는 Scope를 "Project 공통"/"Revision별"로 쓰고 패널이 등록 단위를 안내하며, Revision별 System은 패널의 [+ 새 Revision 추가]로 그 자리에서 Revision을 만든다(spec.md 허브·System 선택, screens.md S3·S4).

**구현 메모**
- 바인드 계산과 옵션·Action·후보 실행은 `app/services/runtime.py` 한 곳이다(저장 경로와 `/runtime/*`가 함께 쓴다, `Lookup`으로 값 출처를 받음). 값 불러오기는 `app/services/copy_values.py`, 플러그인은 `app/actions/`(레지스트리, 템플릿, 로컬 가짜 플러그인 `dev_prefix`).
- 가짜 플러그인은 `DEV_PLUGINS_ENABLED`(compose 로컬 설정, DB 테스트 설정)일 때만 등록한다.
- 저장은 형식 검사 → Item·옵션 쿼리 확인(실패면 400, 아무것도 저장 안 함) → Action 재실행(실패 칸만 비움) → 쓰기 → `VERIFIED_AT` 순서다.
- 이력 커서는 (시각, 종류, HIST_ID)다. python-oracledb는 `datetime`을 DATE로 바인딩해 소수 초를 버리므로 TIMESTAMP로 지정한다.
- Frontend: `InputForm`이 `Runtime` 어댑터를 받는다(S4·S5는 `/runtime/*`, S8 미리보기는 쿼리 테스트 API). 미리보기는 샘플 Project를 고르면 `InputForm`(저장 없음)으로 그린다. 샘플 선택은 `SampleProjectPicker`, Revision 추가 대화상자는 `RevisionAddDialog`로 뽑아 함께 쓴다.
- 테스트 환경에서 rc-util이 모든 id를 `test-id`로 만들어, 대화상자 두 개나 id 없는 Select가 있으면 대화상자의 접근성 이름이 엉킨다. 그런 테스트는 문구로 찾고, 공용 Select에는 id를 준다.
- 마이그레이션 추가는 없다(V008 불필요).

**남은 일**
- 값 불러오기의 Link 제외·Prefill 우선, 삭제 확인의 후행 목록, 비활성화·삭제 시 후행 재계산은 P6.
- Jira 플러그인 `jira_project_admin`을 추가했다(`JIRA_BASE_URL`이 있을 때만 등록, `at.sec` PAT 전제). 실제 Jira 연결 확인은 회사 환경에서 한다. S8 미리보기는 플러그인 Action을 실행하지 않는다.
- [다른 등록과 비교]는 비활성으로 두었다(S12, P9).
- 폼의 `dependsOn`은 옵션·기본값·Action 쿼리의 참조를 합친 것이라, 기본값 쿼리만 참조하는 칸도 버튼을 끈다(P4와 같음).

**다음 단계 전에 정할 것**: 없음(P6에 필요한 결정 항목 없음).

## P6. 선후행 · Link/Prefill · 순차 등록

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 250 · DB 통합 280 · Frontend 257), `make e2e`(P0 5 + P1 4 + P2 5 + P3 4 + P4 6 + P4b 6 + P5 6 + P6 4)가 통과했다. S9 그래프를 Playwright로 열어 iframe 안에서 그려지는지 확인했다.

**문서와 달라진 점** (사용자 결정, spec·api·erd·implementation-plan에 반영)
- 누락 수에는 **필수 Link Input만** 센다. 필수가 아닌 Link의 선행 원인은 폼의 `linkIssues`로 안내만 한다(`missing`에는 없음).
- 등록 계획은 미등록 조상을 모두 담는다(중간 선행이 등록되어 있어도). DEACTIVATED는 등록된 것으로 본다. 발행 전·사용 중지 선행은 `unavailable`.
- 연결 원본은 선행의 **최신 발행 버전**에 있는 Input만(409 `SOURCE_NOT_FOUND`).
- 값 불러오기: Link는 `skipped: LINK`, 지금 선행 값이 있는 Prefill 칸은 `skipped: PREFILL`(칸마다). `skipped`에는 `item`이 항상 있다.
- 끊긴 연결의 후행 값은 지우지 않고 남긴다. 연결이 살아 있는데 선행 값이 비면 Link도 비운다.
- API: Draft Input의 `reuse: { mode, systemCode, inputKey }`(조회 시 `systemName`), `GET/PUT /admin/systems/{id}/predecessors`(409 `SELF`·`CYCLE`·`SCOPE_MISMATCH`·`LINK_IN_USE`), `dependents`, `GET /admin/graph`, `POST /registration-plans`, `POST /registrations`의 `origin`(`MANUAL`/`PREDECESSOR`), 폼의 `predecessors`(`registrationId`·`status`)·`linkIssues`, Draft 409 연결 사유(`PRED_NOT_LISTED` 등), 변경 요약 `REUSE_CHANGED`.
- 마이그레이션은 `V008`(SYS_DEP). 뒤 단계 번호를 하나씩 당겼다.
- `REG_VALUE.SRC_VALUE_ID`는 쓰지 않는다(값 저장이 행을 지우고 다시 넣어 FK가 선행 저장을 막음, erd.md).

**구현 메모**
- 순수 규칙은 `app/engine/link_rules.py`(타입 호환, 순환, 등록 계획 순서, `resolve`·`next_value`). 선행 Registration 찾기는 `app/services/link_sync.py`(저장소만 사용), 쓰기·연쇄·재계산은 `app/services/registrations.py`의 `_sync_own`·`sync_successors`다. 연쇄는 같은 후행에 두 번 닿으면 다시 동기화한다(그래프에 순환이 없어 끝남).
- 새 칸은 Link → Prefill → 기본값 순서로 채운다(생성, Item 추가). S4 입력 단계(`new-form`)도 Link·Prefill을 미리 보여준다.
- 선후행 저장소는 `app/repositories/predecessors.py`, 서비스·API는 `predecessors`, `registration_plans`.
- Frontend: S8 "선후행 · 연결" 탭(`DepsTab`)은 선행 목록을 바로 저장하고, Input 연결 표는 보기 전용이다(편집은 입력 정의 탭 속성 패널의 "선행 연결", 새 버전 필요). 후행이 참조하는 Input은 속성 패널에 표시하고 지울 때 확인한다. S9는 `features/graph`(React Flow + dagre, `?focus=`). S4 등록 계획은 `plan`·`step`을 URL에 두고, 하위 단계 줄과 선행 배지(`PredecessorBadges`)를 보여준다.
- React Flow attribution은 숨기지 않는다(Pro 전용 옵션).

**남은 일**
- 버전 일괄 적용 때의 Link 동기화는 P9 일괄 적용과 함께.
- Link 동기화로 바뀐 값을 `:in_*`로 참조하는 기본값 쿼리는 다시 채우지 않는다(생성 때는 Link 다음에 채움).
- 연결 원본의 Button 다중 여부가 선행의 새 버전에서 바뀌어도 기존 연결을 다시 검사하지 않는다.
- 허브의 선행 표시와 "후행 추천"은 P7. 의존 그래프에서 고립된 System은 한 열로 쌓인다(배치 개선 여지).

**다음 단계 전에 정할 것**: 없음(P7에 필요한 결정 항목 없음).

## P7. Default System · 추천 · 알람 · 등록 현황

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 288 · DB 통합 345 · Frontend 304), `make e2e`(P0~P6 40 + P7 5 = 45)가 통과했다. S1을 Playwright로 열어 캔버스 F1과 배치를 비교했다.

**문서와 달라진 점** (사용자 결정, spec·api·erd·screens·architecture에 반영)
- P System 알람의 기준은 **이 Project에 추가된 Revision** 중 그 Milestone 날짜가 가장 이른 것이다. Revision이 없으면 알람도 없다.
- 추천 사유는 객체 `{ kind, milestone, daysLeft, predecessors }`다. 허브의 `recommendedOnly`는 `revisionMatrix`와 같은 모양(Revision별 칸)이고, 행에 `predecessors`·`defaultSystem`, 카드에 `closeSuggested`를 더했다.
- S1 추천 수는 추천 칸 수(알람 추천 포함)이고, 곧 등록 필요는 그중 알람이 도래한(기한 지남 포함) 칸이다.
- API 추가: `GET /admin/systems/{id}/default-ptypes`(`missingPredecessors` 포함), `GET /admin/default-ptypes`, `GET /admin/product-types/{code}/milestones`, apply-existing의 `{ systemIds? }`, 알람 규칙의 `nextSend`, `/lookups`의 `systems`(S1 System 필터), `/overview?view=system`의 `systemRows`. 내부 작업은 토큰이 틀리면 401, `milestone-alarm` 응답은 `{ sent }`.
- `ALARM_RULE`에 UK(System, Product Type, Milestone). 메일 링크 앞부분은 `MAIL_LINK_BASE` 설정(로컬은 dev-shell).

**구현 메모**
- 추천·알람 단계·다음 발송·종료 제안은 `app/engine/recommend.py`(순수 함수), 사실 모으기는 `app/services/recommendations.py`(허브·S4·S1·알람 작업이 함께 씀)다. 기본 구성은 `services/defaults.py`, 알람 규칙과 작업은 `services/alarms.py`, 메일 adapter는 `app/mail.py`(INSERT 한 곳), S1은 `services/overview.py`다.
- 자동 등록은 `registrations.create`를 거치므로 Link·Prefill·기본값·상태가 일반 등록과 같다. 자동 등록의 `:user_id`·생성자는 Project·Revision을 만든 사람, 기존 Project 적용은 적용한 ADMIN이다.
- S10 "기본값 없는 필수 Input"은 공통 Section에서 기본값과 Link/Prefill이 모두 없는 필수 Input 수다.
- Frontend: S1 `features/overview`(필터·정렬·스크롤은 URL, `app/overviewReturn`이 sessionStorage로 허브의 [← 등록 현황] 주소를 기억), 추천 칩 `RecommendChip`, S8 `DefaultsTab`, S10 `features/defaults`, 공용 `ApplyExistingDialog`. 스크롤 컨테이너는 `AppLayout`의 `data-scroll-root`다.
- E2E는 테스트마다 Product Type을 stub에 새로 만들어 기본 구성이 다른 테스트에 영향을 주지 않게 한다.
- backend 컨테이너를 다시 만들면 frontend(vite 프록시)도 재시작해야 API가 404가 되지 않는다.

**남은 일**
- 매일 상태 재계산 `recompute-status`는 P9. S1의 [값 비교 →]·System 이름 링크(S12)는 P9라 비활성이다.
- `db/tools/**/__pycache__/*.pyc`가 git에 추적되어 있어 테스트를 돌리면 바뀐다(커밋에서 제외, 정리 여부는 미정).

**다음 단계 전에 정할 것**: D6(전체 Health Check 진행률 저장, 추천 `JOB_RUN` 테이블)은 P8 전에 정해야 한다.

## P8. Health Check · 시스템 현황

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

## P9. 버전 일괄 적용 · System 기준 화면 · 담당자 View

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 332 · DB 통합 418 · Frontend 347), `make e2e`(P0~P8 48 + P9 4 = 52)가 통과했다.

**문서와 달라진 점** (사용자 결정, spec·erd·api·screens·architecture·implementation-plan에 반영)
- RETIRED 검사 시점은 일괄 적용, Registration 삭제(Project·Revision 삭제 포함), 새 버전 발행 직후다. 최신 발행 버전은 0건이어도 RETIRED가 되지 않는다.
- S7 등록 수의 "진행"은 INCOMPLETE + IN_PROGRESS다(System 응답 `registrations: { ongoing, total }`, S8 헤더에도 등록 수).
- S5 [다른 등록과 비교]는 S12 값 비교 탭을 그 등록 1건(기준)으로 연다. 1건이면 "비교할 등록을 추가하세요"와 [+ 비교 대상].
- `V_REG_VALUE`의 `IN_VERSION_YN='N'` 행의 LABEL·SECTION_NAME은 그 Input이 있는 가장 최근 버전의 것이다. `V_REG_SUMMARY.UPDATED_AT`은 값 이력과 이벤트 이력의 가장 늦은 시각이다.
- 일괄 적용은 최신 발행 버전만(아니면 409). 변화 사유는 `DEFAULT_FILLED`·`MISSING_ADDED`·`MISSING_RESOLVED`(`{ kind, sectionKey, inputKey, item, values }`). 응답 `{ applied, retired }`, 이벤트 `VERSION`(`v1` → `v2`).
- 버전 목록에 `registrationCount`, 발행·종료 버전의 `changes`는 바로 앞 버전 대비.
- `GET /systems/{id}/registrations`는 `inputs=` 없이 모든 열 값을 돌려주고 열 선택은 화면이 한다. 고를 수 있는 열은 최신 버전의 공통 Input과 Sub Category Section(Item 목록).
- PIVOT SQL: 행은 `V_REG_SUMMARY`에서(값 없는 등록도 빈 행), 여러 값은 `LISTAGG … ON OVERFLOW TRUNCATE`, 열 이름은 큰따옴표 소문자 Input Key, "지원 중만" = IN_PROGRESS. 응답 `{ versionNo, sectionKey, sections, sql }`.
- `recompute-status` 응답 `{ changed }`, 변경자 `SYSTEM`.

**구현 메모**
- 순수 규칙: `app/engine/compare.py`(행·Item 맞춤, `diff`), `app/engine/pivot_sql.py`. 일괄 적용은 `services/version_apply.py`(registrations 서비스의 `_sync_own`·`_fill_defaults`·`_evaluate`를 쓰고, 미리보기는 같은 단계를 쓰지 않고 실행), S12는 `services/system_view.py`, PIVOT은 `services/pivot_sql.py`. RETIRED는 `repositories/versioning.retire_unused`.
- 새 모델 이름은 `VersionApply*`다(기본 구성의 `ApplyPreviewOut`과 OpenAPI 스키마 이름이 겹치지 않게).
- 담당자 계정: 로컬 `REG_OWNER`는 `db/docker-init/02_owner_account.sql`(새 볼륨에서만)이 만들고, `db/dev/stub/003_owner_grants.sql`이 View 권한을 준다. 기존 볼륨에는 그 스크립트를 SYS로 한 번 실행해야 한다. DB 테스트·E2E는 `ALTER SESSION SET CURRENT_SCHEMA`로 실행한다.
- Frontend: S12 `features/systemView/SystemViewPage`(열 선택 `localStorage` `reg:s12-columns:<sid>`, 비교 대상·기준은 URL), S8 `VersionsTab`(기본 선택 + 사용자 체크), `PivotTab`. 진입 링크 S1·S5·S6.

**남은 일**
- Link 동기화로 바뀐 값을 `:in_*`로 참조하는 기본값 쿼리는 일괄 적용 때도 다시 채우지 않는다(P6과 같음).
- 값 비교의 Link 칸은 "연결"만 표시한다(원본 System 이름은 응답에 없음).
- Playwright MCP로 S12·S8 화면을 시안과 직접 비교하지는 않았다(E2E로만 확인).

**다음 단계 전에 정할 것**: 없음.

## DB 객체 `R_` 접두어 (P10 전, 2026-10-06)

회사 DB가 공유 스키마라서 우리가 만드는 테이블·View·제약조건·인덱스 이름을 모두 `R_`로 시작하게 바꿨다. [ADR-0021](adr/0021-r-prefix-for-db-objects.md)

**결과**: 빈 스키마에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 337 · DB 통합 418 · Frontend 347), `make e2e`(P0~P9 52)가 통과했다. 앱 스키마에서 접두어가 없는 객체는 로컬 전용 `DEV_*`와 외부 테이블 `PRODUCT_TYPE`뿐이다.

**문서와 달라진 점**
- 문서는 논리 이름을 그대로 쓰고, 물리 이름 규칙만 erd.md·architecture.md·CLAUDE.md에 적었다.
- D3에 따라 V001~V011을 직접 고쳤다(추가 마이그레이션 없음).
- `make lint`의 DB 규칙 검사가 `db/migrations`에서 접두어 없는 객체 이름(테이블, View, 인덱스, 이름 붙인 제약조건)을 막는다.

**남은 일**
- 회사 DB에서 `V_` View(`R_V_ERP_*`, `R_V_HR_USER`)를 실제 테이블 위에 다시 정의할 때 새 이름을 쓴다(P10 이관 문서).

## 포털 연동 확정 (P10 전, 2026-10-06)

포털 구조가 확인되어 미결 사항 중 사용자 ID 전달, iframe 높이와 주소 반영, 딥링크를 확정했다. [ADR-0022](adr/0022-portal-integration-contract.md)

**결과**: `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 337 · DB 통합 418 · Frontend 349), `make e2e`(P0~P9 54)가 통과했다.

**문서와 달라진 점** (사용자 결정, ADR-0002·README·architecture·api·implementation-plan·CLAUDE.md에 반영)
- 포털 `/common/v3/reg/<앱 경로>?<쿼리>` → iframe `<앱 경로>?<쿼리>&userId=`. 포털이 접두 경로를 떼고, 받은 `userId`는 지우고 SSO 결과로 덮어쓴다. 앱은 접두 경로를 모른다(별도 호스트).
- 앱은 라우트가 바뀔 때마다 `reg:route`를 `VITE_PORTAL_ORIGIN`(없으면 같은 origin)으로 보내고, 포털은 `replaceState`만 한다. 부모 → iframe 메시지는 없다.
- 메일 딥링크는 `MAIL_LINK_BASE` + 앱 경로(인코딩 안 함). 로컬 `http://localhost:5173/dev-shell/reg`.
- 쿼리 스트링·헤더 위조 위험은 지금은 받아들인다.

**구현 메모**
- `initUserIdFromUrl()`이 `userId`를 읽고 주소에서 지운다. 브라우저 라우터는 만들 때 주소를 읽으므로 `createRouter()`로 바꿔 그 뒤에 만든다.
- dev-shell은 `/dev-shell/reg/<앱 경로>`를 받는다(Vite 미들웨어가 dev-shell 페이지를 돌려줌). 사용자는 `sessionStorage`, 처음 한 번은 `?devUser=`(양쪽 주소에서 지움). E2E는 `e2e/helpers/shell.ts`의 `shell(user, path)`를 쓴다.

**남은 일**
- 포털 팀에 ADR-0022의 "포털이 지킬 것"을 전달한다(특히 `userId` 덮어쓰기).
- 이관 문서에 `VITE_PORTAL_ORIGIN`, `MAIL_LINK_BASE` 값을 넣는다(P10).

## 화면 확인 피드백 (P10 전, 2026-10-06)

사용자가 화면을 직접 써 보며 준 피드백 다섯 건을 반영했다.

**결과**: `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 337 · DB 통합 421 · Frontend 355), `make e2e`(P0~P9 54)가 통과했다.

**구현 메모**
- P7 E2E "a default added later…"가 전체 실행에서만 실패했다. 기본 구성 탭의 체크박스는 저장 응답 뒤에 체크되는데 Playwright `check()`는 클릭 직후 상태를 본다. `click()` 뒤 `toBeChecked()`로 기다리게 고쳤다.

**문서와 달라진 점** (spec.md·api.md·screens.md·ADR-0020)
- S8 속성 패널: Dropdown·Button의 정적 옵션 목록은 옵션 쿼리와 같은 자리("옵션 출처" 바로 아래, 기본값 속성 앞)에 둔다.
- `default_source`의 이름을 "기본값 방식" → "기본값 출처"로 바꾸고(V012), 무엇을 넣는지 안내를 붙였다.
- Input이 하나도 없는 System도 발행할 수 있다(`EMPTY_DEFINITION` 삭제). 등록 자체가 의미인 System으로, 생성하면 바로 IN_PROGRESS이고 담당자는 `V_REG_SUMMARY`로 등록 여부를 본다. DB 구조 변경은 없다. PM 화면과 S8 미리보기는 "입력 항목이 없는 System입니다. 등록만으로 완료됩니다."를 보여준다.
- System Code: 영문 대문자로 시작하는 대문자·숫자·`_` 30자 이내로 정했다(서버 400 검사). S7 새 System 대화상자는 이름 → Code → Scope 순서이고, 이름에서 Code를 자동으로 만든다(`BUS_CONFIG`, 겹치면 `_2`). 사용자가 Code를 고치면 더 따라가지 않는다. Code 칸에는 담당자 View에서 쓰는 용도를 안내한다.
- S3 허브: [+ Revision 추가]를 표 머리 마지막 열에서 두 카드 위로 옮겨 [+ System 추가] 왼쪽에 둔다(둘 다 primary, 등록 순서대로). 표의 빈 마지막 열은 없앴다. 표가 비었을 때 Revision이 없으면 Revision 추가를 먼저 안내한다.
- `InputsTab.test.tsx`의 "warns before removing an Input a successor links to"가 전체 실행 부하에서 가끔 실패했다(새 확인 대화상자가 나타나기 전 `ant-zoom-appear-prepare` 단계에서는 `pointer-events: none`이고, 부하가 크면 이 단계가 1초를 넘는다). 클릭을 `waitFor`(최대 5초)로 다시 시도하게 고쳤다.

## 로컬 DB snapshot (2026-10-07)

화면에서 직접 입력한 데이터를 `make db-reset` 뒤에도 되살릴 수 있게, 현재 로컬 DB를 파일로 저장·복원하는 명령을 추가했다.

| 명령 | 하는 일 |
|---|---|
| `make db-reset` | 기존과 같다. 스키마를 비우고 마이그레이션, `db/dev` stub, 기본 seed만 적용한다. snapshot은 적용하지 않는다. |
| `make db-snapshot` | 현재 로컬 DB(`REG`)의 데이터를 읽기만 해서 `db/dev/snapshot/snapshot.sql`로 저장한다(호스트 `uv`로 실행). |
| `make db-load-snapshot` | `db-reset`과 같은 초기화 뒤 snapshot을 적용한다. **앱 스키마를 비우므로 그 뒤에 입력한 데이터는 사라진다.** |

**구현 메모**
- snapshot은 `db/dev/seed/`가 아닌 `db/dev/snapshot/`에 둔다. 적용기가 자동으로 읽는 경로(`stub/`, `seed/`)가 아니라서 `db-init`·`db-reset`에는 영향이 없다.
- `snapshot.sql`은 `SCHEMA_VERSION`·`DEV_SCRIPT_LOG`를 뺀 모든 테이블(`DEV_*`, `PRODUCT_TYPE` 포함)을 자식부터 `DELETE`한 뒤 부모부터 `INSERT`한다. 앞선 seed의 행은 snapshot이 대체한다. identity 컬럼은 `START WITH LIMIT VALUE`로 맞춰 새 행이 기존 ID와 겹치지 않는다.
- `migrate.py reset --dev --snapshot`(`migrate.reset(..., snapshot=True)`)와 `db/tools/export_snapshot.py`로 구현했다.
- DB 테스트(`REG_TEST`)는 snapshot을 쓰지 않는다. 테스트는 기존처럼 `reset(dev=True)`만 한다.
- 테스트: `backend/tests/db/test_export_snapshot_db.py`(export → 재로드 시 행 수·특수 문자·CLOB·identity 복원), `test_migrate_db.py`(reset은 snapshot을 안 읽고, `snapshot=True`는 읽는다).

**남은 일**
- E2E는 `db-reset` 기준이다. snapshot을 깐 상태에서는 E2E를 돌려 보지 않았다.

## 팀 필터 · 팀 매핑 · 막힌 Link 안내 · 돌아가기 링크 (2026-10-08 ~ 10-12)

문서 변경(`50f28a8`)의 다섯 항목을 구현했다. 항목마다 커밋했다.

**결과**: `make lint`, Backend 단위 339 · DB 통합 428(아래 남은 일의 1건 실패, 1건 제외) · Frontend 375, `make e2e`(55)가 통과했다.

**문서와 달라진 점** (사용자 결정, api.md에 반영)
- 막힌 Link 바로 가기의 S4 링크에 선행 System ID가 필요한데, 폼 응답에서 알 방법이 없었다(System 이름은 유일하지 않음). `linkIssues` 항목에 `predecessorSystemId`를 `predecessorRegistrationId` 옆에 더했다.

**구현 메모**
- 팀 필터: `/overview`, `/health/heatmap`, `/systems/{id}/registrations`의 `team` 기본값이 `all`이다. 화면은 `team=mine`일 때만 URL에 넣는다. S1 알림 줄은 목록과 같은 팀 필터를 따르고(상태 필터·검색은 적용 안 함), 이름이 "Project 알림"/"내 팀 Project 알림"으로 바뀐다.
- 팀 매핑: `POST /projects`는 관련 팀을 넣지 않는다. `PUT /projects/{id}/teams`·`/aliases`는 `require_admin`(403). 허브의 [관리]는 ADMIN에게만 보인다(`ProjectInfoCard`의 `canManageTeams`). 이미 있는 Project의 관련 팀(예전에 자동으로 들어간 생성자 팀)은 데이터 마이그레이션 없이 그대로 두고 ADMIN이 S11에서 정리한다. DB 테스트는 `helpers.set_teams`(ADMIN)로 팀을 명시한다.
- 막힌 Link: `InputForm`의 `linkExits`(S5만, S4 입력 단계에는 없음)와 `focus`. S5 `?focus=&item=`는 그 Item 카드를 펼치고 스크롤해 2초간 강조하며, 첫 저장 뒤에는 쓰지 않는다. 공통 Section Input의 `item`은 무시한다. S5에서 다른 S5로 가므로 `RegistrationPage`는 `regId`마다 새로 마운트한다. "값 필요 N"은 `components/waitingValues.ts`(필수 Link Input 중 선행 Registration이 있는 칸만 센다).
- Draft 경고: `draft_validator.draft_warnings`(순수 함수, `SourceInput.required` 추가). Draft 조회·저장과 발행 응답의 `warnings`. 지금 S8은 발행 전 확인 단계가 없어 발행 결과 대화상자에 경고를 보여준다. 속성 패널 경고는 저장 전 편집 상태로 바로 계산한다.
- 돌아가기 링크: S5에 [← <Project 이름>](허브)을 더했다. 나머지 화면은 이미 정해진 부모로 가고 있었다.

**남은 일**
- E2E의 global setup은 로컬 `REG` 스키마를 초기화한다. 손으로 넣은 데이터가 있으면 `make db-snapshot` 뒤에 돌리고 `make db-load-snapshot`으로 되살린다.

## DB 테스트 두 건 · 타임아웃으로 끊긴 연결 (2026-10-12)

앞 절의 남은 일 중 DB 테스트 두 건을 원인대로 고쳤다.

**결과**: `make lint`, Backend 단위 339, DB 통합 433(전체 실행 2회 연속 통과).

**원인**
- snapshot 테스트: `app.db`가 import될 때 `oracledb.defaults.fetch_lobs = False`를 프로세스 전체에 건다. 테스트는 드라이버 기본값(LOB 객체)을 가정하고 `.read()`를 불렀다. 그 조회에 `fetch_lobs=False`를 명시했다.
- 타임아웃 segfault: 쿼리가 `call_timeout`을 넘기면 thin 드라이버는 서버에 break를 보내고 응답을 **같은 시간만큼** 기다린다. DB가 바빠 그 안에 응답이 없으면 드라이버가 연결을 끊는다(`DPY-4011`, "socket timed out while recovering from previous socket timeout"). 그 뒤 실행기가 `finally`에서 `call_timeout`을 되돌리면, oracledb 26.0.1(현재 최신)의 `set_call_timeout`이 `None`이 된 transport를 None 검사 없이 써서 프로세스가 죽는다. 운영에서도 바쁠 때 5초를 넘긴 ADMIN Query 하나가 uvicorn worker를 죽일 수 있었다. `timeout_ms=1`이면 매번 재현된다.

**문서와 달라진 점** (사용자 결정, api.md·spec.md)
- 타임아웃으로 연결이 끊기면 Action `ERROR`·Health Check FAIL·빈 기본값으로 바꾸지 않고 요청 전체를 422 `QUERY_REJECTED`(`TIMEOUT`)로 끝낸다. 전체 Health Check 작업은 FAILED로 끝나고 남은 대상은 확인하지 않는다.

**구현 메모**
- 실행기는 오류 뒤 연결이 끊겼으면(`is_healthy()`가 거짓) `QueryConnectionLost`를 낸다. 응답은 `QueryRejected`와 같은 422지만 하위 클래스가 아니라서 `except QueryRejected`로 이어 가는 호출자가 잡지 않는다. `call_timeout`은 살아 있는 연결에서만 되돌린다.
- 오류 뒤 연결이 끊겼으면 원인을 가리지 않고 타임아웃으로 본다. 쿼리 도중 네트워크가 끊긴 경우도 같은 응답이 된다(테스트로 재현하기 어려워 구분하지 않았다).
- `get_conn`과 job runner는 끊긴 연결에서 rollback하지 않는다(서버가 이미 롤백했고, 하면 `DPY-1001`이 원래 오류를 덮는다). job runner는 새 연결을 받아 FAILED를 기록한다.
- "연결이 살아남는" 테스트는 `admin_conn` 대신 자기 연결을 쓰고 타임아웃을 2초로 늘렸다. 한가한 DB는 break에 수 ms 안에 응답한다. 끊기는 경우는 `timeout_ms=1`로 테스트한다(50/50 재현).

## P9a. System Group

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 357 · DB 통합 454 · Frontend 397), `make e2e`(P0~P9 55 + P9a 3 = 58)가 통과했다.

**문서와 달라진 점** (사용자 결정, erd·api·implementation-plan에 반영)
- `R_CK_SYS_SYSTEM_GROUP`은 `SYSTEM_GROUP IS NULL OR (TRIM(SYSTEM_GROUP) IS NOT NULL AND SYSTEM_GROUP = TRIM(SYSTEM_GROUP))`이다. Oracle에서 `TRIM(' ')`은 NULL이라 원래 식으로는 공백만 있는 이름이 통과한다.
- `/lookups`의 `systemGroups`는 대소문자를 무시한 이름순, 대소문자만 다르면 대문자 먼저다.
- `db/dev/seed`에는 System이 없으므로 그룹은 로컬 snapshot(`db/dev/snapshot/snapshot.sql`)의 System에 넣었다: Bus Config `Config`, Jira Dashboard·dv dashboard `Dashboard`, POM·RTLCIC 미분류.

**구현 메모**
- 그룹 이름 검사와 필터 판정은 `app/engine/system_group.py`(`clean_group`, `in_group`, `UNCLASSIFIED`) 한곳이다. `SystemIn`(필수)과 `SystemPatch`(`null`이면 그대로)가 Pydantic `AfterValidator`로 `clean_group`을 쓴다. Frontend는 `features/systems/systemGroup.ts`(`inGroup`, `groupMatches`, `groupHint`)가 같은 규칙을 둔다.
- overview: `systemGroup`이 있으면 Project 보기는 그룹 System 칸이 있는 Project만 남기고 `counts`를 그룹 System만 센다. `system=`과 함께면 두 조건을 따로 적용한다(그룹 밖 System을 고르면 그룹 System과 그 System이 둘 다 있는 Project가 남는다. 화면은 그룹을 바꿀 때 그룹 밖 System 선택을 해제하므로 생기지 않는다).
- heatmap: 열·`summary`를 그룹 System으로 좁히고, 칸이 없는 행(Revision 보기는 Project·Revision 행)을 뺀다.
- Frontend 공통 부품: `SystemGroupInput`(자동완성, S7·S8), `SystemGroupFilter`(전체 그룹 / 그룹들 / 미분류, S1·S4·S6·S7). S4 필터는 전체 표에만 걸리고 선택지는 후보 System의 그룹이다. S6은 그룹을 바꾸면 고른 System 중 그룹 밖의 것만 해제한다. S1의 미분류 표시는 "미분류 System 기준"이다.
- 테스트 helper(`create_system`·`publish_system`, E2E `createSystem`)는 기본 그룹 `Core`를 보낸다. 미분류 System은 테스트에서 DB로 `SYSTEM_GROUP`을 NULL로 바꿔 만든다.

**남은 일**
- 회사 DB에 `V013`을 적용한 뒤 기존 System의 `SYSTEM_GROUP`을 ADMIN이 DB에서 채운다(P10 이관 문서).
- 전체 E2E 첫 실행에서 P0 "an ADMIN sees the ADMIN menu"가 한 번 실패했다(iframe이 5초 안에 그려지지 않음, 실행 첫 테스트). 다시 실행하면 통과했다. Frontend 파일이 바뀐 직후 Vite 첫 컴파일 때문으로 보인다.


## Python 3.10 전환 · API 타입 검사 (2026-10-13)

회사 Backend 런타임이 Python 3.10이고 패키지를 pip로 설치해서, Backend를 3.10에 맞췄다. [ADR-0023](adr/0023-python-310-runtime.md)

**결과**: `make lint`, Backend 단위 358 · DB 통합 454 · Frontend 397(모두 3.10 venv·컨테이너)이 통과했다. 깨끗한 3.10 venv에 `pip install -r backend/requirements.txt`로 설치해 앱 import를 확인했다. `make db-reset`과 `make e2e`는 돌리지 않았다(사용자 판단, 로컬 데이터는 `make db-snapshot`으로 저장).

**문서와 달라진 점** (architecture.md, ADR-0023, implementation-plan.md D5, CLAUDE.md)
- Python 3.10 호환 규칙: 3.11 이후 기능을 쓰지 않는다. ruff `target-version = "py310"`, `requires-python >=3.10`, `backend/.python-version`, `python:3.10-slim`.
- 회사 설치용 `backend/requirements.txt`를 `make requirements`로 `uv.lock`에서 만든다(런타임 의존성만, 해시 없음). 의존성을 바꾸면 다시 만든다.
- `make lint`가 `make check-api`를 돌린다. 다시 생성한 타입이 커밋된 `frontend/src/api/schema.d.ts`와 다르면 실패한다.

**구현 메모**
- 3.11 이후 기능은 `enum.StrEnum`(4개 파일)과 `datetime.UTC`(`app/clock.py`)뿐이었다. 3.10으로 compile하면 문법 오류는 없었다.
- `app.compat.StrEnum`은 `str, Enum`에 `__str__`이 값을 돌려주게 한 것이다. 그냥 `(str, Enum)`이면 3.10에서 `str(X.A)`가 `'X.A'`가 된다. `make gen-api` 결과가 그대로라서 API 명세의 enum 값도 같다.
- `uv.lock`을 3.10으로 다시 풀면서 `websockets`가 3.10에서는 16.1.1이 된다(17.x는 3.11 이상).
- 기존 코드 중 `ruff format --check`에서 걸리는 파일 5개(`tests/db/test_heatmap_api.py` 등)는 3.12 기준에서도 같았고 손대지 않았다. `make lint`에는 format 검사가 없다.


## P9b. 허브 화면 정리

**결과**: `make lint`, Backend 단위 358 · DB 통합 455, Frontend 408, `make e2e`(P0~P9a 58 + P9b 2 = 60)가 통과했다. E2E 전체 실행에서 P8 "S8 → health-check: two FAILs in a row …"가 한 번 실패했고(S8 상태 체크 탭의 최근 결과가 5초 안에 안 보임), 그 시나리오만, 그리고 P8 전체를 다시 돌리면 통과했다. 원인은 조사하지 않았다. E2E가 로컬 `REG`를 비우므로 실행 전 `make db-snapshot`, 실행 뒤 `make db-load-snapshot`으로 되돌렸다.

**문서와 달라진 점** (사용자 결정, spec·screens·api·implementation-plan에 반영)
- 허브는 등록된 System(Project 공통 표, Revision별 매트릭스)과 추천을 나눈다. 등록 표는 같은 모양(`System Group | System | 상태…`, Group 순·미분류 마지막, 같은 Group은 한 칸, System 아래 설명 한 줄)이고, 등록 안 된 칸은 추천이어도 회색 `+ 추가`다. 추천은 "추천 System · 아직 등록되지 않음" 카드에만 System마다 한 행으로 모은다.
- 추천 카드의 대상 칩은 이름만(알람이면 `!`와 주황/빨강 테두리, 툴팁에 사유) 쓰고, 사유는 한 줄에 하나다. 알람 사유는 "EVT0 ML2(26-03-15)까지 등록 필요 · 212일 지남" 같은 날짜 문장이다(S3·S4). S1 작은 칩은 축약형 `알람 ML2 D-N`을 유지한다.
- 선행 사유 문구를 "POM(선행시스템) 등록됨"으로 바꿨다(S1·S3·S4).
- API: 허브 System 항목에 `group`·`description`, 추천 사유 `ALARM_DUE`에 `milestoneDate`를 더했다.
- DB 변경이 없어 마이그레이션을 추가하지 않았다(P4a처럼 화면 단계).
- spec.md의 "Revision별 System 마지막 열은 [+ Revision 추가]"는 이미 상단 버튼으로 바뀐 뒤라 지웠다.

**구현 메모**
- 허브 표 하나 `features/projects/HubSystemTable.tsx`를 Project 공통, Revision별(`RevisionHeaders`가 열 머리·메뉴·대화상자만 맡음), 추천 카드가 같이 쓴다. 계획의 별도 `HubRecommendCard`는 만들지 않았다.
- 정렬·묶음(`sortByGroup`, `groupSpans`)과 추천 행 모으기(`recommendRows`: 공통 미등록 추천 + 매트릭스 미등록 추천 칸 + `recommendedOnly`, 대상은 Revision 순, 대상별 사유 줄 `Target.reasons`)는 `features/projects/hubRows.ts`의 순수 함수다.
- 알람 문장은 `components/recommendText.ts`의 `alarmText(reason, revisionName?)`(남음/지남/오늘), 축약형은 `reasonText`다. `RecommendChip`은 `label`(접근 이름)을 주면 이름만 보이는 대상 칩이 되고 `tip`이 툴팁이다.
- 엔진 `Reason.milestone_date`는 `today + days_left`로 채운다(`days_left`가 그 Milestone까지 남은 날이라 알람 판정 날짜와 같다). S4 병합(`merge`)은 Reason을 통째로 옮기므로 날짜가 남는다.

**남은 일**
- 위 P8 E2E의 한 번 실패는 원인 미조사. 다시 나오면 S8 상태 체크 탭의 대기 조건을 본다.


## P9c. System 편집 정리

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 358 · DB 통합 459, Frontend 421), `make e2e`(P0~P9b 60 + P9c 2 = 62)가 통과했다. E2E가 로컬 `REG`를 비우므로 실행 전 `make db-snapshot`, 실행 뒤 `make db-load-snapshot`으로 되돌렸다.

**문서와 달라진 점** (사용자 결정, spec·screens·api·erd·CONTEXT·implementation-plan에 반영, [ADR-0024](adr/0024-owner-knox-id-free-input.md))
- System Owner는 Knox ID(= 포털 사용자 ID)를 입력한 그대로 저장한다. `V_HR_USER` 존재 검사(`UNKNOWN_USER`)를 없앴다. 이름·메일·"내 담당"은 지금처럼 HR에서 찾고, HR에 없는 ID는 ID 그대로 보이며 메일은 가지 않는다.
- S7 새 System 대화상자가 기본 정보 전체(Group\*, 이름\*, Code, Scope\*, 설명, 담당자(Knox ID))를 받는다. `POST /admin/systems`가 `ownerIds`를 같은 트랜잭션에 저장한다.
- Text의 `regex` 속성 이름을 "입력값 형식 검사"로 바꾸고(`V014`) 용도·예시 안내를 붙였다.
- S8 Input 속성 순서: 라벨 → 타입 → Input Key → 설명 → 필수 → 값 규칙 → 선행 연결 → 기본값. 기본값 출처는 값이 없으면 "없음"으로 보이고 비우는 버튼이 없다.
- 플러그인 인자에 [Input 값 넣기 ▾]를 두었다(`{{in.<key>}}` 후보 목록).

**구현 메모**
- Knox ID 정리(공백 제거, 빈 값·중복 제거, 50자)는 Backend `models/systems.OwnerIds`, Frontend `OwnerInput`(태그 입력, S7·S8 공용)이 같은 규칙으로 한다. 기존 담당자는 "이름 (ID)"로 보인다. 목록의 담당자 순서는 기존대로 ID 순이다.
- `users.missing`과 Frontend의 사용자 검색 호출이 없어졌다. `GET /users?q=`와 `UserSummary` 타입은 남아 있고 지금은 쓰는 곳이 없다.
- `{{in.<key>}}` 후보는 `definitionModel.templateCandidates`(공통 Section, Item Section이면 같은 Section, 다중 Button·자기 자신 제외)가 서버 `_bind_not_allowed`와 같은 규칙으로 고른다. 메뉴에서 고르면 칸 끝에 붙인다.
- E2E 창 높이를 900으로 올렸다(`e2e/playwright.config.ts`). dev-shell iframe이 800px 고정이라 기본 720에서는 길어진 S7 대화상자의 [저장]이 화면 밖으로 나가 P2·P9a 시나리오가 실패했다. 실제 포털은 iframe 높이 100%라 해당 없다.

**남은 일**
- 회사 DB에 `V014` 적용(P10 이관 문서).

## P9d. 디자인 적용

**결과**: `make lint`, Backend 단위 358 · DB 통합 461, Frontend 445, `make e2e`(P0~P9c 62 + P9d 2 = 64)를 돌렸다. 전체 E2E 첫 실행에서 2건이 실패했다: P9d S1 시나리오는 테스트의 locator가 알림 칩과 행 두 곳에 걸려서(테스트 수정), P3 "a team's alias …"는 팀 선택 뒤 과제명 칸이 안 나와서였다. 고친 뒤 P3·P9d만 다시 돌려 6건 모두 통과했고, P3 실패는 다시 나오지 않아 원인은 조사하지 않았다. E2E가 로컬 `REG`를 비우므로 실행 전 `make db-snapshot`, 실행 뒤 `make db-load-snapshot`으로 되돌렸다.

**문서와 달라진 점** (사용자 결정, screens·spec·README·implementation-plan에 반영)
- 시각 디자인 기준을 캔버스 시안에서 샘플 디자인 가이드로 바꿨다. 이 가이드는 이후 [ui/style.md](ui/style.md)로 통합했고(샘플 HTML과 `docs/design/`은 삭제), 가이드와 다르게 정한 점도 style.md 본문에 흡수했다.
- 상태명은 그대로 두고 색만 뜻에 맞췄다: 지원 중 파랑, 입력 필요 청회색, 완료 회색, 비활성 연회색. 황색은 기한·경고에만 쓴다. 히트맵 DONE은 "지원 종료"로 쓴다.
- 상단 바에 로고·브레드크럼·푸터를 두지 않는다(포털 안 iframe).
- S1: 요약 4칸(보이는 행의 합, 서버 변경 없음), 밑줄 탭, 필터 행. 팀 전환은 Select. ([초기화]는 2026-10-14에 제거, 아래 참고)
- S6: 요약 6칸(누르면 상태 필터), 오류·경고 배너와 [오류 보기 →], 범례 7개([초기화]는 2026-10-14에 제거), 점 + 상태명 칸, Revision 단위 이후 행의 P 칸 "공통", 상세 패널 410px.
- 글꼴: Inter·Noto Sans KR을 번들(`@fontsource`), IBM Plex Sans KR을 뺐다. 코드·ID는 IBM Plex Mono 그대로.

**구현 메모**
- 공통 블록은 `components/Page.tsx`(`PageHeader`, `StatPanel`, `Panel`, `Notice`), 크기·반응형(850/520px)은 `styles/page.css`의 `reg-*` 클래스다. `Panel`의 필터 행은 antd 글자 크기 12px(`ConfigProvider`).
- 상태 색은 `theme.ts`의 `STATE` 한 곳에 있다. `C`의 키는 그대로 두고 값만 바꿨다(`inc*`는 황색 주의 색으로 쓰인다). `heat*` 키는 없앴다.
- 히트맵 배지 `HeatBadge`(점 + 상태명), 점만 `HeatSquare`. 계획에 적은 다른 화면의 `PageHeader` 적용 대신, 제목 글자만 `TITLE`(24px)로 맞췄다(문서 반영).
- 새 글꼴 패키지 때문에 frontend 컨테이너를 다시 띄워야 한다(`npm ci`).
- 완료 뒤 수정: S1에서 스크롤한 뒤 [System 기준] 탭을 누르면 Project 기준으로 돌아가던 버그(P7부터 있었음). 스크롤 위치를 URL에 쓰는 리스너가 첫 로드 때의 갱신 함수를 붙잡고 있어서, react-router 갱신 함수가 그때의 URL에 `scroll`만 얹어 나중에 바꾼 보기·필터를 지웠다. 리스너가 최신 갱신 함수를 ref로 부르게 고쳤다(`OverviewPage.test.tsx` 재현 테스트).
- 완료 뒤 수정(2026-10-14, 사용자 결정): S1·S6 필터 행의 [초기화]를 뺐다. 탭을 바꾼 직후 누르면 바꾸기 전 보기로 돌아가 P9d S1 E2E가 실패했고, 기본 필터(전체 팀·진행 중)에서 바꿀 항목이 적어 필요하지 않다고 봤다. screens.md·ui-guide.md·implementation-plan.md에 반영.

**남은 일**
- 820px 폭과 S3·S4·S5 화면은 눈으로 확인하지 않았다.
- P3 "a team's alias …" E2E의 한 번 실패는 원인 미조사.
