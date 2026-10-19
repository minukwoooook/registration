# P9l. BOI 코드 → PLM Project Code

**목표**: 전사 Project View(`V_ERP_PROJECT`)에서 BOI_CODE가 없어지고 PLM_PROJECT_CODE가 생겼다. 우리 `PROJECT`도 BOI_CODE를 없애고 PLM_PROJECT_CODE를 둔다. S3 신규 모드의 전사 Project 검색에서 PLM Project Code로도 찾는다(사용자 결정, 2026-10-19). [ADR-0026](../adr/0026-plm-project-code-replaces-boi.md)

**범위**
- DB: `V016__plm_project_code.sql`로 `R_PROJECT.PLM_PROJECT_CODE VARCHAR2(50)`를 추가하고 `BOI_CODE`를 지운다. 기존 Project의 값은 채우지 않는다(사용자가 직접 채운다). stub·seed·snapshot·company 파일의 `R_V_ERP_PROJECT` 컬럼과 INSERT를 바꾼다.
- API: `boiCode` → `plmProjectCode`(Project 생성·수정·허브·전사 검색 응답, `erpDiff`·resync 필드).
- 비교·재동기화 필드: Project 이름, PLM 이름, Product Type, PLM Project Code.
- 전사 검색: 코드·이름·PLM 코드·PLM Project Code로 찾는다. 목록 항목은 `코드 · 이름 · PLM 코드 · PLM Project Code`(없는 값은 생략).
- 화면 이름: "PLM Project Code"(신규 폼, Project 정보 카드, 편집 대화상자, 재동기화 체크박스).

**테스트 (먼저 쓴다)**
- `backend/tests/unit/test_project_rules.py`: `ERP_FIELDS`.
- `backend/tests/db/test_erp_api.py`: 응답의 `plmProjectCode`, PLM Project Code 검색.
- `backend/tests/db/test_projects_api.py`, `test_hub_api.py`: 생성·수정·diff·resync.
- Vitest: `ProjectNewPage.test.tsx`(폼 라벨, 고른 행으로 채움, 목록 항목, 안내 문구), `ProjectInfoCard.test.tsx`(표시, 편집, 재동기화).

**통합 확인**
- `make db-reset` 두 번, `make lint`.
- E2E `p3/project.spec.ts`를 바꿔 통과시킨다. 로컬 DB를 초기화하므로 snapshot을 뜨고 사용자 확인 후 돌린다.
- Playwright MCP로 S3 신규 모드에서 PLM Project Code 검색과 Project 정보 카드를 1440 / 1100 / 820px로 본다.

**이관**: 회사 DB에 `V016` 적용, 회사의 `R_V_ERP_PROJECT`를 PLM_PROJECT_CODE를 포함해 다시 정의(P10 이관 문서).
