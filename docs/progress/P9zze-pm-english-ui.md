# P9zze. PM 화면 영어 전환

계획: [plan/P9zze-pm-english-ui.md](../plan/P9zze-pm-english-ui.md) · 결정: [ADR-0040](../adr/0040-pm-screens-in-english.md)

## 한 일
- 2026-11-27 PM 화면·PM 서버 메시지·알람 메일·등록 완료 메일의 한국어 문구 440건을 뽑아 영어 후보와 추천을 붙여 사용자 검토를 받았다. 사용자가 고친 것: Project 공통 → `Per Project`, 기한 → `D-{n}` / `D+{n}` / `D-day`, 더 보기 → `Show more`. 나머지는 추천대로다.
- 2026-11-27 단계 등록: plan, ADR-0040, implementation-plan(노드·표), progress 표, CONTEXT.md 영어 화면 표시명. `verify.py quick` PASS(3/3).
- 2026-11-27 1단계(공통) 완료.
  - 문서: spec.md 추천 사유 문구(영어 문장, 기한 `D-N`/`D+N`/`D-day`), screens.md 전역 레이아웃(PM 메뉴, 상위 화면 링크 `Go to <목적지>`), style.md 4절(값 출처·추천·히트맵 문구).
  - 코드: `statusText`, `heatText`, `recommendText`(`dueText` 0일 → `D-day`), `HealthBadge`, `StatusBadge`, `SourceBadge`, `PredecessorBadges`, `InputRenderer`, `ParentLink`(`label` 인자 추가: S8은 "System 목록으로 이동" 유지), `ProjectHubLink`, S3·S12 상위 링크 글자 `Project Systems`, `AppLayout` PM 메뉴·오류, PM 경로 404, `useLeaveGuard`, `api/client`, antd locale `en_US`. S1 카드 사유(`overviewTasks.taskReason`)는 추천 사유 문구와 같은 규칙이라 함께 바꿨다(`N required field(s) left`, 단수·복수).
  - 테스트: `recommendText`·`overviewTasks`는 먼저 실패 확인(`expected 'D-0' to be 'D-day'`) 후 통과. 경계 0·1·-1일, 필수 1개 단수. 나머지는 기대 문구만 바꿈. 바뀐 문구 때문에 무의미해질 부정 단언(`queryByText("기본 System")`, 배지가 링크가 아님, `not "알람 ML2"`)도 영어로 바꿨다.
  - 확인: `verify.py focused` Vitest 72파일 783개 통과, `verify.py quick` PASS(5/5). Playwright로 S1·S6 1440/1100/820px 넘침 없음, 콘솔 오류 0.
  - ADMIN에 생긴 영어(결정 2대로): S8 미리보기 입력 폼, 떠나기 확인 대화상자(`useLeaveGuard`), S7·S8의 상태명(예: VersionsTab "기본 제외 (Support ended)"), antd 기본 문구.

- 2026-11-28 2단계(S1) 코드·테스트.
  - 문서: screens.md S1, spec.md 2장의 인용 문구를 문구표 G4대로 영어로.
  - 코드: `OverviewPage`, `OverviewTables`(PRA 도움말 포함), `ProjectPickerDrawer`, `SystemPreviewDrawer`. 공용 `SystemGroupFilter`("All groups", "Ungrouped", aria "System Group filter")도 바꿨다. S4·S6·S7에서 함께 쓰므로 S7(ADMIN) 필터도 영어가 된다(결정 2). 결과 설명은 단수·복수(`1 ongoing Project`, `2 Systems`).
  - 테스트: S1 테스트 4개 파일과 그룹 필터를 쓰는 S4·S6·S7·SystemGroupFilter 테스트의 기대 문구. 새 도우미 `src/test/hangul.ts`(`hangulIn`: 데이터 이름을 뺀 화면 글자·aria-label·title·placeholder의 한글)와 S1 한글 없음 테스트 3개(Project 보기+상세 필터+요약+빠른 확인, System 보기+Project 선택, 빈 결과 두 보기). 한국어 aria 하나를 되돌리면 `expected [ 'aria-label: 설명' ] to deeply equal []`로 실패함을 확인했다.
  - 남은 부정 단언: `OverviewPage.test` "Project 알림"(ADR-0038로 없앤 배너), `OverviewTables.test` `/진행:/`은 영어로 존재한 적이 없어 그대로 두고, 한글 없음 테스트가 대신 막는다.
  - 확인: `verify.py quick` PASS(5/5). 바뀐 Vitest 73파일 787개 통과. `verify.py focused`는 기계가 과부하일 때 한 번 FAIL(19개 시간 초과, 1250초)이었고, 부하가 내려간 뒤 같은 집합(`vitest --changed HEAD`)을 다시 돌려 모두 통과했다. InputsTab·SyncTab도 따로 돌려 54개 통과. Playwright로 S1 두 보기·상세 필터·요약·빠른 확인 드로어를 1440/1100/820px에서 봤다: 넘침 없음, 콘솔 오류 0, 화면의 한글은 PM 이름·팀(데이터)뿐.
