# P9n. Revision MTO → Project PRA Date

**목표**: Revision별 MTO 입력을 없애고 Project마다 PRA Date를 하나 입력받는다. PRA Date는 지원 기간의 기본 종료일이 되며 Milestone 알람 규칙과는 무관하다(사용자 결정, 2026-10-19). [ADR-0028](../adr/0028-support-end-by-project-pra-date.md)

**범위**
- `R_PROJECT.PRA_DATE`(`V018`), 전사 View `R_V_ERP_PROJECT.PRA_DATE`(가정한 이름). `R_PROJECT_REVISION.MTO_DATE` 컬럼은 남기되 화면·API·로직에서 쓰지 않는다.
- S3 신규 모드: 7번째 입력 **PRA Date**(달력, 필수). 전사 행을 고르면 그 PRA로 미리 채우고 고칠 수 있다(잠그지 않음). 전사 값이 NULL이면 빈 달력으로 두고 입력해야 저장된다.
- 허브 Project 정보 카드: PRA Date 표시·편집(필수). 비교·재동기화 필드에 PRA Date 추가.
- 기본 종료일: PR·P 모두 Project의 PRA Date. 비어 있으면 무기한, "PRA 미정"으로 표시. PRA 변경은 그 Project의 모든 Registration 상태를 다시 계산한다(`PRA_CHANGE`). Revision 추가·삭제는 더 이상 기본 종료일을 바꾸지 않는다.
- `V_REG_SUMMARY`: `MTO_DATE` 대신 `PRA_DATE`, `SUPPORT_END_EFF = NVL(SUPPORT_END, PRA_DATE)`.
- Revision 추가 대화상자의 MTO 선택, Revision 열 머리의 MTO 표시와 [MTO 수정]을 없앤다(Milestone은 그대로).
- S1 Project 기준 보기 "최근 MTO" 열 → "PRA Date". "종료 제안" 배지는 PRA Date가 지났을 때.
- 기존 Project는 PRA NULL로 시작한다(채우지 않음).

**테스트 (먼저 쓴다)**
- `backend/tests/unit/test_status_engine.py`: 기본 종료일 = PRA(PR·P), PRA 없음 = 무기한.
- `backend/tests/unit/test_recommend.py`: 종료 제안 = PRA가 지남.
- `backend/tests/unit/test_project_rules.py`: `ERP_FIELDS`에 praDate, 잠금에는 없음.
- `backend/tests/db/test_projects_api.py`: PRA 필수(422), 생성 저장, PATCH null 422, PATCH 변경 → 재계산과 `PRA_CHANGE` 이벤트, 재동기화.
- `backend/tests/db/test_revisions_api.py`: mto 없음, Revision 추가·삭제가 상태를 바꾸지 않음.
- `backend/tests/db/test_erp_api.py`: 검색 결과에 praDate. `test_overview_api.py`·`test_hub_api.py`·`test_owner_views_db.py`·`test_registrations_rules_api.py`: PRA 기준.
- Vitest: `ProjectNewPage`, `ProjectInfoCard`, `RevisionAddDialog`, `RevisionHeaders`, `OverviewTables`, `RegistrationPage`, `SystemViewPage`.

**통합 확인**
- `make db-reset` 두 번, `make lint`.
- E2E: MTO를 쓰는 spec을 고치고 PRA 시나리오(필수, 전사 값 미리 채움, 허브에서 PRA 변경 → 기본 종료일 변경)를 더한다. 로컬 DB를 초기화하므로 snapshot을 뜨고 사용자 확인 후 돌린다.
- Playwright MCP로 S3, 허브 카드, Revision 대화상자·열 머리, S1 열, S5 지원 기간 "PRA 미정"을 1440 / 1100 / 820px로 본다.

**이관**: 회사 DB에 `V018`과 `company/004_pra_date.sql`을 적용한다. 기존 Project는 PRA가 NULL이므로 MTO로 DONE이던 Registration이 다음 재계산에서 IN_PROGRESS로 돌아간다. 기존 Project의 PRA는 채우지 않는다(사용자 결정, 2026-10-19). `V_REG_SUMMARY`에서 `MTO_DATE`가 빠지므로 담당자 쿼리를 확인한다.
