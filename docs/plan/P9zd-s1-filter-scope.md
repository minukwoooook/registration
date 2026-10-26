# P9zd. S1 필터 범위 정리

**이 단계 세션의 작업 순서** ([P9zc](P9zc-s5-copy-compare-labels.md)가 `완료`된 뒤 시작한다)
1. 설계 문서([spec.md](../spec.md) → 등록 현황 페이지, [ui/screens.md](../ui/screens.md) → S1, [ui/style.md](../ui/style.md), [api.md](../api.md))를 고치고 [ADR-0030](../adr/0030-s1-one-panel-filters-scope.md)을 쓴다(사용자 확인 2026-10-26).
2. 테스트를 먼저 쓰고 TDD로 고친다.
3. 통합 확인을 한다.
4. 결과를 보고하고 사용자 확인을 기다린다.
5. 확인을 받으면 커밋하고 `p9zd-done` 태그를 단 뒤, [progress.md](../progress.md)에서 P9zd를 `완료`로 바꾼다.

진행 기록: [progress/P9zd-s1-filter-scope.md](../progress/P9zd-s1-filter-scope.md)

**목표**: S1에서 필터가 바꾸는 범위를 화면으로 알 수 있게 한다. 한 패널 안의 요약·알림·표가 같은 필터를 따른다.

**근거** (2026-10-26, 사용자 UX 리뷰): 필터 다섯 개가 같은 모양으로 한 줄에 있어 기준이 없어 보인다. 실제로는 Project 축(검색·팀·상태)과 System 축(그룹 → System)이 섞여 있고, 팀만 알림 배너를 바꾸고 나머지는 표·요약만 바꾸는 등 영향 범위가 제각각이다. 요약·배너는 패널 위에 있는데 패널 안 필터를 따른다(P9w에서 배너 건수가 요약과 어긋난 것도 이 때문).

**범위**
- 배치(시안 세 번 후 사용자 확정, 2026-10-26): 흰 패널 하나에 밑줄 탭 → 요약 줄 → 알림 줄 → 필터 행 → 표 → 결과 수.
- 필터 행(표 바로 위): `[Project 검색] [진행 중 Project | 전체] [전체 팀 | 내 팀]` ┃ `System 범위 [그룹 ▾] › [System ▾]`(System은 Project 기준 보기만). 팀·상태는 Segmented 토글.
- 탭 줄 오른쪽의 "<그룹> 그룹 System 기준" 표시는 없앤다.
- 알림 배너: 팀·System Group·System 필터를 따른다(검색어는 따르지 않는다). 진행 중 Project에서만 생기는 것은 그대로(상태 토글과 무관). 머리는 "Project 알림" 뒤에 회색으로 범위: `Project 알림 · 내 팀 · Power 그룹 · Perf`(걸린 것만, 미분류는 "미분류").
- Backend: `GET /overview`의 `alerts`에 `systemGroup`·`system` 필터를 적용한다.
- S6은 이번 범위가 아니다(요약 칸이 상태 필터 버튼이라 성격이 다르다).

**테스트 (먼저 쓴다)**
- `backend/tests/db/test_overview_api.py`: `systemGroup`이면 그룹 밖 System의 알림이 빠진다. `system=`이면 그 System 알림만. `q`는 알림에 적용하지 않는다.
- `AlertBar.test.tsx`: 머리 이름과 범위 문구(필터 없음 / 내 팀 / 그룹 / 미분류 / System).
- `OverviewPage.test.tsx`: 팀·상태 토글, 한 패널 안의 순서(탭 → 요약 → 알림 → 필터 → 표), 그룹 표시 없음, 배너 범위 문구.
- e2e: 팀·상태 Select를 쓰는 S1 시나리오와 "그룹 System 기준"을 보는 시나리오를 새 컨트롤로 고친다.

**통합 확인**: `make lint`, `make test-unit`, `make test-db`, `make test-frontend`. Playwright MCP(로컬 데이터)로 S1을 1440 / 1100 / 820px에서 보고 필터 줄바꿈, 토글 선택 상태, 배너 범위, 콘솔 오류를 확인한다. e2e는 로컬 DB를 초기화하므로 사용자에게 묻는다.
