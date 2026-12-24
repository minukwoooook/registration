# Project-System 등록

부서가 개발·운영하는 System들을 신규 Project에 지원하기 위해, PM이 각 System에 필요한 정보를 입력(등록)하고 ADMIN(부서원)이 그 현황과 지원 상태를 관리하는 도메인.

## Language

### 사용자

**PM**:
Project에 System을 등록하고 값을 입력하는 사람. 부서 밖 사람일 수 있으며, 포털에 로그인한 사용자라면 누구나 PM 화면을 쓸 수 있다.

**ADMIN**:
System을 개발·운영하는 우리 부서원. ADMIN 권한을 가지며, ADMIN 페이지에서 System을 정의한다. ADMIN 여부는 팀이 아니라 ADMIN 목록 View(`V_ADMIN`, 회사 DB에서는 회사 role `SYSTEM_ADMIN`인 사용자)에 사용자 ID가 있는지로 판별한다.

**ADMIN 페이지**:
ADMIN만 접근할 수 있는 System 관리 화면(System 목록·편집, 의존 그래프, 기본 구성, 기준 정보).

### Project 구분

**Project**:
부서 System들이 지원하는 개발 과제. 전사 Project에서 가져오거나 자체적으로 추가한다.
_Avoid_: 과제(공통명으로만 사용), Program

**Revision**:
Project 안의 개발 차수(EVT0, EVT1 …). Project 안에서만 의미가 있으며 [Project, Revision]이 전체 구분 단위다.
_Avoid_: Version, Phase

**PRA Date**:
Project마다 하나인 일정으로, 지원 기간의 기본 종료일이 된다. 전사 Project의 값을 기본으로 보여주고 우리 쪽에서 고칠 수 있다. 전사 Milestone 알람 규칙과는 무관하다.
_Avoid_: MTO(P9n에서 폐지된 Revision별 일정)

**Milestone**:
전사 DB에서 [Project, Revision] 단위로 조회하는 개발 일정 지점(ML1, ML2 …). 체계는 Product Type마다 다르다.

**Product Type**:
Project의 제품 분류(SoC, Sensor, LSI, Custom …). 확장될 수 있다.

**Related Team (관련 팀)**:
Project에 관여하는 조직도상의 팀. "내 팀" 필터의 기준이 된다. ADMIN이 지정하며, 지정하기 전에는 비어 있다(Project 생성자의 팀이 자동으로 들어가지 않는다).

**Project NickName**:
모든 팀이 같이 쓰는 Project의 공통 이름(`PROJECT.PROJECT_NAME`). 전사 값을 가져오더라도 사용자가 정한다. 팀별 과제명이 없으면 이 이름을 쓴다.

**Team Alias (팀별 과제명)**:
특정 팀이 Project를 부르는 이름. 없으면 Project NickName을 쓴다.
_Avoid_: 별명

### System 정의

**System**:
부서원이 개발해 Project에 지원하는 시스템. 어떤 Input을 받을지 정의한다.
_Avoid_: 서비스, Service, Tool

**System Owner (System 담당자)**:
System을 책임지는 부서원. 한 System에 여러 명이 있을 수 있다. Knox ID(= 포털 사용자 ID)로 저장한다.
_Avoid_: ADMIN(ADMIN은 부서원 전체를 가리키고, System Owner는 특정 System의 책임자다)

**System Group**:
System을 묶어 보기 위한 이름. 한 System은 그룹 하나에 속하거나, 아직 정하지 않았으면 미분류다. 목록과 현황 화면의 필터에만 쓰이며, 등록·상태·추천 규칙에는 영향이 없다.
_Avoid_: Category, 분류(Sub Category와 혼동된다)

**Scope**:
System을 추가하는 단위. P([Project]) 또는 PR([Project, Revision]) 중 하나이며 System마다 고정이다.

**Section**:
System 안에서 Input을 묶는 단위. 공통 Section이거나, Sub Category 하나에 연결된 Section이다. 이 구분은 바뀌지 않는다. 모든 System은 공통 Section을 1개 가진다.

