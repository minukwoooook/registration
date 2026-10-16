# P9f. 자동 등록 System 연결과 비활성 입력 차단

계획은 [plan/P9f-default-system-registration.md](../plan/P9f-default-system-registration.md).

**상태**: 완료(2026-10-16, 사용자 확인, `p9f-done`).

**결과**: Backend `tests/unit` 333개·`tests/db` 473개(비활성 차단 반영 직후 전체, 이후 `deactivatedBy` 추가분은 관련 파일만 다시 실행), Frontend Vitest 492개, `tsc`·eslint·prettier·`ruff`·문서 링크·`schema.d.ts` 검사 통과. `npx playwright test` 전체 72개(P0~P9f) 통과(새 `e2e/p9f` 3개). Playwright MCP로 1440 / 820 / 390px에서 S4(비활성 안내, 해제 대화상자)와 S5(비활성 배너, 읽기 전용)를 확인했다. S4 390px의 표와 패널 겹침은 P9e에서 남긴 기존 문제다.

**한 일**
- 원인: `register_for_revision`(`services/defaults.py`)이 Revision 생성 시 PR Default System을 자동 등록하는데, S4는 `planRev`만 바꾸고 후보를 URL의 revision 기준으로 가져와 이미 등록된 것을 몰랐다.
- Backend: 비활성 건에 `PATCH /registrations/{id}/values`(Item 포함)와 `PATCH /registrations/{id}`가 409 `RULE_VIOLATION`(`editable_or_409`). `system-candidates`와 `form`에 `deactivatedBy`(표시명)·`deactivatedAt`(`repositories/registrations.last_deactivations`, `services/registrations.deactivations`). `make gen-api` 반영.
- S4(`SystemAddPage`): 고른 PR System·Revision 기준으로 후보를 다시 가져온다(`inRevision`, 가져오는 동안 버튼 비활성). 이미 등록되어 있으면 [정보 입력으로 →]가 그 Registration의 S5로 가고 `state.autoRegistered`를 넘긴다. 비활성이면 버튼 비활성 + "이 Revision에서는 비활성입니다" + [해제]. 표와 패널의 [해제]는 같은 확인 대화상자(`askReactivate`)를 열고, 확인하면 해제 후 S5로 간다. 새 Revision을 만들면 `system-candidates`를 무효화한다.
- S5(`RegistrationPage`): `autoRegistered`이고 ORIGIN이 `DEFAULT_SYS`일 때만 "이 System은 기본 System으로 자동 등록되었습니다"를 보인다. 비활성이면 "비활성 상태입니다" 배너(+ 누가·언제, [비활성 해제])를 보이고, 지원 기간과 입력 폼을 `ConfigProvider componentDisabled`로 읽기 전용으로 만들며 [다른 등록에서 불러오기]를 비활성으로 한다. hand-over 상태를 지우는 `navigate`가 `window.location` 대신 라우터 위치를 쓰도록 고쳤다(jsdom에서 Unhandled Error의 원인).

**구현하며 정한 것** (문서에 반영함)
- 확인 대화상자 문구는 한국어 조사 문제를 피해 "<System>: <사용자>님이 <날짜>에 비활성화했습니다. 해제하고 입력할까요?"로 했다.
- S4가 S5로 넘기는 `state.autoRegistered`는 "S4가 이미 등록된 건으로 보냈다"는 뜻이고, S5는 ORIGIN이 `DEFAULT_SYS`일 때만 안내를 보인다(직접 등록한 건에는 "자동 등록" 문구가 틀리므로).

**커밋**: 레이어 기준으로 둘로 나눴다. `5e09fea`(Backend와 문서: 비활성 수정 409, `deactivatedBy`/`deactivatedAt`, spec·api·plan), `3178d96`(Frontend와 E2E: S4 이동과 해제 확인, S5 안내와 읽기 전용, screens, `e2e/p9f`). 같은 파일 안에서 두 변경이 섞여 있어 "버그 수정 / 비활성 차단"으로는 나누지 못했다.

**남은 일**: 없음.
