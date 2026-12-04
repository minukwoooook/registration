# P9zzh. 옵션 출처 API (Jira Project · Issue Type 목록)

**목표**: Dropdown·Button의 옵션 출처에 **API**를 더한다(사용자 요청, 2026-12-03). 지금은 직접 목록 작성(STATIC)과 쿼리(QUERY)만 된다. ADMIN이 Input에 "Jira – Project 목록" 같은 **미리 정의된 API**를 고르면, 사용자가 목록을 열 때 Backend가 그 API를 호출해 후보를 보여준다. 첫 대상은 Jira다. ADMIN이 정하거나 사용자가 고른 Jira에서 Project를 고르고(단일), 그 Project의 Issue Type(Defect, Drop 등)을 여러 개 고른다. 세 Input은 System마다 필요한 것만 따로 둔다. 왜 이렇게 정했는지는 ADR-0042(새로 작성, [ADR-0014](../adr/0014-checkbox-actions-sql-and-plugins.md) 확장)에 적는다.

**결정(사용자 확인 2026-12-03)**
1. **사전 정의 방식**: 호출할 수 있는 API는 Backend 코드에 등록된 것뿐이다. ADMIN이 URL·헤더·인증을 적는 범용 HTTP 방식은 두지 않는다(토큰 유출, 내부망 접근 위험. ADR-0014와 같은 이유). 나중에 "등록된 연결 + ADMIN이 경로 작성" 방식으로 넓힐 수 있게 출처 이름은 일반적인 `API`로 한다.
2. **이름**: 화면의 옵션 출처 선택지는 "직접 목록 작성 / 쿼리로 가져오기 / API로 가져오기"다. API를 고르면 기능 이름 목록("Jira – Project 목록" 등)이 나온다. 문서·코드 용어는 **옵션 API**다(`CONTEXT.md`에 추가). Checkbox의 "플러그인" 표기는 바꾸지 않는다.
3. **어느 Jira를 쓸지는 Input마다 ADMIN이 정한다**: 옵션 API Input은 하나씩 따로 추가한다. Jira·Project·Issue Type을 묶어 한 번에 만드는 기능은 두지 않는다. System마다 필요한 조합이 달라서다(예: DS Jira만 쓰는 System은 Project 목록 Input 하나만 둔다).
   - `jira` 인자는 자유 템플릿이 아니라 **Jira 연결 인자**다. ADMIN은 S8에서 둘 중 하나를 고른다.
     - **고정**: 설정에 등록된 Jira 중 하나. 사용자 화면에 Jira 선택 칸이 없다.
     - **사용자 선택**: 출처가 "API → Jira 목록"(`jira_instances`)인 Input. 사용자가 Registration마다 그 Input에서 Jira를 고른다. 정적 목록이나 쿼리 Input은 고를 수 없다. 설정 키와 어긋나는 값이 들어오는 것을 구조적으로 막기 위해서다.
   - `project_key` 같은 일반 인자도 고정 글자(예: `ABC`)나 다른 Input 값(`{{in.<key>}}`) 중에서 고른다. 그래서 Project를 고르지 않고 정해진 Project의 Issue Type 목록만 보여줄 수도 있다.
   - 상위 값에 따라 하위 목록이 바뀌는 것은 기존 `:in_*` 의존 규칙(참조 칸이 비면 비활성, `dependsOn`)을 그대로 따른다.
   - Draft 검증에서 두 가지를 확인한다. 고정 값이 설정에 있는 키인지, 참조하는 Input이 Jira 목록 Input인지.
   - ADMIN이 DB에 Jira 목록을 따로 정의하는 방식은 두지 않는다. 주소와 토큰은 어차피 Backend 설정에 있어야 하므로 관리할 곳만 두 군데로 늘어난다.