**Sub Category**:
Section 안의 값을 반복 입력하는 기준(Block, Label, User Defined). 단계는 한 단계뿐이다. Block·Label처럼 Item 후보를 목록 쿼리로 가져오는 타입을 **목록형**이라 하고, 목록 쿼리 없이 PM이 Item 이름을 붙이는 타입은 User Defined 하나뿐이다. Sub Category Section은 화면에서 **Item별 Input Group**이라 부르고, Sub Category(타입) 자체는 화면에서 **Item Type**이라 부른다(S8 대화상자·속성 패널, S11 탭, 저장 거부 사유). DB·API·문서의 용어는 Sub Category 그대로다.
_Avoid_: 입력 그룹(P9zg 이전 화면 이름), 반복 기준(P9zg 이전 대화상자 칸 이름), 화면에서 "Sub Category"라고 쓰는 것

**Input Group**:
공통 Section의 Input을 화면에서 이름 붙은 구역으로 묶는 것(예: Regression, Environment). 값은 한 번만 입력하며, 표시에만 쓰이고 등록·상태·연결·바인드 규칙에는 영향이 없다. Input마다 0~1개에 속하고, 속하지 않은 Input은 `Common` 구역에 보인다. Item마다 반복하는 Item별 Input Group(Sub Category Section)과 다르다.
_Avoid_: 구분, 입력 그룹, System Group과 혼동

**Item**:
Sub Category Section에서 PM이 고르거나(Block/Label) 직접 이름 붙인(User Defined) 개별 항목. Input 값은 Item마다 입력한다.

**Input**:
System이 등록 시 받는 정보 한 가지(Jira Project Key, File Path 등). Input Key로 식별하며, 타입과 소속 Section은 바뀌지 않는다.
_Avoid_: 필드, 항목(Item과 혼동)

**System Version**:
System의 Section·Input 정의를 담은 불변 스냅샷. 각 Registration은 하나의 System Version을 따른다.
_Avoid_: Revision(Project Revision과 혼동)

**Default System**:
특정 Product Type의 Project나 Revision이 생기면 자동으로 등록되는 System.

**Predecessor / Successor (선행 / 후행)**:
어떤 System을 등록하기 전에 먼저 등록되어 있어야 하는 System과, 그 System에 의존하는 System의 관계.
PR System이 P System의 선행이면 등록 안내만 한다(Revision마다 선행이 있어야 한다). 이 관계에서는 Input을 연결하지 않는다.

**Link / Prefill**:
후행 Input이 선행 Input의 값을 재사용하는 두 방식이다. Link는 선행 값을 항상 따라가는 읽기 전용 방식이고, Prefill은 후행 값이 비어 있을 때만 선행 값을 복사하고, 그 뒤로는 따로 수정할 수 있는 방식이다.

**Default Value (기본값)**:
ADMIN이 Input에 지정한 초기값. 고정 값 목록이거나 쿼리 결과이며, 지정하지 않을 수도 있다.

**ADMIN Query**:
ADMIN 페이지에서 부서원이 입력하는 조회 쿼리. 옵션 목록, Sub Category 목록, 기본값, Action, Health Check에 쓰인다.

**옵션 API (Option API)**:
Dropdown·Button의 선택 목록을 Backend 코드에 미리 등록된 외부 조회(예: Jira Project 목록, Jira Issue Type 목록)로 가져오는 옵션 출처. ADMIN은 등록된 것 중에서 고르고 인자만 적으며, 주소나 인증 정보는 적지 않는다. 화면에서는 "API로 가져오기"라고 부른다.
_Avoid_: 플러그인(Checkbox Action에만 쓰는 말), 외부 API(외부 조회 API와 혼동된다)

**Action**:
Checkbox Input을 체크할 때 실행하는 검증 동작(예: Jira에서 Admin 권한 확인). 결과는 OK 또는 FAIL이다.

**Sync Query**:
System 담당자가 S8에 등록하는 쓰기 문장 목록(INSERT·UPDATE·MERGE·DELETE). Registration이 등록 완료가 되거나 등록 완료 상태에서 값이 바뀌면 Backend가 커밋 뒤에 실행해 그 System의 운영 테이블에 반영한다. 조회 쿼리인 ADMIN Query와 달리 쓰기를 하며, System Version에 속하지 않는다.
_Avoid_: Action(Checkbox 검증과 혼동), Hook, 반영 쿼리, 연동 쿼리

### 등록과 운영

