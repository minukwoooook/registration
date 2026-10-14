# 화면 설계

- 기능 규칙은 [spec.md](spec.md)를 따른다. 이 문서는 화면 구성, 라우트, 화면 간 이동만 다룬다.
- 시안은 디자인 캔버스에 있다: https://claude.ai/artifact/DS5D8mrr9wwQgRE6XmXC33
  - "PM 최종안" 페이지: PM이 쓰는 화면
  - "ADMIN · 시스템 현황 후보" 페이지: ADMIN 화면과 시스템 현황 (확정)
  - "후보" 페이지: 검토했던 대안 (참고용)
- **시각 디자인**(색, 글꼴, 크기, 여백, 배지·표·패널 모양)은 캔버스 시안이 아니라 [design/ui-guide.md](design/ui-guide.md)와 샘플 [design/index.html](design/index.html)(등록 현황), [design/health.html](design/health.html)(시스템 현황)을 따른다(P9d). 캔버스 시안은 화면 구성과 기능의 기준으로만 쓴다. 가이드와 다르게 정한 점은 아래 "디자인 적용 규칙"에 적는다.

## 전역 레이아웃

- 포털의 좌측 사이드바 안에 iframe으로 들어간다. 그래서 우리 앱은 **상단 가로 메뉴**만 둔다: `Project System 현황 · 시스템 현황 · Project 추가 · ADMIN ▾`, 오른쪽에 사용자 이름과 팀. `ADMIN ▾` 메뉴는 ADMIN에게만 보이고, PM이 ADMIN 라우트에 들어오면 권한 없음 화면을 보여준다.
- ADMIN 하위 화면은 ADMIN ▾ 메뉴와 System 관리 화면 상단의 전환 버튼 `[System 목록 | 의존 그래프 | 기본 구성 | 기준 정보]` 양쪽에서 들어갈 수 있다.
- PM 흐름 화면(허브, System 추가, 입력)에는 단계 표시 `①Project → ②Revision → ③System`을 둔다. 순서를 강제하지 않고 진행 상태만 보여준다.
- 상단 바: 높이 70px 흰 바탕. 왼쪽에 메뉴(활성 메뉴는 파란 글자와 2px 밑줄), 오른쪽에 사용자 이니셜 원형 아바타 · 이름 · 팀. 포털이 제품 이름을 보여주므로 로고·브랜드 이름은 두지 않는다. 브레드크럼과 푸터도 두지 않는다.
- 본문: 가운데 정렬, 최대 폭 1360px(여백 포함). 페이지 맨 위는 제목(28px) · 한 줄 설명 · 오른쪽 주요 동작 버튼이다. 목록 화면(S1, S6)은 그 아래에 요약 패널 → 알림 배너 → 데이터 패널(밑줄 탭 · 필터 행 · 표 · 하단 결과 수) 순서로 둔다.
- 화면 왼쪽 위의 돌아가기 링크(`← …`)는 **화면마다 정해진 부모**로 간다. 어디서 들어왔는지에 따라 바뀌지 않는다: S3·S12 → S1(목록 상태 복원), S4·S5 → 그 Project의 S3, S8 → S7. 들어온 화면으로 돌아가는 것은 브라우저 뒤로 가기가 맡는다.

## 라우트

| ID | 라우트 | 화면 | 캔버스 시안 |
|---|---|---|---|
| S1 | `/overview?view=project\|system&team=mine&group=&system=&...` (`team`이 없으면 전체) | Project System 현황 | S1 등록 현황 (기본) · System 필터 · System 기준 보기 |
| S3 | `/projects/new` · `/projects/:pid` | Project 허브 (신규 모드와 상세 모드) | S3 Project 허브 |
| S4 | `/projects/:pid/systems/new?revision=&system=&plan=&step=` | System 추가 + 저장 전 입력 단계 (메일 딥링크 대상) | S4 System 추가 |
| S5 | `/registrations/:regId?focus=&item=` | 등록 입력 (`focus`=Input Key, `item`=Item 이름: 그 칸을 펼쳐 강조) | S5 등록 입력 |
| S12 | `/systems/:sid?tab=list\|compare&regs=&base=` | System 기준 화면 | S12 등록 목록 · 값 비교 |
| S6 | `/health?view=project\|revision&group=&...` | 시스템 현황 | S6 히트맵 Project 단위 · Revision 단위 |
| S7 | `/admin/systems` | System 목록 | S7 System 목록 |
| S8 | `/admin/systems/:sid?tab=basic\|inputs\|deps\|defaults\|health\|versions\|pivot` | System 편집 | S8 각 탭 |
| S9 | `/admin/graph` | 의존 그래프 | S9 의존 그래프 |
| S10 | `/admin/defaults?ptype=` | 기본 구성 | S10 기본 구성 |
| S11 | `/admin/settings?tab=` | 기준 정보 | S11 기준 정보 |