4. **Jira 연결은 Backend 설정**: Jira 5개의 주소와 `at.sec` PAT는 환경 설정에 모두 등록한다. 토큰은 DB나 화면에 두지 않는다. Jira를 추가하거나 토큰을 바꾸면 설정 변경 후 재시작한다(코드 배포는 필요 없다). PAT 만료는 무제한이다.
5. **조회 권한**: Jira는 연동 계정(`at.sec`) 권한으로 호출한다. 사용자 본인이 아니라 연동 계정이 볼 수 있는 Project가 나온다(사용자 수용).
6. **상한 없음**: 옵션 API 결과에는 ADMIN Query의 1000행 상한([ADR-0005](../adr/0005-admin-query-execution-policy.md))을 적용하지 않는다. `truncated`는 항상 `false`다. 쿼리 옵션의 상한은 그대로 둔다.
7. **입력 필터**: Dropdown에 입력하면 목록을 **포함 일치**(대소문자 무시, label 기준)로 거른다. 화면에서만 거르고 서버를 다시 호출하지 않는다. 출처와 관계없이 모든 Dropdown에 적용한다.
8. **저장 때 재확인**: 쿼리 옵션과 같은 규칙이다(`spec.md` → 저장 확인, 지금 구현은 `registrations.py`의 `_check_query_options`). 서버가 옵션 API를 다시 호출해 저장할 값이 목록에 있는지 확인한다. 없으면 `NOT_IN_OPTIONS`, 호출이 실패하면 `OPTIONS_UNAVAILABLE`로 막는다.
   - 확인 대상: **저장할 값이 있고**, 그 칸이 바뀌었거나 그 칸이 참조하는 Input(`{{in.*}}`)이 바뀐 칸.
   - 호출하지 않는 경우: 그 칸과 그 칸이 참조하는 Input이 모두 바뀌지 않은 칸, 저장할 값이 빈 칸(값을 비우는 저장), 삭제하는 Item의 칸.
   - 그래서 Jira가 내려가 있어도 값을 비우는 저장, Item 삭제, 관계없는 칸의 저장은 된다.
   - **저장 한 번 안에서는 결과를 재사용한다**: 키는 (옵션 API 키, 값을 채운 인자)이고, 같은 인자로는 저장당 1번만 호출한다. 지금 `_check_query_options`는 셀마다 따로 실행한다. 쿼리 출처는 이번 범위에서 바꾸지 않는다.
   - **실패는 Jira 연결 단위로 기억한다**: 한 저장 안에서 Jira A 호출이 타임아웃이나 연결 실패로 끝나면, 같은 저장 안의 다른 A 호출은 부르지 않고 바로 `OPTIONS_UNAVAILABLE`로 처리한다. 그래서 Jira가 내려가 있을 때 저장이 기다리는 시간은 Jira 연결 1개당 타임아웃(5초) 정도로 묶인다. 404(없는 Project)는 그 인자만의 실패라 기억하지 않는다.
   - 값 불러오기는 모든 칸을 바뀐 칸으로 본다. 그래서 Jira가 내려가 있으면, API 출처 칸에 값이 있는 원본에서 불러오는 저장은 막힌다.
9. **저장 값**: Project는 Project Key(예: `ABC`), Issue Type은 이름(예: `Defect`)을 저장한다. label은 저장하지 않는다(쿼리 옵션과 같음).
10. **여러 Jira는 User Defined Item별 Input Group으로 넣는다**: 한 Registration에 Jira를 여러 개 넣을 때는 User Defined Section 안에 Jira·Project·Issue Type Input을 두고, PM이 Item을 추가한다. 같은 Section의 Input은 같은 Item의 값을 참조한다(기존 바인드 규칙). 그래서 Item마다 다른 Jira를 쓸 수 있고, 같은 Jira의 다른 Project도 Item을 하나 더 추가해 넣는다. Jira가 하나뿐인 System은 같은 Input을 공통 Section에 둔다.
    - Item 자체를 Jira로 고르는 목록형 Item Type("Jira")은 이번 범위가 아니다. 이 방식에는 세 가지 문제가 있다.
      - Item Type의 후보 출처가 목록 쿼리에서 넓어져야 하고, 그에 따라 후보 조회, 저장 확인, 값 불러오기, 비교, Link 매칭이 모두 바뀐다.
      - Item 이름을 옵션 API 인자로 넘기는 템플릿이 새로 필요하다.
      - Item 이름이 겹칠 수 없어 같은 Jira를 두 번 넣을 수 없다.
    - 써 보고 "Item 이름 붙이기가 불편하다"는 의견이 나오면 별도 단계로 다룬다(사용자 결정 2026-12-03).
11. **S8 미리보기는 옵션 API를 실제로 호출한다**(샘플 Project를 고른 미리보기에서. 쿼리 옵션과 같다. 구현 중 확인 2026-12-03: 앞 칸의 값을 받아 쓰는 흐름이 샘플 폼에서만 이어진다): 미리보기는 저장 전 정의를 쓰고, `/runtime/options`는 Draft를 거부한다. 그래서 ADMIN 테스트 경로 `POST /admin/option-apis/test`를 둔다(쿼리 미리보기가 ADMIN Query 테스트를 쓰는 것과 같은 방식).
    - 요청은 옵션 API 키와 인자 값이다. 인자 값은 미리보기 화면이 템플릿을 미리보기의 현재 값으로 채워서 보낸다.
    - 서버는 Draft 검증과 같은 규칙으로 키와 인자를 확인한다. 없는 옵션 API, 선언하지 않은 인자, 빠진 필수 인자, 설정에 없는 Jira 키를 거부한다. 그다음 호출해 `{ options, truncated: false }`를 돌려준다.
    - 권한은 ADMIN Query 테스트와 같다. 저장하는 것은 없다.
    - ADMIN이 발행 전에 Jira 연결과 인자가 맞는지 확인할 수 있게 하려는 것이다(Checkbox 플러그인은 미리보기에서 실행하지 않는 것과 다르다. 사용자 결정 2026-12-03).
