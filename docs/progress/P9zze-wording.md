# P9zze 문구표

[P9zze](../plan/P9zze-pm-english-ui.md)에서 사용자가 확정한 PM 화면 영어 문구다(2026-11-27, 440건). 단계 동안의 작업 기준이고, 코드와 [screens.md](../ui/screens.md)로 옮긴 뒤에는 그쪽이 기준이다. `{x}`는 실행할 때 채우는 값이다. "확정"이 쓸 문구이고, "다른 후보"는 검토 때 고르지 않은 것이다.

## G0 핵심 용어

여기서 고른 용어가 아래 모든 문구에 쓰입니다. 아래 후보는 추천 용어 기준입니다.

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G0-01 | 등록 완료 (IN_PROGRESS 표시명) | statusText · 배지 · 메일 | Registered | Complete · Up to date | CONTEXT: Active·Submit 금지. 'Complete'는 Item의 '입력 완료'와 겹칩니다 |
| G0-02 | 입력 필요 (INCOMPLETE 표시명) | statusText · heatText · 요약 | Needs input | Input required · Incomplete | '추가 필요'와 같은 꼴(Needs …)로 맞춥니다 |
| G0-03 | 지원 종료 (DONE 표시명) | statusText · heatText | Support ended | Ended · Closed | 'Closed'는 Project 종료와 겹칩니다 |
| G0-04 | 비활성 (DEACTIVATED 표시명) | statusText · heatText | Deactivated | Inactive · Disabled | System 사용 중지(Retired)와 구분됩니다 |
| G0-05 | 미완료 종료 | StatusBadge | Ended incomplete | Closed incomplete · Ended with gaps |  |
| G0-06 | 추가 전 (Registration 없음) | 배지 · 히트맵 · 메일 | Not added | Not yet added · Not registered | 'Not registered'는 '등록' 용어 규칙(ADR-0032)에 어긋납니다 |
| G0-07 | 추가 필요 | S1 · S3 요약 | Needs adding | To add · Add required |  |
| G0-08 | System 추가 (Registration 만들기) | 버튼 · 제목 | Add System | Add a System · New System |  |
| G0-09 | 정보 입력 (Input 채우기) | 버튼 · 동사 | Enter details | Fill in · Enter info |  |
| G0-10 | 남은 일 | S1 · S3 | To-do | Remaining work · Open tasks |  |
| G0-11 | Project 공통 (Scope P) | 전 화면 | Per Project | Project-wide · Common | 사용자 결정 2026-11-27. Per Revision과 짝 |
| G0-12 | Revision별 (Scope PR) | 전 화면 | Per Revision | By Revision · Revision-specific |  |
| G0-13 | 선행 / 선행 System | S4 · S5 | Predecessor | Prerequisite · Required System | CONTEXT의 영어 용어 그대로 |
| G0-14 | <후행>의 선행 시스템 (추천 사유) | recommendText · overviewTasks | Required by {successors} | Predecessor of {successors} · Needed by {successors} | PM이 이유를 바로 알 수 있습니다. 소유격 조사가 필요 없습니다 |
| G0-15 | 허브 (S3) | S1 안내 문구 | Project page | Hub · Project overview |  |
| G0-16 | Project System 현황 (S1 제목·메뉴) | 메뉴 · S1 | Project Systems | System Overview · Registration Overview |  |
| G0-17 | 시스템 현황 (S6 제목·메뉴) | 메뉴 · S6 | System Health | Health Status · System Status |  |
| G0-18 | 상태 체크 / 체크 | S6 | Health check / Check | Status check · Check |  |
| G0-19 | 전사 (ERP 값) | S3 · Project 추가 | ERP | Company · Corporate | 데이터 출처가 ERP라 그대로가 가장 분명합니다 |
| G0-20 | 미분류 (System Group 없음) | S1 · S3 · S4 | Ungrouped | Unclassified · Uncategorized | 'Category'는 Sub Category와 혼동(CONTEXT) |
| G0-21 | 진행 중 / 종료 (Project 상태) | S1 · S3 · S6 | Ongoing / Closed | In progress / Closed · Open / Closed | 'In progress'는 IN_PROGRESS 코드와 혼동됩니다 |
| G0-22 | 사용 중지 (System) | S4 · S5-E | Retired | Not in use · Discontinued |  |
| G0-23 | 발행된 버전 없음 / 미발행 | S4 · S5-E · S12 | Not published | Unpublished · No published version |  |
| G0-24 | 기본값 (Default Value) | SourceBadge · 이력 | Default | Default value · Preset |  |
| G0-25 | 연결 (Link) | SourceBadge · S12 | Linked | Link · Synced | 'Synced'는 Sync Query와 혼동 |
| G0-26 | 지원 기간 · 지원 시작일 · 지원 종료일 | S5 · S12 | Support period · Start · End | Support window · From · To · Coverage · Start · End |  |
| G0-27 | PRA 미정 | S1 · S3 · S5 · S12 | PRA not set | PRA TBD · No PRA Date |  |
| G0-28 | 날짜 형식 | antd en_US · 화면 전체 | 2026-05-15 (지금과 같음) | May 15, 2026 · 15/05/2026 | 표와 메일 정렬이 그대로 유지됩니다 |
| G0-29 | antd 기본 문구 (DatePicker·Pagination·Empty·Modal) | main.tsx:3·19 | ko_KR → en_US (전역) | PM 화면만 en_US, ADMIN은 ko_KR | 전역 교체가 단순합니다. ADMIN 화면의 antd 기본 문구도 영어가 됩니다 |
| G0-30 | D-N / N일 남음 / N일 지남 / 오늘 | S1 · S3 · S4 · 메일 | D-{n} / D+{n} / D-day | {n} days left / {n} days overdue / Due today · {n}d left / {n}d overdue / Today | 사용자 결정 2026-11-27 |
| G0-31 | 건 · 개 (수 세기) | 전 화면 | 숫자만 (3 Systems, 2 items) | 'count' 붙이기 · 괄호 숫자 (3) | 영어에는 단위 명사가 없어 명사 복수형으로 셉니다 |

## G1 공통 버튼 · 대화상자

여러 화면에 반복되는 짧은 문구. 한 번 고르면 모든 곳에 적용됩니다.

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G1-01 | 취소 | 대화상자 전체 | Cancel |  |  |
| G1-02 | 저장 | 대화상자 · S3 · S5 | Save |  |  |
| G1-03 | 삭제 | S3 · S5 메뉴 | Delete | Remove |  |
| G1-04 | 확인 | S5 대화상자 | OK | Got it |  |
| G1-05 | 추가 (대화상자 확인 버튼) | Revision 추가 · Item 선택 | Add |  |  |
| G1-06 | 선택 | 목록 선택 | Select | Choose |  |
| G1-07 | 적용 | 불러오기 | Apply |  |  |
| G1-08 | 편집 | S3 Project 카드 | Edit |  |  |
| G1-09 | 수정 / ✎ 수정 (Registration 열기) | S3 표 · 남은 일 | Edit | Open · Update |  |
| G1-10 | 보기 (비활성 Registration) | S3 표 | View | Open |  |
| G1-11 | + 추가 (빈 칸) | S3 매트릭스 · 선행 배지 | + Add |  |  |
| G1-12 | 접기 | 목록 | Show less | Collapse |  |
| G1-13 | 더 보기 | 이력 | Show more | Load more | 사용자 결정 2026-11-27 |
| G1-14 | ← 돌아가기 | 팝업 · S12 | ← Back | ← Go back |  |
| G1-15 | 전체 (필터 값) | S1 · S6 · S12 | All |  |  |
| G1-16 | 전체 팀 / 내 팀 | S1 · S6 · S12 | All teams / My team | Everyone / My team |  |
| G1-17 | 진행 중 Project | S1 · S6 | Ongoing Projects | Open Projects |  |
| G1-18 | (없음) | 이력 · 비교 | (none) | (empty) · — |  |
| G1-19 | 없음 (선행 열) | S4 | None | — |  |
| G1-20 | 목록이 비어 있습니다 | InputRenderer · InputForm | No options | The list is empty · Nothing to choose from |  |
| G1-21 | 목록을 가져오지 못했습니다 | InputRenderer · InputForm | Couldn't load the list | Failed to load options · List unavailable |  |
| G1-22 | 변경 이력이 남습니다 | S3 편집 · Revision 이름 | This change is recorded in history | Changes are logged · Change history is kept |  |
| G1-23 | 지원 기간의 기본 종료일입니다 | Project 추가 · 편집 | Default end of the support period | Used as the default support end · Support ends on this date by default |  |

## G2 상단 메뉴 · 레이아웃

AppLayout, router, useLeaveGuard. ADMIN 메뉴(System 목록 등)는 바꾸지 않습니다.

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G2-01 | Project System 현황 (메뉴) | AppLayout:8 | Project Systems |  | G0 용어 |
| G2-02 | 시스템 현황 (메뉴) | AppLayout:9 | System Health |  | G0 용어 |
| G2-03 | Project 추가 (메뉴) | AppLayout:10 | Add Project | New Project |  |
| G2-04 | 사용자 정보를 확인할 수 없습니다 | AppLayout:40 | We couldn't identify you | User information unavailable · Couldn't verify your user ID |  |
| G2-05 | 포털에서 다시 열어 주세요. | AppLayout:41 | Open this page again from the portal. | Reopen from the portal. · Please return to the portal and try again. |  |
| G2-06 | 팝업에서는 열 수 없는 화면입니다 | AppLayout:57 | This page can't be opened in a pop-up | Not available in a pop-up · Open this page outside the pop-up |  |
| G2-07 | 없는 화면입니다 | router:44·47 | Page not found | This page doesn't exist |  |
| G2-08 | 저장하지 않은 변경이 있습니다 | useLeaveGuard:24 | You have unsaved changes | Unsaved changes |  |
| G2-09 | 떠나면 변경 내용이 사라집니다. | useLeaveGuard:25 | If you leave, your changes will be lost. | Leaving discards your changes. |  |
| G2-10 | 저장하지 않고 떠나기 | useLeaveGuard:26 | Leave without saving | Discard and leave |  |
| G2-11 | 계속 편집 | useLeaveGuard:27 | Keep editing | Stay |  |
| G2-12 | 요청에 실패했습니다 ({status}) | api/client:47 | Request failed ({status}) | Something went wrong ({status}) · Server error ({status}) |  |

