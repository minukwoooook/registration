# 화면 설계

- 기능 규칙은 [../spec.md](../spec.md)를 따른다. 이 문서는 화면 구성, 라우트, 화면 간 이동만 다룬다.
- 색, 글꼴, 크기, 여백, 배지·표·패널 모양 같은 **시각 규칙은 [style.md](style.md)** 가 정한다.

## 전역 레이아웃

- 포털의 좌측 사이드바 안에 iframe으로 들어간다. 그래서 우리 앱은 **상단 가로 메뉴**만 둔다: `Project Systems · System Health · Add Project · ADMIN ▾`(PM 메뉴는 영어, ADMIN 하위 메뉴는 한국어, [ADR-0040](../adr/0040-pm-screens-in-english.md)), 오른쪽에 사용자 이름과 팀. `ADMIN ▾` 메뉴는 ADMIN에게만 보이고, PM이 ADMIN 라우트에 들어오면 권한 없음 화면을 보여준다.
- ADMIN 하위 화면은 ADMIN ▾ 메뉴와 System 관리 화면 상단의 전환 버튼 `[System 목록 | 의존 그래프 | 기본 구성 | 기준 정보]` 양쪽에서 들어갈 수 있다. S13 API Token 관리는 System 관리가 아니라서 ADMIN ▾ 메뉴의 "API Token 관리"(맨 아래)에만 있다.
- 화면 문구(탭·버튼·도움말·안내)에는 "PM"이라는 말을 쓰지 않는다. 입력하는 사람을 가리켜야 하면 주어 없이 쓴다(예: "이 칸에 입력한 값을…"). 문서의 "PM 화면"은 문서 안의 구분일 뿐이다.
- PM 화면은 **지금 상태와, 누르면 일어날 일**만 알려 준다. 다음에 할 일을 정해 주지 않는다. 한 사람이 여러 System을 등록하기도 하고 각자 필요한 System만 등록하기도 하므로, "다음 입력 필요 System으로" 같은 순서 안내나 "모두 끝났습니다" 같은 전체 완료 문구를 두지 않는다(허브의 남은 일 패널처럼 현황을 나열하는 것은 순서를 정하지 않으므로 허용한다). 그래서 단계 표시(`Project → Revision → System`)도 두지 않는다(순서가 없는 일을 순서처럼 보이게 한다).
- 목록 화면 S6은 제목 · 설명 · 주요 동작 아래에 요약 패널 → 알림 배너 → 데이터 패널 순서로 둔다(모양은 [style.md](style.md) → 레이아웃). S1은 데이터 패널 하나에 검색·필터·요약·표를 둔다(아래 S1).
- 화면 왼쪽 위의 상위 화면 링크는 **화면마다 정해진 부모**로 간다. 뒤로 가기로 읽히지 않도록 화살표 없이 아이콘과 목적지를 쓴다(접근 가능한 이름·툴팁은 PM 화면이 `Go to <목적지>`, S8은 끝에 " 이동"): S4·S5 `<Project 이름> Project page`(Project 아이콘), S3·S12 `Project Systems`, S8 `System 목록으로`(목록 아이콘). 실제로 이전 화면·단계로 돌아가는 버튼(S4 입력 단계의 [← Choose System], embed S12의 [← Back])만 화살표를 쓴다. 어디서 들어왔는지에 따라 바뀌지 않는다: S3·S12 → S1(목록 상태 복원), S4·S5 → 그 Project의 S3, S8 → S7. 들어온 화면으로 돌아가는 것은 브라우저 뒤로 가기가 맡는다. 팝업 진입(S5-E)의 embed 모드는 예외다.

## 라우트

| ID | 라우트 | 화면 |
|---|---|---|
| S1 | `/overview?view=project\|system&team=mine&group=&system=&todo=1&sq=&adv=1&summary=1&...` (`team`이 없으면 전체) | Project System 현황 |
| S3 | `/projects/new` · `/projects/:pid` | Project 허브 (신규 모드와 상세 모드) |
| S4 | `/projects/:pid/systems/new?revision=&system=&plan=&step=` | System 추가 + 저장 전 입력 단계 (메일 딥링크 대상) |
| S5 | `/registrations/:regId?focus=&item=` | 정보 입력 (`focus`=Input Key, `item`=Item 이름: 그 칸을 펼쳐 강조) |
| S5-E | `/embed/registration?projectId=\|plmCode=\|projectCode=(&projectName=)&systemCode=&revisionName=` | System 페이지 팝업 진입 (S5 또는 입력 단계, embed 모드) |
| S12 | `/systems/:sid?tab=list\|compare&regs=&base=` | System 기준 화면 |
| S6 | `/health?view=project\|revision&group=&...` | 시스템 현황 |
| S7 | `/admin/systems` | System 목록 |
| S8 | `/admin/systems/:sid?tab=basic\|inputs\|deps\|defaults\|health\|sync\|versions\|pivot&result=fail` | System 편집 |
| S9 | `/admin/graph` | 의존 그래프 |
| S10 | `/admin/defaults?ptype=` | 기본 구성 |
| S11 | `/admin/settings?tab=` | 기준 정보 |
| S13 | `/admin/api-tokens` | API Token 관리 |

신규 Project 생성은 별도 화면이 아니라 S3의 신규 모드다. 저장하면 같은 화면이 상세 모드로 바뀐다.

## 화면 간 이동

```mermaid
flowchart LR
    S1[S1 Project System 현황] -- Project 이름 --> S3[S3 허브]
    S1 -- "입력 필요 카드 · System 보기" --> S5[S5 입력]
    S1 -- "추가 필요 카드 · System 추가" --> S4
    S1 -- System 기준 System 이름 --> S12[S12 System 기준]
    S3 -- "+ 추가 / + System 추가" --> S4[S4 System 추가]
    S3 -- 추가된 칸 --> S5
    S4 -- "입력 단계 저장 후" --> S5
    S5 -- 다른 Project와 비교 --> S12
    S5 -- "Project page" --> S3
    S5 -- "막힌 Link: 선행에서 입력" --> S5
    S5 -- "막힌 Link: 선행 추가" --> S4
    S6[S6 시스템 현황] -- 칸 --> S5
    Popup([System 페이지 팝업]) --> S5E[S5-E 팝업 진입]
    S5E -- "추가되어 있음 / 저장 후" --> S5
    S6 -- 행 --> S3
    S6 -- 열 머리 --> S12
    Mail([알람 메일]) --> S4
    S7[S7 System 목록] --> S8[S8 System 편집]
    S9[S9 의존 그래프] --> S8
```

## PM 화면