12. **목록 조회 결과는 현재 인자의 것만 쓴다**: 화면이 조회해 둔 **후보 목록**과 사용자가 이미 **고른 값**을 구분한다.
    - 고른 값: 상위 값이 바뀌어도 화면에서 비우지 않는다(기존 규칙, `spec.md:578`). 저장 때 재확인(결정 8)으로 걸러진다.
    - 후보 목록:
      - 요청을 보낼 때의 인자(참조 Input 값)가 지금 인자와 같은 응답만 반영한다. 늦게 도착한 이전 인자의 응답은 버린다.
      - 참조 Input 값이 바뀌면 조회해 둔 목록을 버리고, 다시 열 때 새로 조회한다.
      - 조회가 실패하면 목록을 비우고 오류만 보인다. 이전 후보는 고를 수 없다.
    - 지금 `useOptions`(`InputRenderer.tsx`)는 늦은 응답을 그대로 반영하고, 실패해도 이전 목록을 남긴다. 쿼리 출처도 같은 코드를 쓰므로 **쿼리 출처에도 함께 적용**한다(사용자 결정 2026-12-03).

**옵션 API (첫 구현)**

| 키 | 화면 이름 | 인자 | 호출 (Jira Data Center 10.3 이상) | value / label |
|---|---|---|---|---|
| `jira_instances` | Jira 목록 | 없음 | 호출 없음. 설정에 등록된 Jira | 연결 키 / 설정의 표시 이름 |
| `jira_projects` | Jira – Project 목록 | `jira`(필수) | `GET /rest/api/2/project` | Project Key / `KEY - 이름` |
| `jira_issue_types` | Jira – Issue Type 목록 | `jira`(필수), `project_key`(필수) | `GET /rest/api/2/project/{key}` → `issueTypes` 중 `subtask`가 아닌 것 | 이름 / 이름 |

- `jira_instances`는 Jira 종류를 고르는 Input의 옵션으로 쓴다. 사용자 선택 방식의 `jira` 인자는 이 Input만 참조할 수 있다(결정 3).
- `jira` 인자는 Jira 연결 인자(고정 또는 Jira 목록 Input 참조), `project_key`는 일반 인자(고정 글자나 `{{in.<key>}}` 템플릿)다. 인자 선언에 이 종류를 적어 S8이 알맞은 입력 칸을 그리게 한다.
- **대상 버전은 Jira Data Center 10.3 이상**이다(지금 연결할 Jira 5개 모두, 사용자 확인 2026-12-03). 인증은 모든 연결이 `Authorization: Bearer <PAT>`이다(기존 `jira_project_admin`과 같음). 연결마다 인증 방식이나 버전을 고르는 설정은 두지 않는다.
  - 버전에 따라 모양이 달라지지 않도록, REST API v2에서 오래 같은 모양을 유지해 온 `/rest/api/2/project`와 `/rest/api/2/project/{key}`만 쓴다. 버전별 분기 코드는 두지 않는다. 다른 버전의 Jira가 들어와 응답이 다르다는 것이 확인되면 그때 연결별 설정을 더한다.
  - Issue Type은 `/project/{key}`의 `issueTypes`(그 Project의 Issue Type scheme 전체)에서 가져온다. `/rest/api/2/issue/createmeta/{key}/issuetypes`는 쓰지 않는다. 그 API는 연동 계정이 이슈를 만들 수 있는 타입만 돌려주고(Create Issues 권한 필요), 페이지를 이어 읽어야 한다. 이번 용도는 "그 Project가 쓰는 Issue Type 기록"이라 `/project/{key}`가 맞다(사용자 결정 2026-12-03). 연동 계정에는 Browse Projects 권한만 있으면 된다.
  - `/rest/api/2/project`는 페이지 없이 연동 계정이 볼 수 있는 Project를 모두 돌려준다. 보관(archived)된 Project는 넣지 않는다.
  - 10.3 REST 문서 본문은 확인하지 못했다(문서 사이트가 본문을 내주지 않음). 대신 회사 Jira에서 실제 응답을 확인했다(사용자 확인 2026-12-03, PowerShell `Invoke-RestMethod`). `/rest/api/2/project`의 항목에 `key`, `name`, `archived`가 있고, `/rest/api/2/project/{key}`의 `issueTypes[]`에 `name`, `subtask`가 있다. 테스트용 가짜 응답은 이 모양으로 만든다.
