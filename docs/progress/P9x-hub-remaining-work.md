# P9x. S3 남은 일 패널: 추가 필요 중심

계획: [plan/P9x-hub-remaining-work.md](../plan/P9x-hub-remaining-work.md)

## 한 일

- 2026-10-22: S1·S3 Nielsen 사용성 검토 후 사용자와 범위를 정하고, P9w·P9x·P9y 세 단계로 나누어 계획 파일을 쓰고 단계를 등록했다(설계 문서와 코드는 아직 고치지 않음).
- 2026-10-22: 설계 문서 수정 — ui/screens.md S3 남은 일 패널(입력 필요 안내 한 줄, 추가 필요 늘 펼침과 겹치는 칸, 접기 항목 삭제, 표의 입력하기 버튼 설명), ui/style.md(남은 일 패널 문단, 추천 행의 겹치는 칸), spec.md 3. Project 허브 남은 일 패널(입력 필요 안내, 겹치는 칸 한 줄, 늘 펼침).
- 2026-10-22: Frontend(TDD) — `hubRows.remainingWork`가 `needInputCount`와 `needAdd`를 돌려주고(`NeedInput` 타입 삭제), 알람과 선행 누락이 함께인 칸의 `reason`을 ` · `로 잇는다. `RemainingWork`는 접기(`Section`)를 없애고 입력 필요를 안내 한 줄로, 추가 필요를 늘 펼친 제목 + 줄로 그린다. `ProjectHubPage` 호출부.
- 기존 테스트에서 바뀐 것: `RemainingWork.test.tsx`(입력 필요 목록·접기 테스트를 안내 줄·늘 펼침 테스트로), `hubRows.test.ts`(입력 필요 목록 → 개수, 겹치는 칸 두 사유), `ProjectHubPage.test.tsx`(펼치기 클릭 제거, 입력 필요 안내 확인). e2e `p9e/ux-clarity`(접기 확인 삭제, 입력하기는 표의 버튼으로), `p9b`·`p9q`·`p9v`(펼치기 클릭 제거).
- 새 e2e `p9x/hub-remaining-work.spec.ts`: 기한이 지난 선행 누락 칸이 클릭 없이 두 사유 한 줄(굵은 빨강)로 보이고 [추가하기 ›]가 S4로 간다.
- 통합 확인: `make lint` 통과. Playwright MCP(로컬 snapshot 데이터, pm01, `/projects/1`) 1440/1100/820px: 입력 필요 안내 한 줄, 추가 필요 2줄이 처음부터 보임 — Bus Config/EVT0 `ML2(26-03-15)까지 추가 필요 · 221일 지남 · Jira Dashboard의 선행 시스템`(굵은 빨강, snapshot 데이터에 겹치는 칸이 실제로 있음), dv dashboard/EVT1 `Bus Config의 선행 시스템`(주황 일반). 콘솔 오류 없음.

## 문서와 달라진 점

없음.

## 남은 일

1. `make test-frontend` 전체 결과 확인.
2. e2e 실행(로컬 DB 초기화, 사용자 확인 후).
3. 보고하고 사용자 확인 → 커밋, `p9x-done` 태그, progress.md 갱신(계획 파일 5번).
