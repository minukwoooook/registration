# P9zb. 남은 일 패널 구분

계획: [plan/P9zb-remaining-work-sections.md](../plan/P9zb-remaining-work-sections.md)

## 한 일

- 2026-10-23: 사용자 요청으로 단계를 등록하고 계획 파일을 썼다. screens.md(S3 남은 일 패널)와 style.md(상태 표시)를 고쳤다.
- 2026-10-23: TDD — `RemainingWork.test.tsx`에 섹션 group(`입력 필요`/`추가 필요`, 숫자 없는 라벨 + 설명), 구분선, 왼쪽 세로선 목록 기대를 넣어 실패를 확인한 뒤 `RemainingWork`를 고쳤다. `ProjectHubPage.test.tsx`와 e2e `p9e/ux-clarity`, `p9x/hub-remaining-work`의 옛 문구 기대를 새 group 기대로 바꿨다.
- 통합 확인: `make lint` 통과. `make test-frontend` 599 통과 · 2 실패(`HealthTab`, `InputsTab`: 이번 변경과 무관한 S8 파일, 따로 돌리면 28 통과 — 전체 실행 부하 flake). Playwright MCP(로컬 데이터, Project 1)로 1440 / 1100 / 820px에서 두 섹션이 구분선으로 나뉘고 추가 필요 줄이 세로선 아래 묶여 보이며 콘솔 오류 없음. 바뀐 e2e 두 파일은 아직 돌리지 않았다(로컬 DB 초기화).

## 문서와 달라진 점

없음.

## 남은 일

없음. 2026-10-23 사용자 확인 후 progress.md에서 P9zb를 완료로 바꾸고 커밋하고 `p9zb-done` 태그를 달았다. 바뀐 e2e 두 파일(`p9e/ux-clarity`, `p9x/hub-remaining-work`)은 사용자 판단(간단한 수정)으로 돌리지 않았다. 다음 e2e 전체 실행 때 확인한다.
