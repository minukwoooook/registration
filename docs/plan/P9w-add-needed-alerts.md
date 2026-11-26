# P9w. "추가 필요" 정의 통일 · S1 알림 배너 정리

**이 단계 세션의 작업 순서**
1. 아래 "고칠 설계 문서"대로 설계 문서를 고친다. 단계 등록 때 이미 사용자 확인을 받았으므로 바로 고친다.
2. 아래 "테스트 (먼저 쓴다)"부터 TDD로 구현한다.
3. "통합 확인"을 한다.
4. 결과를 보고하고 사용자 확인을 기다린다.
5. 확인을 받으면 다음을 한다.
   - 커밋하고 `p9w-done` 태그를 단다.
   - [progress.md](../progress.md)에서 P9w를 `완료`로, [P9x](P9x-hub-remaining-work.md)를 `진행 중`으로 바꾼다.
   - 열린 항목 「S1 "추가 필요"에 선행 누락을 셀지」를 지운다.

진행 기록: [progress/P9w-add-needed-alerts.md](../progress/P9w-add-needed-alerts.md)

**목표**: "추가 필요"를 S1과 S3에서 같은 뜻으로 맞춘다. S1 알림 배너는 표가 보여 주지 못하는 정보(기한, 선행 누락)만 남긴다. Nielsen 사용성 검토(2026-10-22)의 H4(일관성), H8(미니멀), H2(현실 언어) 문제다.

**근거** (로컬 seed, pm01, 2026-10-22)
- 같은 Project A-Chip의 추가 필요가 S1 표와 요약에서는 **1**, S3 남은 일에서는 **2**다. S1은 알람 건만 세고, S3는 선행 누락(EVT1에 Bus Config가 등록되어 있는데 그 선행 dv dashboard가 없다)도 센다([P9v](P9v-missing-predecessor.md)에서 남긴 열린 항목).
- S1 알림 배너 머리의 `입력 필요 4` `추가 필요 1`은 바로 위 요약 패널과 같은 수다. 요약은 검색·그룹·상태 필터를 따르고 배너는 팀 필터만 따르므로, 필터를 걸면 두 수가 어긋난다.
- 배너 칩에 텍스트 기호 `◐` `!`가 있다([ui/style.md](../ui/style.md) → 6. 컴포넌트 → 아이콘: "텍스트 기호를 섞지 않는다"). 기한 없는 입력 필요 칩은 표의 입력 필요 열과 S3가 이미 보여 준다.

**정한 것** (사용자 확인, 2026-10-22)
- S1의 "추가 필요"(요약 패널, Project 기준 표 열, System 기준 보기 요약) = 알람이 도래한 미등록 칸(기한 지남 포함) + 선행 누락 칸(`PREDECESSOR_OF_REGISTERED`). 한 칸에 둘 다 있으면 1로 센다. S3 남은 일의 추가 필요와 같은 집합이다.
- S1 알림 배너:
  - 칩은 두 묶음이다.
    1. 기한이 있는 건: 알람이 도래한 추가 필요(`DUE_SOON`)와 알람이 도래한 입력 필요(`INCOMPLETE` + `daysLeft`). 둘을 섞어 D-값 오름차순(기한 지남부터)으로 둔다.
    2. 선행 누락(`MISSING_PREDECESSOR`). 기한이 없으므로 1번 뒤에 label 순서로 둔다.
  - 기한 없는 입력 필요 칩은 넣지 않는다.
  - 알람과 선행 누락이 겹치는 칸은 `DUE_SOON` 칩 하나만 낸다.
  - 머리의 입력 필요·추가 필요 건수와 `|` 구분선을 없앤다. 수는 요약 패널 한 곳에만 둔다.
  - 칩의 텍스트 기호 `◐` `!`를 없앤다. 대신할 아이콘은 넣지 않는다(칩의 채움·테두리와 글자로 구분된다).
  - 기한 문구는 지금처럼 `D-N`·`D+N`을 쓴다([spec.md](../spec.md) → 3. Project 허브 → 추천 사유 문구의 축약형).
  - 선행 누락 칩: `<label> · <후행 이름>의 선행 시스템`이다. 예: `A-Chip/EVT1 · dv dashboard · Bus Config의 선행 시스템`. 모양은 추가 필요와 같은 주황 테두리이고, 누르면 System(과 Revision)을 미리 고른 S4로 간다.
- API의 `counts.dueSoon`을 `counts.addNeeded`로 이름을 바꾼다(Backend `due_soon` → `add_needed`). 선행 누락에는 기한이 없어 "dueSoon"이 뜻과 맞지 않는다. 아직 이관 전이고 이 API를 쓰는 곳은 S1 화면뿐이라 지금 바꾼다(사용자 결정, 2026-10-22). S1 정렬 키(`?sort=`)도 `addNeeded`가 되고, 옛 `?sort=dueSoon` URL은 정렬 없음으로 열린다.
- ADR은 쓰지 않는다(되돌리기 쉬운 결정).