- 모든 옵션 API는 `(value, label)` 목록을 돌려준다. 예외를 내면 호출 실패로 본다. 설정에 없는 `jira` 값, 없는 Project(404)는 실패다(메시지에 그 값을 넣는다). 타임아웃은 5초다.
- 로컬에는 Jira가 없으므로 로컬 설정에서만 등록되는 가짜 옵션 API(`dev_*`)를 둔다. 운영에서는 고를 수 없다(Checkbox 가짜 플러그인과 같은 방식).

**범위**
- 문서(코드보다 먼저, 사용자 확인 후 수정)
  - [spec.md](../spec.md): Input 타입 표(Dropdown·Button 출처), 옵션 API 절(인자, 템플릿 규칙, 실패), 기본값 출처 규칙(API 출처는 기본값 **없음**만. 다른 조합은 `DEFAULT_SOURCE_MISMATCH`), 저장 때 재확인 대상에 API 출처 추가, 상한 예외
  - [erd.md](../erd.md): `option_source`에 `API`, `option_api_key`, `option_api_param.<name>` 속성 키
  - [api.md](../api.md): ADMIN 옵션 API 목록 조회, ADMIN 옵션 API 테스트(`POST /admin/option-apis/test`, 결정 11), `POST /runtime/options`의 API 출처 동작과 실패 응답, Draft 검증 오류 코드
  - [screens.md](../ui/screens.md): S8 속성 패널(출처 "API로 가져오기", 기능 선택, 인자 입력), S8 미리보기의 API 출처 칸(결정 11), 입력 화면 Dropdown 입력 필터와 후보 목록 갱신 규칙(결정 12)
  - [architecture.md](../architecture.md): 외부 연동 표에 Jira 연결 목록 설정, 모듈 표에 option APIs
  - `CONTEXT.md`: 옵션 API 용어
  - ADR-0042
- DB(데이터만, 스키마 변경 없음): `V027__option_api.sql`
  - `R_CODE`에 `('OPTION_SOURCE', 'API', 'API로 가져오기')`
  - `R_INPUT_TYPE_ATTR_DEF`에 Dropdown·Button의 `option_api_key` 행
  - 인자 `option_api_param.<name>`은 Checkbox `action_param.*`처럼 정의 행을 두지 않는다
- Backend
  - `app/option_apis/`
    - `registry.py`: 레지스트리. Checkbox 플러그인 레지스트리와 같은 모양(키, 이름, 인자 선언, `run(params, ctx) -> list[(value, label)]`)이고, 인자 선언에 종류(일반 / Jira 연결)를 더한다.
    - `jira.py`: 위 3개
    - `dev_fake.py`: 로컬용 가짜. 가짜 Jira 연결 2개를 포함한다.
  - `app/config.py`: Jira 연결 목록. `JIRA_INSTANCES=JIRA_A,JIRA_B,…`(연결 키 목록)와 키마다 `JIRA_A_URL`, `JIRA_A_NAME`(화면 표시 이름), `JIRA_A_TOKEN`(`at.sec` PAT)이다(사용자 확인 2026-12-03). 목록에 있는 키의 URL이나 토큰이 없으면 시작할 때 오류로 멈춘다. 기존 Checkbox용 `JIRA_BASE_URL`·`JIRA_TOKEN`은 그대로 둔다.
  - `app/main.py`: 설정이 있을 때 Jira 옵션 API 등록
  - `app/engine/draft_validator.py`: 출처가 API일 때 다음을 검사한다.
    - `option_api_key` 필수, 없는 옵션 API, 선언하지 않은 인자, 빠진 필수 인자
    - `{{in.*}}` 참조 규칙(단일 값 Input만, Item 규칙)
    - Jira 연결 인자: 고정 값이 설정에 있는 키인지, 참조 Input이 Jira 목록 Input인지
    - 기본값 출처
    - `option_query_id`나 정적 옵션과 함께 쓰면 거부
  - `app/services/runtime.py`: `options()`와 `depends_on()`에 API 분기 추가. 인자 템플릿을 화면의 현재 값으로 채운다.
  - `app/api/runtime.py`(`POST /runtime/options`)와 ADMIN 옵션 API 테스트: **Jira를 부르는 동안 DB 연결을 잡지 않는다.** 정의와 참조 값을 읽는 단계와 옵션 API를 호출하는 단계를 나눈다. 앞 단계가 끝나면 연결을 풀에 돌려주고, 그다음 호출한다. 두 경로는 읽기 전용이라 이렇게 나눠도 된다. 지금은 `get_conn`(`db.py`)이 handler가 끝날 때까지 연결을 잡는다(P9zp, [ADR-0034](../adr/0034-commit-before-response-and-after-commit.md)). 그래서 API 출처일 때만 이 의존성을 쓰지 않도록 구조를 잡는다. 쿼리 출처는 지금처럼 연결 안에서 실행한다.
  - `app/services/registrations.py`: 저장 때 재확인에 API 출처를 추가한다. 결정 8의 결과 재사용과 연결별 실패 기억도 여기서 한다. 저장 확인은 저장 트랜잭션 안에서 "저장 후 값"으로 해야 하므로, 이 경로는 연결을 잡은 채 호출한다(위험 참조).
  - `app/api/`: ADMIN이 고를 옵션 API 목록 조회(Checkbox 플러그인 목록 API 옆), ADMIN 옵션 API 테스트(결정 11). 테스트의 키·인자 검사는 `draft_validator`와 같은 함수를 쓴다.
  - `.env.example`, `docker-compose.yml`: 설정 예시