## G3 공용 컴포넌트

PM 화면과 S8 미리보기가 같이 씁니다. ADMIN 전용(QueryEditor, SampleProjectPicker, queryRejection)은 범위 밖.

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G3-01 | 선행 값 없음 · 선행 System에서 입력하세요 | InputRenderer:38 | Predecessor value missing · Fill it in the predecessor System | No value from the predecessor · Enter it in {predecessor} · Waiting for the predecessor value | 지금은 System 이름이 없어 1번은 코드 변경이 필요합니다 |
| G3-02 | 선행이 비활성 · 연결이 끊겼습니다 | InputRenderer:39 | Predecessor deactivated · Link broken | Predecessor is deactivated, so the link is cut · Link unavailable (predecessor deactivated) |  |
| G3-03 | 필수 입력 (placeholder) | InputRenderer:124·172 | Required | Required field · Enter a value |  |
| G3-04 | 쿼리 결과에서 고릅니다 | InputRenderer:172·186 | Choose from query results | Options come from a query · Loaded from query |  |
| G3-05 | 선택 (placeholder) | InputRenderer:172 | Select | Choose… |  |
| G3-06 | 목록에서 선택 | InputRenderer:184·282 | Choose from list | Pick from list · Select from list |  |
| G3-07 | (여러 개 선택) | InputRenderer:185 | (multiple) | (select any) · (you can pick several) |  |
| G3-08 | {a, b}을(를) 먼저 입력하세요 | InputRenderer:211 | Enter {a, b} first | Fill in {a, b} first · Needs {a, b} first | 조사 처리 제거 |
| G3-09 | {label} 조회 (aria) / 조회 | InputRenderer:318·323 | Look up {label} / Look up | Search {label} / Search · Fetch {label} / Fetch |  |
| G3-10 | 선택 없음 | InputRenderer:326 | Nothing selected | None selected |  |
| G3-11 | 미리보기에서는 검증하지 않음 | InputRenderer:396 (S8 미리보기) | Not checked in preview | Validation skipped in preview |  |
| G3-12 | 확인에 실패했습니다 | InputRenderer:397·399 | Check failed | Verification failed · Couldn't verify |  |
| G3-13 | 체크하면 확인을 실행합니다 | InputRenderer:417 | Ticking this runs a check | Checking this runs a verification · A check runs when you tick this |  |
| G3-14 | {text} 이동 (aria/툴팁) | ParentLink:18 | Go to {text} | Open {text} · {text} |  |
| G3-15 | {name} Project 현황으로 | ProjectHubLink:9 | {name} Project page | To {name} Project · Back to {name} | screens.md: 뒤로 가기로 읽히지 않게. 'Back to'는 피합니다 |
| G3-16 | 미발행 / 사용 중지 (선행 배지 사유) | PredecessorBadges:19 | Not published / Retired |  | G0 용어 |
| G3-17 | 선행 시스템: | PredecessorBadges:57 | Predecessors: | Requires: · Depends on: |  |
| G3-18 | 추가할 수 없음({reason}) | PredecessorBadges:64 | Can't add ({reason}) | Unavailable ({reason}) · Not addable ({reason}) |  |
| G3-19 | {name} (Revision별) | PredecessorBadges:94 | {name} (per Revision) |  |  |
| G3-20 | {done}/{total} 추가 ▾ | PredecessorBadges:104 | {done}/{total} added ▾ | {done} of {total} added ▾ |  |
| G3-21 | 이 선행에서 받을 값 {n}칸 (툴팁) | PredecessorBadges:127 | {n} fields waiting for this predecessor | {n} values come from this predecessor · Waiting on {n} values |  |
| G3-22 | 값 필요 {n} | PredecessorBadges:130 | {n} needed | Needs {n} · {n} missing |  |
| G3-23 | {from}에서 연결 · 읽기 전용 | SourceBadge:22 | Linked from {from} · read-only | From {from} · read-only · Synced from {from} · locked |  |
| G3-24 | 오류 / 경고 / 정상 (히트맵) | heatText:5-8 | Error / Warning / Healthy | Error / Warning / OK · Failed / Warning / Passing |  |
| G3-25 | {where}{ms}({date})까지 추가 필요 · {when} | recommendText:12 | Add by {ms} ({date}) · {when} | Due by {ms} ({date}) · {when} · {ms} ({date}) deadline · {when} |  |
| G3-26 | 기본 System (추천 사유) | recommendText:17 | Default System | Default for this Product Type |  |
| G3-27 | 알람 {ms} {due} | recommendText:18 | Reminder {ms} {due} | Alarm {ms} {due} · {ms} {due} |  |

## G4 S1 Project Systems