- 2026-11-29 사용자 요청: 쓰지 않던 `components/RecommendChip.tsx`와 테스트를 지웠다(P9z 계획의 링크는 코드 표기로). `frontend/index.html` 제목 → `Project Systems`.
- 2026-11-29 3단계(S3) 코드·테스트.
  - 문서: screens.md S3(신규 모드 포함), spec.md 3장의 인용 문구를 문구표 G5대로 영어로. spec 3장의 입력 필요 사유 `필수 N개 입력 필요`는 1단계 뒤로 코드와 어긋나 있어 `N required fields left`로 함께 고쳤다.
  - 코드: `ProjectHubPage`, `HubSystemTable`, `HubAction`, `hubRows`(삭제 안내, 1건이면 단수), `RemainingWork`, `RevisionAddDialog`(S4도 씀), `RevisionHeaders`, `ProjectInfoCard`, `ProjectNewPage`. 표·남은 일 버튼의 접근 이름은 문구표 G5-03·G5-52대로 동사가 앞(`Edit Jira Per Project`, `Add Perf EVT2`). 처음에 표 버튼을 `<System> <Revision> Edit`로 잘못 옮겼다가 테스트에서 보고 고쳤다(screens.md도). [System 찾기] 검색칸은 영어 자리 표시가 잘려 340 → 420px(표시만).
  - 테스트: S3 테스트 8개 파일과 S4(`SystemAddPage.test` Revision 추가 칸)의 기대 문구. `RemainingWork.test`의 사유 데이터도 영어 문장으로. 부정 단언 `/추가된 System/` → `/added System/`, `/선행/` → `/선행|Predecessor|Required by/`, `/끝났|완료/` → `/끝났|완료|all done|complete/i`. 한글 없음 테스트: 허브(남은 일·⋯ 메뉴·Revision 메뉴·비교 대화상자·편집 대화상자, Revision 추가 대화상자), Project 추가(전사 검색 목록·고른 전사 행·직접 입력). 집계 aria를 한국어로 되돌리면 `expected [ 'aria-label: 남은', …(2) ] to deeply equal []`로 실패함을 확인했다.
  - 확인: Vitest `features/projects` 113개, `SystemAddPage` 48개 통과. `verify.py focused` PASS(6/6, Vitest 73파일 798개). Playwright로 허브 1440/1100/820px, Project 추가 820px: 넘침 없음, 콘솔 오류 0, 화면의 한글은 PM 이름·팀뿐.