- Frontend
  - `features/systems/PropertyPanel.tsx`: 출처 선택지 "API로 가져오기", 옵션 API 선택, 인자 입력
    - 일반 인자: 템플릿 입력
    - Jira 연결 인자: "고정(설정된 Jira 중 선택) / 사용자 선택(같은 System의 Jira 목록 Input 중 선택)" 선택 칸
  - `definitionModel.ts`, `reviewModel.ts`, `settingSummary.ts`, `labels.ts`: API 출처 표시와 Draft 모델
  - `features/systems/PreviewPane.tsx`: API 출처 칸의 목록을 ADMIN 옵션 API 테스트로 조회한다. 템플릿은 미리보기의 현재 값으로 채운다(결정 11).
  - `features/registrations/InputForm.tsx`: 지금은 `option_source === "QUERY"`일 때만 `loadOptions`를 넘긴다(`queryOptions`). API 출처에도 넘기도록 바꾼다.
  - `components/InputRenderer.tsx`
    - 지금은 `fromQuery`(QUERY)일 때만 지연 조회 Dropdown·Button을 그린다. API 출처도 같은 경로로 그린다.
    - 모든 Dropdown에 `showSearch` + 포함 일치 필터. Button 목록 창에 검색이 없으면 같은 필터를 넣는다(구현 때 확인).
    - `useOptions`: 결정 12(현재 인자의 응답만 반영, 참조 값이 바뀌면 목록 버림, 실패하면 목록 비움). 쿼리 출처에도 적용된다.
  - `api/schema.d.ts`: `make gen-api`
- 바뀌지 않는 것: 테이블 구조, Sub Category(Item Type)와 그 목록 쿼리, Owner View, 값 목록 SQL·외부 조회 API(값은 문자열이라 그대로), 상태 엔진, Query executor(옵션 API는 SQL이 아니어서 실행기를 거치지 않는다. 우회 경로가 아니라 별도 출처다), Checkbox `jira_project_admin` 플러그인과 그 설정.

**완료 기준**
- S8 정의
  - Dropdown과 Button에서 "API로 가져오기"를 고르고, 등록된 옵션 API와 그 인자를 적어 Draft 저장·발행할 수 있다.
  - Draft 저장 때 다음 경우를 각각 거부한다(오류 코드는 api.md에 정한다):
    - 옵션 API를 고르지 않음
    - 없는 옵션 API
    - 선언하지 않은 인자
    - 빠진 필수 인자
    - 다중 선택 Button이나 다른 Item Section의 Input을 `{{in.*}}`로 참조
    - API 출처인데 기본값 출처가 STATIC·QUERY(`DEFAULT_SOURCE_MISMATCH`)
    - Jira 연결 인자에 설정에 없는 고정 키를 적음
    - Jira 연결 인자가 Jira 목록 Input이 아닌 Input(정적 목록, 쿼리, Text)을 참조함
  - 운영 설정에서는 `dev_*` 옵션 API가 목록에 나오지 않는다.