**고칠 설계 문서** (이 단계 세션의 1번)
- [spec.md](../spec.md)
  - 2. 등록 현황 페이지:
    - "추가 필요는 알람이 도래한 … 선행 누락은 이 화면에서 세지 않는다" 문장을 위 정의로 바꾼다. 기본 System만 있는 추천은 여전히 세지 않는다.
    - "상단의 알림 줄" 문장을 위 배너 규칙으로 바꾼다.
  - 3. Project 허브의 남은 일 패널 → 추가 필요: 선행 줄 설명의 "등록 현황(S1)의 추가 필요에는 세지 않는다(S1은 알람 건만)"를 지운다.
  - 6. Milestone 알람의 "화면 표시" 문장: INCOMPLETE 칩은 알람이 도래한 건만 배너에 나온다고 맞춘다.
  - 비즈니스 규칙 → 추천 (Recommendation)의 마지막 문단: "등록 현황에는 … 추가 필요(알람이 도래한 추천)만 센다. 3번의 추천은 … 등록 현황의 추가 필요에는 세지 않는다"를 새 정의로 바꾼다.
- [ui/screens.md](../ui/screens.md) S1: "알림 배너" 줄을 위 규칙으로 바꾼다.
- [ui/style.md](../ui/style.md) 4. 상태 표시 → 추천 행: S1 작은 칩에 선행 누락 칩(주황 테두리, `…의 선행 시스템`)을 더한다.
- [api.md](../api.md) `GET /overview`:
  - 알림 예시와 설명에 `kind: "MISSING_PREDECESSOR"`(`successors`: 후행 이름 목록, `daysLeft: null`, `target.screen: "S4"`)를 더한다.
  - `INCOMPLETE`는 알람이 도래한 건만 온다고 적는다. 정렬 순서도 적는다.
  - `dueSoon`을 `addNeeded`로 바꾸고 뜻을 "추가 필요(알람 + 선행 누락)"로 적는다.

**범위**
1. Backend [`app/services/overview.py`](../../backend/app/services/overview.py), `app/models/overview.py`
   - 판정 함수 `_needs_add(reasons, left)`를 둔다: `left is not None or any(r.kind == "PREDECESSOR_OF_REGISTERED" for r in reasons)`. 추천 엔진(`app/engine/recommend.py`의 `add()`)에서 `left`는 `ALARM_DUE`일 때만 값이 있으므로, 이 식은 "알람 또는 선행 누락"과 같다.
   - `ProjectCounts`·`SystemCounts`의 `due_soon`을 `add_needed`로 바꾼다.
   - `_project_row`: 지금은 `recs`에 `left`만 모아 `due_soon`을 센다. `(reasons, left)`를 모아 `_needs_add`로 센다.
   - `_system_rows`: `add_needed`를 Chip의 `recommend`(ReasonOut 목록)와 `days_left`로 같은 판정을 해서 센다.
   - `_alerts`:
     - 미등록 칸 중 `left`가 있으면 `DUE_SOON`, `left`가 없고 선행 사유가 있으면 `MISSING_PREDECESSOR`(`successors` 채움)다.
     - INCOMPLETE는 `days_left`가 있을 때만 넣는다.
     - 정렬은 기한이 있는 알림을 `(days_left, label)`로 정렬한 뒤, 선행 누락을 `label` 순서로 이어 붙인다.
   - `Alert` 모델에 `successors: list[str] = []`를 더하고 kind 주석을 고친다. `make gen-api`를 실행한다.
2. Frontend `features/overview/AlertBar.tsx`(P9zzb에서 삭제, [ADR-0038](../adr/0038-s1-row-remaining-work.md))
   - 머리 건수 블록과 `|` 구분선, 칩의 `<i aria-hidden>` 기호를 지운다.
   - `text()`에 `MISSING_PREDECESSOR` 분기를 더한다(`<label> · <successors 이은 것>의 선행 시스템`). `components/recommendText.ts` `reasonText`의 형식과 같게 쓴다.
   - 선행 누락 칩의 모양은 기존 `DUE`(주황 테두리)다. `target()`은 INCOMPLETE가 아니면 S4로 가므로 그대로 쓴다.
   - `api/types.ts`에 별칭이 있으면 맞춘다.
   - `dueSoon` → `addNeeded`: `overviewStats.ts`, `OverviewTables.tsx`(`SortKey`, 열, 막대), `OverviewPage.tsx`(`SORT_KEYS`, 요약).