OverviewPage, OverviewTables, ProjectPickerDrawer, SystemPreviewDrawer, overviewTasks

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G4-01 | {그룹} 그룹 (범위 문구) | OverviewPage:127 | {group} group | Group: {group} |  |
| G4-02 | 조건에 맞는 Project가 없습니다. | OverviewPage:156·171 | No Projects match. | No matching Projects. · No Projects found. |  |
| G4-03 | 검색어나 필터를 바꾸거나, 필요한 Project를 추가하세요. | OverviewPage:157 | Change the search or filters, or add the Project you need. | Try another search or filter, or add a Project. · Adjust your search, or add a new Project. |  |
| G4-04 | 전체 Project 보기 / 전체 System 보기 | OverviewPage:159·175 | Show all Projects / Show all Systems | Clear filters · View all |  |
| G4-05 | 조건에 맞는 System이 없습니다. | OverviewPage:170 · S4:618 | No Systems match. | No matching Systems. |  |
| G4-06 | System 이름, Project 검색 또는 필터를 바꿔보세요. | OverviewPage:173 | Try another System name, Project search or filter. | Change the System name, Project search or filters. |  |
| G4-07 | System {n}개 · {진행 중/전체} Project 범위 · 내 팀 | OverviewPage:183-185 | {n} Systems · {Ongoing/All} Projects · My team | {n} Systems in {ongoing/all} Projects · My team |  |
| G4-08 | {진행 중/전체} Project {n}개 | OverviewPage:189 | {n} {ongoing/all} Projects | {Ongoing/All} Projects: {n} |  |
| G4-09 | System을 찾고, Project·Revision별로 정보를 입력하거나 필요한 Project에 추가하세요. | OverviewPage:200 | Find a System, enter its details per Project and Revision, or add it to a Project. | Find a System to fill in or add to Projects. · Search Systems, then enter details or add them to Projects. |  |
| G4-10 | Project를 찾고, 필요한 System을 추가하거나 정보를 입력하세요. | OverviewPage:201 | Find a Project, then add the Systems it needs or enter their details. | Find a Project to add Systems or enter details. · Search Projects, then add Systems or fill them in. |  |
| G4-11 | System 목록 / Project 목록 | OverviewPage:212·346 | Systems / Projects | System list / Project list |  |
| G4-12 | 현황 보기 기준 (aria) | OverviewPage:214 | View by | Group by |  |
| G4-13 | Project 기준 / System 기준 (탭) | OverviewPage:223 | By Project / By System | Projects / Systems · Project view / System view |  |
| G4-14 | System 검색 (aria) / System 이름으로 검색 | OverviewPage:233-234 | Search Systems / Search by System name | Find System / System name |  |
| G4-15 | Project 검색 (aria) | OverviewPage:253 | Search Projects |  |  |
| G4-16 | Project 이름·Code로 범위 좁히기 (선택) | OverviewPage:256 | Narrow by Project name or code (optional) | Filter by Project name or code (optional) |  |
| G4-17 | Project 이름, NickName 또는 Code로 검색 | OverviewPage:257 | Search by Project name, NickName or code | Project name, NickName or code |  |
| G4-18 | 아래 Project 검색·상태·팀 조건이 System 목록과 집계에 적용됩니다. | OverviewPage:266 | The Project search, status and team filters below apply to the System list and counts. | Project filters below also narrow the System list and totals. |  |
| G4-19 | 찾는 Project가 없다면 오른쪽 위에서 추가하세요. | OverviewPage:267 | Can't find a Project? Add it at the top right. | If a Project is missing, add it at the top right. |  |
| G4-20 | Project 상태 (aria) / 팀 (aria) | OverviewPage:272·282 | Project status / Team |  |  |
| G4-21 | 할 일 있는 System만 / 할 일 있는 Project만 | OverviewPage:295 | Only Systems with to-dos / Only Projects with to-dos | With to-dos only · Needs attention only |  |
| G4-22 | 상세 필터 / 상세 필터 적용 중 | OverviewPage:308 | More filters / More filters (on) | Advanced filters / Advanced filters on · Filters / Filters applied |  |
| G4-23 | System 필터 (aria) / System 전체 | OverviewPage:326·333 | System filter / All Systems |  |  |
| G4-24 | 선택한 범위의 System과 관련된 남은 일을 표시합니다. | OverviewPage:339 | Shows to-dos for the Systems in this range. | To-dos are limited to the selected Systems. |  |
| G4-25 | {n}개 (목록 수) | OverviewPage:348 | {n} | {n} total · {n} items |  |
| G4-26 | 현황 요약 | OverviewPage:358·365 | Summary | Status summary · At a glance |  |
| G4-27 | 현재 검색·필터 결과 기준입니다. | OverviewPage:363 | Based on the current search and filters. | Counts reflect your current filters. |  |
| G4-28 | Project 이름 → 허브 · Revision·상태 버튼 → 정보 입력 | OverviewPage:412 | Project name → Project page · Revision or status button → Enter details | Click a Project for its page, a status to enter details |  |
| G4-29 | Project 이름 → 허브 · System 보기 → 빠른 확인과 정보 입력 | OverviewPage:413 | Project name → Project page · View Systems → quick look and details | Click a Project for its page, View Systems for a quick look |  |
| G4-30 | 현재 범위에 입력·추가 요청이 없습니다. | OverviewTables:10 | Nothing to enter or add in this range. | No to-dos in this range. · All caught up in this range. |  |
| G4-31 | 정보 입력 / 추가하기 (카드 동사) | OverviewTables:22 | Enter details / Add | Fill in / Add · Enter details → / Add → |  |
| G4-32 | 남은 일 모두 보기 | OverviewTables:95 | Show all to-dos | View all to-dos |  |
| G4-33 | PRA Date · 기본 지원 종료일 (도움말 제목) | OverviewTables:115 | PRA Date · default support end | PRA Date as the default end date |  |
| G4-34 | 지원 종료일을 따로 정하지 않은 System은 Project의 PRA Date를 기본 종료일로 씁니다. 이 날짜가 지난 뒤 상태를 다시 계산하면 지원 종료가 되고, 필수 입력이 남아 있으면 미완료 종료로 표시합니다. | OverviewTables:117-119 | Systems without their own end date use the Project's PRA Date. After that date, they become Support ended, or Ended incomplete if required fields are still empty. | A System's support ends on the Project's PRA Date unless it has its own end date. Missing required fields then show as Ended incomplete. |  |
| G4-35 | 종료일을 따로 정한 System은 그 날짜를 따르고, 비활성 System은 비활성을 유지합니다. PRA 미정이면 기본 종료일이 없습니다. | OverviewTables:122-123 | Systems with their own end date follow it, and deactivated Systems stay deactivated. If PRA is not set, there is no default end date. | Own end dates win; deactivated stays deactivated; no PRA means no default end. |  |
| G4-36 | PRA Date 설명 (aria) | OverviewTables:128 · ProjectInfoCard:195 | About PRA Date | PRA Date help |  |
| G4-37 | 추가한 Revision 없음 | OverviewTables:192 | No Revisions added | No Revisions yet |  |
| G4-38 | 추가한 System이 없습니다. | OverviewTables:205 | No Systems added yet. | No Systems added. |  |
| G4-39 | PRA 경과 | OverviewTables:218 | PRA passed | Past PRA · PRA overdue |  |
| G4-40 | {name} System 보기 (aria) / System 보기 | OverviewTables:230-235 | View {name} Systems / View Systems | Systems in {name} / Systems |  |
| G4-41 | {name} System 추가 (aria) / System 추가 | OverviewTables:241-243 · Drawer:155 | Add System to {name} / Add System |  |  |
| G4-42 | {s} Project에 추가 (aria) / Project에 추가 | OverviewTables:312-316 | Add {s} to a Project / Add to Project | Add {s} to Projects / Add to Projects |  |
| G4-43 | 추가된 Project · Revision (열) | OverviewTables:322 | Added to (Project · Revision) | Projects · Revisions · Where added |  |
| G4-44 | Project 모두 보기 / Project 목록 접기 | OverviewTables:333-334 | Show all Projects / Show fewer Projects | View all / Show less |  |
| G4-45 | {s} {g} {rev} 정보 입력 (aria) | OverviewTables:349 | Enter details for {s} in {g} {rev} |  |  |
| G4-46 | 현재 범위에 추가된 Project가 없습니다. | OverviewTables:364 | Not added to any Project in this range. | No Projects in this range. |  |
| G4-47 | {s} · Project 선택 | ProjectPickerDrawer:63·67 | {s} · Choose a Project | Add {s} to… |  |
| G4-48 | System을 Project에 추가 (머리) | ProjectPickerDrawer:66 | Add System to a Project | Add to Project |  |
| G4-49 | 추가할 Project를 선택하세요. 이미 추가된 곳은 정보 입력으로 이동합니다. | ProjectPickerDrawer:70 | Choose a Project. Where it's already added, you'll go to Enter details. | Pick a Project. Already-added ones open their details. |  |
| G4-50 | 추가할 Project를 선택하세요. 다음 화면에서 Revision을 선택합니다. | ProjectPickerDrawer:71 | Choose a Project. You'll pick the Revision on the next screen. | Pick a Project, then a Revision. |  |
| G4-51 | 현재 Project 범위 · {전체/진행 중} · {내 팀/전체 팀} | ProjectPickerDrawer:74-75 | Current Project range · {All/Ongoing} · {My team/All teams} | Showing {All/Ongoing} · {My team/All teams} |  |
| G4-52 | 추가할 Project 검색 (aria) / Project 이름 또는 Code로 검색 | ProjectPickerDrawer:79-80 | Search Projects to add to / Search by Project name or code |  |  |
| G4-53 | 정보 입력으로 / 선택 | ProjectPickerDrawer:93 | Enter details / Select | Open / Select |  |
| G4-54 | 조건에 맞는 Project가 없습니다. 검색어나 목록의 Project 필터를 바꿔보세요. | ProjectPickerDrawer:122 | No Projects match. Change the search or the list's Project filters. | No matching Projects. Try another search. |  |
| G4-55 | {p} System 빠른 확인 (aria) / System 빠른 확인 (머리) | SystemPreviewDrawer:92·106 | Quick look at {p} Systems / Systems at a glance | {p} Systems / Quick view |  |
| G4-56 | 허브에서 전체 보기 | SystemPreviewDrawer:101 | See all on the Project page | Open Project page |  |
| G4-57 | {표시명} · 추가된 System에서 바로 정보를 입력하세요. | SystemPreviewDrawer:109 | {name} · Enter details straight from the added Systems. | {name} · Jump into any added System. |  |
| G4-58 | S1의 System 범위 적용 중 · {범위} | SystemPreviewDrawer:113 | Filtered to the System range from the list · {range} | Showing only: {range} |  |
| G4-59 | 전체 System은 허브에서 확인할 수 있습니다. | SystemPreviewDrawer:115 | See every System on the Project page. | All Systems are on the Project page. |  |
| G4-60 | {it} {sec} 정보 입력으로 (aria) / 정보 입력으로 | SystemPreviewDrawer:136-138 | Enter details for {it} {sec} / Enter details | Open {it} {sec} / Open |  |
| G4-61 | 선택한 범위에 추가된 System이 없습니다. / 아직 추가된 System이 없습니다. | SystemPreviewDrawer:148 | No Systems added in this range. / No Systems added yet. |  |  |
| G4-62 | 필수 {n}개 입력 필요 / 입력 필요 (사유) | overviewTasks:28 | {n} required fields left / Needs input | {n} required missing / Needs input · Fill {n} required fields / Needs input |  |
| G4-63 | 추가 필요 (사유 없을 때) | overviewTasks:38 | Needs adding |  | G0 용어 |

## G5 S3 Project page

