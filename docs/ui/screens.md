# 화면 설계

- 기능 규칙은 [../spec.md](../spec.md)를 따른다. 이 문서는 화면 구성, 라우트, 화면 간 이동만 다룬다.
- 색, 글꼴, 크기, 여백, 배지·표·패널 모양 같은 **시각 규칙은 [style.md](style.md)** 가 정한다.

## 전역 레이아웃

- 포털의 좌측 사이드바 안에 iframe으로 들어간다. 그래서 우리 앱은 **상단 가로 메뉴**만 둔다: `Project System 현황 · 시스템 현황 · Project 추가 · ADMIN ▾`, 오른쪽에 사용자 이름과 팀. `ADMIN ▾` 메뉴는 ADMIN에게만 보이고, PM이 ADMIN 라우트에 들어오면 권한 없음 화면을 보여준다.
- ADMIN 하위 화면은 ADMIN ▾ 메뉴와 System 관리 화면 상단의 전환 버튼 `[System 목록 | 의존 그래프 | 기본 구성 | 기준 정보]` 양쪽에서 들어갈 수 있다.
- 화면 문구(탭·버튼·도움말·안내)에는 "PM"이라는 말을 쓰지 않는다. 입력하는 사람을 가리켜야 하면 주어 없이 쓴다(예: "이 칸에 입력한 값을…"). 문서의 "PM 화면"은 문서 안의 구분일 뿐이다.
- PM 화면은 **지금 상태와, 누르면 일어날 일**만 알려 준다. 다음에 할 일을 정해 주지 않는다. 한 사람이 여러 System을 등록하기도 하고 각자 필요한 System만 등록하기도 하므로, "다음 입력 필요 System으로" 같은 순서 안내나 "모두 끝났습니다" 같은 전체 완료 문구를 두지 않는다(허브의 남은 일 패널처럼 현황을 나열하는 것은 순서를 정하지 않으므로 허용한다). 그래서 단계 표시(`Project → Revision → System`)도 두지 않는다(순서가 없는 일을 순서처럼 보이게 한다).
- 목록 화면(S1, S6)은 제목 · 설명 · 주요 동작 아래에 요약 패널 → 알림 배너 → 데이터 패널 순서로 둔다(모양은 [style.md](style.md) → 레이아웃).
- 화면 왼쪽 위의 돌아가기 링크(`← …`)는 **화면마다 정해진 부모**로 간다. 어디서 들어왔는지에 따라 바뀌지 않는다: S3·S12 → S1(목록 상태 복원), S4·S5 → 그 Project의 S3, S8 → S7. 들어온 화면으로 돌아가는 것은 브라우저 뒤로 가기가 맡는다.

## 라우트

| ID | 라우트 | 화면 |
|---|---|---|
| S1 | `/overview?view=project\|system&team=mine&group=&system=&...` (`team`이 없으면 전체) | Project System 현황 |
| S3 | `/projects/new` · `/projects/:pid` | Project 허브 (신규 모드와 상세 모드) |
| S4 | `/projects/:pid/systems/new?revision=&system=&plan=&step=` | System 추가 + 저장 전 입력 단계 (메일 딥링크 대상) |
| S5 | `/registrations/:regId?focus=&item=` | 정보 입력 (`focus`=Input Key, `item`=Item 이름: 그 칸을 펼쳐 강조) |
| S12 | `/systems/:sid?tab=list\|compare&regs=&base=` | System 기준 화면 |
| S6 | `/health?view=project\|revision&group=&...` | 시스템 현황 |
| S7 | `/admin/systems` | System 목록 |
| S8 | `/admin/systems/:sid?tab=basic\|inputs\|deps\|defaults\|health\|sync\|versions\|pivot&result=fail` | System 편집 |
| S9 | `/admin/graph` | 의존 그래프 |
| S10 | `/admin/defaults?ptype=` | 기본 구성 |
| S11 | `/admin/settings?tab=` | 기준 정보 |

신규 Project 생성은 별도 화면이 아니라 S3의 신규 모드다. 저장하면 같은 화면이 상세 모드로 바뀐다.

## 화면 간 이동

```mermaid
flowchart LR
    S1[S1 Project System 현황] -- 행 --> S3[S3 허브]
    S1 -- "입력 필요 칩" --> S5[S5 입력]
    S1 -- "추가 필요 칩" --> S4
    S1 -- System 필터 값 비교 --> S12[S12 System 기준]
    S3 -- "+ 추가 / + System 추가" --> S4[S4 System 추가]
    S3 -- 추가된 칸 --> S5
    S4 -- "입력 단계 저장 후" --> S5
    S5 -- 다른 Project와 비교 --> S12
    S5 -- "← Project" --> S3
    S5 -- "막힌 Link: 선행에서 입력" --> S5
    S5 -- "막힌 Link: 선행 추가" --> S4
    S6[S6 시스템 현황] -- 칸 --> S5
    S6 -- 행 --> S3
    S6 -- 열 머리 --> S12
    Mail([알람 메일]) --> S4
    S7[S7 System 목록] --> S8[S8 System 편집]
    S9[S9 의존 그래프] --> S8
```

## PM 화면

### S1 Project System 현황
- Project 기준 보기: Project 1줄 요약 표(펼침 없음). System 필터를 걸면 해당 System 상태 열이 추가된다. Project 칸은 큰 글씨 PLM Project Name(없으면 표시명), 아래 작은 글씨 표시명(팀별 과제명, 없으면 Project NickName)이고 Project Code는 쓰지 않는다. 그 오른쪽에 "Revision 수" 열과 "PRA Date" 열을 따로 두고, PRA Date는 `YYYY-MM-DD`(없으면 "PRA 미정")로 쓴다.
- System 기준 보기: System 행 + Project 상태 칩(미등록 칸은 추가 필요만).
- 제목 "Project System 현황", 설명(사용법 안내) "Project를 눌러 System을 추가하고 정보를 입력하세요. 입력 필요 건수는 아래 표에서 확인할 수 있습니다.", 오른쪽 [+ Project](primary).
- 위에서부터 요약 패널 → 알림 배너 → 데이터 패널(밑줄 탭 [Project 기준 | System 기준] → 필터 행 → 표 → 결과 수 "Project N개" / "System N개"). 필터는 요약·알림·표를 모두 바꾼다(검색어만 알림에 적용하지 않는다, spec.md → 등록 현황 페이지). 탭은 표와 요약 첫 칸을 바꾼다.
- 요약 패널(한 패널 4칸, 누르지 않는다): 지금 표에 보이는 행으로 센다. Project 기준 보기는 `Project 수 · 등록 완료 · 입력 필요 · 추가 필요`, System 기준 보기는 첫 칸이 `System 수`다. 나머지 세 칸은 행 개수(`counts`)의 합이다.
- 알림 배너: 머리는 "Project 알림" 뒤에 회색으로 걸린 범위(`· 내 팀 · Power 그룹 · Perf`, 걸린 것만). 건수와 `|`는 두지 않는다(수는 요약 패널에만). 칩은 기한이 있는 건(추가 필요 `<label> D-N`, 입력 필요 `<label> 입력 필요 N · D-N`)을 D-값 오름차순으로 먼저, 선행 누락(`<label> · <후행 이름>의 선행 시스템`)을 뒤에 둔다. 기한 없는 입력 필요는 칩으로 내지 않는다. 칩에 텍스트 기호(`◐` `!`)를 넣지 않는다. 처음 5개만 보이고 [모두 보기 (N)]로 편다. 칩이 없으면 "처리할 알림이 없습니다"(spec.md → 등록 현황 페이지).
- 필터 행(데이터 패널의 탭 아래, 표 바로 위): 왼쪽에 Project 축 `[Project 검색] [진행 중 Project | 전체] [전체 팀 | 내 팀]`, 세로 구분선, 오른쪽에 System 축 `System 범위 [전체 그룹 ▾] › [System 전체 ▾]`(System은 Project 기준 보기만). 검색은 Project Code·PLM Project Name·Project NickName·팀별 과제명을 찾는다. 상태와 팀은 Segmented 토글이고 기본값은 진행 중 Project·전체 팀. 그룹과 System은 같은 방식이다: 맨 위 선택지 "전체 그룹" / "System 전체"가 기본이고 그것을 골라 해제한다(지우기 x는 없다). System은 입력해 찾을 수 있다. [초기화]는 두지 않는다. 그룹을 바꿀 때 고른 System이 그 그룹에 없으면 System 필터를 해제한다.