- 2026-11-30 4단계(S4·S5) 코드·테스트.
  - 문서: screens.md S4·S5(S5-E의 S4·S5 버튼 이름과 화면 간 이동 그림의 S5 링크 포함), spec.md 4장과 선행 배지·PR 선행 안내 줄 인용 문구를 문구표 G6·G7대로 영어로. style.md의 구역 남은 수와, 3단계에서 빠뜨린 허브 표·남은 일 버튼 문구도 영어로.
  - 코드: `SystemAddPage`, `PredecessorDialog`, `InputForm`(S8 미리보기도 씀), `CopyDialog`, `RegistrationHistory`, `RegistrationPage`. 조사 처리(`josa`)를 쓰던 문장은 영어 문장으로 바꾸고 import를 지웠다(`josa`는 S5-E만 남음). 후행 Link 끊김 안내와 저장 배너의 남은 수는 1이면 단수. 문구표에 없던 것: `None`(선행 없음), `Couldn't load the list`, `The list is empty`, Item 카드 [Remove].
  - 문구표와 다르게 한 것: Revision을 고르지 않았을 때 버튼 옆 이유를 G6-25 `Choose a Revision` 대신 `Choose a Revision first`로 했다. 바로 위 제목(G6-21)과 같은 글자가 한 칸에 두 번 보여서다(screens.md도 같게).
  - 테스트: registrations 7개 파일, `EmbedEntryPage.test`, 입력 폼을 함께 쓰는 S8 `PreviewPane.test`·`FormCanvas.test`(Item 추가 영역)의 기대 문구. 부정 단언 `/추가/` → `/추가|Add/`(S5-E 바로 가기 없음). 한글 없음 테스트: S4(목록·추천 사유·비활성 [Reactivate]·행 안 Revision 추가·해제 확인, 빈 결과, 선행 모달·선행 단계 입력 화면), S5(헤더·PR 선행 안내·집계 팝오버·⋯ 메뉴·삭제 확인, 저장 배너·비활성화 확인, 비활성·삭제 불가, 이력·불러오기 미리보기), 입력 폼(구역·Item 카드·추가 영역·중복 오류, Block 고르기, Input 없는 System). 문구 하나를 한국어로 되돌리면 실패함을 확인했다: `expected [ 'text: 이름순' ] to deeply equal []`(S4), `expected [ 'text: 목록에', 'text: 없음' ] to deeply equal []`(입력 폼·S5).
  - 확인: 첫 `verify.py focused`는 FAIL이었다. S8 테스트 3개의 기대 문구, prettier, 테스트 fixture 타입 오류 때문이었고, 고친 뒤 두 번 더 돌렸다. 두 번 모두 Vitest 75파일 818개가 통과했지만 `frontend.focused`는 FAIL이었다. 바꾸지 않은 ADMIN 파일(`settings/AliasesTab.test`, 다음 번 `settings/CodesTab.test`)이 끝난 뒤 React 스케줄러가 `ReferenceError: window is not defined`를 냈다(2단계 과부하 때와 같은 종류). `features/settings`를 따로 세 번 돌리면 18개 통과에 오류가 없다. 나머지 검사(lint·typecheck·diff·docs)는 PASS. Vitest registrations·embed 10파일 185개 통과(새 테스트 전). Playwright로 S4(목록, 고른 행) 1440/1100/820px와 S5(폼, 이력, ⋯ 메뉴) 1440/1100/820px: 넘침 없음, 콘솔 오류 0, 화면의 한글은 PM 이름·팀과 이력의 사용자 이름뿐.
  - 남은 표시 문제: Item 개수 줄은 명칭(ADMIN 데이터)을 그대로 써서 `At least 1 · 0 Item`처럼 복수형이 안 맞는다(문구표 G7-15대로, spec.md에 "명칭은 단수·복수를 바꾸지 않는다"고 적음).
- 2026-11-30 5단계(S5-E) 코드·테스트.
  - 문서: screens.md S5-E(팝업에서 열 수 없는 화면 문구 포함)와 spec.md 4장 팝업 진입 안내 문구를 문구표 G8대로 영어로. S5-E 절의 S12 [← 돌아가기]는 6단계(S12)에서 바꾼다.
  - 코드: `EmbedEntryPage`. 조사 처리를 쓰던 문장을 영어 문장으로 바꿨다. 이제 `components/josa.ts`를 쓰는 코드가 없다(테스트만 남음). ADR-0040과 계획은 "ADMIN 화면은 계속 씀"이라 적었지만 ADMIN 코드도 쓰지 않는다. 지울지 사용자에게 묻는다.
  - 테스트: `EmbedEntryPage.test`의 기대 문구. 한글 없음 테스트: 없는 Revision의 입력 단계, 안내만 보이는 네 경우(Project·System 없음, Revision 필요, 사용 중지). 한국어로 되돌리면 `expected [ 'text: 저장' ] to deeply equal []`, `expected [ 'text: 사용', 'text: 중지' ] to deeply equal []`로 실패함을 확인했다.
  - 확인: `verify.py focused` PASS(6/6, Vitest 75파일 823개, 4단계의 `window is not defined` 오류도 이번엔 없음). Vitest embed 19개 통과. Playwright로 팝업 입력 단계(없는 Revision EVT9)를 1400/1100/920/820px에서: 넘침 없음, 한글 없음. 없는 Project 안내, 이미 추가된 건 → S5 이동도 봤다. 콘솔 오류는 없는 Project 조회의 404 응답(의도한 것)뿐이다.
