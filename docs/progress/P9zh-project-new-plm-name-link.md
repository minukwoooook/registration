# P9zh. Project 추가 바로가기 URL (PLM Project Name)

계획: [plan/P9zh-project-new-plm-name-link.md](../plan/P9zh-project-new-plm-name-link.md)

## 한 일
- 문서 먼저: plan, `implementation-plan.md`, `progress.md`, `docs/ui/screens.md`(S3 신규 모드), `docs/api.md`(`GET /projects/by-plm-name`).
- 백엔드: `GET /projects/by-plm-name?name=`(로그인 필요, 빈 이름 400 `REQUIRED`). `projects.ids_by_plm_name`, `erp.by_plm_name`(`UPPER(TRIM())` 완전 일치). `test_projects_by_plm_name_api.py` 8건. `schema.d.ts` 갱신.
- 프론트: `ProjectNewPage`가 `?plmName=`을 판정해 허브·S1로 replace 이동하거나, 전사 행 하나를 고르거나, 이름으로 목록을 펼쳐 시작한다(이름이 같은 행이 맨 위). 판정 중에는 검색 상자와 [직접 입력]이 비활성. 쿼리마다 `key`로 다시 마운트해 같은 라우트에서 쿼리가 바뀌면 처음부터 시작한다(`?plmCode=`도, 테스트로 재현 확인). Vitest 10건 추가.
- 문서와 달라진 점(문서는 고쳤다): 검색 상자(단일 Select)는 목록이 펼쳐진 동안만 검색어를 보이므로, "둘 다 없음"과 판정 실패도 목록을 펼친다. 판정 중에는 카드를 로딩으로 바꾸지 않고 검색 상자를 비활성으로 둔다(rc-select가 마운트할 때 `onSearch("")`로 검색어를 지워서, Select가 먼저 마운트되어 있어야 한다).
- Playwright MCP 확인(2026-10-28): 전사 행 여러 개(1440, 이름이 같은 행이 맨 위·고르면 폼), 등록 2개 → S1(1440, 검색어·전체 상태), 등록 1개 → 허브와 뒤로 가기가 링크로 돌아가지 않음, 전사 행 1개(1100), 없음(820, 펼친 목록과 안내), 상단 메뉴 [Project 추가]로 처음부터 시작. 콘솔 오류는 기존 antd `Alert message` 경고뿐. 이름이 겹치는 전사 행과 LOCAL Project를 dev DB에 넣고 확인한 뒤 `make db-load-snapshot`으로 되돌렸다(직전에 `make db-snapshot`, 그래서 `snapshot.sql`은 P9zg 이후 사용자가 입력한 데이터로 바뀌어 있다).

## 남은 일
- 없음. 사용자 확인 뒤 2026-10-28에 완료 처리했다.
