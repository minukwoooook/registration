# P9v. 선행 누락 추천 확장

**목표**: 후행이 등록되어 있는데 선행이 없으면 네 쌍(P→P, PR→PR, P→PR, PR→P) 모두 선행을 추천해, S4 모달에서 해제한 선행을 놓치지 않게 한다(사용자 요청, 2026-10-22, [README 미결 사항](../README.md#미결-사항) "해제한 선행의 사후 안내"). 지금은 PR→P만 다룬다(`PREDECESSOR_OF_REGISTERED`). 등록된 System의 후행 추천(추천 3번 `SUCCESSOR_OF_REGISTERED`)은 없앤다. DB 변경은 없다.

**정한 것** (사용자 확인, 2026-10-22)
- 추천 4번(`PREDECESSOR_OF_REGISTERED`)의 판정을 네 쌍으로 넓힌다.

  | 쌍 | 선행을 추천하는 칸 | 판정 |
  |---|---|---|
  | P → P | Project 공통 | 후행 P가 등록되어 있다 |
  | PR → PR | 그 Revision | 같은 Revision에 후행이 있다 |
  | P → PR | Project 공통 | 후행 PR이 어느 Revision에든 있다 |
  | PR → P | Revision마다 | 지금과 같다 |

- 근거가 되는 후행은 DONE·DEACTIVATED가 아니어야 하고 Project가 마감되지 않아야 한다(네 쌍 공통, 지금 PR→P 규칙). 선행이 DEACTIVATED면 등록된 것으로 보고, 등록할 수 없는 선행(발행된 버전 없음, 사용 중지)은 추천하지 않는다.
- 바로 앞 선행만 추천한다. A → B → C에서 C만 등록되어 있으면 B만 추천하고, B를 추가하면 A가 추천된다.
- 추천 3번(`SUCCESSOR_OF_REGISTERED`, `<선행 이름>(선행시스템) 등록됨`)을 없앤다. 선행을 먼저 등록해도 후행은 기본 System이나 알람일 때만 추천된다.
- 사유 문구는 지금 그대로 `<후행 이름>의 선행 시스템`(여러 후행이면 `, `로 잇는다)이다.
- 허브(S3) 남은 일 "추가 필요" 줄에서 대상 `Project 공통`을 빼고 Revision 이름만 남긴다. 선행 줄과 알람 줄 모두 해당한다. 구분자는 지금처럼 간격이다.
  - P: `ABC  Perf의 선행 시스템  [추가하기 ›]`, `ABC  ML2(26-03-15)까지 추가 필요 · 14일 남음  [추가하기 ›]`
  - PR: `POM · EVT2  Portal의 선행 시스템  [추가하기 ›]`(Revision마다 한 줄, [추가하기 ›]는 그 Revision을 미리 고른 S4)
- 한 칸에 알람과 선행 누락이 함께 있으면 알람 한 줄만 보인다(지금과 같다).
- ADR은 쓰지 않는다(되돌리기 쉬운 결정).

**범위**
1. Backend `app/engine/recommend.py`: 추천 3번을 지우고 추천 4번을 네 쌍으로 넓힌다. `Reason.predecessors`와 API의 `predecessors` 필드를 지운다(`make gen-api`).
2. Frontend: `recommendText.ts`의 3번 문구를 지운다. `hubRows.ts`가 P 대상을 `null`로 두고, 남은 일 패널(`RemainingWork.tsx`)은 대상이 없으면 이름 뒤에 아무것도 붙이지 않는다.
3. 문서: `spec.md`(추천 3·4번, 추천 사유 문구, 'PR 선행 → P 후행'의 추천 3번 문장, 허브 추가 필요 줄), `ui/screens.md` S3 추가 필요 섹션과 S4 추천 카드, `ui/style.md` 4절 추천 문구, `api.md`(예시와 `recommend` 설명), README 미결 사항 항목 삭제, `progress.md` 열린 항목에 S1 관련 추가.

**범위 밖**: S5(선행 배지, PR→P 미등록 Revision 안내 줄, Link 바로 가기는 그대로), S1 등록 현황의 "추가 필요" 수(알람 건만 센다. 셀지는 열린 항목), Milestone 알람 메일의 선행 줄(PR→P만 그대로), 백엔드 응답의 `counts.recommended`(P9e 열린 항목). S1 System 기준 보기의 Project 칩과 System Group 필터("추천되는 Project")는 같은 추천 엔진을 쓰므로 이 변경을 따라 바뀐다(선행 누락 칩이 늘고 "선행시스템 등록됨" 칩은 없어진다). 따로 고치지 않고 열린 항목 「S1 추천 칩을 알람만 남길지」와 함께 정한다(사용자 결정, 2026-10-22).

**테스트 (먼저 쓴다)**
- `tests/unit/test_recommend.py`: 쌍마다 추천 칸(P→P 공통, PR→PR 같은 Revision만, P→PR 어느 Revision에든 후행이 있으면 공통, PR→P Revision마다), 후행 DONE·DEACTIVATED·Project 마감이면 없음, 선행 DEACTIVATED면 없음, 등록할 수 없는 선행이면 없음, 바로 앞 선행만, 여러 후행이면 이름 목록, 선행만 등록되어 있으면 후행 추천 없음(3번 삭제).
- `tests/db/test_recommendations_api.py`, `test_pr_predecessor_api.py`: 허브 응답의 `recommend`에 새 쌍이 나오고 `SUCCESSOR_OF_REGISTERED`가 없다.
- Vitest: `hubRows.test.ts`(P 대상 없음, PR은 Revision 이름, 알람 우선), `RemainingWork`/`ProjectHubPage.test.tsx`(줄 형식), `recommendText.test.ts`, `RecommendChip.test.tsx`, `SystemAddPage.test.tsx`(S4 추천 카드에 선행 누락 사유, 후행 추천 없음).
- e2e: `e2e/p9q/pr-predecessor.spec.ts`의 허브 줄 확인을 새 형식으로, 새 시나리오 하나(S4 모달에서 P→P 선행을 해제하고 저장 → 허브 "추가 필요"에 `<선행>  <후행>의 선행 시스템` → [추가하기 ›] → S4에 그 System이 선택됨).

**통합 확인**: `make lint`, `make test-unit`, `make test-db`, 프론트 테스트, e2e(로컬 DB를 초기화하므로 snapshot 후), Playwright MCP로 허브 남은 일과 S4 추천 카드(1440/1100/820px).
