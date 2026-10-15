# P9d. 디자인 적용

**목표**: 화면의 색·글꼴·크기·여백과 S1·S6의 페이지 구성을 [ui/style.md](../ui/style.md)에 맞춘다(ui/screens.md → 전역 레이아웃, S1, S6, 공통 표시 규칙). 업무 규칙, API, URL 상태, 권한은 바꾸지 않는다. Backend·DB 변경이 없으므로 마이그레이션은 추가하지 않는다.

**Frontend**
- 글꼴: `@fontsource/inter`, `@fontsource/noto-sans-kr`을 넣고 IBM Plex Sans KR을 뺀다. 코드·ID는 IBM Plex Mono 그대로. 기본 글자 14px.
- 토큰(`app/theme.ts`): `C`의 키는 유지하고 값을 가이드 4장 토큰으로 바꾼다. 상태 색은 `STATE`(Registration Status와 히트맵 상태 → 배경·글자 색) 한 곳에 둔다. antd 테마: Button·Input·Select(radius 6~7px), Table(헤더 11px `#fafbfc`, 행 구분선만), Tabs(밑줄), Menu(활성 밑줄), Drawer, Modal.
- 공통 레이아웃(`AppLayout`): 70px 상단 바, 이니셜 아바타, 본문 최대 폭 1360px. `data-scroll-root`는 그대로 둔다.
- 공통 컴포넌트(`components/Page.tsx`, 크기·반응형은 `styles/page.css`): `PageHeader`(제목 · 설명 · 동작), `StatPanel`(한 패널 n칸, 누를 수 있는 칸은 `aria-pressed`), `Panel`(밑줄 탭 · 오른쪽 메타 · 필터 행 · 본문 · 하단), `Notice`(황색/적색 배너).
- 배지: `StatusBadge`, `HeatSquare`/`HealthBadge`를 옅은 배경 + 점 + 상태명으로 바꾼다. 히트맵 DONE 이름은 "지원 종료".
- S1: 제목·설명·[+ Project] → 요약 4칸(보이는 행의 합) → 알림 배너 → 패널(탭 · 필터 행 · 표 · 결과 수). Project 칸은 이름 아래 코드(mono). 팀 전환은 Select로 바꾼다.
- S6: 제목·설명·[지금 체크]와 체크 시각 → 요약 6칸 → 오류·경고 배너 → 패널(탭 · 필터 행 · 범례 · 2단 머리 히트맵 · 결과 수). 칸은 점 + 상태명 버튼. 상세 Drawer 폭 410px.
- 나머지 화면: 토큰이 바뀌는 것 외에 S3·S4·S5·S12·S7~S11의 제목 글자를 공통 `TITLE`(24px)로 맞춘다. 제목 줄의 배치(배지, 버튼)는 그대로.

**테스트 (먼저 쓴다)**
- 단위(Vitest): S1 요약 수치 함수(Project 기준: 행 수와 `counts` 합, System 기준: System 수와 합).
- 컴포넌트: `PageHeader`, `StatPanel`(누르면 `onSelect`, 선택 칸 `aria-pressed`), `Panel`(탭이 `role="tab"`과 `aria-selected`), `Notice`. `StatusBadge`·`HeatSquare`가 상태명을 쓴다(DONE 히트맵 "지원 종료"). `OverviewPage`: 요약 4칸 수치, 탭으로 보기 전환, 팀 Select. `HealthPage`: 요약 6칸을 누르면 `state` 필터, 오류·경고 배너와 [오류 보기 →], 범례 7개. `HeatTable`: 칸 버튼 이름에 상태명, Revision 단위 이후 행의 P 칸 "공통".
- Segmented(`radio`)나 "Done" 문구에 기대는 기존 테스트(`OverviewPage`, `HealthPage`, `HeatTable`, `CellDrawer`)는 새 화면에 맞춰 먼저 고친다.

**통합 테스트** (`e2e/p9d`)
- S1: Project 2개를 만들고 하나에 입력 필요 등록을 두면 요약 칸이 "Project 2", "입력 필요 1"이다. [System 기준] 탭으로 바꾸면 첫 칸이 System 수이고, [Project 기준]으로 돌아오면 두 Project가 다시 보인다. 필터 행에 [초기화]는 없다.
- S6: 요약의 "입력 필요" 칸을 누르면 그 상태 칸만 남고 다시 누르면 풀린다. 칸을 누르면 상세 패널이 열리고 Escape로 닫힌다. 범례에 "지원 종료"가 있다.
- 앞 단계 E2E 중 S1·S6의 바뀐 컨트롤(Segmented, "Done")에 기대는 것은 새 화면에 맞춰 고친다. P0~P9c E2E가 다시 통과한다.
- Playwright MCP로 1440 / 820 / 390 폭에서 S1·S6을 캡처해 샘플과 비교하고, 다른 화면도 한 번씩 열어 깨진 곳이 없는지 본다.

---
