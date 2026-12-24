# API

기능 규칙은 [spec.md](spec.md), 화면은 [ui/screens.md](ui/screens.md)를 따른다.

## 목차

| 절 | 언제 읽는가 |
|---|---|
| [규약](#규약) | 요청·응답 형식, 인증 헤더, 오류 응답과 코드, 페이징 |
| [엔드포인트](#엔드포인트) | 경로 목록(공통, 화면 단위 조회, Project·Revision, Registration, 실행, 시스템 현황, ADMIN, 내부) |
| [주요 요청 · 응답 예시](#주요-요청--응답-예시) | 특정 엔드포인트의 필드 모양(`GET /overview`, `/projects/{id}/hub`, `/registrations/{id}/form`, `PATCH …/values`, `/health/heatmap`, `/systems/{id}/compare`, `PUT /admin/systems/{id}/draft` 등). 헤딩의 엔드포인트 이름으로 찾는다 |


## 규약

| 항목 | 규칙 |
|---|---|
| 기본 경로 | `/api/v1` |
| 형식 | JSON. 필드 이름은 **camelCase**(Pydantic alias로 변환). DB 컬럼 이름은 드러내지 않는다. 날짜는 `YYYY-MM-DD`, 시각은 ISO 8601. |
| 사용자 | 모든 요청에 `X-User-Id` 헤더. Frontend는 포털이 iframe에 넘긴 ID를 메모리에 보관해 붙인다. Backend는 auth adapter에서만 읽는다. (확정·위조 위험 수용, [ADR-0022](adr/0022-portal-integration-contract.md)) |
| 권한 | `/admin/*`은 ADMIN만 호출할 수 있다. 그 밖의 API는 로그인한 사용자 누구나 호출할 수 있다. |
| 내부 API | `/internal/*`는 Airflow만 호출하며, 공유 토큰(`Authorization: Bearer …`)으로 보호한다. |
| 외부 조회 API | `/api/v1/ext/*`는 부서 시스템과 개인(API Client)이 호출하는 읽기 전용 API다. `X-User-Id` 대신 ADMIN이 발행한 API Token(`Authorization: Bearer <토큰>`, 내부 API 토큰과 다름)으로 보호한다. [ADR-0041](adr/0041-external-read-api-shared-token.md), [ADR-0050](adr/0050-ext-api-client-tokens.md) |
| 조회와 쓰기 | **조회는 화면 단위**로, 상태·추천·우선순위를 계산한 결과를 돌려준다. **쓰기는 자원 단위**다. [ADR-0018](adr/0018-screen-level-read-apis.md) |
| 페이지 나누기 | 목록은 전체를 반환한다. **이력만** 커서 방식(`?cursor=&limit=`, 응답 `nextCursor`)이다. |
| 커밋 | 쓰기 요청의 2xx 응답은 트랜잭션이 커밋된 뒤에만 나간다. 커밋이 실패하면 오류 응답이고 아무것도 저장되지 않는다. [ADR-0034](adr/0034-commit-before-response-and-after-commit.md) |
| 동시 편집 | 잠금 없음. 값 저장은 변경된 칸만 보내고, 같은 칸은 마지막 저장이 이긴다. [ADR-0017](adr/0017-changed-fields-last-write-wins.md) |
| 요청 ID | 모든 응답에 `X-Request-Id` 헤더(요청마다 새로 만든 ID). Backend 로그의 그 요청 줄마다 같은 ID가 찍힌다([architecture.md](architecture.md#로그)). 처리되지 않은 예외의 500과 `/healthz`에는 없다. |

### 오류 응답

```json
{ "code": "VALIDATION_FAILED",
  "message": "Check your input",
  "fields": [ { "inputKey": "jira_key", "item": null, "reason": "REGEX_MISMATCH" } ] }
```

| HTTP | 경우 | `code` 예 |
|---|---|---|
| 400 | 검증 실패(형식 오류, 옵션에 없는 값, Link Input 수정) | `VALIDATION_FAILED` |
| 401 | `X-User-Id` 헤더가 없거나 `V_HR_USER`에 없는 사용자 | `UNAUTHENTICATED` |
| 403 | ADMIN이 아닌 사용자가 `/admin/*` 또는 ADMIN 전용 쓰기(`PUT /projects/{id}/teams`·`/aliases`) 호출 | `FORBIDDEN` |
| 404 | 대상 없음 | `NOT_FOUND` |
| 409 | 규칙 위반(등록 건이 있는 System의 Scope 변경·삭제, 순환 관계, PR 선행 → P 후행 Input 연결(Scope 변경으로 생기는 경우 포함), 규칙을 어기게 되는 Scope 변경, Input 연결이 남은 선행 제거, 허용되지 않는 Input 연결(Checkbox, Item→공통, 타입 불일치), Jira 연결 인자가 Jira 목록이 아닌 Input을 참조, 읽기 전용 코드 수정, 같은 Project Code + NickName 조합, 외부 진입에서 Project Code만으로 Project를 정할 수 없음) | `RULE_VIOLATION` |
| 422 | ADMIN Query 규약 위반(SELECT 외 문장, 허용되지 않은 바인드 변수, P System의 `:revision`, 다중 값 Input이나 다른 Item Section을 가리키는 `:in_*`, Health Check의 `:user_id`·`:item_name`·Item Section `:in_*`, 결과 컬럼 누락, 타임아웃, 실행 중 SQL 오류, Sync Query의 허용되지 않는 문장·쓰기 대상) | `QUERY_REJECTED` |
| 502 | 옵션 API가 외부 시스템 호출에 실패(설정에 없는 Jira 연결 키, 없는 대상, 인증·연결 실패, 타임아웃, 예상하지 못한 응답). `message`에 실패한 연결 이름과 이유를 담는다 | `OPTION_API_FAILED` |

`fields`의 형식은 두 가지다. Input 값 검증은 위 예처럼 `{ inputKey, item, reason }`이다. 요청 본문 자체의 형식 오류(필드 누락, 타입 불일치)는 `{ field, reason }`이며, `field`는 camelCase 경로(예: `changes.0.values`)다.

`QUERY_REJECTED`의 `fields`는 `{ reason, detail }` 목록이다. `reason`은 `NOT_SELECT`(SELECT/WITH가 아님), `MULTIPLE_STATEMENTS`, `FORBIDDEN_KEYWORD`(DML·DDL·PL/SQL 키워드), `BIND_NOT_ALLOWED`(화이트리스트 밖이거나 용도·문맥상 금지된 바인드), `MISSING_COLUMN`(용도별 결과 컬럼 누락), `NOT_DML`(Sync Query 문장이 허용 형태의 INSERT·UPDATE·MERGE·DELETE가 아님), `MULTI_TABLE_INSERT`(`INSERT ALL`·`INSERT FIRST`), `TARGET_NOT_TABLE`(쓰기 대상이 서브쿼리·View·DB link이거나 synonym의 최종 객체가 TABLE이 아님), `TARGET_UNRESOLVED`(쓰기 대상을 DB 사전으로 따라갈 수 없음. 이 둘의 `detail`은 적힌 대상 이름과, 알 수 있으면 최종 객체 `스키마.이름`), `SYNC_UNIT_MISMATCH`(실행 단위와 맞지 않는 바인드: Registration 단위 문장의 `:item_name`·Item Section `:in_*`, Item 단위 문장의 다른 Section `:in_*`, `detail`은 바인드 이름), `TEMPLATE_PLACEHOLDER`(예제 쿼리의 자리 표시가 남음. Health Check는 `<STATUS_COLUMN>`·`<MESSAGE_COLUMN>`·`<YOUR_STATUS_TABLE>`로 저장·테스트 때, Input 쿼리는 [spec.md](spec.md#저장과-동시-편집)의 자리 표시로 Draft 발행 때 막는다. 남은 문구마다 한 항목이고 `detail`은 그 문구), `TIMEOUT`, `SQL_ERROR`(실행 중 Oracle 오류이면 `detail`에 ORA 메시지, 닫히지 않은 따옴표·주석이면 실행 전에 거부) 중 하나다. `detail`은 해당 키워드·바인드·컬럼 이름이다. 타임아웃이 나면 드라이버가 서버에 중단을 요청하고 응답을 같은 시간만큼 기다리는데, 그 안에 응답이 없으면 드라이버가 연결을 끊는다. 이때는 요청의 트랜잭션이 사라졌으므로 Action `ERROR`·Health Check FAIL·빈 기본값으로 바꾸지 않고 **요청 전체를 422 `QUERY_REJECTED`(`TIMEOUT`)로 끝낸다**(앞서 한 변경은 저장되지 않는다).

필수 누락은 오류가 아니다. 저장이 성공하고, 응답에 다시 계산한 `status`와 `missingCount`가 담긴다.

## 엔드포인트

삭제 API(`DELETE`)에 `?dryRun=true`를 붙이면 지우지 않고 함께 지워질 건과 영향받는 후행 목록만 돌려준다. 화면은 이것으로 확인 대화상자를 그린다.
Project·Revision 삭제의 응답은 `{ "deletable": false, "registrations": [ { "id": 31, "systemName": "BusCfg", "revisionName": "EVT1", "deletable": false } ] }`이다. 요청자가 지울 수 없는 건이 하나라도 있으면 실제 삭제는 409다.

### 공통
| 메서드 · 경로 | 용도 |
|---|---|
| `GET /me` | 사용자 ID, 이름, 팀, ADMIN 여부(`isAdmin`) |
| `GET /users?q=` | 사용자 검색(ID·이름, 최대 20명). System 담당자 선택 등에 쓴다. |
| `GET /lookups` | Product Type, 코드, Sub Category 타입, 팀(`V_HR_USER`의 팀 목록), 발행된 System(`systems: [ { systemId, name, scope, group } ]`, S1·S6 System 필터), System Group 목록(`systemGroups: ["Infra", …]`, 모든 System의 그룹을 중복 없이 대소문자를 무시한 이름순으로, 대소문자만 다르면 대문자를 먼저. 미분류는 넣지 않는다) 등 기준 데이터 |

### 화면 단위 조회
| 메서드 · 경로 | 화면 |
|---|---|
| `GET /overview?view=project\|system&team=mine\|all&status=ongoing\|all&system=&systemGroup=&q=` | S1 Project System 현황. `team` 기본값은 `all`. `systemGroup`은 그룹 이름이고, 미분류는 `__NONE__`이다 |
| `GET /projects/{id}/hub` | S3 허브 |
| `GET /projects/{id}/system-candidates?revisionId=` | S4 System 선택: 발행된 System(사용 중이거나 이미 등록됨)마다 Code, 이름, 설명, Scope, System Group(`group`, 미분류면 `null`), 담당자 이름, 이 Project(PR은 그 Revision)의 등록 ID·상태, 비활성이면 비활성화한 사용자 표시명과 시각(`deactivatedBy`, `deactivatedAt`, 아니면 `null`), 내가 담당 여부, 추천 사유(`recommend`, 허브와 같은 객체 목록)와 `daysLeft`, 선행(`predecessors: [ { systemId, name, description, scope, available, unavailableReason, registrationId, status, missingCount, revisions } ]`, 이 Project·Revision 기준. 항목 모양은 아래 등록 입력 폼의 `predecessors`와 같다). `revisionId`가 없으면 PR System의 추천은 모든 Revision의 사유를 합치고 `daysLeft`는 가장 작은 값이다. |
| `POST /registration-plans` | S4 등록 계획(누락된 선행 System을 순서대로, 아래 예시) |
| `GET /registrations/{id}/form` | S5 입력 |
| `GET /systems/{id}/new-form?projectId=&revisionId=` | S4 입력 단계(Registration 생성 전 폼과 기본값 미리보기). 아직 없는 Revision이면 `revisionId` 대신 `revisionName`(S5-E 팝업 진입, 기본값 쿼리의 `:revision`에 그 이름, 그 Revision의 선행 Registration은 없는 것으로 본다). 둘이 함께 오면 400 `VALIDATION_FAILED` |
| `GET /embed/registration?projectId=\|plmCode=\|projectCode=(&projectName=)&systemCode=&revisionName=` | S5-E 팝업 진입 판정(쓰기 없음). `{ projectId, systemId, scope, revisionId, revisionName, registrationId, available, unavailableReason }`. Project는 `projectId`(우리 Project ID), `plmCode`(PLM Project Code), `projectCode`(`PROJECT_CODE`의 현재 값, 선택 `projectName`과 함께) 중 **정확히 하나**로 가리킨다. `projectName`은 Project NickName이다. `projectCode`·`projectName`은 대소문자와 앞뒤 공백을 무시한다. 빈 값(공백만 포함)은 주지 않은 것과 같다. 키가 없거나 둘 이상이거나 `projectName`만 주면 400 `VALIDATION_FAILED`(`{ field: "project", reason: "ONE_KEY_REQUIRED" }`), `projectCode`만이나 `plmCode`로 여러 Project가 찾아지면 409 `RULE_VIOLATION`(`{ field: "projectCode" \| "plmCode", reason: "AMBIGUOUS" }`)다([ADR-0044](adr/0044-project-code-not-unique.md), [ADR-0048](adr/0048-plm-code-shared-by-projects.md)). `revisionName`은 정규화해 찾고 정규화한 값을 돌려준다. `registrationId`는 이 Project(PR은 그 Revision)의 Registration(DEACTIVATED 포함), 없으면 null. PR인데 Revision이 없으면 `revisionId` null(저장할 때 추가). P System이면 `revisionName`을 무시하고 둘 다 null. `available`·`unavailableReason`은 S4 선행 항목과 같은 판정이다. 없는 Project·System은 404 `NOT_FOUND`(`fields: [{ field: "projectId" \| "plmCode" \| "projectCode" \| "systemCode", reason: "NOT_FOUND" }]`, Project는 준 키의 이름), PR인데 `revisionName`이 없으면 400 `VALIDATION_FAILED`(`{ field: "revisionName", reason: "REQUIRED" }`) |
| `GET /registrations/{id}/history?cursor=` | S5 변경 이력(값 이력 + 이벤트 이력) |
| `GET /systems/{id}/registrations?team=mine\|all&status=` | S12 Project 목록(아래 예시, `team` 기본값 `all`). 고를 수 있는 열과 모든 열의 값을 함께 돌려주고, 열 선택은 화면이 한다. |
| `GET /systems/{id}/compare?regs=&base=` | S12 값 비교(아래 예시). `regs`는 이 System의 Registration ID 목록(1개 이상, 아니면 400), `base`가 없으면 첫 번째 |
| `GET /health/heatmap?view=project\|revision&team=mine\|all&status=ongoing\|all&state=&projectIds=&systemIds=&systemGroup=` | S6 히트맵(`team` 기본값 `all`). `systemGroup`(미분류는 `__NONE__`)은 `systemIds`와 같은 방식으로 열과 `summary`를 좁히고(둘 다 있으면 둘 다 적용), 그 그룹 System의 칸이 없는 행을 뺀다. `systemIds`도 같아서, 고른 System의 칸이 없는 행을 뺀다. `state`(ERROR/WARNING/…)는 상태별 건수 카드 필터로, 그 상태인 칸만 남긴다(`summary`는 그대로). `projectOptions`는 팀·상태 필터만 적용한 Project 목록(Project 필터용) |
| `GET /health/{regId}/history?cursor=&limit=` | S6 체크 이력 `{ entries: [{ status, message, checkedAt }], nextCursor }`, 최신순 |

### Project · Revision
| 메서드 · 경로 | 용도 |
|---|---|
| `GET /projects?q=&registered=` | 우리 Project 검색(공통명·모든 Alias·코드, 최대 20건). 이름은 조회자 팀의 표시명이다. Project 선택 상자(쿼리 테스트의 샘플 Project 등)에 쓴다. `q`가 비어 있으면 코드순 앞 20건(상자를 열면 바로 보이는 목록). `registered=true`이면 어느 System이든 Registration이 1건 이상 있는 Project만 준다(상태 체크 테스트의 샘플 Project). |
| `GET /erp/projects?q=` | 전사 검색(PLM 이름·이름·PLM 코드, 코드·PLM 코드순 최대 20건) `{ items, total }`. 코드로는 찾지 않는다. 항목은 전사 행 하나이고, 같은 코드의 행(변형)이 여러 건 나올 수 있다(PLM 코드로 구분). `registeredProjects`는 같은 PLM 코드로 등록된 우리 Project 목록 `[{ id, code, name }]`(Project ID, Project Code, NickName, ID순, 없으면 `[]`)이다. 한 전사 행에 여럿일 수 있고 행은 한 번만 나온다([ADR-0048](adr/0048-plm-code-shared-by-projects.md)). 전사 이름이 비어 있으면 `name`은 null. `praDate`는 전사 PRA(`YYYY-MM-DD`, 없으면 null)다. `q`가 비어 있으면 전체에서 앞 20건. `total`은 조건에 맞는 전체 건수 |
| `GET /erp/projects/by-plm-code/{plmCode}` | 전사 행 하나(`GET /erp/projects` 항목과 같은 모양). PLM 코드는 전사 행의 유일 키다. 없으면 404 `NOT_FOUND`. S3 신규 모드의 `?plmCode=` 미리 선택에 쓴다 |
| `GET /erp/projects/{code}/revisions?projectId=` | Revision 후보. `added`는 `projectId` Project의 Revision 기준이다(없으면 모두 false). 같은 Project Code의 다른 Project는 보지 않는다 |
| `GET /projects/by-plm-name?name=` | PLM Project Name 판정 `{ projectIds, erpRows }`. 이름은 앞뒤 공백·대소문자만 무시하고 완전히 같아야 한다. `projectIds`는 PLM Project Name이 같은 우리 Project(LOCAL·종료 포함)와 `erpRows`의 `registeredProjects`를 합친 것(중복 없음, 오름차순). `erpRows`는 이름이 같은 전사 행(`GET /erp/projects` 항목과 같은 모양, 코드·PLM 코드순). `name`이 비거나 공백뿐이면 400 `VALIDATION_FAILED`. S3 신규 모드의 `?plmName=`에 쓴다 |
| `POST /projects` | 생성. `code`·`name`·`productType`·`praDate` 필수(`code`·`name`이 공백뿐이면 400 `VALIDATION_FAILED`, `field`는 그 이름. 이 PATCH들과 `/code`도 같다). `plmCode`·`plmName`은 `source: ERP`이면 필수이고, LOCAL이면 생략하거나 비워도 된다(NULL로 저장). `praDate`는 전사 값과 달라도 된다(잠그지 않음). `source: ERP`이면 `plmCode`가 전사에 있어야 하고(아니면 400 `VALIDATION_FAILED`, reason `NOT_IN_ERP`), `productType`·`plmName`은 그 전사 행에 값이 있으면 같아야 한다(아니면 400 `VALIDATION_FAILED`, 필드마다 reason `ERP_LOCKED`). 같은 Project Code + NickName 조합(둘 다 대소문자·앞뒤 공백 무시)을 다른 Project가 쓰면 409 `IN_USE`(`field: code`, `detail`은 그 Project ID). Project Code만 같은 것과 PLM 코드가 같은 것은 허용한다([ADR-0044](adr/0044-project-code-not-unique.md), [ADR-0048](adr/0048-plm-code-shared-by-projects.md)). P Default System을 자동 등록한다. |
| `DELETE /projects/{id}` | 삭제. 남은 Registration이 모두 요청자가 삭제할 수 있는 건이면 함께 지우고, 아니면 409 |
| `PATCH /projects/{id}` | 메타데이터, 상태(진행/종료). 종료된 Project를 진행으로 바꾸면 자동 종료 대상에서 빠진다(spec.md → Project Status). ERP Project의 `productType`·`plmName`·`plmCode`는 연결된 전사 행에 값이 있으면 바꿀 수 없다(400 `VALIDATION_FAILED`, 필드마다 reason `ERP_LOCKED`). 연결된 전사 행이 없으면 모두 바꿀 수 있다. LOCAL의 `plmCode`를 전사에 있는 값으로 바꾸면 SOURCE가 ERP가 된다. PLM 코드는 다른 Project가 써도 된다. `name`을 바꿔 Project Code + NickName 조합이 다른 Project와 같아지면 409 `IN_USE`(`field: code`, `detail`은 그 Project ID). `praDate`는 언제나 바꿀 수 있고 null은 400 `VALIDATION_FAILED`다. 바뀌면 그 Project의 모든 Registration 상태를 다시 계산한다(`PRA_CHANGE`). |
| `POST /projects/{id}/resync` | 전사 값 재동기화(`fields`: `plmName`·`productType`·`praDate` 중 선택). 우리 PLM 코드와 같은 전사 행의 값으로 바꾼다. 그 행이 없으면 409 `RULE_VIOLATION`. 전사 PRA가 비어 있으면 `praDate`는 비교·재동기화하지 않는다. `praDate`가 바뀌면 상태를 다시 계산한다(`PRA_CHANGE`). |
| `PATCH /projects/{id}/code` | Project Code 변경(이력 기록). 본문 `{ code, name? }`. `name`(NickName)을 함께 주면 코드와 함께 바꾸고(코드가 그대로여도 `name`은 저장한다, 이력은 코드가 바뀔 때만), 조합은 바뀐 두 값으로 판단한다(편집 대화상자가 둘을 한 번에 바꿀 때). 그 조합을 다른 Project가 쓰면 409 `IN_USE`(`field: code`)와 그 Project ID이고 아무것도 바꾸지 않는다. SOURCE는 바뀌지 않는다([ADR-0027](adr/0027-erp-link-by-plm-code-free-project-code.md)). |
| `PUT /projects/{id}/teams` · `PUT /projects/{id}/aliases` | 관련 팀, 팀별 과제명. **ADMIN만**(아니면 403). `POST /projects`는 관련 팀을 넣지 않는다(생성 직후 비어 있음). |
| `POST /projects/{id}/revisions` | Revision 추가(`name`). 이름은 대문자로 바꾸고 공백을 없애 저장한다. 정규화한 이름이 비면 400 `VALIDATION_FAILED`(`field: name`, `BLANK`), UTF-8 50바이트를 넘으면 400(`TOO_LONG`), 이미 있으면 409. PR Default System을 자동 등록한다. |
| `DELETE /revisions/{rid}` | 삭제. 조건은 Project 삭제와 같다. |
| `PATCH /revisions/{rid}` | 이름 변경(이력 기록). 이름 검사는 추가와 같다. |

### Registration
| 메서드 · 경로 | 용도 |
|---|---|
| `POST /registrations` | 생성(`changes`로 초기 값 포함 가능). Link·Prefill과 기본값을 채우고 상태를 계산하며, 이미 있는 후행에 Link를 동기화한다. 선택 항목 `origin`은 `MANUAL`(기본) 또는 `PREDECESSOR`(등록 계획의 선행 단계)다. 대상의 Registration이 이미 있으면(같은 대상을 동시에 추가해 늦은 쪽 포함) 409 `RULE_VIOLATION` "이미 추가된 System입니다"(`{field: systemId, reason: ALREADY_ADDED, detail: 그 Registration ID}`). |
| `POST /embed/registrations` | S5-E에서 아직 없는 Revision에 추가. 본문은 `POST /registrations`와 같고 `revisionId` 대신 `revisionName`(필수, PR System만, 아니면 400). 한 트랜잭션에서 Revision 추가(`POST /projects/{id}/revisions`와 같은 규칙, 그 사이 생겼으면 그 Revision) → 새로 추가했으면 PR Default System 자동 등록 → 대상의 Registration이 있으면(방금 자동 등록된 건) 값 저장(`PATCH …/values`와 같은 처리), 없으면 생성(`MANUAL`). 이미 있던 Revision에 대상 Registration도 있으면 409 `RULE_VIOLATION`(`detail`: 그 Registration ID, 동시 저장의 늦은 쪽 포함). 새로 추가할 Revision 이름이 정규화 후 UTF-8 50바이트를 넘으면 400 `VALIDATION_FAILED`(`field: revisionName`, `TOO_LONG`)이고 아무것도 저장하지 않는다. 응답은 `POST /registrations`와 같다. 실패하면 모두 롤백된다([ADR-0037](adr/0037-system-page-popup-embed.md)) |
| `PATCH /registrations/{id}/values` | **변경된 칸만** 저장. 검증, Link 동기화, 상태 재계산. 비활성인 건은 409 `RULE_VIOLATION` |
| `PATCH /registrations/{id}` | 지원 기간(상태 재계산). 비활성인 건은 409 `RULE_VIOLATION` |
| `POST /registrations/{id}/deactivate` · `POST /registrations/{id}/reactivate` | 비활성, 해제. 응답 `{ status, missingCount }`. 이미 비활성인 건의 비활성화, 비활성이 아닌 건의 해제는 409. Link로 연결된 후행 Registration도 다시 계산한다(P6). |
| `GET /registrations/{id}/sync` | Sync 반영 상태(다른 시스템이 반영 여부를 확인할 때). `{ use, systemStopped, state, lastAppliedAt, lastError }`. `use`는 System의 Sync 사용 여부, `systemStopped`는 System이 Sync 멈춤인지(그동안 `state`는 `PENDING`으로 남는다), `state`는 `PENDING`/`RUNNING`/`DONE`/`SKIPPED`/`FAILED`이고 Sync 상태가 아직 없으면 `null`, `lastAppliedAt`은 마지막 성공 시각, `lastError`는 실패 중일 때의 오류 메시지. 로그인한 사용자 누구나 |
| `DELETE /registrations/{id}` | 삭제(204). PM은 사용자 입력이 없는 건만, ADMIN은 언제나(아니면 409). `?dryRun=true`는 `{ deletable, successors: [ { registrationId, systemName, projectDisplayName, revisionName } ] }`(후행 목록은 P6부터). Link로 연결된 후행을 다시 계산한다. |
| `GET /registrations/{id}/copy-sources` · `POST /registrations/{id}/copy-preview` | 값 불러오기 대상(같은 System의 다른 Registration), 미리보기(아래 예시). 적용은 values PATCH, 출처 `COPY` |

### 실행 (ADMIN Query · Action)
등록 건이 아직 없어도 호출할 수 있도록, 등록 건 ID 대신 **(System, 버전, Project, Revision)**을 받는다. 화면의 현재 값을 `formValues`로 보낸다. `formValues.common`은 공통 Section 값, `formValues.item`은 호출한 Input이 속한 Item의 값이다.

| 메서드 · 경로 | 용도 |
|---|---|
| `POST /runtime/options` | Dropdown/Button 목록(쿼리 옵션, 옵션 API). 응답 `{ options: [ { value, label } ], truncated }`. 옵션 API는 상한이 없어 `truncated`가 항상 `false`이고, 호출 실패는 502 `OPTION_API_FAILED`다. 옵션 API는 정의와 참조 값을 읽은 뒤 DB 연결을 돌려주고 호출한다. |
| `POST /runtime/action` | Checkbox 검증. 항상 200 `{ status: "OK" \| "FAIL" \| "ERROR", message }`. 쿼리 규약 위반·타임아웃·SQL 오류·플러그인 예외는 `ERROR`이며, 화면은 FAIL과 같이 체크를 막는다. |
| `POST /runtime/subcat-candidates` | Block/Label 후보 목록. 요청에 `inputKey` 대신 `sectionKey`. 응답 `{ candidates: [ { value, label } ], truncated }`(`LABEL`이 없으면 `VALUE`) |

`versionId`는 그 System의 발행(또는 종료) 버전이어야 한다(Draft는 404). Project·Revision이 System의 Scope와 맞지 않으면 400이다. 쿼리가 참조하는 `:in_*` 칸이 `formValues`에서 비어 있으면 400(`reason: INPUT_EMPTY`, `inputKey`에 비어 있는 칸)이다. options와 subcat-candidates의 쿼리 오류는 422 `QUERY_REJECTED`다.

### 시스템 현황
| 메서드 · 경로 | 용도 |
|---|---|
| `POST /health/{regId}/run` | 한 건 즉시 체크(동기, 최대 5초). 결과 저장·연속 횟수·메일은 배치와 같다. 응답 `{ status, message, streak, checkedAt }`. 대상이 아니면(IN_PROGRESS 아님, 쿼리 없음, 사용 안 함) 409 `RULE_VIOLATION` |
| `POST /health/run-all` | 전체 체크(비동기). 202 + `{ jobId }`. 이미 실행 중인 전체 체크가 있으면 새로 시작하지 않고 그 `jobId`를 반환한다. |
| `GET /jobs/{jobId}` | `{ jobId, type, status(RUNNING/DONE/FAILED), total, done, startedAt, finishedAt, error }`. 개별 Registration의 쿼리 실패는 그 건의 FAIL일 뿐이고 작업은 DONE으로 끝난다. FAILED는 작업 자체가 중단된 경우다(쿼리 타임아웃으로 연결이 끊긴 경우 포함, 남은 대상은 확인하지 않는다). 없으면 404 |

### ADMIN
| 메서드 · 경로 | 용도 |
|---|---|
| `GET /admin/systems` · `POST /admin/systems` | 목록, 생성. 생성 본문의 `systemGroup`은 필수다. 앞뒤 공백을 지운 뒤 비었거나, UTF-8 100바이트를 넘거나, `__NONE__`이면 400 `VALIDATION_FAILED`(`field: systemGroup`)다. 대소문자는 받은 그대로 저장한다. System 응답에 `systemGroup`(미분류면 `null`), `registrations: { ongoing, total }`(진행 = INCOMPLETE·IN_PROGRESS, P9). 목록 응답의 System마다 `sync: { use, stopped, unresolvedFailures }`(Sync Query 사용 여부, Sync 멈춤 여부, 미해결 실패 Registration 수, P9zo). 생성 시 `systemCode`가 형식(영문 대문자 시작, 대문자·숫자·`_`, 30자 이내)에 맞지 않으면 400 `VALIDATION_FAILED`(`field: systemCode`). 생성 본문은 `description`(선택)과 `ownerIds`(선택, Knox ID 목록)도 받아 같은 트랜잭션에 저장한다 |
| `GET /admin/systems/{id}` · `PATCH /admin/systems/{id}` · `DELETE /admin/systems/{id}` | 기본 정보(PATCH의 `systemGroup`은 다른 필드처럼 보내지 않거나 `null`이면 그대로다. 비울 수는 없고, 빈 문자열이면 400이다. 공백 제거와 검사는 생성과 같다. Scope 변경은 등록 건이 있으면 409, PR 선행 → P 후행 Input 연결이 생기게 되면 409 `SCOPE_MISMATCH`(`detail`은 `<systemCode>.<inputKey>`), 삭제는 등록 건이 있거나 다른 System이 참조하면 409) |
| `PUT /admin/systems/{id}/owners` · `PUT /admin/systems/{id}/health-query` | 담당자(`{ userIds }`, Knox ID 목록. 앞뒤 공백을 지우고 빈 값과 중복을 뺀 뒤 그대로 저장하며 HR에 있는지 검사하지 않는다), 상태 체크 쿼리(바로 적용). health-query 요청 `{ sqlText \| null, use }`(null이면 쿼리 삭제, 쿼리 없이 `use: true`는 400). `GET`도 있으며 응답은 `{ sqlText, use, recent: { ok, warn, fail, lastCheckedAt }, items(최근 결과, 나쁜 순 10건) }`. System 응답에 `healthCheck`(쿼리 있고 사용) |
| `GET /admin/systems/{id}/health-query/binds?projectId=&revisionId=` | 상태 체크 쿼리에 쓸 수 있는 바인드와 샘플 값(S8 바인드 표). 응답 `{ registrationId, binds: [ { name, label, value, editable } ] }`. `binds`는 `project_code`, `revision`(PR System만), 최신 정의(발행 전이면 Draft)의 공통 Section 단일 값 Input마다 `in_<key>`(label은 Input 라벨, `editable: true`) 순서다. `projectId`가 없으면 `value`는 모두 `null`이다. 있으면 `project_code`·`revision`에 샘플 값을, `in_*`에는 그 Project·Revision에 이 System의 Registration이 있을 때 저장된 값을 넣는다(`registrationId`, 없으면 `null`). 없는 Project는 404, 그 Project에 없는 Revision은 400 |
| `GET /admin/systems/{id}/sync-query` · `PUT` | Sync Query(바로 적용, [spec.md](spec.md#sync-query)). PUT 요청 `{ use, statements: [ { sqlText, sectionKey } ] }`(목록 전체를 바꾸고 순서가 실행 순서. `sectionKey`가 `null`이면 Registration당 1번, 있으면 그 Item Section의 Item마다. 최신 정의(발행 전이면 Draft)에 없는 Item Section이면 400). 문장이 없는데 `use: true`이면 400. 사용 안 함에서 사용으로 바꾸면 같은 트랜잭션에서 그 System의 Registration마다 현재 지문을 기준으로 적어 둔다(실행하지 않음, [spec.md](spec.md#sync-query) → 트리거). 문장마다 SYNC 용도로 검사해 위반이면 422 `QUERY_REJECTED`이고 아무것도 바꾸지 않는다(`fields`에 `seq`가 붙는다). 저장할 때마다 변경 이력 1건. 저장하면 Sync 멈춤도 풀린다([spec.md](spec.md#sync-query) → System 멈춤). GET 응답 `{ use, statements: [ { seq, sqlText, sectionKey, sectionName } ], problems: [ { seq, inputKey \| null, sectionKey \| null } ], stop, updatedBy, updatedAt }`. `stop`은 Sync 멈춤이면 `{ stoppedAt, runId, registrationId, projectDisplayName, revisionName, failSeq, failItemName, error }`(멈추게 한 시도), 아니면 `null`. `problems`는 최신 발행 버전에 없는 `:in_*` 참조나 실행 단위 Section(문제 상태) |
| `GET /admin/systems/{id}/sync-query/binds?projectId=&revisionId=` | Sync Query 바인드 표. 모양은 health-query/binds와 같고, `binds`는 `project_code`, `revision`(PR System만), `item_name`, 최신 정의(발행 전이면 Draft)의 공통 Section과 Item Section Input마다 `in_<key>`(다중 선택 Dropdown·Button 포함, `sectionKey`가 붙음) 순서다. 샘플 Registration이 있으면 Item Section별 Item과 그 Section Input의 저장된 값 `items: { <sectionKey>: [ { itemName, values: { "in_<key>": … } } ] }`도 준다(S8 바인드 표의 Item별 칸) |
| `POST /admin/systems/{id}/sync-query/test` | 테스트 실행(실행 후 롤백, 저장 안 함). 요청 `{ statements: [ { sqlText, sectionKey } ], sampleProjectId, sampleRevisionId?, binds: { "in_<key>": …, "item_name": … }, itemBinds?: { <sectionKey>: { <itemName>: { "in_<key>": … } } } }`(샘플 Registration에 그 Section의 Item이 있으면 Item마다 실행하고 `item_name`은 쓰지 않는다. 그 Item의 Section Input은 `itemBinds`에 값이 있으면 그 값을, 없으면 저장된 값을 쓴다. 샘플에 없는 Item 이름은 400). 샘플 Project는 필수(없으면 400). 응답 `{ ok, results: [ { seq, itemName, rowCount } ], error: { seq, itemName, message } \| null }`. 검사 위반은 422 `QUERY_REJECTED`, 실행 중 ORA 오류는 200 `ok: false`, 제한 시간(전체 30초) 초과는 driver가 연결을 끊으므로 422 `QUERY_REJECTED`(`TIMEOUT`, `seq` 포함) |
| `GET /admin/systems/{id}/sync-query/history?cursor=&limit=20` | 변경 이력 `{ entries: [ { histId, use, statements: [ { seq, sqlText, sectionKey } ], changedBy, changedAt } ], nextCursor }`, 최신순. `GET /admin/sync-def-hist/{histId}`는 이력 1건(실행 결과에서 그 시도의 정의 보기) |
| `GET /admin/systems/{id}/sync-states?result=fail&q=&cursor=&limit=50` | 실행 결과. 한 항목이 Registration 하나다(Sync 상태가 있는 것. [사용]으로 켤 때 기준 지문만 적히고 요청이 한 번도 없었던 행은 넣지 않는다). `q`는 Project 표시 이름·Revision 이름의 부분 일치(대소문자 무시). `{ counts: { all, fail }, entries: [ { registrationId, registrationDeleted, projectDisplayName, revisionName, state, event, tryCount, nextRunAt, lastRun: { runId, status, skipReason, rowCount, error, failSeq, failItemName, defHistId, finishedAt } \| null } ], nextCursor }`, 마지막 활동(마지막 시도 또는 요청) 최신순. `state`는 `PENDING`(대기)/`RUNNING`/`DONE`(반영됨)/`SKIPPED`/`FAILED`, `event`는 반영되지 않은 요청의 표시(REGISTERED/CHANGED, 남은 요청이 없으면 `null`). `result=fail`이면 미해결 실패만. `counts`는 `q`를 적용한 전체·미해결 실패 수(`result`와 관계없음, S8 "전체 n · 실패만 n"). `GET /admin/registrations/{regId}/sync-runs?cursor=&limit=20`은 그 Registration의 시도 기록 `{ entries: [ { runId, reqSeq, event, tryNo, status, skipReason, rowCount, error, failSeq, failItemName, defHistId, startedAt, finishedAt } ], nextCursor }`, 최신순 |
| `POST /admin/systems/{id}/sync-resume` | Sync 멈춤 풀기(정의는 그대로). 멈춤 칸을 비우고 남은 요청은 다음 `sync-retry`가 넘긴다. 응답 200 `{ systemId }`. 멈춤이 아니면 409 `RULE_VIOLATION`. ADMIN이면 누구나 |
| `POST /admin/registrations/{regId}/sync-retry` | 미해결 실패 건의 재실행. 요청 번호를 올리고 시도 횟수를 0으로 되돌린 뒤, 커밋 후 Sync worker에 넘긴다(`after_commit`). 응답 202 `{ registrationId }`. 미해결 실패가 아니거나, System이 Sync를 쓰지 않거나, Sync 멈춤이거나, Registration이 IN_PROGRESS가 아니면 409 `RULE_VIOLATION` |
| `GET /admin/action-plugins` | 등록된 Checkbox 플러그인 `[ { key, label, params: [ { name, label, required } ] } ]`. S8 속성 패널이 플러그인 인자 칸을 그린다. 로컬 전용 가짜 플러그인은 로컬 설정에서만 나온다. |
| `GET /admin/option-apis` | 등록된 옵션 API와 Jira 연결 `{ apis: [ { key, label, params: [ { name, label, required, kind } ] } ], jiraInstances: [ { key, name } ] }`. `kind`는 `TEXT`(일반 인자) 또는 `JIRA`(Jira 연결 인자). S8 속성 패널이 출처 "API로 가져오기"의 칸을 그린다. 토큰과 주소는 담지 않는다. 로컬 전용 가짜는 로컬 설정에서만 나온다([spec.md](spec.md#옵션-api)). |
| `POST /admin/option-apis/test` | S8 미리보기의 옵션 API 실행(저장 안 함). 요청 `{ apiKey, params: { <name>: <값> }, projectId?, revisionId?, item? }`(템플릿은 화면이 미리보기 값으로 채워 보낸다). 응답 `{ options: [ { value, label } ], truncated: false }`. 없는 옵션 API(`BAD_VALUE`), 선언하지 않은 인자(`UNKNOWN_ATTR`), 빠진 필수 인자(`MISSING_ATTR`), 설정에 없는 Jira 연결 키(`BAD_VALUE`)는 400 `VALIDATION_FAILED`, 호출 실패는 502 `OPTION_API_FAILED`다. 외부 호출 중에는 DB 연결을 잡지 않는다. |
| `POST /admin/systems/{id}/draft` · `GET` · `PUT` · `DELETE` | Draft 생성(최신 발행 버전 복사, 이미 있으면 409), 조회(최신 발행 버전 대비 `changes`와 막지 않는 `warnings` 포함), **전체 저장**(충돌 검사 없음, 마지막 저장 우선), 폐기(Draft에서 새로 만든 논리 Input·Section도 삭제). System을 만들면 공통 Section(`common`)만 있는 Draft가 함께 생긴다. |
| `POST /admin/systems/{id}/draft/publish` | 발행. 변경 요약을 반환한다. Input 쿼리에 예제 자리 표시가 남아 있으면 422 `QUERY_REJECTED`(`TEMPLATE_PLACEHOLDER`). |
| `PATCH /admin/versions/{vid}/display` | 라벨, 설명, 순서만 바로 수정. `vid`는 최신 발행 버전이어야 하며(아니면 409), Draft가 있으면 같이 반영한다. Input Group은 바꿀 수 없다(Draft에서만). 순서를 바꾼 결과가 그 버전이나 Draft에서 Input Group 순서 규칙("Input Group 없는 Input → Input Group별 연속 묶음")을 어기면 409 `RULE_VIOLATION`(`INPUT_GROUP_ORDER`)이고 아무것도 바꾸지 않는다. Section 이름을 그 버전이나 Draft의 Input Group 이름이나 `Common`과 겹치게 바꾸면 400 `VALIDATION_FAILED`(`DUPLICATE_GROUP_NAME`). 공통 Section의 이름은 바꾸지 않는다(보내도 무시). Section의 `itemLabel`·`itemDescription`·`itemPlaceholder`(P9zq)도 고칠 수 있다: 생략하면 그대로, `null`(또는 공백뿐인 값)이면 없앤다. 검증은 Draft 저장과 같다(400 `ITEM_GUIDE_TOO_LONG`·`ITEM_GUIDE_NOT_ALLOWED`). Input `label`이 UTF-8 200바이트를 넘으면 400 `LABEL_TOO_LONG`(`inputKey`)이고 아무것도 바꾸지 않는다. Draft에 그 Section이 없으면 Draft는 건너뛴다. |
| `GET /admin/systems/{id}/versions` | 버전 목록. 버전마다 따르는 Registration 수(`registrationCount`) |
| `GET /admin/versions/{vid}` | 버전 정의 조회(Draft 저장 형식과 같은 모양). Draft가 없을 때 입력 정의 탭이 발행 버전을 읽기 전용으로 보여준다. `changes`는 Draft면 최신 발행 버전 대비, 발행·종료 버전이면 바로 앞 버전 대비다(버전 · 일괄 적용 탭의 변경 요약). |
| `POST /admin/versions/{vid}/apply-preview` · `POST /admin/versions/{vid}/apply` | 일괄 적용 미리보기, 적용(아래 예시). `vid`가 최신 발행 버전이 아니면 409 |
| `GET /admin/systems/{id}/predecessors` · `PUT` | 선행 목록 조회, 지정(`{ systemIds }`, 목록 전체를 바꾼다). 409 사유: `SELF`, `CYCLE`(순환), `LINK_IN_USE`(최신 발행 버전이나 Draft에 그 선행을 가리키는 연결이 남음, `detail`은 Input Key) |
| `GET /admin/systems/{id}/dependents` | 이 System의 Input을 연결 원본으로 쓰는 후행(최신 발행 버전과 Draft 기준, 아래 예시) |
| `GET /admin/graph` | 전체 의존 그래프(아래 예시) |
| `GET /admin/systems/{id}/default-ptypes` · `PUT` | 기본 적용 Product Type(`{ productTypes }`). 응답에 Product Type마다 기본 구성에 없는 선행 System(`missingPredecessors`)을 담는다. |
| `GET /admin/default-ptypes` | 모든 System의 기본 적용 Product Type(`[ { systemId, productTypes } ]`). S7 목록 열에 쓴다. |
| `GET /admin/product-types/{code}/defaults` · `PUT` | Product Type별 기본 구성(`{ systemIds }`). 조회 응답은 System마다 Scope, 담당자, 선행(기본 구성에 있는지 포함), 기본값 없는 필수 Input 수(최신 발행 버전 기준) |
| `POST /admin/product-types/{code}/apply-existing/preview` · `POST /admin/product-types/{code}/apply-existing` | 기존 진행 중 Project에 적용. 요청 `{ systemIds? }`(없으면 기본 구성 전체). 미리보기 응답 `{ items: [ { projectId, projectDisplayName, revisionId, revisionName, systemId, systemName } ] }`는 지금 만들어질 등록 건이고, 적용은 그 건을 모두 만든다(ORIGIN `DEFAULT_SYS`, 응답 `{ created }`). 미발행·사용 중지 System은 빠진다. |
| `GET /admin/product-types/{code}/milestones` | 그 Product Type 전사 Project들의 Milestone 코드 목록(알람 규칙의 Milestone 선택) |
| `GET/POST/PATCH/DELETE /admin/systems/{id}/alarm-rules[/{ruleId}]` | 알람 규칙 `{ productType, milestone, days: [30, 14, 7] }`. 같은 (System, Product Type, Milestone)이 있으면 409. 조회 응답에 규칙마다 다음 발송 예정(`nextSend: { date, daysBefore, label }` 또는 `null`)을 담는다. |
| `GET/POST/PATCH/DELETE /admin/queries[/{qid}]` | ADMIN Query 관리. 버전과 무관하게 공유되며, 수정은 참조하는 모든 버전에 즉시 반영된다. 조회 응답에 참조하는 System·버전 목록을 담는다. 참조 중이면 삭제는 409 |
| `POST /admin/queries/test` | 쿼리 테스트(규약 검증 후 실행). 요청 `{ purpose, sqlText, sampleProjectId?, sampleRevisionId?, sampleRevisionName? }`. 샘플 Project·Revision의 값으로 `:project_code`·`:revision`을, 요청자로 `:user_id`를 바인딩한다. `sampleRevisionId`가 없으면 `sampleRevisionName`(Revision 추가처럼 대문자·공백 제거, 비면 NULL)을 `:revision`에 쓴다. 아직 Project에 없는 Revision으로 시험하는 S8 미리보기용이다. 선택 항목 `binds: { "item_name": …, "in_<key>": … }`로 `:item_name`·`:in_*` 값을 줄 수 있고(S8 미리보기의 입력값, P5), 나머지는 NULL이다. `binds`에는 이 두 종류만 받는다(그 밖은 400). `purpose=HEALTH`이면 `systemId`가 필수다(없으면 400). 그 System의 상태 체크 쿼리로 쓸 수 있는 바인드인지 검사하고(422), `binds`의 `in_*`(S8 바인드 표의 값)를 쓰며, 응답에 판정 `health: { status, message }`를 더한다(P8·P9j, 저장하지 않음). 응답 `{ columns, rows, truncated }` |
| `GET /admin/systems/{id}/pivot-sql?version=&section=&activeOnly=` | PIVOT SQL. `version`은 버전 번호(기본: 최신 발행), `section`은 Section Key(기본 `common`), 그 버전에 없는 Section이면 404. 응답 `{ versionNo, sectionKey, sections: [ { sectionKey, name } ], sql, longSql }`(`sections`는 그 버전의 Section 목록, `longSql`은 System 전체 값 목록 SQL로 `version`·`section`과 관계없음) |
| `GET/POST/PATCH/DELETE /admin/subcat-types` · `/admin/project-attr-defs` | 기준 정보. Sub Category 타입을 추가할 때 `listQueryId`가 없으면 400. `USER_DEFINED`는 이름만 수정할 수 있고(목록 쿼리 지정·삭제는 409), Section이 쓰는 타입의 삭제도 409. 이미 있는 타입 코드나 이름(대소문자 무시)으로 추가하거나 이름을 바꾸면 409 |
| `GET /admin/codes` · `PUT /admin/codes/{group}` | 코드(`SYSTEM_YN='Y'` 그룹은 409) |
| `GET /admin/aliases` · `PUT /admin/aliases` | 팀별 과제명 일괄 관리 |
| `GET /admin/ext-tokens` | S13 표(P9zzv, [ADR-0050](adr/0050-ext-api-client-tokens.md)). 토큰 1개 = 1행이고, 토큰이 없는 클라이언트(`LEGACY` 등)는 토큰 칸이 빈 1행이다. 순서는 `LEGACY` → `SYSTEM` → `USER`, 같은 타입은 이름 순, 한 클라이언트 안은 발급 최신순. 한 행: `{ clientId, type, name, userId, userName, ownerId, ownerName, description, use, userMissing, token }`. `token`은 없거나 `{ tokenId, prefix, state, expiresOn, revokedAt, revokedBy, createdBy, createdAt, lastCalledAt, viewable }`이다. `state`는 `VALID`/`EXPIRED`/`REVOKED`(폐기가 먼저), `viewable`은 암호문이 있고 폐기되지 않음. `userName`·`ownerName`은 `V_HR_USER`에 없으면 null, `userMissing`은 `USER`인데 `V_HR_USER`에 없음. `LEGACY` 행은 `token` 대신 `lastCalledAt`(그 클라이언트의 401이 아닌 마지막 호출)을 행에 둔다. 토큰 행의 `lastCalledAt`도 401이 아닌 마지막 호출이다. |
| `POST /admin/ext-tokens` | [Token 발급]: 주체와 첫 토큰을 한 트랜잭션에서 만든다. 요청 `{ type: "SYSTEM" \| "USER", name, userId?, ownerId?, description?, expiresOn? }` → 201 `{ row, token }`(`row`는 위 표의 한 행, `token`은 원문). `name`은 앞뒤 공백을 지운 뒤 비었거나 UTF-8 200바이트를 넘으면 400(`MISSING_ATTR`·`TOO_LONG`). `USER`는 `userId`가 필수이고 `V_HR_USER`에 있어야 하며(400 `{ field: "userId", reason: "UNKNOWN_USER" }`), `ownerId`는 보내도 `userId`로 저장한다. `SYSTEM`의 `ownerId`는 선택(Knox ID 그대로). `LEGACY`나 없는 타입은 400(`type`의 `BAD_VALUE`). `description`은 UTF-8 1000바이트까지. `expiresOn`이 오늘 이전이면 400 `PAST_DATE`. 서버에 `EXT_TOKEN_KEY`가 없거나 틀리면 409 `RULE_VIOLATION`(`{ field: "token", reason: "TOKEN_KEY_MISSING" }`)이고 아무것도 만들지 않는다. |
| `PATCH /admin/ext-clients/{id}` | [수정] `{ name?, ownerId?, description?, use? }`(보내지 않은 필드는 그대로). 타입과 `userId`는 바꾸지 않는다. `LEGACY`는 `use`만 받고 다른 필드는 400(`LEGACY_READ_ONLY`). `USER`의 `ownerId`는 무시한다. 없는 id는 404. 응답 204 |
| `POST /admin/ext-clients/{id}/tokens` | [재발급]: 같은 주체에 새 토큰 `{ expiresOn? }` → 201 `{ row, token }`. 기존 토큰은 그대로 유효하다. `LEGACY`에는 발급할 수 없다(400 `LEGACY_READ_ONLY`). 사용 중지된 클라이언트에도 발급은 되지만 사용할 때까지 401이다. `PAST_DATE`·`TOKEN_KEY_MISSING`은 위와 같다. 없는 id는 404 |
| `POST /admin/ext-clients/{id}/tokens/{tokenId}/reveal` | [보기]: `{ token }`(원문)을 돌려주고 `EXT_TOKEN_VIEW`에 본 사람·시각을, 앱 로그에 한 줄을 남긴다. 폐기된 토큰은 409 `RULE_VIOLATION`(`REVOKED`), 키가 없으면 `TOKEN_KEY_MISSING`, 키가 바뀌어 풀 수 없으면 `TOKEN_UNREADABLE`(409). 다른 클라이언트의 토큰이면 404. 원문을 담은 응답(이 경로, `POST /admin/ext-tokens`, 재발급)은 `Cache-Control: no-store`다 |
| `POST /admin/ext-clients/{id}/tokens/{tokenId}/revoke` | [폐기]. 응답 204. 이미 폐기된 토큰은 그대로 204(처음 폐기 시각 유지). 다른 클라이언트의 토큰이면 404 |

### 내부
`POST /internal/jobs/{recompute-status|close-projects|milestone-alarm|health-check|purge-history|sync-retry}`

`Authorization: Bearer <INTERNAL_API_TOKEN>`이 없거나 틀리면, 또는 서버에 토큰이 설정되지 않았으면 401 `UNAUTHENTICATED`다. `milestone-alarm`(P7)의 응답은 `{ "sent": 3 }`(이번에 넣은 메일 수), `health-check`(P8)는 `{ "checked": n }`, `purge-history`(P8)는 `{ "healthHist": n, "jobRuns": m }`, `recompute-status`(P9)는 `{ "changed": n }`(상태가 바뀐 건수, 이벤트 이력 `DATE`, 변경자 `SYSTEM`)이다. `close-projects`(P9zzu)는 자동 종료 조건(spec.md → Project Status)을 채운 Project를 종료하고 `{ "closed": n }`(이번에 종료한 Project 수, 변경자 `SYSTEM`)을 돌려준다. `sync-retry`(P9zo)는 끊긴 시도를 실패 1번으로 처리하고, 새로 실패가 된 건을 System별 `[Sync 실패]` 메일로 묶어 넣고, 반영할 것이 남았고 실행 시각이 된 Registration(Sync 멈춤인 System 제외)을 그 프로세스의 Sync worker queue에 빈 자리만큼 넘긴 뒤 바로 `{ "recovered": r, "failMails": m, "queued": q, "pending": k }`(끊긴 시도로 처리한 수, 넣은 실패 메일 수, 이번에 넘긴 수, 넘기지 못하고 남은 수)를 돌려준다. Sync Query는 요청 안에서 실행하지 않으며, 결과는 S8 실행 결과(`sync-states`)에서 본다. `purge-history`는 P9zo부터 `syncRuns`·`syncStates`도 돌려준다.

`POST /internal/dev/clock` `{ "date": "YYYY-MM-DD" | null }`: 테스트용으로 "오늘"을 고정하거나 푼다(D7). 로컬 설정(`DEV_CLOCK_ENABLED=true`)에서만 라우트를 등록하고, 운영에는 없다.

### 외부 조회
부서 시스템과 개인(API Client)이 호출한다(P9zzg, [ADR-0041](adr/0041-external-read-api-shared-token.md)). 읽기만 하고, 조회는 담당자 View([erd.md](erd.md#8-system-담당자-제공-view))와 같은 기준이다. 인증은 `Authorization: Bearer <API Token>`이다. 토큰은 ADMIN이 API Client마다 발행한다(S13, P9zzv, [ADR-0050](adr/0050-ext-api-client-tokens.md)). 전환 기간에는 공유 키(`EXTERNAL_API_TOKEN`)도 받고 `LEGACY` 클라이언트의 호출로 본다. 헤더가 없거나, 모르는 토큰이거나, 폐기된 토큰, 만료된 토큰(만료일 다음 날부터), 사용 중지된 클라이언트의 토큰이면 401 `UNAUTHENTICATED`다. 공유 키는 서버에 설정되어 있고 `LEGACY`가 사용 중일 때만 통한다. 어느 토큰이든 모든 System을 조회할 수 있다. `Bearer`는 이 표기 그대로 쓴다. 호출은 모두 기록한다(preflight 제외, [erd.md](erd.md#7-운영) `EXT_CALL_LOG`). 공유 키를 받는 `LEGACY` 행이 DB에 없으면 공유 키도 401이다. `{systemCode}`는 `SYSTEM_CODE`이고, 없는 System이면 404다. 사용 중지된 System도 조회할 수 있다.

브라우저에서도 호출할 수 있다([ADR-0043](adr/0043-ext-api-browser-cors.md)). `/ext/*`에만 CORS를 적용하고, 허용 origin은 `localhost`·`127.0.0.1`(모든 포트)과 `CORS_ALLOWED_ORIGINS`에 적은 origin이다. `GET`과 `Authorization` 헤더만 허용하며 쿠키는 쓰지 않는다. preflight(OPTIONS)는 키 없이 응답한다.

| 메서드 · 경로 | 용도 |
|---|---|
| `GET /ext/systems/{systemCode}/registrations?status=&updatedSince=` | 그 System의 Registration 목록과 값. `status`는 여러 번 줄 수 있고(`INCOMPLETE`, `IN_PROGRESS`, `DONE`, `DEACTIVATED`), 없으면 `IN_PROGRESS`만 돌려준다. `status=ALL`은 4개 상태 전부다(P9zzq). `ALL`은 혼자서만 쓰고, 다른 상태와 함께 주면 400 `VALIDATION_FAILED`(`{ field: "status", reason: "ALL_WITH_OTHERS" }`)다. `updatedSince`(ISO 8601, 시간대 없음)를 주면 값·상태·지원 기간, 또는 그 Project(종료·재개, 이름, PRA Date 등, P9zzr)가 그 시각 이후(같은 시각 포함)에 바뀐 건만 돌려준다. 알 수 없는 상태나 틀린 시각 형식은 400 `VALIDATION_FAILED`다. |
| `GET /ext/systems/{systemCode}/registration?projectId=\|plmCode=\|projectCode=(&projectName=)&revision=` | 단건 확인. 상태에 상관없이 그 Registration을 목록의 한 건과 같은 모양으로 돌려주고, 없으면 404다. Project는 `projectId`(우리 Project ID), `plmCode`(PLM Project Code), `projectCode`(`PROJECT_CODE`의 현재 값, 선택 `projectName`과 함께) 중 **정확히 하나**로 가리킨다. `projectName`은 Project NickName이다. `projectCode`·`projectName`은 대소문자와 앞뒤 공백을 무시한다. 빈 값(공백만 포함)은 주지 않은 것과 같다. 키가 없거나 둘 이상이거나 `projectName`만 주면 400 `VALIDATION_FAILED`(`{ field: "project", reason: "ONE_KEY_REQUIRED" }`), `projectCode`만이나 `plmCode`로 여러 Project가 찾아지면 409 `RULE_VIOLATION`(`{ field: "projectCode" \| "plmCode", reason: "AMBIGUOUS" }`)다([ADR-0044](adr/0044-project-code-not-unique.md), [ADR-0048](adr/0048-plm-code-shared-by-projects.md)). PR System에 `revision`이 없거나 P System에 `revision`이 있으면 400 `VALIDATION_FAILED`다(P9zzm). |
| `GET /ext/systems/{systemCode}/registrations/{projectCode}?revision=` | 단건 확인(호환용). 위 경로에 `projectCode`만 준 것과 같다. 그 코드의 Project가 여럿이면 409 `RULE_VIOLATION`(reason `AMBIGUOUS`)이다. |
| `GET /ext/systems/{systemCode}/inputs` | 최신 발행 버전의 Section·Input 정의. 발행된 버전이 없으면 `versionNo: null`, `sections: []`. Input마다 `inputGroupName`(화면 구역 이름, 아래 `groups`의 `name`과 같은 규칙, P9zzs)이 있다. |
| `GET /ext/systems` | 모든 System(사용 중지 포함), System Code 순(P9zzl). 한 건은 `systemCode`, `systemName`, `scope`, `systemGroup`(없으면 null), `inUse`(사용 여부). 필터와 증분 조회는 없다. |
| `GET /ext/projects` | 이 시스템에서 관리하는 Project(`R_PROJECT`) 전체, Project Code 순(P9zzk). 필터와 증분 조회는 없다. |
| `GET /ext/projects/systems?projectId=\|plmCode=\|projectCode=(&projectName=)&status=` | 그 Project에 등록된 System과 Registration(P9zzo). Project 지정과 그 오류(400·404·409)는 단건 확인과 같다. `status`는 여러 번 줄 수 있고, 없으면 **모든 상태**를 돌려준다. `status=ALL`도 모든 상태이고, 다른 상태와 함께 주면 400(`ALL_WITH_OTHERS`, 목록과 같음). 알 수 없는 상태는 400 `VALIDATION_FAILED`. 응답은 `{ project: { projectId, projectCode, projectName, plmCode, status }, systems: [ { systemCode, systemName, scope, systemGroup, registrations: [ { revision, projectRevisionId, status, missingCount, supportStart, supportEnd, versionNo, updatedAt } ] } ] }`. System Code 순, Registration은 Revision 이름 순이고 P System은 `revision: null` 1건이다. `project.status`는 Project Status(`ONGOING`/`CLOSED`, P9zzr)다. Registration 필드는 목록의 한 건과 같고 입력 값은 넣지 않는다(값은 단건 확인으로 받는다). 등록된 System이 없으면 `systems: []`. |

- 값은 Input Key마다 **문자열 배열**이다(단일 값도 배열, 다중 값은 `VALUE_SEQ` 순서). 값이 없는 Input은 키가 없다. 버전에서 빠진 Input의 값과 삭제된 Item의 값은 넣지 않는다. Link 값은 들어간다.
- `projectCode`, `revision`은 현재 값이다. 바뀌면 이전 값으로는 찾을 수 없다. 단건 조회의 PLM Project Code는 대소문자를 그대로 비교하고, Project Code와 Project NickName은 대소문자와 앞뒤 공백을 무시하며(P9zzm), `revision`은 저장 규칙대로 정규화해 찾는다(`evt 1` → `EVT1`).
- Registration 한 건에는 `projectId`(우리 Project ID, 바뀌지 않는다), `projectCode`, `projectName`(NickName), `plmCode`(없으면 null), `projectStatus`(Project Status `ONGOING`/`CLOSED`, P9zzr. 같은 건의 `status`는 Registration Status)가 있다. Project Code는 여러 Project가 같이 쓸 수 있으므로 Project를 구분할 때는 `projectId`를 쓴다(P9zzm, [ADR-0044](adr/0044-project-code-not-unique.md)). `projectRevisionId`는 그 Revision(Project 안의 Revision 하나)의 키로, Revision 이름이 바뀌어도 그대로다. P System은 null이다(P9zzp, [ADR-0046](adr/0046-project-revision-id-for-owners.md)).
- **`groups`**(P9zzs, [ADR-0047](adr/0047-zone-name-for-owners.md)): Registration 한 건의 값을 화면(S5) 구역대로 담은 배열이다. 기존 `values`·`items`와 같은 값을 한 번 더 담으며, 그 둘은 그대로 있다. 구역 하나는 `{ name, sectionKey, subcatType, values, items }`다.
  - 순서는 화면과 같다: `Common` → Input Group(공통 Section의 Input 순서상 처음 나오는 순서) → Item별 Input Group(Section 순서). 그 Registration이 따르는 버전(`versionNo`)에 Input이 하나 이상 있는 구역만 넣고, 값이 없어도 구역은 나온다.
  - `name`은 구역 이름이다: `Common`, Input Group 이름, Item별 Input Group의 Section 이름. 담당자 View의 `INPUT_GROUP_NAME`과 같다. `sectionKey`는 그 구역 Input의 Section Key라 `Common`과 Input Group은 공통 Section의 키다. `subcatType`은 Item별 구역이면 Sub Category 타입, 아니면 `null`이다.
  - Item 없는 구역(`Common`, Input Group)은 `values`에 값을 담고 `items: null`이다. Item별 구역은 `items: [ { name, values } ]`(값이 있는 Item만, Item 이름 순)이고 `values: null`이다. 값 규칙은 위 `values`와 같다.
- 목록·단건 조회는 읽기 전용 트랜잭션 하나에서 읽으므로, 목록과 값은 같은 시점의 것이다.
- Project 목록의 한 건: `projectId`, `projectCode`, `projectName`(NickName), `productTypeCode`, `productTypeName`(Product Type 테이블에 없으면 null), `plmCode`, `plmName`, `praDate`, `source`(`ERP`/`LOCAL`), `plmLinked`(`source`가 `ERP`이면 true. 생성·편집 때의 판단이고 지금 전사 행이 있는지는 보지 않는다), `status`(Project Status `ONGOING`/`CLOSED`), `createdAt`, `updatedAt`, `revisions`(Revision 이름, 허브와 같은 순서), `projectRevisions`(`[{ projectRevisionId, revisionName }]`, `revisions`와 같은 순서. 이름으로 저장하지 않고 키로 저장해 둔 Revision의 지금 이름을 찾는 데 쓴다, P9zzp). `updatedAt`은 Project 행을 편집할 때만 바뀌고 Revision·Related Team·Alias 변경에는 바뀌지 않는다. 시각은 DB 시각 그대로 시간대 없이 준다. System별로 등록된 Project와 그 값은 `/ext/systems/{systemCode}/registrations`로 받는다(모든 상태가 필요하면 `status=ALL`).
- 증분 조회: `updatedSince`로는 삭제된 Registration을 알 수 없고, `status=IN_PROGRESS`와 함께 쓰면 DONE이나 DEACTIVATED로 바뀐 건이 빠진다. 증분으로 받으려면 모든 상태를 요청하고, 가끔 전체를 다시 받는다.

## 주요 요청 · 응답 예시

### `GET /overview?view=project&team=mine`
```json
{ "rows": [
    { "projectId": 1, "code": "PRJ1", "displayName": "A칩", "plmName": "A-Chip Platform", "productType": "SoC",
      "status": "ONGOING", "revisionCount": 2, "praDate": "2026-07-22",
      "revisions": [ { "revisionId": 4, "name": "EVT0" }, { "revisionId": 5, "name": "EVT1" } ],
      "counts": { "registered": 9, "inProgress": 6, "incomplete": 2, "addNeeded": 1 },
      "tasks": [
        { "kind": "ADD_NEEDED", "systemId": 7, "systemName": "Perf", "revisionId": 5, "revisionName": "EVT1",
          "registrationId": null, "missingCount": null, "daysLeft": 14,
          "recommend": [ { "kind": "ALARM_DUE", "milestone": "ML2", "milestoneDate": "2026-05-15", "daysLeft": 14 } ] },
        { "kind": "INCOMPLETE", "systemId": 3, "systemName": "BusCfg", "revisionId": null, "revisionName": null,
          "registrationId": 31, "missingCount": 2, "daysLeft": null, "recommend": [] } ] } ] }
```
행은 보이는 Project(`team`·`status`·`q` 필터)다. `systemGroup`이 있으면 그 그룹 System이 등록되었거나 추가 필요인 Project로, `system=`이 있으면 그 System이 등록되었거나 추가 필요인 Project로 좁힌다(둘 다면 둘 다 적용). `counts`와 `tasks`도 그 범위의 System 칸만 담는다. `displayName`은 조회자 팀의 Alias, 없으면 Project NickName이다. `plmName`은 PLM Project Name(없으면 null)이다. `status`는 Project Status 코드(`ONGOING` 진행 · `CLOSED` 종료)다. 검색어 `q`는 Project Code, PLM Project Name, Project NickName, 모든 Alias를 대상으로 한다. `revisions`는 이 Project의 Revision(허브와 같은 순서)이다.
`tasks`는 spec.md "Project System 현황 페이지"의 남은 일이다. `INCOMPLETE`는 INCOMPLETE Registration마다 하나이고(`daysLeft`는 알람이 도래했을 때만), `ADD_NEEDED`는 알람이 도래했거나 선행 누락인 미등록 칸마다 하나다(`recommend`에 `ALARM_DUE`·`PREDECESSOR_OF_REGISTERED`, 한 칸에 둘 다면 한 건). P System이면 `revisionId`·`revisionName`은 `null`이다. 순서는 `daysLeft` 오름차순, `daysLeft`가 없는 건은 뒤에 `(systemName, revisionName)` 순이다. `counts.registered`는 Registration 수(모든 상태), `inProgress`·`incomplete`는 그 상태의 수, `addNeeded`는 `ADD_NEEDED` 건수다.

`view=system`이면 `rows` 대신 `systemRows`를 돌려준다. 행은 보이는 Project(같은 `team`·`status`·`q` 필터)에 등록되었거나 추가 필요인 System이고(`chips`의 미등록 칸도 추가 필요만), `systemGroup`이 있으면 그 그룹의 System만이다. `system=`은 쓰지 않는다. `chips`의 Registration은 `missingCount`와 `daysLeft`(INCOMPLETE이고 알람이 도래했을 때)를 담고, 화면은 INCOMPLETE 칩과 미등록 칩으로 남은 일을 만든다.
```json
{
  "systemRows": [
    { "systemId": 7, "name": "Perf", "scope": "PR", "ownerNames": ["이준서"],
      "counts": { "inProgress": 3, "incomplete": 1, "done": 0, "deactivated": 0, "addNeeded": 1 },
      "chips": [ { "projectId": 1, "displayName": "A칩", "revisionId": 4, "revisionName": "EVT0",
                   "registrationId": 33, "status": "IN_PROGRESS" },
                 { "projectId": 1, "displayName": "A칩", "revisionId": 5, "revisionName": "EVT1",
                   "registrationId": null, "status": null, "daysLeft": 14,
                   "recommend": [ { "kind": "ALARM_DUE", "milestone": "ML2", "milestoneDate": "2026-05-15", "daysLeft": 14 } ] } ] } ] }
```

### `GET /projects/{id}/hub`
```json
{ "project": { "id": 1, "code": "PRJ1", "name": "A-Chip", "displayName": "A칩", "productType": "SoC",
               "plmCode": "PLM-0012", "plmName": "A-Chip Platform", "praDate": "2026-07-22", "source": "ERP", "status": "ONGOING",
               "erpDiff": [ { "field": "plmName", "ours": "A-Chip Platform", "erp": "A-Chip Platform v2" } ], "erpRowMissing": false,
               "teams": ["SOC_DEV", "VERIFY"], "aliases": [ { "teamCode": "VERIFY", "alias": "A칩" } ] },
  "revisions": [ { "id": 5, "name": "EVT1",
                   "milestones": [ { "code": "ML2", "date": "2026-05-15" } ] } ],
  "commonSystems": [ { "systemId": 1, "name": "JIRA", "group": "Infra", "description": "Jira 프로젝트 연동", "registrationId": 20, "status": "IN_PROGRESS" },
                     { "systemId": 9, "name": "LibMgr", "group": null, "description": null, "registrationId": null, "recommend": [ { "kind": "DEFAULT_SYSTEM" } ] } ],
  "revisionMatrix": [
    { "systemId": 3, "name": "DVFS", "group": "Power", "description": "DVFS 테이블", "predecessors": ["JIRA"], "defaultSystem": false,
      "cells": { "4": { "registrationId": 30, "status": "IN_PROGRESS" },
                 "5": { "registrationId": 31, "status": "INCOMPLETE", "missingCount": 1 } } },
    { "systemId": 7, "name": "Perf", "group": "Power", "description": null, "predecessors": ["DVFS", "TraceX"], "defaultSystem": false,
      "cells": { "4": { "registrationId": 33, "status": "IN_PROGRESS" },
                 "5": { "registrationId": null, "daysLeft": 14,
                        "recommend": [ { "kind": "ALARM_DUE", "milestone": "ML2", "milestoneDate": "2026-05-15", "daysLeft": 14 } ] } } } ],
  "recommendedOnly": [
    { "systemId": 11, "name": "TraceX", "group": "Power", "description": null, "predecessors": [], "defaultSystem": false,
      "cells": { "4": { "registrationId": null, "recommend": [ { "kind": "PREDECESSOR_OF_REGISTERED", "successors": ["Perf"] } ] } } } ] }
```
`project.erpRowMissing`은 ERP Project인데 우리 PLM 코드와 같은 전사 행이 없을 때 true다(그때 `erpDiff`는 빈 목록, ADR-0025).
`project.closeSuggested`는 진행 중인 Project의 PRA Date가 지났을 때 true다("종료 제안" 배지, PRA Date가 없으면 false).
추천 사유(`recommend`)는 객체 목록이다. `kind`는 `DEFAULT_SYSTEM`(Product Type의 기본 System), `ALARM_DUE`(`milestone` 코드, 그 Milestone 날짜 `milestoneDate`(`YYYY-MM-DD`, 알람 판정에 쓴 날짜: PR은 그 Revision, P는 가장 이른 Revision), `daysLeft`, 음수면 기한 지남), `PREDECESSOR_OF_REGISTERED`(`successors`는 근거가 된 등록된 후행 이름, spec.md → 추천 3번)다. 칸의 `daysLeft`는 알람이 도래한 미등록 칸과 INCOMPLETE 칸에 붙는다(여러 규칙이면 가장 작은 값).
`revisionMatrix`의 행은 이 Project의 어느 Revision에 등록된 PR System이고, 다른 Revision의 추천 칸도 함께 담는다. 어느 Revision에도 등록되지 않은 추천 PR System은 `recommendedOnly`에 같은 모양으로 담는다. `predecessors`는 선행 System 이름, `defaultSystem`은 이 Project의 Product Type 기본 System인지다. `commonSystems`와 행 모두 System Group(`group`, 미분류면 `null`)과 설명(`description`, 없으면 `null`)을 담는다. 등록 표와 남은 일 패널(입력 필요·추가 필요)로 나누는 것은 화면이 한다(spec.md → Project 허브).

### `GET /registrations/{id}/form`
```json
{ "versionId": 12,
  "registration": { "id": 31, "systemId": 3, "versionId": 12, "versionNo": 2, "projectId": 1, "revisionId": 5,
                    "status": "INCOMPLETE", "missingCount": 3, "origin": "MANUAL",
                    "deactivatedBy": null, "deactivatedAt": null,
                    "supportStart": null, "supportEnd": null, "supportEndDefault": "2026-07-22" },
  "predecessors": [ { "systemId": 1, "name": "JIRA", "description": null, "scope": "P", "available": true, "unavailableReason": null,
                      "registrationId": 20, "status": "IN_PROGRESS", "revisions": null } ],
  "sections": [
    { "sectionKey": "common", "name": "공통", "subcatType": null, "minItems": 0,
      "inputs": [
        { "inputKey": "jira_key", "label": "Jira Project Key", "type": "TEXT", "required": true,
          "attrs": [ { "key": "regex", "values": ["^[A-Z]+-[A-Z]$"] } ], "options": [], "dependsOn": [] },
        { "inputKey": "result_path", "label": "결과 경로", "type": "TEXT", "attrs": [], "options": [],
          "dependsOn": [], "inputGroup": "Regression",
          "reuse": { "mode": "LINK", "systemCode": "JIRA", "systemName": "JIRA", "inputKey": "out_path" } } ] },
    { "sectionKey": "block", "name": "Block별 설정", "subcatType": "BLOCK", "minItems": 1,
      "inputs": [ { "inputKey": "owner_mods", "label": "담당 모듈", "type": "BUTTON",
                    "attrs": [ { "key": "option_source", "values": ["QUERY"] },
                               { "key": "option_query_id", "values": ["88"] },
                               { "key": "multi_yn", "values": ["Y"] } ],
                    "options": [], "dependsOn": ["jira_key"] } ] } ],
  "items": [ { "sectionKey": "block", "name": "CPU", "inSourceList": true },
             { "sectionKey": "block", "name": "NPU", "inSourceList": false } ],
  "values": [ { "inputKey": "jira_key", "item": null, "values": ["DVFS-A"], "source": "USER" },
              { "inputKey": "result_path", "item": null, "values": ["/proj/a/dvfs/out"], "source": "LINK" } ],
  "missing": [ { "inputKey": "spec_path", "item": "CPU", "cause": "DIRECT" },
               { "inputKey": "pd_list", "item": null, "cause": "PREDECESSOR", "detail": "PRED_DEACTIVATED" },
               { "sectionKey": "block", "cause": "DIRECT", "detail": "MIN_ITEMS" } ],
  "linkIssues": [ { "inputKey": "pd_list", "item": null, "detail": "PRED_DEACTIVATED", "predecessorSystemId": 5, "predecessorRegistrationId": 12 },
                  { "inputKey": "note_path", "item": null, "detail": "PRED_EMPTY", "predecessorSystemId": 7, "predecessorRegistrationId": null } ] }
```
`predecessors`는 이 System의 선행마다 이 Registration이 쓰는 선행 Registration(`registrationId`, 없으면 `null`)과 상태(`status`, 없으면 `null`)다. `description`은 선행 System의 설명(이름 툴팁용, 없으면 `null`)이다. `available`이 `false`면 그 선행은 등록할 수 없다(`unavailableReason`: `NOT_PUBLISHED`, `NOT_IN_USE`). PR 선행 → P 후행이면 `registrationId`·`status`는 `null`이고 `revisions: [ { revisionId, revisionName, registrationId, status } ]`에 이 Project의 Revision마다 선행 Registration을 담는다(없으면 `registrationId`·`status`가 `null`). 화면은 이것으로 집계 배지와 미등록 Revision 안내 줄을 만든다(spec.md → PR 선행 → P 후행). 그 밖의 선행이면 `revisions`는 `null`이다. `reuse`는 Link·Prefill 원본(`mode`, 원본 System의 `systemCode`·`systemName`, 원본 `inputKey`)이고, 연결이 없으면 `null`이다. `linkIssues`는 필수 여부와 상관없이 **모든 Link Input**의 선행 원인(`PRED_EMPTY`, `PRED_DEACTIVATED`)이다. `predecessorSystemId`는 그 칸의 Link 원본 System이고, `predecessorRegistrationId`는 그 칸이 값을 받아야 할 선행 Registration이며 선행이 미등록이면 `null`이다(PR System이면 같은 Revision의 Registration). 화면은 이 값으로 바로 가기(선행 S5 또는 S4)와 선행 배지의 "값 필요"를 정한다(spec.md '막힌 Link 안내'). 누락 수에는 필수 Link Input만 들어가고 `missing`에도 그것만 담긴다(spec.md → Registration Status).
`missing`은 누락 사유 목록이다. `cause`는 `DIRECT`(직접 입력 필요) 또는 `PREDECESSOR`(Link Input 누락)이고, `detail`은 `EMPTY`, `MIN_ITEMS`, `PRED_EMPTY`, `PRED_DEACTIVATED` 중 하나다(`EMPTY`는 생략).
Section과 Input은 System 정의(Draft 저장 형식)와 같은 모양이다. `attrs`는 `{ key, values }` 목록, `options`는 정적 옵션이다. ADMIN Query의 SQL은 응답에 넣지 않는다. `dependsOn`은 그 Input의 쿼리가 참조하는 `:in_*` 대상 Input Key 목록으로, 비어 있으면 버튼을 비활성화하는 데 쓴다.

`GET /systems/{id}/new-form?projectId=&revisionId=`는 Registration이 아직 없는 S4 입력 단계용으로, 같은 모양에 `registration: null`이고(맨 위의 `versionId`로 `/runtime/*`를 부른다) `values`에 기본값 미리보기(출처 `DEFAULT`)를 담는다. 최신 발행 버전 기준이다.

### `PATCH /registrations/{id}/values`
```json
{ "changes": [
    { "inputKey": "jira_key", "item": null, "values": ["DVFS-A2"] },
    { "inputKey": "owner_mods", "item": "CPU", "values": ["mod_core", "mod_l2"], "source": "USER" } ],
  "itemsAdded": [ { "sectionKey": "block", "name": "GPU" } ],
  "itemsRemoved": [] }
```
응답:
```json
{ "status": "INCOMPLETE", "missingCount": 2,
  "invalidated": [ { "inputKey": "perm_ok", "item": "CPU", "reason": "ACTION_FAIL", "message": "Jira Admin 권한 없음" } ],
  "linkedUpdated": 3,
  "warnings": [ { "inputKey": "power_domain", "item": null, "reason": "DEFAULT_NOT_IN_OPTIONS" } ] }
```
형식 오류는 칸마다 `{ inputKey, item, reason }`로 돌려주고 아무것도 저장하지 않는다. `reason`: `UNKNOWN_INPUT`, `UNKNOWN_ITEM`, `REGEX_MISMATCH`, `TOO_LONG`(4000바이트 초과), `NOT_IN_OPTIONS`(정적 옵션, 또는 쿼리 옵션·옵션 API 칸을 다시 받은 목록으로 확인한 결과. 대상은 값이 있고, 바뀌었거나 참조 Input이 바뀐 칸. [spec.md](spec.md#저장과-동시-편집)), `OPTIONS_UNAVAILABLE`(그 확인용 옵션 쿼리나 옵션 API가 실패. 옵션 API 실패면 `detail`에 실패 메시지(Jira 이름 포함)를 넣는다), `MULTI_NOT_ALLOWED`, `DUPLICATE_VALUE`, `BAD_CHECKBOX_VALUE`(Checkbox는 `["Y"]` 또는 `[]`). Item 추가·삭제 오류는 `{ sectionKey, item, reason }`(`UNKNOWN_SECTION`, `UNKNOWN_ITEM`, `NOT_IN_LIST`(새로 추가하거나 다시 살리는 Block·Label Item이 목록 쿼리 결과에 없음), `LIST_UNAVAILABLE`(목록 쿼리 실패))이다. `values: []`는 칸을 비운다.

요청의 `source`는 `USER`(생략 시 기본) 또는 `COPY`(값 불러오기 적용)만 받는다. Link Input을 바꾸려 하면 400(`reason: READ_ONLY`)이다. 저장 뒤 참조 값이 채워진 빈 기본값 칸은 서버가 채운다.

`invalidated`는 저장 시 서버가 Action을 다시 실행한 결과 해제된 Checkbox다(그 칸은 빈 값으로 저장된다). `reason`은 `ACTION_FAIL` 또는 `ACTION_ERROR`(타임아웃, 외부 오류)다. `linkedUpdated`는 Link 동기화로 갱신된 후행 등록 건 수다. `warnings`는 옵션에 없어 버린 기본값이다(`DEFAULT_NOT_IN_OPTIONS`). `POST /registrations` 응답에도 같은 `status`·`missingCount`·`warnings`가 담긴다. 입력 화면은 경고를 알림으로 보여준다.

### `POST /runtime/options`
```json
{ "systemId": 3, "versionId": 12, "projectId": 1, "revisionId": 5,
  "inputKey": "owner_mods", "item": "CPU",
  "formValues": { "common": { "jira_key": "DVFS-A" }, "item": { "spec_path": "/spec/a/cpu.yaml" } } }
```
응답: `{ "options": [ { "value": "mod_core", "label": "mod_core" } ], "truncated": false }`

`POST /runtime/action`은 같은 요청(`inputKey`는 Checkbox)에 `{ "status": "FAIL", "message": "Jira Admin 권한 없음" }`을 돌려준다. `POST /runtime/subcat-candidates`는 `inputKey`·`item` 대신 `"sectionKey": "block"`을 받는다(`formValues.common`만 쓴다). 세 요청 모두 아직 없는 Revision(S5-E 팝업 진입)이면 `revisionId` 대신 `revisionName`을 받아 `:revision`에 그 이름을 넣는다. 둘이 함께 오면 400 `VALIDATION_FAILED`다.

### `POST /registrations/{id}/copy-preview`
요청 `{ "sourceId": 40 }`. 응답은 values PATCH에 그대로 넣을 수 있는 모양이다(`source: "COPY"`).
```json
{ "changes": [ { "inputKey": "jira_key", "item": null, "values": ["DVFS-A"], "current": ["DVFS-B"] },
               { "inputKey": "spec_path", "item": "CPU", "values": ["/spec/a/cpu.yaml"], "current": [] } ],
  "itemsAdded": [ { "sectionKey": "block", "name": "CPU" } ],
  "unmatchedItems": [ { "sectionKey": "block", "name": "GPU" } ],
  "skipped": [ { "inputKey": "result_path", "item": null, "reason": "LINK" }, { "inputKey": "old_key", "item": null, "reason": "NOT_IN_VERSION" } ] }
```
`skipped`의 `reason`은 `LINK`(Link Input), `PREFILL`(Prefill Input인데 지금 선행 값이 있는 칸, 칸마다 하나), `NOT_IN_VERSION`(대상 버전에 없는 Input)이다. `item`은 `PREFILL`일 때 그 칸의 Item이고, 나머지는 `null`이다.
`current`는 대상의 지금 값이다. 비어 있지 않고 `values`와 다르면 덮어쓰는 칸이므로 확인 대화상자에 표시한다. 원본과 값이 같은 칸은 담지 않는다.
`GET /registrations/{id}/copy-sources`는 `[ { "registrationId": 40, "projectDisplayName": "A칩", "projectCode": "PRJ1", "revisionName": "EVT1", "status": "IN_PROGRESS", "versionNo": 2, "updatedAt": "2026-09-30T10:00:00+09:00" } ]`(자기 자신 제외)이다.

### `GET /registrations/{id}/history?cursor=&limit=50`
최신순. 값 이력과 이벤트 이력을 한 목록으로 합친다. `limit` 기본 50, 최대 200.
```json
{ "entries": [
    { "kind": "VALUE", "at": "2026-09-30T10:00:00+09:00", "by": "u100", "byName": "김PM",
      "inputKey": "jira_key", "label": "Jira Project Key", "item": null, "valueSeq": 1,
      "oldValue": "DVFS-A", "newValue": "DVFS-A2", "source": "USER" },
    { "kind": "EVENT", "at": "2026-09-30T09:00:00+09:00", "by": "u100", "byName": "김PM",
      "eventType": "STATUS", "fromValue": "INCOMPLETE", "toValue": "IN_PROGRESS", "reason": "INPUT_CHANGE" } ],
  "nextCursor": "MjAyNi0wOS0zMFQwOTowMDowMHxFVkVOVHwxMg" }
```
`label`은 그 Registration이 따르는 버전의 라벨이고, 버전에 없는 Input이면 Input Key를 쓴다. `nextCursor`가 `null`이면 마지막 페이지다. 비활성화·해제는 `eventType: "DEACTIVATE"`(`toValue` `Y`/`N`)다.

### `GET /health/heatmap?view=project`
```json
{ "summary": { "ERROR": 10, "WARNING": 18, "INCOMPLETE": 39, "OK": 199, "DONE": 21, "DEACTIVATED": 15 },
  "columns": [ { "systemId": 3, "name": "DVFS", "scope": "PR" } ],
  "rows": [ { "projectId": 1, "displayName": "A칩", "productType": "SoC",
              "cells": { "3": { "state": "ERROR",
                                "detail": [ { "revisionName": "EVT1", "state": "ERROR", "message": "spec 경로 없음", "streak": 3 },
                                            { "revisionName": "EVT0", "state": "OK" } ] } } } ],
  "checkedAt": "2026-09-28T14:00:00+09:00" }
```
칸이 없는 조합은 미등록이다. `state`는 spec의 칸 우선순위로 계산한다.

### `GET /systems/{id}/compare?regs=31,40,52&base=31`
```json
{ "system": { "systemId": 3, "systemCode": "DVFS", "systemName": "DVFS", "scope": "PR", "…": "Project 목록과 같음" },
  "base": 31,
  "columns": [ { "registrationId": 31, "label": "A칩/EVT1", "versionNo": 2, "status": "INCOMPLETE", "missingCount": 1 } ],
  "rows": [
    { "sectionKey": "common", "sectionName": "Common", "item": null, "inputKey": "power_domain", "label": "Power Domain",
      "required": true,
      "cells": { "31": { "absent": "NOT_IN_VERSION", "versionNo": 2, "diff": false },
                 "40": { "values": ["PD_MAIN"], "source": "DEFAULT", "diff": true } } },
    { "sectionKey": "block", "sectionName": "Block", "item": "NPU", "inputKey": "spec_path", "label": "Spec 경로",
      "required": true,
      "cells": { "31": { "absent": "NO_ITEM", "diff": false }, "52": { "values": ["/spec/c/npu.yaml"], "source": "USER", "diff": true } } } ] }
```
행은 최신 발행 버전의 순서를 따르고, 최신 버전에 없는 Input은 뒤에 붙는다. `label`·`required`는 그 Input이 있는 가장 최근 버전의 것이다. Item 행은 고른 Registration들의 Item 이름을 합친 것이다. `diff`는 기준 칸과 다르면 true(기준 칸은 항상 false)이고, 빈 칸은 `values: []`다.

### `PUT /admin/systems/{id}/draft`
Draft 전체를 보낸다. 서버가 저장된 Draft를 통째로 바꾼다.
```json
{ "sections": [ { "sectionKey": "common", "name": "공통", "subcatType": null, "minItems": 0,
                  "inputs": [ { "inputKey": "power_domain", "type": "DROPDOWN", "label": "Power Domain",
                                "required": true,
                                "attrs": [ { "key": "option_source", "values": ["QUERY"] },
                                           { "key": "option_query_id", "values": ["88"] },
                                           { "key": "default_source", "values": ["QUERY"] } ],
                                "options": [], "reuse": null },
                              { "inputKey": "result_path", "type": "TEXT", "label": "결과 경로",
                                "attrs": [], "options": [],
                                "reuse": { "mode": "LINK", "systemCode": "JIRA", "inputKey": "out_path" } } ] } ] }
```
`reuse`는 선행 Input 연결이다(`mode`: `LINK`/`PREFILL`, 원본 System의 `systemCode`, 원본 `inputKey`). 저장된 Draft를 조회하면 `systemName`도 담긴다(저장 요청에서는 무시).
`inputGroup`은 Input Group 이름이다(생략·`null`이면 없음, P9zg). 배열 순서가 `SORT_ORDER`이므로 공통 Section의 `inputs`는 Input Group 없는 Input 전부 → Input Group별 연속 묶음 순이어야 한다. 버전 정의 조회(`GET /admin/versions/{vid}`, Draft 조회)와 입력 폼(`GET /registrations/{id}/form`)의 Input에도 같은 `inputGroup`이 담긴다.
User Defined Section은 Item 입력 안내 `itemLabel`(UTF-8 100바이트), `itemDescription`(1,000바이트), `itemPlaceholder`(200바이트)를 가질 수 있다(생략·`null`이면 없음, P9zq, [spec.md](spec.md) → Section 정의). 앞뒤 공백은 잘라 내고 빈 값은 `null`로 저장한다. 바이트를 넘으면 400 `ITEM_GUIDE_TOO_LONG`, User Defined가 아닌 Section에 값이 있으면 400 `ITEM_GUIDE_NOT_ALLOWED`(`fields`에 `sectionKey`, `detail`은 속성 이름). 버전 정의 조회와 입력 폼의 Section에도 같은 세 속성이 담긴다(값이 없으면 `null`). 안내만 바뀌면 변경 요약은 `DISPLAY_CHANGED`(`sectionKey`)다.
Draft 저장과 발행은 다음 순서로 검사하고, 앞 단계에서 위반이 있으면 그 단계의 위반만 모두 돌려준다. `fields`는 `{ sectionKey, inputKey, reason, detail }` 목록이다.
1. **400 `VALIDATION_FAILED`**: 형식 오류. Key 형식, 중복 Key, 타입에 없는 속성, 속성 값 형식(Y/N, 코드, 쿼리 ID와 용도), 필수 속성 누락, 옵션 출처와 옵션·쿼리의 짝. 플러그인 Action은 없는 플러그인(`action_key`의 `BAD_VALUE`), 그 플러그인이 선언하지 않은 `action_param.<name>`(`UNKNOWN_ATTR`), 빠진 필수 인자(`MISSING_ATTR`)를 여기서 막는다. 옵션 API도 같다: 출처 `API`인데 `option_api_key`가 없음(`MISSING_ATTR`), 없는 옵션 API(`option_api_key`의 `BAD_VALUE`), 선언하지 않은 `option_api_param.<name>`(`UNKNOWN_ATTR`), 빠진 필수 인자(`MISSING_ATTR`), 설정에 없는 고정 Jira 연결 키(그 인자의 `BAD_VALUE`). Input Group 이름 형식(`INPUT_GROUP_FORMAT`: 앞뒤 공백, 빈 이름, UTF-8 100바이트 초과)과 이름 겹침(`DUPLICATE_GROUP_NAME`: 다른 Input Group·`Common`·Item별 Input Group 이름과 대소문자 무시 같음, Item별 Input Group(Sub Category Section) 이름이 `Common`인 것 포함, `detail`은 그 이름)도 여기서 막는다. Input `label`의 길이(`LABEL_TOO_LONG`: UTF-8 200바이트 초과)와 Item 입력 안내(`ITEM_GUIDE_TOO_LONG`: UTF-8 바이트 초과, `ITEM_GUIDE_NOT_ALLOWED`: User Defined가 아닌 Section의 값, `detail`은 `itemLabel`/`itemDescription`/`itemPlaceholder`, P9zq)도 여기다. 다중 선택이 아닌 Dropdown·Button의 고정 기본값이 2개 이상이면 `default_value`의 `MULTI_NOT_ALLOWED`다(P9zzi). 공통 Section의 `name`은 무엇을 보내도 `Common`으로 저장한다(오류 아님).
2. **409 `RULE_VIOLATION`**: 구조 규칙. `SECTION_COUNT`(공통 Section이 정확히 1개가 아님, 같은 목록형 Sub Category의 Section이 2개 이상), `SUBCAT_NOT_ALLOWED`(P System의 Revision 필요 Sub Category), `TYPE_CHANGED`, `SECTION_CHANGED`, `SUBCAT_CHANGED`(논리 Key에 고정된 값 변경), `DEFAULT_NOT_ALLOWED`(Action Checkbox·Link Input의 기본값), `JIRA_REF_NOT_LIST`(Jira 연결 인자가 옵션 API "Jira 목록"(`jira_instances`)이 아닌 Input을 참조, `detail`은 `in_<key>`), `INPUT_GROUP_NOT_COMMON`(Item Section Input의 `inputGroup`), `INPUT_GROUP_ORDER`(공통 Section의 Input 순서가 "Input Group 없는 Input → Input Group별 연속 묶음"이 아님, `detail`은 그 Input Group 이름). Input이 하나도 없는 Draft도 발행할 수 있다. 선행 연결: `PRED_NOT_LISTED`(선행 목록에 없는 System), `SOURCE_NOT_FOUND`(원본 System의 최신 발행 버전에 없는 Input), `LINK_CHECKBOX`(Checkbox가 받거나 Checkbox에서 받음), `LINK_ITEM_TO_COMMON`(Item Section → 공통 Section), `LINK_SUBCAT_MISMATCH`(Item → Item인데 Sub Category 타입이 다름), `LINK_TYPE_MISMATCH`(타입이나 Dropdown·Button 다중 여부가 맞지 않음), `LINK_PR_TO_P`(P System이 PR 선행의 Input을 연결). `detail`은 `<systemCode>.<inputKey>`다. 후행 연결: `LINK_TARGET_MISMATCH`(이 Input의 다중 선택 여부를 바꿔, 다른 System의 최신 발행 버전이 이 Input을 받는 Link·Prefill의 타입 호환이 깨짐. 걸리는 후행 Input마다 한 건이고 `detail`은 후행의 `<systemCode>.<inputKey>`, P9zzi).
3. **422 `QUERY_REJECTED`**: 쿼리 문맥. P System의 `:revision`, 없는 Input이나 다중 값 Input을 가리키는 `:in_*`, 허용되지 않는 Section을 가리키는 `:in_*`, 공통 Section Input의 `:item_name`. 플러그인 인자와 옵션 API 일반 인자의 `{{in.<key>}}`도 `:in_*`와 같이 검사한다(`detail`은 `in_<key>`). `fields`에 그 쿼리를 쓰는 `inputKey`가 붙는다.

`POST …/draft/publish` 응답: `{ "versionId": 13, "versionNo": 4, "changes": [ { "kind": "INPUT_ADDED", "inputKey": "power_domain" }, { "kind": "REQUIRED_CHANGED", "inputKey": "spec_path" } ], "warnings": [] }`
Input의 `inputGroup`이 바뀌면 `changes`에 `{ "kind": "INPUT_GROUP_CHANGED", "sectionKey": "common", "inputKey": … }`가 Input마다 담긴다(순서만 바뀐 것은 지금처럼 `DISPLAY_CHANGED`). Input Group만 바뀐 버전도 일괄 적용할 수 있다(값·상태 변화 없음).

**Draft 경고(`warnings`)**: 저장·발행을 막지 않는 안내다. Draft 조회(`GET …/draft`)와 발행 응답에 `[ { "sectionKey", "inputKey", "reason", "detail" } ]`로 담는다. 사유는 두 가지다. `LINK_SOURCE_OPTIONAL`: 필수 Input이 Link로 받는 원본 Input이 선행 System의 최신 발행 버전에서 필수가 아니다(`detail`은 `<systemCode>.<inputKey>`). Prefill과 필수가 아닌 Link는 대상이 아니다. `SYNC_REF_MISSING`: 이 System의 Sync Query가 `:in_<key>`로 참조하는 Input이나 실행 단위로 고른 Item Section이 Draft에 없다(`inputKey` 또는 `sectionKey`, `detail`은 문장 순번, P9zo).

### `POST /admin/versions/{vid}/apply-preview`
요청 `{ "fromVersionIds": [12] }`(같은 System의 옛 발행 버전, 아니면 400) → 그 버전을 따르는 등록 건마다:
```json
{ "versionNo": 4,
  "items": [ { "registrationId": 31, "projectDisplayName": "A칩", "revisionName": "EVT1", "fromVersionNo": 3,
               "currentStatus": "INCOMPLETE", "currentMissing": 1, "afterStatus": "INCOMPLETE", "afterMissing": 2,
               "defaultsFilled": 1, "selectedByDefault": true,
               "reasons": [ { "kind": "DEFAULT_FILLED", "sectionKey": "common", "inputKey": "power_domain", "item": null, "values": ["PD_MAIN"] },
                            { "kind": "MISSING_ADDED", "sectionKey": "block", "inputKey": "spec_path", "item": "GPU", "values": [] } ] } ] }
```
`reasons.kind`: `DEFAULT_FILLED`(기본값으로 채워질 칸, `values`는 그 값), `MISSING_ADDED`(새로 생기는 누락), `MISSING_RESOLVED`(해소되는 누락). 누락이 Item 수 부족이면 `inputKey`가 `null`이다. `selectedByDefault`는 현재 INCOMPLETE·IN_PROGRESS면 true다.

`apply`는 `{ "registrationIds": [31, 40] }`를 받는다. 이 System의 Registration이 아니거나 이미 이 버전이면 400이다. 응답 `{ "applied": 2, "retired": [3] }`(`retired`는 이번에 RETIRED가 된 버전 번호). 각 건에 이벤트 이력 `VERSION`(`v3` → `v4`)과 상태 재계산(`VERSION_APPLY`)을 남긴다.

### `GET /systems/{id}/registrations?team=mine&status=`
```json
{ "system": { "systemId": 3, "systemCode": "DVFS", "systemName": "DVFS", "scope": "PR", "description": "…",
              "owners": ["김OO"], "latestVersionNo": 3 },
  "counts": { "IN_PROGRESS": 9, "INCOMPLETE": 2, "DONE": 1, "DEACTIVATED": 0 },
  "columns": [ { "key": "jira_key", "label": "Jira Project Key", "kind": "INPUT" },
               { "key": "block", "label": "Block", "kind": "SECTION" } ],
  "rows": [ { "registrationId": 31, "projectId": 1, "projectDisplayName": "A칩", "revisionName": "EVT1",
              "status": "INCOMPLETE", "missingCount": 1, "versionNo": 2,
              "supportStart": null, "supportEnd": "2026-07-22", "supportEndDefault": true,
              "values": { "jira_key": ["DVFS-A"], "block": ["CPU", "GPU"] } } ] }
```
`columns`는 최신 발행 버전의 공통 Section Input(`INPUT`)과 Sub Category Section(`SECTION`, 값은 Item 이름 목록)이다. `counts`는 필터를 적용하기 전 전체 건수다. `supportEnd`는 실제 지원 종료일이고, `supportEndDefault`가 true면 기본 종료일(Project의 PRA Date)이다.

### 선후행 · 등록 계획

`GET /admin/systems/{id}/predecessors`, `PUT …/predecessors`의 응답:
```json
{ "predecessors": [ { "systemId": 1, "systemCode": "JIRA", "systemName": "JIRA", "scope": "P" } ] }
```

`GET /admin/systems/{id}/dependents`:
```json
{ "successors": [ { "systemId": 3, "systemCode": "DVFS", "systemName": "DVFS", "scope": "PR" } ],
  "references": [ { "systemId": 3, "systemCode": "DVFS", "systemName": "DVFS", "version": "v2",
                    "inputKey": "result_path", "sourceInputKey": "out_path", "mode": "LINK" } ] }
```
`successors`는 이 System을 선행으로 지정한 System이다. `references`는 후행의 최신 발행 버전(`version`은 `v<번호>`)과 Draft(`version`은 `Draft`)에서 이 System의 Input을 원본으로 쓰는 연결이다. S8 입력 정의 탭은 이것으로 참조되는 Input을 고치거나 지울 때 경고한다.

`GET /admin/graph`:
```json
{ "nodes": [ { "systemId": 1, "systemCode": "JIRA", "systemName": "JIRA", "scope": "P", "published": true, "use": true } ],
  "edges": [ { "from": 1, "to": 3,
               "links": [ { "inputKey": "result_path", "sourceInputKey": "out_path", "mode": "LINK" } ] } ] }
```
`from`은 선행, `to`는 후행이다. `links`는 후행의 최신 발행 버전(없으면 Draft) 기준이다.

`POST /registration-plans` 요청 `{ "projectId": 1, "revisionId": 5, "systemId": 7 }`:
```json
{ "steps": [ { "systemId": 1, "systemName": "Z", "scope": "P", "revisionId": null },
             { "systemId": 2, "systemName": "A", "scope": "PR", "revisionId": 5 },
             { "systemId": 7, "systemName": "B", "scope": "PR", "revisionId": 5 } ],
  "unavailable": [ { "systemId": 9, "systemName": "Y", "reason": "NOT_PUBLISHED" } ],
  "noRevision": [] }
```
`steps`는 아직 등록되지 않은 선행 전부(선행의 선행까지, 중간 선행이 등록되어 있어도)를 선후행 순서로 담고, 요청한 System이 마지막이다. 선행이 P System이면 `revisionId`는 `null`이다. DEACTIVATED인 Registration은 등록된 것으로 본다. 등록할 수 없는 선행(`NOT_PUBLISHED`, `NOT_IN_USE`)은 `unavailable`에 담는다. 요청한 System이 P이고 선행이 PR이면 그 선행이 없는 Revision마다 단계가 하나씩 생겨, 같은 System이 `revisionId`만 다르게 여러 번 나온다. 이 Project에 Revision이 없어 묻지 못한 PR 선행은 `noRevision: [ { systemId, systemName } ]`에 담는다. 요청한 System이 PR이면 연쇄 중간에 P가 있어도 PR 선행은 요청한 Revision으로만 묻는다(spec.md → 선행 System 순차 등록).

### `GET /ext/systems/BUSCFG/registrations?status=IN_PROGRESS`
```json
{ "system": { "systemCode": "BUSCFG", "systemName": "Bus Config", "scope": "PR", "systemGroup": "Verification" },
  "registrations": [
    { "projectCode": "ALPHA", "projectName": "Alpha", "projectStatus": "ONGOING",
      "revision": "EVT0", "projectRevisionId": 101,
      "status": "IN_PROGRESS", "missingCount": 0,
      "supportStart": "2026-10-01", "supportEnd": "2027-03-31",
      "versionNo": 3, "updatedAt": "2026-11-30T09:12:44.512301",
      "values": { "jira_key": ["ALPHA"], "regions": ["KR", "US"] },
      "items": [
        { "section": "blocks", "subcatType": "BLOCK", "name": "CPU",
          "values": { "owner_mail": ["a@samsung.com"] } } ],
      "groups": [
        { "name": "Common", "sectionKey": "common", "subcatType": null,
          "values": { "jira_key": ["ALPHA"] }, "items": null },
        { "name": "Regression", "sectionKey": "common", "subcatType": null,
          "values": { "regions": ["KR", "US"] }, "items": null },
        { "name": "Blocks", "sectionKey": "blocks", "subcatType": "BLOCK", "values": null,
          "items": [ { "name": "CPU", "values": { "owner_mail": ["a@samsung.com"] } } ] } ] } ] }
```
`values`는 공통 Section의 값, `items`는 Item별 Input Group의 Item마다 그 Item의 값이다. 단건 조회는 `registrations`의 한 건과 같은 모양에 `system`을 더한 것이다. `supportEnd`는 지원 종료일이 비어 있으면 PRA Date이고, 둘 다 없으면 `null`이다. `updatedAt`은 DB에 저장된 시각 그대로이고 시간대가 없다(DB 서버 시간대를 따른다). `updatedSince`도 시간대 없이 같은 기준으로 주고, 시간대를 붙이면 400 `VALIDATION_FAILED`다. 증분으로 받을 때는 이전 응답의 `updatedAt` 최댓값을 다시 넘긴다. 목록은 Project Code, Revision 순이고, `items`는 Section Key, Item 이름 순이다.

### `GET /ext/systems/BUSCFG/inputs`
```json
{ "system": { "systemCode": "BUSCFG", "systemName": "Bus Config", "scope": "PR", "systemGroup": "Verification" },
  "versionNo": 3,
  "sections": [
    { "key": "common", "name": "Common", "subcatType": null,
      "inputs": [ { "key": "jira_key", "label": "Jira Project Key", "type": "TEXT", "required": true, "multi": false, "inputGroupName": "Common" },
                  { "key": "regions", "label": "Regions", "type": "DROPDOWN", "required": false, "multi": true, "inputGroupName": "Regression" } ] },
    { "key": "blocks", "name": "Blocks", "subcatType": "BLOCK",
      "inputs": [ { "key": "owner_mail", "label": "Owner", "type": "TEXT", "required": false, "multi": false, "inputGroupName": "Blocks" } ] } ] }
```