ProjectHubPage, ProjectInfoCard, ProjectNewPage, RemainingWork, RevisionAddDialog, RevisionHeaders, HubSystemTable, hubRows

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G5-01 | 기본 (Default System 태그) | HubSystemTable:131 | Default | Default System |  |
| G5-02 | 필수 {n}개 | ProjectHubPage:34 | {n} required | {n} required left |  |
| G5-03 | {row} {rev 또는 Project 공통} 수정/보기/추가 (aria) | ProjectHubPage:53 | Edit/View/Add {row} {rev or Per Project} |  |  |
| G5-04 | {n}개 (표 개수) | ProjectHubPage:70 | {n} |  |  |
| G5-05 | Project System 현황으로 | ProjectHubPage:187 · SystemViewPage:500 | Project Systems | To Project Systems | ParentLink 글자(화살표 없음) |
| G5-06 | + Revision 추가 / + System 추가 | ProjectHubPage:198·202 | + Add Revision / + Add System |  |  |
| G5-07 | 추가된 System 검색 (aria) / System 찾기 | ProjectHubPage:222·232 | Search added Systems / Find System | Filter Systems / Find |  |
| G5-08 | 공통·Revision별 System 이름으로 검색 | ProjectHubPage:238 | Search per-Project and per-Revision Systems by name | System name |  |
| G5-09 | 검색어 지우기 | ProjectHubPage:252 | Clear search | Clear |  |
| G5-10 | 공통 {n}개 · Revision별 {m}개 | ProjectHubPage:256 | {n} per Project · {m} per Revision | Per Project {n} · Per Revision {m} |  |
| G5-11 | Project 공통 System (카드 제목) | ProjectHubPage:259 | Per-Project Systems |  |  |
| G5-12 | Revision과 관계없이 Project에 한 번 추가하는 System | ProjectHubPage:260 | Added once per Project, regardless of Revision | One per Project, shared by all Revisions |  |
| G5-13 | 상태 / 작업 (열) | ProjectHubPage:264-265 | Status / Action | Status / Actions |  |
| G5-14 | 공통 System에서 검색 결과가 없습니다 / 추가된 공통 System이 없습니다 | ProjectHubPage:269-270 | No per-Project Systems match / No per-Project Systems added |  |  |
| G5-15 | Revision별 System (카드 제목) | ProjectHubPage:277 | Per-Revision Systems |  |  |
| G5-16 | EVT0, EVT1처럼 개발 차수마다 추가하는 System. Revision이 없으면 먼저 [+ Revision 추가]로 만드세요 | ProjectHubPage:279 | Added for each build such as EVT0 or EVT1. If there's no Revision yet, create one with [+ Add Revision]. | One per Revision (EVT0, EVT1…). Add a Revision first if none exist. |  |
| G5-17 | Revision별 System 표 스크롤 (aria) | ProjectHubPage:288 | Per-Revision Systems table, scrollable |  |  |
| G5-18 | Revision별 System에서 검색 결과가 없습니다 | ProjectHubPage:293 | No per-Revision Systems match |  |  |
| G5-19 | 수정할 Revision의 [수정]을 선택하세요. 표 안에서 스크롤해도 System 이름과 Revision 머리글이 유지됩니다. | ProjectHubPage:320 | Choose [Edit] under the Revision you want to change. System names and Revision headers stay visible while you scroll. | Click [Edit] in a Revision column. Headers stay pinned while scrolling. |  |
| G5-20 | 종료일을 따로 정하지 않은 System은 이 Project의 PRA Date를 지원 종료일로 사용합니다. 그 날짜가 지나면 지원 종료로 바뀝니다. | ProjectInfoCard:35 | Systems without their own end date use this Project's PRA Date as their support end. After that date they change to Support ended. | Support ends on the PRA Date unless a System sets its own end date. |  |
| G5-21 | Project를 삭제할까요? | ProjectInfoCard:81 | Delete this Project? |  |  |
| G5-22 | Revision, 관련 팀, 팀별 과제명도 함께 지워집니다. | ProjectInfoCard:83 | Its Revisions, related teams and team aliases are deleted too. | This also removes Revisions, related teams and team aliases. |  |
| G5-23 | 추가된 System {n}건과 입력값도 함께 지워지며 되돌릴 수 없습니다. | hubRows:152 | {n} added Systems and their values are deleted too. This can't be undone. | This also deletes {n} Systems and their values, permanently. |  |
| G5-24 | PRA Date가 지났습니다 | ProjectInfoCard:121 | The PRA Date has passed | PRA Date passed |  |
| G5-25 | 종료 제안 | ProjectInfoCard:133 | Close this Project? | Consider closing · Suggest closing |  |
| G5-26 | 전사에서 PLM Project Code를 찾을 수 없음 · 편집에서 고치면 비교합니다 | ProjectInfoCard:140 | PLM Project Code not found in ERP · Fix it in Edit to compare | No ERP match for this PLM Project Code · Edit to fix |  |
| G5-27 | 전사 값과 다름 {n} | ProjectInfoCard:158 | Differs from ERP: {n} | {n} ERP differences · ERP mismatch {n} |  |
| G5-28 | 비교·재동기화 | ProjectInfoCard:161 | Compare & resync | Review differences · Resync |  |
| G5-29 | 진행으로 전환 / 종료로 전환 | ProjectInfoCard:172 | Mark as ongoing / Mark as closed | Reopen / Close Project · Set to Ongoing / Set to Closed |  |
| G5-30 | Project 삭제 / Project 메뉴 (aria) | ProjectInfoCard:174·182 | Delete Project / Project menu |  |  |
| G5-31 | 전사 값과 비교 (대화상자) | ProjectInfoCard:249 | Compare with ERP |  |  |
| G5-32 | 재동기화 | ProjectInfoCard:250 | Update from ERP | Resync |  |
| G5-33 | 고른 필드만 전사 값으로 바꿉니다. 나머지는 우리 값을 유지합니다. | ProjectInfoCard:257 | Only the fields you select are replaced with ERP values. The rest keep their current values. | Selected fields take the ERP value; others stay as they are. |  |
| G5-34 | 필드 / 우리 값 / 전사 값 (열) | ProjectInfoCard:278-280 | Field / Current value / ERP value | Field / Ours / ERP |  |
| G5-35 | Project 정보 수정 (대화상자) | ProjectInfoCard:327 | Edit Project details | Edit Project |  |
| G5-36 | 이미 다른 Project가 쓰는 코드입니다 | ProjectInfoCard:398 | Another Project already uses this code | This code is taken |  |
| G5-37 | 그 Project 열기 | ProjectInfoCard:399 · ProjectNewPage:325 | Open that Project |  |  |
| G5-38 | 이미 다른 Project가 쓰는 Project Code입니다 | ProjectNewPage:30 | Another Project already uses this Project Code |  |  |
| G5-39 | 이미 등록된 PLM Project Code입니다 | ProjectNewPage:31 | This PLM Project Code is already in use | A Project with this PLM Project Code exists | '등록' 단어 피함 |
| G5-40 | Project 추가 (제목) | ProjectNewPage:164 | Add Project | New Project |  |
| G5-41 | 전사 Project 검색 | ProjectNewPage:168 | Search ERP Projects | Find in ERP |  |
| G5-42 | {SEARCHED}으로 검색 | ProjectNewPage:173 | Search by PLM Project Name, PLM Project Code or Project NickName |  |  |
| G5-43 | 맞는 전사 Project가 없습니다 / 직접 입력 | ProjectNewPage:187-189 | No matching ERP Project / Enter manually | Not in ERP / Enter it yourself |  |
| G5-44 | 전체 {total}개 중 {k}개 표시 · {SEARCHED}을 입력해 좁히세요 | ProjectNewPage:202 | Showing {k} of {total} · Type a name or code to narrow | {k} of {total} shown · Refine your search |  |
| G5-45 | 전사 목록에 없음 · 직접 입력 | ProjectNewPage:232 | Not in ERP · Enter manually |  |  |
| G5-46 | 전사에서 찾을 수 없습니다 | ProjectNewPage:237 | Not found in ERP |  |  |
| G5-47 | 이 전사 Project는 이미 등록되어 있습니다 / 이미 등록된 Project 열기 | ProjectNewPage:243-246 | This ERP Project has already been added / Open the existing Project | Already added / Open it |  |
| G5-48 | 직접 입력 (LOCAL) | ProjectNewPage:256 | Manual entry (LOCAL) | Entered manually (LOCAL) |  |
| G5-49 | 전사 값 (Project NickName, Project Code, PRA Date는 고칠 수 있음) | ProjectNewPage:257 | ERP values (you can change Project NickName, Project Code and PRA Date) | From ERP · NickName, Code and PRA Date are editable |  |
| G5-50 | 남은 일 (aria·제목) / 남은 일 집계 (aria) | RemainingWork:58-79 | To-do / To-do counts |  |  |
| G5-51 | 현재 입력·추가 요청이 없습니다 | RemainingWork:85 | Nothing to enter or add right now | No to-dos · You're all caught up |  |
| G5-52 | {name} {target} 수정 / 추가하기 (aria) | RemainingWork:122·128 | Edit {name} {target} / Add {name} {target} |  |  |
| G5-53 | 추가하기 (버튼) | RemainingWork:145 | Add | Add now |  |
| G5-54 | {shown} / {all}개 표시 | RemainingWork:164 | Showing {shown} of {all} | {shown} / {all} |  |
| G5-55 | 모두 보기 ({all}개 · 기한 지남 {k}건) | RemainingWork:183 | Show all ({all} · {k} overdue) | View all {all} ({k} overdue) |  |
| G5-56 | 대문자로 바꾸고 공백을 없애 저장합니다 (evt 2 → EVT2) | RevisionAddDialog:12 | Saved in upper case without spaces (evt 2 → EVT2) | We save it uppercase, no spaces (evt 2 → EVT2) |  |
| G5-57 | 추가할 Revision (aria) / (전사 {erp}) / · 추가됨 | RevisionAddDialog:57-71 | Revision / (ERP {erp}) / · already added | Revision to add / (ERP: {erp}) / · added |  |
| G5-58 | Revision 추가 (대화상자) | RevisionAddDialog:86 · S4:458 | Add Revision |  |  |
| G5-59 | 목록에 없으면 입력 | RevisionAddDialog:97·135 | Not listed? Type it | Other (type a name) · Enter a name if it isn't listed |  |
| G5-60 | 예: EVT2 | RevisionAddDialog:141 | e.g. EVT2 |  |  |
| G5-61 | 추가하고 선택 | RevisionAddDialog:151 | Add and select | Add & use |  |
| G5-62 | {r}을(를) 삭제할까요? | RevisionHeaders:48 | Delete {r}? |  |  |
| G5-63 | 아직 Revision이 없습니다 · Revision별 System은 먼저 [+ Revision 추가]로 Revision을 추가한 뒤 System을 추가하세요 | RevisionHeaders:66 | No Revisions yet · Add one with [+ Add Revision] before adding per-Revision Systems | No Revisions yet. Add a Revision first. |  |
| G5-64 | Revision별로 추가된 System이 없습니다 · [+ System 추가]에서 추가하세요 | RevisionHeaders:67 | No per-Revision Systems yet · Add them with [+ Add System] | Nothing added per Revision yet. |  |
| G5-65 | 이름 변경 / {r} 메뉴 (aria) | RevisionHeaders:79·89 | Rename / {r} menu |  |  |
| G5-66 | Revision 이름 변경 / Revision 이름 | RevisionHeaders:126·134 | Rename Revision / Revision name |  |  |

## G6 S4 Add System

