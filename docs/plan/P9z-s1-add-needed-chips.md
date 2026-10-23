# P9z. S1 칩을 추가 필요 기준으로

**이 단계 세션의 작업 순서** ([P9y](P9y-delete-confirm-count.md)가 `완료`된 뒤 시작한다)
1. 아래 "고칠 설계 문서"대로 설계 문서를 고친다. 단계 등록 때 사용자 확인을 이미 받았다.
2. 아래 "테스트 (먼저 쓴다)"부터 TDD로 구현한다(Backend → `make gen-api` → Frontend).
3. "통합 확인"을 한다.
4. 결과를 보고하고 사용자 확인을 기다린다.
5. 확인을 받으면 커밋하고 `p9z-done` 태그를 단 뒤, [progress.md](../progress.md)에서 P9z를 `완료`로 바꾸고 열린 항목의 S1 세 항목(P9e 두 개, P9v 한 개)을 지운다.

진행 기록: [progress/P9z-s1-add-needed-chips.md](../progress/P9z-s1-add-needed-chips.md)

**목표**: S1(등록 현황)에서 등록 안 된 칸을 보여주는 기준을 [P9w](P9w-add-needed-alerts.md)의 "추가 필요"(알람 도래 또는 선행 누락)와 같게 한다. 지금은 숫자(요약 패널, 행의 추가 필요)는 추가 필요만 세는데, 칩은 추천된 칸이면 사유와 상관없이 그려서 칩 수와 숫자가 어긋날 수 있다.

**근거** (2026-10-23)
- `services/overview.py`의 `_Project.cell()`은 추천된 칸(`recs`에 있는 칸)을 모두 칩으로 만든다. 그래서 "기본 System"만인 칸(`DEFAULT_SYSTEM`, 추가 필요 아님)도 S1 System 기준 보기와 System 필터 열에 파란 점선 칩으로 나온다. 요약 칸과 요약 패널은 이것을 세지 않는다.
- `RecommendChip`은 모양을 `daysLeft`만 보고 정한다. 그래서 선행 누락 칸(추가 필요)이 기본 System과 같은 파란 점선 칩이다. 허브 남은 일 줄과 S1 알림 배너는 선행 누락을 주황으로 보여준다.
- System Group 필터와 System 필터는 "등록되었거나 추천되는 Project"를 남긴다(`p.cells(...)`가 비어 있지 않은 Project). 기본 System만인 칸 때문에 남는 Project가 있다.
- `counts.recommended`(Project 행, System 행)는 P9e 이후 화면이 쓰지 않는다.
- 로컬 snapshot 데이터에서는 등록 안 된 칩 4개가 모두 추가 필요라 차이가 보이지 않는다(`recommended == addNeeded`). 차이는 기본 System이 지정된 Product Type의 Project에서 생긴다.

**정한 것** (사용자 확인, 2026-10-23. System 필터 열 포함과 점선 칩 삭제도 확인)
- S1에서 등록 안 된 칸은 추가 필요(알람 도래 또는 선행 누락)일 때만 칩으로 보인다. 기본 System만인 칸은 S1에 나오지 않는다(S4 [추천]에서 본다).
  - System 기준 보기의 칩.
  - Project 기준 보기의 System 필터 열(`systemColumn`)의 칸. 같은 칩 컴포넌트(`CellChip`)이고 같은 규칙이다.
- 선행 누락 칩(알람 없음)은 파란 점선 대신 주황 테두리, 일반 굵기, 문구 "`<label>` `<후행 이름>`의 선행 시스템"이다. 알람 칩(굵은 주황, 지나면 굵은 빨강)은 그대로이고, 알람과 선행 누락이 함께인 칸은 알람 칩이다.
- System Group 필터와 System 필터가 남기는 Project는 "그 System이 등록되었거나 추가 필요인 Project"다.
- System 기준 보기에서 등록도 추가 필요도 없는 System 행은 나오지 않는다(지금의 "칩이 없으면 행 없음"을 그대로 따른다).
- `counts.recommended`를 API에서 지운다(Project 행 `Counts`, System 행 `SystemCounts`).
- ADR은 쓰지 않는다.

**고칠 설계 문서** (이 단계 세션의 1번)
- [spec.md](../spec.md) → 등록 현황 페이지:
  - System 필터, System Group 필터의 "등록되었거나 추천되는 Project"를 "등록되었거나 추가 필요인 Project"로.
  - System 기준 보기: 칩은 Registration과 추가 필요 칸이고, 기본 System만인 칸은 보이지 않는다.
