# P9m. Project 추가 폼을 PLM 기준으로

**목표**: Project 추가 폼의 입력 이름과 순서를 PLM 기준으로 바꾸고 6개를 모두 필수로 한다. 전사 Project에서 고른 PLM 값은 잠그고 Project NickName과 Project Code만 고칠 수 있게 한다. S1과 허브는 PLM Project Name을 주 이름으로 보여준다(사용자 결정, 2026-10-19). [ADR-0027](../adr/0027-erp-link-by-plm-code-free-project-code.md)

**입력 이름 ↔ 컬럼** (DB 컬럼은 그대로, 화면 이름만 바뀐다)

| 순서 | 입력 이름 | `R_PROJECT` |
|---|---|---|
| 1 | Product Type | PRODUCT_TYPE_CODE |
| 2 | PLM Project Name | PLM_NAME |
| 3 | PLM Project Code | PLM_PROJECT_CODE |
| 4 | Project NickName | PROJECT_NAME |
| 5 | Project Code | PROJECT_CODE |
| 6 | PLM Functional Project Code | PLM_CODE |

**범위**
- S3 신규 모드: 위 순서와 이름, 모두 `*`. 전사 행을 고르면 1·2·3·6을 잠근다(전사 값이 비어 있는 칸은 입력). LOCAL도 6개 필수.
- 등록 여부("이미 등록됨")와 ERP 여부는 PLM Functional Project Code로 판단한다. Milestone·Revision 후보·알람은 지금처럼 우리 Project Code로 찾는다. 같은 PLM Functional Project Code는 두 번 등록할 수 없다(`V017`, UNIQUE).
- 전사 검색 대상: PLM Project Name, PLM Project Code, Project NickName, PLM Functional Project Code. 목록 한 줄은 그 순서(없는 값은 생략).
- 비교·재동기화 필드: PLM Project Name, Product Type, PLM Project Code(Project NickName은 뺀다).
- 허브 편집: ERP Project는 연결된 전사 행에 값이 있는 칸(1·2·3·6)을 잠근다. 전사 행을 찾지 못하면 모두 풀린다. LOCAL의 PLM Functional Project Code를 전사 값으로 바꾸면 ERP가 된다.
- 코드 변경: 코드와 이력만 바꾸고 SOURCE는 바꾸지 않는다.
- S1 Project 칸: 큰 글씨 PLM Project Name(없으면 표시명), 아래 작은 글씨 표시명(팀별 과제명, 없으면 Project NickName). Project Code 줄은 없앤다. Project 검색에 PLM Project Name을 더한다.
- 허브 Project 정보 카드: 제목 PLM Project Name, 아래 작은 글씨 Project NickName.
- 범위 밖: S4·S5·S6·메일·`V_REG_*`의 Project 이름 표시.

**테스트 (먼저 쓴다)**
- `backend/tests/unit/test_project_rules.py`: `ERP_FIELDS`, 잠긴 필드 판정.
- `backend/tests/db/test_projects_api.py`: 6개 필수, 잠긴 필드가 전사 값과 다르면 422, PLM 코드 중복 409, 이미 등록됨(PLM 코드), 코드를 고친 ERP Project의 Milestone은 우리 코드로, 코드 변경 뒤 SOURCE 유지, LOCAL → ERP, 연결이 끊긴 ERP Project의 편집, resync 필드.
- `backend/tests/db/test_erp_api.py`: 검색 대상, `registeredProjectId`가 PLM 코드 기준.
- `backend/tests/db/test_overview_api.py`: 행의 `plmName`, PLM Project Name 검색.
- Vitest: `ProjectNewPage.test.tsx`, `ProjectInfoCard.test.tsx`, `OverviewTables.test.tsx`.

**통합 확인**
- `make db-reset` 두 번, `make lint`.
- E2E `p3/project.spec.ts`를 바꿔 통과시킨다. 로컬 DB를 초기화하므로 snapshot을 뜨고 사용자 확인 후 돌린다.
- Playwright MCP로 S3 신규 모드(잠금, NickName·Code 수정 저장, 이미 등록됨, LOCAL 6개 필수), 허브 정보 카드, S1 Project 칸을 1440 / 1100 / 820px로 본다.

**이관**: 회사 DB에 `V017`을 적용하기 전에 `R_PROJECT.PLM_CODE` 중복을 점검하고 정리한다(`db/company/003_plm_code_duplicates.sql`).