SystemAddPage, PredecessorDialog

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G6-01 | 추가할 System을 고르세요. Revision별 System은 Revision도 고릅니다. [정보 입력으로]를 누르면 입력 화면이 열리고, 저장해야 추가됩니다. | SystemAddPage:553 | Choose a System to add, and a Revision for per-Revision Systems. [Enter details] opens the form; the System is added when you save. | Pick a System (and Revision). It's added when you save the form. |  |
| G6-02 | System 추가 (제목) | SystemAddPage:545 | Add System |  |  |
| G6-03 | System 목록 / {n}개 | SystemAddPage:565-567 | Systems / {n} | System list / {n} |  |
| G6-04 | 전체 {n} / 추천 {m} (필터) | SystemAddPage:575-576 | All {n} / Recommended {m} | All {n} / Suggested {m} | CONTEXT: 제안·권장 금지 → Recommended |
| G6-05 | System 검색 및 필터 (aria) / System 이름 검색 | SystemAddPage:580-585 | Search and filter Systems / Search System name |  |  |
| G6-06 | 추가 단위 / 추가 단위 전체 | SystemAddPage:591-596·694 | Scope / All scopes | Added per / Any · Level / All levels | 값은 Per Project / Per Revision |
| G6-07 | System 이름이나 추가 단위·그룹 필터를 바꿔보세요. | SystemAddPage:620 | Try another System name, scope or group filter. | Change the name, scope or group filter. |  |
| G6-08 | {c} 선택 (aria) | SystemAddPage:650 | Select {c} |  |  |
| G6-09 | System · 설명 / 담당 / 선행 / 상태 / 이 Revision (열) | SystemAddPage:657-712 | System · Description / Owners / Predecessors / Status / This Revision | System / Owner / Requires / Status / This Revision |  |
| G6-10 | 전체 {n}개 중 {k}개 표시 | SystemAddPage:719 | Showing {k} of {n} |  |  |
| G6-11 | 이름순 · 선택한 System 바로 아래에서 다음 단계로 진행합니다. | SystemAddPage:720 | Sorted by name · Continue right below the System you select. | A–Z · Next steps appear under your selection. |  |
| G6-12 | 함께 추가 / (선행) | SystemAddPage:217·229 | Adding together / (predecessor) | Also adding / (required) |  |
| G6-13 | {c} 해제 (aria) / 해제 | SystemAddPage:261·267·527 | Reactivate {c} / Reactivate | Undo deactivation | 비활성 해제 = Reactivate |
| G6-14 | 필터에서 제외된 System의 선택을 해제했습니다. | SystemAddPage:342 | Cleared the selection because the System is filtered out. | Selection cleared (System no longer in the list). |  |
| G6-15 | {c} 선택. 바로 아래에서 Revision을 선택하세요. / 정보 입력으로 진행할 수 있습니다. | SystemAddPage:351-352 | {c} selected. Choose a Revision just below. / {c} selected. Continue to Enter details just below. |  |  |
| G6-16 | 비활성을 해제할까요? | SystemAddPage:408 | Reactivate this System? | Undo deactivation? |  |
| G6-17 | {c}: {user}님이 {date}에 비활성화했습니다. 해제하고 입력할까요? | SystemAddPage:409-411 | {c}: deactivated by {user} on {date}. Reactivate and enter details? | {user} deactivated {c} on {date}. Reactivate it? |  |
| G6-18 | 해제하고 입력 | SystemAddPage:412 | Reactivate and enter | Reactivate |  |
| G6-19 | {c} 추가 설정 (aria) | SystemAddPage:423 | Settings for adding {c} | {c} options |  |
| G6-20 | Project 전체에 한 번 추가합니다. Revision을 선택할 필요가 없습니다. | SystemAddPage:429 | Added once for the whole Project. No Revision needed. | Per Project: no Revision to choose. |  |
| G6-21 | Revision 선택 / 이 System을 추가할 Revision을 하나 고르세요. | SystemAddPage:434-436 | Choose a Revision / Pick the Revision to add this System to. |  |  |
| G6-22 | 이 Project에는 아직 Revision이 없습니다 | SystemAddPage:442 | This Project has no Revisions yet |  |  |
| G6-23 | {name}을 추가하고 선택했습니다. | SystemAddPage:471 | Added and selected {name}. |  |  |
| G6-24 | 정보 입력으로 → | SystemAddPage:515 · PredecessorDialog:42 | Enter details → | Continue → · Next → |  |
| G6-25 | Revision을 먼저 추가하세요 / Revision을 고르세요 | SystemAddPage:519 | Add a Revision first / Choose a Revision |  |  |
| G6-26 | 이 Revision에서는 비활성입니다 | SystemAddPage:524 | Deactivated for this Revision | This System is deactivated here |  |
| G6-27 | {project} · {rev}에 추가합니다 / {project} · Project 공통 | SystemAddPage:533-534 | Adding to {project} · {rev} / {project} · Per Project |  |  |
| G6-28 | 발행된 버전이 없어 함께 추가할 수 없습니다 / 사용 중지되어 함께 추가할 수 없습니다 | SystemAddPage:751-752 | Can't add it too: not published yet / Can't add it too: retired | No published version / Retired |  |
| G6-29 | 발행된 버전이 없음 / 사용 중지 | SystemAddPage:756-757 | Not published / Retired |  |  |
| G6-30 | 선행 System {a/b}이(가) 아직 추가되어 있지 않습니다. 정보 입력으로를 누르면 함께 추가할지 묻습니다 | SystemAddPage:776 | Predecessor {a/b} isn't added yet. You'll be asked whether to add it when you click Enter details. | Requires {a/b}, not added yet — we'll ask next. |  |
| G6-31 | {n}은(는) Revision별 System입니다. Revision이 생기면 Revision마다 추가해야 합니다 | SystemAddPage:785 | {n} is a per-Revision System. Add it for each Revision once Revisions exist. | {n} is per Revision; add it once a Revision exists. |  |
| G6-32 | 옵션에 없는 기본값 {n}건을 채우지 않았습니다 | SystemAddPage:874 · RegistrationPage:129 | Skipped {n} default values that aren't in the options | {n} defaults weren't filled (not in the list) |  |
| G6-33 | 확인에 실패한 체크 {n}건을 해제하고 추가했습니다 | SystemAddPage:876 | Added. {n} checks failed verification and were unticked. | Added, with {n} failed checks cleared |  |
| G6-34 | ← System 선택 | SystemAddPage:902 | ← Choose System | ← Back to Systems | 이전 단계 버튼이라 화살표 |
| G6-35 | 아직 저장 전입니다. 저장해야 추가됩니다 | SystemAddPage:906 | Not saved yet. The System is added when you save. | Unsaved · Save to add this System |  |
| G6-36 | 저장하고 다음 / 저장하고 추가 | SystemAddPage:917 | Save and next / Save and add | Save & continue / Save & add |  |
| G6-37 | 이 System 제외 / 나중에 입력 | SystemAddPage:922-924 | Skip this System / Enter later | Remove from plan / Do it later |  |
| G6-38 | {last}을(를) 추가하려고 선택하셨습니다. 먼저 함께 추가하기로 한 {step}을(를) 입력합니다({i}/{n}) | SystemAddPage:144 | You chose to add {last}. First, enter {step}, which you're adding with it ({i}/{n}). | Adding {last}: first fill in {step} ({i}/{n}). | 조사 처리 제거 |
| G6-39 | 함께 추가할 System을 선택하세요 | PredecessorDialog:41 | Choose Systems to add too | Add the required Systems? |  |
| G6-40 | {target}이(가) 정상적으로 동작하려면 아래 System도 {project}에 추가되어 있어야 합니다. | PredecessorDialog:49 | For {target} to work, these Systems must also be added to {project}. | {target} needs these Systems in {project}. |  |
| G6-41 | 추가되어 있지 않음 / 선택한 System | PredecessorDialog:60·64 | Not added / Your selection | Not added / Selected |  |
| G6-42 | {u}: 추가할 수 없음 ({reason}) | PredecessorDialog:72 | {u}: can't add ({reason}) |  |  |
| G6-43 | {left}을(를) 추가하지 않으면 {target}이(가) 정상 동작하지 않을 수 있습니다. 해당 System은 나중에 추가할 수도 있습니다. | PredecessorDialog:78 | Without {left}, {target} may not work properly. You can add it later. | {target} may not work without {left}. You can add it later. |  |

## G7 S5 Enter details