**범위 밖**
- S3 남은 일 패널의 모양([P9x](P9x-hub-remaining-work.md)).
- 삭제 확인 창([P9y](P9y-delete-confirm-count.md)).
- S1 System 기준 보기의 알람 없는 추천 칩과 System Group 필터 기준(P9e 열린 항목. 그대로 둔다).
- `counts.recommended` 정리(P9e 열린 항목).
- 알람 메일.

**코너케이스** (2026-10-22 코드로 확인)

| 상황 | S1 추가 필요 수 | S1 배너 칩 | S3 추가 필요 |
|---|---|---|---|
| 선행 누락 + 알람 | 1 | `DUE_SOON` 1개 | 1줄 |
| 선행 누락만 | 1 (새로 셈) | `MISSING_PREDECESSOR` 1개 | 1줄 |
| 알람만 | 1 | `DUE_SOON` | 1줄 |
| 기본 System 추천만 | 0 | 없음 | 없음 |
| 기본 System + 선행 누락 | 1 | 선행 누락 칩 | 1줄 |
| P 선행 ← 여러 Revision의 PR 후행 | Project 단위 1 | 칩 1개 (label에 Revision 없음) | 1줄 |
| PR 선행 ← P 후행 | Revision마다 1 | Revision마다 | Revision마다. Revision 0개면 모두 0 |
| 후행이 DONE/DEACTIVATED, 선행이 등록할 수 없음 | 0 | 없음 | 없음 (엔진에서 제외) |
| CLOSED Project | 0 (엔진이 빈 결과) | 없음 (배너는 진행 중만) | 없음 |
| INCOMPLETE, 알람 없음 | 입력 필요에 셈 | **없음 (새로 빠짐)** | 입력 필요 |
| INCOMPLETE, 알람 도래 | 입력 필요에 셈 | 입력 필요 칩 + D-N | 입력 필요 |

- 요약의 추가 필요 수와 배너의 추가 필요 칩 수는 필터가 없을 때만 같다(필터 적용 범위가 다르다, 지금 규칙 그대로).
- System Group 필터를 걸면 그 그룹 System의 칸만 센다. 선행이 다른 그룹이면 빠진다. 이는 의도된 차이이고 "<그룹> 그룹 System 기준" 표시가 알린다.
- System 기준 보기의 합계와 Project 기준 보기의 합계는 같은 칸 집합을 세므로 같다.

**테스트 (먼저 쓴다)**
- `backend/tests/db/test_overview_api.py`:
  1. 선행 누락만 있는 칸이 Project 행과 System 행의 `counts.addNeeded`에 1로 잡힌다.
  2. 알람과 선행 누락이 함께 있는 칸은 count 1이고, 알림은 `DUE_SOON` 하나다.
  3. 선행 누락만 있는 칸은 `MISSING_PREDECESSOR` 알림이 된다(`successors`, `target.screen=S4`).
  4. 알람 없는 INCOMPLETE는 알림에 없고, 알람이 도래한 INCOMPLETE는 있다.
  5. 정렬: 기한이 있는 알림이 D-값 오름차순으로 먼저 오고, 그다음 선행 누락이 label 순서로 온다.
- `frontend/src/features/overview/AlertBar.test.tsx`:
  - 머리 건수와 `|`가 없다.
  - 칩에 `◐`·`!`가 없다.
  - 선행 누락 칩의 문구와 S4 링크가 맞다.
  - 알림이 0개면 "처리할 알림이 없습니다"가 보인다.
- 기대값이 바뀔 수 있는 기존 테스트: `test_pr_predecessor_api.py`, `OverviewPage.test.tsx`, `overviewStats.test.ts`. 새 정의에 맞춰 고치고, 바뀐 이유를 진행 기록에 적는다.
- e2e: `p9a/system-group`, `p9e/ux-clarity`, `p9v/missing-predecessor`에서 S1 수와 배너를 확인하는 부분을 고친다. 새 시나리오 `e2e/p9w/`를 둔다: 선행 누락이 있는 Project에서 S1 추가 필요 수가 S3 집계와 같고, 배너의 선행 누락 칩을 누르면 S4에 그 System이 선택되어 있다.

**통합 확인**
- `make lint`, `make test-unit`, `make test-db`, `make test-frontend`.
- e2e: 로컬 DB를 초기화하므로, 돌리기 전에 snapshot을 찍을지 사용자에게 묻는다.
- Playwright MCP로 S1 두 보기를 1440/1100/820px에서 본다.
  - A-Chip의 추가 필요가 2다.
  - 배너 맨 앞이 `A-Chip/EVT0 · Bus Config D+221`이다.
  - 선행 누락 칩이 뒤에 있다.
  - 기한 없는 입력 필요 칩이 없다.
  - 콘솔 오류가 없다.
