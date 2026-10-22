# P9y. 삭제 확인 창에 지워지는 Registration 수

계획: [plan/P9y-delete-confirm-count.md](../plan/P9y-delete-confirm-count.md)

## 한 일

- 2026-10-22: S1·S3 Nielsen 사용성 검토 후 사용자와 범위를 정하고, P9w·P9x·P9y 세 단계로 나누어 계획 파일을 쓰고 단계를 등록했다(설계 문서와 코드는 아직 고치지 않음).

- 2026-10-23: 설계 문서 수정 — spec.md 3. Project 허브 삭제 규칙(확인 창에 함께 지워지는 Registration 수, 상태 무관, Revision 삭제에는 P 등록 제외), ui/screens.md S3 Project 정보 카드 [Project 삭제]와 Revision 열 머리 [삭제]의 확인 문구.
- 2026-10-23: Frontend(TDD) — `hubRows.removesRegistrations(n)`(문장, 0이면 빈 문자열). `ProjectInfoCard`는 `registrationCount` prop을 받아 기존 문구 뒤에 붙이고, `RevisionHeaders`는 `registrationCounts`(revisionId → 수) prop을 받아 확인 본문으로 쓴다. `ProjectHubPage`는 걸러지지 않은 `revisionMatrix`로 Revision별 수를, 공통 등록 수를 더해 Project 수를 센다.
- 새 테스트: `hubRows.test.ts`(문장), `ProjectInfoCard.test.tsx`(3건 문장, 0건 문장 없음), `RevisionHeaders.test.tsx`(그 Revision 수, 0건이면 제목만), `ProjectHubPage.test.tsx`(검색어 "Perf"로 걸러도 EVT1은 2건, Project는 공통 1 + EVT1 2 = 3건). e2e에는 확인 문구를 보는 spec이 없어 바꾸지 않았다.
- 통합 확인: `make lint` 통과, `make test-frontend` 79파일 600개 통과. Playwright MCP(로컬 snapshot 데이터, pm01, `/projects/1`): Project 삭제 "… 등록된 System 6건과 …"(허브 API로 센 공통 4 + EVT0 1 + EVT1 1과 같음), EVT0·EVT1 각 1건. 모두 취소만 눌렀다. 820px에서도 창 안에 들어간다. 콘솔 오류는 antd의 `Modal` 정적 함수 경고 1건(P9y 전부터 `Modal.confirm`을 쓰던 곳)뿐이다.

- 2026-10-23: 사용자 요청으로 추가 — 확인 창에서 한글이 단어 중간에서 줄바뀌던 것을 앱 전체에서 고쳤다. ui/style.md 2절에 규칙을 적고 `styles/global.css`의 `body`에 `word-break: keep-all`, `overflow-wrap: break-word`. Playwright MCP 1100/820px로 S1, S3, S4, S5, 상태 체크, Project 추가, ADMIN System 목록·편집·입력 정의·기준 정보·기본 구성·의존 그래프를 보고 가로 넘침이 없음을 확인했다.

## 문서와 달라진 점

없음.

## 남은 일

없음. 2026-10-23 사용자 확인 후 커밋하고 `p9y-done` 태그를 달았다.
