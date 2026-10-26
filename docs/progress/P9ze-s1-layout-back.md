# P9ze. S1 배치 되돌리기

계획: [plan/P9ze-s1-layout-back.md](../plan/P9ze-s1-layout-back.md)

## 한 일

- 2026-10-26: 사용자가 P9zd의 한 패널 배치를 되돌리되 필터 기능과 이름 위치는 유지하기로 했다(필터 행 구성·Segmented 토글, 알림이 팀·그룹·System을 따름, 배너 머리 범위 표시 모두 유지, "<그룹> 그룹 System 기준" 표시는 없앤 채로). spec.md(등록 현황 페이지), screens.md S1, style.md(목록 화면 순서, 요약 패널, 알림 배너)의 배치를 P9zd 이전으로 되돌리고, ADR-0030을 `0030-s1-filters-scope.md`로 이름과 내용을 바꿨다(한 패널 배치를 Considered Options의 기각 안으로).
- 2026-10-26: Frontend TDD — `OverviewPage.test.tsx`의 순서 테스트를 요약 → 알림 → 데이터 패널(탭 → 필터 → 표), 요약·알림은 패널 밖으로 바꿔 실패를 확인한 뒤 `OverviewPage`를 P9zd 이전 구조(요약·알림을 `Panel` 위에, 필터는 `Panel`의 `filters`)로 되돌렸다. 쓰이지 않게 된 `Page.tsx`의 `FilterRow`와 `page.css`의 패널 안 요약·알림 스타일을 지웠다(구분선·"System 범위" 라벨 스타일은 남김).

- 통합 확인: `make lint` 통과, `make test-frontend` 603 통과 + `HealthTab` 1건 실패(전체 실행 부하, 단독 재실행 12 통과, 이번 변경과 무관). Playwright MCP(로컬 데이터, pm01, 내 팀 + 미분류)로 1440 / 1100 / 820px에서 요약 → 배너("Project 알림 · 내 팀 · 미분류") → 데이터 패널 순서와 토글 선택 상태를 확인했다. 콘솔 오류 없음. e2e는 돌리지 않았다(로컬 DB 초기화, 배치만 바뀌어 컨트롤 이름으로 찾는 e2e는 영향 없음).
- 본 것: 1100px에서 "System 범위" 라벨이 첫 줄 끝에 남고 그룹·System Select만 다음 줄로 내려간다. P9zd 필터 행에서도 같았다(패널 폭이 같다). 고칠지 사용자에게 묻는다.

- 2026-10-26: 사용자 요청 두 가지. (1) "System 범위" 라벨이 윗줄에 남는 문제 — System 축(라벨·그룹·`›`·System)을 `.reg-filter-axis`(inline-flex) 한 묶음으로 감싸 함께 줄바꿈한다. (2) 그룹은 "전체 그룹" 선택지로, System은 x로 해제하던 차이 — 검토 후 S1 System 필터도 맨 위 "System 전체" 선택지(값 `""`)로 해제하고 `allowClear`를 없앴다(검색은 유지). S6 다중 선택 System 필터는 "전체" 선택지가 맞지 않아 그대로 둔다(사용자 확인). screens.md S1, style.md(필터 행)를 먼저 고쳤다. `OverviewPage.test.tsx`에 두 테스트를 먼저 써 실패를 확인한 뒤 고쳤다.
- 통합 확인: `make lint` 통과, `make test-frontend` 606 통과. Playwright MCP로 1100px은 한 줄, 960 / 820px에서 System 축이 라벨과 함께 다음 줄로 내려가는 것을 확인했다. 960px에서는 세로 구분선만 윗줄 끝에 남는다(알림).

## 문서와 달라진 점

없음.

## 남은 일

- 없음. 2026-10-26 사용자 확인 후 progress.md에서 P9ze를 완료로 바꾸고 커밋하고 `p9ze-done` 태그를 달았다.
- S1을 보는 e2e(p7, p9a, p9d, p9e, p9w, p9z)는 돌리지 않았다(로컬 DB 초기화). 다음 e2e 전체 실행 때 확인한다.