신규 Project 생성은 별도 화면이 아니라 S3의 신규 모드다. 저장하면 같은 화면이 상세 모드로 바뀐다.

## 화면 간 이동

```mermaid
flowchart LR
    S1[S1 등록 현황] -- 행 --> S3[S3 허브]
    S1 -- "입력 필요 칩" --> S5[S5 입력]
    S1 -- "추가 필요 칩" --> S4
    S1 -- System 필터 값 비교 --> S12[S12 System 기준]
    S3 -- "+ 추가 / + System 추가" --> S4[S4 System 추가]
    S3 -- 등록된 칸 --> S5
    S4 -- "입력 단계 저장 후" --> S5
    S5 -- 다른 등록과 비교 --> S12
    S5 -- "← Project" --> S3
    S5 -- "막힌 Link: 선행에서 입력" --> S5
    S5 -- "막힌 Link: 선행 등록" --> S4
    S6[S6 시스템 현황] -- 칸 --> S5
    S6 -- 행 --> S3
    S6 -- 열 머리 --> S12
    Mail([알람 메일]) --> S4
    S7[S7 System 목록] --> S8[S8 System 편집]
    S9[S9 의존 그래프] --> S8
```

## PM 화면

### S1 등록 현황
- Project 기준 보기: Project 1줄 요약 표(펼침 없음). System 필터를 걸면 해당 System 상태 열이 추가된다.
- System 기준 보기: System 행 + Project 상태 칩.
- 제목 "Project System 현황", 설명(할 일 안내) "① Project에 쓸 System을 추가하고 → ② 각 System의 정보를 입력하세요. 입력 필요가 0이 되면 끝입니다.", 오른쪽 [+ Project](primary).
- 요약 패널(한 패널 4칸, 누르지 않는다): 지금 표에 보이는 행으로 센다. Project 기준 보기는 `Project 수 · 입력 완료 · 입력 필요 · 추가 필요`, System 기준 보기는 첫 칸이 `System 수`다. 나머지 세 칸은 행 개수(`counts`)의 합이다.
- 알림 배너: 팀 필터를 따른다(전체면 "Project 알림", 내 팀이면 "내 팀 Project 알림"). 입력 필요·추가 필요 건수와 알림 칩, [모두 보기]는 지금과 같다.
- 데이터 패널: 밑줄 탭 [Project 기준 | System 기준]. 필터 행은 Project·별칭 검색, 팀(전체 팀(기본)/내 팀), System Group, System(Project 기준 보기만), 상태(진행 중(기본)/상태 전체). [초기화]는 두지 않는다. 패널 아래쪽에 결과 수("Project N개" / "System N개").
- 그룹 필터가 걸린 동안 탭 줄 오른쪽에 "<그룹> 그룹 System 기준"을 표시한다(Project 기준 보기의 개수가 그 그룹 System만 센 값이므로). 그룹을 바꿀 때 고른 System이 그 그룹에 없으면 System 필터를 해제한다.