- [api.md](../api.md) → GET /overview: `system=`·`systemGroup` 설명의 "추천된"을 "추가 필요인"으로, `systemColumn`·`chips`의 미등록 칸은 추가 필요만, `counts.recommended`와 예시의 `"recommended"`를 지운다.
- [ui/style.md](../ui/style.md) → 4. 상태 표시의 추천 행: "점선 칩 + 추천 사유"를 고친다. S1 작은 칩은 추가 필요만이고, 알람은 굵은 주황(지나면 빨강), 선행 누락은 주황 테두리 일반 굵기다. S1에서 점선 칩은 없어진다.
- [ui/screens.md](../ui/screens.md) → S1: "System 기준 보기: System 행 + Project 상태 칩"에 미등록 칸은 추가 필요만이라고 더한다.

**범위**
- Backend
  - [`services/overview.py`](../../backend/app/services/overview.py): `_Project.cell()`의 미등록 칸을 `_needs_add`인 것만으로. `_project_row`·`_system_rows`의 `recommended` 삭제.
  - [`models/overview.py`](../../backend/app/models/overview.py): `Counts.recommended`, `SystemCounts.recommended` 삭제.
  - `make gen-api`.
- Frontend
  - [`components/RecommendChip.tsx`](../../frontend/src/components/RecommendChip.tsx): S1(`OverviewTables`)에서만 쓴다(2026-10-23 확인). 알람 없는 칸은 이제 선행 누락뿐이므로 파란 점선 모양을 주황 테두리 일반 굵기로 바꾼다(`data-due`는 그대로 `none`). 앞 기호(`+`/`!`)는 지금처럼 둔다.
  - [`features/overview/OverviewTables.tsx`](../../frontend/src/features/overview/OverviewTables.tsx) 주석, 테스트 fixture의 `recommended` 삭제.
- 쓰는 곳이 없으면 `recommended` 관련 타입도 지운다.

**범위 밖**: S3 허브, S4 [추천] 탭(기본 System은 계속 추천), 알람 메일, 추천 엔진(`recommendations.py`)의 판정. 알림 배너(P9w에서 이미 추가 필요 기준).

**코너케이스**
- 기본 System이면서 알람이 도래한 칸: 알람 칩(추가 필요).
- 기본 System이면서 선행 누락인 칸: 주황 선행 누락 칩.
- 기본 System만인 칸밖에 없는 System: System 기준 보기에 행이 없다(등록이 하나라도 있으면 행은 있고 그 칸만 빠진다).
- 기본 System만인 칸밖에 없는 Project: System 필터·System Group 필터 결과에서 빠진다.
- 등록된 칸은 상태와 상관없이 그대로 칩이다(DONE·DEACTIVATED 포함, 지금과 같음).
- `?sort=` 등 URL 상태는 바뀌지 않는다.

**테스트 (먼저 쓴다)**
- Backend `tests/db/test_overview_api.py`:
  - 기본 System만인 미등록 칸은 System 기준 보기 `chips`에도, `system=` 필터의 `systemColumn`에도 없다.
  - 기본 System만인 칸밖에 없는 Project는 `system=`·`systemGroup` 필터 결과에서 빠지고, 그런 System은 System 기준 보기 행이 없다.
  - 선행 누락 칸과 알람 칸은 그대로 칩이다.
  - 응답 `counts`에 `recommended`가 없다(기존 기대값에서 지운다).
- Frontend
  - `RecommendChip` 테스트(없으면 만든다): 알람 없는 선행 누락 칩은 주황 테두리 일반 굵기이고 점선이 아니다. 알람 칩은 지금과 같다.
  - `OverviewTables.test.tsx`: System 필터 열의 `EVT2 추천: 기본 System` 기대를 선행 누락 칩으로 바꾼다. fixture의 `recommended` 삭제.
- e2e: S1 칩을 다루는 spec(p7 `defaults-alarms`, p9e `ux-clarity`, p9w `add-needed-alerts`)이 기본 System 칩을 기대하면 맞춘다. 새 spec은 기본 System만인 칸이 S1 System 기준 보기에 없고, 선행 누락 칩이 주황으로 보이는 시나리오 하나.

**통합 확인**
- `make lint`, `make test-unit`, `make test-db`, `make test-frontend`.
- Playwright MCP로 `/overview`(System 기준 보기, System 필터, System Group 필터)를 1440/1100/820px에서 보고 콘솔 오류가 없는지 본다.
- e2e 전체는 로컬 DB를 지우므로 사용자에게 알리고 snapshot을 먼저 찍는다.