- 2026-11-30 사용자 요청: 쓰는 곳이 없어진 `components/josa.ts`와 테스트를 지웠다. ADR-0040과 계획의 "ADMIN 화면은 계속 씀" 문장도 고쳤다.
- 2026-11-30 6단계(S12) 코드·테스트.
  - 문서: screens.md S12(S5-E 절의 embed S12 [← Back] 포함)와 spec.md 4-1장 인용 문구를 문구표 G9대로 영어로 바꿨다. 탭 이름은 `Projects · N` / `Compare values`, 경로는 `/ By System`.
  - 코드: `SystemViewPage`. 상태 필터 폭은 영어 상태명이 잘려 110 → 140px로 넓혔다(표시만).
  - 테스트: `SystemViewPage.test`의 기대 문구. 한글 없음 테스트 2개를 추가했다(목록 탭과 상태 필터 목록·빈 비교 탭, 세 건 비교). 한국어로 되돌리면 `expected [ 'text: 내', 'text: 팀', …(2) ] to deeply equal []`로 실패함을 확인했다.
  - 확인: Vitest systemView 14개 통과. Playwright로 목록 탭·비교 탭(세 건)을 1440/1100/820px에서 봤다: 넘침 없음, 한글은 PM 이름·팀뿐, 콘솔 오류 0(5단계의 의도한 404 말고는 없음). 820px에서 상태 필터 목록이 잘리지 않음을 확인했다.
- 2026-11-30 7단계(S6) 코드·테스트.
  - 문서: screens.md S6, spec.md 5장의 화면 문구(체크 없음, 탭, [Check now]), style.md의 S6 필터 라벨과 히트맵 머리 문구를 문구표 G10대로 영어로 바꿨다. 체크 메시지와 메일(spec 5장의 "문제 없음", "체크 쿼리 실행 실패", 메일 제목)은 8단계(백엔드) 몫이라 두었다.
  - 코드: `HealthPage`, `HeatTable`, `CellDrawer`. 문구표에 없던 Project 축 토글은 S1과 같게 `Ongoing Projects | All`, `All teams | My team`(aria `Project status`, `Team`)으로 했고, 범례의 추가 전은 `Not added`다. 요약 숫자 뒤 단위 `건`은 없앴다(G10-08). 배너와 하단 결과 수는 1이면 단수다.
  - 테스트: S6 테스트 3개 파일의 기대 문구. 서버가 보내는 체크 메시지(`spec 경로 없음`, `문제 없음`, `중단됨`)는 데이터라 그대로 두었다. 한글 없음 테스트 3개를 추가했다(페이지·System 필터 목록·Revision 탭, 칸 상세의 이력과 다시 체크, 전체 체크 실패). 한국어로 되돌리면 `expected [ 'text: 수동', 'text: 비활성' ] to deeply equal []`로 실패함을 확인했다.
  - 확인: 6단계 직후 `verify.py focused`는 1개 실패였다. ADMIN `InputsTab` 테스트의 `waitFor` 시간 초과로, 7단계 테스트와 Playwright를 동시에 돌리던 때다. 따로 돌리면 통과한다. 동시 실행 없이 6·7단계를 함께 다시 돌려 `verify.py focused` PASS(6/6, Vitest 75파일 828개). Vitest health 22개 통과. Playwright로 1440/1100/820px, Revision 탭, 칸 상세를 봤다: 넘침 없음, 한글은 PM 이름·팀뿐. 콘솔에 antd 경고 `[antd: Drawer] width is deprecated`가 하나 있다. `CellDrawer`의 기존 `width` 속성 때문이고 이번에 바꾼 줄이 아니라 그대로 두었다.