### S3 Project 허브
- 신규 모드(`/projects/new`): 전사 Project 검색 상자를 누르면 입력 전에도 전사 Project 앞 20개(코드순)가 보이고, 입력하면 그 내용으로 바로 다시 걸러진다. 보이는 것이 전체보다 적으면 목록 아래에 "전체 N개 중 20개 표시 · 코드, 이름, PLM 코드를 입력해 좁히세요"를 보여준다. 검색은 코드·이름·PLM 코드로 하고, 목록 항목은 전사 행 하나이고 `코드 · 이름 · PLM 코드`(PLM 코드가 없으면 생략, 이름이 없으면 "(이름 없음)")로 보인다. 같은 코드의 변형은 나란히 보이며, 고른 행의 값으로 폼을 채운다. 불러오는 동안은 로딩 표시, 맞는 것이 없으면 목록 안에 "맞는 전사 Project가 없습니다"와 [직접 입력] 버튼을 보여준다. 누르면 목록 아래 "전사 목록에 없음 · 직접 입력"과 같이 직접 입력 폼을 열고, 검색어를 Project Code에 미리 채운다. 입력 폼 순서는 Product Type, Project Code, Project 이름, PLM 코드, PLM 이름, BOI 코드이고 필수 항목(Project Code, Project 이름)에는 `*`를 붙인다. 전사 이름이 비어 있으면 이름 칸이 빈 채로 열리고, 이름을 입력해야 [저장]이 활성화된다.
- 상단: [← Project System 현황](목록 상태 복원), 단계 표시.
- Project 정보 카드: 메타데이터, "전사 값과 다름" 배지와 [비교·재동기화](전사 이름이 비어 있으면 이름은 고를 수 없고 전사 값은 "(없음)"), ERP Project인데 우리 PLM 코드와 같은 전사 행이 없으면 배지 대신 "전사에서 PLM 코드를 찾을 수 없음"(비교하지 않음), 편집 대화상자의 Project 이름에 `*`, 관련 팀과 팀별 과제명(PM에게는 값만, [관리] 링크는 ADMIN에게만 보인다), [Project 삭제].
- Revision 열 머리 메뉴: [이름 변경] [MTO 수정] [삭제].
- 두 카드 위에 등록 순서대로 [+ Revision 추가] [+ System 추가]를 나란히 둔다(둘 다 primary). Revision이 있어야 Revision별 System을 등록할 수 있으므로 Revision 추가가 눈에 띄게 한다. System 추가는 하나뿐이다. Revision별 System 표가 비어 있으면, Revision이 없을 때는 "아직 Revision이 없습니다 · Revision별 System은 먼저 [+ Revision 추가]로 Revision을 추가한 뒤 등록하세요", 있을 때는 "Revision별로 등록된 System이 없습니다 · [+ System 추가]에서 추가하세요"를 보여준다.
- 카드 순서: Project 공통 System 표 → Revision별 System 매트릭스 → 추천 System 카드(추천이 있을 때만).
  - 두 등록 표는 같은 모양: 열 `System Group | System | 상태…`. System 칸은 이름, 기본·선행 표시, 그 아래 설명 한 줄(줄임, 툴팁에 전체). 같은 Group 행은 Group 칸 하나로 묶는다(Group 순, 미분류 마지막, 그 안은 이름 순). 상태는 Registration Status 배지(공통 표의 "상태" 열 하나, 매트릭스는 Revision마다 열).
  - 매트릭스: 등록된 PR System만, 열 = Revision, 등록 안 된 칸은 회색 `+ 추가`(System·Revision을 미리 고른 S4). 카드 제목 옆 "등록 N", 오른쪽 [System 찾기]는 매트릭스만 거른다.
  - 추천 System 카드: 제목 "추천 System · 아직 등록되지 않음 N". 열 `System Group | System | 대상 | 추천 사유`. 대상은 "Project 공통" 또는 Revision 이름만 쓴 점선 링크 칩(알람이면 앞에 `!`, 추가 필요 굵은 주황 / 기한 지남 굵은 빨강 테두리, 툴팁에 사유), 누르면 미리 고른 S4. 추천 사유는 한 줄에 하나(알람은 대상마다 `EVT0 ML2(26-03-15)까지 추가 필요 · 212일 지남`).

### S4 System 추가
- 추천 카드(추천 사유 표시, 알람은 `ML2(26-03-15)까지 추가 필요 · 14일 남음` 상세 문장), 전체 System 표(이름 검색, 이미 등록된 System은 흐리게, 비활성 등록은 "비활성" 표시와 [해제]), System Group 열(비어 있으면 "미분류"), [추천 | 전체 | 내가 담당] 전환, Scope 필터, System Group 필터.
- 오른쪽 등록 계획 패널: 선택한 System과 등록 단위 안내(Project 공통 / Revision별), Revision별이면 Revision 선택과 [+ 새 Revision 추가](대화상자, 전사 Revision 후보 또는 직접 입력, MTO 선택), 선행 확인 체크박스, 진행 순서, [다음].
- 표의 Scope 열과 필터는 "Project 공통"/"Revision별"로 쓴다.
- [다음]을 누르면 같은 S4 주소에서 입력 단계로 넘어간다. 진행 순서(`plan`, System ID 목록)와 현재 단계(`step`)는 URL 쿼리에 두어 새로고침해도 이어서 진행한다. 이미 저장한 단계는 Registration이 있는지로 판단한다.
- 입력 단계는 S5와 같은 입력 폼 컴포넌트를 쓴다. 저장하기 전이므로 Registration은 아직 없다. 마지막 단계를 저장하면 그 Registration의 S5로 이동한다.