- 입력 화면
  - 참조하는 Input(`{{in.*}}`)이 비어 있으면 그 칸은 비활성이다.
  - 값이 있으면 목록을 열 때 서버가 옵션 API를 화면의 현재 값(저장 전 값 포함)으로 호출해 목록을 보여준다.
  - 1000개가 넘는 결과도 잘리지 않는다.
  - 목록 조회(`/runtime/options`, ADMIN 옵션 API 테스트)는 옵션 API를 부르는 동안 DB 연결을 잡고 있지 않다.
  - Dropdown에 `ab`를 입력하면 label에 `ab`가 들어간 항목(대소문자 무시)만 남는다. 정적·쿼리 Dropdown도 같다.
  - 옵션 API가 실패하면 목록 대신 오류 메시지가 나온다. 설정에 없는 Jira 키, 없는 Project, 타임아웃, 인증 실패 각각.
  - Jira 종류 → Project(단일) → Issue Type(다중 Button) 흐름으로 고르고 저장할 수 있다.
    - 공통 Section에서 된다.
    - User Defined Item별 Input Group에서도 된다. Item 2개가 서로 다른 Jira를 쓰면 각 Item의 Project 목록은 그 Item의 Jira로 조회된다. 한 Item의 Jira를 바꿔도 다른 Item의 목록은 바뀌지 않는다.
    - Jira 연결 인자가 고정이면 Jira 선택 칸 없이 바로 Project 목록이 나온다.
  - 후보 목록 갱신(결정 12, 쿼리 출처도 같음)
    - Jira A로 조회 중에 B로 바꾸고 다시 열면, A의 응답이 B보다 늦게 와도 목록은 B의 결과다.
    - 참조 Input 값을 바꾸면 이전 목록이 보이지 않고, 다시 열 때 새로 조회한다.
    - 조회가 실패하면 이전 목록이 남지 않고 오류만 보인다.
    - 상위 값을 바꿔도 이미 고른 하위 값은 화면에서 지워지지 않는다.
- S8 미리보기
  - 샘플 Project를 고른 미리보기에서 API 출처 칸을 열면, 저장하지 않은 정의(옵션 API·인자)로 목록이 나온다. 참조 Input에 미리보기에서 입력한 값을 쓴다.
  - ADMIN 옵션 API 테스트는 없는 옵션 API, 선언하지 않은 인자, 빠진 필수 인자, 설정에 없는 Jira 키를 400으로 거부하고, 호출 실패는 오류로 돌려준다. ADMIN이 아니면 403이다.
- 저장(결정 8)
  - 바뀐 API 출처 칸의 값이 목록에 없으면 `NOT_IN_OPTIONS`로 막는다.
  - 호출이 실패하면 `OPTIONS_UNAVAILABLE`로 막고, 아무것도 저장하지 않는다.
  - Project만 바꾸고 Issue Type을 그대로 둔 저장은, Issue Type이 새 Project에 없으면 막힌다. Issue Type 칸 자체는 바뀌지 않았지만 참조하는 Input이 바뀌었기 때문이다.
  - 그 칸과 그 칸이 참조하는 Input이 모두 바뀌지 않았으면 옵션 API를 호출하지 않는다. Jira가 내려가 있어도 관계없는 칸의 저장은 된다.
  - 같은 옵션 API·같은 인자는 저장 한 번에 1번만 호출한다. 예를 들어 공통 Section의 Project를 바꾸면, 그것을 참조하는 Issue Type 칸이 Item 5개에 있어도 Jira 호출은 1번이다.
  - 한 저장 안에서 Jira A 호출이 타임아웃이면, 같은 저장의 다른 A 호출은 부르지 않고 `OPTIONS_UNAVAILABLE`이 된다.
  - Jira가 내려가 있으면, API 출처 칸에 값이 있는 원본에서 값을 불러오는 저장은 `OPTIONS_UNAVAILABLE`로 막힌다.
  - Jira가 내려가 있어도 API 출처 칸의 값을 비우는 저장은 된다.
  - Jira가 내려가 있어도 API 출처 칸이 있는 Item을 삭제하는 저장은 된다.
- 기존 테스트가 그대로 통과한다.

**테스트 (저장 재확인과 Draft 검증은 먼저 쓴다)**
- `tests/unit/test_option_api_jira.py`: 가짜 HTTP로 Project·Issue Type 변환, 404·401·타임아웃 처리, 설정에 없는 Jira 키
- `tests/unit/test_draft_validator*.py`: 위 Draft 거부 경우(Jira 연결 인자 포함)
- `tests/db/test_runtime_options*.py`: 가짜 옵션 API로 다음을 확인한다.
  - 조회와 템플릿 바인딩
  - 참조 칸 빔(`INPUT_EMPTY`)
  - 1000개 넘는 결과
  - Item Section에서 Item마다 그 Item의 Jira 값으로 바인딩
  - 고정 Jira 연결