### S3 Project 허브
- 신규 모드(`/projects/new`): `?plmCode=<PLM Functional Project Code>`가 있으면 그 전사 행을 고른 상태로 시작한다(다른 시스템에서 여는 바로가기, 자동 저장 없음). 이미 등록된 행이면 아래 "이미 등록" 안내를, 전사에 없으면 빈 화면과 "전사에서 찾을 수 없습니다" 안내를 보여준다. `?plmName=<PLM Project Name>`(퍼센트 인코딩, `plmCode`가 함께 오면 `plmCode`만 쓴다, 비어 있으면 없는 것과 같다)은 이름이 같은(앞뒤 공백·대소문자 무시) 등록된 Project가 1개면 그 허브로, 2개 이상이면 `/overview?q=<plmName>&status=all`로 바꿔 이동한다(뒤로 가기에 남지 않음). 등록된 Project는 PLM Project Name이 같은 우리 Project와, 이름이 같은 전사 행에 PLM 코드로 연결된 Project를 합친 것이다. 등록된 Project가 없으면 이름이 같은 전사 행이 1개일 때 그 행을 고른 상태로, 2개 이상일 때 검색 상자에 이름을 채우고 목록을 펼친 상태로 시작한다(이름이 같은 행을 맨 위에, 그 아래 평소 검색 결과. 검색어를 바꾸면 평소 검색만), 없으면 이름으로 목록을 펼친 상태와 "전사에서 찾을 수 없습니다" 안내를 보여준다. 판정하는 동안 검색 상자와 [직접 입력]은 로딩 표시와 함께 비활성이고, 판정 조회가 실패하면 이름으로 목록을 펼친 화면을 연다([P9zh](../plan/P9zh-project-new-plm-name-link.md)). 같은 화면에서 쿼리가 바뀌면(상단 메뉴 [Project 추가] 등) 처음 상태로 다시 시작한다. 전사 Project 검색 상자를 누르면 입력 전에도 전사 Project 앞 20개(코드순)가 보이고, 입력하면 그 내용으로 바로 다시 걸러진다. 보이는 것이 전체보다 적으면 목록 아래에 "전체 N개 중 20개 표시 · PLM Project Name, PLM Project Code, Project NickName, PLM Functional Project Code를 입력해 좁히세요"를 보여준다. 검색은 PLM Project Name·PLM Project Code·Project NickName·PLM Functional Project Code로 하고(Project Code로는 찾지 않는다), 목록 항목은 전사 행 하나이고 `PLM Project Name · PLM Project Code · Project NickName · PLM Functional Project Code`(없는 값은 생략)로 보인다. 같은 코드의 변형은 나란히 보이며, 고른 행의 값으로 폼을 채운다. 불러오는 동안은 로딩 표시, 맞는 것이 없으면 목록 안에 "맞는 전사 Project가 없습니다"와 [직접 입력] 버튼을 보여준다. 누르면 목록 아래 "전사 목록에 없음 · 직접 입력"과 같이 직접 입력 폼을 열고, 검색어를 Project Code에 미리 채운다. 입력 폼 순서는 Product Type, PLM Project Name, PLM Project Code, Project NickName, Project Code, PLM Functional Project Code, PRA Date(달력)이고 7개 모두 `*`를 붙인다. 전사 행을 고르면 Product Type, PLM Project Name, PLM Project Code, PLM Functional Project Code는 전사 값으로 채워져 비활성화되고(전사 값이 비어 있는 칸만 입력한다), Project NickName과 Project Code는 고칠 수 있다. PRA Date는 전사 PRA로 미리 채우되 고칠 수 있고, 전사 값이 비어 있으면 빈 달력이다. 7개가 모두 차야 [저장]이 활성화된다. 같은 PLM Functional Project Code로 등록된 Project가 있으면 "이 전사 Project는 이미 등록되어 있습니다"와 그 Project 링크를 보여준다.
- 상단: [← Project System 현황](목록 상태 복원).
- Project 정보 카드: 제목은 PLM Project Name(없으면 표시명), 그 아래 작은 글씨로 Project NickName(PLM Project Name이 없으면 생략). 메타데이터, "전사 값과 다름" 배지와 [비교·재동기화](PLM Project Name, Product Type, PLM Project Code, PRA Date), ERP Project인데 우리 PLM Functional Project Code와 같은 전사 행이 없으면 배지 대신 "전사에서 PLM Functional Project Code를 찾을 수 없음"(비교하지 않음). 편집 대화상자는 신규 폼과 같은 순서(Project NickName 아래에 Project Code 칸)이고 Project NickName·Project Code·PRA Date에 `*`(PRA Date는 늘 고칠 수 있다), ERP Project는 연결된 전사 행에 값이 있는 Product Type·PLM Project Name·PLM Project Code·PLM Functional Project Code를 비활성화한다. Project Code 칸 아래에 "변경 이력이 남습니다"를 쓰고, 코드가 바뀐 경우에만 저장할 때 코드 변경도 함께 한다(다른 Project가 쓰는 코드면 칸 아래에 오류와 그 Project 링크를 보이고 아무것도 저장하지 않는다). 관련 팀과 팀별 과제명은 허브에 두지 않는다(ADMIN은 S11에서 편집). ⋯ 메뉴는 [진행으로/종료로 전환] [Project 삭제]다. [Project 삭제] 확인 창은 "Revision, 관련 팀, 팀별 과제명도 함께 지워집니다" 뒤에, 지워질 Registration이 있으면 "추가된 System N건과 입력값도 함께 지워지며 되돌릴 수 없습니다"를 붙인다(N은 공통과 Revision 등록의 합).
- Revision 열 머리: Revision 이름과 전사 Milestone. 메뉴: [이름 변경] [삭제]. [삭제] 확인 창은 제목 `<이름>을(를) 삭제할까요?`이고, 그 Revision에 등록이 있으면 본문에 "추가된 System N건과 입력값도 함께 지워지며 되돌릴 수 없습니다"를 쓴다(N은 'System 찾기'와 상관없이 그 Revision의 전체 등록 수, P 등록은 넣지 않는다).
- Project 정보 카드 바로 아래, 남은 일 패널 위에 등록 순서대로 [+ Revision 추가] [+ System 추가]를 나란히 둔다(둘 다 primary, 크기 같음). Revision이 있어야 Revision별 System을 등록할 수 있으므로 Revision 추가가 눈에 띄게 한다. System 추가는 하나뿐이다. Revision별 System 표가 비어 있으면, Revision이 없을 때는 "아직 Revision이 없습니다 · Revision별 System은 먼저 [+ Revision 추가]로 Revision을 추가한 뒤 등록하세요", 있을 때는 "Revision별로 등록된 System이 없습니다 · [+ System 추가]에서 추가하세요"를 보여준다.
- 순서: Project 정보 카드 → [+ Revision 추가] [+ System 추가] → **남은 일 패널** → Project 공통 System 표 → Revision별 System 매트릭스. 추천 System 카드는 두지 않는다. 기본 System 추천은 허브에 표시하지 않고 S4의 [추천]에서 본다.
  - **남은 일 패널**: 이 Project에 남은 일을 **현황으로 나열**한다. 순서나 "이것부터"를 정하지 않고, 완료 선언("모두 끝났습니다")도 쓰지 않는다(위 전역 레이아웃). 위에서부터 입력 필요, 추가 필요 순이다.
    - 맨 위 집계 줄: `입력 필요 N` `추가 필요 M`(큰 숫자, 입력 필요가 왼쪽). 입력 필요는 0이어도 보이고, 추가 필요는 0이면 칸을 숨긴다.
    - 집계 줄 아래 두 섹션(입력 필요, 추가 필요)은 같은 틀이다: 왼쪽 고정 폭 라벨(`입력 필요` / `추가 필요`) + 회색 설명 한 줄. 숫자는 집계 줄에만 쓰고 섹션에서 다시 쓰지 않는다. 두 섹션 사이에 얇은 구분선을 둔다(P9zb).
    - **입력 필요 섹션**: 목록 없이 한 줄만 둔다. 설명은 N>0이면 "아래 표의 [입력하기] 버튼에서 입력하세요"(색이 아니라 버튼 글자로 가리킨다), 0이면 "입력이 필요한 System이 없습니다". 표의 입력하기 버튼이 같은 곳(S5)으로 가므로 줄 목록은 두지 않는다.
    - **추가 필요 섹션**(알람이 도래한 미등록 추천, 기한 지남 포함, 그리고 등록된 후행의 선행이 없는 칸(spec.md → 추천 3번). 0개면 섹션 전체를 숨긴다): 늘 펼쳐 두고 접지 않는다. 라벨 `추가 필요`, 설명 "등록 기한이 다가왔거나, 선행 시스템이 없습니다". 줄들은 라벨 아래에 들여쓰고 왼쪽 세로선으로 묶어 이 섹션의 항목임을 보인다. 선행 줄의 사유 `<후행 이름>의 선행 시스템`은 주황 일반 글씨다. 한 줄에 하나(칸 하나당). 알람과 선행 누락이 함께인 칸은 알람 문구 뒤에 ` · <후행 이름>의 선행 시스템`을 붙인 한 줄이고, 색과 굵기는 기한을 따른다(예: `dv dashboard · EVT1  ML2(26-05-15)까지 추가 필요 · 3일 지남 · Bus Config의 선행 시스템`). Project 공통이면 `System 이름  <사유>  [추가하기 ›]`, Revision별이면 `System 이름 · Revision  <사유>  [추가하기 ›]`("Project 공통"이라고 쓰지 않는다). 예: `ABC  Perf의 선행 시스템`, `POM · EVT2  Portal의 선행 시스템`, `ABC  ML2(26-03-15)까지 추가 필요 · 14일 남음`. 알람 사유는 spec.md "추천 사유 문구"의 알람 상세 문장이다. 기한 지남은 굵은 빨강, 그 밖은 굵은 주황으로 쓴다. [추가하기 ›]는 System·Revision을 미리 고른 S4로 간다.
  - 카드 제목 아래에 한 줄 설명을 둔다. Project 공통 System: "Revision과 관계없이 Project에 한 번 추가하는 System". Revision별 System: "EVT0, EVT1처럼 개발 차수마다 추가하는 System. Revision이 없으면 먼저 [+ Revision 추가]로 만드세요".
  - 입력 필요(INCOMPLETE) 칸은 배지가 아니라 주황 채움 버튼 `입력하기 · 필수 N ›`이다. 누르면 입력 화면(S5)으로 간다. 마우스를 올리면 색이 진해지고 포인터가 손 모양이 된다. 다른 상태 칸은 배지 그대로이고, 마우스를 올리면 밑줄과 `›`가 나타나 눌러서 열 수 있음을 알린다. 범례 한 줄은 두지 않는다(남은 일 패널의 입력 필요 안내가 이 버튼을 가리킨다).
  - 두 등록 표는 같은 모양: 열 `System Group | System | 상태…`. System 칸은 이름, 기본 표시, 그 아래 설명 한 줄(줄임, 툴팁에 전체). 같은 Group 행은 Group 칸 하나로 묶는다(Group 순, 미분류 마지막, 그 안은 이름 순). 상태는 Registration Status 배지(공통 표의 "상태" 열 하나, 매트릭스는 Revision마다 열).
  - 매트릭스: 등록된 PR System만, 열 = Revision, 등록 안 된 칸은 회색 `+ 추가`(System·Revision을 미리 고른 S4. 추천이어도 같은 모양이다). 오른쪽 [System 찾기]는 매트릭스만 거른다.