### S1 Project System 현황
기능 규칙(남은 일, 필터, 요약)은 [spec.md](../spec.md#2-project-system-현황-페이지)를 따른다. 여기서는 배치와 문구만 정한다.
- 제목 "Project Systems", 설명(사용법 안내, 탭마다 다름: spec.md → Project System 현황 페이지), 오른쪽 [+ Add Project](primary, S3 신규 모드).
- 데이터 패널 하나에 위에서부터: 밑줄 탭 [By Project | By System] → (System 기준만) System 검색 줄 `[Search by System name] System Group [All groups ▾]` → Project 검색 줄(넓은 검색칸, 오른쪽에 회색 안내: Project 기준 "Can't find a Project? Add it at the top right.", System 기준 "The Project search, status and team filters below apply to the System list and counts.") → 필터 줄 `[Ongoing Projects | All] [All teams | My team] ☐ Only Projects with to-dos` 과 오른쪽 [More filters](Project 기준만) → (펼치면) 상세 필터 줄 `System Group [All groups ▾] System [All Systems ▾]`, 오른쪽 회색 "Shows to-dos for the Systems in this range." → 목록 제목 줄 `Projects N`(System 기준은 `Systems N`)와 오른쪽 [Summary ▾] → (펼치면) 요약 4칸과 캡션 "Based on the current search and filters." → 표 → 하단 줄(왼쪽 결과 설명 `N ongoing Projects · <그룹> · <System>`, 오른쪽 안내 "Project name → Project page · View Systems → quick look and details"). 알림 배너는 없다([ADR-0038](../adr/0038-s1-row-remaining-work.md)).
- 검색 placeholder: Project 기준 "Search by Project name, NickName or code", System 기준 "Narrow by Project name or code (optional)". 상태와 팀은 Segmented 토글이고 기본값은 Ongoing Projects·All teams. 그룹과 System은 맨 위 선택지 "All groups" / "All Systems"가 기본이고 그것을 골라 해제한다(지우기 x는 없다). System은 입력해 찾을 수 있다. [초기화]는 두지 않는다. 범위가 걸리면 [More filters]가 "More filters (on)"이다. 상세 필터와 요약의 펼침은 URL에 남는다.
- Project 기준 표: 열 `Project · Revision · 남은 일 · PRA Date(?) · System`.
  - Project: Project Code 링크(→ 허브, 끝에 → 아이콘), 아래 표시명([ADR-0048](../adr/0048-plm-code-shared-by-projects.md)), 그 아래 Product Type 태그와 "Ongoing"/"Closed".
  - Revision: 이름 칩을 줄바꿈해 나열, 없으면 "No Revisions added".
  - 남은 일: 카드(버튼) 목록. 접근 이름은 동사가 앞이다(`Enter details for <System> <Revision>` / `Add <System> <Revision>`, S3 버튼과 같은 순서). 카드 첫 줄은 `<System> · <Revision>`(P System은 "Per Project")과 오른쪽 동사("Enter details →" / "Add →"), 둘째 줄은 사유(spec.md → 추천 사유 문구의 S1 남은 일 카드). 처음 2개, 그 아래 [Show all to-dos]/[Show less]. 빈 칸 문구는 spec.md.
  - PRA Date: 날짜, 지났으면 아래 "PRA passed". 열 머리의 ? 버튼(마우스·포커스로 열림)은 도움말 "PRA Date · default support end"을 보여준다: 지원 종료일을 따로 정하지 않은 System은 PRA Date를 기본 종료일로 쓰고, 지나면 상태를 다시 계산할 때 지원 종료(필수 입력이 남았으면 미완료 종료)가 되며, 따로 정한 System은 그 날짜를, 비활성은 비활성을 유지한다. PRA 미정이면 기본 종료일이 없다.
  - System: [View Systems](드로어), [+ Add System](→ S4).
  - 빈 결과: "No Projects match." "Change the search or filters, or add the Project you need." [Show all Projects](검색·필터를 모두 풀기) [Add Project].
- System 보기 드로어(오른쪽, 560px): 머리 "Systems at a glance", 제목 Project Code, 부제 `<표시명> · Enter details straight from the added Systems.`, [닫기]. 범위가 걸려 있으면 안내 "Filtered to the System range from the list · <범위>. See every System on the Project page." 본문은 "Per Project"와 Revision마다 묶음(머리 + System 줄: 이름, 아래 작은 글씨 System Group, 오른쪽 상태 배지와 [Enter details →]). 없으면 "No Systems added yet."(범위 때문이면 "No Systems added in this range.")와 [+ Add System]. 아래 고정 줄 [See all on the Project page →].
- System 기준 표: 열 `System · Added to (Project · Revision) · To-do`.
  - System: 이름(→ S12), 아래 회색 System Group(미분류는 "Ungrouped")과 추가 단위("Per Project"/"Per Revision"), [+ Add to Project].
  - 추가된 Project · Revision: Project마다 작은 묶음(머리 Project 이름 → 허브, 아래 `<Revision> <상태 배지> →` 버튼 → S5). 처음 3개, [Show all Projects]/[Show fewer Projects]. 없으면 "Not added to any Project in this range."
  - 남은 일: Project 기준과 같은 카드이고 첫 줄은 `<Project 이름> · <Revision>`. 처음 2개, [Show all to-dos]/[Show less].
  - 빈 결과: "No Systems match."(보이는 Project가 없으면 "No Projects match.") "Try another System name, Project search or filter." [Show all Systems].
- Project 선택 창(System 기준 [+ Add to Project], 오른쪽 드로어): 제목 `<System> · Choose a Project`, 머리 "Add System to a Project", 부제 P System "Choose a Project. Where it's already added, you'll go to Enter details." / PR "Choose a Project. You'll pick the Revision on the next screen.", 안내 `Current Project range · Ongoing · All teams`, 검색칸, Project 버튼 목록(Project Code, 아래 `<표시명> · <Product Type>[ · <상태>]`, 오른쪽 "Select →" 또는 "Enter details →"). 없으면 "No Projects match. Change the search or the list's Project filters.".

### S3 Project 허브
- 신규 모드(`/projects/new`): `?plmCode=<PLM Project Code>`가 있으면 그 전사 행을 고른 상태로 시작한다(다른 시스템에서 여는 바로가기, 자동 저장 없음). 이미 등록된 행이면 아래 "이미 등록" 안내를, 전사에 없으면 빈 화면과 "Not found in PLM" 안내를 보여준다. `?plmName=<PLM Project Name>`(퍼센트 인코딩, `plmCode`가 함께 오면 `plmCode`만 쓴다, 비어 있으면 없는 것과 같다)은 이름이 같은(앞뒤 공백·대소문자 무시) 등록된 Project가 1개면 그 허브로, 2개 이상이면 `/overview?q=<plmName>&status=all`로 바꿔 이동한다(뒤로 가기에 남지 않음). 등록된 Project는 PLM Project Name이 같은 우리 Project와, 이름이 같은 전사 행에 PLM 코드로 연결된 Project를 합친 것이다. 등록된 Project가 없으면 이름이 같은 전사 행이 1개일 때 그 행을 고른 상태로, 2개 이상일 때 검색 상자에 이름을 채우고 목록을 펼친 상태로 시작한다(이름이 같은 행을 맨 위에, 그 아래 평소 검색 결과. 검색어를 바꾸면 평소 검색만), 없으면 이름으로 목록을 펼친 상태와 "Not found in PLM" 안내를 보여준다. 판정하는 동안 검색 상자와 [Enter manually]는 로딩 표시와 함께 비활성이고, 판정 조회가 실패하면 이름으로 목록을 펼친 화면을 연다([P9zh](../plan/P9zh-project-new-plm-name-link.md)). 같은 화면에서 쿼리가 바뀌면(상단 메뉴 [Add Project] 등) 처음 상태로 다시 시작한다. 전사 Project 검색 상자를 누르면 입력 전에도 전사 Project 앞 20개(코드순)가 보이고, 입력하면 그 내용으로 바로 다시 걸러진다. 보이는 것이 전체보다 적으면 목록 아래에 "Showing 20 of N · Type a name or code to narrow"를 보여준다. 검색은 PLM Project Name·PLM Project Code·Project NickName으로 하고(Project Code로는 찾지 않는다), 목록 항목은 전사 행 하나이고 `PLM Project Name · PLM Project Code · Project NickName`(없는 값은 생략)로 보인다. 같은 코드의 변형은 나란히 보이며, 고른 행의 값으로 폼을 채운다. 불러오는 동안은 로딩 표시, 맞는 것이 없으면 목록 안에 "No matching PLM Project"와 [Enter manually] 버튼을 보여준다. 누르면 목록 아래 "Not in PLM · Enter manually"와 같이 직접 입력 폼을 열고, 검색어를 Project Code에 미리 채운다. 입력 폼 순서는 Product Type, PLM Project Name, PLM Project Code, Project NickName, Project Code, PRA Date(달력)이고 ERP는 6개 모두, LOCAL은 PLM Project Name·PLM Project Code를 뺀 4개에 `*`를 붙인다. 각 칸에는 예시 placeholder를 둔다: PLM Project Name `e.g. PG-xxx, xxx-B01, xxx-D01`, PLM Project Code `e.g. RGExxxx-01CS`, Project NickName `e.g. Thetis`, Project Code `e.g. S5x9999`. Project Code 라벨 옆 (?) 도움말: "The code used in the Perforce depot path". 형식은 검사하지 않는다([P9zzj](../plan/P9zzj-local-optional-plm.md)). 전사 행을 고르면 Product Type, PLM Project Name, PLM Project Code는 전사 값으로 채워져 비활성화되고(전사 값이 비어 있는 칸만 입력한다), Project NickName과 Project Code는 고칠 수 있다. PRA Date는 전사 PRA로 미리 채우되 고칠 수 있고, 전사 값이 비어 있으면 빈 달력이다. `*` 칸이 모두 차야 [Save]가 활성화된다. 같은 PLM Project Code로 등록된 Project가 있으면 정보 안내 "This PLM Project is already used by N Project(s)"와 Project마다 한 줄 `<PLM Project Code> · <Project Code> · <Project NickName>` [Open], 그 아래 "You can still add it with a different Project Code or NickName."를 보여 주고 [Save]는 막지 않는다. [Open]을 누르면 지금 입력한 값(검색어, 고른 행, 직접 입력 여부, 폼 값)을 브라우저 이력에 적어 두고 그 허브로 이동하며, 뒤로 가기로 돌아오면 그 값으로 화면을 다시 채운다([ADR-0048](../adr/0048-plm-code-shared-by-projects.md)). 저장할 때 같은 Project Code + NickName 조합(NickName은 대소문자·앞뒤 공백 무시)이 이미 있으면 "Another Project already uses this Project Code and NickName"과 [Open that Project]를 보인다. Project Code만 같은 것은 저장된다([ADR-0044](../adr/0044-project-code-not-unique.md)).
- 상단: [Project Systems](목록 상태 복원).
- Project 정보 카드: 제목은 Project Code, 그 아래 작은 글씨로 Project NickName([ADR-0048](../adr/0048-plm-code-shared-by-projects.md)). 메타데이터 줄은 PLM Project Name, PLM Project Code, PRA Date 순이다(값이 없으면 "─"). 그 밖에 메타데이터, "Differs from PLM: N" 배지와 [Compare & resync](PLM Project Name, Product Type, PRA Date), ERP Project인데 우리 PLM Project Code와 같은 전사 행이 없으면 배지 대신 "PLM Project Code not found in PLM · Fix it in Edit to compare"(비교하지 않음). PRA Date 옆 (i) 도움말: "Systems without their own end date use this Project's PRA Date as their support end. After that date they change to Support ended." 편집 대화상자는 신규 폼과 같은 순서(Project NickName 아래에 Project Code 칸), 같은 placeholder와 Project Code 도움말이고 Project NickName·Project Code·PRA Date에 `*`(PRA Date는 늘 고칠 수 있다), ERP Project는 연결된 전사 행에 값이 있는 Product Type·PLM Project Name·PLM Project Code를 비활성화한다. Project Code 칸 아래에 "This change is recorded in history"를 쓰고, 코드가 바뀐 경우에만 저장할 때 코드 변경도 함께 한다(NickName도 함께 보내 조합을 한 번에 검사한다. 같은 Project Code + NickName 조합을 다른 Project가 쓰면 "Another Project already uses this Project Code and NickName"과 그 Project 링크를 보이고 아무것도 저장하지 않는다. NickName만 바꿔도 같다). 관련 팀과 팀별 과제명은 허브에 두지 않는다(ADMIN은 S11에서 편집). ⋯ 메뉴(접근 이름 "Project menu")는 [Mark as ongoing/Mark as closed] [Delete Project]다. [Delete Project] 확인 창은 제목 "Delete this Project?", 본문 "Its Revisions, related teams and team aliases are deleted too." 뒤에, 지워질 Registration이 있으면 "N added Systems and their values are deleted too. This can't be undone."를 붙인다(N은 공통과 Revision 등록의 합).
- Revision 열 머리: Revision 이름과 전사 Milestone. 메뉴(접근 이름 `<이름> menu`): [Rename] [Delete]. [Delete] 확인 창은 제목 `Delete <이름>?`이고, 그 Revision에 등록이 있으면 본문에 "N added Systems and their values are deleted too. This can't be undone."를 쓴다(N은 'System 찾기'와 상관없이 그 Revision의 전체 등록 수, P 등록은 넣지 않는다).
- Project 정보 카드 바로 아래, 남은 일 패널 위에 등록 순서대로 [+ Add Revision] [+ Add System]을 나란히 둔다(둘 다 primary, 크기 같음). Revision이 있어야 Revision별 System을 등록할 수 있으므로 Revision 추가가 눈에 띄게 한다. System 추가는 하나뿐이다. Revision별 System 표가 비어 있으면, Revision이 없을 때는 "No Revisions yet · Add one with [+ Add Revision] before adding per-Revision Systems", 있을 때는 "No per-Revision Systems yet · Add them with [+ Add System]"를 보여준다.
- 순서: Project 정보 카드 → [+ Add Revision] [+ Add System] → **남은 일 패널** → [Find System] 줄 → Project 공통 System 표 → Revision별 System 매트릭스. 추천 System 카드는 두지 않는다. 기본 System 추천은 허브에 표시하지 않고 S4의 [추천]에서 본다.
  - **남은 일 패널**: 이 Project에 남은 일을 **현황으로 나열**한다. 순서나 "이것부터"를 정하지 않고, 완료 선언("모두 끝났습니다")도 쓰지 않는다(위 전역 레이아웃). 제목 줄 왼쪽에 `To-do`, 오른쪽에 집계 `Needs input N` `Needs adding M`(큰 숫자, 입력 필요가 왼쪽. 입력 필요는 0이어도 보이고, 추가 필요는 0이면 숨긴다). [ADR-0039](../adr/0039-s3-hub-actions-and-work-list.md)
    - 그 아래 한 목록이다. 입력 필요 줄이 먼저, 추가 필요 줄이 그다음이다. 한 줄에 칸 하나: `System 이름 [Revision 칩]  <사유>  [버튼]`. Project 공통이면 칩을 두지 않는다("Per Project"라고 쓰지 않는다).
    - 입력 필요 줄: 사유 `N required fields left`(주황 일반 글자, spec.md → 남은 일 패널), 버튼 [✎ Edit] → S5.
    - 추가 필요 줄(알람이 도래한 미등록 추천, 기한 지남 포함, 그리고 등록된 후행의 선행이 없는 칸(spec.md → 추천 3번)): 알람 사유는 spec.md "추천 사유 문구"의 알람 상세 문장이고, 선행 누락은 `Required by <후행 이름>`이다. 알람과 선행 누락이 함께인 칸은 알람 문구 뒤에 ` · Required by <후행 이름>`을 붙인 한 줄이다(예: `dv dashboard [EVT1]  Add by ML2 (26-05-15) · D+3 · Required by Bus Config`). 기한 지남은 굵은 빨강, 그 밖의 알람은 굵은 주황, 선행 누락만이면 주황 일반 글자다. 버튼 [Add]는 System·Revision을 미리 고른 S4로 간다.
    - 줄이 3개를 넘으면 앞 3개만 보이고, 목록 아래에 `Showing 3 of N`과 [Show all (N)] / [Show less]를 둔다. 숨긴 줄에 기한 지남이 있으면 `Show all (N · K overdue)`이다. 줄이 없으면 "Nothing to enter or add right now".
  - **[Find System] 줄**: 두 표 위에 라벨 `Find System`, 검색칸(자리 표시 "Search per-Project and per-Revision Systems by name"), 검색어가 있을 때만 [Clear search], 오른쪽에 `N per Project · M per Revision`(보이는 행 수)를 둔다. 두 표를 함께 거르고, 결과가 없으면 그 표에 "No per-Project Systems match" / "No per-Revision Systems match"(검색어가 없고 공통 행이 없으면 "No per-Project Systems added")를 쓴다.
  - 카드 제목 아래에 한 줄 설명을 둔다. 카드 제목은 "Per-Project Systems" / "Per-Revision Systems"다. Per-Project Systems: "Added once per Project, regardless of Revision". Per-Revision Systems: "Added for each build such as EVT0 or EVT1. If there's no Revision yet, create one with [+ Add Revision]."
  - 카드 제목 줄 오른쪽에 보이는 행 수 칩 `N`을 둔다.
  - 두 등록 표는 같은 모양: 열 `System Group | System | …`. System 칸은 이름, 기본 표시("Default"), 그 아래 설명(길면 줄바꿈). 같은 Group 행은 Group 칸 하나로 묶는다(Group 순, 미분류("Ungrouped") 마지막, 그 안은 이름 순).
  - 등록된 칸은 상태 배지(입력 필요면 옆에 주황 `N required`) + 동작 버튼이다. 비활성이 아니면 [✎ Edit], 비활성이면 [View](둘 다 S5). 공통 표는 열 `System Group | System | Status | Action`이고, 매트릭스는 Revision마다 열이며 칸 안에 배지 위·버튼 아래로 쌓는다. 배지는 눌리지 않는다. 버튼의 접근 가능한 이름은 `Edit/View/Add <System> <Revision 또는 Per Project>`이다(남은 일 패널도 `Edit <System> <Revision>` / `Add <System> <Revision>`).
  - 매트릭스: 등록된 PR System만, 열 = Revision. 등록 안 된 칸은 점선 [+ Add](System·Revision을 미리 고른 S4. 추천이어도 같은 모양). 표는 패널 안에서 가로·세로로 스크롤하고(높이는 화면의 65%, 최대 560px), 스크롤해도 머리 줄과 System Group·System 열은 고정된다. 표 아래에 "Choose [Edit] under the Revision you want to change. System names and Revision headers stay visible while you scroll."를 둔다.
  - **돌아왔을 때 복원**: 표나 남은 일에서 [Edit]·[View]·[+ Add]·[Add]를 누르면 그 버튼과 페이지·매트릭스 스크롤 위치를 기억한다(같은 탭, Project마다). 다음에 그 Project 허브가 열리면 한 번 복원하고 지운다. 버튼이 없어졌으면(예: 추가해서 [수정]으로 바뀜) 표의 같은 칸 버튼으로, 그것도 없으면 `To-do` 제목으로 포커스를 옮긴다.

### S4 System 추가
- 상단: [<Project 이름> Project page](허브로, S5와 같음). 입력 단계 오른쪽의 [← Choose System]은 이전 단계로 돌아가는 버튼이라 화살표를 둔다.
- 제목 아래 사용법 한 줄: "Choose a System to add, and a Revision for per-Revision Systems. [Enter details] opens the form; **the System is added when you save**."
- 흰 패널 하나: 머리 `Systems N`과 오른쪽 [All N | Recommended N](기본 All) → 필터 줄(이름 검색 · Scope · System Group, 모두 표 전체에 적용) → 표 → 하단 "Showing M of N". 결과가 없으면 표 안 가운데에 "No Systems match."와 "Try another System name, scope or group filter."
  - 표 열: `선택 | System · Description | System Group | Owners | Predecessors | Scope | Status`. System 칸은 이름 아래 설명 한 줄. Group이 비어 있으면 "Ungrouped", 선행이 없으면 "None". 이름순.
  - 상태 열: 미등록은 `Not added`, 추천이면 그 아래 추천 사유(spec.md → 추천 사유 문구. 알람은 상세 문장으로 굵은 주황, 기한 지남은 굵은 빨강. `Default System`과 선행 사유는 primary 글자). 이미 추가된 System은 행을 흐리게 하고 상태 배지 + `›`, 행이나 배지를 누르면 그 Registration의 S5로 간다. 비활성 등록은 "Deactivated" 배지와 [Reactivate]([Reactivate]는 아래 확인 대화상자). 열 제목은 Revision이 정해져 있으면 "This Revision", 아니면 "Status".
- **행 안 추가 설정**: System을 고르면(라디오 또는 행 클릭) 그 행 바로 아래가 옅은 파랑으로 펼쳐진다(한 번에 하나). 딥링크가 System을 정하면(`?system=`) 입력 단계로 바로 가고, Revision별 System인데 Revision이 없을 때만 표에서 그 행을 고르고 펼쳐 둔다. 필터로 고른 System이 빠지면 선택을 해제하고 화면 낭독기로 알린다.
  - Project 공통: "Added once for the whole Project. No Revision needed."
  - Revision별: "Choose a Revision"과 "Pick the Revision to add this System to." 아래 라디오 목록 하나다. 순서는 이 Project의 Revision → 아직 없는 EVT0·EVT1과 전사 Revision 후보(`EVT0 · New`, 전사 이름이 다르면 `PVT0 (PLM <이름>) · New`. 이미 있는 이름은 넣지 않는다) → `Type a new Revision`. `Type a new Revision`를 고르면 아래에 "Revision name" 칸(예: EVT2, "Saved in upper case without spaces (evt 2 → EVT2)")이 보이고 그 칸으로 포커스가 간다. `New`나 `Type a new Revision`(이름을 적은 경우)를 골라도 Revision은 아직 만들지 않는다. [Enter details →]를 누를 때 서버에 Revision을 만들고(대문자·공백 제거) 그 Revision으로 아래 순서를 이어 간다(이미 등록된 건의 S5 이동 → 선행 모달 → 입력 단계). 만들지 못하면 버튼 옆에 서버 메시지를 보이고 머문다. 만드는 동안 버튼은 로딩이다. 새 Revision은 아직 선행을 판단할 수 없어 미등록 선행 안내가 없고, 모달은 만든 뒤에 판단한다. 2026-12-31 사용자 결정으로 따로 펼치던 [+ Add Revision]·[Add and select]를 없앴다. S3의 [+ Add Revision]은 Revision만 추가하는 대화상자로 그대로 둔다(같은 후보 목록, 이미 추가된 것은 `· already added`).
  - 미등록 선행이 있으면 읽기 전용 안내("Predecessor POM isn't added yet. You'll be asked whether to add it when you click Enter details.". 안내 자리는 미리 비워 행이 갑자기 길어지지 않게 한다. 등록할 수 없는 선행과, Revision이 없어 묻지 못한 PR 선행은 안내 문구만 둔다).
  - [Enter details →]와 오른쪽 한 줄: 대상(`<Project> · Per Project` / `Adding to <Project> · EVT1`), 새 Revision이면 `Adding to <Project> · EVT0 (new Revision)`, 버튼이 비활성이면 그 이유("Choose a Revision first" / 고른 Revision의 등록이 비활성이면 "Deactivated for this Revision"과 [Reactivate]).
- 표의 Scope 열과 필터는 "Per Project"/"Per Revision"으로 쓴다(필터 전체는 "All scopes").
- [Enter details →]를 눌렀을 때 고른 System이 그 Project·Revision에 이미 등록되어 있으면(Revision을 새로 추가하면 PR Default System이 자동 등록된다) 입력 단계 대신 그 Registration의 S5로 이동한다. 이때 S5로 `state.autoRegistered`를 넘겨 안내를 한 번 보이게 한다. 있는 Revision을 고르면 `system-candidates`를 그 Revision 기준으로 다시 가져오고, 가져오는 동안 버튼은 비활성이다. 새 Revision은 [Enter details →]에서 만든 직후 같은 방식으로 가져와 판단한다. 등록된 건이 비활성이면 버튼은 비활성이고 이유 한 줄과 [Reactivate]를 보인다.
- 고른 System에 **선택할 수 있는 미등록 선행**이 있으면 [Enter details →]를 눌렀을 때 입력 단계로 가기 전에 **모달**을 연다(위의 이미 등록된 건의 S5 이동이 먼저다). 선행이 없거나 모두 등록되어 있으면 모달 없이 입력 단계로 간다.
  - 제목 "Choose Systems to add too", 본문 "For <System> to work, these Systems must also be added to <Project 이름>." Revision은 본문에 쓰지 않고 목록 줄에 `POM (EVT1)`처럼 붙인다(선행이 Revision별이어도 정확하도록).
  - 목록: 선행은 단계마다 한 줄이고 기본 체크, `Not added`를 붙인다. 선택한 System은 고정 체크(해제 불가)이고 `Your selection`을 붙인다. 등록할 수 없는 선행(발행된 버전 없음, 사용 중지)은 체크박스 없이 회색 줄 `<System>: can't add (사유)`로 보인다.
  - 선행을 해제하면 목록 아래에 "Without POM/ABC, Portal may not work properly. You can add it later."를 보인다(해제한 이름만 `/`로 잇는다). 모두 체크되어 있으면 이 줄은 없다.
  - 버튼은 [Cancel](모달만 닫고 고른 System과 Revision을 그대로 둔다)와 [Enter details →]다. 확인하면 체크된 단계로 입력 단계가 시작된다.
- [Reactivate](표와 행 안 추가 설정 공통)는 확인 대화상자 "Reactivate this System?"을 연다: "<System>: deactivated by <사용자> on <날짜>. Reactivate and enter details?" [Reactivate and enter]면 해제 후 그 Registration의 S5로 이동하고, 취소하면 아무것도 하지 않는다.
- 등록된 건이 없으면 [Enter details →]는 같은 S4 주소에서 입력 단계로 넘어간다. 입력 단계 위에는 "Not saved yet. The System is added when you save."를 보인다. 진행 순서(`plan`, 단계 목록)와 현재 단계(`step`)는 URL 쿼리에 두어 새로고침해도 이어서 진행한다. 단계는 PR이면 `systemId:revisionId`, P면 `systemId`다(예: `plan=12:4,12:5,30`). 같은 System이 Revision마다 단계가 될 수 있으므로 [Skip this System]은 그 단계 하나만 뺀다. 모달의 선행 목록도 단계마다 한 줄(`POM (EVT1)`)이고, Revision이 없어 묻지 못한 PR 선행은 목록 대신 패널의 안내 한 줄이다(spec.md → 선행 System 순차 등록). 이미 저장한 단계는 Registration이 있는지로 판단한다. 선행 단계(`plan`이 2건 이상이고 마지막 단계가 아닌 단계)의 입력 화면 위에는 "You chose to add Portal. First, enter POM, which you're adding with it (1/2)."를 보인다.
- 입력 단계는 S5와 같은 입력 폼 컴포넌트를 쓴다. 저장하기 전이므로 Registration은 아직 없다. 마지막 단계를 저장하면 그 Registration의 S5로 이동한다.

### S5 정보 입력
- 상단: [<Project 이름> Project page](허브로. 어디서 들어왔든 같은 곳. 화살표 없이 Project 아이콘).
- 헤더: System, Project/Revision, 상태, 버전, 선행 상태 배지, [Copy from another Project], [Compare with other Projects], [History], 더보기 메뉴(접근 이름 "More actions", [Deactivate/Reactivate] [Delete]).
  - 배치(P9zm): 본문 전체 폭이고 아래에 1px 선(`line`)을 둔다. 왼쪽은 세 줄이다: System 이름 · 상태 · 버전 / Project(코드)·Revision / 선행 배지. 버튼은 오른쪽이고, 1199px 이하에서는 버튼 줄이 제목 묶음 아래로 내려간다.
  - 선행 배지: `Predecessors:` 라벨 뒤에 선행마다 하나. 이름에 마우스를 올리면 System 설명 한 줄을 보여준다.
    - 등록됨: 이름 + 상태 배지(누르면 그 Registration의 S5). 이 등록의 필수 Link 칸 중 그 선행에서 값을 받지 못한 칸이 있으면 "N needed"(주황 점선)를 붙이고, 툴팁에 "N fields waiting for this predecessor"를 보여준다.
    - 미등록: 이름 + `+ Add` 버튼(그 System·Revision을 미리 고른 S4). S4 입력 단계에서는 버튼 대신 `Not added` 표시만 둔다(S4 모달에서 이미 물었으므로).
    - 추가할 수 없음(발행된 버전 없음, 사용 중지): 이름 + 회색 `Can't add (Retired)`. 버튼은 없다.
    - PR 선행 → P 후행: 집계 배지 하나 `POM [1/2 added ▾]`. 누르면 팝오버 `POM (per Revision)`에 Revision별 상태(등록됨은 S5 링크, 미등록은 [+ Add], S4 입력 단계에서는 `Not added`)를 보여준다.
- **미등록 Revision 안내 줄**(PR 선행 → P 후행, spec.md → PR 선행 → P 후행): 헤더 아래에 미등록 Revision마다 "POM isn't added to EVT2 (required by Portal) [Add it →]". 버튼은 그 System·Revision을 미리 고른 S4를 연다. 툴팁: "If this Revision doesn't need POM, add it and then deactivate it". 이 등록이 DONE·DEACTIVATED이거나 선행을 등록할 수 없으면 보이지 않는다.
- 지원 기간 입력, 공통 Section 폼, Sub Category Section은 Item별 카드(아코디언).
  - Item 카드 머리의 "N to fill" / "Done"은 마지막 저장 기준이라 [Save]한 뒤에 바뀐다. 저장 전 새 Item, 이름을 바꾸고 저장하지 않은 Item, 비활성, S4 입력 단계, S8 미리보기에서는 보이지 않는다(spec.md → 입력 폼).
  - **User Defined 추가 영역**(P9zq, 문구와 규칙은 spec.md → 입력 폼 → User Defined Item 추가 영역): 구역 머리(이름 · N required left/✓, 그대로) 아래에 라벨 "`<명칭>` name" → 입력 안내(12px 보조 글자, 여러 줄 그대로) → 이름칸과 [+ Add `<명칭>`](한 줄, 높이를 맞춤) → 칸 아래 오류 → 얇은 선 → 개수 줄 "At least N · N `<명칭>`"(보조 글자) → Item 카드들. Item이 없으면 카드 자리에 점선 상자 "No `<명칭>` yet" / "Type a name above to add one". 부족 문구 "Add at least N `<명칭>`"은 주황(`need`) 12px 글자다(황색 Alert가 아님). S4 입력 단계와 S8 미리보기도 같은 모양이고, 미리보기는 샘플 Project 없이도 추가해 볼 수 있다.
  - **구역**(P9zg, spec.md → 입력 폼): Input Group이나 Item별 Input Group이 있으면 `Common` → Input Group들 → Item별 Input Group들을 같은 모양의 구역으로 나눈다. 구역마다 S8 폼 구성의 Group 상자처럼 흰 카드로 묶고(머리 배경 + 들여쓴 몸통, `Common` 포함), 카드 아래에 저장 줄을 둔다. 폼 구성에만 있는 아이콘·개수·보조 글자·핸들·⋯는 없다. 구역 머리: 이름 · 오른쪽에 "N required left"(주황) 또는 ✓. 필수 Input이 없는 구역은 오른쪽 표시가 없다. 숫자는 마지막 저장 기준이라 [Save]한 뒤에 바뀐다(spec.md → 입력 폼). Input이 없는 구역은 보이지 않는다. 구역은 접지 않는다(그래서 [Go to first empty field]과 `?focus=`가 그대로 동작한다). 둘 다 없으면 지금처럼 머리 없이 Input만 나열한다.
  - **폼 시트**(P9zm): 폼은 가운데 흰 시트(최대 790px)에 Input을 1열로 쌓고, 구역은 시트 안 가로선으로 나눈다(style.md → 입력 폼 시트). 헤더 아래의 안내(미등록 Revision · 자동 등록 · 비활성), 지원 기간, 체크 해제 경고, 저장 결과 배너는 시트 밖에 두되 시트와 같은 790px 폭으로 가운데 정렬한다. [History] 표는 본문 전체 폭이다. S4 입력 단계는 시트만 같다(헤더는 그대로).
  - Input이 없는 System이면 Section 자리에 "This System has no inputs. Adding it makes it Registered."를 보여준다. 지원 기간과 하단 버튼은 그대로다.
- 하단: [Save]. 변경이 없으면 비활성 대신 "Saved ✓"로 보인다.
- **저장 결과 배너**: [Save]가 성공하면 폼 위에 결과를 알린다. 화면을 옮기지 않는다. 다음 할 일은 정하지 않고 이 등록의 결과만 쓴다. 폼을 다시 고치면 사라진다.
  - 필수가 모두 찼으면 "✓ Saved · Registered" + [Back to Project page].
  - 필수가 남았으면 "Saved · N required fields left" + [Go to first empty field] [Back to Project page].
  - 비활성 등록처럼 입력 필요도 등록 완료도 아닌 상태면 "Saved"만 쓴다.
  - S4 입력 단계에서 마지막 단계를 저장하고 S5로 넘어온 직후에도 같은 배너를 한 번 보인다.
- **자동 등록 안내**: S4의 [Enter details →]가 기본 System으로 자동 등록된 건(ORIGIN `DEFAULT_SYS`)으로 보냈으면 폼 위에 "This System was added automatically as a Default System"을 한 번 보인다. 새로고침하면 사라진다.
- **비활성 등록**: 폼 전체를 읽기 전용으로 하고 폼 위에 "This System is deactivated · Deactivated by <사용자> on <날짜>" + [Reactivate]를 보인다. [Save]와 [Copy from another Project]는 비활성이고, 해제하면 곧바로 입력할 수 있다.
- 쿼리 옵션·옵션 API Dropdown·Button은 열 때 화면의 현재 값으로 목록을 가져온다. 참조하는 칸이 비어 있으면 비활성이고 "Enter ○○ first"를 보여준다. 받는 동안 스피너, 못 받으면 목록 없이 서버 메시지(옵션 API는 실패한 Jira 이름이 들어 있다), 비었으면 "No options". 받아 둔 목록과 고른 값의 처리는 spec.md → 입력 폼 → 목록에서 고르는 칸을 따른다. Checkbox Action은 체크하는 순간 실행하고, FAIL이면 체크하지 않고 메시지를 보여준다. 저장 뒤 서버 재실행으로 해제된 칸은 안내한다.
- 모든 Dropdown은 입력해 목록을 거를 수 있다(포함 일치, 대소문자 무시, label 기준). 다중 선택 Dropdown은 펼친 목록에서 여러 개를 고르고, 고른 값은 칸 안에 태그로 보인다(P9zzi).
- Button은 옵션 출처(직접 목록·쿼리·API)와 관계없이 [Look up] 버튼(돋보기 아이콘, 기본 크기) 하나만 보인다. 누르면 선택 대화상자(다중 선택이면 체크박스, 아니면 라디오)가 열리고 [Select]로 정한다. 고른 값은 버튼 옆에 나열하지 않고 대화상자에서 체크된 상태로 본다. 직접 목록이면 목록을 따로 가져오지 않는다(2026-12-30·31 사용자 결정. 그 전에는 직접 목록 Button이 Dropdown과 같은 선택 상자였다).
- 선행 값이 없는 Link 칸: 원인 문구 뒤에 바로 가기를 붙인다. 선행 Registration이 있으면 [Enter in <선행 System> →](선행 S5를 `?focus=<원본 Input Key>&item=`로 열기), 없으면 [Add <선행 System> →](그 System·Revision을 미리 고른 S4). `focus`로 열린 S5는 해당 Item 카드를 펼치고 그 칸으로 스크롤해 잠깐 강조한다.
- Block·Label Section은 [+ Choose <Block/Label>]로 후보 목록에서 여러 개를 고른다(목록을 못 가져오면 "Couldn't load the list", 비었으면 "The list is empty"). 원본 목록에 없는 Item은 "Not in list" 경고를 붙인다. User Defined Item 카드의 지우기 버튼은 [Remove]다.
- [Copy from another Project]: 대상 선택(목록은 같은 System을 추가한 다른 Project·Revision, 같은 Project의 다른 Revision 포함. 대화상자 설명 "Copies values from another Project that has this System. Applying fills the form; click [Save] to keep them.", 대상이 없으면 "No other Project has this System, so there's nothing to copy.") → 미리보기(가져올 칸, 덮어쓰는 칸, 미매칭 Item 수) → 덮어쓰는 칸이 있으면 확인 → 폼에 채움(저장은 [Save]). [History]는 폼 대신 이력 목록(최신순, [Show more])을 보여주는 탭이고 [Back to form]으로 돌아간다. 더보기 메뉴의 [Delete]는 삭제할 수 없으면 비활성이고 이유를 툴팁으로 보여준다.
- S4의 입력 단계도 같은 폼을 쓴다. 이때는 하위 단계 줄 `Adding together [✓ TraceX (predecessor)] → [Perf]`을 표시하고, 하단 버튼은 [Skip this System] [Enter later] [Save and next](마지막 단계는 [Save and add])이다.

### S5-E System 페이지 팝업 진입
- 사내 포털의 각 System 페이지가 [Config] 팝업 iframe으로 앱 주소를 직접 연다: `<앱 호스트>/embed/registration?projectId=\|plmCode=\|projectCode=(&projectName=)&systemCode=&revisionName=&userId=`([ADR-0037](../adr/0037-system-page-popup-embed.md)). Project는 `projectId`·`plmCode`·`projectCode`(+`projectName`) 중 하나로 가리킨다([ADR-0044](../adr/0044-project-code-not-unique.md)). 규칙은 spec.md → 4. System 추가·입력 페이지 → System 페이지 팝업 진입.
- **embed 모드**: `/embed/`로 처음 뜬 페이지는 떠 있는 동안 embed 모드다. 상단 가로 메뉴와 사용자 표시가 없고, 포털에 경로를 알리지 않는다. 열 수 있는 화면은 S5-E, S5, S12뿐이고, 그 밖의 경로는 "This page can't be opened in a pop-up" + [← Back](브라우저 뒤로)를 보인다.
- 진입하면 판정(`GET /embed/registration`)만 하고 아무것도 저장하지 않는다.
  - 추가되어 있으면(비활성 포함) 그 S5로 바꾼다(주소 교체).
  - 추가 전이면 이 화면에서 S4 입력 단계와 같은 폼을 보인다. 선행 모달·하위 단계 줄·[← Choose System]·[Skip this System]·[Enter later]가 없고 버튼은 [Save and add]뿐이다. 폼 위에는 S4와 같이 "Not saved yet. The System is added when you save."를 보인다. 저장하면 그 S5로 바꾸고 저장 결과 배너를 보인다(자동 등록 안내는 보이지 않는다).
  - Revision이 이 Project에 없으면 폼 위에 "<Revision> doesn't exist in this Project yet. Saving adds the Revision and its Default Systems."를 더한다.
  - 저장할 때 다른 사용자가 먼저 추가했으면 "Someone else added it first"를 보이고 그 S5로 바꾼다.
  - 안내만 보이는 경우(다른 화면 링크 없음): "Project <code> not found"(`<code>`는 받은 Project 키의 값), "More than one Project uses code <code>. The System page must also send the Project NickName."(Project Code만으로 정할 수 없음), "More than one Project uses PLM Project Code <code>. The System page must send the Project ID or the Project Code and NickName."(PLM Project Code로 정할 수 없음), "The System page sent an invalid Project reference"(Project 키가 없거나 둘 이상), "System <code> not found", "This is a per-Revision System, so a Revision is required", "<System> can't be added (<사유>)"(사유는 "Not published" / "Retired").
- embed 모드의 S5: [<Project 이름> Project page]와 저장 결과 배너의 [Back to Project page]가 없고, 헤더의 Project 이름은 링크가 아니다. S4로 가는 바로 가기(선행 배지 `+ Add`, PR 집계 팝오버 [+ Add], 미등록 Revision 안내 [Add it →], 막힌 Link [Add <선행> →])를 보이지 않는다. [Copy from another Project]·[Compare with other Projects]·[History]·선행 S5 링크·[Enter in <선행> →]·더보기 메뉴는 그대로다. 삭제하면 S3 대신 진입 주소로 돌아간다.
- embed 모드의 S12: [Project Systems] 대신 [← Back](브라우저 뒤로).
- 팝업 폭은 System 페이지가 `min(뷰포트 92%, 1400px)`(뷰포트 1000px 미만이면 100%)로 정한다. 확인 폭은 1400 / 1100 / 920 / 820 px다.

### S12 System 기준 화면
- 상단: [Project Systems] `/ By System`, System 이름 · Scope · 설명 · `Owners: …` · `Current vN`(없으면 `Not published`), 상태별 건수.
- `Projects · N` 탭: 상태 필터, All(기본)/My team, "Inputs to show" 칩(브라우저에 기억), 체크 후 [Compare N selected]. 행을 누르면 S5.
- `Compare values` 탭: `Compared` 칩(기준은 `Base ·`, 누르면 기준 변경, ✕로 제외), [+ Add to compare](이 System을 추가한 다른 Project 고르기), [Differences only], "N different values · N Items on one side only". 표는 Section 줄 → Item 줄 → Input 행이고 기준 열과 다른 칸을 강조한다.
- 고른 등록과 기준은 URL(`regs=31,40&base=31`)에 둔다. S5 [Compare with other Projects]는 `tab=compare&regs=<그 등록>`으로 연다.

## 시스템 현황

### S6 히트맵
- 제목 "System Health", 설명 "Compare System status across Projects and spot what needs attention.", 오른쪽 [Check now](primary)와 그 아래 마지막 체크 시각("Checked MM-DD HH:MM · hourly"), 진행 중이면 "Checking n/m", 실패하면 "Full check failed: <사유>".
- 요약 패널(한 패널 6칸): 상태별 건수 `Error · Warning · Needs input · Healthy · Support ended · Deactivated`(칸 아래 보조 문구 "Check failed" · "Check needs review" · "Required fields empty" · "Check passed or no check" · "Support period ended" · "Deactivated manually"). 칸을 누르면 그 상태로 필터하고(선택된 칸은 옅은 파랑 배경), 다시 누르면 해제한다.
- 오류·경고가 있으면 붉은 알림 배너 "N errors and M warnings."(1이면 단수)와 오른쪽 [View errors →](오류가 없으면 [View warnings →]: 그 상태 필터).
- 데이터 패널: 밑줄 탭 [By Project | By Revision], 오른쪽 보조 정보 "Added Systems only · Click a summary tile to filter by that status". 필터 행은 S1과 같은 배치다: 왼쪽 Project 축 `[All Projects ▾] [Ongoing Projects | All] [All teams | My team]`, 세로 구분선, 오른쪽 System 축 `Systems [All groups ▾] › [All Systems ▾]`. 상태와 팀은 Segmented 토글이고 기본값은 진행 중 Project·전체 팀. Project와 System은 여럿을 고르는 선택(입력해 찾기, 지우기 x로 모두 해제)이다. [초기화]는 두지 않는다. 그 아래 범례(7가지 상태와 "Cell priority: Error > Warning > Needs input > Healthy > Support ended > Deactivated"), 표, 하단 결과 수("N Projects · M Systems", 1이면 단수)와 안내 문구. System 필터의 선택지는 고른 그룹의 System으로 좁히고, 그룹을 바꿀 때 그룹 밖 System 선택은 해제한다. 그룹 필터나 System 필터가 걸리면 그 System 칸이 없는 행은 숨긴다.
- 표: 행 Project(고정 열, Project 이름 · Product Type, Revision 단위면 Revision 태그), 2단 머리(위 "Per Project (P)" / "Per Revision (PR)" 묶음, 아래 System 이름과 Scope), 칸은 점과 상태명을 쓴 작은 버튼(최소 폭 65px). 넘치면 패널 안에서 가로 스크롤한다. Revision 단위에서 P System 칸은 Project의 첫 행에만 표시하고 나머지 행은 "Per Project"라고 쓴다.
- 칸을 누르면 오른쪽 상세 패널(폭 410px): System 이름, Project · Revision, Registration별 상태 · "Last checked …" · [Check history] [Open form] [Check again](결과 "Check again: <상태> · <메시지>", 이력이 없으면 "No check history yet").

## ADMIN 화면

### S7 System 목록
- 맨 위: 제목 아래 설명 "부서에서 관리하는 System을 정의하고 운영 설정을 관리합니다.", 오른쪽 [+ 새 System](P9zx).
- 상단: System Group 필터(전체 / 그룹들 / 미분류).
- 열: System Group(비어 있으면 "미분류"), System, Code, Scope, 담당, 버전 상태(발행 버전이 없으면 주황 태그 `미발행 · Draft`, 있으면 `발행 vN`이고 Draft가 있으면 기존 Draft 표시를 붙인다), 등록 수(진행/전체, 진행 = 입력 필요 + 등록 완료), 기본 적용 Product Type, 상태 체크 사용 여부, Sync 실패(미해결 실패 Registration 수. 0이면 `0`, Sync를 쓰지 않으면 `-`. 1 이상이면 적색 숫자이고 누르면 S8 `tab=sync&result=fail`. Sync 멈춤이면 숫자 앞에 적색 "멈춤" 태그를 두고 누르면 S8 `tab=sync`), 수정일시(`YYYY-MM-DD HH:mm:ss`), 수정자(Knox ID).
- System 이름을 누르면 S8로 간다. 발행 버전이 없는 System은 `tab=inputs`(작성 이어하기), 발행된 System은 기본 정보 탭이다(P9zx).
- 목록이 비면 "담당 System을 추가해 보세요. 기본 정보를 저장하면 입력 정의 탭으로 이어집니다."
- **새 System** 대화상자: 머리말 "기본 정보를 저장한 뒤, 입력 정의 탭에서 사용자에게 받을 정보를 구성합니다." 칸은 `System Group*`, `System 이름*`, `System Code*`, `사용 단위 · Scope*`, `설명 · 선택`, `담당자 · Knox ID` 순서다(기본 정보 탭의 사용 여부를 뺀 전부, `*`는 필수 표시).
  - System Group: 필수 자동완성 입력칸. placeholder "기존 Group 선택 또는 새 이름 입력", 도움말 "System 목록에서 묶어 볼 이름입니다. Input을 묶는 Group과는 별개입니다." 이미 쓰이는 그룹을 고르거나 새 이름을 입력한다. 후보는 대소문자를 무시한 부분 일치로 찾고, 대소문자를 무시하고 입력과 같은 그룹을 맨 위에, 나머지는 이름순으로 둔다. 새 이름이면 "새 그룹으로 저장됩니다"를, 기존 그룹과 대소문자만 다르면 "대소문자만 다른 기존 그룹 '<이름>'이 있습니다" 경고를 보여준다(저장은 막지 않는다). 비우면 "System Group을 선택하거나 새 이름을 입력하세요."
  - System 이름: placeholder "예: Regression Manager".
  - System Code: 도움말 "영문 대문자로 시작 · 대문자, 숫자, 밑줄만 사용 · 30자 이내". 라벨 옆 정보 아이콘 툴팁 "담당자가 View에서 `SYSTEM_CODE = '<code>'`로 이 System의 등록을 조회할 때 쓰는 이름입니다. 만든 뒤에는 바꿀 수 없습니다." 이름을 입력하면 Code가 자동으로 채워지고, 사용자가 고칠 수 있다(spec.md "Key 자동 생성"). 이름에 영문이 없어 만들 수 없으면 칸 아래에 "이름에 영문이 없어 Code를 자동으로 만들 수 없습니다. 직접 입력하세요."
  - Scope: 라디오 카드 두 개 "Project마다 한 번 [P] — Project 전체에서 같은 정보를 사용합니다." / "Revision마다 각각 [PR] — 예: EVT0와 EVT1에서 따로 정보를 받습니다.", 아래 "Registration이 생기면 Scope를 바꿀 수 없습니다."
  - 설명: placeholder "어떤 용도로 사용하는 System인지 적어 주세요.", 도움말 "System 추가 화면의 표에 표시됩니다". 담당자는 기본 정보 탭과 같은 입력칸이다.
  - [취소] [저장하고 입력 정의로 →]. Group·이름·Code·Scope가 채워져야 켜지고, 꺼져 있으면 버튼 옆에 "<빠진 칸>을 입력하면 저장할 수 있습니다." 저장하면 그 System의 S8 `tab=inputs`로 간다.

### S8 System 편집
- 상단: [System 목록으로], 이름, Code, Scope 태그, 상태 태그(`미발행` 주황 / `발행 vN` 초록). 아래 설명 "담당 <이름> · 등록 N · <System Group>"(미분류면 Group 부분 없음). 미발행이면 " · 아직 사용자가 사용할 수 없습니다", 사용 중지면 " · 사용 중지"를 붙인다(P9zx). Draft 줄은 입력 정의 탭 맨 위에 있다(아래 "입력 정의 편집기 → Draft 줄"). 탭을 옮겨도 각 탭의 편집 내용(기본 정보 폼, 입력 정의의 Draft 편집·고른 Input·`폼 구성`/`미리보기` 모드, Sync 설정)은 남고, 탭 사이 이동에는 확인을 묻지 않는다. 저장하지 않은 변경이 있는 탭(기본 정보·입력 정의·Sync. 상태 체크는 미저장 판정이 없어 제외)은 탭 이름 옆에 작은 점(접근 이름 "저장하지 않은 변경")을 둔다. 한 탭을 저장하면 그 탭의 점만 사라지고 다른 탭의 편집 내용은 그대로다. 미저장 탭이 하나라도 있으면 페이지를 떠날 때(System 목록으로, 다른 메뉴, 새로고침) 경고한다(P9zv).
- 탭

  | 탭 | 구성 |
  |---|---|
  | 기본 정보 | 탭 머리 "기본 정보 / System의 이름, 사용 범위와 담당자를 관리합니다." 왼쪽 폼은 새 System과 같은 칸·문구다: System Group(같은 자동완성. 비울 수 없고, 미분류 System은 빈 칸으로 보이며 그대로 다른 정보를 저장할 수 있다), System 이름, System Code(읽기 전용, "System 생성 시 정한 Code · 변경할 수 없습니다"), Scope 카드(Registration이 있으면 잠김), 설명, 스위치 "System 사용"(도움말 "기본 정보 저장 후 적용됩니다. 사용 중지하면 신규 System 추가만 막고 기존 Registration은 유지됩니다."), 담당자(Knox ID: 검색 없이 Knox ID를 입력해 Enter로 여러 명을 넣는 태그 입력칸, 입력한 값 그대로 저장). 아래 상태 줄 "기본 정보 변경 · 저장 안 됨" / "기본 정보 저장됨"과 [기본 정보 저장]. 저장하면 "기본 정보를 저장했습니다. Input Draft는 별도로 저장합니다." 삭제(등록이 있으면 비활성)는 기존 위치. 오른쪽 안내 패널: 미발행이면 "다음은 입력 정의입니다 / 기본 정보가 준비됐어요. 입력 정의 탭에서 사용자에게 받을 Input을 추가하세요." [입력 정의로 이동 →], 발행됐으면 "입력 폼을 확인하려면 / 발행한 Input과 입력 화면은 입력 정의 탭에서 확인할 수 있습니다." 850px 이하에서는 안내 패널을 폼 아래로 |
  | 입력 정의 | **폼 편집기**: 흰 패널 하나에 머리 줄(왼쪽 모드 전환 `폼 구성` / `미리보기`, 오른쪽 "Input N개"와 Draft 편집 중 [Group 추가] [+ Input 추가]). `폼 구성`은 왼쪽 **폼 구성 영역**(구역과 Input을 설정 카드로 보이고, 눌러서 고른다. P9zw) + 오른쪽 **설정 영역**(고른 Input·Group의 설정). `미리보기`는 설정 없이 폼을 넓게 보이고 샘플 Project로 실제 입력을 시험한다. 상시 트리와 세 번째 미리보기 열은 없다. 850px 이하에서는 폼이 전체 폭이고 설정은 오른쪽 Drawer로 연다(style.md §7). 자세한 것은 아래 "입력 정의 편집기" |
  | 선후행 · 연결 | 탭 머리 "선후행 · 연결 / 다른 System과의 선후행 관계와 Input 값 재사용을 확인합니다.", 회색 안내 "독립적으로 사용하는 System이면 설정하지 않아도 됩니다. 선행 목록은 즉시 저장되고, Input 연결은 입력 정의의 Draft에서 편집합니다." 선행 System 목록(P System의 PR 선행 옆에는 "등록 안내 전용 · 연결 불가"), Input 연결 표(LINK/PREFILL, 타입 호환, 읽기 전용이며 [입력 정의에서 연결하기 →]로 이동), 이 System을 참조하는 후행 목록, [의존 그래프에서 보기] |
  | 기본 적용 · 알람 | 탭 머리 "기본 적용 · 알람 / 새 Project에 기본으로 추가할 System과 미리 알려 줄 시점을 정합니다.", 회색 안내 "필요할 때 설정하는 별도 운영 규칙입니다. Input 정의의 발행 여부와 저장 범위가 다릅니다." 기본 적용 Product Type, 선행 누락 경고, [기존 진행 중 Project에 적용…](이 System만), Alarm Rule 표(Product Type, Milestone, D-N 칩, 다음 발송 예정 = 아직 보내지 않은 단계 중 가장 가까운 발송일과 그 Project/Revision·D-N) |
  | 상태 체크 | 탭 머리 "상태 체크 / 등록 완료인 System이 실제로 정상 지원되고 있는지 확인합니다.", 회색 안내 "상태 체크는 System 단위 설정입니다. 이 탭에서 별도로 저장하며 Input Draft 저장·버전 발행에 포함되지 않습니다." 사용 여부(옆에 "저장된 설정 · 사용/사용 안 함" 태그, 미저장 선택과 구분), 쿼리 편집기, 결과 규약, 바인드 표, 샘플 Project(PR System이면 Revision도)로 [테스트 실행], 최근 결과 요약. 샘플 Project는 등록이 1건 이상 있는 Project만 나오고(상자를 열면 검색어 없이 앞 20건, 입력하면 그 안에서 검색), 고르기 전(PR System은 Revision까지)에는 [테스트 실행]이 비활성이다. 바인드 표("쿼리에 사용 가능한 바인드 변수")는 이 쿼리에 쓸 수 있는 바인드(`:project_code`, PR System의 `:revision`, 공통 Section 단일 값 Input마다 `:in_<key>`와 그 Input의 라벨)를 보여주고, 샘플을 고르면 값을 채운다. 바인드는 필요한 것만 쓰면 된다. 지금 쿼리에 없는 바인드(문자열·주석 안은 쓴 것으로 치지 않음)는 흐리게 보이고 값 칸에 "쿼리에서 안 씀"을 쓴다. 쿼리를 고치면 바로 다시 판단한다. [사용]으로 바꿀 때 SQL 칸이 비어 있으면 예제 쿼리(spec → 시스템 현황)를 넣고, 고치지 않은 채 [사용 안 함]으로 되돌리면 다시 비운다. 예제의 자리 표시(`<STATUS_COLUMN>`, `<MESSAGE_COLUMN>`, `<YOUR_STATUS_TABLE>`)가 남아 있으면 [저장]을 막고 저장 버튼 옆에 남은 것만 "예제에서 바꿀 곳: <STATUS_COLUMN>, <MESSAGE_COLUMN>"처럼 보여준다. 화면에서 [사용 안 함]을 고른 동안(저장 전이어도)은 샘플 Project·Revision과 [테스트 실행]이 비활성이고 "사용으로 바꾸면 테스트할 수 있습니다"를 보여준다. SQL 편집과 바인드 표는 그대로 쓸 수 있다. `:in_<key>` 값은 고칠 수 있다(이 System의 등록이 있으면 저장된 값으로 채우고, 없으면 "이 Project에 등록 없음"과 함께 비워 둔다). 표 아래에 값을 넣은 SQL을 "실행될 쿼리 (보기용 · 실제로는 바인드로 실행)"로 보여준다 |
  | Sync | 규칙은 spec → Sync Query. 배치는 사용자가 준 Sync 탭 시안(2026-11-05, 저장소에 두지 않음)을 따르고, 상태 체크의 자체 저장·샘플 Project·바인드 표와 입력 정의의 "골라서 편집"을 이어받는다. 상태 체크 탭처럼 탭 안에 자체 저장이 있고 상단 Draft 줄과 관계없다. 위에서 아래로: **머리 줄**(제목 "Sync Query"와 상태 태그 사용 중/사용 안 함/Sync 멈춤(적색), 아래 "등록 완료와 값 변경을 System 운영 테이블에 반영합니다." 오른쪽에 바로가기 "실행 결과"(미해결 실패가 있으면 적색 "· 실패 n건")와 "변경 이력". 누르면 그 카드로 스크롤), **Sync 멈춤 안내**(멈춤이면 적색 띠 "Sync가 멈춰 있습니다. 권한·테이블·컬럼 오류는 모든 건에서 같아 실행을 멈췄습니다." 아래 멈춘 시각, 멈추게 한 Project/Revision, 문장 순번과 Item, ORA 메시지, 안내 "권한을 수정했다면 재개하세요. 쿼리를 고쳐 저장해도 재개됩니다. 멈춘 동안의 변경은 재개 뒤 5분 안에 반영됩니다."와 [재개]. [재개]는 확인 대화상자("Sync를 재개할까요?", 저장하지 않은 쿼리는 적용되지 않는다는 안내)를 거친다), **문제 상태 안내**(참조 Input이나 실행 단위 Section이 최신 발행 버전에 없으면 경고 띠 "Sync Query가 참조하는 항목이 최신 버전에 없습니다: 문장 2 `:in_jira_key`, 문장 3 Item마다: Block" — 실행은 계속되고 Input은 저장된 값이 없으면 NULL로, Section은 남은 Item으로 실행된다고 덧붙임. [문장 확인]을 누르면 그 문장을 고르고, 문장 아래에도 같은 사유가 보인다). 그 아래 **Sync 설정** 카드: 머리에 "Sync 설정 · System 단위 설정 · 버전 발행 없이 저장"과 오른쪽 [사용 \| 사용 안 함] 선택(옆에 "저장된 설정 · 사용/사용 안 함" 태그, 미저장 선택과 구분). 머리 줄 아래 회색 안내 "Sync는 System 단위 설정입니다. 이 탭에서 별도로 저장하며 Input Draft 저장·버전 발행에 포함되지 않습니다."(P9zx) 몸통은 왼쪽 **문장 영역**과 오른쪽 **샘플로 테스트** 2열이다(850px 이하는 샘플이 아래로). 바닥 줄은 왼쪽 안내 "저장하면 다음 실행부터 적용됩니다. 처음 켜거나 쿼리를 바꿔도 기존 건을 일괄 실행하지 않습니다.", 오른쪽 저장 상태("저장됨 · MM-DD HH:mm" / "저장 안 됨"), [변경 취소](확인 대화상자 뒤 마지막 저장으로 되돌림), [Sync 설정 저장](바뀐 것이 없으면 비활성. 사용 안 함으로 저장하면 확인 대화상자 "Sync 사용을 중지할까요? 이후 변경을 운영 테이블에 반영하지 않습니다. 대기 중인 요청은 실행 직전 확인에서 건너뜁니다."). 저장하지 않은 변경이 있으면 탭에 점이 붙고 페이지를 떠날 때 경고한다(S8 상단). 샘플·테스트 값은 저장에 들어가지 않는다.<br>· **문장 영역**: "실행할 문장 N개"(오른쪽 "위에서 아래 순서로 실행"), 안내 "등록 완료가 되거나 등록 완료 상태에서 값이 바뀌면 저장 후 실행합니다. 여러 번 실행되어도 결과가 같도록 작성하세요.", 흐름 한 줄 "문장 순서대로 실행 → 모두 성공하면 함께 반영 · 실패하면 전체 롤백". 문장은 카드이고 하나를 골라 편집한다. 접힌 카드는 순번, "문장 N", 종류와 실행 단위("DELETE · Registration당 1번", "INSERT · Item마다: Block"), ↑↓ 순서 이동, 삭제(확인 대화상자). 고른 카드만 펼쳐 실행 단위 선택칸 "Registration당 1번" / "Item마다: <Item Section 이름>"(기본 Registration당 1번, Item Section이 없으면 선택칸 없음, 옆에 "이 건에 한 번 실행"/"선택한 Section의 Item마다 실행"), SQL 편집기와 [복사]를 보인다. 검사 위반·참조 문제는 그 문장 아래에 사유. 아래 [+ 문장 추가](새 문장을 고른 상태로), 안내 "INSERT INTO · UPDATE · MERGE INTO · DELETE FROM을 한 문장씩 작성하세요. 대상은 테이블만 가능합니다(View·DB link 불가). 끝의 ; 는 빼세요." 문장이 없으면 "아직 Sync Query가 없습니다. 문장을 추가하거나 아래 전체 교체 예시로 시작하세요." 맨 아래 접힌 **전체 교체 예시**("Item 삭제·이름 변경까지 반영하는 전체 교체 예시". 펼치면 "먼저 해당 Project·Revision의 행을 지우고, 현재 Item을 다시 넣습니다. Item이 0개라면 첫 번째 문장만 실행합니다."와 문장마다 [복사]가 있는 두 문장: 문장 1 `Registration당 1번` `DELETE FROM <대상> WHERE <프로젝트 컬럼> = :project_code`(PR System이면 `AND <Revision 컬럼> = :revision`), 문장 2 `Item마다` `INSERT INTO <대상> (…) VALUES (:project_code, …, :item_name, …)`. 안내 "매번 지우고 다시 넣으므로 트리거가 실행되고 행 ID가 바뀔 수 있습니다. 대상 테이블과 컬럼은 실제 환경에 맞게 바꾸세요." [이 예시로 작성]은 확인 대화상자 뒤 문장 목록을 이 두 문장으로 바꾼다. 저장 전까지 적용되지 않음).<br>· **샘플로 테스트**: 안내 "저장 전 문장 전체를 함께 확인하세요.", 샘플 Project(PR System이면 Revision도. 고르는 방식은 상태 체크와 같음), 고른 뒤 "Block 2개 · CPU, GPU의 저장된 값으로 테스트"처럼 Item 요약. **사용 가능한 바인드** 표는 하나이고 고른 문장 기준이다(머리에 "문장 N", "선택한 문장 기준 · 값 변경은 테스트에만 사용"). 그 실행 단위에서 쓸 수 있는 바인드만 나오고, Item 단위 문장이면 `:item_name`과 고른 Section의 Input이 더해진다. 형식은 상태 체크와 같다(이름·라벨·Section, 쿼리에 없으면 "쿼리에서 안 씀"). 표는 칸 폭을 넘지 않는다. 열 비율은 고정(바인드 28%, 뜻 20%, Section 20%, 값 32%)이고 긴 이름과 값은 칸 안에서 줄을 바꾼다. 샘플을 고르면 값을 채우고 고칠 수 있다. 샘플 Registration에 그 Section의 Item이 있으면 `:item_name` 칸은 "Item마다 실행"과 Item 이름 목록이고, 그 Section Input은 Item마다 칸이 하나씩(Item 이름 아래 저장된 값) 나와 Item별로 고칠 수 있다. Item이 없으면 "이 샘플에는 <Section> Item이 없습니다. Item 이름과 값을 직접 입력하세요."와 함께 직접 입력. [전체 문장 테스트 실행]은 고른 문장만이 아니라 지금 편집 중인 문장 전체를 실행한다(샘플 필수, 사용 안 함을 고른 동안 비활성. 안내 "실행 후 롤백합니다. 시퀀스와 자율 트랜잭션은 되돌려지지 않습니다."). 결과는 성공이면 "테스트 성공 · 전체 롤백"과 문장·Item별 영향 행 수, 실패면 실패한 문장·Item과 ORA 메시지, "전체 문장 롤백 · 운영 데이터에 반영되지 않았습니다."와 [실패한 문장 확인](그 문장을 고름). 문장·샘플·값을 바꾸면 결과를 지운다.<br>그 아래 **실행 결과** 카드: 머리 "실행 결과 N건", "Project·Revision별 최신 반영 상태 · Sync 실패는 등록 완료 상태에 영향을 주지 않습니다.", [새로고침]. 밑줄 탭 "전체 n" / "실패만 n"과 오른쪽 "Project 또는 Revision 검색". 한 줄이 Registration 하나, 열: Project/Revision(Project 표시 이름과 Revision 태그. Project를 누르면 입력 화면, 삭제된 Registration은 "(삭제됨)"이고 누를 수 없음), Sync 상태(대기·재시도 대기·실행 중·반영됨·건너뜀·실패 배지. 재시도 대기는 툴팁에 다음 실행 시각), 이벤트(등록 완료/변경, 남은 요청이 있을 때, 없으면 —), 마지막 시도 시각, 시도 횟수, 영향 행 수, 오류/안내(실패는 문장 순번·Item과 적색 ORA 메시지, 길면 줄임표와 툴팁. 대기 "다음 실행을 기다리고 있습니다", 실행 중 "문장 목록을 실행하고 있습니다", 건너뜀은 사유 "Sync 사용 안 함"/"등록 완료 아님"/"삭제된 Registration", 멈춤 동안의 대기는 "Sync 멈춤 · 재개를 기다리고 있습니다"), 동작([기록], 미해결 실패 행의 [재실행]. Sync 멈춤이면 비활성과 툴팁 "Sync를 재개한 뒤 재실행할 수 있습니다", 사용 안 함이면 "Sync를 사용으로 저장한 뒤 재실행할 수 있습니다"). [재실행]은 확인 대화상자("최신 저장된 Sync 설정과 현재 저장된 입력 값으로 다시 실행합니다. 시도 횟수는 0으로 돌아갑니다." 편집 중인 변경은 쓰지 않는다는 안내) 뒤 그 행이 대기로 바뀐다. [기록]은 **시도 기록** 대화상자를 연다(머리에 Sync 상태, 현재 요청의 시도 횟수, 최근 영향 행 수. 3회 실패면 "3회 실패해 자동 재시도가 멈췄습니다. 입력 값이나 쿼리를 고친 뒤 재실행하세요." 시도마다 시각, 결과, 시도 번호, 영향 행 수, 오류, 접힌 "이 시도에 사용한 문장 보기 · 정의 #n"(읽기 전용)). 바닥 줄 "n건 표시 / 전체 n건"과 "시도 기록 보관 90일 · 시도 횟수는 현재 요청 기준". 결과가 없으면 "아직 실행 결과가 없습니다. Sync를 사용으로 저장한 뒤 등록 완료 또는 값 변경이 생기면 여기에 표시됩니다.", 필터·검색에 맞는 것이 없으면 안내와 [전체 결과 보기]. 맨 아래 접힌 **변경 이력** 카드("변경 이력 n건 · 저장 시점의 문장과 사용 여부". 펼치면 시각, 변경자, 사용 여부, 문장 수, 지금 설정이면 "현재 설정". [문장 보기]는 그때의 문장 전체를 읽기 전용 대화상자로) |
  | 버전 · 일괄 적용 | 탭 머리 "버전 · 일괄 적용 / 발행한 System Version을 확인하고, 기존 Registration에 적용할 버전을 관리합니다." 버전 목록(Draft/발행/종료), 변경 요약, 일괄 적용 미리보기(현재 → 적용 후, 변화 사유, 대상 선택). 발행 직후 이 탭으로 이동. **첫 발행 완료 상자**(P9zx): [vN 발행하기]로 v1을 발행하고 이 탭으로 왔을 때만(이동할 때 넘기는 router state. 새로고침하거나 다시 들어오면 보이지 않는다) 초록 상자 "첫 폼을 v1으로 발행했습니다" / "사용자가 이 System을 추가하고 정보를 입력할 수 있습니다. 처음 발행한 버전이라 기존 Registration에 일괄 적용할 내용은 없습니다."(사용 중지면 "현재 사용 중지 상태입니다. 기본 정보에서 사용으로 바꾸면 사용자가 새로 추가할 수 있습니다."), [발행한 폼 확인](입력 정의, 발행 버전 미리보기) [Sync 설정으로 ›] [상태 체크로 ›]. 발행 버전이 없으면 "아직 발행한 버전이 없습니다. 입력 정의에서 폼을 구성하고 발행하세요." [입력 정의로 이동 →]. 기존 Registration이 없으면 일괄 적용 자리에 "기존 Registration이 없습니다. 이후 새 버전을 발행하면 적용할 대상을 여기서 선택할 수 있습니다." |
  | 조회 SQL | 탭 이름 "조회 SQL"(URL 값은 `pivot` 그대로). 탭 머리 "조회 SQL / System 담당자가 이 System의 값을 조회할 SQL을 복사합니다."와 같은 줄 오른쪽에 "등록 완료만"(두 SQL에 함께 적용). 그 아래 카드 두 개: **값 목록 SQL**("System 전체 Section · 값 1개당 1행 · 값 열은 INPUT_DATA", [복사], 생성된 SQL, 아래 안내), **PIVOT SQL**("선택한 버전·Section의 Input을 열로 펼침", 오른쪽에 기준 버전·Section 선택과 [복사]를 한 묶음으로, 생성된 SQL, 아래 안내) |

- **입력 정의 편집기** ([ADR-0020](../adr/0020-implicit-common-section-and-list-subcat.md), [ADR-0031](../adr/0031-input-group-not-subcategory.md). P9zi~P9zk에서 3단 트리 편집기를 바꿨다)
  - **화면 용어**: Common = Input Group이 없는 공통 Input. Input Group = 공통 Section 안의 표시용 묶음으로 값은 **한 번** 입력한다(Section을 만들지 않는다). Item별 Input Group = Sub Category Section으로 같은 Input을 **Item마다** 입력한다. 두 Group은 같은 종류가 아니고 중첩도 없다.
  - **Draft 줄**(탭 맨 위, 주황 상자. P9zx): `Draft` 태그(기존 System이면 옆 작은 글씨 "vN 기준"), "저장해도 사용자에게 공개되지 않습니다", 저장 상태("저장하지 않은 변경" 시계 아이콘 / "Draft 저장됨 · HH:mm" 체크 아이콘), "경고 N건"(있을 때만, 발행은 막지 않음), 오른쪽 [Draft 폐기](보조, 확인 대화상자 "Draft를 폐기할까요?") [Draft 저장] [발행 전 검토 →](주요). 시각은 이 화면에서 마지막으로 저장한 때이고, 화면을 새로 열었을 때는 시각 없이 "Draft 저장됨"이다(API에 Draft 저장 시각이 없다). 변경 건수와 변경 요약은 검토 대화상자에서 본다.
    - 발행 버전 보기(읽기 전용): 회색 상자에 `vN · 발행됨` 태그, "라벨·설명·이름·Item 입력 안내는 바로 고칠 수 있고, 그 밖의 변경은 Draft에서 합니다.", [표시 정보 저장](고친 것이 있을 때) [편집 시작].
    - 저장·발행이 실패하면 줄 아래에 오류 목록. 제목은 "저장하지 못했습니다" / "발행하지 못했습니다", 항목은 `<Input 이름> · <해결 문장>`이고 Key·속성 이름은 툴팁이다(문장: [P9zx 진행 기록 → 문구 대조표 B](../progress/P9zx-s8-publish-review-and-resume.md#b-저장발행-거부-오류-labelsts--violationlabel)).
  - **다음 할 일 안내**(Draft 줄 아래 파란 상자, 발행 버전이 없는 System의 Draft에서만): 제목 "첫 폼 발행 · 다음 할 일". 판정은 폼 구성의 모자람 판정과 같다.

    | 상태 | 본문 | 버튼 |
    |---|---|---|
    | 설정이 모자란 Input이 있음 | `<Input 이름> · <첫 문제>` | 설정 이어하기 (그 Input을 고르고 해당 구역으로) |
    | Input 없음 | 사용자에게 받을 정보를 Input으로 추가하세요. | Input 추가 |
    | 폼 구성 모드, 모두 준비됨 | 선택지 설정이 끝났어요. 입력 화면에서 직접 입력해 보세요. | 미리보기 |
    | 미리보기 모드 | 입력할 폼을 확인했으면 발행 전 검토를 진행하세요. | 발행 전 검토 |

  - **발행 전 검토 대화상자**(P9zx): [발행 전 검토 →]와 안내의 [발행 전 검토]에서 연다. 여는 것만으로는 저장·발행하지 않는다. 현재 편집 내용을 기준으로 보인다.
    - 제목 "발행 전 검토", 머리 "이 내용으로 폼을 발행할까요? / 현재 작성한 내용을 기준으로 검토합니다. 발행하면 사용자가 이 System을 사용할 수 있어요." 새 버전이면 둘째 문장은 "발행하면 새 Registration부터 이 버전을 따릅니다. 기존 Registration은 버전 · 일괄 적용 탭에서 옮길 수 있습니다."
    - 결과 줄: 문제가 있으면 "N가지 설정을 먼저 확인해 주세요 / 아래 '수정하기'를 누르면 필요한 설정으로 이동합니다.", 없으면 "첫 버전으로 발행할 수 있어요 / Input 이름과 선택지, 필수 입력 여부를 마지막으로 확인하세요."(새 버전이면 "vN으로 발행할 수 있어요"), 오른쪽 `vN` 태그.
    - 문제 목록: `<Input 이름>` + 해결 문장 + [수정하기 ›](대화상자를 닫고 오류 목록과 같은 이동). 대상은 클라이언트가 아는 문제(폼 구성의 모자람 판정, 이름 비었음, 중복 Key)다. 서버 검사 결과는 발행을 눌렀을 때 받는다.
    - 기본 정보에 저장 안 된 변경이 있으면 알림 "기본 정보 탭의 변경은 따로 저장합니다. 발행에는 포함되지 않습니다."(발행을 막지 않음).
    - 빈 Input Group이 있으면 알림 "Input이 없는 Group N개 / <이름들> · 저장되지 않으며 발행한 폼에 나타나지 않습니다."
    - "System 기본 정보" 구역: 이름/Code, 사용 단위(예: "Project마다 한 번 · P"), 담당자, [수정](기본 정보 탭).
    - "Input N개 · 필수 입력 M개" 구역: Input마다 이름·`필수 입력` 태그, `<타입> · <Group 이름 또는 별도 Group 없음>`, 폼 구성 카드와 같은 요약, [설정 ›]. Input이 없으면 "Input 없이 사용 · 사용자에게 추가 정보를 받지 않습니다." [구성 수정].
    - 새 버전이면 "변경 내용" 구역(머리 "vN 대비 · 마지막 저장 기준", 변경 목록과 경고 목록, 없으면 "변경 없음"). 저장하지 않은 변경이 있으면 "저장하지 않은 변경은 발행할 때 저장된 뒤 반영됩니다".
    - 조회 쿼리나 Action이 있으면 주황 알림 "실제 연결 결과는 확인하지 않았습니다 / 조회 쿼리 N개 · 외부 Action M개."
    - 오른쪽(850px 이하는 아래) "발행하면 달라지는 점": "사용자가 System을 추가하고 정보를 입력할 수 있습니다." / "현재의 Input 정의가 System Version vN으로 만들어집니다." / "발행한 Input의 Key·타입·소속 Section은 바꿀 수 없습니다." 아래 "Sync와 상태 체크는 필수 발행 조건이 아닙니다. 발행 후 해당 탭에서 설정할 수 있습니다."
    - [계속 작성](닫기) [vN 발행하기](주요, 문제가 있어도 막지 않는다. 서버가 최종 판정한다). 누르면 기존처럼 저장 → 발행이다. 실패하면 대화상자를 닫고 Draft 줄 아래 오류 목록을 보인다(편집 내용은 남는다). 성공하면 성공 메시지 "vN를 발행했습니다"만 보이고 바로 버전 · 일괄 적용 탭으로 간다(결과 대화상자는 두지 않는다. 검토 대화상자·첫 발행 완료 상자와 겹친다. 사용자 결정 2026-11-13).
  - **폼 구성 영역**(P9zw. 가운데는 값을 넣는 곳이 아니라 설정할 대상을 고르는 곳이다)
    - **머리 줄**: 왼쪽 Segmented `폼 구성` / `미리보기`(아이콘 + 글자). 오른쪽 "Input N개", Draft 편집 중에만 [Group 추가](일반) [+ Input 추가](주요). 발행 버전 읽기 전용 보기의 Draft/발행 버전 전환도 이 줄에 둔다.
    - **패널 머리**: "폼 구성 [N개]", 아래 회색 "Input을 선택하면 설정 패널이 열립니다. 실제 값은 '미리보기'에서 입력하세요." 그 아래 Group 바로가기 줄(아래), 본문 맨 위 회색 "왼쪽 핸들을 끌어 순서를 바꾸거나 Group으로 옮기세요."(Draft 편집 중).
    - 구역 순서: `Common` → Input Group들 → Item별 Input Group들. Input Group도 Item별 Input Group도 없으면 구역 머리 없이 Input 카드 목록만 보인다.
    - **Common**: Group이 하나라도 있으면 비어 있어도 보인다. Input Group과 같은 상자(머리 + 들여쓴 몸통)이고 머리는 "Common" + 작은 글씨 "별도 Group에 속하지 않은 Input"(아이콘·개수·⋯ 없음). 비어 있으면 놓을 자리 "Group에 속하지 않을 Input을 여기에 놓으세요." 맨 위 고정이고 이동·삭제·이름 변경이 없다.
    - **Input 카드**(한 줄, 누르면 고른다): 왼쪽 끌기 핸들(카드 밖) │ 타입 아이콘 │ 이름 + `필수 입력` 태그 / 작은 글씨 `<타입> · <타입 설명>` / 설정 요약 │ 오른쪽 "설정하기 ›"(고른 카드는 "설정 중"). 입력칸·화살표·체크 모양은 그리지 않는다(실제 모양은 미리보기에서 본다). Input Key는 보이지 않는다(설정의 위치와 Input Key). 긴 이름은 `…`로 줄이고 전체 이름은 툴팁으로 본다. 고른 카드는 옅은 파랑 배경과 테두리로 강조한다.
      - 타입 설명: Text "직접 적는 짧은 텍스트", Dropdown "목록에서 하나 선택"(다중 선택이면 "목록에서 여러 개 선택"), Button "선택지를 버튼으로 표시"(다중 선택이면 "여러 개 선택"), Checkbox "확인 여부를 체크".
      - 설정 요약: 설정이 모자라면 주황 태그(선택지가 없으면 "선택지 설정 필요", 그 밖은 "설정 확인 필요"). Dropdown·Button은 직접 목록이면 표시 이름을 ` · `로 잇고, 쿼리면 `조회 쿼리` 태그 + "선택지를 쿼리로 가져옴", API면 `API` 태그 + "<옵션 API 이름>에서 가져옴"(예: "Jira – Project 목록에서 가져옴"). Checkbox는 Action이 없으면 "확인 여부만 입력", 있으면 "<Action 이름> 연결 · 미리보기에서는 검증하지 않음". Text는 정규식이 있으면 "입력 검증 규칙 있음", 없으면 "텍스트 직접 입력". 기본값이 있으면 보라 태그 `기본값 <이름>`. Link 배지는 줄 끝. 모자람 판정은 저장 때 서버가 거절하는 규칙을 그대로 따른다(새 규칙을 두지 않는다): 필요한 속성이 없음, 직접 목록인데 선택지가 없음, 쿼리인데 조회 쿼리가 없음, API인데 옵션 API나 필수 인자가 없음(이 넷이 옵션이면 "선택지 설정 필요"), 그리고 마지막 저장·발행에서 거절된 Input("설정 확인 필요").
    - **Input Group 상자**: 머리(Group 아이콘, "<이름> [N개]", 작은 글씨 "Input Group · 아래 정보를 한 번 입력", 오른쪽 ⋯ 메뉴) + 몸통(들여쓴 카드들) + 몸통 끝 "+ 이 Group에 Input 추가"(Draft 편집 중). 비어 있으면 "아직 Input이 없습니다 / 기존 Input을 여기에 끌어 놓거나, 아래에서 새로 추가하세요."와 작은 글씨 "Input이 없는 Group은 저장되지 않습니다". 머리를 누르면 그 Group을 골라 설정 영역에 보인다(따로 연필 버튼은 두지 않는다. 머리와 같은 동작이었다).
    - **Item별 Input Group 상자**: 같은 모양에 반복 아이콘, "Item별 Input Group · 사용자가 이름 붙인 Item마다 입력". 비어 있으면 "이 Group에서 Item마다 받을 Input을 새로 추가하세요." Input 정의는 한 벌만 보인다.
      - User Defined이면 상자 안 맨 위(Input 정의 위)에 PM 화면의 추가 영역 모양(라벨 · 입력 안내 · 이름칸 · [+ `<명칭>` 추가])을 비활성으로 보이고, 설정에서 편집 중인 Item 입력 안내를 바로 반영한다(P9zq). 눌러서 고르는 대상이 아니다.
    - 본문 끝 줄: "실제 값은 '미리보기'에서 시험하세요." + "+ Input 추가"(Draft 편집 중).
    - **패널 아래 줄**: 왼쪽 상태 문구, 오른쪽 [미리보기 →]. 모자란 Input이 있으면 "**N개 Input**에 설정이 더 필요해요. 미리보기에서도 확인할 수 있습니다.", 모두 준비됐으면 "Input **N개**를 구성했어요. 다음은 입력 화면에서 직접 입력해 보세요.", Input이 없으면 "사용자에게 받을 정보를 하나씩 추가하세요."
    - **빈 폼**(Input·Group 모두 없음): 가운데 아이콘, "사용자에게 어떤 정보를 받을까요?", "Input을 추가하거나 Group을 먼저 만들어 보세요. Input은 나중에 드래그해서 Group으로 옮길 수 있어요.", [+ 첫 Input 추가] [Group 먼저 만들기]. Input 없이 발행하는 것은 막지 않는다.
    - **Group 바로가기** 줄: 구역마다 "이름 Input 수" 버튼. 누르면 그 구역으로 스크롤하고 그 구역을 고른다. 필터가 아니고, 많으면 그 줄 안에서 가로로 스크롤한다. 구역 머리가 없으면 숨긴다.
    - **스크롤(P9zl)**: 851px 이상 폼 구성 모드에서는 편집기 패널 몸통 높이를 화면(iframe) 높이에 맞추되 최소 520px을 지키고(iframe이 낮으면 페이지가 스크롤한다), 폼 구성 영역과 설정 영역이 각자 세로로 스크롤한다. 폼이 짧아도 설정 길이만큼 늘어나지 않는다. Group 바로가기 줄은 폼 위에 고정된다. 바로가기·추가 뒤 이동·오류 목록 링크·드래그 자동 스크롤·미리보기에서 돌아올 때의 위치 복원은 폼 영역의 스크롤을 기준으로 한다. 850px 이하는 지금처럼 페이지가 스크롤한다.
    - 처음 열면 첫 Input을 고른다. Input을 누르면 그 Input의, Group 머리를 누르면 그 Group의 설정이 보인다.
  - **추가**: 머리 줄의 [+ Input 추가]·[Group 추가](Draft 편집 중에만), 본문 끝 "+ Input 추가", Group 상자의 "+ 이 Group에 Input 추가", 빈 폼의 두 버튼에서 연다. 무엇을 추가할지 고르는 화면은 없다.
    - **Input 추가** 대화상자: 제목 "Input 추가", 머리말 "사용자에게 받을 정보 한 가지를 만듭니다."
      - `Input 이름*`(placeholder "예: 실행 환경, Jira Project Key") → "어떤 방식으로 받을까요?" 타입 카드 네 개(아이콘 + 이름 + 타입 설명, 처음은 Text) → 추가할 위치 → 안내 "추가한 뒤 오른쪽에서 이름과 필요한 값 규칙을 정할 수 있어요." → [취소] [추가하고 설정하기 →].
      - 추가할 위치는 구역이 둘 이상일 때만 보인다: `Common · 별도 Group 없음` / Input Group들 / Item별 Input Group들("<이름> · Item마다 입력"). 기본값은 고른 Input의 구역 또는 고른 구역, 없으면 `Common`. Group 상자의 "+ 이 Group에 Input 추가"로 열면 선택 대신 "<Group 이름> / 이 Group의 Input으로 추가합니다."를 보인다.
      - Input Key는 이름에서 자동으로 만든다(spec.md "Key 자동 생성"). 만들 수 있으면 칸을 보이지 않는다. 한글만이라 만들 수 없으면 Input Key 칸과 "Key를 만들 수 없습니다. Input Key를 직접 입력하세요"를 보이고, 형식·중복 오류도 그 칸에 보인다. 직접 고친 Key는 이름을 바꿔도 덮어쓰지 않는다. 추가한 뒤에는 설정의 위치와 Input Key에서 고친다.
      - 오류가 있으면 [추가하고 설정하기 →]가 비활성이다. 추가하면 그 구역 끝에 넣고 새 Input을 고르고, 카드가 보이게 폼을 스크롤하며, 설정 영역은 필요한 구역(Dropdown·Button은 선택지 설정)이 보이게 스크롤한다. 850px 이하는 설정 Drawer를 연다. 필수·선택지·쿼리·기본값·연결은 추가한 뒤 설정에서 정한다.
    - **Group 추가** 대화상자: 제목 "Input을 Group으로 묶기", 머리말 "Group은 관련된 Input을 묶는 영역입니다. 실제로 받을 정보는 Group 안의 Input으로 만듭니다." 부제 "어떻게 묶을까요?" 아래 세로 라디오 카드 두 개(처음은 첫째): "관련된 Input을 한곳에 모으기" — "Input Group · 실행 환경과 실행 모드를 '실행 설정'으로 묶습니다. 값은 한 번 입력합니다." / "Item마다 같은 Input 받기" — "Item별 Input Group · 사용자가 이름 붙인 각 Item에 같은 정보를 받습니다." 만든 뒤 바꿀 수 없다. 아래에 도움말 "Group만 먼저 만들 수 있습니다. 기존 Input은 나중에 끌어 놓으세요."와 [취소] [Group 만들기].
      - 관련된 Input을 한곳에 모으기: 이름 하나만 받는다(Key 없음. 바인드·View에 쓰이지 않는다). Input Group들의 끝에 빈 Group이 생기고, 그 Group이 골라진다(Input 추가는 열지 않는다).
      - Item마다 같은 Input 받기: **Item Type**(Sub Category 타입) combobox를 먼저 고른다. 이 System에 이미 있는 목록형 타입("이미 있음")과 P System에서 Revision이 필요한 타입("P System에서 쓸 수 없음")은 비활성으로 이유와 함께 보인다. User Defined를 고르면 이름 칸과 Section Key 칸이 나타난다(여러 개 둘 수 있다). 목록형을 고르면 이름은 타입 이름, Key는 타입 코드로 정해지고 칸은 없다. 아래에 "원하는 Item Type이 없으면 기준 정보에서 추가하세요"와 S11 링크(저장하지 않은 변경이 있으면 이동 전에 경고). Item별 Input Group들의 끝에 넣고 최소 Item 수는 1.
      - 이름 규칙(spec.md → Input Group)은 입력하는 동안 바로 칸 아래에 보이고 [Group 만들기]가 비활성이다. 예: "Common"(대소문자 무시)이면 "Common은 Input Group이 없는 Input의 구역 이름이라 쓸 수 없습니다", 이미 있는 구역 이름이면 "같은 이름의 구역이 있습니다".
  - **이동**: Input 카드와 Group 머리 왼쪽의 핸들을 끌어 옮긴다(키보드: 핸들에서 Space로 잡고 ↑↓, Space로 놓기, Esc 취소). 고르거나 hover·focus한 카드·Group 머리의 [⋯](접근 이름 "<라벨> 더보기")에 [위로] [아래로] [삭제]가 있고, 고른 Input에서 Alt+↑/↓로도 한 칸 옮긴다(입력 칸에 있을 때는 아님). 매 줄에 늘 보이는 ↑↓·삭제 버튼은 없다.

    | 대상 | 옮길 수 있는 곳 | 옮길 수 없는 곳 |
    |---|---|---|
    | `Common` | 없음 | 모든 위치 |
    | Input Group | 다른 Input Group 사이(안의 Input이 함께 간다) | `Common` 위, Item별 구역, 다른 Group 안 |
    | Item별 Input Group | 다른 Item별 Input Group 사이 | 공통 구역들, 다른 Group 안 |
    | 공통 Section Input | 구역 안, `Common` ↔ Input Group 사이 | Item별 구역 |
    | Item별 구역의 Input | 같은 Section 안 | 다른 Section, 공통 구역 |

    - 다른 Input 위에 놓으면 그 앞으로, 구역의 빈 곳이나 끝에 놓으면 그 구역 끝으로 간다. 옮길 수 없는 곳에서는 놓을 수 없다는 표시와 이유를 보이고 아무것도 바뀌지 않는다. [위로]·[아래로]와 Alt+↑/↓는 그 구역 안에서만 움직이고 구역의 첫째·마지막에서 비활성이다.
    - 공통 Input을 다른 공통 구역으로 옮기는 다른 방법은 설정의 "Input 위치" 선택이다(대상 구역 끝으로).
    - 거절 이유는 이동 안내 줄에 보인다. 예: Item별 Input을 다른 곳으로 옮길 때 "Item별 Input은 같은 Group 안에서만 순서를 바꿀 수 있습니다.", 공통 Input을 Item별 Input Group으로 옮길 때 "Item별 Input Group에는 기존 Input을 옮길 수 없습니다. 이 Group에서 새 Input을 추가하세요." 옮긴 뒤에는 같은 줄에 "<이름> · <구역>의 N번째로 이동했어요."를 보인다.
  - **삭제**(⋯ → [삭제], 확인 후): Input은 라벨·Key와 후행이 연결했으면 그 후행을 보인다. Input Group은 이름·Input 수와 "Input은 Common으로 이동합니다"(안의 Input은 지우지 않고 `Common` 끝으로). Item별 Input Group은 이름·Input 수와 "안의 Input도 함께 삭제합니다". 취소하면 그대로다. 삭제한 뒤에는 이웃 Input이나 원래 구역이 골라진다.
  - **빈 Input Group 저장 확인**: [Draft 저장]을 누를 때 Input이 없는 Input Group이 있으면 "Input이 없는 Input Group은 저장되지 않습니다: Regression, Environment" 확인 대화상자([저장] [취소])를 먼저 보인다. [저장]하면 빈 Input Group은 사라진다. 마지막 Input을 지우거나 옮겨 빈 Input Group도 같다. 발행 경로에서는 확인 대화상자 대신 검토 대화상자의 알림을 보인다(P9zx).
  - **설정 영역**: 머리는 "Input 설정" / "Input Group 설정" / "Item별 Input Group 설정". Input이면 아래 회색 "<이름>"(필수면 "<이름> · 필수 입력"), 오른쪽 타입 태그. 아무것도 고르지 않았으면 연필 아이콘과 "Input을 추가하거나 선택하면 이곳에서 이름과 값 규칙을 정할 수 있어요."
    - `Common`: 공통 구역 안내와 [Input 추가]. 이름은 `Common`으로 고정이라 이름 칸이 없다(spec.md → Section).
    - Input Group: "Input Group · 한 번 입력", "Group 이름"(이름 규칙을 어기면 칸 아래 오류. 바꾸면 안의 Input의 소속 이름도 바뀐다), 끝에 [Group 삭제](Draft 편집 중, 삭제 확인은 아래 삭제와 같다).
    - Item별 Input Group: "Item별 Input Group · Item마다 입력", "Group 이름"(같은 규칙), "Item Type"(읽기 전용. 추가할 때 정하고 바꿀 수 없다), 최소 Item 수, Section Key, 끝에 [Group 삭제].
      - User Defined이면 그 아래 구분선 뒤 **Item 입력 안내** 묶음(P9zq, spec.md → Section 정의): Item 명칭(선택, placeholder "예: Dashboard", 도움말 "이름 라벨, 추가 버튼과 개수 안내에 사용합니다. 비우면 Item으로 표시합니다."), 입력 안내(선택, 여러 줄, placeholder "사용자가 무엇을 추가하면 되는지 설명하세요.", 도움말 "이름 입력칸 위에 항상 표시합니다."), 이름 입력 예시(선택, placeholder "예: ABC 버그 현황", 도움말 "빈 이름 입력칸 안에 표시합니다. 실제 값으로 저장하지 않습니다."). 바이트를 넘으면 그 칸 아래 "UTF-8 기준 N바이트 이내로 입력하세요."이고 저장을 막는다. 목록형이면 묶음이 없다.
    - **Input**: 기본(항상 보임) → 타입별 구역(접지 않음) → 접히는 구역. 접힌 머리에는 오른쪽에 "선택 사항" 또는 "상세"와 지금 설정의 요약을 보인다.

      | 순서 | 구역 | 처음 상태 | 내용 | 요약 예 |
      |---|---|---|---|---|
      | 1 | 기본 | 항상 보임 | Input 이름* → 설명 · Description(여러 줄, placeholder "어떤 정보인지, 어떻게 입력하면 되는지 알려 주세요.", 도움말 "입력 화면에서 사용자에게 보이는 안내입니다.") → 스위치 "필수 입력" → 도움말 "Input 설정은 Draft 저장 후 발행해야 적용됩니다." | |
      | 2 | 선택지 설정(Dropdown·Button) / 체크할 때의 동작(Checkbox) | 항상 보임 | 아래 | |
      | 3 | 선행 연결 · 선택 사항 | 접힘 | 연결 원본, Link/Prefill | 연결 안 함 / Link · <System> / Prefill · <System> |
      | 4 | 기본값 · 선택 사항 | 접힘. 기본값이 있으면 펼침 | 기본값 출처와 값 | 없음 / 고정 값 · 1개 / 정적 목록 · 1개 / 쿼리 사용 / Link로 사용 안 함 |
      | 5 | 입력 검증 · 선택 사항(Text) | 접힘. 정규식이 있으면 펼침 | 입력 검증 · 정규식 | 입력 검증 규칙 있음 / 없음 |
      | 6 | 위치와 Input Key · 상세 | 접힘 | Input 위치(공통 Section이고 Input Group이 있을 때. "Common · 별도 Group 없음"과 이 Draft의 Input Group들, 바꾸면 대상 구역 끝으로. Item별이면 "<이름> · Item별 Input Group / 생성 후에는 소속 Section을 바꿀 수 없습니다.") → 타입(새 Input만 변경) → Input Key* | <key> · 발행됨 · 변경 불가 / 발행 전 수정 가능 |

      - Text는 2번 대신 초록 안내 "바로 사용할 수 있는 Input이에요 / 텍스트를 직접 받습니다. 필요하면 설명이나 기본값을 더해 주세요."를 둔다.
      - 2번 구역의 오류는 구역 아래 빨간 글씨다(오류 목록 연결은 같다).
      - 적용되지 않는 구역은 보이지 않는다(Checkbox의 선행 연결, Action이 있는 Checkbox의 기본값). 속성은 Input 타입 속성 정의대로 그리고, 위 구역에 정해지지 않은 속성은 2번 구역에 둔다.
      - 오류가 있는 구역은 요약 앞에 "오류 N", 경고가 있으면 "경고"를 글자로 둔다. 오류·경고가 있는 구역은 처음 보일 때와 저장 결과를 받을 때 펼친다. 접어도 표시는 남는다.
      - 발행된 Input·Section의 Key는 읽기 전용이고 같은 안내를 붙인다. Draft에서 새로 만든 것은 타입·Key를 고칠 수 있다. 새 Input의 타입을 바꾸면 타입별 설정이 지워지므로, 써 둔 설정이 있으면 먼저 "타입을 바꾸면 선택지·기본값 설정이 지워집니다"로 확인한다.
    - **Key 칸 안내**: 입력한 Key를 넣어 용도를 보여준다.
      - Input Key: "자동으로 부여한 내부 식별자입니다. 영문 소문자로 시작하며 발행 후에는 바꿀 수 없습니다." 아래에 예시 세 줄: 쿼리(옵션·기본값·Action) `:in_<key>`, Action 템플릿 `{{in.<key>}}`, 담당자 View `V_REG_VALUE`에서 `INPUT_KEY = '<key>'`.
      - Section Key: "담당자 View(`V_REG_VALUE`)에서 `SECTION_KEY = '<key>'`로 이 그룹의 값만 골라낼 때 씁니다. 발행 후에는 바꿀 수 없습니다."
    - **입력 검증**(Text): 라벨 "입력 검증 · 정규식", placeholder "예: ^[A-Z][A-Z0-9_]*$", 도움말 "특정한 형식만 허용할 때 사용합니다. 비워 두어도 됩니다." 옆 툴팁에 전체 안내: "이 칸에 입력한 값을 저장할 때 형식을 검사합니다. 맞지 않으면 저장되지 않습니다. 정규식으로 적고, 값 전체를 검사하려면 ^로 시작해 $로 끝내세요. 예: ^[A-Z]{3}-\d+$ → ABC-12 통과, abc-12 막힘. 비우면 검사하지 않습니다."
    - **선택지 설정**(Dropdown·Button): 소제목 오른쪽 작은 글씨 "이 타입에 필요한 설정".
      - 안내 상자: 선택지가 모자라면 주황 "다음으로, 선택지를 정해 주세요 / 사용자가 고를 수 있는 목록이 있어야 이 Input을 사용할 수 있어요.", 준비됐으면 초록 "선택지가 준비되었어요 / 기본값은 아래에서 선택적으로 지정할 수 있어요."
      - 출처 전환 `[직접 목록 작성] [쿼리로 가져오기] [API로 가져오기]`(옵션 출처 STATIC / QUERY / API. 선택지 이름은 코드 `OPTION_SOURCE`에서 읽는다). 셋은 설정 영역 폭에 나란히 들어가지 않아 세로로 쌓고 영역 폭을 채운다(P9zzh).
      - 직접 목록: 위 "핸들을 끌어 표시 순서를 바꾸세요.", 머리 `표시 이름 | 저장 값`, 행마다 왼쪽 끌기 핸들(접근 이름 "선택지 N 이동")·두 칸·오른쪽 × 삭제 아이콘(접근 이름 "선택지 N 삭제"), 아래 "+ 선택지 추가"와 "위에서부터 표시됩니다", "표시 이름은 사용자에게 보이고, 저장 값은 내부에서 사용됩니다." 비어 있으면 "아직 선택지가 없습니다. / 선택지를 추가하고 표시 이름과 저장 값을 작성하세요." 핸들을 끌거나 키보드(핸들에서 Space 후 ↑↓)로 순서를 바꾸고, 이 순서가 PM 화면의 목록 순서이자 다중 선택 값의 저장 순서다(P9zu).
      - 쿼리: "ADMIN Query로 선택 목록을 가져옵니다." [조회 쿼리 작성]/[조회 쿼리 편집](아래 SQL 편집 대화상자), 도움말 "선택지의 표시 이름과 저장 값을 반환하는 쿼리가 필요합니다."
      - API(P9zzh, spec.md → 옵션 API): "미리 등록된 API로 선택 목록을 가져옵니다." 아래 `API` 선택 칸(등록된 옵션 API의 이름, 예: "Jira 목록", "Jira – Project 목록", "Jira – Issue Type 목록"). 고르면 그 API가 선언한 인자 칸이 나온다(필수는 `*`). 다른 API로 바꿀 때 인자에 값이 있으면 지워진다고 먼저 알린다.
        - 일반 인자: 글자 칸 + [Input 값 넣기 ▾](아래 플러그인 인자와 같은 메뉴와 후보 규칙). 안내 "고정 값을 적거나 [Input 값 넣기]로 입력된 값을 쓸 수 있습니다. 예: project_key에 {{in.jira_project}}"
        - Jira 연결 인자: 라디오 두 개. "사용자가 고른 Jira" — 같은 System에서 API가 "Jira 목록"인 Input 중 고른다(후보 규칙은 [Input 값 넣기]와 같고, Jira 목록 Input만 보인다. 없으면 비활성과 툴팁 "먼저 'Jira 목록' API를 쓰는 Dropdown을 추가하세요"). "고정" — 설정된 Jira 중 고른다(이름(키)으로 보인다). 안내 "고정하면 사용자 화면에 Jira 선택 칸이 없습니다."
        - 도움말 "목록은 사용자가 열 때마다 API를 호출해 가져옵니다. '미리보기'에서 실제 목록을 확인하세요."
      - 저장 전에 출처를 오가도 써 둔 목록과 고친 SQL은 남고, 저장할 때는 고른 출처의 것만 보낸다. Dropdown·Button은 스위치 "여러 개 선택 허용"도 이 구역에 있다.
    - **체크할 때의 동작**(Checkbox): 지금의 Action 설정(Action 없음은 "확인 여부만 받기"). 도움말은 Action이 없으면 "외부 검증이 필요한 경우에만 Action을 연결하세요.", 플러그인이면 "미리보기에서는 검증하지 않습니다."
    - 패널 맨 아래 줄(Input, Draft 편집 중): [↑] [↓] "같은 구역 안에서 이동"(구역의 첫째·마지막에서 비활성), 오른쪽 휴지통(삭제 확인은 위 삭제와 같다).
    - 플러그인 인자 칸마다 [Input 값 넣기 ▾] 메뉴를 둔다. `{{in.<key>}}`로 넣을 수 있는 Input(같은 System의 단일 값 Input 중 공통 Section의 것, 이 Checkbox가 Item Section에 있으면 같은 Section의 것도. 자기 자신은 빼고, Draft의 현재 정의 기준)을 "라벨 (key)"로 보여주고, 고르면 칸 끝에 `{{in.<key>}}`를 붙인다. 넣을 수 있는 Input이 없으면 메뉴를 비활성으로 두고 이유를 툴팁으로 보여준다. 인자 아래 안내: "고정 값을 적거나 [Input 값 넣기]로 입력된 값을 쓸 수 있습니다. 예: Text Input 'Jira 프로젝트 키'를 만들고 project_key에 {{in.jira_project_key}}를 넣습니다." 플러그인을 바꿀 때 인자에 값이 있으면 지워진다고 먼저 알린다.
    - 선행 연결 칸은 연결 원본(`연결 안 함` 포함)을 먼저 고르고, 고르면 Link / Prefill을 고른다. Link 안내 "선행 값을 계속 따라가는 읽기 전용입니다", Prefill 안내 "비어 있을 때 선행 값을 복사하고, 그 뒤에는 따로 고칠 수 있습니다". 선행 System이 없으면 "선행 System이 없습니다"와 [선후행 · 연결 탭으로 →]를, 발행된 버전이 없는 선행이 있으면 그 이름을 안내한다. P System이면 PR 선행은 후보에서 빼고 "Revision별 선행(<이름>)은 연결할 수 없습니다"를 안내한다. 필수 Input의 Link 원본이 선행에서 필수가 아니면 "원본 칸이 선행에서 필수가 아니어서, 비어 있으면 이 등록이 '입력 필요'로 남습니다"를 경고한다. 후행이 이 Input을 참조하면 설정 맨 위에 그 후행을 보인다.
    - 기본값 속성의 이름은 "기본값 출처"(없음 / 고정 값 / 쿼리)이고, 값이 없으면 "없음"이 선택된 상태로 보인다(비우는 버튼은 없다). 아래에 안내를 붙인다: "Registration이 만들어질 때 이 칸에 미리 채울 값입니다. 고정 값은 직접 적은 값, 쿼리는 ADMIN Query 결과의 `VALUE` 컬럼입니다. 입력할 때 바꿀 수 있고, 기본값으로 채워진 칸도 채운 것으로 봅니다." Link를 고르면 기본값 대신 "Link로 값을 받으므로 기본값을 사용하지 않습니다"를 보인다.
    - Dropdown·Button의 기본값 출처는 옵션 출처를 따른다(spec.md → 값의 출처와 기본값, P9zu). 정적 목록이면 없음 / **정적 목록**(고정 값을 이 이름으로 보인다)만, 쿼리면 없음 / 쿼리만, API면 없음만 고를 수 있다(기본값 출처 칸은 "없음"으로 고정하고 "API로 가져오는 선택지에는 기본값을 둘 수 없습니다"를 보인다). 안내의 둘째 문장은 정적 목록이면 "정적 목록은 위 옵션 중 고른 값입니다.", 쿼리면 "쿼리는 ADMIN Query 결과의 `VALUE` 컬럼입니다."다. 옵션 출처를 바꿔 지금 기본값 출처를 쓸 수 없게 되면 기본값 출처를 "없음"으로 되돌린다.
    - 정적 목록 Dropdown·Button의 고정 기본값은 정적 옵션을 후보로 보여 주는 선택 상자에서 고른다(다중 선택 Dropdown·Button이면 여러 개, 아니면 1개, 직접 입력 없음). 고른 값은 옵션 순서로 둔다. 옵션을 빼거나 옵션 값을 고치면 목록에 없게 된 기본값은 함께 빠진다(P9zu).
    - 기본값(정적 목록 단일): 선택 상자의 빈 값은 "기본값 없음", 도움말 "사용자가 나중에 바꿀 수 있습니다. 지정하지 않아도 발행할 수 있어요."(선택지가 없으면 "선택지를 먼저 추가하면 기본값을 고를 수 있어요."). Text의 고정 기본값 라벨은 "처음 보여 줄 값"이다.
  - **SQL 편집 대화상자**: 조회 쿼리·기본값 쿼리·Action 쿼리는 설정에 SQL 첫 줄(없으면 "쿼리를 입력하세요")과 [SQL 편집 · 테스트]만 두고, 누르면 넓은 대화상자(약 760px, 화면 폭을 넘지 않고 안에서 스크롤)를 연다. 제목은 "<라벨> · 조회 쿼리" / "· 기본값 쿼리" / "· Action 쿼리", 버튼은 [작성 내용 적용]뿐이고 옆에 "Draft 저장을 눌러야 저장됩니다"를 둔다(P9zx). 누르면 창을 닫고 편집 내용을 남긴다(서버에 저장하지 않음). 고친 SQL은 편집 상태에 바로 들어가고 Draft 줄의 [Draft 저장] 때 저장된다(닫았다 다시 열거나 다른 Input을 골라도 남는다). 발행 버전에서는 읽기 전용으로 연다.
    - **쿼리 편집기**(조회 쿼리·기본값 쿼리·Action 쿼리)는 상태 체크와 같은 형식이다. 쿼리 편집기와 Sync 문장의 SQL 입력칸에서 Tab은 공백 2칸 들여쓰기다(여러 줄을 선택하면 줄마다). Shift+Tab은 포커스 이동 그대로다. 결과 규약(옵션 `VALUE`·`LABEL`, 기본값 `VALUE`, Action `STATUS`(`OK`/`FAIL`)·`MESSAGE`) 아래에 "쿼리에 사용 가능한 바인드 변수" 표를 둔다. 이 Input의 쿼리에 쓸 수 있는 바인드만 나온다: `:project_code`, PR System의 `:revision`(둘 다 샘플에서 채움), `:user_id`(지금 ADMIN), Item Section Input의 `:item_name`, `:in_<key>`(공통 Section과 같은 Item Section의 단일 값 Input, 자기 자신 제외, Draft 기준. 라벨과 함께). 쿼리에 없는 바인드는 흐리게 "쿼리에서 안 씀"이다. `:item_name`·`:in_*`는 빈 칸(NULL)으로 시작하고 테스트용 값을 넣을 수 있다(저장하지 않음, 미리보기 입력값과 별개). SQL이 `:project_code`·`:revision`을 쓰면 그 샘플을 고르기 전까지 [테스트 실행]이 비활성이고 "샘플 Project를 고르세요"(쓰는 `:revision`이면 "샘플 Project와 Revision을 고르세요")를 보여준다. 쓸 수 없는 바인드가 SQL에 있으면 [테스트 실행]이 비활성이고 "이 Input에서 쓸 수 없는 바인드: :revision"처럼 알린다. SQL이 있으면 "실행될 쿼리 (보기용 · 실제로는 바인드로 실행)"를 보여준다. 실행 전·실행 중·0건·실패·결과를 다르게 보이고, SQL이나 테스트 값을 바꾸면 이전 결과를 지운다.
    - 옵션 출처·기본값 출처를 "쿼리"로, Action 종류를 SQL로 고를 때 SQL이 비어 있으면 예제를 넣고, 고치지 않은 채 다른 값으로 되돌리면 비운다. 옵션 `SELECT <CODE_COLUMN> AS VALUE, <NAME_COLUMN> AS LABEL FROM <YOUR_TABLE> WHERE PROJECT = :project_code`, 기본값 `SELECT <VALUE_COLUMN> AS VALUE FROM <YOUR_TABLE> WHERE PROJECT = :project_code`, Action `SELECT CASE WHEN <CONDITION> THEN 'OK' ELSE 'FAIL' END AS STATUS, <MESSAGE_COLUMN> AS MESSAGE FROM <YOUR_TABLE> WHERE PROJECT = :project_code`. PR System이면 `AND REVISION = :revision`을 붙인다. 자리 표시가 남으면 편집기 아래 "예제에서 바꿀 곳: <…>, <…> (발행 전에 바꾸세요)"를 보여준다. [Draft 저장]은 되고 발행은 막힌다(spec → 저장과 동시 편집).
  - **미리보기**(머리 줄의 `미리보기` 모드): 머리 "입력 화면에서 직접 입력해 보세요 / 여기서는 값을 입력하고 선택할 수 있어요. 시험한 값은 Input 정의나 기본값으로 저장되지 않습니다." 왼쪽 "미리보기 [입력 화면]" 패널(샘플 상자는 쿼리가 필요할 때만, System 이름·설명, 폼 시트), 오른쪽 안내 "이 세 가지를 확인해 보세요": 1. 이름과 설명 — 무엇을 입력해야 하는지 알 수 있나요? 2. 선택지와 기본값 — 선택 목록과 처음 보이는 값이 의도한 대로인가요? 3. 필수 입력과 Group — 받을 정보와 함께 입력할 범위가 분명한가요? 아래 "수정이 필요하면 '폼 구성'으로 돌아가세요. 작성한 설정은 그대로 유지됩니다." 오른쪽 안내는 851px 이상에서 약 260px 열이고(1100px에서도 그대로), 850px 이하에서는 폼 아래로 내려간다. 샘플 상자는 샘플이 필요한 Input(쿼리 옵션·옵션 API·쿼리 기본값·SQL Action)이나 목록형 Item별 구역(Block·Label)이 있을 때만 보인다. 폼 아래 [시험 값 초기화](시험 값과 추가한 Item을 처음 상태로 되돌린다. 고른 샘플은 그대로다). 필수·형식을 미리 검사하는 버튼은 두지 않는다(PM 화면도 저장 전 클라이언트 검사가 없고 서버가 판정한다. 필수 칸은 칸마다 필수 표시로 보인다. 사용자 결정 2026-11-13). Input이 없으면 "별도로 입력할 정보가 없습니다. / 사용자는 이 System을 추가한 뒤 사용할 수 있습니다." 설정·추가·핸들·이동·삭제 없이 폼을 넓게 보인다. 폼은 S5와 같은 폼 시트다(P9zm). 저장 전 Draft로 그린다. Input이 없는 Section은 보이지 않는다(PM 화면과 같음). 구역 구성은 S5와 같다(빈 구역은 숨김, 구역 머리는 이름만이고 Item별 구역에도 "Item 예시" 같은 글자가 없음, ↑↓ 없음). 샘플 없이도 Text 입력, 정적 목록 Dropdown·Button 선택(다중 선택 포함), Action 없는 Checkbox 체크, User Defined Item 추가(PM 화면과 같은 추가 영역과 Item 카드, P9zq)를 해 볼 수 있다. 샘플이 필요한 Input(쿼리 옵션, 쿼리 기본값, SQL Action)은 샘플이 없으면 비활성이고 그 Input 아래에 "샘플 Project를 고르면 조회합니다"(PR System이면 "샘플 Project와 Revision을 고르면 조회합니다")가 붙는다. 샘플을 고르기 전에는 Block·Label 구역이 Input 한 벌로 보인다. 샘플 선택은 미리보기 위에 있고(상자를 열면 검색어 없이 Project 앞 20건이 보이고 입력하면 검색), PR System에만 Revision 칸이 있다. Revision 칸은 그 Project의 Revision과 아직 없는 EVT0·EVT1을 보이고(이름이 같으면 하나), 목록에 없는 이름을 입력해 고를 수도 있다(Revision 추가처럼 대문자·공백 제거). 아직 없는 Revision은 `:revision`에만 쓰이고 Revision이 만들어지지 않는다. 옆에 "샘플을 바꾸면 시험 값이 초기화됩니다"를 둔다. 샘플을 고르면 쿼리 옵션·Block·Label 후보·SQL Action을 실제로 실행한다(쿼리 테스트 API, 미리보기의 입력값을 `:in_*`·`:item_name`으로 바인딩). 쿼리 기본값도 샘플을 고를 때 실행해 공통 Section 칸의 처음 값으로 채운다(Registration 생성과 같은 규칙, spec.md → 값의 출처와 기본값: `VALUE` 컬럼, 다중 선택 Dropdown·Button만 여러 값이고 그 밖은 첫 값, 옵션 쿼리에 없는 값은 버림, 쿼리가 실패하거나 0행이거나 비어 있는 `:in_*`를 쓰면 빈 칸). Item별 구역 칸의 기본값은 PM 화면처럼 저장 때 채워지므로 미리보기에서는 채우지 않는다. API 출처 칸(P9zzh)도 쿼리 옵션처럼 샘플이 필요한 Input이다(앞 칸의 값을 받아 쓰는 흐름이 샘플 폼에서만 이어지기 때문이다). 샘플을 고르면 참조하는 Input이 비어 있을 때 비활성이고, 열면 저장하지 않은 정의(옵션 API·인자)와 미리보기의 입력값으로 옵션 API 테스트(`POST /admin/option-apis/test`)를 부른다. 실패하면 목록 대신 오류 메시지를 보인다. 플러그인 Action Checkbox는 체크할 수 있지만 실행하지 않고, 결과 자리에 "미리보기에서는 검증하지 않음"을 보인다(성공·실패 표시 없음). 고른 값과 시험 값은 저장하지 않는다(P9zv). `폼 구성`과 오가도 미리보기 값·샘플과 폼 구성의 선택·스크롤은 남고, 이탈 경고는 없다.
  - **오류 목록**(Draft 줄 아래. 검토 대화상자의 [수정하기 ›]·[설정 ›]도 같은 이동이다): 항목을 누르면 그 구역으로 스크롤해 Input·Group을 고르고, 해당 상세 설정을 펼치고, SQL 오류면 그 SQL 편집 대화상자를 연다(850px 이하는 설정 Drawer도 연다). 후행 연결 때문에 다중 선택 여부를 바꿀 수 없으면(`LINK_TARGET_MISMATCH`) 그 Input 항목에 "다른 System이 이 Input을 연결로 받고 있어 여러 개 선택 허용을 바꿀 수 없습니다(<후행 System Code>.<Input Key>). 후행 System의 연결을 먼저 바꾸세요."를 보이고, 누르면 그 Input의 선택지 설정으로 간다(P9zzi).
  - 발행 버전을 볼 때는 라벨·설명·Section 이름·Item 입력 안내만 고칠 수 있고 [표시 정보 저장]으로 저장한다. 타입·Key·Input Group·순서는 바꿀 수 없다.

### S9 의존 그래프
- 선행 → 후행 그래프, System 검색과 Scope 필터, 노드를 누르면 선행·후행 경로 강조, 오른쪽 패널(선행, 후행, 연결된 Input, [System 편집 열기]).

### S10 기본 구성
- Product Type 탭별 기본 System 표(Scope, 선행 충족 여부, 기본값 없는 필수 Input 수), System 추가·제외, [기존 진행 중 Project에 적용: 미리보기 후 적용…].

### S11 기준 정보
- 탭: **Item Type**(Sub Category 타입. 탭·추가/수정 대화상자 제목 모두 "Item Type", URL은 `?tab=subcat` 그대로. 목록 쿼리, Revision 필요, 사용 중 System, 테스트. 새 타입은 목록 쿼리가 필수이고, User Defined 행은 이름만 고칠 수 있다) · Project 확장 속성 · 팀별 과제명·관련 팀 일괄 관리 · 코드(`SYSTEM_YN='Y'`는 읽기 전용).

### S13 API Token 관리
외부 조회 API를 부르는 API Client(화면 용어 "주체")와 그 API Token을 관리한다(P9zzv, [ADR-0050](../adr/0050-ext-api-client-tokens.md), 시안 [API Token 관리 화면 시안](https://claude.ai/artifact/GndkJqrnfmUdUeSmvtBmrp)). 호출 기록·집계는 보여 주지 않는다(DB에서 조회, [erd.md](../erd.md#7-운영)). 분할 상세 패널은 없다.
- 맨 위: 제목 "API Token 관리", 설명 "외부 조회 API를 호출하는 시스템과 사용자에게 토큰을 발급합니다. 모든 호출은 토큰별로 기록됩니다.", 오른쪽 주요 버튼 [+ Token 발급].
- 표 위: 주체 필터(전체 / 시스템 / 사용자, Segmented)와 오른쪽 "토큰 N개"(공유 키 제외, 필터 결과). 공유 키 행은 필터와 상관없이 맨 위에 보인다.
- 표(토큰 1개 = 1행, 줄바꿈 없이 패널 안에서 가로 스크롤): 주체(`시스템`/`사용자`/`공유 키` 회색 작은 태그) · 이름(재발급으로 같은 주체의 토큰이 여럿이면 행마다 같은 이름) · 사용자·담당자(`이름 (Knox ID)`, 이름을 모르면 Knox ID만, 없으면 "─". 사용자 주체가 HR 정보에 없으면 경고 태그 "HR 정보에 없음", 툴팁 "퇴사 등으로 사용자 정보가 없습니다. 필요하면 사용 중지하세요.") · 토큰 · 상태 · 만료일(없으면 "없음") · 마지막 호출(`YYYY-MM-DD HH:mm`, 없으면 "─") · 동작.
  - 토큰 칸: 평소에는 앞 12자 + `••••••••`(고정폭)와 [보기]. [보기]를 누르면 그 행에서 원문 전체가 펼쳐지고 [복사](누르면 "복사했습니다". 브라우저가 클립보드를 쓸 수 없으면(HTTP 접속 등) "복사하지 못했습니다. 토큰을 직접 선택해 복사하세요.") · [숨기기]가 생긴다. 한 번에 한 행만 펼친다. 폐기된 토큰은 [보기]가 없다. 공유 키 행은 "서버 설정 (EXTERNAL_API_TOKEN)".
  - 상태: `유효`(초록) · `만료`(황색) · `폐기`(회색) 태그. 주체가 사용 중지이면 토큰 상태 대신 `사용 중지`(연회색). 공유 키 행은 `사용`/`사용 중지`.
  - 동작: [재발급] [수정] [폐기]. 폐기된 토큰은 [수정]만. 공유 키 행은 [수정]만.
- [+ Token 발급] 팝업(제목 "Token 발급"): "토큰 사용 주체*" 카드 두 개(라디오, 고른 카드는 옅은 파랑 + primary 테두리) `시스템` "다른 부서 시스템이 서버에서 호출합니다" / `사용자` "개인이 스크립트 등에서 호출합니다". 시스템이면 "시스템 이름*", "담당자 · Knox ID", 사용자면 "이름 · 용도*", "사용자*"(이름이나 Knox ID로 검색, `GET /users?q=`에서 고름). 이어서 "설명 · 선택", "만료일 · 선택"(달력, 오늘부터, 도움말 "비우면 만료되지 않습니다. 그 날까지 쓸 수 있습니다."). [취소] [발급](필수 칸이 차야 켜짐).
- 발급하면 같은 팝업이 "Token 발급 완료"로 바뀐다: 초록 안내 "<이름> · <주체>" / "토큰을 발급했습니다. 만료일 <날짜|없음>.", "발급한 토큰" 읽기 전용 칸(고정폭) + [복사](알림은 표의 [복사]와 같다), 도움말 "호출할 때 `Authorization: Bearer <토큰>` 헤더로 보냅니다. 나중에 표의 [보기]에서 다시 볼 수 있습니다.", [닫기]. 닫으면 표가 새로 고쳐진다.
- [재발급] 팝업(제목 "토큰 재발급"): "같은 주체(<이름>)에 새 토큰을 발급합니다. 기존 토큰 <앞 12자>…은 폐기할 때까지 그대로 쓸 수 있으니, 호출하는 쪽이 새 토큰으로 옮긴 뒤 폐기하세요.", 만료일(선택), [취소] [재발급]. 발급하면 발급 완료와 같은 내용으로 바뀐다.
- [수정] 팝업(제목 "수정"): 주체 태그와 "주체 종류는 바꿀 수 없습니다. 이 주체의 토큰 N개에 함께 적용됩니다.", 시스템이면 시스템 이름*·담당자, 사용자이면 이름 · 용도*와 사용자(읽기 전용), 설명, 사용 여부 스위치("끄면 이 주체의 모든 토큰으로 호출할 수 없습니다"). [취소] [저장](바뀐 것이 있을 때만 켜짐). 사용 여부를 끄고 저장하면 확인 "사용 중지할까요?" / "이 주체의 모든 토큰으로 호출할 수 없게 됩니다." 공유 키 행은 사용 여부만 있고, 끌 때 본문은 "공유 키(EXTERNAL_API_TOKEN)로 부르는 호출이 모두 거부됩니다."
- [폐기] 확인: 제목 "토큰을 폐기할까요?", 본문 "이 토큰으로 부르는 호출은 거부됩니다. 되돌릴 수 없습니다." [취소] [폐기].
- 서버에 토큰 키가 없어 발급·보기가 409 `TOKEN_KEY_MISSING`이면 "서버에 토큰 암호화 키(EXT_TOKEN_KEY)가 설정되지 않았습니다." 오류 메시지를 보인다.

## 공통 표시 규칙

Registration Status 배지, 값 출처 배지, 추천 칩, 히트맵 칸의 모양과 색은 [style.md](style.md) → 상태 표시를 따른다. 같은 상태는 화면이 달라도 같은 모양이다.
