# P9zf. S6 필터 정리

**이 단계 세션의 작업 순서** ([P9ze](P9ze-s1-layout-back.md)가 `완료`된 뒤 시작한다)
1. 설계 문서([spec.md](../spec.md) → 시스템 현황, [api.md](../api.md) → `GET /health/heatmap`, [ui/screens.md](../ui/screens.md) → S6, [ui/style.md](../ui/style.md))를 고친다(사용자 확인 2026-10-26).
2. 테스트를 먼저 쓰고 TDD로 고친다.
3. 통합 확인을 한다.
4. 결과를 보고하고 사용자 확인을 기다린다.
5. 확인을 받으면 커밋하고 `p9zf-done` 태그를 단 뒤, [progress.md](../progress.md)에서 P9zf를 `완료`로 바꾼다.

진행 기록: [progress/P9zf-s6-filters.md](../progress/P9zf-s6-filters.md)

**목표**: S6 필터 행을 S1(P9zd·P9ze)과 같은 배치·컨트롤로 맞추고, System 필터가 그룹 필터처럼 행을 좁히게 한다.

**근거** (2026-10-26, 사용자 리뷰): S1과 같은 관점으로 S6을 보니 필터 순서·모양이 다르고(Select 다섯 개, 팀 → 상태 순, 축 구분 없음), System 필터만 걸면 그 System을 등록하지 않은 Project도 "추가 전" 행으로 남아 그룹 필터와 동작이 다르다.

**범위**
- 필터 행: `[Project 전체 ▾] [진행 중 Project | 전체] [전체 팀 | 내 팀]` ┃ `System 범위 [전체 그룹 ▾] › [System 전체 ▾]`. 상태·팀은 Segmented 토글, System 축은 한 묶음으로 줄바꿈(`.reg-filter-axis`). URL은 그대로.
- Project·System 다중 선택과 지우기 x는 그대로 둔다(여럿을 고르는 선택이라 "전체" 선택지가 맞지 않는다).
- 알림 배너("오류 N건과 경고 M건")에는 범위 표시를 붙이지 않는다(바로 위 요약 건수의 합이라 어긋나지 않는다).
- Backend: `GET /health/heatmap`에서 `systemIds`만 있어도 고른 System의 칸이 없는 행을 뺀다(Revision 단위 포함). 요약 건수는 바뀌지 않는다(빠지는 행은 원래 그 System의 칸이 없다).

**테스트 (먼저 쓴다)**
- `backend/tests/db/test_heatmap*.py`: `test_a_system_filter_alone_keeps_rows_without_its_cells`를 "System 필터만으로도 칸이 없는 행을 뺀다"로 바꾼다. 여럿을 고르면 하나라도 있는 행은 남는다. Revision 단위.
- `HealthPage.test.tsx`: 상태·팀 토글(URL 반영), 필터 순서(Project → 상태 → 팀 → 구분선 → System 범위 → 그룹 → System), System 축 한 묶음.
- e2e: 팀·상태 Select를 쓰는 S6 시나리오가 있으면 토글로 고친다.

**통합 확인**: `make lint`, `make test-unit`, `make test-db`, `make test-frontend`. Playwright MCP(로컬 데이터)로 S6을 1440 / 1100 / 820px에서 보고 필터 줄바꿈, 토글 선택 상태, System 필터의 행 숨김, 콘솔 오류를 확인한다. e2e는 로컬 DB를 초기화하므로 사용자에게 묻는다.
