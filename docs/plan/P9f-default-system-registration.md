# P9f. 자동 등록 System 연결과 비활성 입력 차단

**목표**: (1) Revision을 추가하면 PR Default System이 자동 등록되는데 S4가 이를 모르고 입력 단계로 보내 "이미 등록된 System입니다"(409)로 저장이 막히는 버그를 고친다. (2) 비활성 Registration에는 값을 입력·수정할 수 없게 한다. 사용자 피드백에서 나왔다.

**재현**: Default System A(Revision별)가 있는 Project에서 [+ System 추가] → A 선택 → [+ 새 Revision 추가] 저장 → [정보 입력으로 →] → 입력 후 저장하면 409. 새 Revision을 만든 순간 A가 그 Revision에 자동 등록되었기 때문이다. 이미 등록된 Revision을 드롭다운에서 골라도 같은 일이 생긴다.

문서는 구현 전에 먼저 고쳤다(ui/screens.md S4·S5, spec.md 비활성화/해제, api.md `system-candidates`·`form`·`PATCH`).

**Frontend**
- **S4**: Revision을 고르거나 추가하면 `system-candidates`를 그 Revision 기준으로 다시 가져온다(가져오는 동안 [정보 입력으로 →] 비활성). 고른 System이 그 Revision에 이미 등록되어 있으면 [정보 입력으로 →]는 그 Registration의 S5로 가며 `state.autoRegistered`를 넘긴다. 비활성이면 버튼이 비활성이고 이유 한 줄과 [해제]를 보인다.
- **해제 확인 대화상자**(표와 패널 공통): "<System>: <사용자>님이 <날짜>에 비활성화했습니다. 해제하고 입력할까요?" [해제하고 입력]은 해제 후 S5로, 취소는 아무것도 하지 않는다. 표의 [해제]는 확인 없이 바로 해제하던 것을 바꾼다.
- **S5**: `autoRegistered`면 "이 System은 기본 System으로 자동 등록되었습니다"를 한 번 보인다(새로고침하면 사라진다). 비활성이면 폼 전체를 읽기 전용으로 하고 "비활성 상태입니다 · <사용자>가 <날짜>에 비활성화" + [비활성 해제]를 보이며, [저장]과 [다른 등록에서 불러오기]는 비활성이다.

**Backend**
- `system-candidates`에 `deactivatedBy`(표시명)·`deactivatedAt`, `form`의 `registration`에 같은 두 필드를 추가한다(`REG_EVENT_HIST`의 마지막 `DEACTIVATE` Y 이벤트). `make gen-api`.
- 비활성 Registration에 `PATCH /registrations/{id}/values`(Item 추가·삭제 포함)와 `PATCH /registrations/{id}`는 409 `RULE_VIOLATION`("비활성인 등록은 수정할 수 없습니다"). 선행 변경에 따른 Link 동기화, 버전 일괄 적용, 삭제, 해제는 그대로 동작한다.
- 상태 엔진, Link 동기화, Query executor는 건드리지 않는다. DB 변경 없음(마이그레이션 없음).

**테스트 (먼저 쓴다)**
- Backend `tests/db`: 비활성 건에 values·지원 기간 저장이 409이고 해제 후에는 저장된다. 비활성 건도 선행 변경 Link 동기화와 버전 일괄 적용은 받는다. `system-candidates`·`form`이 비활성화한 사용자와 시각을 준다(활성이면 `null`).
- Frontend `SystemAddPage`: 새 Revision 추가 후 후보를 다시 가져오는 동안 버튼 비활성, 자동 등록된 건이면 S5로 이동(`autoRegistered`), 이미 등록된 Revision을 드롭다운으로 골라도 같은 동작, 비활성이면 버튼 비활성과 이유·[해제], [해제]가 확인 대화상자를 열고 확인하면 해제 후 S5로 이동하며 취소하면 아무 일도 없다, 등록이 없으면 기존처럼 입력 단계.
- Frontend `RegistrationPage`: 자동 등록 안내 한 번, 비활성이면 읽기 전용·배너·[비활성 해제], 해제하면 입력 가능.
- antd 대화상자 테스트는 [frontend/CLAUDE.md](../../frontend/CLAUDE.md)의 재시도 패턴을 쓴다.

**통합 테스트** (`e2e/p9f`)
- PR Default System이 있는 Project에서 새 Revision을 추가하고 [정보 입력으로 →]를 누르면 S5가 열리고 안내가 보이며, 입력 후 저장이 성공한다.
- 비활성 건의 [해제]는 대화상자에 비활성화한 사용자·날짜를 보이고 확인하면 S5에서 입력·저장할 수 있다. 비활성인 채로 S5를 열면 읽기 전용이다.
- 앞 단계 E2E 중 표의 [해제]가 확인 없이 해제되는 것에 기대는 것이 있으면 고친다. 앞 단계(P0~P9e) E2E가 다시 통과한다. Playwright MCP로 1440 / 820 / 390 폭에서 S4·S5를 본다.
- E2E는 로컬 DB(`REG`)를 지우므로 실행 전에 사용자에게 알리고 `make db-snapshot`을 권한다([e2e/CLAUDE.md](../../e2e/CLAUDE.md)).

**이 단계에서 하지 않는 것**
- 지원 기간이 지나 DONE이 된 건의 입력 제한. 비활성만 막는다.
- 비활성 입력 차단을 Link 동기화나 일괄 적용까지 넓히는 일.
- S4의 390px 레이아웃 정리(P9e에서 남긴 항목).
