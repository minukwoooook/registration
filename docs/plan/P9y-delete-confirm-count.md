# P9y. 삭제 확인 창에 지워지는 Registration 수

**이 단계 세션의 작업 순서** ([P9x](P9x-hub-remaining-work.md)가 `완료`된 뒤 시작한다)
1. 아래 "고칠 설계 문서"대로 설계 문서를 고친다. 단계 등록 때 사용자 확인을 이미 받았다.
2. 아래 "테스트 (먼저 쓴다)"부터 TDD로 구현한다.
3. "통합 확인"을 한다.
4. 결과를 보고하고 사용자 확인을 기다린다.
5. 확인을 받으면 커밋하고 `p9y-done` 태그를 단 뒤, [progress.md](../progress.md)에서 P9y를 `완료`로 바꾼다.

진행 기록: [progress/P9y-delete-confirm-count.md](../progress/P9y-delete-confirm-count.md)

**목표**: Project나 Revision을 지우기 전에, 함께 지워지는 입력 작업의 양을 알려 실수로 지우는 것을 막는다. Nielsen 사용성 검토(2026-10-22)의 H5(오류 예방) 문제다.

**근거** (2026-10-22)
- Project 삭제 확인 창(`ProjectInfoCard.tsx`의 `confirmDelete`)은 "Revision, 관련 팀, 팀별 과제명도 함께 지워집니다"라고만 한다. [spec.md](../spec.md) → 3. Project 허브의 삭제 규칙에 따라 Registration과 입력값도 함께 지워지는데, 그 사실을 말하지 않는다.
- Revision 삭제 확인 창(`RevisionHeaders.tsx`)은 제목 `<이름>을(를) 삭제할까요?`만 있고 본문이 없다.

**정한 것** (사용자 확인, 2026-10-22)
- 지워질 Registration이 1건 이상이면, 확인 창 본문에 `등록된 System N건과 입력값도 함께 지워지며 되돌릴 수 없습니다`를 더한다. 0건이면 이 문장을 넣지 않는다.
  - Project: 지금 문구 뒤에 이 문장을 붙인다.
  - Revision: 본문으로 이 문장을 쓴다.
- 수는 허브 응답으로 화면에서 센다(새 API 없음). 상태와 상관없이 센다(INCOMPLETE·IN_PROGRESS·DONE·DEACTIVATED). 모두 함께 지워지기 때문이다.
  - Project: `commonSystems`와 `revisionMatrix`의 칸 중 `registrationId != null`인 것.
  - Revision: `revisionMatrix`에서 그 Revision 열의 등록 칸. P(공통) 등록은 Revision을 지워도 남으므로 넣지 않는다.
- 삭제가 막히는 경우(요청자가 지울 수 없는 Registration이 있음)는 지금처럼 서버 오류 메시지로 둔다.
- ADR은 쓰지 않는다.

**고칠 설계 문서** (이 단계 세션의 1번)
- [spec.md](../spec.md) → 3. Project 허브의 "Revision과 Project는 남은 Registration이 모두 … 확인을 받은 뒤 그 Registration들과 함께 지운다" 문장에 "확인 창에는 함께 지워지는 Registration 수를 보여준다"를 더한다.
- [ui/screens.md](../ui/screens.md) → S3 Project 허브:
  - Project 정보 카드의 ⋯ 메뉴 [Project 삭제]에 확인 문구를 적는다.
  - Revision 열 머리 메뉴의 [삭제]에 확인 문구를 적는다.

**범위**: Frontend만 바꾼다.
- [`features/projects/ProjectHubPage.tsx`](../../frontend/src/features/projects/ProjectHubPage.tsx)
  - 허브 데이터로 Project 전체 수와 Revision별 수를 센다.
  - Revision별 수는 'System 찾기'로 **걸러지지 않은** `revisionMatrix`로 센다. 지금 `RevisionHeaders`에 넘기는 `rows`는 걸러진 목록이라, 그대로 세면 검색 중에 수가 줄어든다.
- [`features/projects/ProjectInfoCard.tsx`](../../frontend/src/features/projects/ProjectInfoCard.tsx): `registrationCount: number` prop을 받아 확인 문구에 쓴다.
- [`features/projects/RevisionHeaders.tsx`](../../frontend/src/features/projects/RevisionHeaders.tsx): `registrationCounts: Record<number, number>`(revisionId → 수) prop을 받아 확인 본문에 쓴다.

**범위 밖**: 삭제할 수 없는 경우를 누르기 전에 미리 알리는 것(요청자 권한 판정이 서버에 있다). 백엔드 삭제 규칙.

**코너케이스**
- Registration 0건인 Project나 Revision: 문장이 없다. Project는 지금 문구만, Revision은 제목만 보인다.
- DEACTIVATED·DONE 등록도 센다.
- 'System 찾기'에 검색어가 있어도 Revision 수는 전체다.
- P 등록만 있는 Project의 Revision 삭제: 0건이다.

**테스트 (먼저 쓴다)**
- `ProjectInfoCard.test.tsx`: `registrationCount=3`이면 확인 창에 `등록된 System 3건과 입력값도 함께 지워지며 되돌릴 수 없습니다`가 보이고, 0이면 이 문장이 없다.
- `RevisionHeaders.test.tsx`: 그 Revision의 수가 문장에 나오고, 0이면 문장이 없다.
- `ProjectHubPage.test.tsx`: 'System 찾기'에 검색어를 넣은 뒤 Revision 삭제를 눌러도 전체 수가 나오고, Project 수는 공통과 Revision 등록의 합이다.
- 확인 창 클릭은 `waitFor`로 재시도한다([frontend/CLAUDE.md](../../frontend/CLAUDE.md) → Tests, antd dialog flake).

**통합 확인**
- `make lint`, `make test-frontend`.
- Playwright MCP로 `/projects/1`에서 Project 삭제와 Revision(EVT0, EVT1) 삭제의 확인 창 문구를 본다. **취소만 누른다.** 콘솔 오류가 없는지 본다.
- e2e는 삭제 흐름을 다루는 spec이 문구를 확인하면 맞춘다.
