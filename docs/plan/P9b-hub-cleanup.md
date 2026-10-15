# P9b. 허브 화면 정리

**목표**: S3 Project 허브에서 등록된 System과 추천을 나누고, Project 공통 System과 Revision별 System을 같은 모양의 표로 보여준다(spec.md "Project 허브", screens.md S3). 업무 규칙(상태, 추천 판정)은 바꾸지 않는다. DB 변경이 없으므로 마이그레이션은 추가하지 않는다(P4a처럼 화면 단계).

**Backend**
- `GET /projects/{id}/hub`의 `commonSystems`, `revisionMatrix`, `recommendedOnly` 항목에 `group`(미분류면 `null`)과 `description`(없으면 `null`)을 더한다. 응답 구조와 정렬, 추천 계산은 그대로다. `make gen-api`로 `schema.d.ts`를 다시 만든다.
- 추천 사유(`recommend`)의 `ALARM_DUE`에 `milestoneDate`(알람 판정에 쓴 Milestone 날짜)를 더한다. 엔진의 `Reason`이 날짜를 들고, hub·system-candidates·overview가 같은 `reasons_out`으로 내보낸다. S4의 Revision 병합(`merge`)도 고른 알람의 날짜를 그대로 둔다.

**Frontend**
- 추천 사유 문구(`recommendText.reasonText`): 선행 사유를 "`<선행 이름>`(선행시스템) 등록됨"으로 바꾼다. 여러 선행이면 이름을 `, `로 잇는다. S1 System 기준 보기, S3, S4가 같은 함수를 쓴다. 알람 사유는 S3·S4용 상세 문장 함수(`alarmText(reason, revisionName?)`: `[<Revision> ]<Milestone>(<YY-MM-DD>)까지 등록 필요 · N일 남음/지남/오늘`)를 따로 두고, `reasonText`의 알람 축약형(`알람 ML2 D-N`)은 S1에만 쓴다.
- 허브 표 하나(`HubSystemTable`)를 Project 공통, Revision별, 추천 카드가 같이 쓴다(Group · System 열과 정렬·묶음이 같다).
  - 열: `System Group | System | 상태…`. 공통 표는 "상태" 열 하나, Revision별 표는 Revision마다 열(지금의 열 머리와 메뉴 그대로).
  - System 칸: 이름, 기본·선행 표시, 그 아래 설명 한 줄(줄임, `title`에 전체).
  - Group 칸: 그룹 이름, 없으면 "미분류". 정렬: Group 이름 순(미분류 마지막), 그 안은 System 이름 순. 같은 Group의 연속 행은 Group 칸 하나로 묶는다(`rowSpan`). 정렬·묶음은 순수 함수로 두고 단위 테스트한다.
  - 상태 칸: 등록된 칸은 Registration Status 배지(→ S5). 등록 안 된 칸은 회색 `+ 추가`(→ S4, System·Revision 미리 선택). 추천이어도 추천 표시를 하지 않는다.
  - 공통 표는 등록된 P System만, Revision별 표는 `revisionMatrix`만 쓴다. 공통 칩과 "추천 · 아직 어느 Revision에도 없음" 구역은 없앤다.
  - Revision별 카드 제목 옆은 "등록 N"만, [System 찾기]는 이 표만 거른다. 빈 표 안내 문구는 지금과 같다.
- 추천 System 카드: 공통의 미등록 추천, `revisionMatrix`의 미등록 추천 칸, `recommendedOnly`를 System마다 한 행으로 모은다. 추천이 없으면 카드를 그리지 않는다.
  - 제목 "추천 System · 아직 등록되지 않음 N"(N = 행 수). 열: `System Group | System | 대상 | 추천 사유`. 행 순서는 등록 표와 같다.
  - 대상: "Project 공통" 또는 Revision 이름(Revision 순서)만 쓴 점선 링크 칩. 알람이 도래한 칸은 앞에 `!`와 굵은 주황(곧 등록 필요)·굵은 빨강(기한 지남) 테두리, 툴팁에 그 대상의 사유. 누르면 미리 고른 S4.
  - 추천 사유: 한 줄에 하나. 기본 System·선행 사유는 중복 없이 한 번, 알람 사유는 대상마다 `alarmText`(PR 대상은 Revision 이름을 붙인다).
