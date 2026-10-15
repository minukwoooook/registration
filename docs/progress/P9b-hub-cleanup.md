# P9b. 허브 화면 정리

**결과**: `make lint`, Backend 단위 358 · DB 통합 455, Frontend 408, `make e2e`(P0~P9a 58 + P9b 2 = 60)가 통과했다. E2E 전체 실행에서 P8 "S8 → health-check: two FAILs in a row …"가 한 번 실패했고(S8 상태 체크 탭의 최근 결과가 5초 안에 안 보임), 그 시나리오만, 그리고 P8 전체를 다시 돌리면 통과했다. 원인은 조사하지 않았다. E2E가 로컬 `REG`를 비우므로 실행 전 `make db-snapshot`, 실행 뒤 `make db-load-snapshot`으로 되돌렸다.

**문서와 달라진 점** (사용자 결정, spec·screens·api·implementation-plan에 반영)
- 허브는 등록된 System(Project 공통 표, Revision별 매트릭스)과 추천을 나눈다. 등록 표는 같은 모양(`System Group | System | 상태…`, Group 순·미분류 마지막, 같은 Group은 한 칸, System 아래 설명 한 줄)이고, 등록 안 된 칸은 추천이어도 회색 `+ 추가`다. 추천은 "추천 System · 아직 등록되지 않음" 카드에만 System마다 한 행으로 모은다.
- 추천 카드의 대상 칩은 이름만(알람이면 `!`와 주황/빨강 테두리, 툴팁에 사유) 쓰고, 사유는 한 줄에 하나다. 알람 사유는 "EVT0 ML2(26-03-15)까지 등록 필요 · 212일 지남" 같은 날짜 문장이다(S3·S4). S1 작은 칩은 축약형 `알람 ML2 D-N`을 유지한다.
- 선행 사유 문구를 "POM(선행시스템) 등록됨"으로 바꿨다(S1·S3·S4).
- API: 허브 System 항목에 `group`·`description`, 추천 사유 `ALARM_DUE`에 `milestoneDate`를 더했다.
- DB 변경이 없어 마이그레이션을 추가하지 않았다(P4a처럼 화면 단계).
- spec.md의 "Revision별 System 마지막 열은 [+ Revision 추가]"는 이미 상단 버튼으로 바뀐 뒤라 지웠다.

**구현 메모**
- 허브 표 하나 `features/projects/HubSystemTable.tsx`를 Project 공통, Revision별(`RevisionHeaders`가 열 머리·메뉴·대화상자만 맡음), 추천 카드가 같이 쓴다. 계획의 별도 `HubRecommendCard`는 만들지 않았다.
- 정렬·묶음(`sortByGroup`, `groupSpans`)과 추천 행 모으기(`recommendRows`: 공통 미등록 추천 + 매트릭스 미등록 추천 칸 + `recommendedOnly`, 대상은 Revision 순, 대상별 사유 줄 `Target.reasons`)는 `features/projects/hubRows.ts`의 순수 함수다.
- 알람 문장은 `components/recommendText.ts`의 `alarmText(reason, revisionName?)`(남음/지남/오늘), 축약형은 `reasonText`다. `RecommendChip`은 `label`(접근 이름)을 주면 이름만 보이는 대상 칩이 되고 `tip`이 툴팁이다.
- 엔진 `Reason.milestone_date`는 `today + days_left`로 채운다(`days_left`가 그 Milestone까지 남은 날이라 알람 판정 날짜와 같다). S4 병합(`merge`)은 Reason을 통째로 옮기므로 날짜가 남는다.

**남은 일**
- 위 P8 E2E의 한 번 실패는 원인 미조사. 다시 나오면 S8 상태 체크 탭의 대기 조건을 본다.