### S5 등록 입력
- 상단: [← <Project 이름>](허브로. 어디서 들어왔든 같은 곳), 단계 표시.
- 헤더: System, Project/Revision, 상태, 버전, 선행 상태 배지, [다른 등록에서 불러오기], [다른 등록과 비교], [변경 이력], 더보기 메뉴([비활성화/해제] [삭제]).
  - 선행 배지: 이 등록의 필수 Link 칸 중 그 선행에서 값을 받지 못한 칸이 있으면 상태 옆에 "값 필요 N"(주황 점선)을 붙이고, 툴팁에 "이 등록이 기다리는 값 N칸"을 보여준다.
- 지원 기간 입력, 공통 Section 폼, Sub Category Section은 Item별 카드(아코디언).
  - Input이 없는 System이면 Section 자리에 "입력 항목이 없는 System입니다. 등록만으로 완료됩니다."를 보여준다. 지원 기간과 하단 버튼은 그대로다.
- 하단: [저장].
- 쿼리 옵션 Dropdown·Button은 열 때 화면의 현재 값으로 목록을 가져온다. 참조하는 칸이 비어 있으면 비활성이고 "○○을 먼저 입력하세요"를 보여준다. Checkbox Action은 체크하는 순간 실행하고, FAIL이면 체크하지 않고 메시지를 보여준다. 저장 뒤 서버 재실행으로 해제된 칸은 안내한다.
- 선행 값이 없는 Link 칸: 원인 문구 뒤에 바로 가기를 붙인다. 선행 Registration이 있으면 [<선행 System>에서 입력 →](선행 S5를 `?focus=<원본 Input Key>&item=`로 열기), 없으면 [<선행 System> 등록 →](그 System·Revision을 미리 고른 S4). `focus`로 열린 S5는 해당 Item 카드를 펼치고 그 칸으로 스크롤해 잠깐 강조한다.
- Block·Label Section은 [Item 고르기]로 후보 목록에서 여러 개를 고른다. 원본 목록에 없는 Item은 "원본 목록에 없음" 경고를 붙인다.
- [다른 등록에서 불러오기]: 대상 선택 → 미리보기(가져올 칸, 덮어쓰는 칸, 미매칭 Item 수) → 덮어쓰는 칸이 있으면 확인 → 폼에 채움(저장은 [저장]). [변경 이력]은 폼 대신 이력 목록(최신순, [더 보기])을 보여주는 탭이다. 더보기 메뉴의 [삭제]는 삭제할 수 없으면 비활성이고 이유를 툴팁으로 보여준다.
- S4의 입력 단계도 같은 폼을 쓴다. 이때는 하위 단계 줄 `[TraceX(선행) ✓] → [Perf]`을 표시하고, 하단 버튼은 [이 System 제외] [나중에 입력] [저장하고 다음]이다.

### S12 System 기준 화면
- 상단: [← Project System 현황], System 이름 · Scope · 설명 · 담당 · 현재 버전, 상태별 건수.
- 등록 목록 탭: 상태 필터, 전체(기본)/내 팀, "표시할 Input" 칩(브라우저에 기억), 체크 후 [선택 N건 비교]. 행을 누르면 S5.
- 값 비교 탭: 비교 대상 칩(기준 표시, 누르면 기준 변경, ✕로 제외), [+ 비교 대상](이 System의 다른 등록 고르기), [차이만 보기], 다른 값·한쪽에만 있는 Item 수. 표는 Section 줄 → Item 줄 → Input 행이고 기준 열과 다른 칸을 강조한다.
- 고른 등록과 기준은 URL(`regs=31,40&base=31`)에 둔다. S5 [다른 등록과 비교]는 `tab=compare&regs=<그 등록>`으로 연다.

