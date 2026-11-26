# P9zzb S1 남은 일 목록 — 진행 기록

계획: [plan/P9zzb-s1-work-list.md](../plan/P9zzb-s1-work-list.md) · 결정: [ADR-0038](../adr/0038-s1-row-remaining-work.md)

## 한 일 (2026-11-26)
- 문서: spec.md 2장(남은 일·열·필터·현황 요약), 추천 사유 문구(S1 남은 일 카드), 6장 화면 표시·S12 진입 경로, screens.md S1·전역 레이아웃·라우트·이동 그림, style.md(S1 배치·카드·요약), api.md `GET /overview`, CONTEXT.md(Related Team), ADR-0038(0030 배치 대체).
- 백엔드: `GET /overview` 행에 `status`·`revisions`·`tasks`를 더하고 `alerts`·`systemColumn`을 뺐다. `system=`이 있으면 `counts`·`tasks`도 그 System만 센다(전에는 그룹 기준).
- 프론트: `OverviewPage`(검색·필터·상세 필터·현황 요약 펼침, URL `todo`·`sq`·`adv`·`summary`, `sort`·`order` 폐기), `OverviewTables`(Project 기준 5열·System 기준 3열, 남은 일 카드), `SystemPreviewDrawer`(허브 조회), `ProjectPickerDrawer`, `overviewTasks`. `AlertBar` 삭제.
- E2E: p7·p9a·p9d·p9e·p9w·p9z의 S1 단언을 새 구조로 옮겼다(같은 동작을 새 입구로 확인).

## 확인
- `tests/db/test_overview_api.py`: 먼저 실패 확인(`KeyError: 'tasks'`, `KeyError: 'status'`, 10 failed) → 21 passed.
- Vitest overview 6파일 51 passed. `verify.py focused` PASS(10/10).
- E2E `p0 p3 p7 p9a p9d p9e p9w p9z`: 28 passed, 1 failed — p3 "Revision 'evt 1' is stored as EVT1 …"가 S3 Revision 대화상자의 "직접 입력" 라디오를 찾다 시간 초과. 이 라디오는 커밋 949b1bc에서 없어졌고 이번 변경과 무관(테스트가 낡음). 사용자 요청으로 셀렉터를 "목록에 없으면 입력" 칸으로 고쳤고 단독 실행 통과.
- `verify.py full` PASS(18/18): tests/db 753 passed, unit 519 passed, Vitest 103파일 993 passed, build.
- 전체 E2E(`make e2e`): 96 passed(16.2m), flaky 없음.
- Playwright MCP 1440 / 1100 / 820px: Project 기준·상세 필터·현황 요약·System 보기 드로어·System 기준·Project 선택 드로어. 콘솔 오류 없음(Drawer `width` 경고는 `size`로 고침).

## 남은 일
- 없음. 사용자 확인(2026-11-26) 후 완료.
