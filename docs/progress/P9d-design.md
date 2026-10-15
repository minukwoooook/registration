# P9d. 디자인 적용

**결과**: `make lint`, Backend 단위 358 · DB 통합 461, Frontend 445, `make e2e`(P0~P9c 62 + P9d 2 = 64)를 돌렸다. 전체 E2E 첫 실행에서 2건이 실패했다: P9d S1 시나리오는 테스트의 locator가 알림 칩과 행 두 곳에 걸려서(테스트 수정), P3 "a team's alias …"는 팀 선택 뒤 과제명 칸이 안 나와서였다. 고친 뒤 P3·P9d만 다시 돌려 6건 모두 통과했고, P3 실패는 다시 나오지 않아 원인은 조사하지 않았다. E2E가 로컬 `REG`를 비우므로 실행 전 `make db-snapshot`, 실행 뒤 `make db-load-snapshot`으로 되돌렸다.

**문서와 달라진 점** (사용자 결정, screens·spec·README·implementation-plan에 반영)
- 시각 디자인 기준을 캔버스 시안에서 샘플 디자인 가이드로 바꿨다. 이 가이드는 이후 [ui/style.md](../ui/style.md)로 통합했고(샘플 HTML과 `docs/design/`은 삭제), 가이드와 다르게 정한 점도 style.md 본문에 흡수했다.
- 상태명은 그대로 두고 색만 뜻에 맞췄다: 지원 중 파랑, 입력 필요 청회색, 완료 회색, 비활성 연회색. 황색은 기한·경고에만 쓴다. 히트맵 DONE은 "지원 종료"로 쓴다.
- 상단 바에 로고·브레드크럼·푸터를 두지 않는다(포털 안 iframe).
- S1: 요약 4칸(보이는 행의 합, 서버 변경 없음), 밑줄 탭, 필터 행. 팀 전환은 Select. ([초기화]는 2026-10-14에 제거, 아래 참고)
- S6: 요약 6칸(누르면 상태 필터), 오류·경고 배너와 [오류 보기 →], 범례 7개([초기화]는 2026-10-14에 제거), 점 + 상태명 칸, Revision 단위 이후 행의 P 칸 "공통", 상세 패널 410px.
- 글꼴: Inter·Noto Sans KR을 번들(`@fontsource`), IBM Plex Sans KR을 뺐다. 코드·ID는 IBM Plex Mono 그대로.

**구현 메모**
- 공통 블록은 `components/Page.tsx`(`PageHeader`, `StatPanel`, `Panel`, `Notice`), 크기·반응형(850/520px)은 `styles/page.css`의 `reg-*` 클래스다. `Panel`의 필터 행은 antd 글자 크기 12px(`ConfigProvider`).
- 상태 색은 `theme.ts`의 `STATE` 한 곳에 있다. `C`의 키는 그대로 두고 값만 바꿨다(`inc*`는 황색 주의 색으로 쓰인다). `heat*` 키는 없앴다.
- 히트맵 배지 `HeatBadge`(점 + 상태명), 점만 `HeatSquare`. 계획에 적은 다른 화면의 `PageHeader` 적용 대신, 제목 글자만 `TITLE`(24px)로 맞췄다(문서 반영).
- 새 글꼴 패키지 때문에 frontend 컨테이너를 다시 띄워야 한다(`npm ci`).
- 완료 뒤 수정: S1에서 스크롤한 뒤 [System 기준] 탭을 누르면 Project 기준으로 돌아가던 버그(P7부터 있었음). 스크롤 위치를 URL에 쓰는 리스너가 첫 로드 때의 갱신 함수를 붙잡고 있어서, react-router 갱신 함수가 그때의 URL에 `scroll`만 얹어 나중에 바꾼 보기·필터를 지웠다. 리스너가 최신 갱신 함수를 ref로 부르게 고쳤다(`OverviewPage.test.tsx` 재현 테스트).
- 완료 뒤 수정(2026-10-14, 사용자 결정): S1·S6 필터 행의 [초기화]를 뺐다. 탭을 바꾼 직후 누르면 바꾸기 전 보기로 돌아가 P9d S1 E2E가 실패했고, 기본 필터(전체 팀·진행 중)에서 바꿀 항목이 적어 필요하지 않다고 봤다. screens.md·ui-guide.md·implementation-plan.md에 반영.

**남은 일**
- 820px 폭과 S3·S4·S5 화면은 눈으로 확인하지 않았다.
- P3 "a team's alias …" E2E의 한 번 실패는 원인 미조사.