- `tests/db/test_registrations*.py`: 저장 재확인. 다음을 확인한다.
  - 목록에 없음, 호출 실패
  - 상위 값만 바뀜(하위 칸 재확인)
  - 그 칸과 참조 Input이 모두 바뀌지 않음(호출 안 함)
  - 호출 실패 중에 값 비우기, Item 삭제(저장됨)
  - 같은 인자의 재사용: 호출 횟수를 세는 가짜 옵션 API로 Item 여러 개가 같은 인자를 쓸 때 1번
  - 연결별 실패 기억: 타임아웃을 내는 가짜 Jira 연결에서 두 번째 호출 없음
  - 값 불러오기 중 호출 실패(막힘)
- `tests/db/test_runtime_options*.py`(추가): 가짜 옵션 API 안에서 풀의 사용 중 연결 수를 확인해, 호출하는 동안 연결을 잡지 않는다는 것을 확인한다
- `tests/db/test_admin_option_api_test*.py`: ADMIN 옵션 API 테스트(정상, 거부 4가지, 호출 실패, ADMIN 아님 403)
- Vitest
  - PropertyPanel: 출처 전환, 옵션 API·인자 입력, Jira 연결 인자의 고정/사용자 선택, 후보 Input은 Jira 목록 Input만
  - InputRenderer: 포함 일치 필터, API 출처 비활성·조회
  - `useOptions`(결정 12): 순서가 뒤바뀌어 도착한 두 응답(늦은 이전 응답을 버림), 실패 후 목록 비움, 참조 값 변경 후 이전 목록 없음, 고른 값 유지. 쿼리 출처로도 한 번 확인한다.
  - InputForm: API 출처 칸에 `loadOptions`가 연결되어 목록이 조회된다.
  - PreviewPane: API 출처 칸이 ADMIN 옵션 API 테스트를 미리보기 값으로 호출한다.
- E2E: 가짜 옵션 API로 진행한다.
  1. S8에서 User Defined Item별 Input Group에 Jira·Project·Issue Type을 정의하고 발행한다.
  2. 입력 화면에서 Item 2개를 추가하고, 각각 다른 Jira를 고른다.
  3. 각 Item에서 Project를 필터 입력으로 고르고, Issue Type을 여러 개 고른 뒤 저장한다.
  4. 다시 열었을 때 Item마다 값이 맞는지 확인한다.

**위험**
- **외부 호출이 저장을 막는다**: Jira 장애 때 API 출처 칸을 바꾼 저장이 실패한다(결정 8, 사용자 수용). 오류 메시지에 어느 Jira가 실패했는지 넣는다.
  - 값 불러오기도 막힌다. 불러오기는 모든 칸을 바뀐 칸으로 보기 때문이다. 장애가 끝난 뒤 다시 하라고 안내한다.
- **저장 중 DB 연결 점유(수용)**: 저장 확인은 저장 트랜잭션 안에서 해야 하므로, 저장은 Jira를 부르는 동안 연결을 잡고 있다. 풀 최대는 10이다(`DB_POOL_MAX`).
  - 결정 8의 재사용과 연결별 실패 기억으로, 저장 한 번이 잡는 시간은 Jira 연결 1개당 5초 정도로 묶인다.
  - 저장은 목록 열기보다 훨씬 드물다. 그래서 위험은 작다고 보고 받아들인다.
  - 가장 자주 불리는 목록 조회는 연결 없이 호출한다(범위 참조).
- **트랜잭션 경계 변경**: 목록 조회 경로에서 연결을 먼저 돌려주는 구조는 P9zp의 트랜잭션 경계 규칙을 건드린다. 읽기 전용 경로에만 적용하고, 독립 검토 대상에 넣는다.
- **설정과 데이터 어긋남**: 설정에서 Jira 키를 지우거나 바꾸면, 그 키를 저장한 Registration의 하위 칸은 다음 저장 때 재확인이 실패한다. 키는 바꾸지 않는 것을 원칙으로 하고 architecture.md에 적는다.
- **응답 크기와 속도**: Project가 수천 개이면 목록을 열 때마다 Jira를 호출한다. 캐시는 이번 범위가 아니다. 로컬 가짜 API로 5000개 응답 시간을 재서 기록하고, 문제가 되면 따로 다룬다.
- **타임아웃은 호출 전체의 상한이 아니다(수용, 독립 검토)**: 5초는 응답을 기다리는 동작 하나마다 걸리고 DNS 조회에는 걸리지 않는다. 그래서 위 "Jira 연결 1개당 5초"는 대략의 값이다. 전체 상한을 따로 두려면 별도 스레드나 다른 HTTP 라이브러리가 필요해 이번 범위에서 하지 않는다. 회사 환경에서 실제 지연을 확인한다.
- **Jira 장애 때 요청 스레드 점유(수용, 독립 검토)**: 목록 조회는 DB 연결은 잡지 않지만 요청 처리 스레드는 호출 동안 잡는다. 장애 중 목록 열기가 몰리면 다른 요청도 느려질 수 있다. 현재 사용 규모에서는 받아들인다.
- **토큰 보호(독립 검토 반영)**: Jira가 redirect하면 따라가지 않고 실패로 본다(따라가면 토큰이 다른 주소로 간다). Project 키 `.`·`..`는 URL 인코딩으로 막히지 않아 다른 경로를 부르게 되므로 호출하지 않고 실패로 본다.
- ADMIN 시험 호출(`/admin/option-apis/test`)은 `revisionId`가 그 Project의 것인지 확인하지 않는다. ADMIN 전용이고 문맥 정보로만 쓰여 그대로 둔다(독립 검토).
- **실제 Jira 확인은 회사 환경에서만** 된다. 로컬 테스트는 가짜 HTTP 응답에 기댄다. 필드 모양은 회사 Jira에서 확인했지만(위), 오류 응답(401, 타임아웃)과 실제 연결은 배포 후 회사 환경에서 확인한다. `at.sec`이 볼 수 없는 Project는 목록에 나오지 않고, `/project/{key}`는 404가 된다(없는 Project와 같은 실패 메시지).

