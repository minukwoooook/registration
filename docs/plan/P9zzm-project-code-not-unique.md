# P9zzm. Project Code 중복 허용 (Project Code + NickName 유일)

**목표**: 몇몇 과제는 PROJECT_CODE가 같고 이름이 다른 별개 제품이다. 우리 `PROJECT.PROJECT_CODE`의 UNIQUE를 풀고 `(PROJECT_CODE, PROJECT_NAME)` 조합을 유일하게 한다(사용자 요청, 2026-12-08). 같은 코드의 Project가 생겨도 우리 쪽 조회·출력이 섞이지 않게 하고, 외부에서 Project를 `projectId`·`plmCode`로도 찾을 수 있게 한다. 결정의 근거: [ADR-0044](../adr/0044-project-code-not-unique.md).

**결정(사용자 확인 2026-12-08)**
1. 유일성은 `(UPPER(TRIM(PROJECT_CODE)), UPPER(TRIM(PROJECT_NAME)))`이다. Project Code와 NickName 모두 대소문자와 앞뒤 공백을 무시한다(Project Code도 무시하는 것은 사용자 결정, 2026-12-08). 외부 진입의 `projectCode`·`projectName` 조회도 같다. 공백뿐인 값은 400이다.
2. 전사·운영 데이터(전사 Milestone, Block/Label 목록, Health Check 상태 테이블, Sync 대상 테이블, Jira 등)는 지금처럼 PROJECT_CODE로 찾는다. 같은 코드의 Project는 이 데이터를 공유하게 되며 지금은 수동으로 처리한다. 전사·운영 쪽 방안이 생기면 고친다([README.md](../README.md#미결-사항)에 남긴다).
3. 외부 진입(`GET /embed/registration`, 외부 조회 단건)은 `projectId`, `plmCode`, `projectCode`(+선택 `projectName`) 중 **정확히 하나**로 찾는다. 둘 이상이거나 없으면 400, `projectCode`로 찾은 Project가 여럿이면 409 `RULE_VIOLATION`(reason `AMBIGUOUS`)이다.
4. 외부 조회 단건은 새 경로 `GET /ext/systems/{systemCode}/registration?…`로 받는다. 기존 `…/registrations/{projectCode}`는 호환용으로 남기고 Project가 여럿이면 409 `RULE_VIOLATION`(reason `AMBIGUOUS`)이다.
5. Project 정보가 나가는 외부 응답(외부 조회 Registration 목록·단건, Project 목록)에 `projectId`와 `plmCode`를 더한다. embed 판정 응답에는 이미 `projectId`가 있다.
6. 담당자용 View `V_REG_SUMMARY`·`V_REG_VALUE`의 끝에 `PROJECT_ID`, `PLM_CODE`를 더하고 `V_REG_VALUE`에는 `PROJECT_NAME`도 더한다. 담당자용 Pivot/Long SQL은 Registration을 `PROJECT_ID`로 맞춘다.

**범위**
- DB: `migrations/V029__project_code_name_unique.sql`(제약 `R_UK_PROJECT_CODE` 삭제, 유일 인덱스 `R_UX_PROJECT_CODE_NAME`, 두 View 재생성), `docs/erd.md`.
- Backend
  - `api/projects.py`: 생성·코드 변경의 `IN_USE` 검사를 조합 기준으로 바꾸고, NickName 편집(`PATCH /projects/{id}`)에도 같은 검사를 둔다. 동시 저장은 유일 인덱스 위반(ORA-00001)을 같은 409로 바꾼다.
  - `repositories/projects.py`: `id_by_code`를 조합·PLM 코드 조회로 바꾸고, 코드로 찾은 Project 목록을 돌려주는 함수를 둔다.
  - `services/embed.py`·`api/embed`: 조회 키 3종.
  - `services/ext.py`·`api/ext.py`·`repositories/ext.py`·`models/ext.py`: 새 단건 경로, 기존 경로의 `AMBIGUOUS`, 응답의 `projectId`·`plmCode`, Registration 묶음 키를 `PROJECT_ID`로.
  - `engine/pivot_sql.py`: 조인·묶음 키에 `PROJECT_ID`.
  - `services/hub.py`·`api/erp.py`: Revision 후보의 "이미 추가됨"을 Project id로 판단한다(`GET /erp/projects/{code}/revisions?projectId=`).
- Frontend: `ProjectNewPage`·`ProjectInfoCard`의 `IN_USE` 문구, `RevisionAddDialog`의 `projectId` 전달, `EmbedEntryPage`의 조회 키 3종과 `AMBIGUOUS` 안내, `make gen-api`.
- 문서: [spec.md](../spec.md), [erd.md](../erd.md), [api.md](../api.md), [ui/screens.md](../ui/screens.md)(S2·허브 문구), [README.md](../README.md#미결-사항), ADR-0044, [adr/README.md](../adr/README.md).
- 바뀌지 않는 것: 상태 엔진, Link sync, Query executor와 바인드(`:project_code`는 그대로), Milestone·알람·추천, Registration 키(`SYSTEM_ID, PROJECT_ID, REVISION_ID`), 인증.

**완료 기준**
1. 같은 PROJECT_CODE에 NickName이 다른 Project를 만들 수 있다(LOCAL·ERP 모두, 코드 변경으로도).
2. 같은 PROJECT_CODE에 NickName이 대소문자·앞뒤 공백만 다른 Project는 생성·코드 변경·NickName 편집에서 409 `RULE_VIOLATION`(`{ field: "code", reason: "IN_USE", detail: <그 Project id> }`)로 막히고, 자기 자신으로의 편집은 막히지 않는다. 화면은 "Project Code + NickName 조합" 안내를 보인다.
3. `GET /embed/registration`과 `GET /ext/systems/{s}/registration`이
   - `projectId`·`plmCode`·`projectCode(+projectName)` 각각으로 맞는 Project의 Registration을 찾는다(`projectName`은 대소문자·앞뒤 공백 무시).
   - 키가 없거나 둘 이상이거나 `projectName`만 오면 400 `VALIDATION_FAILED`.
   - 같은 코드의 Project가 여럿인데 `projectName`이 없으면 409 `RULE_VIOLATION`(`fields: [{ field: "projectCode", reason: "AMBIGUOUS" }]`), 없는 Project는 404.
   - 코드가 하나뿐이면 `projectCode`만으로 지금처럼 동작한다.
4. 기존 `GET /ext/systems/{s}/registrations/{projectCode}`는 코드가 하나면 그대로, 여럿이면 409 `RULE_VIOLATION`(reason `AMBIGUOUS`).
5. 같은 코드의 두 Project가 같은 System에 등록되면 외부 조회 목록에 두 건이 따로, 각자의 값으로 나오고, 각 건에 `projectId`·`plmCode`가 있다. `/ext/projects`의 각 건에도 `projectId`가 있다.
6. 담당자용 View에 `PROJECT_ID`·`PLM_CODE`(VALUE에는 `PROJECT_NAME`도)가 기존 열 뒤에 있고, Pivot/Long SQL을 실행하면 같은 코드의 두 Project 값이 섞이지 않는다.
7. Revision 후보의 "이미 추가됨"은 그 Project의 Revision 기준이다(같은 코드의 다른 Project 것이 아니다).
8. 기존 테스트가 그대로 통과한다(코드 중복 거부 테스트 2개는 조합 기준으로 바뀐다).

**테스트 (먼저 쓴다)**: `tests/db/test_projects_api.py`(1·2), `test_embed_api.py`(3), `test_ext_api.py`(3·4·5), `test_owner_views_db.py`·`test_pivot_sql_api.py`(6), `test_erp_api.py`(7), `tests/unit/test_pivot_sql.py`. Vitest: `ProjectNewPage`·`ProjectInfoCard`(문구), `RevisionAddDialog`(요청에 `projectId`), `EmbedEntryPage`(조회 키 전달, `AMBIGUOUS` 안내).

**위험**
- 외부 계약이 바뀐다: 같은 코드의 Project가 생기면 코드만 보내던 System 페이지 팝업과 외부 조회 단건이 409를 받는다. 그 전까지는 그대로다. 호출하는 쪽에 `projectId`·`plmCode` 사용을 안내한다.
- 운영 데이터 공유(결정 2): 같은 코드의 Project는 Sync 대상 행을 서로 덮어쓰거나 지울 수 있다(예: 「전체 교체」의 `DELETE … WHERE 프로젝트 = :project_code`). 같은 코드 Project를 만들 때 담당자가 수동으로 처리한다.
- 담당자용 View에 열이 늘어난다. `SELECT *`에 기대는 담당자 SQL은 V026 때처럼 점검이 필요하다.
- 담당자가 이전에 복사해 둔 Pivot SQL은 `PROJECT_CODE`로 조인하므로, 같은 코드의 Project가 생기면 값이 섞인다. S8에서 다시 복사해야 한다. 새로 복사한 SQL은 `PROJECT_CODE` 뒤에 `PROJECT_ID` 열이 있어 열 위치로 읽는 스크립트도 고쳐야 한다.

**배포와 되돌리기**
- 순서: `V029` → 백엔드·프론트(독립 검토 후 바꿈, 2026-12-08). 구버전 백엔드는 `V029` 뒤에도 그대로 동작한다: View는 열 이름으로 읽고 끝에 붙은 열은 쓰지 않으며, 같은 코드는 앱 검사(`IN_USE`)로 막는다. 반대 순서면 새 백엔드가 같은 코드·다른 NickName을 저장하려 할 때 옛 제약 `R_UK_PROJECT_CODE`의 ORA-00001이 앱 재검사를 통과해 500이 된다.
- 적용 전에 회사 DB의 제약 이름이 `R_UK_PROJECT_CODE`인지 확인한다(`SELECT CONSTRAINT_NAME FROM USER_CONSTRAINTS WHERE TABLE_NAME = 'R_PROJECT' AND CONSTRAINT_TYPE = 'U'`). 다르면 `V029`의 `DROP CONSTRAINT`가 실패한다. 대소문자·앞뒤 공백만 다른 조합이 있으면 인덱스 생성이 실패하므로 `db/company/005_project_code_name_duplicates.sql`로 먼저 확인한다.
- 되돌리기: 같은 코드의 Project가 없을 때만 `R_UX_PROJECT_CODE_NAME`을 지우고 `R_UK_PROJECT_CODE`를 다시 건다. 있으면 먼저 코드를 고친다. View는 V026의 정의로 되돌린다.

**검증**: 위 `tests/db` 파일, `verify.py focused`, `make gen-api`, 단계 완료 때 `verify.py full`과 `make e2e-stage`. migration·외부 계약 변경이라 `REVIEW REQUIRED` 대상이고 독립 검토를 제안한다.
