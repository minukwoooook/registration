# P9n. Revision MTO → Project PRA Date — 진행 기록

계획: [plan/P9n-project-pra-date.md](../plan/P9n-project-pra-date.md)

## 한 일 (2026-10-19)

- 단계 등록(plan, implementation-plan, progress.md), [ADR-0028](../adr/0028-support-end-by-project-pra-date.md).
- 문서: CONTEXT.md(PRA Date, MTO는 _Avoid_), spec.md(§2 열, §3 신규 Project·비교 필드·종료 제안, §4 지원 기간, 재계산 트리거), erd.md, api.md, ui/screens.md(S3, S4 Revision 대화상자), architecture.md, README.md 미결 사항.

- DB: `V018`(`R_PROJECT.PRA_DATE`, `R_V_REG_SUMMARY`의 `PRA_DATE`·`SUPPORT_END_EFF = NVL(SUPPORT_END, PRA_DATE)`, `EVENT_REASON` `PRA_CHANGE`), `company/004_pra_date.sql`, stub `DEV_ERP_PROJECT.PRA_DATE`, seed(PRJ2는 NULL), snapshot(전사 행 PRA, 코드 `PRA_CHANGE`). `make db-reset` 두 번 통과. 확인 없이 `db-reset`을 돌려 로컬 REG를 지웠고 곧바로 `make db-load-snapshot`으로 되돌렸다.
- Backend: `RegFacts.pra_date`(기본 종료일 = PRA, PR·P 공통), `close_suggested(pra)`, `ERP_FIELDS`에 praDate(전사 값이 NULL이면 비교하지 않음, 잠그지 않음), `ProjectIn.praDate` 필수, PATCH null 400 `REQUIRED`, PATCH·재동기화로 PRA가 바뀌면 그 Project의 모든 Registration 재계산(`PRA_CHANGE`). Revision API에서 mto와 `MTO_CHANGE`·`REVISION_ADD`·`REVISION_DELETE` 재계산 제거. S1 행 `praDate`, 허브 카드 `praDate`, 전사 검색 항목 `praDate`. 테스트 헬퍼: `create_project` 기본 praDate `2099-12-31`, `add_erp_project(pra_date=)`, `add_revision`에서 mto 제거. unit 334, db 499 통과. `make gen-api`.

- Frontend: `ProjectNewPage` 7번째 PRA Date(`type="date"`, 필수, 전사 PRA로 미리 채우고 잠그지 않음, 카드 제목 문구), `ProjectInfoCard`(메타에 PRA Date / "PRA 미정", 편집 대화상자 PRA Date 필수·늘 편집 가능, 재동기화 라벨, 종료 제안 툴팁), `RevisionAddDialog`·`RevisionHeaders`에서 MTO 입력·표시·[MTO 수정] 삭제, S1 열 "Revision 수 · PRA Date"(없으면 "PRA 미정"), S5 "비우면 PRA Date …"/"(PRA 미정)", S12 "(PRA)"/"PRA 미정", 이력 사유 `PRA_CHANGE`. Vitest 527 통과, `make lint` 통과.
- E2E: `projectBody`에 praDate(기본 2099-12-31), p3(전사 PRA 없음 → 필수 입력, 전사 PRA 미리 채움, LOCAL 7개, Revision에 MTO 없음), p4(PRA 지남 → 지원 종료, 허브 편집으로 PRA 변경 → 재계산), p9 헬퍼. `make db-snapshot` 후 `make e2e` 73 통과, `make db-load-snapshot`으로 복구(snapshot 재추출로 `R_PROJECT`에 `PRA_DATE` 열이 들어갔다).
- Playwright MCP: S3 신규(전사 PRA 미리 채움, 1440), 허브 카드 "PRA 미정"·"전사 값과 다름 1"(PRA 차이, 1440), 편집 대화상자 PRA 비면 저장 비활성(820), S1 "Revision 수 · PRA Date" 열(1100). 콘솔 오류 없음.
- 코드 파일 규칙 위반: unit 테스트 2개(`test_status_engine.py`, `test_recommend.py`)를 처음에 Bash python 스크립트로 고쳤다. 이후는 Edit/Write만 썼다.

## 남은 일

- 없음. 사용자 확인으로 단계 완료(2026-10-19, `p9n-done`).
- 이관(P10): 회사 DB `V018`·`company/004_pra_date.sql` 적용한다. 기존 Project의 PRA는 채우지 않는다(사용자 결정, 2026-10-19, [progress.md](../progress.md) 열린 항목).