RegistrationPage, InputForm, CopyDialog, RegistrationHistory, ZoneBox

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G7-01 | 형식이 맞지 않습니다 | InputForm:52 | Invalid format | Doesn't match the required format |  |
| G7-02 | 4000바이트를 넘습니다 | InputForm:53 | Too long (max 4,000 bytes) | Longer than 4,000 bytes |  |
| G7-03 | 목록에 없는 값입니다 | InputForm:54 | Not one of the options | Value not in the list |  |
| G7-04 | 목록을 확인할 수 없습니다 | InputForm:55 | Couldn't check the options | Options unavailable |  |
| G7-05 | 값을 하나만 고를 수 있습니다 | InputForm:56 | Choose only one value | Only one value allowed |  |
| G7-06 | 같은 값이 두 번 있습니다 | InputForm:57 | Duplicate value | This value appears twice |  |
| G7-07 | 체크 값이 올바르지 않습니다 | InputForm:58 | Invalid checkbox value |  |  |
| G7-08 | 없는 Item입니다 / 없는 입력입니다 | InputForm:59-60 | Unknown Item / Unknown Input | Item not found / Input not found |  |
| G7-09 | 입력 항목이 없는 System입니다. 추가만으로 등록 완료됩니다. | InputForm:64 | This System has no inputs. Adding it makes it Registered. | Nothing to fill in. It's Registered once added. |  |
| G7-10 | {s}에서 입력 → / {s} 추가 → | InputForm:120·127 | Enter in {s} → / Add {s} → | Go to {s} → / Add {s} → |  |
| G7-11 | 저장됨 ✓ | InputForm:362 | Saved ✓ |  |  |
| G7-12 | 필수 {n}개 남음 / 필수 입력 완료 (aria) | InputForm:388-391 | {n} required left / All required fields filled | {n} required to go / Required done |  |
| G7-13 | {label} 이름 / {label} 추가 | InputForm:429-467 | {label} name / Add {label} |  | {label}은 ADMIN이 정한 Section 이름(데이터) |
| G7-14 | 이미 추가한 이름입니다. 다른 이름을 입력하세요. | InputForm:472 | That name is already added. Enter a different one. | Name already used. |  |
| G7-15 | 최소 {min}개 · {label} {n}개 | InputForm:538 | At least {min} · {n} {label} | Min {min} · {n} added |  |
| G7-16 | 추가한 {label} 없음 / 위에서 이름을 입력해 추가하세요 | InputForm:573-575 | No {label} yet / Type a name above to add one |  |  |
| G7-17 | {label} {min}개 이상 필요 | InputForm:581 | Add at least {min} {label} | Needs {min} or more {label} |  |
| G7-18 | 목록에 없음 (Item 배지) | InputForm:620 | Not in list | Not in options |  |
| G7-19 | 입력 필요 {n} / 입력 완료 (Item 카드) | InputForm:623 | {n} to fill / Done | Needs input {n} / Filled · {n} missing / Complete | Item 단위라 '입력 완료'를 따로 씁니다(CONTEXT) |
| G7-20 | {item} 삭제 (aria) | InputForm:643 | Remove {item} | Delete {item} |  |
| G7-21 | + {type} 선택 / {type} 선택 | InputForm:705-709 | + Choose {type} / Choose {type} |  |  |
| G7-22 | 선행에서 연결되어 불러오지 않는 칸 | CopyDialog:22 | Linked from a predecessor, so not copied | Skipped: linked from predecessor |  |
| G7-23 | 선행 값이 있어 불러오지 않는 칸 | CopyDialog:23 | Has a predecessor value, so not copied | Skipped: prefilled from predecessor |  |
| G7-24 | 이 버전에 없는 Input | CopyDialog:24 | Input not in this version | Not in this version |  |
| G7-25 | 기존 값을 덮어쓸까요? | CopyDialog:51 | Overwrite existing values? | Replace current values? |  |
| G7-26 | 입력되어 있는 {n}칸을 불러온 값으로 바꿉니다. | CopyDialog:52 | {n} filled fields will be replaced with the copied values. | This replaces {n} existing values. |  |
| G7-27 | 덮어쓰기 | CopyDialog:53 | Overwrite | Replace |  |
| G7-28 | 다른 Project에서 불러오기 | CopyDialog:64 · RegistrationPage:232 | Copy from another Project | Import from another Project |  |
| G7-29 | 같은 System을 추가한 다른 Project에서 값을 가져옵니다. 적용하면 화면에 채워지고, [저장]해야 반영됩니다. | CopyDialog:73 | Copies values from another Project that has this System. Applying fills the form; click [Save] to keep them. | Fill this form from another Project. Nothing is saved until you click [Save]. |  |
| G7-30 | 이 System이 다른 Project에 추가되어 있지 않아 불러올 값이 없습니다. | CopyDialog:79 | No other Project has this System, so there's nothing to copy. | Nothing to copy yet. |  |
| G7-31 | 상태 / 버전 (열) | CopyDialog:90-94 | Status / Version |  |  |
| G7-32 | {where} 미리보기 (aria) / 미리보기 | CopyDialog:101-107 | Preview {where} / Preview |  |  |
| G7-33 | 가져올 칸 {a} · 덮어쓰는 칸 {b} · 추가할 Item {c} | CopyDialog:119 | {a} to copy · {b} to overwrite · {c} Items to add | Copy {a} · Overwrite {b} · New Items {c} |  |
| G7-34 | 목록에 없어 가져오지 않는 Item {n}개: {names} | CopyDialog:128 | {n} Items not copied (not in the list): {names} | Skipped {n} Items: {names} |  |
| G7-35 | {text} {n}개: {cells} | CopyDialog:136 | {text} ({n}): {cells} |  |  |
| G7-36 | 생성 / 값 저장 / Item 변경 / 버전 적용 / 연결 값 변경 | RegistrationHistory:10-14 | Created / Values saved / Items changed / Version applied / Linked value changed |  |  |
| G7-37 | 선행 비활성 / 선행 해제 / 선행 삭제 | RegistrationHistory:15-17 | Predecessor deactivated / Predecessor reactivated / Predecessor deleted |  |  |
| G7-38 | PRA Date 변경 / MTO 변경 / Revision 추가 / Revision 삭제 / 지원 기간 | RegistrationHistory:18-23 | PRA Date changed / MTO changed / Revision added / Revision deleted / Support period |  |  |
| G7-39 | 수동 / 날짜 (상태 변경 사유) | RegistrationHistory:24-25 | By user / By date | Manual / Date |  |
| G7-40 | 불러오기 / 기본값 / 연결 / 선행 값 복사 (값 출처) | RegistrationHistory:29-32 | Copied / Default / Linked / Prefilled | Copy / Default / Link / Prefill |  |
| G7-41 | 직접 추가 / 기본 System / 선행으로 함께 추가 (추가 방식) | RegistrationHistory:36-38 | Added manually / Default System / Added as a predecessor | Manual / Default / With successor |  |
| G7-42 | {where}: {old} → {new} | RegistrationHistory:46 | {where}: {old} → {new} |  |  |
| G7-43 | 추가 방식: {x} | RegistrationHistory:51 | Added: {x} | How it was added: {x} |  |
| G7-44 | 상태: {from} → {to} | RegistrationHistory:53 | Status: {from} → {to} |  |  |
| G7-45 | Item 추가: {x} / Item 삭제: {x} | RegistrationHistory:55 | Item added: {x} / Item deleted: {x} |  |  |
| G7-46 | 비활성화 / 비활성 해제 | RegistrationHistory:57 · RegistrationPage:256·333 | Deactivate(d) / Reactivate(d) |  | 이력은 과거형, 메뉴는 동사 |
| G7-47 | 지원 기간: {a} → {b} / 버전: {a} → {b} | RegistrationHistory:59-61 | Support period: {a} → {b} / Version: {a} → {b} |  |  |
| G7-48 | 이력이 없습니다 | RegistrationHistory:81 | No history yet | No changes recorded |  |
| G7-49 | 시각 / 사용자 / 내용 (열) | RegistrationHistory:90-92 | Time / User / Change | When / Who / What |  |
| G7-50 | 삭제할 수 없습니다 | RegistrationPage:152 | This System can't be deleted | Can't delete |  |
| G7-51 | 직접 입력하거나 불러온 값이 있는 System은 ADMIN만 지울 수 있습니다. | RegistrationPage:153 | Only an ADMIN can delete a System with values you entered or copied. | It has entered values, so only an ADMIN can delete it. |  |
| G7-52 | 이 Project{의 rev}에서 {s}을(를) 삭제할까요? | RegistrationPage:163 | Delete {s} from this Project{ ({rev})}? | Remove {s} from {rev}? |  |
| G7-53 | 값, Item, 변경 이력이 함께 지워지고 되돌릴 수 없습니다. | RegistrationPage:166 | This deletes values, Items and history. It can't be undone. | Its values, Items and history are deleted permanently. |  |
| G7-54 | {s}의 값을 Link로 받는 후행 {n}건은 연결이 끊깁니다: {list} | RegistrationPage:169 | {n} successors that link to {s} will lose the link: {list} | Links break for {n} successors: {list} |  |
| G7-55 | 저장하지 않은 변경을 먼저 저장하세요 (툴팁) | RegistrationPage:227·235 | Save your changes first | Save unsaved changes first |  |
| G7-56 | 다른 Project와 비교 | RegistrationPage:240 | Compare with other Projects | Compare |  |
| G7-57 | 변경 이력 / 입력으로 돌아가기 | RegistrationPage:245-248 | History / Back to form | Change history / Back to details |  |
| G7-58 | 비활성화할까요? | RegistrationPage:261 | Deactivate this System? |  |  |
| G7-59 | 비활성화하면 이 Project의 지원 대상에서 빠집니다. 언제든 해제할 수 있습니다. | RegistrationPage:263 | Deactivating removes it from this Project's support. You can reactivate it any time. | It stops being supported here until you reactivate it. |  |
| G7-60 | 더보기 (aria, ⋯ 메뉴) | RegistrationPage:273 | More actions | More |  |
| G7-61 | 이 Revision에 {p}이(가) 필요 없으면 추가한 뒤 비활성화하세요 (툴팁) | RegistrationPage:294 | If this Revision doesn't need {p}, add it and then deactivate it | Not needed? Add {p}, then deactivate it |  |
| G7-62 | {rev}에 {p}이(가) 추가되지 않았습니다({s}의 선행 시스템) | RegistrationPage:296 | {p} isn't added to {rev} (required by {s}) | {rev} is missing {p}, required by {s} |  |
| G7-63 | 추가하러 가기 → | RegistrationPage:304 | Add it → | Go add → |  |
| G7-64 | 이 System은 기본 System으로 자동 추가되었습니다 | RegistrationPage:313 | This System was added automatically as a Default System | Auto-added as a Default System |  |
| G7-65 | 비활성 상태입니다 / {user}님이 {date}에 비활성화했습니다 | RegistrationPage:319-324 | This System is deactivated / Deactivated by {user} on {date} |  |  |
| G7-66 | 저장했지만 확인에 실패해 체크를 해제했습니다: {list} | RegistrationPage:351 | Saved, but these checks failed verification and were unticked: {list} | Saved. Unticked failed checks: {list} |  |
| G7-67 | ✓ 저장했습니다 · 등록 완료 상태입니다 | RegistrationPage:429 | ✓ Saved · Registered | ✓ Saved · Status: Registered · ✓ All set · Registered |  |
| G7-68 | 저장했습니다 · 필수 항목 {n}개가 남았습니다 / 저장했습니다 | RegistrationPage:431-432 | Saved · {n} required fields left / Saved |  |  |
| G7-69 | 첫 빈 칸으로 이동 | RegistrationPage:438 | Go to first empty field | Next empty field |  |
| G7-70 | Project로 돌아가기 | RegistrationPage:443 | Back to Project page | Back to Project |  |
| G7-71 | 지원 기간 / 지원 시작일 / 지원 종료일 (aria) | RegistrationPage:466-476 | Support period / Support start / Support end |  |  |
| G7-72 | 비우면 PRA Date {date} / 비우면 종료일 없음 (PRA 미정) | RegistrationPage:484-485 | Defaults to PRA Date {date} / No default end (PRA not set) | Blank = PRA Date {date} / Blank = no end date (PRA not set) |  |
| G7-73 | 기간 저장 | RegistrationPage:489 | Save period | Save dates |  |

