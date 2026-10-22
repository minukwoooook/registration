# P9x. S3 남은 일 패널: 추가 필요 중심

**이 단계 세션의 작업 순서** ([P9w](P9w-add-needed-alerts.md)가 `완료`된 뒤 시작한다)
1. 아래 "고칠 설계 문서"대로 설계 문서를 고친다. 단계 등록 때 사용자 확인을 이미 받았다.
2. 아래 "테스트 (먼저 쓴다)"부터 TDD로 구현한다.
3. "통합 확인"을 한다.
4. 결과를 보고하고 사용자 확인을 기다린다.
5. 확인을 받으면 다음을 한다.
   - 커밋하고 `p9x-done` 태그를 단다.
   - [progress.md](../progress.md)에서 P9x를 `완료`로, [P9y](P9y-delete-confirm-count.md)를 `진행 중`으로 바꾼다.

진행 기록: [progress/P9x-hub-remaining-work.md](../progress/P9x-hub-remaining-work.md)

**목표**: 허브(S3)에서 놓치면 안 되는 추가 필요(특히 기한 지남)가 처음부터 보이게 한다. 아래 표와 겹치는 입력 필요 목록은 줄인다. Nielsen 사용성 검토(2026-10-22)의 H1(상태 가시성), H5(오류 예방), H8(미니멀) 문제다.

**근거** (로컬 seed, pm01, `/projects/1` A-Chip, 2026-10-22)
- Bus Config/EVT0은 ML2 기한이 **221일 지남**인데, 남은 일 섹션이 기본으로 접혀 있다([P9t](P9t-s3-hub-cleanup.md)에서 정함). 그래서 빨간 글씨가 보이지 않는다. 매트릭스의 그 칸은 다른 미등록 칸과 같은 회색 `+ 추가`다.
- 입력 필요 목록의 `RTLCIC 필수 2개 남음 [입력하기 ›]`은 바로 아래 Project 공통 표의 주황 버튼 `입력하기 · 필수 2 ›`과 같은 곳(S5)으로 간다. Project당 Revision이 보통 2개라(사용자 확인) 표가 한눈에 보이므로, 목록이 모아 주는 가치가 없다.
- 반면 추가 필요는 표에 나오지 않는 정보다. 매트릭스는 회색 `+ 추가`뿐이고, Project 공통 표에는 등록된 System만 나온다.
- 같은 칸이 알람과 선행 누락을 함께 가지면 지금은 알람 문구만 보이고, 선행이라는 사실은 보이지 않는다(`hubRows.ts`가 `due ? alarmText : reasonText`). A-Chip seed에는 이런 칸이 없으므로 테스트에서 만든다.

**정한 것** (사용자 확인, 2026-10-22)
- 남은 일 패널에서 **입력 필요 줄 목록을 없앤다.** 집계 줄 아래에 한 줄만 둔다.
  - 입력 필요 N>0: `입력 필요 N · 아래 표의 [입력하기] 버튼에서 입력하세요`. 색이 아니라 버튼 글자로 가리킨다([ui/style.md](../ui/style.md) → 3. 색 규칙 "색만으로 구분하지 않는다").
  - 0: `입력이 필요한 System이 없습니다`(지금과 같다).
- **추가 필요 섹션은 늘 펼쳐 둔다.** 접기 토글(`aria-expanded`)을 없앤다. 0개면 섹션을 숨기는 것은 지금과 같다.
- 집계 줄(`입력 필요 N` `추가 필요 M`, 큰 숫자)은 그대로 둔다.
- **알람과 선행 누락이 겹치는 칸은 한 줄에 두 사유를 쓴다.** 알람 문구 뒤에 ` · <후행 이름>의 선행 시스템`을 붙인다. 예: `dv dashboard  EVT1  ML2(26-05-15)까지 추가 필요 · 3일 지남 · Bus Config의 선행 시스템  [추가하기 ›]`(가상의 예). 색과 굵기는 기한을 따른다(지남은 굵은 빨강, 남음은 굵은 주황).
- 완료 선언은 하지 않는다([ui/screens.md](../ui/screens.md) → 전역 레이아웃).
- ADR은 쓰지 않는다.

**고칠 설계 문서** (이 단계 세션의 1번)
- [ui/screens.md](../ui/screens.md) → S3 Project 허브 → 남은 일 패널:
  - "입력 필요 섹션" 항목을 위 한 줄 안내로 바꾼다.
  - "추가 필요 섹션"에 늘 펼침과 겹치는 칸의 예를 더한다.
  - "접기" 항목을 지운다.
- [ui/style.md](../ui/style.md) → 4. 상태 표시 → 허브(S3)의 남은 일 패널 문단:
  - 섹션 제목 설명과 항목 버튼을 고친다. 항목은 추가 필요 줄만 남고 버튼은 외곽선 `추가하기 ›`다.
  - "주황 채움 버튼(입력하기 ›)"을 지운다.
  - 추천 행의 "남은 일 패널의 줄" 설명에 겹치는 칸 규칙을 더한다.