## 시스템 현황

### S6 히트맵
- 제목 "시스템 현황", 설명 "Project별 System 상태를 비교하고, 확인이 필요한 항목을 빠르게 찾아보세요.", 오른쪽 [지금 체크](primary)와 그 아래 마지막 체크 시각("체크 MM-DD HH:MM · 매시간"), 진행 중이면 "체크 중 n/m".
- 요약 패널(한 패널 6칸): 상태별 등록 건수 `오류 · 경고 · 입력 필요 · 정상 · 지원 종료 · 비활성`. 칸을 누르면 그 상태로 필터하고(선택된 칸은 옅은 파랑 배경), 다시 누르면 해제한다.
- 오류·경고가 있으면 붉은 알림 배너 "오류 N건과 경고 M건이 있습니다."와 오른쪽 [오류 보기 →](오류가 없으면 [경고 보기 →]: 그 상태 필터).
- 데이터 패널: 밑줄 탭 [Project 단위 | Revision 단위]. 필터 행은 Project, 팀(전체 팀(기본)/내 팀), 상태(진행 중(기본)/전체), System Group, System([초기화]는 두지 않는다). 그 아래 범례(7가지 상태와 칸 우선순위), 표, 하단 결과 수("Project N개 · System M개")와 안내 문구. System 필터의 선택지는 고른 그룹의 System으로 좁히고, 그룹을 바꿀 때 그룹 밖 System 선택은 해제한다. 그룹 필터가 걸리면 그 그룹 System 칸이 없는 행은 숨긴다.
- 표: 행 Project(고정 열, Project 이름 · Product Type, Revision 단위면 Revision 태그), 2단 머리(위 "Project 공통 (P)" / "Revision별 (PR)" 묶음, 아래 System 이름과 Scope), 칸은 점과 상태명을 쓴 작은 버튼(최소 폭 65px). 넘치면 패널 안에서 가로 스크롤한다. Revision 단위에서 P System 칸은 Project의 첫 행에만 표시하고 나머지 행은 "공통"이라고 쓴다.
- 칸을 누르면 오른쪽 상세 패널(폭 410px): System 이름, Project · Revision, Registration별 상태 · 마지막 체크 · [체크 이력] [입력 화면] [다시 체크].

## ADMIN 화면

### S7 System 목록
- 상단: System Group 필터(전체 / 그룹들 / 미분류).
- 열: System Group(비어 있으면 "미분류"), System, Code, Scope, 담당, 버전 상태(Draft 여부 표시), 등록 수(진행/전체, 진행 = 입력 필요 + 입력 완료), 기본 적용 Product Type, 상태 체크 사용 여부, 수정자·수정일.
- **새 System** 대화상자: System Group\*, 이름\*, System Code, Scope\*, 설명, 담당자(Knox ID) 순서로 둔다(기본 정보 탭의 사용 여부를 뺀 전부, `*`는 필수 표시). [저장]은 Group·이름·Code·Scope가 채워져야 켜진다. 담당자(Knox ID)는 기본 정보 탭과 같은 입력칸이다. System Group은 필수이고 자동완성 입력칸이다. 이미 쓰이는 그룹을 고르거나 새 이름을 입력한다. 후보는 대소문자를 무시한 부분 일치로 찾고, 대소문자를 무시하고 입력과 같은 그룹을 맨 위에, 나머지는 이름순으로 둔다. 새 이름이면 "새 그룹으로 저장됩니다"를, 기존 그룹과 대소문자만 다르면 "대소문자만 다른 기존 그룹 '<이름>'이 있습니다" 경고를 보여준다(저장은 막지 않는다). 이름을 입력하면 Code가 자동으로 채워지고, 사용자가 고칠 수 있다(spec.md "Key 자동 생성"). Code 칸 안내: "담당자가 View에서 `SYSTEM_CODE = '<code>'`로 이 System의 등록을 조회할 때 쓰는 이름입니다. 만든 뒤에는 바꿀 수 없습니다."

