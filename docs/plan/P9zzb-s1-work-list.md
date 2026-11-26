# P9zzb. S1 남은 일 목록

**목표**: S1 Project System 현황을 시안(`design-reference/s1-project-work-sample.html`, 저장소에 넣지 않은 로컬 파일)처럼 "Project를 찾고, 그 행에서 바로 System을 추가하거나 정보를 입력하는" 목록으로 바꾼다(사용자 요청, 2026-11-26). 개수 열·정렬·진행 막대와 알림 배너를 없애고, 행마다 남은 일 카드와 Revision 이름, System 빠른 확인 드로어를 둔다. [ADR-0038](../adr/0038-s1-row-remaining-work.md)

**결정(사용자 확인 2026-11-26, 추천안대로)**
1. 알림 배너를 없애고 행의 남은 일 열로 옮긴다. 남은 일은 기한 없는 입력 필요도 포함한다(허브 남은 일 패널과 같은 기준). ADR-0030의 배치 결정을 대체한다.
2. 열 이름은 "해야 할 일"이 아니라 "남은 일"(순서를 정하지 않는다, screens.md → 전역 레이아웃).
3. 개수 열, 정렬, 진행 막대를 없앤다. 수는 접힌 요약에만 남는다(URL `sort`·`order` 폐기).
4. S12 입구는 System 기준 보기의 System 이름 링크만 남긴다. Project 기준의 System 필터 상태 열과 [값 비교]는 없앤다.
5. System 보기 드로어는 새 endpoint 없이 `GET /projects/{id}/hub`를 쓰고, System 범위 거르기는 화면이 한다.
- Project 추가는 지금처럼 S3 신규 모드로 간다(시안의 추가 드로어·허브·S4·입력 화면은 시안 안 흐름 예시라 범위 밖).

**범위**
1. API `GET /overview`: `rows[]`에 `revisions`(이름 칩), `tasks`(남은 일)를 더하고, 쓰지 않게 되는 `alerts`·`systemColumn`을 뺀다. `systemRows`는 그대로(남은 일은 `chips`에서 화면이 만든다).
2. Project 기준 보기: 헤더 문구·[+ Project 추가], 넓은 검색칸과 안내, 상태·팀 토글, `할 일 있는 Project만`, [상세 필터] 펼침(그룹 › System), 목록 제목 줄과 [현황 요약] 펼침(기본 접힘), 열 Project(이름 링크) · Revision · 남은 일 · PRA Date(도움말) · System([System 보기] 드로어, [+ System 추가]), 빈 결과 버튼, 하단 결과 설명.
3. System 기준 보기: System 검색·그룹 줄, 열 System(→S12, 그룹·추가 단위, [+ Project에 추가] → Project 선택 드로어) · 추가된 Project · Revision(Project별 묶음, 3개 넘으면 펼침) · 남은 일.
4. 지운다: `AlertBar`, 개수 열·`Progress`·정렬, System 필터 상태 열·[값 비교], System 기준의 담당·요약 열.

**범위 밖**: S3·S4·S5 화면, S6, 다른 API.

**완료 기준**
- 남은 일 카드: 입력 필요 → S5, 추가 필요·선행 누락 → System·Revision을 미리 고른 S4. 기한 지남은 빨간 테두리. 기본 System이라서만 추천되는 칸은 없다. 종료된 Project에는 추가 필요가 없다. 3개 이상이면 2개만 보이고 [남은 일 모두 보기]/[접기].
- 이름 링크만 허브로 간다(행 클릭 없음). 허브에서 돌아오면 필터·펼침·스크롤이 복원된다(URL).
- 그룹·System 범위가 남은 일·요약·드로어에 모두 적용되고, 범위 때문에 0개면 "현재 범위에 입력·추가 요청이 없습니다".
- `할 일 있는 Project만`(System 기준은 `할 일 있는 System만`)을 켜면 남은 일 없는 행이 빠지고 요약도 따른다.
- 요약은 기본 접힘, 펼침은 URL에 남는다.
- System 기준 System 검색은 System 이름만 찾고, Project 검색·상태·팀은 그대로 적용된다. [+ Project에 추가]의 Project 선택: P System이 이미 추가된 Project는 S5로, 그 밖에는 그 System을 미리 고른 S4로.
- 1440 / 1100 / 820px에서 표가 깨지지 않고(820px는 패널 안 가로 스크롤) 콘솔 오류가 없다.

**테스트 (먼저 쓴다)**
- `tests/db/test_overview_api.py`: `revisions` 이름·순서 · `tasks`의 입력 필요(기한 있음/없음)·추가 필요(알람, 선행 누락, 둘 다는 1건)·기본 System만인 칸 제외 · 종료 Project 추가 필요 없음 · 그룹·System 필터가 `tasks`에 적용 · 정렬(기한 오름차순, 기한 없는 건 뒤) · 응답에 `alerts`·`systemColumn` 없음. 알림 줄 테스트는 같은 집합을 `tasks`로 확인하도록 옮긴다(지우지 않는다).
- Vitest `OverviewPage.test.tsx`·`OverviewTables.test.tsx`·새 드로어 테스트: 위 완료 기준마다 하나 이상의 단언.
- E2E: S1을 쓰는 `p0`·`p3`·`p7`·`p9a`·`p9d`·`p9e`·`p9w`·`p9z`·`p9zz`·`helpers/shell.ts`를 새 구조로(같은 동작을 새 입구로 확인).

**통합 시나리오**
1. 알람이 도래한 PR 미등록 칸 → 행의 남은 일 카드 [추가하기] → S4에서 그 System·Revision이 펼쳐져 있다.
2. 입력 필요 Registration → 카드 [정보 입력] → S5.
3. [System 보기] → 드로어에서 Revision별 System 배지 → [정보 입력으로] → S5, 뒤로 가기로 S1 상태 복원.
4. System 기준 [+ Project에 추가] → Project 선택 → S4.

**위험**: E2E 다수가 알림 배너·행 클릭에 기대고 있어 고칠 양이 많다. API에서 `alerts`를 빼므로 프론트와 백엔드를 함께 배포한다(열려 있던 S1은 새로고침).

**검증**: `tests/db/test_overview*.py`, `verify.py focused`, `make e2e-stage`, Playwright 1440/1100/820, 단계 완료 때 `verify.py full`.