**Registration**:
특정 System을 특정 Project(Scope가 PR이면 Project와 Revision)에 지원하기로 하고 필요한 Input 값을 담은 단위.
PM 화면에서는 Registration을 만드는 일을 **System 추가**, Input 값을 채우는 일을 **정보 입력**이라 부르고, Registration이 없는 곳은 "추가 전"으로 표시한다(빈 칸에 `+ 추가` 버튼이 있으면 버튼만 둔다). 화면에서 Registration 한 건은 그 System 이름(S12에서는 Project)으로 부르고, 건수는 "건"으로 센다. 화면 문구의 "등록"은 IN_PROGRESS 표시명 "등록 완료"에만 쓴다. 문서 본문의 "등록된", "미등록"은 Registration이 있다/없다는 뜻이다. [ADR-0032](docs/adr/0032-pm-wording-add-and-registered.md)
PM 화면(영어)에서는 System 추가 "Add System", 정보 입력 "Enter details", 추가 전 "Not added", 추가 필요 "Needs adding", 남은 일 "To-do", Scope P "Per Project", Scope PR "Per Revision", 기한 "D-N"(남음)·"D+N"(지남)·"D-day"(오늘)이다. 건수는 단위 없이 명사 복수형으로 센다. [ADR-0040](docs/adr/0040-pm-screens-in-english.md)
_Avoid_: 신청, Subscription, 화면에서 Registration을 만드는 일이나 Registration 한 건을 "등록"이라 부르는 것

**Registration Status**:
Registration의 상태. INCOMPLETE(필수 입력 누락), IN_PROGRESS(지원 중), DONE(지원 기간 종료), DEACTIVATED(수동 비활성) 중 하나다. 화면 표시명은 INCOMPLETE "입력 필요", IN_PROGRESS "등록 완료", DONE "지원 종료", DEACTIVATED "비활성"이다. PM 화면(영어, [ADR-0040](docs/adr/0040-pm-screens-in-english.md))에서는 INCOMPLETE "Needs input", IN_PROGRESS "Registered", DONE "Support ended", DEACTIVATED "Deactivated", 미완료 종료 "Ended incomplete"다.
_Avoid_: Submit, Active, IN_PROGRESS를 "입력 완료"로 표시하는 것(Item 카드의 "입력 완료"는 Item 단위라 따로 쓴다), Done을 "준비 완료"의 뜻으로 쓰는 것, IN_PROGRESS를 "지원 중"·DONE을 "완료"로 표시하는 것

**Support Period (지원 기간)**:
Registration의 지원 시작일과 종료일. 종료일이 비어 있으면 Project의 PRA Date가 기본 종료일이다.

**Health Check (상태 체크)**:
System Owner가 등록한 쿼리로, IN_PROGRESS인 Registration이 실제로 정상 지원되고 있는지 판정하는 것.

**Recommendation (추천)**:
아직 등록되지 않았지만 등록이 필요해 보이는 System. 대상은 기본 System 미등록, 알람 도래, 등록된 후행의 선행 누락이다.
_Avoid_: 제안, 권장, 영어 화면의 "Suggested"

**System 사용 중지**:
System이 신규 Registration을 더 받지 않는 상태. 기존 Registration은 영향을 받지 않는다.
_Avoid_: 삭제, 비활성(Registration의 DEACTIVATED와 혼동)

**API Client (API 클라이언트)**:
외부 조회 API(`/api/v1/ext/*`)를 부르는 쪽. 부서 시스템(`SYSTEM`)이나 개인(`USER`, Knox ID)이며, ADMIN이 "API Token 관리" 화면에서 API Token을 발급할 때 함께 만든다. 화면에서는 "주체"라고 부른다. 공유 키로 부르는 호출은 `LEGACY` 클라이언트 하나로 기록한다.
_Avoid_: System(Registry의 System과 혼동), 사용자(PM·ADMIN과 혼동)

**API Token**:
API Client에 발급한 외부 조회 API 인증 값. 클라이언트 하나에 여러 개일 수 있고(재발급), 만료일은 선택이며, 폐기하면 되돌릴 수 없다. ADMIN은 "API Token 관리"에서 원문을 다시 볼 수 있다([보기], 본 기록이 남는다). 다른 System도 자기 REST API에서 이 토큰을 받아, 검증용 View(`V_EXT_TOKEN_CHECK`)로 해시를 찾아 확인할 수 있다.
_Avoid_: API 키(공유 키 `EXTERNAL_API_TOKEN`을 가리킬 때만 쓴다)

**Alarm Rule**:
"이 System은 이 Product Type의 이 Milestone보다 N일 전에 등록되어야 한다"는 알림 규칙.