### S4 System 추가
- 제목 아래 사용법 한 줄: "추가할 System을 고르세요. Revision별 System은 Revision도 고릅니다. [정보 입력으로]를 누르면 입력 화면이 열리고, **저장해야 추가됩니다**."
- 추천 카드(추천 사유 표시, 알람은 `ML2(26-03-15)까지 추가 필요 · 14일 남음` 상세 문장. 제목 `추천 N`을 눌러 접고 펴며 기본은 접힘, 접혀도 제목과 수는 보인다. 접힘 상태는 저장하지 않는다), 전체 System 표(이름 검색, 이미 등록된 System은 흐리게, 비활성 등록은 "비활성" 표시와 [해제], [해제]는 아래 확인 대화상자를 연다), System Group 열(비어 있으면 "미분류"), [추천 | 전체 | 내가 담당] 전환, Scope 필터, System Group 필터.
- 오른쪽 **선택한 System** 패널: 선택한 System과 추가 단위 안내(Project 공통 / Revision별), Revision별이면 Revision 선택과 [+ 새 Revision 추가](대화상자, 전사 Revision 후보 또는 직접 입력), 미등록 선행이 있으면 읽기 전용 안내("선행 System POM이 아직 추가되어 있지 않습니다. 정보 입력으로를 누르면 함께 추가할지 묻습니다". 안내 자리는 미리 비워 패널이 갑자기 길어지지 않게 한다. 등록할 수 없는 선행과, Revision이 없어 묻지 못한 PR 선행은 안내 문구만 둔다), [정보 입력으로 →]. System을 고르기 전에는 "왼쪽 표에서 System을 고르세요"를 보여준다. [정보 입력으로 →]가 비활성이면 버튼 아래에 이유를 한 줄로 쓴다("System을 고르세요" / "Revision을 고르세요" / 고른 Revision의 등록이 비활성이면 "이 Revision에서는 비활성입니다"와 [해제]).
- 표의 Scope 열과 필터는 "Project 공통"/"Revision별"로 쓴다.
- [정보 입력으로 →]를 눌렀을 때 고른 System이 그 Project·Revision에 이미 등록되어 있으면(Revision을 새로 추가하면 PR Default System이 자동 등록된다) 입력 단계 대신 그 Registration의 S5로 이동한다. 이때 S5로 `state.autoRegistered`를 넘겨 안내를 한 번 보이게 한다. Revision을 고르거나 새로 추가한 직후에는 `system-candidates`를 그 Revision 기준으로 다시 가져오고, 가져오는 동안 버튼은 비활성이다. 등록된 건이 비활성이면 버튼은 비활성이고 이유 한 줄과 [해제]를 보인다.
- 고른 System에 **선택할 수 있는 미등록 선행**이 있으면 [정보 입력으로 →]를 눌렀을 때 입력 단계로 가기 전에 **모달**을 연다(위의 이미 등록된 건의 S5 이동이 먼저다). 선행이 없거나 모두 등록되어 있으면 모달 없이 입력 단계로 간다.
  - 제목 "함께 추가할 System을 선택하세요", 본문 "<System>이/가 정상적으로 동작하려면 아래 System도 <Project 이름>에 추가되어 있어야 합니다." Revision은 본문에 쓰지 않고 목록 줄에 `POM (EVT1)`처럼 붙인다(선행이 Revision별이어도 정확하도록).
  - 목록: 선행은 단계마다 한 줄이고 기본 체크, `추가되어 있지 않음`을 붙인다. 선택한 System은 고정 체크(해제 불가)이고 `선택한 System`을 붙인다. 등록할 수 없는 선행(발행된 버전 없음, 사용 중지)은 체크박스 없이 회색 줄 `등록할 수 없음 (사유)`로 보인다.
  - 선행을 해제하면 목록 아래에 "POM/ABC를 추가하지 않으면 Portal이 정상 동작하지 않을 수 있습니다. 해당 System은 나중에 추가할 수도 있습니다."를 보인다(해제한 이름만 `/`로 잇고 조사는 이름에 맞춘다). 모두 체크되어 있으면 이 줄은 없다.
  - 버튼은 [취소](모달만 닫고 패널 상태를 그대로 둔다)와 [정보 입력으로 →]다. 확인하면 체크된 단계로 입력 단계가 시작된다.
- [해제](표와 패널 공통)는 확인 대화상자를 연다: "<System>: <사용자>님이 <날짜>에 비활성화했습니다. 해제하고 입력할까요?" [해제하고 입력]이면 해제 후 그 Registration의 S5로 이동하고, 취소하면 아무것도 하지 않는다.
- 등록된 건이 없으면 [정보 입력으로 →]는 같은 S4 주소에서 입력 단계로 넘어간다. 입력 단계 위에는 "아직 저장 전입니다. 저장해야 추가됩니다"를 보인다. 진행 순서(`plan`, 단계 목록)와 현재 단계(`step`)는 URL 쿼리에 두어 새로고침해도 이어서 진행한다. 단계는 PR이면 `systemId:revisionId`, P면 `systemId`다(예: `plan=12:4,12:5,30`). 같은 System이 Revision마다 단계가 될 수 있으므로 [이 System 제외]는 그 단계 하나만 뺀다. 모달의 선행 목록도 단계마다 한 줄(`POM (EVT1)`)이고, Revision이 없어 묻지 못한 PR 선행은 목록 대신 패널의 안내 한 줄이다(spec.md → 선행 System 순차 등록). 이미 저장한 단계는 Registration이 있는지로 판단한다. 선행 단계(`plan`이 2건 이상이고 마지막 단계가 아닌 단계)의 입력 화면 위에는 "Portal을 추가하려고 선택하셨습니다. 먼저 함께 추가하기로 한 POM을 입력합니다(1/2)"를 보인다.
- 입력 단계는 S5와 같은 입력 폼 컴포넌트를 쓴다. 저장하기 전이므로 Registration은 아직 없다. 마지막 단계를 저장하면 그 Registration의 S5로 이동한다.

### S5 정보 입력
- 상단: [← <Project 이름>](허브로. 어디서 들어왔든 같은 곳).
- 헤더: System, Project/Revision, 상태, 버전, 선행 상태 배지, [다른 Project에서 불러오기], [다른 Project와 비교], [변경 이력], 더보기 메뉴([비활성화/해제] [삭제]).
  - 배치(P9zm): 본문 전체 폭이고 아래에 1px 선(`line`)을 둔다. 왼쪽은 세 줄이다: System 이름 · 상태 · 버전 / Project(코드)·Revision / 선행 배지. 버튼은 오른쪽이고, 1199px 이하에서는 버튼 줄이 제목 묶음 아래로 내려간다.
  - 선행 배지: `선행 시스템:` 라벨 뒤에 선행마다 하나. 이름에 마우스를 올리면 System 설명 한 줄을 보여준다.
    - 등록됨: 이름 + 상태 배지(누르면 그 Registration의 S5). 이 등록의 필수 Link 칸 중 그 선행에서 값을 받지 못한 칸이 있으면 "값 필요 N"(주황 점선)을 붙이고, 툴팁에 "이 선행에서 받을 값 N칸"을 보여준다.
    - 미등록: 이름 + `+ 추가` 버튼(그 System·Revision을 미리 고른 S4). S4 입력 단계에서는 버튼 대신 `추가 전` 표시만 둔다(S4 모달에서 이미 물었으므로).
    - 추가할 수 없음(발행된 버전 없음, 사용 중지): 이름 + 회색 `추가할 수 없음(사용 중지)`. 버튼은 없다.
    - PR 선행 → P 후행: 집계 배지 하나 `POM [1/2 추가 ▾]`. 누르면 팝오버에 Revision별 상태(등록됨은 S5 링크, 미등록은 [+ 추가], S4 입력 단계에서는 [+ 추가] 비활성)를 보여준다.
