# P9za. 태그 줄바꿈 막기

**이 단계 세션의 작업 순서** ([P9z](P9z-s1-add-needed-chips.md)가 `완료`된 뒤 시작한다)
1. 테스트를 먼저 쓰고 TDD로 고친다. 설계 문서는 고치지 않는다(규칙이 이미 있다).
2. 통합 확인을 한다.
3. 결과를 보고하고 사용자 확인을 기다린다.
4. 확인을 받으면 커밋하고 `p9za-done` 태그를 단 뒤, [progress.md](../progress.md)에서 P9za를 `완료`로 바꾼다.

진행 기록: [progress/P9za-tag-nowrap.md](../progress/P9za-tag-nowrap.md)

**목표**: [ui/style.md](../ui/style.md) → 반응형의 "배지·태그·카드 제목·Segmented는 줄바꿈하지 않는다"를 지키지 않는 태그를 고친다.

**근거** (2026-10-23, P9z 화면 확인 중 발견): S1 System 기준 보기에서 "Jira Dashboard" 옆 "Project 공통" 태그가 공백에서 두 줄로 나뉜다. 태그 style에 `whiteSpace: "nowrap"`이 없다.

**범위**: Frontend 스타일만 바꾼다.
- [`features/overview/OverviewTables.tsx`](../../frontend/src/features/overview/OverviewTables.tsx)의 `chipTag`(System 기준 보기의 Scope 태그, Project 기준 보기의 Product Type 태그).
- [`features/defaults/DefaultsPage.tsx`](../../frontend/src/features/defaults/DefaultsPage.tsx)의 `chip`(S10 기본 구성의 Scope 태그). 같은 모양이고 같은 규칙을 어긴다.

**테스트 (먼저 쓴다)**
- `OverviewTables.test.tsx`: System 기준 보기의 Scope 태그가 `white-space: nowrap`이다.
- `DefaultsPage.test.tsx`: Scope 태그가 `white-space: nowrap`이다.

**통합 확인**: `make lint`, `make test-frontend`. Playwright MCP(로컬 snapshot 데이터)로 S1 System 기준 보기를 좁은 폭(820px)에서 보고 태그가 한 줄인지 확인한다. 스타일만 바꾸므로 e2e는 돌리지 않는다.
