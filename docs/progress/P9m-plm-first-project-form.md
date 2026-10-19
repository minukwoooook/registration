# P9m. Project 추가 폼을 PLM 기준으로 — 진행 기록

계획: [plan/P9m-plm-first-project-form.md](../plan/P9m-plm-first-project-form.md)

## 한 일 (2026-10-19)

- 단계 등록(plan, implementation-plan, progress.md), [ADR-0027](../adr/0027-erp-link-by-plm-code-free-project-code.md).
- 문서: CONTEXT.md(Project NickName), erd.md, spec.md(§2 Project 칸·검색, §3 신규 Project·연결·편집 잠금·코드 변경), api.md, ui/screens.md(S1, S3).
- DB: `V017`(`R_UK_PROJECT_PLM_CODE`), `company/003_plm_code_duplicates.sql`(적용 전 중복 점검). seed·snapshot에 PLM 코드 중복 없음. `make db-reset` 두 번 통과.
- Backend: `ERP_FIELDS`에서 projectName 제외, `locked_changes`(잠긴 필드 판정), `ProjectIn` 6개 필수, 생성 시 ERP 검사·잠금·PLM 코드 중복(409 `plmCode`), LOCAL인데 PLM 코드가 전사에 있으면 ERP로 저장, PATCH 잠금·PLM 코드 중복·LOCAL → ERP, 코드 변경은 SOURCE 유지, resync에서 projectName 제외. 전사 검색 대상에서 PROJECT_CODE를 빼고 PLM_NAME 추가, `registeredProjectId`는 PLM 코드 기준. S1 행에 `plmName`, 검색에 PLM_NAME. `make gen-api`. 테스트 헬퍼 `create_project`는 6개 필드 기본값을 채운다.
- 확인: backend 833 통과.
- 주의: `make db-reset`이 로컬 REG를 지운다. 확인 뒤 `make db-load-snapshot`(P9l snapshot)으로 되돌렸다.
- Frontend: `ProjectNewPage`(순서·라벨·6개 필수·전사 값 잠금(빈 칸만 입력)·목록 한 줄 `PLM Project Name · PLM Project Code · Project NickName · PLM Functional Project Code`·IN_USE 문구를 code/plmCode로 구분), `ProjectInfoCard`(제목 PLM Project Name + NickName, 메타 라벨, 편집 순서·잠금 `lockedInEdit`, 재동기화 라벨, 코드 변경 문구, 연결 끊김 문구), `OverviewTables`(Project 칸 PLM 이름 + `.reg-sub` 표시명, 코드 줄 삭제, 안 쓰게 된 `.reg-code` 삭제). style.md의 Project 칸 규칙도 바꿨다. Vitest 522 통과, `make lint` 통과.
- E2E: `helpers/api.ts`에 `projectBody`(6개 필드)를 두고 API로 Project를 만드는 12개 spec을 바꿨다. 테스트가 넣는 전사 행에는 `PLM_CODE = 'PLM-' || 코드`. `p3/project.spec.ts`를 새 폼·잠금·변형 등록·이미 등록됨·S1 별칭 표시로 고쳤다.
- E2E 전체 73 통과(snapshot 후 실행, 뒤에 `make db-load-snapshot`으로 복원).
- Playwright MCP: S3 신규 모드(전사 행 선택 후 4칸 잠금, NickName·Code 편집 가능) 1440px, S1 Project 칸(PLM 이름 + NickName) 1440 / 820px, 허브 카드(제목 PLM 이름, 아래 NickName, 메타 라벨) 1440 / 820px, 편집 대화상자(순서·잠금) 1100px. 콘솔 오류 없음.

## 남은 일

- 없음. 사용자 확인 후 완료(2026-10-19), 태그 `p9m-done`.
- 범위 밖으로 둔 것: S1 알림 칩·S4·S5·S6·메일의 Project 이름은 아직 표시명(팀별 과제명 또는 NickName)이다.