- **미등록 Revision 안내 줄**(PR 선행 → P 후행, spec.md → PR 선행 → P 후행): 헤더 아래에 미등록 Revision마다 "EVT2에 POM이 추가되지 않았습니다(Portal의 선행 시스템) [추가하러 가기 →]". 버튼은 그 System·Revision을 미리 고른 S4를 연다. 툴팁: "이 Revision에 POM이 필요 없으면 추가한 뒤 비활성화하세요". 이 등록이 DONE·DEACTIVATED이거나 선행을 등록할 수 없으면 보이지 않는다.
- 지원 기간 입력, 공통 Section 폼, Sub Category Section은 Item별 카드(아코디언).
  - Item 카드 머리의 "입력 필요 N" / "입력 완료"는 마지막 저장 기준이라 [저장]한 뒤에 바뀐다. 저장 전 새 Item, 이름을 바꾸고 저장하지 않은 Item, 비활성, S4 입력 단계, S8 미리보기에서는 보이지 않는다(spec.md → 입력 폼).
  - **구역**(P9zg, spec.md → 입력 폼): Input Group이나 Item별 Input Group이 있으면 `Common` → Input Group들 → Item별 Input Group들을 같은 모양의 구역으로 나눈다. 구역 머리: 이름 · 오른쪽에 "필수 N개 남음"(주황) 또는 ✓. 필수 Input이 없는 구역은 오른쪽 표시가 없다. 숫자는 마지막 저장 기준이라 [저장]한 뒤에 바뀐다(spec.md → 입력 폼). Input이 없는 구역은 보이지 않는다. 구역은 접지 않는다(그래서 [첫 빈 칸으로 이동]과 `?focus=`가 그대로 동작한다). 둘 다 없으면 지금처럼 머리 없이 Input만 나열한다.
  - **폼 시트**(P9zm): 폼은 가운데 흰 시트(최대 790px)에 Input을 1열로 쌓고, 구역은 시트 안 가로선으로 나눈다(style.md → 입력 폼 시트). 헤더 아래의 안내(미등록 Revision · 자동 등록 · 비활성), 지원 기간, 체크 해제 경고, 저장 결과 배너는 시트 밖에 두되 시트와 같은 790px 폭으로 가운데 정렬한다. [변경 이력] 표는 본문 전체 폭이다. S4 입력 단계는 시트만 같다(헤더는 그대로).
  - Input이 없는 System이면 Section 자리에 "입력 항목이 없는 System입니다. 추가만으로 등록 완료됩니다."를 보여준다. 지원 기간과 하단 버튼은 그대로다.
- 하단: [저장]. 변경이 없으면 비활성 대신 "저장됨 ✓"로 보인다.
- **저장 결과 배너**: [저장]이 성공하면 폼 위에 결과를 알린다. 화면을 옮기지 않는다. 다음 할 일은 정하지 않고 이 등록의 결과만 쓴다. 폼을 다시 고치면 사라진다.
  - 필수가 모두 찼으면 "✓ 저장했습니다 · 등록 완료 상태입니다" + [Project로 돌아가기].
  - 필수가 남았으면 "저장했습니다 · 필수 항목 N개가 남았습니다" + [첫 빈 칸으로 이동] [Project로 돌아가기].
  - 비활성 등록처럼 입력 필요도 등록 완료도 아닌 상태면 "저장했습니다"만 쓴다.
  - S4 입력 단계에서 마지막 단계를 저장하고 S5로 넘어온 직후에도 같은 배너를 한 번 보인다.
- **자동 등록 안내**: S4의 [정보 입력으로 →]가 기본 System으로 자동 등록된 건(ORIGIN `DEFAULT_SYS`)으로 보냈으면 폼 위에 "이 System은 기본 System으로 자동 추가되었습니다"를 한 번 보인다. 새로고침하면 사라진다.
- **비활성 등록**: 폼 전체를 읽기 전용으로 하고 폼 위에 "비활성 상태입니다 · <사용자>가 <날짜>에 비활성화" + [비활성 해제]를 보인다. [저장]과 [다른 Project에서 불러오기]는 비활성이고, 해제하면 곧바로 입력할 수 있다.
- 쿼리 옵션 Dropdown·Button은 열 때 화면의 현재 값으로 목록을 가져온다. 참조하는 칸이 비어 있으면 비활성이고 "○○을 먼저 입력하세요"를 보여준다. Checkbox Action은 체크하는 순간 실행하고, FAIL이면 체크하지 않고 메시지를 보여준다. 저장 뒤 서버 재실행으로 해제된 칸은 안내한다.
- 선행 값이 없는 Link 칸: 원인 문구 뒤에 바로 가기를 붙인다. 선행 Registration이 있으면 [<선행 System>에서 입력 →](선행 S5를 `?focus=<원본 Input Key>&item=`로 열기), 없으면 [<선행 System> 등록 →](그 System·Revision을 미리 고른 S4). `focus`로 열린 S5는 해당 Item 카드를 펼치고 그 칸으로 스크롤해 잠깐 강조한다.
- Block·Label Section은 [Item 고르기]로 후보 목록에서 여러 개를 고른다. 원본 목록에 없는 Item은 "원본 목록에 없음" 경고를 붙인다.
- [다른 Project에서 불러오기]: 대상 선택(목록은 같은 System을 추가한 다른 Project·Revision, 같은 Project의 다른 Revision 포함. 대화상자 설명 "같은 System을 추가한 다른 Project에서 값을 가져옵니다. 적용하면 화면에 채워지고, [저장]해야 반영됩니다.", 대상이 없으면 "이 System이 다른 Project에 추가되어 있지 않아 불러올 값이 없습니다.") → 미리보기(가져올 칸, 덮어쓰는 칸, 미매칭 Item 수) → 덮어쓰는 칸이 있으면 확인 → 폼에 채움(저장은 [저장]). [변경 이력]은 폼 대신 이력 목록(최신순, [더 보기])을 보여주는 탭이다. 더보기 메뉴의 [삭제]는 삭제할 수 없으면 비활성이고 이유를 툴팁으로 보여준다.
- S4의 입력 단계도 같은 폼을 쓴다. 이때는 하위 단계 줄 `[TraceX(선행) ✓] → [Perf]`을 표시하고, 하단 버튼은 [이 System 제외] [나중에 입력] [저장하고 다음]이다.

### S12 System 기준 화면
- 상단: [← Project System 현황], System 이름 · Scope · 설명 · 담당 · 현재 버전, 상태별 건수.
- Project 목록 탭: 상태 필터, 전체(기본)/내 팀, "표시할 Input" 칩(브라우저에 기억), 체크 후 [선택 N건 비교]. 행을 누르면 S5.
- 값 비교 탭: 비교 대상 칩(기준 표시, 누르면 기준 변경, ✕로 제외), [+ 비교 대상](이 System을 추가한 다른 Project 고르기), [차이만 보기], 다른 값·한쪽에만 있는 Item 수. 표는 Section 줄 → Item 줄 → Input 행이고 기준 열과 다른 칸을 강조한다.
- 고른 등록과 기준은 URL(`regs=31,40&base=31`)에 둔다. S5 [다른 Project와 비교]는 `tab=compare&regs=<그 등록>`으로 연다.

## 시스템 현황

### S6 히트맵
- 제목 "시스템 현황", 설명 "Project별 System 상태를 비교하고, 확인이 필요한 항목을 빠르게 찾아보세요.", 오른쪽 [지금 체크](primary)와 그 아래 마지막 체크 시각("체크 MM-DD HH:MM · 매시간"), 진행 중이면 "체크 중 n/m".
- 요약 패널(한 패널 6칸): 상태별 건수 `오류 · 경고 · 입력 필요 · 정상 · 지원 종료 · 비활성`. 칸을 누르면 그 상태로 필터하고(선택된 칸은 옅은 파랑 배경), 다시 누르면 해제한다.
- 오류·경고가 있으면 붉은 알림 배너 "오류 N건과 경고 M건이 있습니다."와 오른쪽 [오류 보기 →](오류가 없으면 [경고 보기 →]: 그 상태 필터).
- 데이터 패널: 밑줄 탭 [Project 단위 | Revision 단위]. 필터 행은 S1과 같은 배치다: 왼쪽 Project 축 `[Project 전체 ▾] [진행 중 Project | 전체] [전체 팀 | 내 팀]`, 세로 구분선, 오른쪽 System 축 `System 범위 [전체 그룹 ▾] › [System 전체 ▾]`. 상태와 팀은 Segmented 토글이고 기본값은 진행 중 Project·전체 팀. Project와 System은 여럿을 고르는 선택(입력해 찾기, 지우기 x로 모두 해제)이다. [초기화]는 두지 않는다. 그 아래 범례(7가지 상태와 칸 우선순위), 표, 하단 결과 수("Project N개 · System M개")와 안내 문구. System 필터의 선택지는 고른 그룹의 System으로 좁히고, 그룹을 바꿀 때 그룹 밖 System 선택은 해제한다. 그룹 필터나 System 필터가 걸리면 그 System 칸이 없는 행은 숨긴다.
- 표: 행 Project(고정 열, Project 이름 · Product Type, Revision 단위면 Revision 태그), 2단 머리(위 "Project 공통 (P)" / "Revision별 (PR)" 묶음, 아래 System 이름과 Scope), 칸은 점과 상태명을 쓴 작은 버튼(최소 폭 65px). 넘치면 패널 안에서 가로 스크롤한다. Revision 단위에서 P System 칸은 Project의 첫 행에만 표시하고 나머지 행은 "공통"이라고 쓴다.
- 칸을 누르면 오른쪽 상세 패널(폭 410px): System 이름, Project · Revision, Registration별 상태 · 마지막 체크 · [체크 이력] [입력 화면] [다시 체크].