- [spec.md](../spec.md) → 3. Project 허브 → 남은 일 패널:
  - 입력 필요 항목을 한 줄 안내로 바꾼다.
  - 추가 필요의 "한 칸에 알람도 있으면 알람 한 줄만 보인다"를 "알람 문구 뒤에 선행 사유를 붙인 한 줄"로 바꾼다.
  - "섹션은 접을 수 있고, 항목이 8개를 넘으면 접힌 채 시작한다" 문장을 늘 펼침으로 바꾼다. 이 문장은 지금 screens.md의 "기본은 접힘(항목 수와 상관없이)"와도 어긋나 있다.

**범위**: Frontend만 바꾼다(API 변경 없음).
- [`features/projects/hubRows.ts`](../../frontend/src/features/projects/hubRows.ts)
  - `remainingWork`가 입력 필요 목록 대신 개수(`needInputCount`)를 돌려준다. `NeedInput` 타입은 쓰이지 않게 되면 지운다. `inWorkOrder`는 추가 필요 정렬에 계속 쓴다.
  - 추가 필요 줄의 `reason`: `due`와 `pred`가 함께 있으면 `alarmText(due) + " · " + reasonText(pred)`로 잇는다(`components/recommendText.ts` 재사용). `daysLeft`는 알람 값이다.
- [`features/projects/RemainingWork.tsx`](../../frontend/src/features/projects/RemainingWork.tsx)
  - `Section`의 접기 상태와 버튼을 없애고, 제목 문장만 남긴다(13px 600).
  - 입력 필요 블록을 한 줄 안내로 바꾼다. prop은 `needInputCount: number`다.
- [`features/projects/ProjectHubPage.tsx`](../../frontend/src/features/projects/ProjectHubPage.tsx): 호출부를 맞춘다.

**범위 밖**
- S1과 "추가 필요" 정의([P9w](P9w-add-needed-alerts.md)에서 끝남).
- 매트릭스 칸 모양: 회색 `+ 추가`는 그대로 둔다. 허브에 추천 칩을 두지 않는다는 규칙을 유지한다.
- 삭제 확인 창([P9y](P9y-delete-confirm-count.md)).

**코너케이스**
- 입력 필요 0, 추가 필요 0: 집계 줄 `입력 필요 0`과 "입력이 필요한 System이 없습니다"만 보인다.
- 입력 필요 0, 추가 필요 M: 안내 줄 "입력이 필요한 System이 없습니다"와 추가 필요 섹션(펼침)이 보인다.
- 'System 찾기'로 매트릭스를 거르는 중이어도 집계와 안내는 거르지 않은 수다. 안내 문구 "아래 표"는 그대로 맞다.
- 겹치는 칸에서 선행 사유의 후행이 여럿이면 `, `로 잇는다(`reasonText` 그대로).
- P 대상 줄에는 Revision 태그가 없고, PR 대상 줄에는 Revision 태그가 있다([P9v](P9v-missing-predecessor.md) 규칙 그대로).
- 추가 필요가 많은 Project에서는 패널이 길어진다. Revision이 보통 2개이므로 감수한다.

**테스트 (먼저 쓴다)**
- `hubRows.test.ts`:
  - 입력 필요 개수를 돌려준다.
  - 알람과 선행 누락을 함께 가진 칸은 한 줄이고, `reason`은 두 문구를 ` · `로 이은 것이며, `daysLeft`는 알람 값이다.
- `RemainingWork.test.tsx`:
  - 입력 필요 N>0이면 안내 한 줄이 보이고, `<이름> 입력하기` 링크는 없다.
  - 추가 필요 줄과 `추가하기` 링크가 처음부터 보이고, `aria-expanded` 버튼이 없다.
  - 0개일 때 문구는 지금과 같다.
- `ProjectHubPage.test.tsx`: 남은 일을 확인하는 부분이 있으면 맞춘다.
- e2e:
  - `p9b/hub-layout`, `p9q/pr-predecessor`, `p9v/missing-predecessor`에서 섹션을 펼치는 클릭과 입력 필요 줄 확인을 고친다.
  - 새 `e2e/p9x/`: 기한이 지난 선행 칸이 있는 허브를 열면 클릭 없이 두 사유 줄이 보이고, [추가하기 ›]를 누르면 S4로 간다.

**통합 확인**
- `make lint`, `make test-frontend`.
- e2e: 로컬 DB를 초기화하므로, 돌리기 전에 snapshot을 찍을지 사용자에게 묻는다.
- Playwright MCP로 `/projects/1`을 1440/1100/820px에서 본다.
  - 추가 필요 2줄이 처음부터 보인다: Bus Config/EVT0(`… · 221일 지남`, 굵은 빨강), dv dashboard/EVT1(`Bus Config의 선행 시스템`). 겹치는 칸은 e2e `p9x`에서 확인한다.
  - 입력 필요는 한 줄 안내다.
  - 콘솔 오류가 없다.