## G8 S5-E 팝업 진입

EmbedEntryPage

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G8-01 | 발행된 버전 없음 / 사용 중지 | EmbedEntryPage:11-12 | Not published / Retired |  | G0 용어 |
| G8-02 | Project {code}을(를) 찾을 수 없습니다 | EmbedEntryPage:17 | Project {code} not found | Can't find Project {code} |  |
| G8-03 | System {code}을(를) 찾을 수 없습니다 | EmbedEntryPage:18·68 | System {code} not found | Can't find System {code} |  |
| G8-04 | Revision별 System이라 Revision이 필요합니다 | EmbedEntryPage:19 | This is a per-Revision System, so a Revision is required | Revision required for this System |  |
| G8-05 | {name}은(는) 추가할 수 없습니다({reason}) | EmbedEntryPage:59 | {name} can't be added ({reason}) |  |  |
| G8-06 | {rev}은(는) 이 Project에 아직 없습니다. 저장하면 Revision과 그 Revision의 기본 System이 함께 추가됩니다 | EmbedEntryPage:82 | {rev} doesn't exist in this Project yet. Saving adds the Revision and its Default Systems. | Saving creates {rev} and its Default Systems. |  |
| G8-07 | 다른 사용자가 먼저 추가했습니다 | EmbedEntryPage:90 | Someone else added it first | Another user already added this |  |

## G9 S12 System view

SystemViewPage

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G9-01 | PRA 미정 (지원 기간 칸) | SystemViewPage:41 | PRA not set |  | G0 용어 |
| G9-02 | 상태 (aria) / 전체 / 전체 · 내 팀 | SystemViewPage:129-145 | Status / All / All · My team |  |  |
| G9-03 | 표시할 Input | SystemViewPage:149 | Inputs to show | Columns to show |  |
| G9-04 | 선택 {n}건 비교 / 비교 선택 (aria) | SystemViewPage:173·187 | Compare {n} selected / Select to compare |  |  |
| G9-05 | 상태 / 버전 / 지원 기간 (열) | SystemViewPage:203-212 | Status / Version / Support period |  |  |
| G9-06 | 0개 (빈 Section) | SystemViewPage:219 | 0 | None |  |
| G9-07 | 행 = 이 System을 추가한 Project·Revision 전체 · 고른 Input 열은 브라우저에 기억 · Item별 Input Group은 Item 목록으로 요약 | SystemViewPage:228 | Rows: every Project and Revision with this System · Your column choice is remembered in this browser · Per-Item Input Groups show as Item lists | One row per Project/Revision · Columns are saved in your browser |  |
| G9-08 | 해당 버전(v{n})에 없음 / Item 없음 | SystemViewPage:239-240 | Not in v{n} / No Items |  |  |
| G9-09 | 연결 (배지) | SystemViewPage:249 | Linked |  | G0 용어 |
| G9-10 | {section} · 같은 이름의 Item끼리 비교 | SystemViewPage:301 | {section} · Items compared by name | {section} · matched by Item name |  |
| G9-11 | 비교 대상 / 기준 · {label} · v{n} | SystemViewPage:317-320 | Compared / Base · {label} · v{n} | Comparing / Baseline · {label} · v{n} |  |
| G9-12 | {label} 제외 (aria) | SystemViewPage:329 | Remove {label} |  |  |
| G9-13 | + 비교 대상 | SystemViewPage:343-345 | + Add to compare | + Compare with |  |
| G9-14 | 차이만 보기 | SystemViewPage:355 | Differences only | Show differences only |  |
| G9-15 | 다른 값 {a} · 한쪽에만 있는 Item {b} | SystemViewPage:359 | {a} different values · {b} Items on one side only | Diffs {a} · Unmatched Items {b} |  |
| G9-16 | 비교할 Project를 고르세요 / 비교할 Project를 추가하세요 | SystemViewPage:364-370 | Choose Projects to compare / Add Projects to compare |  |  |
| G9-17 | 첫 열이 기준(칩을 눌러 변경) · 기준과 다른 칸을 강조 · Input Key로 행을 맞추므로 버전이 달라도 비교 가능 · 값을 누르면 그 Project의 입력 화면 | SystemViewPage:442 | The first column is the base (click a chip to change it) · Cells that differ are highlighted · Rows match by Input Key, so different versions compare · Click a value to open that Project's form | Base is column 1 · Differences highlighted · Click a value to open it |  |
| G9-18 | 담당 {owners} / 없음 / 현재 v{n} / 미발행 | SystemViewPage:487-488 | Owners: {owners} / none / Current v{n} / Not published |  |  |
| G9-19 | / System 기준 (경로) | SystemViewPage:502 | / By System | / System view |  |
| G9-20 | Project 목록 · {n} / 값 비교 (탭) | SystemViewPage:531-534 | Projects · {n} / Compare values |  |  |

## G10 S6 System Health

HealthPage, HeatTable, CellDrawer

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G10-01 | 체크 결과 실패 / 체크 기준 확인 필요 / 필수 입력이 빈 건 | HealthPage:22-24 | Check failed / Check needs review / Required fields empty | Failing / Needs a look / Missing required input |  |
| G10-02 | 체크 정상 또는 체크 없음 / 지원 기간 종료 / 수동 비활성 | HealthPage:25-27 | Check passed or no check / Support period ended / Deactivated manually |  |  |
| G10-03 | Project 필터 (aria) / Project 전체 | HealthPage:99-104 | Project filter / All Projects |  |  |
| G10-04 | System 범위 / System 필터 (aria) / System 전체 | HealthPage:137-150 | Systems / System filter / All Systems | System range / System filter / All Systems |  |
| G10-05 | 시스템 현황 (제목) | HealthPage:166 | System Health |  | G0 용어 |
| G10-06 | Project별 System 상태를 비교하고, 확인이 필요한 항목을 빠르게 찾아보세요. | HealthPage:167 | Compare System status across Projects and spot what needs attention. | See every Project's System status at a glance. |  |
| G10-07 | 체크 {time} · 매시간 | HealthPage:170 | Checked {time} · hourly | Last check {time} · runs hourly |  |
| G10-08 | 상태별 건수 (aria) / 건 | HealthPage:179·194 | Count by status / (단위 없음) |  |  |
| G10-09 | 오류 보기 → / 경고 보기 → | HealthPage:209 | View errors → / View warnings → |  |  |
| G10-10 | 오류 {a}건과 경고 {b}건이 있습니다. | HealthPage:213 | {a} errors and {b} warnings. | There are {a} errors and {b} warnings. |  |
| G10-11 | Project별 System 상태 (aria) / Project 단위 / Revision 단위 (탭) | HealthPage:217-220 | System status by Project / By Project / By Revision |  |  |
| G10-12 | 추가된 System 기준 · 요약 칸을 누르면 그 상태만 필터 | HealthPage:224 | Added Systems only · Click a summary tile to filter by that status | Click a count to filter |  |
| G10-13 | Project {a}개 · System {b}개 | HealthPage:228 | {a} Projects · {b} Systems |  |  |
| G10-14 | Project 열 고정 · 보이는 Project 중 아무도 안 쓰는 System 열은 숨김 · PR 칸 = Revision 중 가장 나쁜 상태 · 정상에는 체크 쿼리 없는 등록 완료 포함 | HealthPage:230 | Project column pinned · Systems no visible Project uses are hidden · A per-Revision cell shows its worst Revision · Healthy includes Registered with no check | Unused System columns hidden · PR cells show the worst Revision |  |
| G10-15 | 범례 (aria) | HealthPage:262 | Legend |  |  |
| G10-16 | 칸 우선순위: 오류 > 경고 > 입력 필요 > 정상 > 지원 종료 > 비활성 | HealthPage:267 | Cell priority: Error > Warning > Needs input > Healthy > Support ended > Deactivated |  |  |
| G10-17 | 알 수 없는 오류 | HealthPage:292 | Unknown error |  |  |
| G10-18 | 지금 체크 / 체크 중 {d}/{t} / 전체 체크 실패: {msg} | HealthPage:306-317 | Check now / Checking {d}/{t} / Full check failed: {msg} | Run check / Running {d}/{t} / Check failed: {msg} |  |
| G10-19 | 체크 없음 / {n}회 연속 | HeatTable:66-68 | No check / {n} in a row | No check / {n}× in a row |  |
| G10-20 | 보여줄 Project가 없습니다 | HeatTable:97 | No Projects to show |  |  |
| G10-21 | Project 공통 (P) / Revision별 (PR) / 공통 | HeatTable:117-178 | Per Project (P) / Per Revision (PR) / Per Project |  |  |
| G10-22 | {c}: 추가 전 (aria) / 마지막 체크 {time} | HeatTable:188-219 · CellDrawer:83 | {c}: Not added / Last checked {time} |  |  |
| G10-23 | · Project 공통 / · Revision별 | CellDrawer:41 | · Per Project / · Per Revision |  |  |
| G10-24 | 체크 이력 / 입력 화면 / 다시 체크 | CellDrawer:88-99 | Check history / Open form / Check again | History / Enter details / Re-run check |  |
| G10-25 | 다시 체크: {status} · {msg} | CellDrawer:104 | Check again: {status} · {msg} | Re-check: {status} · {msg} |  |
| G10-26 | 체크 이력이 없습니다 | CellDrawer:125 | No check history yet |  |  |

## G11 백엔드 메시지 (PM 화면에 나오는 것)