**배포**: 백엔드·프론트를 함께 배포한 뒤 `V027`을 적용한다(코드에 "API로 가져오기" 코드 행이 없으면 S8 선택지에 안 나올 뿐 깨지지 않는다. 구현 때 순서를 다시 확인한다). 회사 환경에 Jira 연결 설정을 넣기 전에는 Jira 옵션 API가 등록되지 않는다.

**되돌리기**
- **API 출처 Input을 한 번이라도 발행한 뒤에는 코드를 이전 버전으로 되돌리지 않는다.** 되돌릴 때는 Jira 연결 설정을 빼는 방법만 쓴다. 설정을 빼면 발행된 API 출처 Input은 목록 조회와 저장 재확인이 실패한다. 값은 그대로 남는다.
- 이전 코드가 위험한 이유: 이전 백엔드는 `option_source=API`를 모른다. 그래서 두 가지 일이 생긴다.
  - `_static_options`가 `None`(STATIC 아님)이 되어 목록 검사를 건너뛰고, `_query_options`도 거짓이라 재확인도 없다. 즉 **아무 값이나 저장된다.**
  - 목록 조회는 API 분기가 없어 실패한다.
- API 출처 Input을 발행하기 전이라면 코드 롤백도 된다. 단, `V027`로 넣은 `R_CODE` 행(`OPTION_SOURCE`/`API`)도 함께 지운다.
  - S8은 출처 선택지를 이 코드 행에서 읽는다(`PropertyPanel.tsx`의 `codes.OPTION_SOURCE`).
  - 이전 Draft 검증(`draft_validator.py`)은 `option_source`가 STATIC·QUERY가 아니어도 막지 않는다.
  - 그래서 행이 남아 있으면 이전 화면에서 API 출처를 골라 검사 없이 발행할 수 있다.
- 같은 이유로 배포 순서는 반드시 코드 먼저, `V027` 나중이다.

**검증**: 위 테스트, `verify.py focused` + 관련 `tests/db`, `make gen-api`(테스트 경로 추가), 화면은 1440 / 1100 / 820 px 확인, 단계 완료 때 `verify.py full`과 단계 완료 기준의 E2E. 마이그레이션과 저장 검증(registrations)을 건드리므로 `REVIEW REQUIRED` 대상이고, 독립 검토를 제안한다.

**정한 것(사용자 확인 2026-12-03)**
1. Jira 연결 설정은 `JIRA_INSTANCES` + 키별 `_URL`·`_NAME`·`_TOKEN` 환경 변수다.
2. 기존 Checkbox `jira_project_admin`과 그 설정(`JIRA_BASE_URL` 1개)은 바꾸지 않는다.
3. Issue Type 목록에서 하위 작업(subtask) 타입은 뺀다.
4. Jira 연결 인자가 Jira 목록이 아닌 Input을 참조하면 Draft 저장을 409 `RULE_VIOLATION` `JIRA_REF_NOT_LIST`로 막는다.
5. 목록 조회(`/runtime/options`, 옵션 API 테스트)에서 옵션 API 호출이 실패하면 502 `OPTION_API_FAILED`다. 메시지에 실패한 Jira 이름을 넣는다. 쿼리 오류(422 `QUERY_REJECTED`)와 구분해 화면이 설정 문제와 외부 장애를 다르게 안내하게 한다.
