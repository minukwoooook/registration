# P9i. S4 820px 정리

계획은 [plan/P9i-s4-responsive.md](../plan/P9i-s4-responsive.md).

**상태**: 완료(2026-10-16, 사용자 확인, `p9i-done`). 백엔드·DB 변경이 없어 E2E는 실행하지 않았다.

**문서와 달라진 점**: 없음. [style.md](../ui/style.md) §7(P9h)의 규칙 안에서 고쳤다. 휴대폰(390px)은 쓰지 않는다는 사용자 결정을 계획에 적었다.

**한 일**
- 테스트 먼저: `SystemAddPage.test.tsx`에서 표가 `max-content` 폭이고, 제목 줄과 "전체 System" 줄이 `reg-card-head`다.
- 표 `scroll.x = max-content`. 설명 열만 폭 220px 안에서 줄바꿈한다. 등록 단위 태그는 `nowrap`이다.
- 제목 줄과 "전체 System" 줄은 좁으면 줄 단위로 내려간다(`reg-card-head`).
- 결과: Vitest 76파일 499개 통과, `make lint` 통과. Playwright MCP로 1440 / 1100 / 820px 확인. 820px에서는 표(655px)가 칸(444px) 안에서 가로 스크롤되고, 1100px 이상에서는 스크롤 없이 다 들어간다. 페이지 가로 스크롤 없음, 콘솔 오류 없음.

**남은 일**
- 820px에서는 "등록 단위"와 "등록"(이미 등록한 상태) 열이 처음에 가려져 있어 스크롤해야 보인다. 불편하다는 피드백이 오면 열 순서를 앞으로 옮기는 방안을 검토한다.