API 오류 message와 Action·Health 결과. ADMIN 전용 API 메시지는 범위 밖.

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G11-01 | 요청 형식을 확인하세요 | api/errors:50 | Invalid request | Check the request format |  |
| G11-02 | 사용자 정보를 확인할 수 없습니다 | auth/adapter:48 | We couldn't identify you |  | G2와 같은 문구 |
| G11-03 | ADMIN 권한이 필요합니다 | auth/adapter:53 | ADMIN access required |  |  |
| G11-04 | Project가 없습니다 / Revision이 없습니다 / System이 없습니다 / Registration이 없습니다 | projects · revisions · runtime · registrations | Project not found / Revision not found / System not found / Registration not found |  |  |
| G11-05 | 이미 다른 Project가 쓰는 코드입니다 / … PLM Project Code입니다 | projects:67·79 | Another Project already uses this code / … this PLM Project Code |  |  |
| G11-06 | 없는 팀입니다 | projects:54 | Unknown team | Team not found |  |
| G11-07 | 전사 값은 고칠 수 없습니다 | projects:90 | ERP values can't be changed | This field comes from ERP and is locked |  |
| G11-08 | 이름이 비어 있습니다 / PRA Date를 입력하세요 | projects:126·180 | Name is empty / Enter a PRA Date |  |  |
| G11-09 | 재동기화할 수 없는 필드입니다 | projects:228 | This field can't be resynced |  |  |
| G11-10 | 전사에서 이 Project의 PLM 코드를 찾을 수 없습니다 / 전사에 없는 PLM Project Code입니다 | projects:233·147 | This Project's PLM code isn't in ERP / This PLM Project Code isn't in ERP |  |  |
| G11-11 | 없는 확장 속성입니다 | projects:200 | Unknown extra attribute | Unknown attribute |  |
| G11-12 | 전사 Project가 없습니다 | erp:26 | ERP Project not found |  |  |
| G11-13 | 이미 있는 Revision 이름입니다 / Revision 이름을 입력하세요 / … UTF-8 50바이트 이내로 입력하세요 | revisions:28-42 · embed:79 | A Revision with this name exists / Enter a Revision name / Revision names can be up to 50 bytes (UTF-8) |  |  |
| G11-14 | 추가할 대상을 확인하세요 / System이나 Project가 없습니다 | registration_plans · registrations:430 | Check what you're adding / System or Project not found |  |  |
| G11-15 | 이미 추가된 System입니다 | registrations:488 (api.md 예시) | This System is already added | Already added |  |
| G11-16 | 발행된 버전이 없는 System입니다 / 사용 중지된 System은 새로 추가할 수 없습니다 | registrations:464-466 | This System has no published version / Retired Systems can't be added |  |  |
| G11-17 | 입력값을 확인하세요 (api.md 예시) | registrations:619·635 | Check your input | Some values are invalid |  |
| G11-18 | 시작일은 종료일보다 늦을 수 없습니다 | registrations:804 | The start date can't be after the end date |  |  |
| G11-19 | 비활성인 System은 수정할 수 없습니다 / 이미 비활성입니다 | registrations:845·1110 | A deactivated System can't be edited / Already deactivated |  |  |
| G11-20 | 삭제할 수 없는 Registration이 있습니다 / 직접 입력한 값이 있는 Registration은 ADMIN만 지울 수 있습니다 | registrations:1060·1093 | Some Systems can't be deleted / Only an ADMIN can delete a System with entered values |  | 화면에서는 Registration을 System 이름으로 부릅니다 |
| G11-21 | 잘못된 cursor입니다 | registrations · health | Invalid cursor |  |  |
| G11-22 | 참조하는 입력이 비어 있습니다 | registrations:783 · runtime:70 | A field this depends on is empty | Referenced input is empty |  |
| G11-23 | 불러올 Registration이 없습니다 / 같은 System의 다른 Registration에서만 불러올 수 있습니다 | copy_values:71-76 | Nothing to copy from / You can only copy from the same System in another Project |  |  |
| G11-24 | Project를 찾을 수 없습니다 / System을 찾을 수 없습니다 | embed:33-36 | Project not found / System not found |  |  |
| G11-25 | 실행 대상을 확인하세요 / System 버전이 없습니다 / 발행된 버전이 아닙니다 / Input이 없습니다 / Sub Category Section이 없습니다 | api/runtime | Check the target / System version not found / Not a published version / Input not found / Sub Category Section not found |  |  |
| G11-26 | 확인 결과가 없습니다 / 확인 쿼리 실행 실패: {e} / 확인 쿼리의 STATUS가 OK/FAIL이 아닙니다: {x} | services/runtime:154-161 (Checkbox) | The check returned no result / Check query failed: {e} / Check query STATUS must be OK or FAIL: {x} |  |  |
| G11-27 | 등록되지 않은 플러그인입니다: {x} / 플러그인 실행 실패: {e} / 잘못된 결과: {x} | services/runtime:169-183 | Unknown plugin: {x} / Plugin failed: {e} / Invalid result: {x} |  |  |
| G11-28 | 목록이 있는 Sub Category Section이 아닙니다 | services/runtime:190 | This Sub Category Section has no list |  |  |
| G11-29 | 확인했습니다 / …로 시작하지 않습니다 / (로컬) 접두어 확인 / 확인할 값 | actions/dev_fake (로컬 전용) | Verified / Doesn't start with … / (local) prefix check / Value to check |  |  |
| G11-30 | Jira 프로젝트를 찾을 수 없습니다: {k} / Jira 응답 {s} / Jira 연동 계정에 … / Jira 프로젝트 admin 확인 / Jira 프로젝트 키 | actions/jira_admin | Jira project not found: {k} / Jira responded {s} / The Jira integration account … / Jira project admin check / Jira project key |  | Action 이름·설명은 S5 체크박스 옆에 보입니다 |
| G11-31 | 상태 체크 대상이 아닙니다 | services/health:201 (S6 다시 체크) | This isn't a health check target | Not checked (no health check) |  |
| G11-32 | 문제 없음 / 체크 쿼리 실행 실패: {e} / 알 수 없는 STATUS {x} | engine/health:15-27 (S6 메시지) | No issues / Check query failed: {e} / Unknown STATUS {x} |  |  |
| G11-33 | id 목록이 잘못되었습니다 | api/health:22 | Invalid id list |  |  |
| G11-34 | 비교 대상을 확인하세요 | system_view:160 | Check what you're comparing | Invalid comparison selection |  |
| G11-35 | 작업이 없습니다 / 중단됨 | job_runner (S6 지금 체크) | Job not found / Stopped |  |  |
| G11-36 | 쿼리 규약을 위반했습니다 / 쿼리 타임아웃으로 DB 연결이 끊겼습니다 | engine/query_executor:60-76 (S4·S5 목록, S6 지금 체크) | The query could not run / The query timed out and the DB connection was closed |  | P9zze 완료 뒤 독립 검토로 추가(2026-12-01). ADMIN 화면은 `reason`으로 한국어 문구를 만든다 |

## G12 알람 메일 [등록 알림]

services/alarms.py · 수신: Project 생성자, 등록한 사람, System Owner

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G12-01 | [등록 알림] {where} · {system} {ms} D-{n} (제목) | alarms:171 | [Action needed] Add {system} to {where} by {ms} (D-{n}) | [Reminder] {where} · {system} {ms} D-{n} · [Registration reminder] {where} · {system} {ms} D-{n} |  |
| G12-02 | {where}의 {system} 등록을 확인해 주세요. | alarms:174 | Please add or complete {system} for {where}. | Please check {system} for {where}. · {system} needs to be added to {where}. |  |
| G12-03 | Milestone {ms}: {date} ({n}일 남음) | alarms:175 | Milestone {ms}: {date} (D-{n}) |  |  |
| G12-04 | 상태: {추가 전 / 입력 필요 N건} | alarms:172·176 | Status: {Not added / Needs input ({n} fields)} | Status: {Not added / {n} fields to fill} |  |
| G12-05 | 선행 System: / - {name} (Revision별): / · 등록: {link} | alarms:180-189 | Predecessors: / - {name} (per Revision): / · Add: {link} | Required Systems: / - {name} (per Revision): / · Add here: {link} |  |
| G12-06 | 바로가기: {link} | alarms:195 (공통) | Open: {link} | Link: {link} · Go to: {link} |  |
| G12-07 | 상태명 (추가 전 / 입력 필요 / 등록 완료 / 지원 종료 / 비활성) | alarms:22-26 | Not added / Needs input / Registered / Support ended / Deactivated |  | G0 용어 |

## G13 등록 완료 메일 [등록 완료]

engine/ready_mail.py · services/ready_mail.py · 수신: 등록한 사람, System Owner

| ID | 한국어 | 위치 | 확정 | 다른 후보 | 메모 |
|---|---|---|---|---|---|
| G13-01 | [등록 완료] {where} · {system} (제목) | services/ready_mail:83·95 | [Registered] {where} · {system} | [Complete] {where} · {system} · [Ready] {where} · {system} |  |
| G13-02 | 등록이 완료되었습니다. | engine/ready_mail:175 | {system} is now Registered. | Registration is complete. · All required details are in. |  |
| G13-03 | 등록 완료 (배지) | engine/ready_mail:161 | Registered |  | G0 용어 |
| G13-04 | 입력 정보 / 값 / (비어 있음) | engine/ready_mail:10·105-110 | Details / Value / (empty) | Entered values / Value / (blank) |  |
| G13-05 | 입력 화면 열기 / Project 열기 / System 목록 | engine/ready_mail:127-149 | Open form / Open Project / Systems | View details / View Project / System list |  |
| G13-06 | 등록 완료 시각 | engine/ready_mail:126·138 | Registered at | Completed at |  |
| G13-07 | System이 처음 등록 완료되면 자동으로 발송되는 메일입니다. | engine/ready_mail:181 | This email is sent automatically the first time a System becomes Registered. | Automatic email: sent once when a System is first Registered. |  |