### S8 System 편집
- 상단: [← System 목록], System 이름·Code·Scope, **Draft 줄**(저장 상태 "저장 안 됨/저장됨", 변경 건수, [저장] [변경 요약] [Draft 폐기] [버전 발행]). [버전 발행]은 변경 요약 확인 후 발행한다. 저장하지 않고 떠나면 경고한다. Draft에 경고(예: 필수 Link가 필수 아닌 원본을 가리킴)가 있으면 변경 요약과 발행 확인에 경고 목록을 함께 보여준다(발행은 막지 않음).
- 탭

  | 탭 | 구성 |
  |---|---|
  | 기본 정보 | System Group(새 System 대화상자와 같은 자동완성. 비울 수 없고, 미분류 System은 빈 칸으로 보이며 그대로 다른 정보를 저장할 수 있다), 이름, Code(읽기 전용), 설명, Scope(등록이 있으면 잠김), 사용/사용 중지, 담당자(Knox ID: 검색 없이 Knox ID를 입력해 Enter로 여러 명을 넣는 태그 입력칸, 입력한 값 그대로 저장), 삭제(등록이 있으면 비활성) |
  | 입력 정의 | **3단 편집기**: 왼쪽 Section/Input 트리, 가운데 PM 화면 미리보기(샘플 Project 선택), 오른쪽 Input 속성 패널(타입별 속성, 쿼리와 [테스트 실행], 기본값, 선행 연결). 선행 연결 칸은 선행 System이 없으면 "선행 System이 없습니다"와 [선후행 · 연결 탭으로 →]를, 발행된 버전이 없는 선행이 있으면 그 이름을 안내한다. 필수 Input의 Link 원본이 선행에서 필수가 아니면 "원본 칸이 선행에서 필수가 아니어서, 비어 있으면 이 등록이 '입력 필요'로 남습니다"를 경고한다. 트리와 추가 대화상자는 아래 "입력 정의 트리" 참조 |
  | 선후행 · 연결 | 선행 System 목록, Input 연결 표(LINK/PREFILL, 타입 호환, 읽기 전용이며 [입력 정의에서 연결하기 →]로 이동), 이 System을 참조하는 후행 목록, [의존 그래프에서 보기] |
  | 기본 적용 · 알람 | 기본 적용 Product Type, 선행 누락 경고, [기존 진행 중 Project에 적용…](이 System만), Alarm Rule 표(Product Type, Milestone, D-N 칩, 다음 발송 예정 = 아직 보내지 않은 단계 중 가장 가까운 발송일과 그 Project/Revision·D-N) |
  | 상태 체크 | 사용 여부, 쿼리 편집기, 결과 규약, 샘플 등록으로 [테스트 실행], 최근 결과 요약 |
  | 버전 · 일괄 적용 | 버전 목록(Draft/발행/종료), 변경 요약, 일괄 적용 미리보기(현재 → 적용 후, 변화 사유, 대상 선택). 발행 직후 이 탭으로 이동 |
  | PIVOT SQL | 기준 버전·Section 선택, "입력 완료만" 옵션, 생성된 SQL과 [복사] |

