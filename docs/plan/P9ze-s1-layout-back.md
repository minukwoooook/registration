# P9ze. S1 배치 되돌리기

**이 단계 세션의 작업 순서** ([P9zd](P9zd-s1-filter-scope.md)가 `완료`된 뒤 시작한다)
1. 설계 문서([spec.md](../spec.md) → 등록 현황 페이지, [ui/screens.md](../ui/screens.md) → S1, [ui/style.md](../ui/style.md))의 배치를 P9zd 이전으로 되돌리고 [ADR-0030](../adr/0030-s1-filters-scope.md)을 고친다(사용자 확인 2026-10-26).
2. 테스트를 먼저 쓰고 TDD로 고친다.
3. 통합 확인을 한다.
4. 결과를 보고하고 사용자 확인을 기다린다.
5. 확인을 받으면 커밋하고 `p9ze-done` 태그를 단 뒤, [progress.md](../progress.md)에서 P9ze를 `완료`로 바꾼다.

진행 기록: [progress/P9ze-s1-layout-back.md](../progress/P9ze-s1-layout-back.md)

**목표**: S1의 한 패널 배치(P9zd)를 그 전 배치로 되돌린다. P9zd의 필터 동작과 이름은 그대로 둔다.

**근거** (2026-10-26, 사용자): P9zd의 한 패널 배치가 마음에 들지 않는다. 필터 기능과 이름 위치는 유지한다.

**범위**
- 배치: 요약 패널 → 알림 배너 → 데이터 패널(밑줄 탭 · 필터 행 · 표 · 하단 결과 수). P9zd 이전과 같다.
- 그대로 두는 것(P9zd): 필터 행 구성 `[Project 검색] [진행 중 Project | 전체] [전체 팀 | 내 팀]` ┃ `System 범위 [그룹 ▾] › [System ▾]`(Segmented 토글), 알림 배너가 팀·System Group·System 필터를 따르는 것(검색어·상태는 따르지 않음), 배너 머리 `Project 알림 · 내 팀 · Power 그룹 · Perf`, "<그룹> 그룹 System 기준" 표시 없음.
- 없애는 것: 패널 안의 요약 줄·알림 띠 스타일(`page.css`의 `.reg-panel > .reg-stats`, `.reg-panel > .reg-notice`), S1이 쓰던 `FilterRow`(필터는 다시 `Panel`의 `filters`로).
- 추가(2026-10-26, 사용자): 1100px에서 "System 범위" 라벨이 윗줄에 남지 않게 System 축을 한 묶음으로 줄바꿈한다. S1 System 필터를 그룹 필터처럼 맨 위 "System 전체" 선택지로 해제한다(x 없음, 검색 유지). S6의 다중 선택 System 필터는 그대로.
- Backend는 바꾸지 않는다.

**테스트 (먼저 쓴다)**
- `OverviewPage.test.tsx`: 순서 테스트를 요약 → 알림 → 데이터 패널(탭 → 필터 → 표)로, 요약·알림은 데이터 패널 밖에 있음을 확인한다. System 필터에서 "System 전체"를 고르면 `system=`이 빠지고, 지우기 x가 없다. System 축이 한 묶음(`.reg-filter-axis`)이다.
- e2e: 바꾸지 않는다(P9zd e2e는 컨트롤 이름으로 찾으므로 배치와 무관).

**통합 확인**: `make lint`, `make test-frontend`. Playwright MCP(로컬 데이터)로 S1을 1440 / 1100 / 820px에서 보고 배치, 필터 줄바꿈, 배너 범위, 콘솔 오류를 확인한다. e2e는 로컬 DB를 초기화하므로 사용자에게 묻는다.
