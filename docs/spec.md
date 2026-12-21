# 기능 명세

용어는 [CONTEXT.md](../CONTEXT.md)를 따른다.

## 목차

이 문서는 크다. 전부 읽지 말고, 아래에서 일에 맞는 절을 찾아 그 절만 읽는다(절 이름으로 검색하면 된다). 다른 문서와 코드 주석은 "spec.md → 절 이름"으로 이 절들을 가리킨다.

| 절 | 언제 읽는가 |
|---|---|
| [사용자와 권한](#사용자와-권한) | PM/ADMIN 구분, 접근 제한, 팀 필터를 건드릴 때 |
| [1. 시스템 관리 (ADMIN) 페이지](#1-시스템-관리-admin-페이지) | System 정의·버전·입력 정의 편집, 기본 구성, 기준 정보(ADMIN 화면의 기능) |
| [2. Project System 현황 페이지](#2-project-system-현황-페이지) | S1 목록·요약·필터의 기능 |
| [3. Project 허브 (Project와 Revision 추가)](#3-project-허브-project와-revision-추가) | Project·Revision 생성·편집·삭제, 전사 Project 동기화, 남은 일 패널(입력 필요·추가 필요) |
| [4. System 추가·입력 페이지](#4-system-추가입력-페이지) | Registration 생성(선행 확인, 순차 등록), 입력 폼, 값 불러오기, 변경 이력 |
| [4-1. System 기준 화면](#4-1-system-기준-화면) | 한 System을 추가한 Project 목록과 값 비교 |
| [5. 시스템 현황 (Health Check) 페이지](#5-시스템-현황-health-check-페이지) | 상태 체크 실행·판정·히트맵 |
| [6. Milestone 알람](#6-milestone-알람) | 알람 규칙, 발송, 중복 방지 |
| [비즈니스 규칙](#비즈니스-규칙) | 아래 절들. 화면과 무관하게 적용되는 판정 규칙 |

비즈니스 규칙 절:

| 절 | 언제 읽는가 |
|---|---|
| [Registration Status](#registration-status) | 상태 판정, 입력 필요 개수, 상태 재계산 트리거 ([ADR-0009](adr/0009-stored-status-single-engine.md)) |
| [선행 Input 연결 (Link / Prefill)](#선행-input-연결-link--prefill) | 선행 값 연결, 동기화, 막힌 Link ([ADR-0010](adr/0010-materialize-link-values.md)) |
| [PR 선행 → P 후행](#pr-선행--p-후행) | Revision별 System이 Project 공통 System의 선행일 때의 판정과 안내 ([ADR-0029](adr/0029-pr-predecessor-of-p-guidance-only.md)) |
| [값의 출처와 기본값](#값의-출처와-기본값) | 기본값 채우기, 값 출처 배지 ([ADR-0012](adr/0012-default-value-counts-as-filled.md)) |
| [Registration 생성 경로 (`ORIGIN`)](#registration-생성-경로-origin) | Registration이 만들어지는 경로와 ORIGIN 값 |
| [등록 완료 알림](#등록-완료-알림) | 처음 등록 완료가 될 때 보내는 메일의 대상과 수신자 |
| [Sync Query](#sync-query) | 등록 완료·변경을 System 운영 테이블에 쓰는 쿼리의 정의, 트리거, 실행, 재시도, 실패 메일 ([ADR-0033](adr/0033-sync-query-writes-to-system-db.md)) |
| [추천 (Recommendation)](#추천-recommendation) | 기본 System·선행·알람 추천과 사유 문구 |
| [ADMIN Query 바인드 변수](#admin-query-바인드-변수) | ADMIN이 쓰는 SQL의 바인드, 실행 제한 ([ADR-0005](adr/0005-admin-query-execution-policy.md)) |
| [옵션 API](#옵션-api) | Dropdown·Button 목록을 등록된 외부 조회(Jira 등)로 가져오기, 인자, Jira 연결 ([ADR-0042](adr/0042-predefined-option-apis.md)) |
| [저장과 동시 편집](#저장과-동시-편집) | 값 저장 방식, 마지막 저장 우선 ([ADR-0017](adr/0017-changed-fields-last-write-wins.md)) |
| [결과 규약](#결과-규약) | 쿼리 결과 컬럼 규약(옵션, 기본값, Action, Health Check, Sync) |

## 사용자와 권한

- 사용자는 포털 SSO에서 전달받은 ID로 식별한다. 소속 팀(조직도 기준, 1인 1팀)은 인사 테이블에서 조회한다.
- 사용자는 **PM**과 **ADMIN** 두 종류다. ADMIN은 ADMIN 목록 View `V_ADMIN`에 사용자 ID가 있는 사람이고(회사 DB에서는 회사 role `SYSTEM_ADMIN`인 사용자, `db/company/006_admin_view.sql`), 나머지는 PM이다. 팀과는 무관하다.
  - **PM**: ADMIN 페이지를 뺀 모든 화면과 기능(Project System 현황, Project 허브, System 추가·입력, System 기준 화면, 시스템 현황, 비활성화·해제, 지원 기간 수정)을 쓸 수 있다.
  - **ADMIN**: PM의 기능에 더해 ADMIN 페이지(System 정의, 의존 그래프, 기본 구성, 기준 정보)를 쓸 수 있다.
- 같은 권한 안에서는 세밀하게 제한하지 않는다. ADMIN이면 누구나 모든 System을 정의·수정하고, 로그인한 사용자면 누구나 Registration 값을 입력·수정한다. 대신 추적이 필요한 변경은 이력으로 남긴다. [ADR-0016](adr/0016-open-edit-with-history.md)
  - 예외: Project의 **Related Team과 Team Alias**는 ADMIN만 편집한다(허브와 기준 정보 모두). Related Team이 "내 팀" 필터의 기준이라, 팀과 Project의 매핑을 부서가 관리하기 위해서다. PM은 값을 볼 수만 있다.

## 1. 시스템 관리 (ADMIN) 페이지

- System 정의 항목: System Group, System Code(변하지 않음), 이름, 설명, Scope(P/PR), System Owner(여러 명), Health Check 쿼리(선택), Sync Query(선택, 비즈니스 규칙 「Sync Query」)
  - System Owner는 Knox ID로 적는다. 사용자 검색 없이 입력한 값을 앞뒤 공백을 지우고 중복 없이 그대로 저장하며, `V_HR_USER`에 있는지 검사하지 않는다. Knox ID는 포털 사용자 ID(`V_HR_USER.USER_ID`)와 같으므로 이름 표시, 알람·상태 체크 메일 주소, "내 담당" 판정은 이 값으로 HR에서 찾는다. HR에 없는 ID는 화면에 ID 그대로 보이고 메일은 가지 않는다. [ADR-0024](adr/0024-owner-knox-id-free-input.md)
  - 새 System을 만들 때 기본 정보(System Group, 이름, System Code, Scope, 설명, System Owner)를 한 번에 입력한다. System Group·이름·Scope는 필수(System Code는 이름에서 자동으로 채워진다), 설명과 System Owner는 선택이다. 사용 여부는 새 System이면 항상 사용이다.
  - System Group은 이미 쓰이는 그룹 중에서 고르거나 새 이름을 입력한다. 별도로 그룹을 만드는 단계는 없다. 그룹 목록은 System들에 저장된 그룹 이름을 중복 없이 모은 것이므로, 마지막 System이 그룹을 바꾸면 그 그룹은 목록에서 사라진다. 이름은 앞뒤 공백을 지우고 저장하며, 대소문자는 입력한 그대로 둔다. 대소문자만 다른 이름(`Infra`, `infra`)은 서로 다른 그룹이다. 그래서 입력할 때 대소문자를 무시하고 기존 그룹을 먼저 보여 주어 고르게 하고, 대소문자만 다른 새 이름으로 저장하려 하면 경고한다(막지는 않는다). 이름은 UTF-8 100바이트(한글 약 33자) 이내이고, `__NONE__`은 미분류 필터용 예약값이라 쓸 수 없다.
  - 새 System을 만들 때는 그룹이 필수다. 그룹 도입 전에 만든 System은 비어 있을 수 있고 화면에는 "미분류"로 표시한다. 도입 직후 기존 System의 그룹은 ADMIN이 DB에서 직접 채운다. 화면에는 여러 System의 그룹을 한 번에 지정하는 기능을 두지 않는다. 기본 정보에서 그룹을 바꿀 수 있고 바로 저장된다. 한 번 정한 그룹은 비울 수 없다. 미분류 System은 그룹을 정하지 않아도 다른 기본 정보를 저장할 수 있다. 그룹 이름을 바꾸려면 그 그룹의 System마다 바꾼다.
  - System Code는 영문 대문자로 시작하는 대문자·숫자·밑줄 30자 이내다. 담당자가 View에서 `SYSTEM_CODE = '<code>'`로 이 System을 고를 때 쓰므로, 이름이 바뀌어도 그대로다. 이름을 입력하면 자동으로 채워진다(아래 'Key 자동 생성').
  - Scope는 Registration이 1건이라도 있으면 바꿀 수 없다. Registration이 없어도, 바꾼 Scope에서 최신 발행 버전이나 Draft가 규칙을 어기면(P System의 Block/Label Section, `:revision` 쿼리, PR→P 선후행) 위반 목록과 함께 막는다.
  - System은 Registration이 없을 때만 삭제할 수 있다. 다른 System이 이 System을 선행으로 지정했거나 Input 연결의 원본으로 쓰고 있으면 참조 목록과 함께 막는다. 이 System에만 속한 것(자신의 선행 지정, 기본 구성, Alarm Rule, 버전)은 함께 지운다.
  - **사용 중지**(`USE_YN='N'`)는 신규 등록만 막는다. 기존 Registration은 그대로 유지하고, 사용 중지된 System은 추천과 알람 대상에서 빠진다.
  - 기본 정보, Owner, Health Check 쿼리, Sync Query는 버전 관리 대상이 아니므로 바로 저장된다.
- Section을 정의한다. [ADR-0020](adr/0020-implicit-common-section-and-list-subcat.md)
  - System을 만들면 **공통 Section 1개**(Key `common`, 이름 `Common`)가 자동으로 생긴다. 공통 Section은 모든 System에 항상 1개 있고, 삭제할 수 없다. Input이 없어도 된다. 이름은 `Common`으로 고정이다(P9zg). 화면에 이름 칸이 없고, API로 다른 이름을 보내도 `Common`으로 저장한다.
  - Input을 Item마다 받으려면 Sub Category Section을 추가한다. Sub Category 단계는 한 단계뿐이다.
    - **목록형 Sub Category**(Block, Label처럼 목록 쿼리가 있는 타입)의 Section은 System마다 타입별로 **1개**만 둘 수 있다. 이름은 Sub Category 타입 이름으로 정해지고, 나중에 바꿀 수 있다. Section Key는 타입 코드를 소문자로 바꾼 값이다(`block`).
    - **User Defined** Section은 여러 개 둘 수 있다. 추가할 때 이름을 입력한다.
      - **Item 입력 안내**(P9zq, 모두 선택): Item 명칭(`ITEM_LABEL`, UTF-8 100바이트), 입력 안내(`ITEM_DESC`, 1,000바이트, 여러 줄), 이름 입력 예시(`ITEM_PLACEHOLDER`, 200바이트). PM 입력 폼의 Item 추가 영역에 쓴다(아래 '입력 폼'). 앞뒤 공백은 잘라 내고 빈 값은 없음으로 저장한다(Section 이름은 앞뒤 공백을 오류로 막는 것과 다르다. 안내는 여러 줄 글이라 잘라 내는 쪽이 자연스럽다). 바이트를 넘으면 저장을 막는다. 목록형 Section에는 둘 수 없다. System Version에 속하고, 라벨·설명처럼 발행 버전에서 바로 고칠 수 있다(아래 '버전 관리').
    - 한 System이 Block Section과 Label Section을 함께 가질 수 있다.
    - Sub Category Section(Item별 Input Group)의 이름은 `Common`(대소문자 무시)일 수 없다. `Common` 구역과 구별되지 않기 때문이다(P9zg, 아래 'Input Group'의 이름 규칙).
  - Section의 Sub Category 타입(공통 포함)은 바꿀 수 없다. 바꾸려면 새 Section으로 만든다.
  - Revision이 필요한 Sub Category(Block, Label)는 P System에서 쓸 수 없다(추가 화면에서도 고를 수 없다). User Defined는 P와 PR 모두에서 쓸 수 있다.
  - 공통 Section의 `MIN_ITEMS`는 0이다. Sub Category Section마다 `MIN_ITEMS`(기본값 1)를 둔다.
  - Input이 없는 Section은 PM 입력 화면에 보이지 않고, 상태 계산에서도 빠진다.
- **Input Group**을 정의한다(P9zg, [ADR-0031](adr/0031-input-group-not-subcategory.md)). Item 반복 없이 공통 Section의 Input을 이름 붙은 구역으로 묶어 보여 준다.
  - 공통 Section의 Input에만 지정할 수 있다. Input마다 Input Group은 0~1개이고, 지정하지 않은 Input은 `Common` 구역에 보인다. Item Section(Item별 Input Group)의 Input에는 지정할 수 없다.
  - 표시 전용이다. 값 저장, 상태 계산(필수 Input 누락), 바인드(`:in_<key>`), Link/Prefill, Health Check는 Input Group을 보지 않는다.
  - 담당자 View와 외부 조회 API는 값이 화면의 어느 구역에 있는지 구역 이름으로 알려 준다(P9zzs, [ADR-0047](adr/0047-zone-name-for-owners.md)). 구역 이름은 공통 Section의 Input이면 Input Group 이름(없으면 `Common`), Item Section의 Input이면 Section 이름이고, Registration이 따르는 버전 기준이다. 열·필드는 [erd.md](erd.md#8-system-담당자-제공-view)의 `INPUT_GROUP_NAME`과 [api.md](api.md#외부-조회)의 `groups`·`inputGroupName`이다.
  - 이름: 앞뒤 공백을 지우고, UTF-8 100바이트 이내다. 같은 System 버전의 다른 구역 이름(`Common`, 다른 Input Group, Item별 Input Group의 Section 이름)과 대소문자 구분 없이 겹칠 수 없다. 화면에서 모두 같은 모양의 구역이라 이름으로만 구별되기 때문이다. Section 이름을 바꿔 기존 Input Group과 겹치게 하는 것도 막는다. 화면은 이 규칙을 입력하는 동안 바로 검사한다(Input Group 추가 대화상자, Item별 Input Group 추가 대화상자, 속성 패널의 이름 칸). [저장]까지 가지 않고 칸 아래에 오류를 보이며, 대화상자면 [추가]를 비활성으로 둔다.
  - Input Group은 그 이름을 가진 Input으로만 존재한다(별도 정의 행이 없다). Input이 없는 Input Group은 저장되지 않는다.
  - **순서**: 공통 Section의 Input 순서(`SORT_ORDER`)는 "Input Group 없는 Input 전부 → Input Group별로 연속된 묶음"이어야 한다. 그래서 `Common` 구역은 항상 맨 위이고, Input Group 순서는 그 묶음의 위치이며, 같은 Input Group의 Input은 떨어지지 않는다. 구역 없이 `SORT_ORDER`대로 나열하는 화면(등록 완료 메일, 값 비교, 불러오기 미리보기)도 S5와 같은 순서가 된다. 이 규칙은 Draft 저장·발행뿐 아니라 새 버전 없이 순서를 바꾸는 표시 수정(아래 '버전 관리')에도 적용한다.
  - Input이 하나도 없는 System도 발행할 수 있다. 이런 System은 등록 자체가 의미다(담당자는 `V_REG_SUMMARY`로 등록 여부를 보고 지원한다). 누락 수가 늘 0이므로 생성하면 바로 IN_PROGRESS다.
- Input을 정의한다.
  - 공통 속성: Input Key, 라벨, 설명, 필수 여부, 순서, Input Group(공통 Section의 Input만, 위 'Input Group')
  - Input Key는 영문 소문자로 시작하는 소문자·숫자·밑줄 30자 이내다(`:in_<key>` 바인드와 `{{in.<key>}}` 템플릿에 그대로 쓰이므로). System 안에서 Input Key는 Section이 달라도 겹칠 수 없다. Section Key도 같은 형식을 따른다. Section Key는 바인드에 쓰이지 않지만 담당자 View의 `SECTION_KEY`로 조회할 때 쓰인다.
- **Key 자동 생성**: Input의 라벨과 User Defined Section의 이름을 입력하면 Key가 자동으로 채워진다. 사용자는 Key를 고칠 수 있다.
  - 만드는 규칙: 소문자로 바꾸고, 영문·숫자가 아닌 글자가 이어지면 `_` 하나로 바꾸고, 앞뒤 `_`는 지운다. 영문자로 시작하지 않으면 앞에 `in_`(Input) 또는 `sec_`(Section)를 붙이고, 30자에서 자른다. System 안에서 겹치면 `_2`, `_3`…을 붙인다. 결과가 비면(라벨에 영문·숫자가 없을 때) 사용자가 직접 입력한다.
  - 사용자가 Key를 직접 고치면, 그 뒤로는 라벨·이름을 바꿔도 Key가 따라 바뀌지 않는다. Key를 모두 지우면 다시 라벨·이름을 따라 자동으로 채워진다.
  - System Code도 System 이름에서 같은 규칙으로 만든다. 다른 점은 대문자로 바꾸고, 영문자로 시작하지 않으면 `SYS_`를 붙이고, 다른 System의 Code와 겹치면 `_2`, `_3`…을 붙이는 것이다(예: "Bus Config" → `BUS_CONFIG`).
  - Draft에서 새로 만든 Input·Section의 Key는 발행 전까지 고칠 수 있다. 한 번 발행된 Key는 바꿀 수 없다.
  - 타입별 속성(아래 표)
  - 선행 Input 연결(Link 또는 Prefill). **Checkbox는 선행 연결을 받을 수 없다**(Draft 저장·발행 시 검사). P System의 연결 후보에는 PR 선행을 보이지 않는다(비즈니스 규칙 'PR 선행 → P 후행').
- Input 타입

  | 타입 | 동작 | 저장 |
  |---|---|---|
  | Text | 자유롭게 입력, 입력 검증(정규식, 선택. 저장할 때 값에 패턴이 있는지 `re.search`로 검사하므로 값 전체를 검사하려면 `^…$`로 쓴다) | 값 1행 |
  | Dropdown | 정적 목록, ADMIN Query, [옵션 API](#옵션-api)에서 단일 또는 다중 선택(펼친 목록에서 고름) | 선택값 1개당 1행 |
  | Button | 누르면 ADMIN Query나 [옵션 API](#옵션-api)를 실행해 목록을 보여주고, 단일 또는 다중 선택 | 선택값 1개당 1행 |
  | Checkbox | 체크할 때 Action을 실행하고, FAIL이면 체크를 막고 메시지를 보여줌 | `Y` + 검증 시각 |

  - **다중 선택 값의 순서**: 정적 목록 Dropdown·Button은 고른 순서와 관계없이 정적 옵션 순서(`SORT_ORDER`)대로 저장한다(사용자 입력, 값 불러오기, 기본값). 쿼리 옵션과 옵션 API Dropdown·Button은 고른 순서대로 저장한다. Link·Prefill은 원본의 순서를 그대로 복사한다. 고른 순서로 이미 저장된 값은 그 칸을 다시 저장할 때 옵션 순서로 바뀐다(사용자 결정 2026-11-11).

- **버전 관리**: 편집하면 Draft가 생기고, 발행하면 새 System Version이 된다.
  - 라벨, 설명(도움말 역할), 순서, User Defined Section의 Item 입력 안내는 새 버전 없이 **최신 발행 버전**을 직접 수정할 수 있다. Draft가 있으면 같은 수정을 Draft에도 반영한다. 옛 버전은 수정하지 않는다.
  - Input 추가·삭제, 필수 여부, 속성, 옵션, 기본값, 연결, Input Group(만들기·이름 바꾸기·삭제·Input 넣고 빼기·순서)을 바꾸는 것은 새 버전이 필요하다. Input Group은 표시 전용이지만 순서와 함께 바뀌고, 발행 버전 화면에서는 트리를 편집하지 않으므로 Draft에서만 바꾼다. 기존 Registration에 보이게 하려면 버전 일괄 적용을 한다.
  - Input 타입과 소속 Section은 바꿀 수 없다. 바꾸려면 새 Input Key로 만든다.
  - 기존 Registration은 원래 버전을 그대로 따른다. 새 Registration은 System의 **최신 발행 버전**을 따른다. [ADR-0008](adr/0008-input-definition-versioning.md)
  - 발행된 버전이 없는(Draft만 있는) System은 PM에게 보이지 않는다. System 추가 화면, 추천, 알람에서 빠지고 Default System 자동 등록에서도 건너뛴다. ADMIN 화면에는 "미발행"로 표시한다.
  - ADMIN Query는 버전에 속하지 않고 공유된다. 쿼리를 고치면 그 쿼리를 참조하는 모든 버전에 즉시 반영된다. 쿼리 편집 화면에는 참조하는 System과 버전을 보여주고, 참조 중인 쿼리는 삭제할 수 없다.
  - 옛 버전을 따르는 Registration이 0건이 되면 그 버전은 자동으로 **RETIRED**(종료)가 된다. 정의는 이력으로 남는다.
    - 검사 시점은 일괄 적용, Registration 삭제, 새 버전 발행 직후다. 그때 최신 발행 버전이 아닌 발행 버전 중 따르는 Registration이 없는 것을 모두 RETIRED로 바꾼다. 최신 발행 버전은 0건이어도 RETIRED가 되지 않는다.
- **일괄 적용**: 대상 Registration을 미리보기로 보여준다. 기본 선택은 INCOMPLETE와 IN_PROGRESS이고, 적용 후 INCOMPLETE가 되는 건수도 표시한다. 적용하면 대상의 버전을 새 버전으로 바꾸고, 새 Input에 기본값을 채우고, 상태를 다시 계산한다. 새 버전에서 빠진 Input의 값은 보존하되 View에서 `IN_VERSION_YN='N'`으로 표시한다.
  - 적용할 수 있는 버전은 **최신 발행 버전**뿐이다. 옛 버전으로 되돌리는 적용은 막는다.
  - DONE·DEACTIVATED 건도 미리보기에 보이고 고를 수 있다(기본 선택만 아님).
  - 새 값 칸은 Registration 생성과 같은 순서(Link → Prefill → 기본값)로 채운다. 이미 값이 있는 칸은 그대로 두고, Link 값은 새 버전의 연결로 다시 맞춘다. 버전이 바뀐 건의 후행에도 Link 동기화를 한다(빠진 Input이 연결 원본이었으면 후행은 연결 끊김이 된다).
  - 미리보기의 변화 사유는 기본값으로 채워질 칸, 새로 생기는 누락, 해소되는 누락이다.
- **선후행 관계**: 후행 System 화면에서 선행 System을 지정한다.
  - 여러 선행과 다단계 연결을 허용한다.
  - 순환 관계는 금지한다. PR 선행 → P 후행은 지정할 수 있지만 **등록 안내 전용**이라 Input 연결(Link/Prefill)을 할 수 없다(비즈니스 규칙 'PR 선행 → P 후행'). Scope를 바꿔 PR 선행 → P 후행 Input 연결이 생기면 막는다.
  - Input 연결은 선행 목록에 있는 System만 가리킬 수 있다. 이 System의 최신 발행 버전이나 Draft에 어떤 선행을 가리키는 연결이 있으면, 그 선행은 목록에서 뺄 수 없다.
  - 선행 System 화면에는 "이 Input을 참조하는 후행 System"을 표시한다. 참조되는 Input을 바꾸거나 삭제하려 하면 경고한다.
  - **연결을 깨는 다중 선택 여부 변경은 막는다**: 다른 System의 최신 발행 버전이 Link·Prefill 원본으로 쓰는 Input의 다중 선택 여부를 바꿔 [타입 호환](#선행-input-연결-link--prefill)이 깨지면 Draft 저장과 발행을 막고, 걸리는 후행 Input을 알려 준다(Dropdown·Button, P9zzi). 후행의 Draft에만 있는 연결은 보지 않는다(그 Draft는 저장할 때 타입 호환 검사에 걸린다). 연결이 없는 Input은 바꿀 수 있고, 다중에서 단일로 바꾸면 이미 저장된 여러 값은 남아 그 칸을 다시 저장할 때 막힌다.
  - **필수 Link가 필수 아닌 원본을 가리키면 경고한다**(막지 않음). 원본 칸이 비어도 선행은 IN_PROGRESS가 될 수 있어, 후행이 계속 INCOMPLETE로 남을 수 있기 때문이다. Draft 조회와 발행 응답의 경고로 돌려주고, 변경 요약·발행 확인과 그 Input의 속성 패널에 보여준다. 원본의 필수 여부는 연결 원본과 같이 선행의 최신 발행 버전 기준이다. Prefill과 필수가 아닌 Link는 대상이 아니다.
  - 전체 의존 그래프 화면을 제공한다(1차 범위에 포함).
- **Default System**: System 화면에서 "기본 적용 Product Type"을 체크한다. Product Type별 목록 탭도 따로 둔다. 선행 System이 기본 목록에 없으면 경고한다.
- **Alarm Rule**: System, Product Type, Milestone, 사전 알림 일수 목록(예: 30, 14, 7)으로 구성한다.
- **조회 SQL 복사**(S8 조회 SQL 탭): 해당 System의 가로형 조회 SQL(PIVOT SQL)과 값 목록 SQL을 만들어 준다. [ADR-0015](adr/0015-long-format-owner-views.md)
  - 기준 버전(기본: 최신 발행 버전)과 Section(기본: 공통)을 고르면, 그 버전·Section의 Input이 열이 된다. 행은 Registration마다 1행이고, Sub Category Section이면 `ITEM_NAME` 열이 붙고 Item마다 1행이다. 값이 하나도 없는 Registration도 빈 행으로 나온다. 앞쪽 고정 열은 `PROJECT_CODE`, `PROJECT_ID`, `REVISION_NAME`(PR System만)이다. Project Code는 여러 Project가 같이 쓸 수 있으므로 Registration은 `PROJECT_ID`로 묶는다([ADR-0044](adr/0044-project-code-not-unique.md)).
  - 다중 값은 `VALUE_SEQ` 순서로 `, `로 잇는다(4000바이트를 넘으면 잘림).
  - "등록 완료만"을 켜면 `STATUS = 'IN_PROGRESS'`인 Registration만 나온다.
  - 열 이름은 Input Key를 큰따옴표로 감싼 소문자 식별자다(`"jira_key"`). 고정 열(`PROJECT_CODE` 등)이나 예약어와 겹치지 않게 하기 위해서다.
  - 값 목록 SQL은 `V_REG_VALUE`에서 그 System의 값을 값 1개당 1행으로 고른다(기존 시스템과 같은 모양, P9zzf). 모든 Section을 한 SQL에 담고 기준 버전·Section 선택과 관계없다. 열은 `PROJECT_CODE`, `PROJECT_ID`, `REVISION_NAME`(PR System만), `SECTION_KEY`, `INPUT_GROUP_NAME`(화면 구역 이름, P9zzs), `ITEM_NAME`, `INPUT_KEY`, `VALUE_SEQ`, `INPUT_DATA`(`VALUE_TEXT`의 별칭)이고 `INPUT_GROUP_NAME`을 뺀 이 순서로 정렬한다. 다중 값은 `VALUE_SEQ`마다 1행이다. 값이 없는 Registration은 빈 행으로 나온다. Registration이 따르는 버전에 있는 Input만 나온다(`IN_VERSION_YN = 'Y'`. 값이 버전에서 빠진 Input에만 남은 Registration은 나오지 않는다). "등록 완료만"도 똑같이 적용된다.
- **기준 정보**: Sub Category 타입, Project 확장 속성, 팀별 과제명·관련 팀 일괄 관리, 코드를 다룬다.
  - Sub Category 타입: **User Defined**(`USER_DEFINED`, 목록 쿼리 없음)는 마이그레이션으로 제공하며, 이름만 바꿀 수 있고 삭제할 수 없다. 기준 정보 화면에서 새로 추가하는 타입은 모두 목록형이므로 목록 쿼리가 반드시 있어야 한다. Section이 쓰고 있는 타입은 삭제할 수 없다.
  - Sub Category 타입의 이름은 코드처럼 겹칠 수 없다(대소문자만 다른 이름도 같은 이름으로 본다). 입력 정의 화면은 이름만 보여주고, 목록형 Section의 이름도 타입 이름에서 오기 때문이다. 추가와 이름 변경 모두에 적용한다.
  - 프로그램 로직이 의존하는 코드 그룹(`CODE.SYSTEM_YN='Y'`: 상태값, Input 타입 등)은 화면에서 **읽기 전용**이다. 이 코드는 마이그레이션 SQL로만 바꾼다.
  - 팀별 과제명과 관련 팀은 ADMIN이 기준 정보 화면(여러 Project 일괄)에서 편집한다. 허브(S3)에는 보이지 않는다.

## 2. Project System 현황 페이지

- 화면 이름(메뉴·제목)은 **Project System 현황**이고 화면에는 "Project Systems"로 쓴다(PM 화면은 영어, [ADR-0040](adr/0040-pm-screens-in-english.md)). 제목 아래에 사용법을 한 줄로 안내한다: "Find a Project, then add the Systems it needs or enter their details."(System 기준 보기는 "Find a System, enter its details per Project and Revision, or add it to a Project.") 순서나 완료를 정하지 않는다(PM이 여럿이고 각자 필요한 System만 등록할 수 있다). [ADR-0038](adr/0038-s1-row-remaining-work.md)

- **남은 일**(두 보기 공통): 한 Project에 남은 입력 필요와 추가 필요다. 허브의 남은 일 패널과 같은 집합이다(3장 '남은 일 패널').
  - 입력 필요는 INCOMPLETE Registration마다 한 건이다(기한이 없어도 넣는다). 누르면 입력 화면으로 간다.
  - 추가 필요는 미등록 칸([System, Revision] 단위, P System은 Project 단위) 중 알람이 도래했거나(기한 지남 포함) 선행 누락(비즈니스 규칙 '추천' 3번)인 칸마다 한 건이다. 한 칸이 둘 다면 한 건이다. 기본 System이라서만 추천되는 칸은 넣지 않고 System 추가 화면의 [추천]에서만 본다. 종료된 Project에는 추천이 없으므로 추가 필요도 없다. 누르면 System과 Revision이 미리 선택된 System 추가 화면으로 간다.
  - 순서는 기한(D-값) 오름차순(기한 지남부터)이고, 기한이 없는 건은 뒤에 System 이름 순으로 둔다. 처음 2건만 보이고 [Show all to-dos]로 편다.
  - 남은 일이 없으면 "Nothing to enter or add in this range."라고 쓴다(모든 System이 추가되었다는 뜻이 아니다). 추가한 System이 하나도 없는 Project는 "No Systems added yet."라고 쓴다.
- **Project 기준 보기(기본)**: Project 1개를 1줄로 보여준다. 열은 Project, Revision, 남은 일, PRA Date, System이다. 개수 열과 정렬은 두지 않는다(수는 요약에만 있다).
  - Project 칸은 두 줄이다. 큰 글씨는 Project Code이고, 그 아래 작은 글씨는 표시명(조회자 팀의 Team Alias, 없으면 Project NickName)이다. PLM Project Name은 쓰지 않는다([ADR-0048](adr/0048-plm-code-shared-by-projects.md)). 그 아래에 Product Type과 진행 중/종료를 작게 쓴다.
  - **Project 이름**을 누르면 Project 허브로 이동한다. 행 전체를 누르는 동작과 펼침 영역은 두지 않는다. 필터, 상세 필터·현황 요약의 펼침, 스크롤 상태는 URL에 보관하고, 허브의 [Project Systems]로 돌아오면 복원한다.
  - Revision 칸은 이 Project의 Revision 이름만 나열한다(상태를 넣지 않는다). 없으면 "No Revisions added".
  - PRA Date는 `YYYY-MM-DD`(없으면 "PRA not set")이고, 지났으면 아래에 "PRA passed"를 쓴다. 열 머리의 도움말은 PRA Date가 지원 기간의 기본 종료일임을 설명한다(4장 '지원 기간').
  - System 칸에는 [View Systems]와 [+ Add System]을 둔다. [View Systems]는 오른쪽 드로어에 이 Project에 추가된 System을 Project 공통·Revision별로 묶어 상태 배지와 [Enter details]를 보여주고, 아래에 [See all on the Project page]를 둔다. System 범위가 걸려 있으면 드로어도 그 범위의 System만 보여주고 그렇다고 안내한다. [+ Add System]은 System 추가 화면을 연다.
- **System 기준 보기(전환)**: 행은 System이고 열은 System, 추가된 Project · Revision, 남은 일이다. 등록도 추가 필요도 없는 System은 행이 없다.
  - System 칸은 이름(누르면 System 기준 화면), System Group, 추가 단위("Per Project"/"Per Revision")와 [+ Add to Project]다. [+ Add to Project]는 목록의 Project 필터(검색·상태·팀)를 따르는 Project 선택 창을 연다. 고른 Project에 이 P System이 이미 추가되어 있으면 그 입력 화면으로, 아니면 이 System이 미리 선택된 System 추가 화면으로 간다.
  - 추가된 Project · Revision 칸은 Project마다 묶어 Revision(P System은 "Per Project")과 상태 배지를 보여주고, 누르면 그 입력 화면으로 간다. 처음 3개 Project만 보이고 [Show all Projects]로 편다. 미등록 칸은 이 칸에 넣지 않는다(남은 일 칸에 있다).
  - 남은 일 칸은 이 System의 남은 일을 Project마다 보여준다(규칙은 위 '남은 일').
  - System 검색은 System 이름만 대상으로 한다. System Group 필터를 적용하면 그 그룹의 System 행만 보인다.
- **필터**(데이터 패널 안, 표 바로 위)는 요약과 표를 모두 바꾼다.
  - Project 검색은 Project Code, PLM Project Name, Project NickName, 모든 Alias를 대상으로 한다. 기본 필터는 "All teams + Ongoing Projects"이고, [My team]으로 내 팀이 Related Team인 Project만 볼 수 있다. Related Team은 ADMIN이 지정하기 전에는 비어 있으므로, 처음부터 모든 Project가 보이도록 전체를 기본으로 한다.
  - `Only Projects with to-dos`(System 기준은 `Only Systems with to-dos`)을 켜면 남은 일이 없는 행을 뺀다.
  - **System 범위**(Project 기준은 [More filters]를 펼쳐 System Group › System, System 기준은 System 검색 옆의 System Group): 남은 일, 요약, 드로어 모두 그 범위의 System만 대상으로 한다. Project 기준에서는 그 범위의 System이 등록되었거나 추가 필요인 Project만 남는다. System 필터의 선택지는 고른 그룹의 System으로 좁히고, 그룹을 바꿀 때 고른 System이 그 그룹에 없으면 System 필터를 해제한다. 미분류도 고를 수 있다. 범위가 걸려 있으면 [More filters]가 "More filters (on)"으로 바뀐다.
- **현황 요약**: 목록 제목 줄의 [Summary]로 펴고 접는다(기본 접힘). 지금 표에 보이는 행으로 센다: `Project`(System 기준은 `System`) · Registered · Needs input · Needs adding. 등록 완료·입력 필요는 System 범위 안 Registration의 그 상태 수, 추가 필요는 위 추가 필요 건수다.

## 3. Project 허브 (Project와 Revision 추가)

- 신규 Project: 전사 목록에서 검색해 선택하면 값이 자동으로 채워진다. 목록에 없으면 직접 입력한다(LOCAL). [ADR-0027](adr/0027-erp-link-by-plm-code-free-project-code.md)
  - 입력 항목(순서대로)은 Product Type, PLM Project Name, PLM Project Code, Project NickName, Project Code, PRA Date(달력)이다. ERP는 6개 모두 필수다. LOCAL은 PLM Project Name과 PLM Project Code를 비워 둘 수 있다(PLM에 아직 Project가 없을 때). 나중에 PLM에 생기면 허브의 편집에서 채우고, 그 PLM Project Code가 전사에 있으면 ERP가 된다(아래 '편집'). [P9zzj](plan/P9zzj-local-optional-plm.md)
  - PRA Date는 지원 기간의 기본 종료일이다(4장 '지원 기간'). 전사 행을 고르면 그 행의 PRA로 미리 채우고 고칠 수 있다(잠그지 않는다). 전사 값이 비어 있으면 빈 달력이고 입력해야 저장된다. [ADR-0028](adr/0028-support-end-by-project-pra-date.md)
  - 전사 행을 고르면 Product Type, PLM Project Name, PLM Project Code는 전사 값으로 고정되고(그 칸의 전사 값이 비어 있으면 입력한다), Project NickName과 Project Code는 고칠 수 있다.
  - 전사 행이 이미 등록되었는지는 PLM Project Code로 판단한다. 같은 PLM Project Code는 여러 Project가 쓸 수 있다. 이미 등록된 전사 행을 고르면 그 Project들을 안내하지만 저장은 막지 않는다([ADR-0048](adr/0048-plm-code-shared-by-projects.md)). Project Code는 여러 Project가 함께 쓸 수 있고, Project Code + Project NickName 조합은 한 Project만 쓸 수 있다(둘 다 대소문자와 앞뒤 공백을 무시한다. 공백뿐인 값은 비어 있는 것과 같다). [ADR-0044](adr/0044-project-code-not-unique.md)
  - Milestone·Revision 후보·알람은 우리 Project Code로 전사 데이터를 찾는다. Project Code를 전사와 다르게 고치면 그 Project에는 전사 Milestone이 없다. 같은 Project Code의 Project는 전사 Milestone을 공유한다(임시, [README.md](README.md#미결-사항)). Related Team은 자동으로 정하지 않는다. 생성 직후에는 비어 있고, ADMIN이 매핑하면 그때부터 그 팀의 "내 팀" Project가 된다.
- 전사 Project에서 가져온 값과 전사의 현재 값이 다르면 "Differs from PLM"를 표시하고 [Compare & resync](대화상자 확인 버튼 "Update from PLM")를 제공한다. [ADR-0003](adr/0003-snapshot-erp-project.md)
- 상단에 [Project Systems]를 둔다(PM 화면은 영어, [ADR-0040](adr/0040-pm-screens-in-english.md)). 누르면 목록의 필터, 상세 필터·현황 요약의 펼침, 스크롤이 복원된다.
- 허브 맨 위에는 **남은 일 패널**이 있고, 그 아래에 **등록된 System** 표(Project 공통, Revision별)가 있다. 표에는 등록된 칸만 상태 배지로 보인다. 허브에는 추천 System 카드가 없다. 알람이 도래한 추천(추가 필요)만 남은 일 패널에 나오고, 나머지 추천은 System 추가 화면의 [추천]에서 본다.
  - 두 등록 표는 같은 모양이다. 왼쪽 열은 System Group → System 순서이고, System 칸에는 이름 아래에 설명 한 줄(길면 줄바꿈)과 기본·선행 표시를 둔다. 행은 Group 이름 순(미분류는 마지막), 그 안에서 System 이름 순이며, 같은 Group은 한 칸으로 묶는다.
  - 등록된 칸은 상태 배지와 동작 버튼이다. 비활성이 아니면 [Edit], 비활성이면 [View]이고 둘 다 입력 화면을 연다. 배지는 눌리지 않는다. [ADR-0039](adr/0039-s3-hub-actions-and-work-list.md)
  - [Find System]은 두 등록 표를 함께 거른다(System 이름, 대소문자 무시). 걸러도 Revision 삭제 확인 창의 Registration 수는 전체로 센다.
- **Project 공통 System**: 등록된 P System 표. 상태 열이 하나다. Revision이 없어도 추가할 수 있다.
- [+ Add System]은 허브에 **하나만** 둔다. PM이 System의 Scope를 몰라도 되도록, System 추가 화면은 Scope와 상관없이 전체 System을 보여준다.
- **Revision별 System**: 행은 System, 열은 Revision(열 머리에 전사 Milestone)인 매트릭스다.
  - 행은 **어느 Revision에든 등록된 PR System**만 보여준다. 나머지 System은 [+ Add System]에서 찾는다.
  - 등록되지 않은 칸은 [+ Add]이고, 누르면 System과 Revision이 미리 선택된 채로 System 추가 화면이 열린다. 그 칸이 추천이어도 여기서는 추천으로 표시하지 않는다.
- **남은 일 패널**: 이 Project에 남은 일을 현황으로 나열한다. PM이 여럿이고 각자 필요한 System만 등록할 수 있으므로 순서를 정하거나 완료를 선언하지 않는다. 한 목록에 입력 필요 줄을 먼저, 추가 필요 줄을 그다음에 둔다.
  - **입력 필요**: 이 Project의 INCOMPLETE Registration(Project 공통과 Revision별 모두)마다 한 줄이다. 사유는 `N required fields left`(S1 남은 일 카드와 같다, N이 0이면 `Needs input`)이고, [Edit]은 그 입력 화면을 연다.
  - **추가 필요**: 알람이 도래한(기한 지남 포함) 미등록 칸마다(PR System이면 Revision마다) 한 줄씩 보여준다. P System, Revision에 등록된 PR System, 어느 Revision에도 등록되지 않은 PR System의 알람 칸을 모두 센다(`commonSystems`, `revisionMatrix`, `recommendedOnly`의 `ALARM_DUE`). 알람 사유는 어느 Milestone 전에 등록해야 하는지를 날짜와 함께 문장으로 쓴다(Alarm Rule은 ADMIN이 정하므로 PM이 규칙을 몰라도 읽히도록 한다). [추가하기]는 그 System(과 Revision)이 미리 선택된 System 추가 화면을 연다.
    - 등록된 후행의 선행이 없는 칸도 한 줄씩 넣는다(`PREDECESSOR_OF_REGISTERED`, 비즈니스 규칙 '추천' 3번). 사유는 `Required by <후행 이름>`이다. 한 칸에 알람도 있으면 알람 문구 뒤에 선행 사유를 붙인 한 줄이다(두 사유가 다 보인다).
  - 집계(입력 필요 N, 추가 필요 M)는 패널 제목 줄에 둔다. 한 건이 입력 필요와 추가 필요에 중복되지 않는다(등록된 건은 입력 필요, 미등록 건은 추가 필요). 줄이 3개를 넘으면 앞의 3개만 보이고 [Show all (N)]으로 펼친다. 숨긴 줄에 기한 지남이 있으면 버튼에 ` · K overdue`를 붙인다(놓치지 않도록). 줄이 없으면 "현재 입력·추가 요청이 없습니다"를 쓴다. [ADR-0039](adr/0039-s3-hub-actions-and-work-list.md)
- **추천 사유 문구** (S1, S3, S4 공통. PM 화면은 영어다, [ADR-0040](adr/0040-pm-screens-in-english.md))
  - 기본 System: `Default System`
  - 선행 누락: `Required by <후행 이름>`(여러 후행이면 이름을 `, `로 잇는다)
  - 기한 표시: 남았으면 `D-N`, 지났으면 `D+N`, 당일이면 `D-day`.
  - 알람, 상세(S1 남은 일 카드, S3 남은 일 패널, S4 표의 상태 열): `[<Revision>: ]Add by <Milestone> (<날짜 YY-MM-DD>) · <기한>`. 예: `EVT0: Add by ML2 (26-03-15) · D+212`. 날짜는 알람 판정에 쓴 Milestone 날짜다(PR은 그 Revision, P는 가장 이른 Revision의 Milestone, '6. Milestone 알람'). Revision 이름은 S3에서 PR 대상일 때만 붙인다(S4는 화면에서 Revision을 고르므로 붙이지 않는다).
  - S1 남은 일 카드: 추가 필요는 위 상세 문장(Revision 이름은 카드 제목에 있으므로 붙이지 않는다), 알람과 선행 누락이 함께면 상세 문장 뒤에 ` · Required by <후행 이름>`을 붙인다. 입력 필요는 `N required fields left`(N이 0이면 `Needs input`)이고, 알람이 도래했으면 ` · <기한>`을 붙인다.
- Revision 이름 후보는 EVT0·EVT1(어느 Project에나 늘 보인다)과 전사 목록이다. 정규화한 이름이 같으면 한 번만 보이고, 이미 추가된 Revision은 고를 수 없다. 후보에 없으면 목록 아래의 입력칸에 직접 입력한다. 저장할 때 대문자로 바꾸고 공백을 없앤다('evt 1' → 'EVT1'). 전사 Milestone과 맞출 때는 전사 쪽 이름도 같은 방식으로 정규화한다.
- Project Code 변경은 코드와 이력만 바꾸고 SOURCE는 바꾸지 않는다. 바꾼 코드와 이 Project의 NickName 조합을 이미 다른 Project가 쓰고 있으면 막고, 그 Project로 가는 링크를 보여준다. NickName을 고칠 때도 같은 조합 검사로 막는다. System 담당자에게 따로 알리지는 않는다.
- 연결된 전사 행은 우리 PLM Project Code와 같은 PLM_CODE의 행이다(전사 Table에는 같은 PROJECT_CODE의 변형 행이 여러 개 있을 수 있고 PLM_CODE가 유일하다). 비교·재동기화는 그 행과만 한다. 같은 PLM Project Code의 Project가 여럿이면 각자 그 행과 비교한다([ADR-0048](adr/0048-plm-code-shared-by-projects.md)). PLM Project Code는 연결 키라 비교하지 않는다. 그 행이 없으면 비교하지 않고 "PLM Project Code not found in PLM"를 안내한다. [ADR-0025](adr/0025-erp-row-by-plm-code.md)
  - 전사 값과 비교·재동기화하는 필드는 PLM Project Name, Product Type, PRA Date다. PRA Date는 편집에서도 늘 고칠 수 있고 필수다(비울 수 없다). 전사 PRA가 비어 있으면 PRA Date는 비교하지 않는다. Project NickName과 Project Code는 우리 값이라 비교하지 않는다.
  - 편집: ERP Project의 Product Type, PLM Project Name, PLM Project Code는 연결된 전사 행에 값이 있으면 고칠 수 없고 [재동기화]로만 바뀐다. 전사 행을 찾지 못하면 모두 고칠 수 있다(PLM Project Code를 고쳐 다시 연결한다). LOCAL은 모두 고칠 수 있고, PLM Project Code를 전사에 있는 값으로 바꾸면 ERP가 된다(우리 값은 덮어쓰지 않고 차이는 "전사 값과 다름"으로 보인다). [ADR-0027](adr/0027-erp-link-by-plm-code-free-project-code.md)
- Revision 이름은 바꿀 수 있고 이력을 남긴다.
- Revision과 Project는 남은 Registration이 모두 요청자가 삭제할 수 있는 건(아래 '삭제' 규칙)일 때만 삭제할 수 있다. 확인을 받은 뒤 그 Registration들과 함께 지운다. 확인 창에는 함께 지워지는 Registration 수를 보여준다(상태와 상관없이 센다. Revision 삭제에는 P 등록을 넣지 않는다). 하나라도 삭제할 수 없는 건이 있으면 막는다.
- Project Status(진행/종료): PRA Date가 지나면 "Close this Project?" 배지를 보여준다. 사람은 언제든 [Mark as closed]/[Mark as ongoing]으로 바꿀 수 있다.
  - **자동 종료**(배치 `close-projects`, [ADR-0049](adr/0049-auto-close-projects.md)): 다음을 모두 만족하는 Project를 매일 종료한다. ① 진행 중이다. ② PRA Date가 있다(비어 있으면 자동 종료하지 않는다). ③ 오늘(KST) ≥ PRA Date + 30일(예: 2025-09-01 → 2025-10-01부터, 2026-01-31 → 2026-03-02부터). ④ 그 Project의 모든 Registration(Project 공통·Revision별)이 `DONE` 또는 `DEACTIVATED`다(Registration이 없으면 ①~③만 본다). ⑤ 사람이 다시 연 Project가 아니다.
  - 사람이 종료된 Project를 [Mark as ongoing]으로 다시 열면 그 Project는 자동 종료 대상에서 영구히 빠진다. 사람이 다시 종료하는 것은 언제든 된다.
  - 자동 종료의 효과는 사람이 종료한 것과 같다. 변경자는 `SYSTEM`이다.
  - 종료는 **표시·필터용**이다. Registration의 상태와 Health Check에는 영향을 주지 않으므로, 종료된 Project에 등록 완료(IN_PROGRESS)인 Registration이 남을 수 있다.
  - 종료된 Project에는 알람 메일을 보내지 않고 추천도 하지 않는다.
- Related Team과 Team Alias를 보여준다. 편집([관리])은 ADMIN만 할 수 있다(위 '사용자와 권한'의 예외).

## 4. System 추가·입력 페이지

- 메일 딥링크는 이 페이지로 연결된다.
- **System 선택**: System을 한 표에 이름순으로 보여준다. [All | Recommended] 전환(기본 All), 이름 검색, Scope 필터, System Group 필터가 표 위 한 줄에 있고 모두 표 전체에 적용된다. 표에는 System Group 열을 둔다.
  - 검색은 **System 이름**만 대상으로 한다. 이미 추가된 System은 흐리게 표시하고, 누르면 그 Registration의 입력 화면으로 간다.
  - 추천 System은 상태 열에 추천 사유를 쓴다(알람 사유는 3장 "추천 사유 문구"의 상세 문장).
  - System을 고르면 **그 행 바로 아래**에 추가 설정(추가 단위 안내, Revision별이면 Revision 선택, 미등록 선행 안내, [Enter details →])이 펼쳐진다. 선행은 [Enter details →]를 누르면 뜨는 모달에서 고른다. 필터로 고른 System이 표에서 빠지면 선택을 해제한다.
  - Scope는 화면에서 `P`/`PR` 대신 **Project 공통**/**Revision별**로 쓴다. System을 고르면 패널이 추가 단위를 안내한다("Added once for the whole Project" / "Pick the Revision to add this System to."). Project 공통 System이면 Revision 칸을 보이지 않는다.
  - Revision별 System을 고를 때 Revision이 없거나 원하는 Revision이 없으면, 고른 행 안의 [+ Add Revision]으로 그 자리에서 만든다(허브의 Revision 추가와 같은 규칙과 API). 만든 Revision이 바로 선택된다.
- **System 페이지 팝업 진입**(S5-E, [ADR-0037](adr/0037-system-page-popup-embed.md)): 각 System 페이지가 Project·System Code(PR이면 Revision 이름)로 연다. Project는 우리 Project ID, PLM Project Code, Project Code(`PROJECT_CODE`의 현재 값, 필요하면 Project NickName과 함께) 중 하나로 가리킨다. Project Code만으로 여러 Project가 찾아지면 어느 Project인지 정할 수 없다고 안내한다([ADR-0044](adr/0044-project-code-not-unique.md)). 등록되어 있으면(비활성 포함) 그 S5를, 아니면 그 System 하나의 입력 단계를 보여준다.
  - 선행 모달 없이 그 System만 추가한다. 여는 것만으로는 아무것도 저장하지 않고, [Save and add]를 눌러야 추가된다.
  - PR System의 Revision이 이 Project에 없으면 저장할 때 한 트랜잭션에서 Revision을 추가하고(허브의 Revision 추가와 같은 규칙), 그 Revision의 PR Default System을 자동 등록한 뒤 대상을 저장한다. 대상이 그 Default System이면 자동 등록된 건에 입력값을 저장한다. 하나라도 실패하면 아무것도 남지 않는다. 입력 폼 위에 "Saving adds the Revision and its Default Systems."를 알린다.
  - 없는 Project·System, PR인데 Revision 이름이 없음, 추가할 수 없는 System(발행된 버전 없음, 사용 중지)은 안내만 보여준다.
- **입력 폼**: Section별로 구성한다. Sub Category Section은 **Item마다 카드(아코디언)**로 보여주고, 카드를 접으면 값 요약과 상태를 표시한다.
  - Item 카드의 상태("N to fill" / "Done")도 아래 구역 남은 수와 같이 마지막 저장 기준 누락 목록(`missing`)에서 그 Item 몫을 센다. 입력하는 동안에는 바뀌지 않고 [Save]한 뒤에 바뀐다. 아직 저장하지 않은 새 Item, 이름을 바꾸고 아직 저장하지 않은 Item(누락 목록은 저장된 Item 이름으로 짝짓는다)과, 구역 남은 수를 숨기는 상태(비활성, S4 입력 단계, S8 미리보기)에서는 상태를 보이지 않는다. Item 수 부족 문구("Add at least N `<명칭>`")는 Item 개수를 보는 것이라 지금처럼 바로 바뀐다.
  - **User Defined Item 추가 영역**(P9zq): 명칭은 Section의 Item 명칭, 없으면 `Item`이다. 위에서부터 라벨 "`<명칭>` name", 입력 안내(있으면 항상 보임, 입력칸 밖), 이름칸(placeholder는 이름 입력 예시, 없으면 "`<명칭>` name")과 [+ Add `<명칭>`], 칸 아래 오류, 개수 줄 "At least N · N `<명칭>`", 그 아래 Item 카드다. Item이 없으면 "No `<명칭>` yet · Type a name above to add one", `MIN_ITEMS`보다 적으면 "Add at least N `<명칭>`"(`MIN_ITEMS`가 0이면 없음). 명칭은 단수·복수를 바꾸지 않고 그대로 쓴다.
    - 버튼이나 Enter로 추가한다. 한글 조합 중의 Enter는 추가하지 않는다. 앞뒤 공백을 잘라 낸 이름이 비어 있으면 [+ Add `<명칭>`]이 비활성이고, 같은 구역에 같은 이름이 있으면 칸 아래에 "That name is already added. Enter a different one."를 보이고 추가하지 않는다(같은 이름 판정은 `REG_ITEM`의 유일 키처럼 정확히 같은 문자열).
    - 추가한 카드는 펼치고 첫 Input에 포커스한다. 추가한 Item과 값은 [Save]으로 저장한다(지금과 같음).
    - Item 입력 안내는 Registration이 따르는 버전의 것을 쓴다. 옛 버전을 따르는 Registration은 일괄 적용 전까지 그 버전의 안내를 본다.
  - Input Group이 있으면 공통 Section을 구역으로 나눈다: `Common`(Input Group 없는 Input) → Input Group들(정의 순서). 그 뒤에 Item별 Input Group(Sub Category Section)이 온다. 모든 구역은 같은 모양이고, 머리에는 이름만 둔다(구역 종류를 설명하는 문구는 없다). Input이 없는 구역은 보이지 않는다. Input Group도 Item별 Input Group도 없으면 지금처럼 머리 없이 Input만 나열한다.
  - 구역 머리에 그 구역의 남은 필수 수를 보인다: 필수 Input이 없으면 표시 없음, 모두 찼으면 ✓, 남았으면 "N required left". 셈은 따로 하지 않고, 상태 계산이 돌려준 마지막 저장 기준 누락 목록(입력 폼 응답의 `missing`)을 구역별로 나눈다(Link 선행 원인 포함, Item 수 부족(`MIN_ITEMS`)은 그 Item별 Input Group 구역에 센다). 그래서 구역별 수의 합은 저장 결과 배너의 "N required fields left"와 늘 같고, 입력하는 동안에는 바뀌지 않고 [Save]한 뒤에 바뀐다. 저장 결과 배너를 보이지 않는 상태(비활성, 아직 Registration이 없는 S4 입력 단계, S8 미리보기)에서는 숫자를 숨긴다. 구역은 접지 않는다.
  - **목록에서 고르는 칸**(Dropdown, Button)
    - Dropdown은 입력한 글자로 목록을 거른다. label에 그 글자가 들어간 항목만 남는다(포함 일치, 대소문자 무시). 화면에서만 거르고 서버를 다시 부르지 않는다. 옵션 출처와 관계없이 같다.
    - 쿼리 옵션과 옵션 API의 목록은 열 때 서버에서 받는다. 받아 둔 **후보 목록**과 사용자가 **고른 값**은 따로 다룬다.
      - 요청을 보낼 때의 참조 값(`:in_*`, `{{in.*}}`)이 지금 값과 같은 응답만 목록에 반영한다. 늦게 도착한 이전 응답은 버린다.
      - 참조하는 Input 값이 바뀌면 받아 둔 목록을 버리고, 다시 열 때 새로 받는다.
      - 목록을 받지 못하면 목록을 비우고 오류만 보인다. 이전 후보는 고를 수 없다.
      - 고른 값은 참조 값이 바뀌어도 비우지 않는다. 저장할 때 서버가 확인한다(아래 '저장과 동시 편집').
  - Link 값은 "Linked from ○○ · read-only", 기본값은 "Default" 배지로 구분한다. 선행 값이 없는 Link 칸은 원인과 바로 가기를 보여준다(아래 비즈니스 규칙 '막힌 Link 안내').
  - 상단에 Project 허브로 가는 [<Project 이름> Project page]를 둔다. 어디서 들어왔든 같은 곳(허브)으로 간다.
  - [Copy from another Project], [Compare with other Projects](System 기준 화면으로 이동), [History] 버튼을 둔다.
- **선행 System 순차 등록** [ADR-0011](adr/0011-predecessor-warn-and-sequential-flow.md)
  1. 선행은 등록의 조건이 아니라, System이 정상 동작하려면 같은 Project/Revision에 있어야 하는 것이다. 그래서 사용자는 선행을 빼고 진행할 수도 있다. [Enter details →]를 누르면 **모달**이 아직 등록되지 않은 선행 System을 모두(선행의 선행까지) 체크박스로 보여주고 함께 추가할지 묻는다. 중간 선행이 이미 등록되어 있어도 그 위의 미등록 선행까지 보여준다(Z → A → B에서 A만 등록되어 있으면 Z를 묻는다). DEACTIVATED인 Registration은 등록된 것으로 본다. 발행된 버전이 없거나 사용 중지된 선행은 등록할 수 없으므로 빼고 안내한다. System 페이지 팝업 진입(위)은 모달 없이 그 System만 추가한다.
     - 요청한 System이 P이고 선행이 PR이면 그 Project의 Revision마다 판정해, 선행이 없는 Revision마다 모달 목록에 한 줄을 둔다(예: `☑ POM (EVT1)` `☑ POM (EVT2)`). Revision이 하나도 없으면 목록 대신 패널에 "POM is a per-Revision System. Add it for each Revision once Revisions exist."를 보여준다.
     - 요청한 System이 PR이면 연쇄 중간에 P가 있어도 PR 선행은 고른 Revision만 묻는다(POM(PR) → Portal(P) → Y(PR)에서 Y를 EVT2에 추가하면 POM(EVT2)만).
  2. 고른 System을 선후행 순서대로 하위 단계로 표시한다. 예: `[Z (predecessor)] → [A (predecessor)] → [B]`. PR 선행 → P 후행이면 같은 System이 Revision마다 단계가 된다: `[POM (EVT1) (predecessor)] → [POM (EVT2) (predecessor)] → [Portal]`
  3. 각 단계에서 [Save and next] / [Enter later] / [Skip this System] 중 하나를 고른다. Registration은 [Save and next]나 [Enter later]를 누를 때 만들어지고, [Skip this System]은 아무것도 만들지 않는다. 진행 순서와 현재 단계는 URL에 두어 새로고침해도 이어서 진행한다.
  4. 후행 단계에서는 선행 값이 Link나 Prefill로 채워져 있고, 선행 System의 상태 배지도 함께 보인다.
- **Sub Category Section**: 먼저 System만 추가하고(INCOMPLETE 상태), 나중에 Block을 고르거나 User Defined 항목을 추가해도 된다. 선택한 Block이 원본 목록에서 사라지면 값은 보존하고 경고를 표시한다.
  - Block·Label Item의 이름(`ITEM_NAME`, `:item_name`)은 목록 쿼리의 `VALUE`다. 비교, 값 불러오기, Link의 Item 매칭도 이 값으로 한다. `LABEL`은 화면 표시에만 쓴다.
  - 삭제한 Item을 같은 이름으로 다시 추가하면 예전 값을 그대로 복원한다. 값이 없는 칸만 기본값·Link로 채운다.
  - Block·Label Item은 그 Project(와 Revision)의 목록 쿼리 결과에서 고른다. 새로 추가하거나 다시 살리는 Item은 저장할 때 서버가 목록 쿼리를 실행해 목록에 있는지 확인하고, 없으면 저장을 막는다. 목록 쿼리가 실패해도 막는다. 이미 고른 Item이 나중에 목록에서 사라지는 것은 막지 않는다(위의 경고).
  - 입력 화면은 목록형 Section마다 목록 쿼리를 실행해 "Not in list"을 판정한다. 쿼리가 실패하면 경고하지 않는다.
- **값 불러오기**: 같은 System의 다른 Registration(다른 Project나 Revision 포함)에서 값을 불러온다.
  - Input은 Input Key로 맞춘다. 원본에서 값이 있는 칸만 가져오고, 대상에만 있는 값은 지우지 않는다. 대상 버전에 없는 Input은 건너뛴다.
  - Block과 Label은 이름이 같은 Item끼리만 매칭하고, 매칭되지 않은 건수를 알려준다. 매칭 대상은 **대상 Project(와 Revision)의 목록 쿼리 결과**와 대상에 이미 있는 Item이다. 목록에 있지만 아직 고르지 않은 Item은 함께 추가한다. User Defined는 Item을 그대로 복사한다.
  - Link Input은 불러오기에서 제외한다. Prefill Input은 현재 선행 값을 우선한다: 그 칸에 지금 선행 값이 있으면 불러오지 않고 건너뛴 칸으로 알려주며, 선행 값이 없으면 원본에서 불러온다.
  - 기존 값을 덮어쓰기 전에 확인을 받고, 저장 전 미리보기를 보여준다. 적용은 일반 저장과 같은 검증(옵션 확인, Action 재실행)을 받는다.
- **지원 기간**: 시작일과 종료일 모두 선택 입력이다.
  - 비워 두면 NULL로 저장하고, 화면에는 계산된 기본값을 표시한다.
  - 시작일은 정보용이며 상태와 Health Check에 영향을 주지 않는다. 둘 다 입력하면 시작일 ≤ 종료일이어야 한다.
  - 기본 종료일은 Scope(Project 공통, Revision별)와 상관없이 그 Project의 PRA Date다. PRA Date가 비어 있으면(P9n 이전에 만든 Project) 기본 종료일은 **없음(무기한)**이고 "PRA not set"으로 표시한다. 이 동안에는 DONE이 되지 않는다. [ADR-0028](adr/0028-support-end-by-project-pra-date.md)
- **변경 이력 탭**: 값 변경 이력과 Registration 이벤트(생성, 상태, 버전, 비활성화, 지원 기간, Item 추가·삭제)를 보여준다.
- **비활성화 / 해제**를 할 수 있다. 이미 비활성인 건을 다시 비활성화하거나, 비활성이 아닌 건을 해제할 수는 없다. 비활성인 Registration은 값, Item, 지원 기간을 고칠 수 없다(409 `RULE_VIOLATION`, "A deactivated System can't be edited"). 고치려면 먼저 해제한다. 선행이 바뀌어 일어나는 Link 값 동기화, 버전 일괄 적용, 삭제는 비활성이어도 그대로 일어난다.
- **삭제**: PM은 사용자 입력(`USER`, `COPY` 값)이 하나도 없는 Registration만, ADMIN은 언제나 삭제할 수 있다. 값, Item, 값 이력, 이벤트 이력을 함께 지운다. 이 Registration의 값을 Link로 받던 후행은 연결 끊김이 되므로, 삭제 전에 영향받는 후행 목록을 보여주고 확인을 받는다.

## 4-1. System 기준 화면

한 System의 모든 Registration을 모아 보고, 여러 Project의 값을 비교하는 화면이다.

- 상단에 System 이름, Scope, 설명, 담당자, 최신 발행 버전과 상태별 건수(등록 완료, 입력 필요, 지원 종료)를 보여준다.
- **Project 목록 탭**: 행은 이 System의 Registration 전체다. 열은 상태, 버전, 지원 기간과 **사용자가 고른 Input 열**이다. 고른 열은 브라우저에 기억한다.
  - 고를 수 있는 열은 최신 발행 버전의 공통 Section Input과, Sub Category Section마다 한 열이다. Sub Category Section 열은 그 Registration의 Item 목록으로 요약한다.
  - 필터: 상태(전체 또는 한 상태), 전체(기본)/내 팀(Project System 현황과 같이 Project 관련 팀 기준).
  - 체크박스로 등록 건을 고르고 [Compare N selected]를 누르면 값 비교 탭으로 간다.
- **값 비교 탭**: 열은 고른 Registration, 행은 Input이다. 2개 이상이어야 비교가 되고, 1개뿐이면 "Add Projects to compare"와 [+ Add to compare]를 보여준다.
  - 첫 열이 **기준**이고, 기준과 다른 칸을 강조한다. 기준 열은 칩을 클릭해서 바꿀 수 있다. [Differences only] 토글이 있다.
  - 행은 **Input Key**로 맞춘다. 라벨은 최신 버전 것을 쓰고, 그 등록 건의 버전에 없는 Input은 "Not in vN"으로 표시한다.
  - Sub Category Section은 **같은 이름의 Item끼리** 비교하고, 한쪽에만 있는 Item은 "No Items"로 표시한다.
  - 다중 값은 순서와 관계없이 같은 값들이면 같다고 본다. "Not in vN"·"No Items"는 값이 있는 칸과 다르다.
  - 값 칸을 누르면 그 등록의 입력 화면으로 간다.
- 진입 경로: Project System 현황 System 기준 보기의 System 이름, 입력 폼의 [Compare with other Projects](값 비교 탭을 그 등록을 기준으로 연다), 시스템 현황 히트맵의 열 머리.

## 5. 시스템 현황 (Health Check) 페이지

- **히트맵**: 행은 Project, 열은 System이다(이름은 가로로 쓰고 Project 열은 고정한다). 칸에는 점과 상태명을 쓴 작은 칸을 두고, 상태마다 색을 달리한다(색 값은 screens.md → 공통 표시 규칙).

  | 상태 | 조건 | 표시 |
  |---|---|---|
  | 오류 | IN_PROGRESS이고 Health Check 결과가 FAIL | 적색 |
  | 경고 | IN_PROGRESS이고 결과가 WARN | 황색 |
  | 입력 필요 | INCOMPLETE | 주황 |
  | 정상 | IN_PROGRESS이고 결과가 OK, 또는 **Health Check 쿼리가 없음**(툴팁에 "No check") | 녹색 |
  | 지원 종료 | DONE (지원 기간 종료) | 회색 |
  | 비활성 | DEACTIVATED | 연회색 |
  | 추가 전 | Registration 없음 | 연회색 |

- 칸 우선순위: `오류 > 경고 > 입력 필요 > 정상 > 지원 종료 > 비활성`. Project 단위 보기에서 PR System 칸은 그 Project의 Revision 중 가장 우선순위가 높은 상태를 표시한다.
- [By Project | By Revision] 전환을 제공한다. Revision 단위에서는 행이 Project·Revision이고, P System 칸은 Project의 첫 행에만 표시한다.
- 상단에 상태별 **건수**(오류, 경고, 입력 필요, 정상, 지원 종료, 비활성)를 보여주고, 누르면 그 상태로 필터한다.
- 필터: 진행 중(기본, Project 상태 ONGOING 기준)/전체, 전체 팀(기본)/내 팀, Project, System Group, System. System Group 필터는 열을 그 그룹의 System으로 좁히고(System 필터와 함께 쓰면 둘 다 적용), 그 그룹 System의 칸이 하나도 없는 행은 숨긴다. 상단 등록 건수도 그 그룹 System만 센다. System 필터도 같다: 열을 고른 System으로 좁히고, 고른 System의 칸(Registration)이 하나도 없는 행은 숨긴다(여럿을 고르면 하나라도 있으면 남는다). System 필터의 선택지는 그 그룹으로 좁히고, 그룹을 바꿀 때 고른 System이 그 그룹에 없으면 해제한다. 보이는 Project 중 아무도 쓰지 않는 System 열은 숨긴다.
- 칸 툴팁에는 Revision별 결과, 메시지, 연속 횟수, 마지막 체크 시각을 보여준다. 칸을 누르면 입력 화면이나 체크 이력으로, 행을 누르면 허브로, 열 머리를 누르면 System 기준 화면으로 간다. [Check now] 버튼이 있다.
- Health Check 실행 대상은 **IN_PROGRESS이면서 Health Check 쿼리가 있고 사용(`HEALTH_USE_YN='Y'`)인 System**의 Registration이다. 사용을 끄면 쿼리가 없는 것과 같이 취급한다(히트맵 "No check").
- 쿼리 규약: `STATUS`('OK'/'WARN'/'FAIL')와 `MESSAGE`를 반환한다.
  - 0행이면 OK(메시지 "No issues")다. 문제가 있을 때만 행을 돌려주는 쿼리를 쓸 수 있다.
  - 여러 행이면 가장 나쁜 상태(FAIL > WARN > OK)를 쓰고, 그 상태인 행들의 `MESSAGE`를 " / "로 잇는다.
  - `STATUS`가 OK/WARN/FAIL이 아니면 FAIL과 "Check query failed: Unknown STATUS …"다.
- 바인드 변수는 `:project_code`, `:revision`(PR System만), 공통 Section의 단일 값 Input `:in_<key>`(저장된 값)만 쓸 수 있다. Health Check는 Registration 단위라 `:item_name`과 Item Section의 `:in_*`는 쓸 수 없다(저장할 때 막는다). 참조한 칸이 비어 있으면 NULL로 실행한다.
- S8에서 [사용]으로 바꿀 때 SQL이 비어 있으면 예제 쿼리(`SELECT <STATUS_COLUMN> AS STATUS, <MESSAGE_COLUMN> AS MESSAGE FROM <YOUR_STATUS_TABLE> WHERE PROJECT = :project_code`, PR System이면 `AND REVISION = :revision` 포함)를 넣는다. 자리 표시 `<STATUS_COLUMN>`·`<MESSAGE_COLUMN>`·`<YOUR_STATUS_TABLE>` 중 하나라도 남은 쿼리는 저장과 테스트를 막는다(422 `QUERY_REJECTED`, 남은 문구마다 `TEMPLATE_PLACEHOLDER`). 그대로 두면 정기 체크마다 오류로 FAIL이 되기 때문이다.
  - 상태 테이블의 컬럼 이름과 값은 별칭과 식으로 맞춘다. 예: `CASE WHEN RESULT = 'success' THEN 'OK' ELSE 'FAIL' END AS STATUS`. STATUS 값은 대소문자를 가리지 않는다.
- 한 건 즉시 체크(히트맵·체크 이력에서 누구나)도 배치와 결과 저장·연속 횟수·메일이 같다. 대상이 아니면 실행하지 않는다.
- S8 [테스트 실행]은 판정만 보여주고 결과를 저장하지 않는다. 이 System의 등록이 아직 없어도 테스트할 수 있다.
  - 샘플은 Project(PR System이면 Revision까지)로 고르고, 필수다. 어느 System이든 등록이 1건 이상 있는 Project만 고를 수 있다.
  - `:project_code`·`:revision`은 샘플의 값이다. `:in_<key>`는 그 Project(·Revision)에 이 System의 Registration이 있으면 저장된 값으로 미리 채우고, 없으면 비운다. ADMIN이 테스트용으로 고칠 수 있고 저장하지 않는다. 빈 값은 NULL이다.
- 결과는 최신값(`HEALTH_LATEST`)과 이력(`HEALTH_HIST`, 90일)으로 저장한다.
- FAIL이 **연속 2회** 나면 System Owner에게 메일을 보낸다. 연속 횟수가 정확히 2가 되는 순간에만 보내고, 3회째부터는 보내지 않는다. OK나 WARN이 한 번이라도 나오면 연속 횟수를 0으로 되돌린다.
  - 메일: 제목 `[상태 체크 오류] <Project>/<Revision> · <System 이름>`(Project 이름은 등록 완료 메일과 같음), 본문에 메시지, 연속 횟수, 마지막 체크 시각, 입력 화면 바로가기.
- 체크 쿼리 자체의 실행 오류(타임아웃, SQL 오류)는 FAIL로 기록하고, 메시지에 "Check query failed: …"를 담는다. 단, 타임아웃으로 연결이 끊기면 그 실행 전체가 중단된다(api.md → `QUERY_REJECTED`).

## 6. Milestone 알람

- Alarm Rule의 사전 알림 일수(D-N)가 되면 메일을 보낸다.
  - PR System은 해당 Revision의 Milestone을 기준으로 한다.
  - P System은 **가장 이른 Revision의 Milestone**을 기준으로 한다. 이 Project에 추가된 Revision들의 그 Milestone 중 날짜가 가장 이른 것이다. Revision이 없으면 알람도 없다.
  - 전사 Milestone이 조회되지 않으면 보내지 않는다.
  - 매일 배치에서 남은 일수 ≤ N인 단계 중 **가장 작은 N 하나**에 대해, 아직 보내지 않았으면 보낸다. 배치가 빠졌거나 규칙을 늦게 만들어도 놓친 단계 중 가장 최근 것 하나만 보낸다.
  - Milestone이 지나면 메일은 더 보내지 않는다. 미등록이면 추천에는 계속 남기고 "D+N"(기한 지남)으로 표시한다.
- 수신자는 Project 생성자, 해당 Project에 System을 등록한 이력이 있는 사람, System Owner다. Registration이 이미 있으면 그 Registration을 만든 사람도 포함한다.
- 알람 대상은 **미등록이거나 INCOMPLETE인** System이다. Registration이 IN_PROGRESS, DONE, DEACTIVATED 중 하나가 되면 그 System의 알람을 멈춘다.
- 화면 표시: 미등록 건은 "추가 필요"(추천 → System 추가 화면)로, INCOMPLETE 건은 "입력 필요"에 남은 날짜를 덧붙여(→ 입력 화면) 보여준다. Project System 현황에서는 행의 남은 일 카드로 나온다(2장 '남은 일'). 한 건이 입력 필요와 추가 필요로 중복되지 않는다.
- 메일은 영어다([ADR-0040](adr/0040-pm-screens-in-english.md)). 제목 `[Action needed] Add <System> to <Project>/<Revision> by <Milestone> (D-<N>)`(P System은 Revision 생략), 본문은 "Please add or complete <System> for <Project>/<Revision>.", "Milestone <M>: <날짜> (D-<남은 일수>)"(당일이면 `D-day`), "Status: Not added" 또는 "Status: Needs input (<n> fields)"(1개면 `1 field`), 선행 목록 "Predecessors:", 마지막 줄 "Open: <링크>"다. 상태명은 화면과 같다.
- 메일에는 선행 System의 상태와 딥링크를 넣는다. 미등록이면 `/projects/{id}/systems/new?revision={rev}&system={sid}`(P System이면 `revision` 생략), INCOMPLETE이면 `/registrations/{regId}`다. 제목과 본문의 Project 이름은 `<Project Code> (<Project NickName>)`이다([ADR-0048](adr/0048-plm-code-shared-by-projects.md)). 팀 Alias는 메일에 쓰지 않는다.
- 같은 대상(규칙, Project, Revision, 단계)의 메일은 수신자 전원을 한 통에 담는다(→ 메일 수신자).
- `NOTI_LOG`의 UK(규칙, Project, Revision, 일수, 수신자)로 중복 발송을 막는다. P System은 Revision을 NULL로 기록해, 기준 Revision이 바뀌어도 같은 단계는 한 번만 보낸다.

## 비즈니스 규칙

- 날짜 판정(DONE, D-N, 기한 지남)은 모두 한국 시간(KST) 기준이다.

### Registration Status

판정 우선순위: `DEACTIVATED` > `DONE` > `INCOMPLETE` > `IN_PROGRESS`

| 상태 | 조건 |
|---|---|
| DEACTIVATED | 수동으로 비활성화함 (해제할 수 있음) |
| DONE | 실제 지원 종료일 < 오늘. 입력이 미완료인 채 기간이 끝나도 DONE으로 보고, "미완료 종료" 배지로 구분한다. |
| INCOMPLETE | 누락 수 > 0 |
| IN_PROGRESS | 그 외 |

- 누락 수는 Registration이 따르는 System Version을 기준으로 센다.
  - 공통 Section: 비어 있는 필수 Input 1개당 1
  - Sub Category Section: Item 수가 `MIN_ITEMS`보다 적으면 부족한 만큼 더하고, Item마다 비어 있는 필수 Input 1개당 1을 더한다.
  - 필수 Link Input: 선행 값이 없거나 연결이 끊겼으면(아래 '선행 Input 연결'의 연결 끊김) 누락으로 센다. 후행에 복사된 값이 남아 있어도 선행이 DEACTIVATED이면 누락이다. 다른 Input과 마찬가지로 **필수인 Link Input만** 센다.
- 입력 폼에서는 누락 사유를 Input별로 구분해 보여준다. Link Input의 누락은 **선행 원인**(선행 값 없음, 선행 비활성)이고, 나머지(비어 있는 직접 입력 Input, Item 수 부족)는 **직접 입력 필요**다. 목록 화면의 배지는 구분하지 않는다.
- 필수가 아닌 Link Input의 선행 원인(선행 값 없음, 선행 비활성)은 누락 수에 넣지 않지만, 입력 폼에는 **모든 Link Input**에 대해 안내로 보여준다.
- 상태는 저장한다. 다음 경우에 대상 Registration을 다시 계산하고, 상태가 바뀌면 이벤트 이력을 남긴다. 괄호 안은 `REG_EVENT_HIST.REASON` 코드다. 재계산 트리거 목록은 이 문서를 기준으로 한다. [ADR-0009](adr/0009-stored-status-single-engine.md)

  | 트리거 | 대상 | REASON |
  |---|---|---|
  | Registration 생성 | 해당 Registration | `CREATE` |
  | 값 저장 | 해당 Registration | `INPUT_CHANGE` |
  | Item 추가·삭제 | 해당 Registration | `ITEM_CHANGE` |
  | 버전 일괄 적용 | 적용 대상 Registration | `VERSION_APPLY` |
  | Link 값 동기화 | 값이 갱신된 후행 Registration | `LINK_CHANGE` |
  | 선행 비활성화 · 해제 | Link로 연결된 후행 Registration | `PRED_DEACTIVATE` · `PRED_REACTIVATE` |
  | 선행 삭제 | Link로 연결된 후행 Registration | `PRED_DELETE` |
  | PRA Date 변경(편집, 재동기화) | 그 Project의 모든 Registration | `PRA_CHANGE` |
  | 지원 기간 변경 | 해당 Registration | `SUPPORT_PERIOD` |
  | 비활성화 · 해제 | 해당 Registration | `MANUAL` |
  | 일일 배치 | 모든 Registration | `DATE` |

  P9n 이전 이력에는 `MTO_CHANGE`, `REVISION_ADD`, `REVISION_DELETE`가 남아 있을 수 있다(Revision MTO가 기본 종료일이던 때의 트리거).

- 상태가 IN_PROGRESS이더라도 필수 값이 비면 INCOMPLETE로 돌아간다. DONE은 필수 값이 비어도 DONE을 유지한다.
- 재계산은 그 Registration 행(`R_REGISTRATION`)을 **먼저 잠근 뒤**(`SELECT … FOR UPDATE`) 상태와 값을 읽어 판정한다. 같은 Registration의 저장·Link 동기화가 동시에 오면 뒤의 것이 앞의 커밋을 기다렸다가 커밋된 값으로 판정하므로, 옛 값으로 계산한 상태가 최신 상태를 덮어쓰지 않는다. 지금도 재계산이 그 행을 갱신하므로 잠그는 순서는 바뀌지 않고 시점만 앞당겨진다. Sync 트리거의 상태 전환과 지문도 이 값으로 판정한다(「Sync Query」).

### 선행 Input 연결 (Link / Prefill)

- 연결은 후행 Input 하나가 선행 System의 Input 하나를 가리키는 방식이다(`SYS_INPUT_VER.SRC_INPUT_ID`). 아래 규칙은 Link와 Prefill에 똑같이 적용된다.
- 연결 원본은 선행 System의 **최신 발행 버전에 있는 Input**만 고를 수 있다(Draft에만 있는 Input은 Draft를 폐기하면 사라지므로). Draft 저장·발행 때 검사한다.
- **어느 선행 Registration인가**: 같은 Project의 Registration을 쓴다. 선행이 P System이면 그 Project의 P Registration을, 선행과 후행이 모두 PR System이면 같은 Revision의 Registration을 쓴다. P 선행 → PR 후행이면 모든 Revision이 같은 값을 받는다. PR 선행 → P 후행은 연결할 수 없다(아래 'PR 선행 → P 후행').
- **Section 조합**
  - 공통 → 공통: 그대로 연결한다.
  - 공통 → Item: 후행의 모든 Item이 같은 값을 받는다.
  - Item → Item: 두 Section의 Sub Category 타입이 같아야 하고, 이름이 같은 Item끼리 연결한다. 선행에 같은 이름의 Item이 없으면 선행 값이 없는 것으로 본다.
  - Item → 공통: 금지한다(어느 Item의 값인지 정할 수 없다).
- **타입 호환**: 같은 타입끼리 연결한다. Dropdown·Button은 다중 선택 여부도 같아야 한다. 예외로 Text는 단일 선택 Dropdown·Button에서 값을 받을 수 있다. Checkbox는 연결할 수 없다. 다중 값은 순서(`VALUE_SEQ`)를 유지해 모두 복사한다.
- **연쇄**: Link Input도 다른 Link의 원본이 될 수 있다(A → B → C). 원본 값이 바뀌면 연쇄를 따라 끝까지 전파한다.
- **동기화 시점**: 값 저장, Registration 생성(자기 연결을 채우고 이미 있는 후행에도 반영), Item 추가·삭제, 버전 일괄 적용, 선행 비활성화·해제·삭제 때 동기화한다. 원래 작업과 같은 트랜잭션에서 후행 값 갱신, 상태 재계산, 이력 기록까지 처리한다.
- **Prefill 복사 시점**: 값 칸이 생길 때 선행 값을 복사한다. 그때 선행 값이 없었으면, 나중에 선행 값이 생길 때 후행 칸이 **비어 있으면** 복사한다. 후행 칸에 값이 있으면 어떤 경우에도 덮어쓰지 않는다.
- **연결 끊김**: 선행 Registration이 없거나, DEACTIVATED이거나, 선행이 선행 목록에서 빠졌거나(옛 버전의 연결), 선행 Registration이 따르는 버전에 원본 Input이 없으면 선행 값이 없는 것으로 본다. 원본 Input이 빠진 경우 보존된 값이 있어도 따라가지 않는다. 선행이 DONE이면 연결을 유지한다.
- **끊긴 연결의 후행 값**: 연결이 끊기면 후행에 이미 복사된 값은 **지우지 않고 그대로 둔다**(필수 Link Input이면 누락으로 센다). 연결이 다시 이어지면(선행 해제, 선행 재등록) 그때의 선행 값으로 다시 동기화한다. 반대로 연결이 살아 있는데 선행 값이 비면(선행 칸을 비움, 같은 이름의 선행 Item 삭제) Link 값도 함께 비운다.
- **막힌 Link 안내**: Link Input에 선행 값이 없으면 입력 화면은 그 칸에 원인과 함께 바로 가기를 보여준다. PM이 어디를 고쳐야 하는지 화면 안에서 찾아갈 수 있게 하기 위해서다.
  - 선행 Registration이 있으면(값이 비었거나 원본 Input이 빠짐, DEACTIVATED) [<선행 System>에서 입력 →]으로 그 Registration의 입력 화면을 열고, 원본 칸을 펼쳐 강조한다(Item → Item이면 같은 이름의 Item).
  - 선행 Registration이 없으면 [<선행 System> 추가 →]로 그 System(PR이면 같은 Revision)이 미리 선택된 System 추가 화면을 연다.
- **선행 배지의 "값 필요"**: 선행 배지는 선행 Registration 자신의 상태를 보여주므로, 원본 칸이 선행에서 필수가 아니면 선행은 IN_PROGRESS인데 후행은 막힐 수 있다. 그래서 이 Registration의 **필수** Link Input 중 그 선행 Registration에서 값을 받지 못한 칸이 있으면 배지에 "N needed"(칸 수)를 덧붙인다. 필수만 세는 이유는 누락 수와 같은 기준이기 때문이다.

### PR 선행 → P 후행

- PR System이 P System의 선행이면 **등록 안내 전용**이다. Input 연결이 없으므로 상태(누락 수)와 Link 동기화에는 영향이 없다. [ADR-0029](adr/0029-pr-predecessor-of-p-guidance-only.md)
- **판정**: 후행 Registration의 Project에 있는 **Revision마다** 선행 Registration이 있어야 한다. DEACTIVATED는 등록된 것으로 본다(필요 없는 Revision은 선행을 추가해 비활성화하면 안내가 사라진다). Revision이 없으면 안내할 것이 없다.
- **안내하지 않는 경우**: 후행 Registration이 DONE·DEACTIVATED이거나 Project가 마감됨. 선행 System을 등록할 수 없으면(발행된 버전 없음, 사용 중지) S5 선행 배지에만 "Can't add"를 보이고 나머지 안내는 하지 않는다.
- **안내하는 곳**
  - S4 선행 모달·순차 등록: '선행 System 순차 등록' 1번.
  - S5(후행): 선행 배지는 Revision 집계(`POM 1/2 added`, 누르면 Revision별 상태와 [+ Add]). 미등록 Revision마다 헤더 아래 안내 줄 "POM isn't added to EVT2 (required by Portal) [Add it →]". 바로 가기는 그 System·Revision을 미리 고른 S4다.
  - 허브 남은 일의 추가 필요('3. Project 허브'), S4 추천(추천 3번).
  - Milestone 알람 메일(후행 알람): 선행 줄에 미등록 Revision과 각 S4 링크.
- 연결 원본으로 쓸 수 없다(Draft 저장·발행 때 `LINK_PR_TO_P`).

### 값의 출처와 기본값

- **새 값 칸을 채우는 순서**: 값 칸이 생길 때 Link Input이면 `LINK`, 그 외에는 `PREFILL`(선행 값이 있으면) → `DEFAULT`(기본값이 있으면) → 빈 칸 순으로 채운다.
- **값의 출처(`VALUE_SOURCE`)**는 마지막으로 값을 쓴 경로다. 사용자가 입력하면 `USER`, 값 불러오기를 적용하면 `COPY`가 된다. `LINK`, `PREFILL`, `DEFAULT`는 서버만 쓴다.
- 기본값은 없음, 고정 값(다중 선택 Dropdown·Button만 여러 개 가능하고 단일이면 1개. 정적 목록 Dropdown·Button이면 그 옵션 중에서 고른다), ADMIN Query 결과(`VALUE` 컬럼. 다중 선택 Dropdown·Button은 모든 행, 그 밖은 첫 행) 중 하나다.
  - Action이 붙은 Checkbox와 Link Input에는 기본값을 둘 수 없다.
  - **기본값 출처는 옵션 출처를 따른다**: 정적 목록 Dropdown·Button은 없음 또는 고정 값(정적 옵션에서 고름)만, 쿼리 옵션 Dropdown·Button은 없음 또는 쿼리만, 옵션 API Dropdown·Button은 없음만 쓸 수 있다(P9zzh). 다른 조합은 Draft 저장·발행 때 `DEFAULT_SOURCE_MISMATCH`로 거부한다. 이미 발행된 버전은 그대로 동작한다(사용자 결정 2026-11-11, P9zu).
- 기본값은 **값 칸이 생길 때 자동으로** 채운다. 값 칸이 생기는 시점은 Registration 생성, Item 추가, 버전 일괄 적용이다.
  - 이미 값이 있으면 덮어쓰지 않는다.
  - 참조하는 `:in_xxx`가 비어 있어 채우지 못했으면, 나중에 저장할 때 참조 값이 채워져 있고 기본값 칸이 **비어 있으면** 채운다(Prefill과 같은 규칙).
  - 옵션에 없는 기본값은 버리고 경고를 표시한다. 쿼리가 실패하거나 결과가 0행이면 빈 값으로 둔다.
- **기본값은 어떤 경로로 채워졌든 채운 것으로 본다.** 기본값이 없는 필수 Input은 누락으로 센다. [ADR-0012](adr/0012-default-value-counts-as-filled.md)

### Registration 생성 경로 (`ORIGIN`)

| ORIGIN | 경로 |
|---|---|
| MANUAL | PM이 직접 추가 (메일 딥링크, System 페이지 팝업 진입 포함) |
| DEFAULT_SYS | Default System 자동 추가: Project 생성 시(P System), Revision 생성 시(PR System, System 페이지 팝업 진입의 저장 때 Revision이 생긴 경우 포함), "기존 진행 중 Project에 적용" 버튼 |
| PREDECESSOR | 후행 System을 등록하는 흐름에서 선행 System으로 함께 추가 |

- Default System 목록이나 Product Type이 바뀌어도 기존 Project에 자동으로 반영하지 않는다. 누락된 기본 System을 안내하고, 적용 버튼을 제공한다.

### 등록 완료 알림

- Registration이 **처음** `IN_PROGRESS`(등록 완료)가 될 때 한 번 메일을 보낸다. `IN_PROGRESS`로 간 STATUS 이력이 이미 있으면 보내지 않는다(다시 `INCOMPLETE`를 거쳐 돌아오거나 `DONE`·`DEACTIVATED`에서 돌아와도 같다). 생성 즉시 `IN_PROGRESS`인 경우도 보낸다.
- 수신자는 중복 없이 다음이다. 본인을 빼지 않는다.
  - 일반 System: System을 추가한 사람(`REGISTRATION.CREATED_BY`) + System Owner.
  - Default System(`ORIGIN = DEFAULT_SYS`): Project를 추가한 사람(`PROJECT.CREATED_BY`) + System Owner. Revision 생성 때 자동 등록된 PR System도 같다.
  - `V_HR_USER`에 없거나 메일 주소가 없는 사람은 건너뛴다.
- 상태 변경과 같은 트랜잭션에서 메일 발송 테이블에 INSERT한다. 기본은 건별 한 통이다. 일괄 적용(버전)·Link 동기화로 여러 건이 바뀌어도 건마다 한 통이다.
- **Default System 자동 등록**(Project 생성, Revision 생성, "기존 진행 중 Project에 적용")으로 만들어지자마자 등록 완료가 된 건은 **수신자별, Project·Revision별로 묶어** 한 통으로 보낸다. 묶을 건이 그 수신자에게 1개뿐이면 건별 메일과 같다. 같은 요청에서 입력이 남아 INCOMPLETE로 만들어진 건은 묶음에 넣지 않고, 나중에 처음 등록 완료가 될 때 건별로 보낸다.
  - 제목 `[Registered] <Project>/<Revision> · <N> Systems`(P System은 Revision 생략, Project 이름은 `<Project Code> (<Project NickName>)`). 본문 제목은 `<N> Systems`, 그 아래 "These Systems are now Registered.", 버튼은 [Open Project], 목록 머리는 "Systems"다.
  - 본문은 맨 위에 그 Project의 허브(`/projects/{projectId}`) 바로가기, 이어서 Project·Revision 요약과 System 이름 목록이다. 입력 값은 넣지 않는다.
- 제목은 `[Registered] <Project>/<Revision> · <System 이름>`(P System은 Revision 생략)이다. 메일 문구는 영어다([ADR-0040](adr/0040-pm-screens-in-english.md)): 배지 "Registered", 본문 "<System> is now Registered.", 버튼 [Open form], 맨 아래 "This email is sent automatically the first time a System becomes Registered." Project 이름은 `<Project Code> (<Project NickName>)`이다.
- 본문은 **HTML**이다(메일 인프라가 HTML 본문을 그대로 발송한다). 인라인 스타일과 표 레이아웃만 쓴다. 위에서 아래로 다음 순서다.
  1. 입력 화면 바로가기(`/registrations/{regId}`의 Direct Access URL)를 **맨 위**에 둔다.
  2. 한 줄 요약과 정보 표: Project, Revision(P System은 생략), System, Registered at(등록 완료 시각).
  3. **입력 정보**(소제목 "Details"): 그 Registration이 따르는 System Version의 Input 전부를 입력 폼과 같은 순서로 보여준다. 공통 Section의 Input은 Section 이름 없이 `Input | Value` 표 하나로 합치고, 그 아래에 Item이 있는 Section을 Section 이름 소제목과 함께 `Item | Input | Value` 표로 이어 붙인다(같은 Item은 첫 행에만 이름을 쓴다). 다중 값은 쉼표로 잇고, 비어 있으면 "(empty)"이다. Input 이름은 줄바꿈하지 않는다.
  - 값은 모두 HTML 이스케이프하고, 한 값이 **200자를 넘으면 200자에서 자르고 `…`를 붙인다.** 민감한 값을 가리는 규칙은 없다(사용자 확인, 2026-10-20).

### 메일 수신자

모든 메일(Milestone 알람, 등록 완료, 상태 체크, Sync 실패)에 같은 규칙이 적용된다. 구현은 메일 adapter(`app/mail.py`) 한 곳이다([plan/P9r](plan/P9r-mail-recipients.md)).

- 제목과 본문이 같은 메일은 수신자 전원을 `", "`로 이어 **한 통**으로 보낸다. 수신자끼리 주소가 서로 보인다. 사용자별 발송 기록(`NOTI_LOG`, 등록 완료의 Registration당 1회)은 사용자 단위 그대로다.
- 한 사용자의 메일 주소 칸에 쉼표로 여러 주소가 있으면 풀어서 각각 처리한다.
- 보내기 전에 주소를 검증하고, **허용 도메인이 아닌 주소는 수신자에서 뺀다.** 허용 도메인은 `@samsung.com`, `@partner.sec.co.kr`, `@partner.samsung.com`이고 도메인이 정확히 같아야 한다(서브도메인과 유사 도메인은 불허). 형식이 틀린 값(공백·`<>`·세미콜론 포함 등)도 뺀다. 허용 주소가 하나도 없으면 그 메일은 보내지 않는다. 목록은 `MAIL_ALLOWED_DOMAINS`(쉼표 구분)로 바꿀 수 있고 기본값이 위 세 개다.

### Sync Query

System 담당자가 등록한 쓰기 문장으로, Registration이 등록 완료가 되거나 등록 완료 상태에서 값이 바뀌면 Backend가 실행해 System 운영 테이블에 반영한다. 운영 테이블은 부서 DB 안에 있다. 각 System 스키마에 있으면 서비스 계정의 쓰기 권한을 담당자가 GRANT하고, 앱과 같은 스키마에 있을 수도 있다. [ADR-0033](adr/0033-sync-query-writes-to-system-db.md), [plan/P9zo](plan/P9zo-sync-query.md)

**정의**
- System마다 사용 여부(`SYNC_USE_YN`, 기본 `N`)와 **문장 목록**(1개 이상, 순서 있음)을 둔다. 문장이 없으면 [사용]으로 저장할 수 없다. System Version에 속하지 않으며 S8 Sync 탭에서 바로 저장한다. ADMIN이면 누구나 고칠 수 있다.
- 저장할 때마다 저장한 사람, 시각, 사용 여부, 문장 목록 전체(실행 단위 포함)를 **변경 이력**으로 남긴다(삭제하지 않음). DB 트리거가 이력의 UPDATE·DELETE를 막으므로 Sync 문장으로도 고칠 수 없다(ORA-20901, 재시도하는 실패). 가장 최근 이력이 곧 현재 정의다.
- 문장마다 **실행 단위**를 고른다: `Registration당 1번` 또는 `Item마다 (<Item Section>)`. Item 단위는 최신 발행 버전(발행 전이면 Draft)의 Item Section 하나를 고른다.

**문장 검사** (저장, [테스트 실행], 실행할 때마다. 위반이면 422 `QUERY_REJECTED`, 실행 중이면 그 시도의 실패)
- 문장마다 아래 형태 중 하나의 단일 문장이다. 대상 뒤에 alias를 붙일 수 있다.
  - `INSERT INTO <대상> …`, `UPDATE <대상> …`, `MERGE INTO <대상> …`, `DELETE FROM <대상> …`
- 받지 않는 것: `INSERT ALL`·`INSERT FIRST`(여러 테이블에 쓰는 INSERT. 문장을 나눈다), 서브쿼리를 대상으로 쓰는 DML(`INSERT INTO (SELECT …)`), DB link(`@`)를 거치는 대상(읽는 쪽의 DB link는 막지 않는다, 사용자 확인 2026-11-05), PL/SQL 블록, DDL, SELECT, COMMIT·ROLLBACK·SAVEPOINT, 끝의 `;`.
- **대상 확인**: `<대상>`(`[스키마.]이름`)을 DB 사전으로 끝까지 따라간다. synonym이면 가리키는 객체로 이어 간다. 최종 객체는 **TABLE**이어야 한다(View 불가). 소유자와 이름은 제한하지 않아 앱 스키마 테이블과 `R_` 테이블도 대상이 될 수 있고, 무엇에 쓸지는 작성한 ADMIN의 책임이다([ADR-0036](adr/0036-sync-target-admin-responsibility.md)). `R_` 테이블을 직접 바꾸면 상태 재계산과 Link 동기화가 돌지 않는다. 따라갈 수 없으면(없는 이름, 권한 없음, 판별 불가) 거부한다. synonym은 저장 뒤에 바뀔 수 있으므로 실행할 때도 다시 확인한다.
- 읽는 쪽(서브쿼리, `USING`)도 제한하지 않는다. 문장 안에서 부른 함수와 운영 테이블에 걸린 트리거가 하는 일은 검사하지 않는다(남는 위험, ADR-0033 Consequences).

**바인드**
- `:project_code`, `:revision`(PR System만), `:item_name`(Item 단위 문장만), `:in_<key>`를 쓸 수 있다. `:user_id`는 쓸 수 없다(사용자 없이 실행될 수 있다).
- `Registration당 1번` 문장은 공통 Section의 `:in_*`만 쓸 수 있다. `Item마다 (<Section>)` 문장은 공통 Section과 **고른 Section**의 `:in_*`를 쓸 수 있고, 고른 Section의 값은 그 Item의 값이다. 다른 Item Section은 참조할 수 없다.
- **다중 선택 Dropdown·Button도 참조할 수 있고** 값을 저장된 순서(`VALUE_SEQ`, 정적 목록이면 옵션 순서. 「1. 시스템 관리 (ADMIN) 페이지」 → 다중 선택 값의 순서)대로 `,`로 이은 문자열로 바인딩한다(값 사이 공백 없음). 나누어 써야 하면 담당자가 문장 안에서 나눈다.
- 참조 Input은 **최신 발행 버전**(발행 전이면 Draft)에 있어야 저장할 수 있다. 바인드 표도 같은 기준이다.
- 값은 **실행을 시작할 때 저장되어 있는 최신 값**이다. 바인드 값과 Item 목록은 실행을 시작할 때 한 번 읽고, 그 시도의 모든 문장이 같은 값을 쓴다. 비어 있거나 그 Registration의 버전에 없는 Input이면 저장된 값이 있으면 그 값, 없으면 NULL이다.

**실행**: 실행 시점의 **최신 정의**(가장 최근 변경 이력)로 실행하고, 시도마다 그 이력을 기록한다. 문장 목록 순서대로 실행하며, Item 단위 문장은 그 Section의 Item마다(Item 순서대로) 실행한다. Item이 없으면 그 문장은 건너뛴다. 한 Registration의 모든 실행이 **한 트랜잭션**이고 하나라도 실패하면 전부 롤백한다. 제한 시간은 전체 30초다.

**반영 기준은 현재 값이다.** 운영 테이블에는 Registration의 최신 상태를 반영한다. 변경 하나하나를 순서대로 보내지 않으므로, 짧은 사이에 여러 번 바뀌면 중간 값은 운영 테이블에 쓰이지 않을 수 있다(사용자 확인 2026-11-04). 실패한 시도의 옛 값을 나중에 다시 보내는 일은 없다. 다음 시도는 그때 저장된 값을 읽는다.

**변경 번호**: Registration마다 Sync 상태 1행(`SYNC_STATE`)에 두 번호를 둔다.
- **요청 번호**: 반영해야 할 일이 생길 때마다 1 올린다.
- **반영 번호**: 성공한(또는 건너뛴) 시도가 시작할 때 읽은 요청 번호. 끝날 때 그 값으로 올린다(내리지 않는다). 요청 번호는 실행 직전 확인과 값 읽기보다 **먼저** 읽는다. 그래야 그 사이에 커밋된 요청(예: INCOMPLETE를 보고 건너뛰려는 순간 IN_PROGRESS가 된 저장)이 반영된 것으로 지워지지 않고 남아 한 번 더 실행된다.
- 요청 번호가 반영 번호보다 크면 반영할 것이 남아 있다. 실행 중에 또 바뀌면 요청 번호만 올라가므로, 그 시도가 끝난 뒤 한 번 더 실행된다.
- **마지막 시도**: 시도는 시작할 때 Sync 상태 행에 자기 시도 ID를 적는다. 실패와 끊긴 시도의 처리는 그 시도가 아직 마지막 시도이고 그 요청이 반영되지 않았을 때만 Sync 상태(시도 횟수, 다음 실행 시각, 실패)를 바꾼다. 아니면(그사이 다른 시도가 시작했거나 반영했으면) 자기 시도 기록만 닫고 메일도 보내지 않는다. 늦게 끝난 옛 시도가 새 시도의 결과를 덮어쓰지 않게 하기 위해서다.

**트리거**: 사용 중인 System의 Registration에서 상태 재계산(「Registration Status」)이 끝났을 때, 재계산 뒤 상태가 IN_PROGRESS이고 아래 중 하나이면 요청 번호를 올린다. 상태 재계산과 같은 트랜잭션이고, 상태 전환과 지문은 재계산이 Registration 행을 잠근 뒤 읽은 값으로 판정한다(「Registration Status」). 재계산 이유 코드는 보지 않는다. 어떤 경로(PM 저장, Link 동기화, 버전 일괄 적용, 다른 시스템의 API 호출)로 바뀌었든 같은 규칙이다.

| 이벤트 | 조건 | 표시 |
|---|---|---|
| 등록 완료 | 상태가 다른 상태에서 IN_PROGRESS로 바뀜(생성 직후 IN_PROGRESS, 지원 종료에서 돌아옴, 비활성 해제 포함) | 등록 완료 |
| 변경 | 상태가 IN_PROGRESS 그대로이고, **반영 대상 값의 지문**이 마지막으로 요청한 때와 다름 | 변경 |

- **반영 대상 값의 지문**: Sync Query가 바인드로 볼 수 있는 값 전체(`project_code`, `revision`, 모든 Section의 Input 값, 사용 중인 Item의 이름과 순서, Item별 값)를 정해진 순서로 이어 만든 해시. 정의(문장)는 넣지 않는다. 지원 기간 변경, 일일 배치처럼 값이 바뀌지 않는 재계산은 지문이 같으므로 실행하지 않는다.
- 요청 번호를 올릴 때 지문도 함께 저장한다.
- Item 삭제와 Item 이름 변경(S5에서 이름을 바꾸면 옛 Item 삭제와 새 Item 추가다)은 위 "변경"이다. 운영 테이블에서 빠진 Item의 행까지 맞추려면 아래 「전체 교체」로 쓴다.
- INCOMPLETE·DONE·DEACTIVATED 상태에서의 변경, 비활성화·지원 종료·Registration 삭제는 아직 대상이 아니다([progress.md](progress.md) 열린 항목).
- [사용]으로 저장한 뒤 생긴 이벤트부터 실행한다. 사용 안 함에서 [사용]으로 바꿔 저장하면, 그 System의 Registration마다 현재 지문을 기준으로 적어 두고 요청 번호는 올리지 않는다(이미 등록 완료인 건을 한꺼번에 반영하지 않음). 쿼리를 고쳐도 지난 건을 다시 실행하지 않는다.

**Sync 상태** (Registration별, S8 실행 결과와 S7이 이 기준)

| 상태 | 조건 |
|---|---|
| 대기 | 요청 번호 > 반영 번호, 실패 아님, 실행 중 아님. 시도 횟수가 1 이상이면 "재시도 대기"(다음 실행 시각 표시). System이 Sync 멈춤이면 그동안 대기로 남는다 |
| 실행 중 | 이 Registration의 시도가 진행 중 |
| 반영됨 | 요청 번호 = 반영 번호이고 마지막 시도가 성공 |
| 건너뜀 | 요청 번호 = 반영 번호이고 마지막 시도가 실행 직전 확인에서 건너뜀. 사유 `SYNC_OFF`(Sync 사용 안 함·문장 없음), `NOT_IN_PROGRESS`, `REG_DELETED` |
| 실패 | 재시도를 다 써서 멈춤. 요청 번호 > 반영 번호. 그 System의 다음 실패 메일에 들어간다. **미해결 실패**는 이 상태이고 Registration이 남아 있는 것이다 |

**실행과 재시도**
- 요청이 **커밋된 뒤에만** Backend 프로세스 안의 Sync worker에 넘긴다(롤백되면 넘기지 않음, [ADR-0034](adr/0034-commit-before-response-and-after-commit.md)의 커밋 후 작업). Sync worker는 응답과 별도로 background thread에서 실행한다. 넘기지 못한 건(재시작, queue가 가득 참)과 재시도는 배치 작업 `sync-retry`(5분마다)가 찾아 Sync worker에 다시 넘긴다. 넘기기는 빨리 실행하기 위한 것이고, 놓쳐도 Sync 상태 행이 남아 있으므로 잃지 않는다.
- **같은 Registration의 실행은 한 번에 하나다.** 다른 시도가 진행 중이면 새로 시작하지 않고, 진행 중인 시도가 끝난 뒤 남은 요청을 이어서 실행한다(늦어지지 않음). 그래서 옛 값을 읽은 시도가 최신 값을 읽은 시도보다 나중에 커밋되는 일이 없다. 이 직렬화는 PM의 저장을 기다리게 하지 않는다. 방법은 [architecture.md](architecture.md) → Backend 모듈의 sync runner.
- **실행 직전 확인**: Sync 사용 중이고 문장이 있는지, Registration이 있는지, 상태가 IN_PROGRESS인지 다시 확인한다. 아니면 실행하지 않고 반영 번호를 올려 "건너뜀"으로 끝낸다. INCOMPLETE 때문에 건너뛴 건은 다시 IN_PROGRESS가 될 때 "등록 완료"로 새로 실행된다.
- Sync 문장과 반영 번호 갱신은 같은 트랜잭션에서 커밋한다. 실패하면 롤백하고 시도 기록(`SYNC_RUN`: 시작할 때 읽은 요청 번호, 사용한 정의 이력, 오류 메시지, 실패한 문장 순번, Item)을 따로 남긴다.
- 실패하면 5분 뒤 다시 실행한다. **3번 실패하면** "실패"로 멈추고 그 System의 다음 실패 메일에 넣는다. 데이터 때문에 Registration마다 다를 수 있는 오류(중복 ORA-00001, NULL 불가 ORA-01400, 길이 초과 ORA-12899, 운영 테이블 트리거의 오류 등)와 제한 시간 초과가 이 규칙을 따른다.
- **System 멈춤**: 권한 없음(ORA-01031), 테이블 없음(ORA-00942), 컬럼 없음(ORA-00904), 문장 검사 위반(대상 확인 실패 포함)은 정의나 권한의 문제라 그 System의 모든 Registration에서 똑같이 실패한다. 이 오류가 나면 Registration을 "실패"로 만들지 않고 **System의 Sync를 멈춘다**(멈춘 시각, 오류 메시지, 문장 순번을 System에 적는다). 처음 멈추게 한 시도만 System Owner에게 `[Sync 멈춤]` 메일 1통을 보낸다. 그 시도의 요청은 반영되지 않은 채(대기) 남고 시도 횟수는 그대로다.
  - 멈춘 동안 그 System의 Registration은 실행하지 않는다. 요청 번호는 계속 올라가고, 넘기기와 `sync-retry`는 그 System의 건을 넘기지 않으며, Sync worker는 시작 확인에서 멈춤을 보면 시도 기록 없이 끝낸다(건너뜀으로 처리하지 않는다. 건너뛰면 반영 번호가 올라 요청이 사라진다). 이미 실행 중이던 시도가 같은 오류로 실패해도 그 요청은 대기로 남고 메일은 다시 보내지 않는다.
  - **재개**: Sync Query를 다시 저장하거나(정의를 고친 경우) S8 Sync 탭의 [재개](정의는 그대로 두고 GRANT 등을 고친 경우)를 누르면 풀린다. ADMIN이면 누구나 할 수 있다. 남은 요청은 다음 `sync-retry`(5분 이내)가 넘긴다. 다시 같은 오류가 나면 다시 멈추고 메일 1통을 보낸다.
- **새 변경이 오면 다시 시도한다.** 요청 번호가 올라가면(실패로 멈춘 뒤든, 시도가 실패하는 동안이든) 시도 횟수를 0으로 되돌리고 바로 실행한다. 계속 실패하면 다시 3번 뒤에 "실패"가 되어 다음 실패 메일에 다시 들어간다. 값이 바뀌지 않으면 실패한 건을 자동으로 다시 실행하지 않는다.
- **제한 시간**: 문장 목록 전체 30초이며, 남은 시간을 매 호출의 제한 시간으로 건다. 넘기면 재시도하는 실패다. 이때 driver가 연결을 끊으므로 실패 처리는 다른 연결이 한다. DB 쪽 세션이 끊김을 늦게 알아채 잠금을 쥐고 있는 동안에는 같은 Registration의 다음 시도가 시작하지 못하고, 다음 `sync-retry`까지 늦어질 수 있다(받아들임).
- 30분이 지나도록 끝나지 않았고 잠금도 풀린 시도는 끊긴 것으로 보고 실패 1번으로 센다(위 규칙대로 재시도나 실패. 「마지막 시도」 조건을 따른다).
- **재실행**: S8 Sync 탭에서 미해결 실패 건을 다시 실행하면 요청 번호를 올리고 시도 횟수를 0으로 되돌린다(최신 정의와 값). ADMIN이면 누구나 할 수 있다. 그때 System이 Sync를 사용하지 않거나, Sync 멈춤이거나, Registration이 IN_PROGRESS가 아니면 막는다.
- 같은 내용이 재시도·재실행으로 여러 번 실행될 수 있으므로 문장은 다시 실행해도 결과가 같게(MERGE 등) 쓴다. S8에 이 안내를 둔다.
- **전체 교체** (Item 단위 행을 쓸 때 권장하는 작성법, S8 Sync 탭 안내에 예시를 둔다): 문장 1(`Registration당 1번`)로 그 Registration의 행을 지우고(`DELETE FROM <대상> WHERE <프로젝트 컬럼> = :project_code [AND <Revision 컬럼> = :revision]`), 문장 2(`Item마다`)로 지금 Item의 행을 넣는다. 한 트랜잭션이므로 커밋된 운영 테이블은 항상 지금의 Item 집합과 같다. Item 삭제, 이름 변경, Item 0개(문장 2는 건너뛰고 문장 1만 실행)도 맞춰진다. 매번 지우고 다시 넣으므로 운영 테이블의 트리거가 돌고 행의 ID가 바뀔 수 있다. 그게 문제인 테이블이면 담당자가 MERGE만 쓰고, 빠진 Item의 행은 남는다는 것을 받아들인다.
- 실패는 Registration Status, Health Check와 관계가 없다.
- Registration이 삭제되어도 Sync 상태 행과 시도 기록은 보관 기간 동안 남는다(결과 화면에는 "(삭제됨)", 미해결 실패 수에서는 뺀다).
- 다른 시스템이 반영 여부를 알 수 있게 `GET /registrations/{id}/sync`로 Sync 상태를 조회할 수 있다([api.md](api.md) → Registration).

**실패 메일**: System마다 묶어 보낸다. 수신자는 System Owner만이다(「메일 수신자」 규칙).
- **`[Sync 실패]`**: `sync-retry`가 실행될 때마다, 지난 메일 뒤에 새로 "실패"가 된 건을 System별로 모아 1통을 보낸다(최대 5분 늦음). 제목 `[Sync 실패] <System 이름> · <n>건`. 본문은 건마다 Project/Revision(P System은 Revision 생략, Project 이름은 등록 완료 메일과 같음), 오류 메시지(ORA 메시지 그대로), 시도 횟수, 실패한 문장 순번과 Item, 마지막 시도 시각, 입력 화면 바로가기를 한 줄로 넣고(50건까지, 넘으면 "외 n건"), S8 Sync 탭 바로가기(`/admin/systems/{systemId}?tab=sync&result=fail`)를 넣는다. 메일에 넣은 건은 메일 발송과 같은 트랜잭션에서 "보냄"으로 적어 다시 넣지 않는다. 한 건은 "실패"가 될 때마다 한 번 들어간다. 삭제된 Registration의 실패는 줄에 넣지 않고, System Owner가 없으면 메일을 넣지 않는다. 둘 다 "보냄"으로만 적는다.
- **`[Sync 멈춤]`**: System이 멈출 때 바로 1통. 제목 `[Sync 멈춤] <System 이름>`. 본문에 오류 메시지, 실패한 문장 순번, 그 오류가 난 Registration(Project/Revision), 멈춘 시각, "고친 뒤 Sync 탭에서 [재개]를 누르세요" 안내와 S8 Sync 탭 바로가기(`/admin/systems/{systemId}?tab=sync`)를 넣는다.

**문제 상태**: 문장이 참조하는 `:in_<key>`나 Item 단위 문장이 고른 Item Section이 최신 발행 버전에 없으면 그 System의 Sync Query는 문제 상태다. 실행은 계속한다. 빠진 Input은 위 바인드 규칙대로 바인딩하고, 빠진 Section의 문장은 그 Section의 남은 Item(사용 중인 Item)으로 실행한다. S8 Sync 탭 위에 빠진 것과 문장 순번을 보여준다. 새 버전 발행으로 이렇게 되면 발행을 막지 않고 Draft 경고(`SYNC_REF_MISSING`)로 알린다.

**테스트 실행**: S8에서 샘플 Project(PR System이면 Revision까지)를 골라 문장 목록 전체를 실제로 실행한 뒤 **롤백**한다. 문장 검사는 실행과 같다. 바인드 값은 그 Project·Revision의 Registration에 저장된 값으로 미리 채우고 고칠 수 있다(저장하지 않음). Item 단위 문장은 Registration의 그 Section Item마다 실행하고, Registration이 없거나 Item이 없으면 `:item_name`을 직접 넣어 한 번 실행한다. 결과는 문장·Item별 영향 행 수이거나 실패한 문장과 오류다. 시퀀스 값과 운영 테이블 트리거의 자율 트랜잭션은 되돌려지지 않는다고 안내한다.

**보관**: `SYNC_RUN`은 90일이 지나면 `purge-history`가 지운다. Registration이 삭제된 Sync 상태 행은 마지막 시도 뒤 90일이 지나면 지운다. 변경 이력은 지우지 않는다.

### 추천 (Recommendation)

어떤 Project(또는 Revision)에 등록되지 않은 System 중에서 다음 중 하나에 해당하면 추천한다. 사용 중지된 System은 추천하지 않는다.

1. 그 Project의 Product Type의 Default System인데 아직 등록되지 않았다.
2. Alarm Rule의 사전 알림 일수(D-N)가 도래했다.
3. **선행 누락**: 등록된 후행 System(DONE·DEACTIVATED 제외)의 선행이 없다. 추천하는 칸은 쌍마다 다르다.

   | 선행 → 후행 | 선행을 추천하는 칸 |
   |---|---|
   | P → P | Project 공통 |
   | PR → PR | 후행이 등록된 그 Revision |
   | P → PR | Project 공통(후행이 어느 Revision에든 등록되어 있으면) |
   | PR → P | Project의 Revision마다('PR 선행 → P 후행') |

   바로 앞 선행만 추천한다(A → B → C에서 C만 등록되어 있으면 B를 추천하고, B를 추가하면 A를 추천한다). 선행이 등록할 수 없는 System(발행된 버전 없음, 사용 중지)이면 추천하지 않는다.

- DEACTIVATED인 Registration은 **등록됨**으로 본다. 그 System은 다시 추천하지 않고, System 추가 화면에서는 "비활성"으로 흐리게 표시하며 [해제]를 제공한다.
- 등록된 System의 **후행**은 추천하지 않는다. 선행을 먼저 등록해도 후행은 1·2번에 해당할 때만 추천된다([plan/P9v](plan/P9v-missing-predecessor.md)).

추천은 허브의 남은 일 패널(알람이 도래한 추천과 선행 누락)과 System 추가 화면 표의 상태 열(추천 사유)과 [추천] 전환에 쓰인다. Project System 현황에는 추천 수를 보이지 않고 추가 필요(2번 또는 3번에 해당하는 칸, 허브 남은 일과 같은 집합)만 센다. 1번에만 해당하는 칸은 세지 않는다. 시스템 현황 히트맵에는 표시하지 않는다.

### ADMIN Query 바인드 변수

`:project_code`, `:revision`, `:item_name`(Sub Category Section), `:user_id`, `:in_<input_key>`(같은 Registration의 다른 Input 값이며, Link된 선행 값도 포함). 참조하는 Input이 비어 있으면 해당 버튼이나 Action을 비활성화한다. Sync Query의 바인드는 「Sync Query」 절의 규칙을 따른다(다중 값 허용, `:user_id` 금지).

`:project_code`는 Project Code 값이므로 같은 Project Code의 Project는 같은 값을 받는다. 옵션·Action·Health Check·Sync가 같은 운영 데이터를 보고, Sync는 서로의 대상 행을 덮어쓰거나 지울 수 있다. 전사·운영 데이터에 구분 방안이 생기기 전까지는 담당자가 수동으로 처리한다(임시, [ADR-0044](adr/0044-project-code-not-unique.md)).

- **P System의 쿼리는 `:revision`을 쓸 수 없다.** 쿼리를 저장하거나 [테스트 실행]할 때 검사해서 막는다. 아래의 금지 규칙도 같은 방식으로 검사한다.
- `:in_<key>`는 **단일 값 Input만** 참조할 수 있다. 다중 선택 Dropdown·Button은 참조할 수 없다.
- Item Section의 Input이 `:in_<key>`를 참조하면, 참조 대상이 같은 Section에 있을 때는 **같은 Item의 값**을, 공통 Section에 있을 때는 공통 값을 쓴다. 다른 Item Section의 Input은 참조할 수 없다.
- 공통 Section의 Input은 Item Section의 Input을 `:in_<key>`로 참조할 수 없고(어느 Item의 값인지 정할 수 없다), `:item_name`도 쓸 수 없다.
- `:user_id`는 그 동작을 일으킨 사용자다. Project 생성으로 인한 자동 등록은 생성자, 저장으로 인한 Link 동기화는 저장한 사람이다. **Health Check 쿼리는 사용자 없이 실행되므로 `:user_id`를 쓸 수 없다.**
- `:in_<key>`에는 **화면의 현재 값(저장 전 값 포함)**을 바인딩한다. 사용자가 입력하고 저장하지 않은 상태에서 버튼 목록 조회, Action을 실행해도 방금 입력한 값이 쓰인다. 값은 바인드 변수로만 들어가고 SQL 문에는 끼워 넣지 않는다.
- Checkbox Action은 체크할 때 바로 실행해 화면에 결과를 보여주고, **저장할 때 서버가 다시 실행**한다.
  - 다시 실행하는 대상: 이번 저장에서 새로 체크한 칸, 그리고 이미 체크되어 있지만 Action이 참조하는 Input(`:in_*`, `{{in.*}}`)이 이번 저장에서 바뀐 칸. 값 불러오기로 들어온 체크도 새로 체크한 칸으로 본다.
  - 결과가 FAIL이거나 실행 오류(타임아웃 등)이면 그 칸만 체크를 해제하고 나머지 값은 저장한다. 응답에 해제된 칸과 사유를 담는다. 단, 타임아웃으로 연결이 끊기면 저장 전체가 실패한다(api.md → `QUERY_REJECTED`).
  - Link 동기화나 버전 일괄 적용처럼 사용자의 저장이 아닌 경로로 참조 값이 바뀌면 체크를 **유지**한다. 다시 검증하지 않는다.
  - 서버가 실행해 OK이면 그 칸의 검증 시각(`VERIFIED_AT`)을 기록한다.
- **플러그인 Action**: 외부 API가 필요한 확인(예: Jira 권한)은 Backend 코드로 만든 플러그인이 한다. [ADR-0014](adr/0014-checkbox-actions-sql-and-plugins.md)
  - 플러그인은 이름과 받을 **인자 목록**(이름, 필수 여부)을 코드에 선언한다. ADMIN은 Checkbox에 플러그인을 고르고, 인자마다 값을 적는다(`action_param.<인자 이름>`).
  - 인자 값에는 고정 글자와 `{{in.<key>}}` 템플릿을 쓸 수 있다. `{{in.<key>}}`는 `:in_<key>`와 같은 규칙을 따른다(단일 값 Input만, 같은 Item 또는 공통 값, 참조하는 Input이 비면 Checkbox 비활성).
  - 플러그인은 인자와 함께 등록 대상 정보(Project 코드, Revision, Item 이름, 사용자)를 받고, `(OK|FAIL, 메시지)`를 돌려준다. 플러그인이 예외를 내면 실행 오류로 본다.
  - Draft 저장 때 없는 플러그인, 선언하지 않은 인자, 빠진 필수 인자를 막는다.
  - 로컬 테스트용 가짜 플러그인은 로컬 설정에서만 등록되고 운영에서는 고를 수 없다.
  - **Jira 프로젝트 admin 확인**(`jira_project_admin`, 인자 `project_key`): Jira 연동 계정(`at.sec`, Server/DC PAT)이 그 Jira 프로젝트에 `ADMINISTER_PROJECTS` 권한이 있으면 OK, 없으면 FAIL이다. 프로젝트가 없으면 FAIL이고, 인증·연결 실패는 실행 오류다. Jira 주소가 설정된 환경에서만 등록된다.

### 옵션 API

Dropdown·Button의 목록을 Backend 코드에 등록된 외부 조회로 가져오는 옵션 출처다(`option_source = API`, 화면 이름 "API로 가져오기"). ADMIN은 등록된 것 중에서 고르고 인자만 적는다. URL이나 인증 정보를 ADMIN이 적는 방식은 없다. [ADR-0042](adr/0042-predefined-option-apis.md)

- **등록**: 옵션 API는 키, 이름, 받을 **인자 목록**(이름, 필수 여부, 종류)을 코드에 선언한다. ADMIN은 Input에 옵션 API를 고르고(`option_api_key`), 인자마다 값을 적는다(`option_api_param.<인자 이름>`).
- **인자 종류**
  - **일반 인자**: 고정 글자나 `{{in.<key>}}` 템플릿. `{{in.<key>}}`는 [ADMIN Query 바인드 변수](#admin-query-바인드-변수)의 `:in_<key>`와 같은 규칙을 따른다. 단일 값 Input만 참조할 수 있고, 같은 Item 또는 공통 값을 쓰며, 참조하는 Input이 비면 그 칸은 비활성이다.
  - **Jira 연결 인자**: 어느 Jira를 쓸지 정한다. 둘 중 하나다.
    - 고정: Backend 설정에 등록된 Jira 연결 키 중 하나. 사용자 화면에 Jira 선택 칸이 없다.
    - Input 참조: 같은 System에서 옵션 API가 "Jira 목록"(`jira_instances`)인 Input의 `{{in.<key>}}`. 사용자가 Registration마다 Jira를 고른다. 정적 목록·쿼리·Text Input은 참조할 수 없다. 설정의 키와 어긋나는 값이 들어오는 것을 막기 위해서다.
- **실행**: 옵션 API는 인자와 등록 대상 정보(Project 코드, Revision)를 받고 `(value, label)` 목록을 돌려준다. Item 이름은 받지 않는다. Item마다 다른 값이 필요하면 인자에 그 Item의 Input을 `{{in.<key>}}`로 넘긴다(저장 때 같은 인자의 결과를 재사용할 수 있게 하려는 것이다). 저장 값은 `value`이고 `label`은 화면 표시에만 쓴다.
  - ADMIN Query의 1000행 상한을 적용하지 않는다(`truncated`는 항상 `false`). 호출 하나의 타임아웃은 5초다(응답을 기다리는 동작 하나마다 걸리는 값이라, 호출 전체 시간의 엄격한 상한은 아니다).
  - 실패로 보는 경우: 설정에 없는 Jira 연결 키, 없는 대상(404), 인증·연결 실패, 타임아웃, 다른 주소로 보내는 응답(redirect. 토큰이 다른 곳으로 가지 않게 따라가지 않는다), 예상하지 못한 응답. 목록 대신 오류를 보인다.
  - Jira는 연동 계정(`at.sec`) 권한으로 조회한다. 그래서 사용자 본인이 아니라 연동 계정이 볼 수 있는 것이 나온다.
- **Draft 저장 때 막는 것**
  - 옵션 API를 고르지 않음, 없는 옵션 API, 선언하지 않은 인자, 빠진 필수 인자
  - 일반 인자의 `{{in.*}}`가 바인드 규칙을 어김
  - 설정에 없는 고정 Jira 키
  - Jira 연결 인자가 Jira 목록이 아닌 Input을 참조함
  - 기본값 출처가 없음이 아님([값의 출처와 기본값](#값의-출처와-기본값))
- 로컬 테스트용 가짜 옵션 API와 가짜 Jira 연결은 로컬 설정에서만 등록되고 운영에서는 고를 수 없다.
- **Jira 옵션 API** (Jira Data Center 10.3 이상, `Authorization: Bearer <PAT>`)

  | 키 | 이름 | 인자 | 목록 | value / label |
  |---|---|---|---|---|
  | `jira_instances` | Jira 목록 | 없음 | Backend 설정에 등록된 Jira 연결(호출 없음) | 연결 키 / 설정의 표시 이름 |
  | `jira_projects` | Jira – Project 목록 | `jira`(Jira 연결, 필수) | `GET /rest/api/2/project`에서 보관(`archived`)되지 않은 Project | Project Key / `KEY - 이름` |
  | `jira_issue_types` | Jira – Issue Type 목록 | `jira`(Jira 연결, 필수), `project_key`(일반, 필수) | `GET /rest/api/2/project/{key}`의 `issueTypes` 중 하위 작업(`subtask`)이 아닌 것 | 이름 / 이름 |

  - Issue Type은 그 Project의 Issue Type scheme 전체다. 연동 계정에는 Browse Projects 권한만 있으면 된다.
  - 예: DS Jira만 쓰는 System은 Project 목록 Input 하나에 Jira를 고정한다. 한 Registration에 Jira를 여러 개 넣으려면 User Defined Item별 Input Group에 Jira 목록·Project 목록·Issue Type 목록 Input을 두고, 같은 Item의 값을 참조하게 한다(Item마다 다른 Jira).

### 저장과 동시 편집

- 입력 화면은 [저장]을 한 번 눌러 저장하되, 요청에는 **이번에 바뀐 칸만** 담는다. 다른 사람이 고친 다른 칸은 덮어쓰지 않는다.
- 편집 잠금은 두지 않는다. 같은 칸을 두 사람이 고치면 **마지막 저장이 이긴다.** 모든 변경은 `REG_VALUE_HIST`에 남는다. [ADR-0017](adr/0017-changed-fields-last-write-wins.md)
- 형식 오류(정규식 불일치, 옵션에 없는 값, 값 하나가 4000바이트 초과)는 저장을 막는다. 필수 누락은 저장을 허용하고 상태만 INCOMPLETE가 된다.
  - 쿼리 옵션과 옵션 API(Dropdown·Button의 옵션 출처가 QUERY·API)는 서버가 목록을 다시 받아 확인한다. 대상은 **저장할 값이 있고**, 이번 저장에서 바뀌었거나(값 불러오기 포함) 참조하는 Input(`:in_*`, `{{in.*}}`)이 이번 저장에서 바뀐 칸이다(Checkbox Action 재실행과 같은 기준). 참조에는 이번 저장을 반영한 값을 쓴다. 목록에 없으면 막고(`NOT_IN_OPTIONS`), 목록을 받지 못해도 막는다(`OPTIONS_UNAVAILABLE`). 참조 칸이 바뀌어도 화면은 고른 값을 비우지 않으며, 저장할 때 이 확인으로 걸러진다.
    - 값을 비우는 칸, 삭제하는 Item의 칸, 그 칸과 참조 Input이 모두 그대로인 칸은 확인하지 않는다. 그래서 외부 시스템이 내려가 있어도 이런 저장은 된다. 값 불러오기는 모든 칸을 바뀐 칸으로 보므로 막힐 수 있다.
    - 옵션 API는 저장 한 번 안에서 같은 옵션 API·같은 인자의 결과를 재사용한다(호출 1번). 한 Jira 연결 호출이 타임아웃이나 연결 실패로 끝나면, 같은 저장 안의 그 연결 호출은 부르지 않고 `OPTIONS_UNAVAILABLE`로 처리한다. 옵션 API 실패의 `OPTIONS_UNAVAILABLE`에는 실패 메시지(실패한 Jira 이름 포함)를 함께 돌려준다.
- System Draft는 편집기의 [Draft 저장] 버튼으로 Draft 전체를 저장한다. 저장하지 않은 변경이 있으면 "저장하지 않은 변경"을 표시하고, 떠날 때 경고한다(같은 System 편집 화면 안의 탭 이동은 떠나는 것이 아니다). 발행 전 검토 대화상자의 [vN 발행하기]를 누르면 먼저 저장한 뒤 발행한다(대화상자를 여는 것만으로는 저장하지 않는다).
- Input 쿼리(옵션·기본값·Action)의 예제: 옵션 출처·기본값 출처를 쿼리로, Action 종류를 SQL로 고를 때 SQL이 비어 있으면 S8이 용도별 예제를 넣는다(문장은 [ui/screens.md](ui/screens.md) → S8 System 편집). 예제의 자리 표시 `<CODE_COLUMN>`·`<NAME_COLUMN>`·`<VALUE_COLUMN>`·`<CONDITION>`·`<MESSAGE_COLUMN>`·`<YOUR_TABLE>`이 남은 쿼리는 Draft 저장은 되지만 **발행을 막는다**(422 `QUERY_REJECTED`, 남은 문구마다 `TEMPLATE_PLACEHOLDER`). Draft 저장은 다른 칸의 변경도 함께 담으므로 막지 않는다.
- Draft 저장에는 충돌 검사가 없다. 두 사람이 같은 Draft를 고치면 마지막 저장이 이긴다(ADMIN 수가 적어 드물다고 본다).
- Draft를 폐기하면, 어느 발행 버전에도 쓰인 적 없는 논리 Input·Section(그 Draft에서 새로 만든 것)도 함께 지운다. 그 Key는 다시 쓸 수 있다.

### 결과 규약

| 용도 | 반환 컬럼 |
|---|---|
| OPTION | `VALUE`, `LABEL` |
| SUBCAT_LIST | `VALUE`, `LABEL`(선택, 없으면 `VALUE`를 표시) |
| DEFAULT | `VALUE` |
| ACTION | `STATUS`('OK'/'FAIL'), `MESSAGE` |
| HEALTH | `STATUS`('OK'/'WARN'/'FAIL'), `MESSAGE` |
| SYNC | 결과 컬럼 없음. 문장별 영향 행 수(「Sync Query」) |