## ADMIN 화면

### S7 System 목록
- 상단: System Group 필터(전체 / 그룹들 / 미분류).
- 열: System Group(비어 있으면 "미분류"), System, Code, Scope, 담당, 버전 상태(Draft 여부 표시), 등록 수(진행/전체, 진행 = 입력 필요 + 등록 완료), 기본 적용 Product Type, 상태 체크 사용 여부, Sync 실패(미해결 실패 Registration 수. 0이면 `0`, Sync를 쓰지 않으면 `-`. 1 이상이면 적색 숫자이고 누르면 S8 `tab=sync&result=fail`. Sync 멈춤이면 숫자 앞에 적색 "멈춤" 태그를 두고 누르면 S8 `tab=sync`), 수정일시(`YYYY-MM-DD HH:mm:ss`), 수정자(Knox ID).
- **새 System** 대화상자: System Group\*, 이름\*, System Code, Scope\*, 설명, 담당자(Knox ID) 순서로 둔다(기본 정보 탭의 사용 여부를 뺀 전부, `*`는 필수 표시). [저장]은 Group·이름·Code·Scope가 채워져야 켜진다. 담당자(Knox ID)는 기본 정보 탭과 같은 입력칸이다. System Group은 필수이고 자동완성 입력칸이다. 이미 쓰이는 그룹을 고르거나 새 이름을 입력한다. 후보는 대소문자를 무시한 부분 일치로 찾고, 대소문자를 무시하고 입력과 같은 그룹을 맨 위에, 나머지는 이름순으로 둔다. 새 이름이면 "새 그룹으로 저장됩니다"를, 기존 그룹과 대소문자만 다르면 "대소문자만 다른 기존 그룹 '<이름>'이 있습니다" 경고를 보여준다(저장은 막지 않는다). 이름을 입력하면 Code가 자동으로 채워지고, 사용자가 고칠 수 있다(spec.md "Key 자동 생성"). Code 칸 안내: "담당자가 View에서 `SYSTEM_CODE = '<code>'`로 이 System의 등록을 조회할 때 쓰는 이름입니다. 만든 뒤에는 바꿀 수 없습니다."

### S8 System 편집
- 상단: [← System 목록], System 이름·Code·Scope, **Draft 줄**(저장 상태 "저장 안 됨/저장됨", 변경 건수, 경고 건수, [저장] [변경 요약] [Draft 폐기] [버전 발행]). [버전 발행]은 변경 요약 확인 후 발행한다. 저장하지 않고 떠나면 경고한다. Draft에 경고(예: 필수 Link가 필수 아닌 원본을 가리킴)가 있으면 변경 요약과 발행 확인에 경고 목록을 함께 보여준다(발행은 막지 않음). 저장·발행이 실패하면 Draft 줄 아래에 오류 목록을 보이고, 항목을 누르면 그 Input·Group으로 간다(아래 "입력 정의 편집기 → 오류 목록").
- 탭

  | 탭 | 구성 |
  |---|---|
  | 기본 정보 | System Group(새 System 대화상자와 같은 자동완성. 비울 수 없고, 미분류 System은 빈 칸으로 보이며 그대로 다른 정보를 저장할 수 있다), 이름, Code(읽기 전용), 설명, Scope(등록이 있으면 잠김), 사용/사용 중지, 담당자(Knox ID: 검색 없이 Knox ID를 입력해 Enter로 여러 명을 넣는 태그 입력칸, 입력한 값 그대로 저장), 삭제(등록이 있으면 비활성) |
  | 입력 정의 | **폼 편집기**: 흰 패널 하나에 머리 줄(밑줄 탭 `편집` / `미리보기`, 오른쪽 "Input N개"와 Draft 편집 중 [+ 추가]). `편집`은 왼쪽 **폼 편집 영역**(회색 바탕 위 S5와 같은 폼 시트에 구역과 Input을 보이고, 눌러서 고른다. P9zm) + 오른쪽 **설정 영역**(고른 Input·Group의 설정). `미리보기`는 설정 없이 폼을 넓게 보이고 샘플 Project로 실제 입력을 시험한다. 상시 트리와 세 번째 미리보기 열은 없다. 850px 이하에서는 폼이 전체 폭이고 설정은 오른쪽 Drawer로 연다(style.md §7). 자세한 것은 아래 "입력 정의 편집기" |
  | 선후행 · 연결 | 선행 System 목록(P System의 PR 선행 옆에는 "등록 안내 전용 · 연결 불가"), Input 연결 표(LINK/PREFILL, 타입 호환, 읽기 전용이며 [입력 정의에서 연결하기 →]로 이동), 이 System을 참조하는 후행 목록, [의존 그래프에서 보기] |
  | 기본 적용 · 알람 | 기본 적용 Product Type, 선행 누락 경고, [기존 진행 중 Project에 적용…](이 System만), Alarm Rule 표(Product Type, Milestone, D-N 칩, 다음 발송 예정 = 아직 보내지 않은 단계 중 가장 가까운 발송일과 그 Project/Revision·D-N) |
  | 상태 체크 | 사용 여부, 쿼리 편집기, 결과 규약, 바인드 표, 샘플 Project(PR System이면 Revision도)로 [테스트 실행], 최근 결과 요약. 샘플 Project는 등록이 1건 이상 있는 Project만 나오고(상자를 열면 검색어 없이 앞 20건, 입력하면 그 안에서 검색), 고르기 전(PR System은 Revision까지)에는 [테스트 실행]이 비활성이다. 바인드 표("쿼리에 사용 가능한 바인드 변수")는 이 쿼리에 쓸 수 있는 바인드(`:project_code`, PR System의 `:revision`, 공통 Section 단일 값 Input마다 `:in_<key>`와 그 Input의 라벨)를 보여주고, 샘플을 고르면 값을 채운다. 바인드는 필요한 것만 쓰면 된다. 지금 쿼리에 없는 바인드(문자열·주석 안은 쓴 것으로 치지 않음)는 흐리게 보이고 값 칸에 "쿼리에서 안 씀"을 쓴다. 쿼리를 고치면 바로 다시 판단한다. [사용]으로 바꿀 때 SQL 칸이 비어 있으면 예제 쿼리(spec → 시스템 현황)를 넣고, 고치지 않은 채 [사용 안 함]으로 되돌리면 다시 비운다. 예제의 자리 표시(`<STATUS_COLUMN>`, `<MESSAGE_COLUMN>`, `<YOUR_STATUS_TABLE>`)가 남아 있으면 [저장]을 막고 저장 버튼 옆에 남은 것만 "예제에서 바꿀 곳: <STATUS_COLUMN>, <MESSAGE_COLUMN>"처럼 보여준다. 화면에서 [사용 안 함]을 고른 동안(저장 전이어도)은 샘플 Project·Revision과 [테스트 실행]이 비활성이고 "사용으로 바꾸면 테스트할 수 있습니다"를 보여준다. SQL 편집과 바인드 표는 그대로 쓸 수 있다. `:in_<key>` 값은 고칠 수 있다(이 System의 등록이 있으면 저장된 값으로 채우고, 없으면 "이 Project에 등록 없음"과 함께 비워 둔다). 표 아래에 값을 넣은 SQL을 "실행될 쿼리 (보기용 · 실제로는 바인드로 실행)"로 보여준다 |
  | Sync | 규칙은 spec → Sync Query. 상태 체크 탭처럼 탭 안에 자체 [저장]이 있고 상단 Draft 줄과 관계없다. 위에서 아래로: **Sync 멈춤 안내**(멈춤이면 적색 띠 "Sync가 멈춰 있습니다. 권한·테이블·컬럼 오류는 모든 건에서 같아 실행을 멈췄습니다." 아래 멈춘 시각, 멈추게 한 Project/Revision, 문장 순번과 Item, ORA 메시지, [재개] 버튼과 안내 "쿼리를 고쳐 저장해도 재개됩니다. 멈춘 동안의 변경은 재개 뒤 5분 안에 반영됩니다."), **문제 상태 안내**(참조 Input이나 실행 단위 Section이 최신 발행 버전에 없으면 경고 띠 "Sync Query가 참조하는 항목이 최신 버전에 없습니다: 문장 2 `:in_jira_key`, 문장 3 Item마다: Block" — Input은 저장된 값이 없으면 NULL로, Section은 남은 Item으로 실행된다고 덧붙임), 사용 여부, 안내 "등록 완료가 되거나 등록 완료 상태에서 값이 바뀌면 커밋 후 실행합니다. 재시도·재실행으로 여러 번 실행될 수 있으니 다시 실행해도 결과가 같은 문장(MERGE 등)을 쓰세요." 그 아래 접힌 **전체 교체 예시**(펼치면 복사할 수 있는 두 문장: 문장 1 `Registration당 1번` `DELETE FROM <대상> WHERE <프로젝트 컬럼> = :project_code`(PR System이면 `AND <Revision 컬럼> = :revision`), 문장 2 `Item마다` `INSERT INTO <대상> (…) VALUES (:project_code, …, :item_name, …)`. 안내 "Item을 지우거나 이름을 바꾸면 운영 테이블에서도 빠집니다. 매번 지우고 다시 넣으므로 트리거가 돌고 행 ID가 바뀔 수 있습니다."), **문장 목록**(문장마다 순번, 실행 단위 선택칸 "Registration당 1번" / "Item마다: <Item Section 이름>"(기본 Registration당 1번, Item Section이 없으면 선택칸 없음), SQL 편집기, ↑↓ 순서 이동, 삭제, 아래 [+ 문장 추가]. 안내 "INSERT INTO·UPDATE·MERGE INTO·DELETE FROM 한 문장씩 씁니다. 여러 테이블은 문장을 나누세요. 대상은 테이블이어야 합니다(View·DB link 불가)."), 바인드 표(상태 체크와 같은 형식. 문장마다 그 실행 단위에서 쓸 수 있는 바인드만 나오고, Item 단위 문장이면 `:item_name`과 고른 Section의 Input이 더해진다. 샘플 Project·Revision을 고르면 값을 채우고 고칠 수 있음, 샘플 Registration에 그 Section의 Item이 있으면 Item마다 실행하므로 `:item_name` 칸은 "Item마다 실행"으로 보이고, 없으면 직접 입력), [테스트 실행](샘플 필수. "실행 후 롤백합니다. 시퀀스와 자율 트랜잭션은 되돌려지지 않습니다." 결과는 문장·Item별 영향 행 수 또는 실패한 문장과 ORA 메시지), [저장](검사 위반은 문장 아래에 사유). 그 아래 **실행 결과**(한 줄이 Registration 하나. 필터 전체/실패만, 열: Project/Revision, 상태(대기·재시도 대기·실행 중·반영됨·건너뜀·실패 배지. 재시도 대기는 툴팁에 다음 실행 시각, 건너뜀은 사유 "Sync 사용 안 함"/"등록 완료 아님"/"삭제된 Registration"), 이벤트(등록 완료/변경, 남은 요청이 있을 때), 마지막 시도 시각, 시도 횟수, 영향 행 수, 오류(실패한 문장 순번·Item·ORA 메시지, 길면 줄임표와 툴팁), 미해결 실패 행의 [재실행]. 줄을 펼치면 그 Registration의 **시도 기록**(시각, 결과, 시도 번호, 영향 행 수, 오류. 문장 순번을 누르면 그 시도가 쓴 정의를 읽기 전용으로 보여줌). 행의 Project를 누르면 입력 화면, 삭제된 Registration은 "(삭제됨)"이고 누를 수 없음), 맨 아래 접힌 **변경 이력**(시각, 변경자, 사용 여부, 문장 수. 펼치면 그때의 문장 전체, 읽기 전용) |
  | 버전 · 일괄 적용 | 버전 목록(Draft/발행/종료), 변경 요약, 일괄 적용 미리보기(현재 → 적용 후, 변화 사유, 대상 선택). 발행 직후 이 탭으로 이동 |
  | PIVOT SQL | 기준 버전·Section 선택, "등록 완료만" 옵션, 생성된 SQL과 [복사] |