- 2026-11-30 8단계(백엔드 메시지·메일) 코드·테스트.
  - 문서: spec.md(비활성 수정 오류, Health Check 메시지 "No issues"·"Check query failed: …", Milestone 알람 메일 문구, 등록 완료 메일 제목·본문·묶음 메일), api.md 오류 응답 예시 "Check your input".
  - 코드:
    - PM 화면 API 오류 message(문구표 G11): `api/errors`, `auth/adapter`, `api/projects`·`erp`·`revisions`·`runtime`·`health`, `services/embed`·`registration_plans`·`hub`·`registrations`·`copy_values`·`runtime`·`health`·`system_view`·`job_runner`, `repositories/job_runner`("Stopped").
    - Checkbox Action·플러그인 결과: `actions/dev_fake`, `actions/jira_admin`.
    - Health Check 결과: `engine/health`.
    - 알람 메일 `services/alarms`(G12): 제목 `[Action needed] Add <System> to <where> by <ML> (D-n)`. 입력 필요 칸 수는 1이면 `field`.
    - 등록 완료 메일 `engine/ready_mail`·`services/ready_mail`(G13): 묶음 메일은 문구표에 없어 `[Registered] <where> · N Systems`, 본문 "These Systems are now Registered."로 했다. `_page`에 본문 한 줄 인자 `lead`를 더했다.
    - 그대로 둔 것(한국어): ADMIN 전용 API 메시지(알람 규칙, 선행 규칙, 버전 적용, Sync 등), System Owner만 받는 `[상태 체크 오류]` 메일의 틀. 이 메일 본문에 담기는 체크 메시지는 영어가 된다.
    - `auth/adapter`는 모듈 간 불변식 경로라 `verify.py`가 REVIEW REQUIRED를 낸다. 바뀐 것은 401·403 오류 문구 두 개뿐이고 판정 로직은 그대로다.
  - 테스트: `tests/unit` 4개 파일, `tests/db` 12개 파일의 기대 문구. 알람 메일은 제목 전체(PR·P System), 본문의 안내·Milestone·`Open:` 줄, 입력 필요 건의 `Status: Needs input (N fields)` 줄을 확인하도록 단언을 더했다. 프론트 테스트의 서버 메시지는 msw 데이터라 그대로 두었다.
  - 확인: `verify.py focused` PASS(9/9: 백엔드 unit 519개, Vitest 75파일 828개, 문서). REVIEW REQUIRED 표시(auth 경로). 관련 `tests/db` 12개 파일 251개 중 1개 실패(P System 알람 제목 단언이 옛 모양) → 고친 뒤 `test_alarms_api` 24개 통과.
- 2026-11-30 9단계(E2E) 진행 중.
  - `make e2e` 첫 실행에서 앞쪽 43개 중 다수가 바뀐 문구로 실패했다. 실패마다 90초를 기다리지 않도록 진단 실행은 `--timeout=30000`으로 폴더별로 돌렸다.
  - 스펙의 PM 화면·공용 컴포넌트 문구를 영어로 바꿨다. ADMIN 화면(S7~S11) 문구, Owner 메일 `[상태 체크 오류]`, 테스트 데이터(System·Input 이름, 체크 메시지)는 그대로다. 부정 단언은 영어도 보게 넓혔다(예: `/추가하기|^Add .+ (EVT\d+|Per Project)$/`).
  - S1 남은 일 카드의 접근 이름이 2단계 뒤로 `PERF EVT1 Add`처럼 동사가 뒤였다. S3 버튼(G5-52)과 같게 동사를 앞으로 옮겼다(`Add <System> <Revision>`, `Enter details for <System> <Revision>`, screens.md S1에도 적음). S1 Vitest 54개 통과.
  - 확인: p0·p3·p4 19개 통과, p5~p8 19개 중 17개 통과(p7 2개는 S1 System 필터 이름과 넓힌 부정 단언이 "Add System to …" 링크를 잡은 것 → 고침).
  - 나머지 폴더(p1·p2·p4b·p7·p9*) 66개 중 34개 실패 → 기대 문구를 고친 뒤 59개 재실행에서 56개 통과. 남은 3개 중 2개(p9zj·p9zq)는 원래 30초보다 오래 걸리는 테스트라 진단용 제한에 걸린 것이고, 원래 제한으로 돌리면 통과한다. p9e 1개는 To-do 패널의 Per Project 건 이름(`Edit <System>`, 대상 없음)을 잘못 적은 것 → 고침. 세 파일 7개 통과.
  - 한꺼번에 바꾼 문구 중 `Revision 필요`는 ADMIN(S11 Sub Category 타입) 문구라 p1·p4b에서 되돌렸다. p7의 알람 규칙 대화상자 시간 초과는 다시 돌리니 통과했다(문구와 무관).
  - E2E 폴더의 prettier 검사는 `verify.py`에 없고 손대지 않은 파일도 맞지 않아, 서식은 정리하지 않았다.