- **입력 정의 트리** ([ADR-0020](adr/0020-implicit-common-section-and-list-subcat.md))
  - Sub Category Section이 없으면 Section 줄을 보이지 않는다. 트리에는 공통 Section의 Input 목록과 [+ Input 추가]만 있다.
  - 트리 아래에 [+ Item별 입력 그룹 추가]가 있다. 이것으로 Sub Category Section을 처음 추가하면, 그때부터 트리에 공통 Section(`Common`)과 각 Sub Category Section이 줄로 보이고, 줄마다 [+ Input 추가]가 있다.
  - **Item별 입력 그룹 추가** 대화상자:
    - 반복 기준(Sub Category 타입) combobox를 먼저 고른다. 이 System에 이미 있는 목록형 타입과, P System에서 Revision이 필요한 타입은 비활성으로 보여주고 이유를 함께 표시한다.
    - User Defined를 고르면 이름 칸과 Section Key 칸이 나타난다. 목록형을 고르면 이름은 타입 이름으로, Key는 타입 코드로 정해지고 칸은 나타나지 않는다.
    - combobox 아래에 "원하는 반복 기준이 없으면 기준 정보에서 추가하세요"와 S11 링크를 둔다. 저장하지 않은 변경이 있으면 이동 전에 경고한다.
  - **Input 추가** 대화상자: 라벨, 타입, Input Key 순서로 둔다. 라벨을 입력하면 Key가 자동으로 채워지고, 사용자가 고칠 수 있다(spec.md "Key 자동 생성").
  - **Key 칸 안내**: 입력한 Key를 넣어 용도를 보여준다.
    - Input Key: "SQL과 조회에서 이 Input을 가리키는 이름입니다. 발행 후에는 바꿀 수 없습니다." 아래에 예시 세 줄: 쿼리(옵션·기본값·Action) `:in_<key>`, Action 템플릿 `{{in.<key>}}`, 담당자 View `V_REG_VALUE`에서 `INPUT_KEY = '<key>'`.
    - Section Key: "담당자 View(`V_REG_VALUE`)에서 `SECTION_KEY = '<key>'`로 이 그룹의 값만 골라낼 때 씁니다. 발행 후에는 바꿀 수 없습니다."
  - 속성 패널: 발행된 Input·Section의 Key는 읽기 전용으로 보여주고 같은 안내를 붙인다. Draft에서 새로 만든 것은 Key를 고칠 수 있다.
    - Input 속성 순서: 라벨 → 타입 → Input Key → 설명 → 필수 → 값 규칙(입력값 형식 검사, 옵션 출처와 옵션, 다중 선택, Action) → 선행 연결 → 기본값 출처 → 기본값. Input 추가 대화상자와 같은 순서로 시작하고, 선행 연결(Link면 기본값이 없어진다)을 기본값보다 먼저 정한다.
    - Text의 정규식 속성 이름은 "입력값 형식 검사"이고, 아래에 안내를 붙인다: "PM이 이 칸에 입력한 값을 저장할 때 형식을 검사합니다. 맞지 않으면 저장되지 않습니다. 정규식으로 적고, 값 전체를 검사하려면 ^로 시작해 $로 끝내세요. 예: ^[A-Z]{3}-\d+$ → ABC-12 통과, abc-12 막힘. 비우면 검사하지 않습니다."
    - 플러그인 인자 칸마다 [Input 값 넣기 ▾] 메뉴를 둔다. `{{in.<key>}}`로 넣을 수 있는 Input(같은 System의 단일 값 Input 중 공통 Section의 것, 이 Checkbox가 Item Section에 있으면 같은 Section의 것도. 자기 자신은 빼고, Draft의 현재 정의 기준)을 "라벨 (key)"로 보여주고, 고르면 칸 끝에 `{{in.<key>}}`를 붙인다. 넣을 수 있는 Input이 없으면 메뉴를 비활성으로 두고 이유를 툴팁으로 보여준다. 인자 아래 안내: "고정 값을 적거나 [Input 값 넣기]로 PM이 입력한 값을 쓸 수 있습니다. 예: Text Input 'Jira 프로젝트 키'를 만들고 project_key에 {{in.jira_project_key}}를 넣습니다."
    - Dropdown·Button은 "옵션 출처" 바로 아래에 옵션 쿼리(QUERY) 또는 정적 옵션 목록(STATIC)을 둔다. 어느 쪽이든 기본값 속성보다 앞이다.
    - 기본값 속성의 이름은 "기본값 출처"(없음 / 고정 값 / 쿼리)이고, 값이 없으면 "없음"이 선택된 상태로 보인다(비우는 버튼은 없다). 아래에 안내를 붙인다: "Registration이 만들어질 때 이 칸에 미리 채울 값입니다. 고정 값은 직접 적은 값, 쿼리는 ADMIN Query 결과의 `VALUE` 컬럼입니다. PM이 바꿀 수 있고, 기본값으로 채워진 칸도 입력 완료로 인정됩니다."
  - **PM 화면 미리보기**: Input이 없는 Section은 보이지 않는다(PM 화면과 같음). Input이 하나도 없으면 PM 화면과 같은 안내를 보여준다. 정적 옵션의 Dropdown·Button은 목록을 펼쳐 골라 볼 수 있고, 고른 값은 미리보기에서만 쓰며 저장하지 않는다(Button 다중 선택도 같음). 미리보기 위에서 샘플 Project(PR System이면 Revision도)를 고르면 쿼리 옵션 Dropdown·Button과 Block·Label 후보 목록을 실제로 실행한다(쿼리 테스트 API, 미리보기의 입력값을 `:in_*`·`:item_name`으로 바인딩). 샘플 Project를 고르지 않으면 실행하지 않고 그렇게 안내한다.

