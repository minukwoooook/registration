# P9l. BOI 코드 → PLM Project Code — 진행 기록

계획: [plan/P9l-plm-project-code.md](../plan/P9l-plm-project-code.md)

## 한 일 (2026-10-19)

- 단계 등록(plan, implementation-plan, progress.md), [ADR-0026](../adr/0026-plm-project-code-replaces-boi.md).
- 문서: erd.md, spec.md(비교·재동기화 필드), api.md(전사 검색, 허브 예), ui/screens.md(S3 신규 모드).
- DB: `V016`(PLM_PROJECT_CODE 추가, BOI_CODE 삭제, 기존 값은 채우지 않음). stub·seed·snapshot의 `DEV_ERP_PROJECT`·`R_V_ERP_PROJECT`·`R_PROJECT` 컬럼을 바꿨다(snapshot의 LOCAL Project 3건은 NULL). 회사 DB용 `company/002_plm_project_code.sql`을 추가했다(`001`은 이미 손으로 적용했으므로 고치지 않음).
- Backend: `ERP_FIELDS`, 모델·저장소·허브·resync의 `plmProjectCode`, 전사 검색 `_MATCH`에 PLM_PROJECT_CODE.
- Frontend: 신규 폼·Project 정보 카드·편집·재동기화 라벨 "PLM Project Code", 전사 목록 항목 `코드 · 이름 · PLM 코드 · PLM Project Code`, 검색 placeholder와 안내 문구. `make gen-api`.
- E2E `p3/project.spec.ts`의 목록 제목과 재동기화 확인을 바꿨다. 라벨 "PLM Project Code"가 `getByLabel("Project Code")`(부분 일치)에도 걸려 LOCAL 생성 시나리오가 실패했으므로 `exact: true`로 고쳤다.
- E2E 전체: 72 중 70 통과. 실패 2건 중 P3은 위 라벨 문제(수정 후 P3 5건 통과), P4 "a regex mismatch …"는 단독 재실행에서 통과(열린 항목에 기록). 로컬 DB는 E2E 뒤 `make db-load-snapshot`으로 되돌렸다.
- Playwright MCP: S3 신규 모드에서 `ppc-00` 검색 → 4건, 항목 `코드 · 이름 · PLM 코드 · PLM Project Code`, 고른 행으로 PLM Project Code 칸이 채워짐(1440 / 820px). 허브 카드에 "PLM Project Code PPC-0012"(1100px). 콘솔 오류 없음.
- 확인: unit 333, DB 485, `make lint` 통과. Vitest 518 중 517 통과. `HealthTab`의 "shows the binds…"는 전체 실행에서만 실패하고 파일 단독 2회는 통과한다(P9k와 같은 부하 때 타이밍 문제, 이번 변경과 무관).

## 남은 일

- 없음. 사용자 확인 후 완료(2026-10-19), 태그 `p9l-done`.
- `db-guide.html`의 BOI 표기 4곳은 사용자가 이번에 한해 허락해 PLM_PROJECT_CODE / PLM Project Code로 바꿨다(지금은 다시 막혀 있다).
- 회사 DB 적용은 P10 열린 항목에 있다.