- 2026-11-30 단계 완료 확인: 전체 `make e2e` 99개 통과(16.2분). `verify.py full`은 17/18이었다. 백엔드 전체 `tests/db`(708초)·빌드 등은 통과했지만, `frontend.full`은 Vitest 1015개가 모두 통과했는데도 `settings/AliasesTab.test` 정리 뒤 `window is not defined` 1건으로 FAIL이었다.
- 2026-11-30 사용자 요청: `window is not defined` 조사·수정(progress.md 열린 항목, 이번 단계에서 settings 테스트에 자주 났다).
  - 첫 가설(닫힘 애니메이션 타이머)로 `afterAll`에서 600ms를 `act` 안에서 기다렸지만 전체 Vitest 두 번 중 한 번 다시 났다(`AliasesTab`, `ApplyExistingDialog`). 이 가설은 틀렸다.
  - 진단: 임시로 React 개발 도구 hook 자리에 커밋 기록기를 두고, `afterAll` 이후 커밋을 찍었다(진단 코드는 지웠다). antd 정적 `message`의 holder 트리(`ConfigProvider > … > MotionWrapper`)가 마지막 테스트 뒤에도 약 16ms마다, 즉 jsdom 애니메이션 프레임마다 끝없이 커밋했다. `message.destroy()`나 `document.body.innerHTML = ""`를 빼도 같았다. 이 holder는 antd가 DocumentFragment 안의 자기 React root에 그리고 내리지 않는다. 그래서 환경 정리 직전 커밋 하나가 passive effect 처리를 Node `setImmediate`에 남기고, 정리 뒤에 `window.event`를 읽다가 오류가 난다. 단독·병렬 실행(16회)에서는 시점이 맞지 않아 재현되지 않았다.
  - 수정 1차(실패): DocumentFragment에 만든 root를 모두 기록해 `afterAll`에서 내렸더니 11개 파일이 `NotFoundError`(body를 이미 지워 포털 노드가 없음)로, `useLeaveGuard` 등은 `Cannot update an unmounted root`(`Modal.confirm`이 닫힌 뒤 타이머로 같은 root에 다시 그림)로 실패했다.
  - 수정(최종): `src/test/setup.ts`. 정적 `message` holder는 antd가 우리가 넘긴 `act` 감싸개 안에서 만들므로, 그 안에서 `react-dom/client`의 `createRoot`로 만든 root만 기록한다. `afterEach`에서 body를 지우기 전에 `act` 안에서 내리고, antd 테스트 hook `actDestroy`로 다음 메시지가 새 holder를 만들게 한다. `Modal.confirm` root는 antd가 스스로 내리므로 건드리지 않는다. antd v6의 `unstableSetRender`는 아무 일도 하지 않아 쓸 수 없었다.
  - 함께 풀린 것: 전에는 `afterEach`가 body를 지우면서 메시지가 붙는 곳까지 없애, 한 파일의 두 번째 테스트부터는 `message`가 화면에 보이지 않았다. 이제는 테스트마다 holder를 새로 만든다.
  - 확인: 전체 Vitest 두 번 연속 102파일 1015개 통과, 처리되지 않은 오류 0. `verify.py full` PASS(18/18: 백엔드 전체 `tests/db` 681초, Vitest 1015개, 빌드, 문서 등). 전체 `make e2e` 99개는 이 수정 전에 통과했다(테스트 설정만 바뀌어 E2E에는 영향이 없다).

## 문구 목록
확정 목록은 [P9zze-wording.md](P9zze-wording.md)(검토 페이지 버전 2에서 옮김)에 있고, 행 ID(`G0-01` …)로 부른다. 코드에 옮긴 뒤에는 코드와 screens.md가 기준이다. 묶음: G0 핵심 용어, G1 공통 버튼, G2 메뉴·레이아웃, G3 공용 컴포넌트, G4 S1, G5 S3, G6 S4, G7 S5, G8 S5-E, G9 S12, G10 S6, G11 백엔드 메시지, G12 알람 메일, G13 등록 완료 메일.

## 남은 일
계획의 진행 순서 2~9(S1 → S3 → S4·S5 → S5-E → S12 → S6 → 백엔드·메일 → E2E).
- 화면을 옮길 때 그 화면 테스트의 부정 단언(`queryBy…not`, `not.toHaveTextContent`)이 영어 문구를 보게 바꾼다.
- E2E는 아직 손대지 않았다. 공용 문구(상태명, 메뉴, 상위 링크) 때문에 지금 일부 E2E가 깨져 있을 수 있다. 9단계 전에 `make e2e`로 확인한다.

## 다음 할 일
완료(2026-12-01): 사용자 확인 후 진행 표를 완료로 바꾸고 커밋, `p9zze-done` 태그를 달았다.