- **입력 정의 편집기** ([ADR-0020](../adr/0020-implicit-common-section-and-list-subcat.md), [ADR-0031](../adr/0031-input-group-not-subcategory.md). P9zi~P9zk에서 3단 트리 편집기를 바꿨다)
  - **화면 용어**: Common = Input Group이 없는 공통 Input. Input Group = 공통 Section 안의 표시용 묶음으로 값은 **한 번** 입력한다(Section을 만들지 않는다). Item별 Input Group = Sub Category Section으로 같은 Input을 **Item마다** 입력한다. 두 Group은 같은 종류가 아니고 중첩도 없다.
  - **폼 편집 영역**
    - 구역 순서: `Common` → Input Group들 → Item별 Input Group들. Input Group도 Item별 Input Group도 없으면 구역 머리 없이 Input 목록만 보인다.
    - 둘 중 하나라도 있으면 `Common`은 비어 있어도 보인다. 맨 위 고정이고 이동·삭제·이름 변경이 없다.
    - 구역 머리: 이름만 쓴다. 이름 옆 보조 글자("한 번 입력"·"Item마다 입력" 등)는 편집·미리보기·PM 화면 어디에도 없다. 구역 종류는 구역을 고르면 설정 영역에서 본다. Item별 Input Group에는 Input 정의를 한 벌만 보인다.
    - Input 줄: 라벨과 필수 표시, 입력 모양(Text 입력창, Dropdown 선택창, Button 조회·선택 버튼, Checkbox 체크), 설명, Link 배지. 타입은 작은 보조 글자. Input Key는 줄에 보이지 않는다(설정의 Input Key). 입력 모양은 고르는 대상일 뿐이라 값을 넣을 수 없다. 고른 줄은 옅은 파랑 배경과 테두리로 강조한다. 긴 라벨은 `…`로 줄이고 전체 이름은 툴팁으로 본다.
    - 폼 위 **Group 바로가기** 줄: 구역마다 "이름 Input 수" 버튼. 누르면 그 구역으로 스크롤하고 그 구역을 고른다. 필터가 아니고, 많으면 그 줄 안에서 가로로 스크롤한다. 구역 머리가 없으면 숨긴다.
    - **스크롤(P9zl)**: 851px 이상 편집 모드에서는 편집 패널 몸통 높이를 화면(iframe) 높이에 맞추되 최소 520px을 지키고(iframe이 낮으면 페이지가 스크롤한다), 폼 편집 영역과 설정 영역이 각자 세로로 스크롤한다. 폼이 짧아도 설정 길이만큼 늘어나지 않는다. Group 바로가기 줄은 폼 위에 고정된다. 바로가기·추가 뒤 이동·오류 목록 링크·드래그 자동 스크롤·미리보기에서 돌아올 때의 위치 복원은 폼 영역의 스크롤을 기준으로 한다. 850px 이하는 지금처럼 페이지가 스크롤한다.
    - 처음 열면 첫 Input을 고른다. Input이 없으면 "아직 Input이 없습니다"와 [Input 추가]를 보인다(Input 없이 발행하는 것은 막지 않는다). Input을 누르면 그 Input의, 구역 머리를 누르면 그 구역의 설정이 보인다. 빈 구역에는 "아직 Input이 없습니다"와 [첫 Input 추가].
  - **추가**: 머리 줄의 [+ 추가] 하나(Draft 편집 중에만). 누르면 대화상자 "무엇을 추가할까요?"(아래에 "현재 위치: <기본 추가 위치 구역>")에서 가로 카드 두 개(아이콘 + 제목 + 설명, P9zl) [Input 추가] "텍스트, 목록 선택, 조회 후 선택, 체크로 받을 정보를 만듭니다." / [Group 추가] "공통 Input을 묶거나, Item마다 같은 Input을 받습니다." 중 하나를 고르고(이 화면에는 하단 버튼이 없고 X·Escape로 닫는다), 같은 대화상자 안에서 그 폼으로 바뀐다(대화상자를 겹치지 않는다. [뒤로]로 돌아가도 입력은 남는다).
    - **Input 추가**: 라벨 → 타입 → 추가할 위치 → Input Key. 위치는 `Common` / Input Group들 / Item별 Input Group들("· Item마다 입력")이고 기본값은 고른 Input의 구역 또는 고른 구역, 없으면 `Common`. 라벨을 입력하면 Key가 자동으로 채워지고 고칠 수 있다(spec.md "Key 자동 생성"). 한글만이라 Key를 만들 수 없으면 직접 입력하라고 안내한다. 고친 Key는 라벨을 바꿔도 덮어쓰지 않는다. 오류는 칸 아래에 보이고 [추가]가 비활성이다. 추가하면 그 구역 끝에 넣고 새 Input을 골라 보이는 위치로 스크롤한다. 필수·옵션·쿼리·기본값·연결은 추가한 뒤 설정에서 정한다.
    - **Group 추가**: 부제 "이 정보는 몇 번 입력받나요?" 아래 가로 라디오 카드 두 개(좁으면 세로로 쌓는다) — "한 번 입력받기"(Input Group, 처음 선택) / "Item마다 입력받기"(Item별 Input Group). 카드마다 선택 문구, 도메인 이름, 한 줄 설명, 작은 구조 예시가 있다: 한 번 입력받기는 Environment 상자 안에 Workspace Path 칸 하나, Item마다 입력받기는 CPU·GPU 상자 두 개에 각각 Config Path 칸(P9zl). 만든 뒤 바꿀 수 없다.
      - 한 번 입력받기: 이름 하나만 받는다(Key 없음. 바인드·View에 쓰이지 않는다). Input Group들의 끝에 빈 Group이 생기고, 그 Group이 골라진다.
      - Item마다 입력받기: **Item Type**(Sub Category 타입) combobox를 먼저 고른다. 이 System에 이미 있는 목록형 타입("이미 있음")과 P System에서 Revision이 필요한 타입("P System에서 쓸 수 없음")은 비활성으로 이유와 함께 보인다. User Defined를 고르면 이름 칸과 Section Key 칸이 나타난다(여러 개 둘 수 있다). 목록형을 고르면 이름은 타입 이름, Key는 타입 코드로 정해지고 칸은 없다. 아래에 "원하는 Item Type이 없으면 기준 정보에서 추가하세요"와 S11 링크(저장하지 않은 변경이 있으면 이동 전에 경고). Item별 Input Group들의 끝에 넣고 최소 Item 수는 1.
      - 이름 규칙(spec.md → Input Group)은 입력하는 동안 바로 칸 아래에 보이고 [추가]가 비활성이다. 예: "Common"(대소문자 무시)이면 "Common은 Input Group이 없는 Input의 구역 이름이라 쓸 수 없습니다", 이미 있는 구역 이름이면 "같은 이름의 구역이 있습니다".
  - **이동**: Input 줄과 Group 머리 왼쪽의 핸들을 끌어 옮긴다(키보드: 핸들에서 Space로 잡고 ↑↓, Space로 놓기, Esc 취소). 고르거나 hover·focus한 줄의 [⋯](접근 이름 "<라벨> 더보기")에 [위로] [아래로] [삭제]가 있고, 고른 Input에서 Alt+↑/↓로도 한 칸 옮긴다(입력 칸에 있을 때는 아님). 매 줄에 늘 보이는 ↑↓·삭제 버튼은 없다.

    | 대상 | 옮길 수 있는 곳 | 옮길 수 없는 곳 |
    |---|---|---|
    | `Common` | 없음 | 모든 위치 |
    | Input Group | 다른 Input Group 사이(안의 Input이 함께 간다) | `Common` 위, Item별 구역, 다른 Group 안 |
    | Item별 Input Group | 다른 Item별 Input Group 사이 | 공통 구역들, 다른 Group 안 |
    | 공통 Section Input | 구역 안, `Common` ↔ Input Group 사이 | Item별 구역 |
    | Item별 구역의 Input | 같은 Section 안 | 다른 Section, 공통 구역 |

    - 다른 Input 위에 놓으면 그 앞으로, 구역의 빈 곳이나 끝에 놓으면 그 구역 끝으로 간다. 옮길 수 없는 곳에서는 놓을 수 없다는 표시와 이유를 보이고 아무것도 바뀌지 않는다. [위로]·[아래로]와 Alt+↑/↓는 그 구역 안에서만 움직이고 구역의 첫째·마지막에서 비활성이다.
    - 공통 Input을 다른 공통 구역으로 옮기는 다른 방법은 설정의 "Input Group" 선택이다(대상 구역 끝으로).
  - **삭제**(⋯ → [삭제], 확인 후): Input은 라벨·Key와 후행이 연결했으면 그 후행을 보인다. Input Group은 이름·Input 수와 "Input은 Common으로 이동합니다"(안의 Input은 지우지 않고 `Common` 끝으로). Item별 Input Group은 이름·Input 수와 "안의 Input도 함께 삭제합니다". 취소하면 그대로다. 삭제한 뒤에는 이웃 Input이나 원래 구역이 골라진다.
  - **빈 Input Group 저장 확인**: [저장]·[버전 발행]을 누를 때 Input이 없는 Input Group이 있으면 "Input이 없는 Input Group은 저장되지 않습니다: Regression, Environment" 확인 대화상자([저장] [취소])를 먼저 보인다. [저장]하면 빈 Input Group은 사라진다. 마지막 Input을 지우거나 옮겨 빈 Input Group도 같다.
  - **설정 영역**: 머리는 "Input 설정" / "Input Group 설정" / "Item별 Input Group 설정"과 이름. 아무것도 고르지 않았으면 "폼에서 Input이나 Group을 고르세요".
    - `Common`: 공통 구역 안내와 [Input 추가]. 이름은 `Common`으로 고정이라 이름 칸이 없다(spec.md → Section).
    - Input Group: 이름(이름 규칙을 어기면 칸 아래 오류). 이름을 바꾸면 안의 Input의 소속 이름도 바뀐다.
    - Item별 Input Group: 이름(같은 규칙), "Item Type"(읽기 전용. 추가할 때 정하고 바꿀 수 없다), 최소 Item 수, Section Key.
    - **Input**: 기본 설정(항상 보임) 다음에 접히는 상세 설정 네 개를 둔다. 접힌 머리 오른쪽에 지금 설정의 요약을 보인다.

      | 순서 | 구역 | 처음 상태 | 내용 | 요약 예 |
      |---|---|---|---|---|
      | 1 | 기본 설정 | 항상 보임 | 라벨 → 타입 → Input Group(공통 Section만. "없음(Common)"과 이 Draft의 Input Group들, 바꾸면 대상 구역 끝으로) 또는 소속(Item별, 읽기 전용) → 설명 → 필수 | |
      | 2 | 값 규칙 | 접힘. 새 Dropdown·Button·Checkbox는 펼침 | 입력값 형식 검사, 옵션 출처와 옵션, 다중 선택, Action | 형식 검사 없음 / 정적 목록 · 3개 / 쿼리 사용 / 쿼리 · 다중 선택 / Action 없음 / SQL 검증 / 플러그인 이름 |
      | 3 | 선행 연결 | 접힘 | 연결 원본, Link/Prefill | 연결 안 함 / Link · <System> / Prefill · <System> |
      | 4 | 기본값 | 접힘 | 기본값 출처와 값 | 없음 / 고정 값 · 1개 / 쿼리 사용 / Link로 사용 안 함 |
      | 5 | Input Key | 접힘 | Key와 안내 | <key> · 발행됨 · 변경 불가 / 발행 전 수정 가능 |

      - 적용되지 않는 구역은 보이지 않는다(Checkbox의 선행 연결, Action이 있는 Checkbox의 기본값). 속성은 Input 타입 속성 정의대로 그리고, 위 구역에 정해지지 않은 속성은 값 규칙에 둔다.
      - 오류가 있는 구역은 요약 앞에 "오류 N", 경고가 있으면 "경고"를 글자로 둔다. 오류·경고가 있는 구역은 처음 보일 때와 저장 결과를 받을 때 펼친다. 접어도 표시는 남는다.
      - 발행된 Input·Section의 Key는 읽기 전용이고 같은 안내를 붙인다. Draft에서 새로 만든 것은 타입·Key를 고칠 수 있다. 새 Input의 타입을 바꾸면 타입별 설정이 지워지므로, 써 둔 설정이 있으면 먼저 확인한다.
    - **Key 칸 안내**: 입력한 Key를 넣어 용도를 보여준다.
      - Input Key: "SQL과 조회에서 이 Input을 가리키는 이름입니다. 발행 후에는 바꿀 수 없습니다." 아래에 예시 세 줄: 쿼리(옵션·기본값·Action) `:in_<key>`, Action 템플릿 `{{in.<key>}}`, 담당자 View `V_REG_VALUE`에서 `INPUT_KEY = '<key>'`.
      - Section Key: "담당자 View(`V_REG_VALUE`)에서 `SECTION_KEY = '<key>'`로 이 그룹의 값만 골라낼 때 씁니다. 발행 후에는 바꿀 수 없습니다."
    - Text의 정규식 속성 이름은 "입력값 형식 검사"이고, 아래에 안내를 붙인다: "PM이 이 칸에 입력한 값을 저장할 때 형식을 검사합니다. 맞지 않으면 저장되지 않습니다. 정규식으로 적고, 값 전체를 검사하려면 ^로 시작해 $로 끝내세요. 예: ^[A-Z]{3}-\d+$ → ABC-12 통과, abc-12 막힘. 비우면 검사하지 않습니다."
    - Dropdown·Button은 값 규칙 첫 칸 "옵션 출처"(정적 목록 / 쿼리) 바로 아래에 정적 옵션 목록(STATIC. 행마다 "옵션 값"·"옵션 이름"과 [빼기], 맨 아래 [옵션 추가]) 또는 옵션 쿼리(QUERY)를 둔다. 저장 전에 출처를 오가도 써 둔 목록과 고친 SQL은 남고, 저장할 때는 고른 출처의 것만 보낸다. Button은 "다중 선택"도 값 규칙에 있다.
    - 플러그인 인자 칸마다 [Input 값 넣기 ▾] 메뉴를 둔다. `{{in.<key>}}`로 넣을 수 있는 Input(같은 System의 단일 값 Input 중 공통 Section의 것, 이 Checkbox가 Item Section에 있으면 같은 Section의 것도. 자기 자신은 빼고, Draft의 현재 정의 기준)을 "라벨 (key)"로 보여주고, 고르면 칸 끝에 `{{in.<key>}}`를 붙인다. 넣을 수 있는 Input이 없으면 메뉴를 비활성으로 두고 이유를 툴팁으로 보여준다. 인자 아래 안내: "고정 값을 적거나 [Input 값 넣기]로 PM이 입력한 값을 쓸 수 있습니다. 예: Text Input 'Jira 프로젝트 키'를 만들고 project_key에 {{in.jira_project_key}}를 넣습니다." 플러그인을 바꿀 때 인자에 값이 있으면 지워진다고 먼저 알린다.
    - 선행 연결 칸은 연결 원본(`연결 안 함` 포함)을 먼저 고르고, 고르면 Link / Prefill을 고른다. Link 안내 "선행 값을 계속 따라가는 읽기 전용입니다", Prefill 안내 "비어 있을 때 선행 값을 복사하고, 그 뒤에는 따로 고칠 수 있습니다". 선행 System이 없으면 "선행 System이 없습니다"와 [선후행 · 연결 탭으로 →]를, 발행된 버전이 없는 선행이 있으면 그 이름을 안내한다. P System이면 PR 선행은 후보에서 빼고 "Revision별 선행(<이름>)은 연결할 수 없습니다"를 안내한다. 필수 Input의 Link 원본이 선행에서 필수가 아니면 "원본 칸이 선행에서 필수가 아니어서, 비어 있으면 이 등록이 '입력 필요'로 남습니다"를 경고한다. 후행이 이 Input을 참조하면 설정 맨 위에 그 후행을 보인다.
    - 기본값 속성의 이름은 "기본값 출처"(없음 / 고정 값 / 쿼리)이고, 값이 없으면 "없음"이 선택된 상태로 보인다(비우는 버튼은 없다). 아래에 안내를 붙인다: "Registration이 만들어질 때 이 칸에 미리 채울 값입니다. 고정 값은 직접 적은 값, 쿼리는 ADMIN Query 결과의 `VALUE` 컬럼입니다. PM이 바꿀 수 있고, 기본값으로 채워진 칸도 채운 것으로 봅니다." Link를 고르면 기본값 대신 "Link로 값을 받으므로 기본값을 사용하지 않습니다"를 보인다.
  - **SQL 편집 대화상자**: 옵션 쿼리·기본값 쿼리·Action 쿼리는 설정에 SQL 첫 줄(없으면 "쿼리를 입력하세요")과 [SQL 편집 · 테스트]만 두고, 누르면 넓은 대화상자(약 760px, 화면 폭을 넘지 않고 안에서 스크롤)를 연다. 제목은 "<라벨> · 옵션 쿼리" / "· 기본값 쿼리" / "· Action 쿼리", 버튼은 [닫기]뿐이다. 고친 SQL은 편집 상태에 바로 들어가고 Draft 줄의 [저장] 때 저장된다(닫았다 다시 열거나 다른 Input을 골라도 남는다). 발행 버전에서는 읽기 전용으로 연다.
    - **쿼리 편집기**(옵션 쿼리·기본값 쿼리·Action 쿼리)는 상태 체크와 같은 형식이다. 결과 규약(옵션 `VALUE`·`LABEL`, 기본값 `VALUE`, Action `STATUS`(`OK`/`FAIL`)·`MESSAGE`) 아래에 "쿼리에 사용 가능한 바인드 변수" 표를 둔다. 이 Input의 쿼리에 쓸 수 있는 바인드만 나온다: `:project_code`, PR System의 `:revision`(둘 다 샘플에서 채움), `:user_id`(지금 ADMIN), Item Section Input의 `:item_name`, `:in_<key>`(공통 Section과 같은 Item Section의 단일 값 Input, 자기 자신 제외, Draft 기준. 라벨과 함께). 쿼리에 없는 바인드는 흐리게 "쿼리에서 안 씀"이다. `:item_name`·`:in_*`는 빈 칸(NULL)으로 시작하고 테스트용 값을 넣을 수 있다(저장하지 않음, 미리보기 입력값과 별개). SQL이 `:project_code`·`:revision`을 쓰면 그 샘플을 고르기 전까지 [테스트 실행]이 비활성이고 "샘플 Project를 고르세요"(쓰는 `:revision`이면 "샘플 Project와 Revision을 고르세요")를 보여준다. 쓸 수 없는 바인드가 SQL에 있으면 [테스트 실행]이 비활성이고 "이 Input에서 쓸 수 없는 바인드: :revision"처럼 알린다. SQL이 있으면 "실행될 쿼리 (보기용 · 실제로는 바인드로 실행)"를 보여준다. 실행 전·실행 중·0건·실패·결과를 다르게 보이고, SQL이나 테스트 값을 바꾸면 이전 결과를 지운다.
    - 옵션 출처·기본값 출처를 "쿼리"로, Action 종류를 SQL로 고를 때 SQL이 비어 있으면 예제를 넣고, 고치지 않은 채 다른 값으로 되돌리면 비운다. 옵션 `SELECT <CODE_COLUMN> AS VALUE, <NAME_COLUMN> AS LABEL FROM <YOUR_TABLE> WHERE PROJECT = :project_code`, 기본값 `SELECT <VALUE_COLUMN> AS VALUE FROM <YOUR_TABLE> WHERE PROJECT = :project_code`, Action `SELECT CASE WHEN <CONDITION> THEN 'OK' ELSE 'FAIL' END AS STATUS, <MESSAGE_COLUMN> AS MESSAGE FROM <YOUR_TABLE> WHERE PROJECT = :project_code`. PR System이면 `AND REVISION = :revision`을 붙인다. 자리 표시가 남으면 편집기 아래 "예제에서 바꿀 곳: <…>, <…> ([버전 발행] 전에 바꾸세요)"를 보여준다. [저장]은 되고 발행은 막힌다(spec → 저장과 동시 편집).
  - **미리보기**(머리 줄의 `미리보기` 탭): 설정·추가·핸들·이동·삭제 없이 폼을 넓게 보인다. 폼은 S5와 같은 폼 시트다(P9zm). 저장 전 Draft로 그린다. Input이 없는 Section은 보이지 않는다(PM 화면과 같음). 구역 구성은 S5와 같다(빈 구역은 숨김, 구역 머리는 이름만이고 Item별 구역에도 "Item 예시" 같은 글자가 없음, ↑↓ 없음). Input이 하나도 없으면 PM 화면과 같은 안내를 보여준다. 정적 옵션의 Dropdown·Button은 목록을 펼쳐 골라 볼 수 있고, 고른 값은 미리보기에서만 쓰며 저장하지 않는다(Button 다중 선택도 같음). 미리보기 위에서 샘플 Project(PR System이면 Revision도. 상자를 열면 검색어 없이 Project 앞 20건이 보이고 입력하면 검색)를 고르면 쿼리 옵션 Dropdown·Button과 Block·Label 후보 목록을 실제로 실행한다(쿼리 테스트 API, 미리보기의 입력값을 `:in_*`·`:item_name`으로 바인딩). 샘플 Project를 고르지 않으면 실행하지 않고 그렇게 안내한다. 플러그인 Action은 실행하지 않는다. `편집`과 오가도 미리보기 값·샘플과 편집의 선택·스크롤은 남고, 이탈 경고는 없다.
  - **오류 목록**(Draft 줄 아래): 항목을 누르면 그 구역으로 스크롤해 Input·Group을 고르고, 해당 상세 설정을 펼치고, SQL 오류면 그 SQL 편집 대화상자를 연다(850px 이하는 설정 Drawer도 연다).
  - 발행 버전을 볼 때는 라벨·설명·Section 이름만 고칠 수 있고 [표시 정보 저장]으로 저장한다. 타입·Key·Input Group·순서는 바꿀 수 없다.

### S9 의존 그래프
- 선행 → 후행 그래프, System 검색과 Scope 필터, 노드를 누르면 선행·후행 경로 강조, 오른쪽 패널(선행, 후행, 연결된 Input, [System 편집 열기]).

### S10 기본 구성
- Product Type 탭별 기본 System 표(Scope, 선행 충족 여부, 기본값 없는 필수 Input 수), System 추가·제외, [기존 진행 중 Project에 적용: 미리보기 후 적용…].

### S11 기준 정보
- 탭: **Item Type**(Sub Category 타입. 탭·추가/수정 대화상자 제목 모두 "Item Type", URL은 `?tab=subcat` 그대로. 목록 쿼리, Revision 필요, 사용 중 System, 테스트. 새 타입은 목록 쿼리가 필수이고, User Defined 행은 이름만 고칠 수 있다) · Project 확장 속성 · 팀별 과제명·관련 팀 일괄 관리 · 코드(`SYSTEM_YN='Y'`는 읽기 전용).

## 공통 표시 규칙

Registration Status 배지, 값 출처 배지, 추천 칩, 히트맵 칸의 모양과 색은 [style.md](style.md) → 상태 표시를 따른다. 같은 상태는 화면이 달라도 같은 모양이다.