- S4 추천 카드: 알람 사유 태그를 `alarmText`(Revision 이름 없이)로 바꾼다. 색 테두리는 그대로다.
- 카드 순서: Project 공통 System → Revision별 System → 추천 System.

**테스트 (먼저 쓴다)**
- DB 통합(`test_hub_api.py`): 그룹과 설명이 있는 System, 둘 다 없는 System이 공통·매트릭스·`recommendedOnly`에 `group`·`description`으로 나온다.
- 단위(엔진)·DB 통합(`test_recommendations_api.py`): `ALARM_DUE`에 `milestoneDate`가 실린다. PR은 그 Revision의 날짜, P는 가장 이른 Revision의 날짜이고, S4의 Revision 병합에서도 고른 알람의 날짜가 남는다.
- 단위(Vitest): `reasonText`의 새 선행 문구. `alarmText`(Revision 이름 있음/없음, 남음·지남·오늘). 정렬·묶음 함수(Group 순, 미분류 마지막, 이름 순, `rowSpan`). 추천 행 모으기(공통 + 매트릭스 미등록 칸 + `recommendedOnly`, 같은 System 한 행, 대상 순서, 사유 중복 제거).
- 컴포넌트(`ProjectHubPage.test.tsx`): 두 등록 표가 같은 열 머리를 갖는다. 등록 표에는 추천 칩이 없고, 추천인 미등록 칸도 회색 `+ 추가`다. 추천 카드의 대상 칩은 이름만(알람이면 `!`와 기한 지남 표시) 쓰고, 사유 열에 알람 상세 문장이 대상마다 한 줄로 나오며, 칩 링크가 S4 미리 선택 경로다. S4 추천 카드의 알람 태그가 상세 문장이다(`SystemAddPage.test.tsx`). 추천이 없으면 카드가 없다. 설명이 System 이름 아래에 보인다.
- 기존 테스트 중 공통 칩, 추천 구역 문구, "의 후행" 문구에 기대는 것(`ProjectHubPage`, `RevisionHeaders`, `RecommendChip`, `recommendText`, `OverviewTables`, `SystemAddPage`)은 새 화면에 맞춰 먼저 고친다.

**통합 테스트** (`e2e/p9b`)
- 그룹이 다른 P System 둘(하나는 미분류)과 PR System 셋으로 Project를 만들고, 선행 P System을 등록한다. 허브에서
  - 공통 표에 등록된 P System이 그룹 칸 · 이름 · 설명과 상태 배지로 보이고, 미분류가 마지막이다.
  - 후행 PR System은 Revision별 표에 없고 추천 카드에 "EVT0", "EVT1" 대상 칩과 "`<선행>`(선행시스템) 등록됨"으로 나온다. 칩을 누르면 S4에 System·Revision이 미리 선택된다.
  - 그 System을 EVT0에만 등록하면 Revision별 표에 행이 생기고 EVT1 칸은 회색 `+ 추가`이며, 추천 카드에는 EVT1 대상만 남는다.
  - Alarm Rule(Product Type의 Milestone 기준)이 도래한 PR System은 추천 카드에 `! EVT1` 칩과 "EVT1 `<Milestone>`(`<날짜>`)까지 등록 필요 · N일 남음" 사유로 나오고, S4 추천 카드에도 같은 날짜 문장(Revision 이름 없이)이 나온다.
- 앞 단계 E2E 중 허브 문구에 기대는 것(P7 "추천 · 아직 어느 Revision에도 없음", 공통 칩 링크)은 새 화면에 맞춰 고친다. P0~P9a E2E가 다시 통과한다.
- Playwright로 허브를 캡처해 화면을 확인한다.

---