### S9 의존 그래프
- 선행 → 후행 그래프, System 검색과 Scope 필터, 노드를 누르면 선행·후행 경로 강조, 오른쪽 패널(선행, 후행, 연결된 Input, [System 편집 열기]).

### S10 기본 구성
- Product Type 탭별 기본 System 표(Scope, 선행 충족 여부, 기본값 없는 필수 Input 수), System 추가·제외, [기존 진행 중 Project에 적용: 미리보기 후 적용…].

### S11 기준 정보
- 탭: Sub Category 타입(목록 쿼리, Revision 필요, 사용 중 System, 테스트. 새 타입은 목록 쿼리가 필수이고, User Defined 행은 이름만 고칠 수 있다) · Project 확장 속성 · 팀별 과제명·관련 팀 일괄 관리 · 코드(`SYSTEM_YN='Y'`는 읽기 전용).

## 공통 표시 규칙

| 대상 | 표시 |
|---|---|
| Registration Status 배지 | 옅은 배경 + 점 + 상태명. 입력 완료(파랑) · 입력 필요(주황) · 지원 종료(회색) · 비활성(연회색, 취소선) · 미완료 종료(황색) · 빈 칸 `+ 추가`(점선, 버튼만) · 추가 전(연회색, 선행 배지 등 버튼이 없는 곳) · 추가 필요 `D-N`(주황 테두리) · 기한 지남 `D+N`(적색 테두리) |
| 값 출처 배지 | Link "○○에서 연결 · 읽기 전용"(파랑) · 기본값(보라) |
| 추천 | 점선 칩 + 추천 사유. 사유 문구(spec.md → 추천 사유 문구): "기본 System" · "`<선행 이름>`(선행시스템) 등록됨" · 알람은 S3·S4에서 "`<Milestone>`(`<날짜>`)까지 추가 필요 · N일 남음/지남", S1 작은 칩에서 "알람 `<Milestone>` `D-N`". 허브(S3)에서는 등록 표와 섞지 않고 추천 System 카드에만 둔다 |
| 히트맵 칸 | 옅은 배경 + 점 + 상태명. 오류(적색) · 경고(황색) · 입력 필요(주황) · 정상(녹색) · 지원 종료(회색) · 비활성(연회색) · 추가 전(연회색) |

색만으로 구분하지 않도록 배지와 칸에는 항상 상태명을 쓴다(허브·S1의 System 이름 칩은 입력 완료일 때 이름만 쓴다). 같은 상태는 화면이 달라도 같은 색이다. 색 값은 [design/ui-guide.md](design/ui-guide.md) 4장의 토큰을 쓴다.

### 디자인 적용 규칙 (가이드와 다르게 정한 점)

- 상태 색: 샘플의 "진행 중/등록 완료/미완료"는 우리 Registration Status가 아니다. 상태명은 그대로 두고 색만 뜻에 맞춘다. IN_PROGRESS(입력 완료)는 샘플 "진행 중" 파랑, INCOMPLETE(입력 필요)는 PM 조치 주황(샘플에 없는 색, ui-guide → 2. 디자인 방향), DONE(지원 종료)은 "지원 종료" 회색, DEACTIVATED는 "비활성" 연회색. 주황은 PM이 할 일(입력 필요 채움, 추가 필요 테두리)에만, 샘플의 황색은 경고(미완료 종료, Draft 경고)에만 쓴다.
- 히트맵 DONE은 "지원 종료"라고 쓴다(CONTEXT: 지원 기간 종료).
- 글꼴: Inter와 Noto Sans KR을 앱에 넣어 배포한다(사내망에서 외부 글꼴을 받지 않는다). 코드·ID는 기존 IBM Plex Mono를 쓴다.
- 요약 패널은 서버가 준 행으로 센 실제 수치만 쓴다. S1은 4칸, S6은 상태 수대로 6칸이다.
- 샘플에 있는 열(등록률, 마감일 등)을 새로 만들지 않는다. 표의 열과 기능(정렬, URL 상태, 스크롤 복원)은 각 화면 설명을 따른다.
- 그 밖의 화면(S3~S5, S7~S12)은 토큰(색·글꼴·크기)과 제목 글자 모양만 맞추고 배치는 바꾸지 않는다.
