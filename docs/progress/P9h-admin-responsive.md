# P9h. S7·S8 반응형 정리

계획은 [plan/P9h-admin-responsive.md](../plan/P9h-admin-responsive.md).

**상태**: 완료(2026-10-16, 사용자 확인, `p9h-done`). 백엔드·DB 변경이 없어 E2E는 실행하지 않았다.

**문서와 달라진 점** (문서는 이미 고쳤다)
- S8 입력 정의 3단 순서: 트리 | 미리보기 | 속성 → **트리 | 속성 | 미리보기**([screens.md](../ui/screens.md) S8). 선택은 트리에서만 하므로 자주 오가는 두 칸을 붙였다.
- [style.md](../ui/style.md) §7: 1199px 이하 입력 정의 2단(위 트리 | 속성, 아래 미리보기), 850px 이하 한 열·선후행/상태 체크 오른쪽 카드 아래로. 배지·태그·카드 제목·Segmented는 줄바꿈하지 않고 줄 전체가 내려간다. S7 표는 패널 안 가로 스크롤.

**한 일**
- 테스트 먼저: 편집기 칸 순서(`InputsTab`), 트리 라벨·Key의 `title`(`DefinitionTree`), S7 표 `max-content` 폭(`SystemListPage`), 카드 머리 줄 `reg-card-head`·제목 `reg-nowrap`(`DepsTab`, `HealthTab`), S8·ADMIN 제목 줄 줄바꿈(`SystemEditPage`, `AdminLayout`).
- `page.css`에 `reg-def-editor`(3단 → 2단 → 1단), `reg-side-layout`(본문 + 고정 폭 오른쪽 카드, 850px 이하 한 열), `reg-card-head`, `reg-nowrap`.
- 트리 노드는 한 줄: 라벨·Key는 `…`로 줄고(Key가 먼저 준다), 태그·버튼은 줄지 않는다.
- S7 표 `scroll.x = max-content`, 배지 `nowrap`. ADMIN 제목 줄(`AdminLayout`)과 S8 제목 줄이 좁으면 통째로 내려간다(390px에서 "System 관리", System 이름이 한 글자씩 쪼개지던 문제).
- 결과: Vitest 76파일 498개 통과, `make lint` 통과. Playwright MCP로 1440 / 1100 / 820 / 390px에서 S7, S8 입력 정의·선후행·상태 체크 확인. 페이지 가로 스크롤 없음, 콘솔 오류 없음.

**남은 일**
- S9(의존 그래프)·S10·S11은 같은 ADMIN 제목 줄을 쓰지만 본문은 확인하지 않았다. S4 반응형 문제는 열린 항목 그대로다.
