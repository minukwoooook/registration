# 구현 계획

용어는 [CONTEXT.md](../CONTEXT.md), 규칙은 [spec.md](spec.md), 구성은 [architecture.md](architecture.md)를 따른다. 이 문서는 **무엇을 어떤 순서로 만들고, 각 단계를 어떻게 통합 테스트할지**만 다룬다.

## 진행 방식

- **환경 셋업(P0)을 먼저 끝낸 뒤** 기능 단계(P1~P10)를 진행한다. Airflow 배치 연동(P11)은 회사 환경에 Backend·DB가 올라간 뒤 따로 진행한다.
- 각 단계는 DB · Backend · Frontend를 함께 만드는 **세로 조각**이다. 단계가 끝나면 docker compose로 전체를 띄워 통합 테스트를 통과해야 다음 단계로 넘어간다.
- 단계마다 마이그레이션 파일을 하나 이상 추가한다(`V00N__<단계>.sql`). 앞 단계의 테이블은 뒤 단계에서 필요한 만큼만 확장한다.
- 설계 문서와 다르게 구현해야 하는 것이 생기면 먼저 문서를 고친다. 되돌리기 어려운 결정이면 ADR을 추가한다.
- 각 단계의 화면은 [screens.md](screens.md)가 가리키는 캔버스 시안 보드(PM 최종안, ADMIN 페이지)를 기준으로 구현한다. 시안에 없는 부분은 같은 톤으로 만든다. P9d부터 색·글꼴·크기·배지 모양은 [design/ui-guide.md](design/ui-guide.md)를 따른다. 뒤 단계 기능이 들어갈 자리(추천 카드, [다른 등록에서 불러오기] 등)는 그 단계에서 채운다.
- 아래 **결정 필요** 항목(D1~D10)은 표시한 단계를 시작하기 전에 정한다.

```mermaid
flowchart LR
    P0[P0 환경] --> P1[P1 기반]
    P1 --> P2[P2 System 정의]
    P1 --> P3[P3 Project]
    P2 --> P4[P4 Registration 기본]
    P3 --> P4
    P4 --> P4a[P4a 화면 시안 정렬]
    P4a --> P4b[P4b 입력 정의 구조 정리]
    P4b --> P5[P5 Registration 확장]
    P5 --> P6[P6 선후행 · Link]
    P6 --> P7[P7 기본 System · 추천 · 알람]
    P7 --> P8[P8 Health Check]
    P7 --> P9[P9 일괄 적용 · 비교 · View]
    P8 --> P10[P10 이관 준비]
    P9 --> P9a[P9a System Group]
    P9a --> P9b[P9b 허브 화면 정리]
    P9b --> P9c[P9c System 편집 정리]
    P9c --> P9d[P9d 디자인 적용]
    P9d --> P10
    P10 --> P11[P11 배치 연동 · Airflow]
```

### 단계 완료 기준 (모든 단계 공통)

1. 빈 DB에서 `make db-reset`으로 모든 마이그레이션과 stub·seed가 적용된다.
2. DB 규칙 검사(식별자 30자, 19c 금지 기능)를 통과한다.
3. Backend 단위·DB 통합 테스트, Frontend 컴포넌트 테스트가 통과한다.
4. 그 단계의 **통합 테스트 시나리오**가 compose 환경에서 E2E로 통과한다. 앞 단계 시나리오도 다시 통과한다(회귀).
5. 문서와 달라진 점이 있으면 문서에 반영했다.

## 저장소 구성 (P0에서 만든다)

```
docker-compose.yml     oracle · db-init · backend · frontend
Makefile               up, down, db-reset, test, e2e, job, lint
db/
  migrations/          V001__base.sql … (회사 환경에도 그대로 적용)
  dev/                 외부 테이블 stub, V_ View, seed (로컬 전용)
  tools/               마이그레이션 적용기, DB 규칙 검사
backend/
  app/                 api/ · auth/ · repositories/ · services/ · engine/ · jobs/ · actions/
  tests/               unit/ · db/
frontend/
  src/                 app/ · api/ · components/ · features/<화면>/
  dev-shell/           포털 대신 사용자 ID를 고르고 앱을 iframe으로 띄우는 페이지
e2e/                   Playwright 시나리오 (단계별 폴더)
scripts/               run-job.sh (Airflow 대신 /internal/jobs/* 호출)
```

## 테스트 전략

| 층 | 도구 | 대상 |
|---|---|---|
| DB | 적용기 + 검사 스크립트 | 빈 DB에서 전체 적용, 식별자 30자, 금지 기능(JSON 타입, SQL 매크로 등) grep, View 조회 |
| Backend 단위 | pytest | DB 없이 도는 순수 로직: 상태 판정, 누락 수, 지원 기간 기본값, 연결 매칭, 추천, 칸 우선순위, Revision 정규화, 쿼리 검증 |
| Backend DB 통합 | pytest + XE 컨테이너 | Repository, 트랜잭션 단위 서비스(값 저장 → Link 동기화 → 상태 → 이력), API(httpx TestClient) |
| Frontend | Vitest + Testing Library + MSW | 입력 렌더러, 폼 변경 추적, 화면 상태(URL 쿼리) |
| 통합(E2E) | Playwright | compose 전체. dev-shell에서 사용자를 골라 화면을 조작하고, 필요하면 DB를 직접 조회해 확인 |
| 배치 | `scripts/run-job.sh` + pytest | 날짜를 고정하고 내부 API 호출 후 결과 테이블 확인 |

- **시각 고정**: DONE, D-N, 기한 지남은 날짜에 의존한다. Backend의 "오늘"은 clock 모듈 한 곳에서만 얻고, 로컬에서는 고정할 수 있게 한다(D7).
- **테스트 데이터**: seed는 화면 확인용 기본 시나리오(A칩 등)만 둔다. E2E 시나리오는 시작할 때 API로 필요한 데이터를 만들고, 스위트 시작 전에 DB를 초기화한다.

---

## P0. 환경 셋업

**목표**: `make up` 한 번으로 DB · Backend · Frontend가 뜨고, 세 층이 연결된 것을 E2E로 확인한다.

**DB**
- compose `oracle`: `gvenzl/oracle-xe:21`, PDB `XEPDB1`, 앱 계정 생성, 데이터 볼륨, healthcheck.
- 마이그레이션 적용기(D2): `db/migrations`의 미적용 파일을 순서대로 실행하고 `SCHEMA_VERSION`에 기록한다. `db-init` 서비스가 적용기 → `db/dev` stub → seed 순으로 실행한다.
- `V001__base.sql`: `SCHEMA_VERSION`, `CODE`(최소한 `ADMIN_TEAM` 그룹).
- `db/dev`: `V_HR_USER`, `V_ERP_PROJECT`, `V_ERP_MILESTONE`, `PRODUCT_TYPE`, 메일 발송 테이블의 stub(D8)과 `V_` View. seed: PM 사용자 2명, ADMIN 사용자 2명, Product Type 3종.
- DB 규칙 검사 스크립트(식별자 30자, 금지 기능).

**Backend**
- FastAPI 골격, 환경 변수 설정(DSN, 계정, 내부 API 토큰), python-oracledb thin 동기 풀.
- **트랜잭션 헬퍼**: 요청 하나를 연결 하나·트랜잭션 하나로 묶는다. 이후 "원래 작업과 같은 트랜잭션에서 Link 동기화·상태·이력"을 이 위에서 구현한다.
- 공통: camelCase 응답 모델 기반 클래스, 오류 응답 형식(`code`, `message`, `fields`), clock 모듈, 로깅.
- auth adapter 최소판: `X-User-Id` → `V_HR_USER` 조회 → `ADMIN_TEAM`이면 ADMIN. `GET /api/v1/me`.
- pytest 구성: 테스트용 스키마(D9), DB fixture.

**Frontend**
- Vite + React + TypeScript, Ant Design, React Router, TanStack Query, ESLint/Prettier, Vitest.
- API 클라이언트: 메모리에 보관한 사용자 ID를 `X-User-Id`로 붙이고, 오류 응답을 공통 처리한다(D4).
- 전역 레이아웃 골격: 상단 가로 메뉴, 사용자 이름·팀, 라우트 변경 시 `postMessage`로 경로 알림.
- dev-shell: 사용자 선택 → 앱을 iframe(고정 높이)으로 띄움.

**브라우저 확인 (Claude Code)** — 설정 완료
- Claude Code가 WSL 안의 헤드리스 Chromium으로 화면을 직접 열어 클릭·입력·스크린샷·콘솔 에러를 확인한다. `e2e/`의 Playwright 시나리오와는 별개인 개발 보조 도구다.
- Playwright MCP `@playwright/mcp@0.0.83`을 user 범위로 등록한다. 옵션은 `--headless --browser chromium`이다.
  ```bash
  sudo npx playwright install-deps chromium                        # Chromium용 OS 라이브러리 (별도 터미널에서 실행)
  npx @playwright/mcp@0.0.83 install-browser chrome-for-testing    # MCP 버전에 맞는 브라우저 빌드
  claude mcp add playwright -s user -- npx -y @playwright/mcp@0.0.83 --headless --browser chromium
  ```
- 기본값(`chrome` 채널)은 설치되지 않은 Google Chrome을 찾으므로 `--browser chromium`을 붙인다.
- MCP는 버전마다 필요한 브라우저 빌드가 다르다. 그래서 버전을 고정하고, 올릴 때는 새 버전으로 `install-browser`를 먼저 실행한다.
- sudo는 `!` 프롬프트에서 비밀번호를 받지 못하므로 별도 터미널에서 실행한다.

**통합 테스트**
- 빈 볼륨에서 `make up` → `SCHEMA_VERSION`에 V001이 기록된다. `make db-reset`을 두 번 실행해도 결과가 같다.
- dev-shell에서 PM을 고르면 이름·팀이 보이고 `ADMIN ▾`이 없다. ADMIN을 고르면 `ADMIN ▾`이 보인다.
- `make test`, `make e2e`, `make lint`가 모두 돈다.

---

## P1. 기반: 권한 · 기준 데이터 · ADMIN Query 실행기

**목표**: 이후 모든 단계가 기대는 권한 경계와 **쿼리 실행기(보안 경계, ADR-0005)**를 먼저 완성한다.

**DB** (`V002`)
- `CODE` 전체 그룹 seed(`SYSTEM_YN='Y'`: SCOPE, INPUT_TYPE, REG_STATUS, REG_ORIGIN, VALUE_SOURCE, REUSE_MODE, ACTION_TYPE, EVENT_TYPE, QUERY_PURPOSE 등).
- `ADMIN_QUERY`, `SUBCAT_TYPE`, `INPUT_TYPE_ATTR_DEF`(+ 4개 타입의 속성 정의 seed), `PROJECT_ATTR_DEF`.
- `db/dev`: Block·Label 목록 stub 테이블.

**Backend**
- `/admin/*` 권한 검사(403 `FORBIDDEN`), `GET /lookups`.
- **query executor**: SELECT/WITH 한 문장만 허용, 바인드 변수 화이트리스트, 타임아웃 5초(`call_timeout`), 최대 1000행(`truncated`), 용도별 결과 컬럼 검사, 위반은 422 `QUERY_REJECTED`. System 문맥이 필요한 검사(P System의 `:revision`, `:in_*` 대상)는 검사 함수의 자리만 두고 P2에서 채운다.
- `/admin/queries` CRUD + `POST /admin/queries/test`, 참조 중 삭제 409(P1에서는 Sub Category 타입의 목록 쿼리 참조, Input 참조는 P2부터). 테스트 실행의 샘플 Project 선택은 P3에서 연결한다.
- `/admin/subcat-types`, `/admin/project-attr-defs`, `/admin/codes`(`SYSTEM_YN='Y'`는 409).

**Frontend**
- ADMIN 라우트 가드와 권한 없음 화면, `ADMIN ▾` 메뉴, ADMIN 전환 버튼 줄.
- **쿼리 편집기 컴포넌트**(SQL 입력, [테스트 실행], 결과 표·오류 표시). 이후 옵션·기본값·Action·Health Check에서 재사용한다.
- S11 기준 정보: Sub Category 타입, Project 확장 속성, 코드 탭(팀별 과제명 탭은 P3).

**테스트 중점**: 실행기 단위 테스트를 가장 촘촘히 한다. DML·DDL·PL/SQL 블록, 여러 문장, 주석·문자열 안의 키워드, 화이트리스트 밖 바인드, 타임아웃, 1000행 초과, 결과 컬럼 누락.

**통합 테스트**
- ADMIN이 Block 타입을 만들고 목록 쿼리를 [테스트 실행]하면 stub의 Block 목록이 보인다.
- `DELETE FROM …`이나 `:foo` 바인드는 422와 사유를 보여준다.
- PM이 `/admin/settings`에 들어가면 권한 없음 화면이 보이고, API를 직접 부르면 403이다.
- `SYSTEM_YN='Y'` 코드는 화면에서 읽기 전용이고, API로 바꾸려 하면 409다.

---

## P2. System 정의와 버전 (ADMIN)

**목표**: ADMIN이 System과 Input을 정의하고 Draft → 발행까지 할 수 있다. (선후행 연결 설정은 P6, 일괄 적용은 P9)

**DB** (`V003`)
- `SYS_SYSTEM`, `SYS_OWNER`, `SYS_VERSION`, `SYS_SECTION`, `SYS_SECTION_VER`, `SYS_INPUT`, `SYS_INPUT_VER`, `SYS_INPUT_ATTR`, `SYS_INPUT_OPTION`.

**Backend**
- `/admin/systems` 목록·생성·조회·수정·삭제, owners. (등록 건·참조 검사는 해당 테이블이 생기는 P4·P6에서 추가)
- **versioning**: Draft 생성(최신 발행 버전 복사), 조회, 전체 저장, 폐기(Draft에서 새로 만든 논리 Section·Input 삭제), 발행(변경 요약), `PATCH /admin/versions/{vid}/display`, 버전 목록.
- Draft 검증: Sub Category 없는 System은 Section 1개(P4b에서 "공통 Section 항상 1개, 목록형 Sub Category Section은 타입별 1개"로 바꿈), P System에 Block·Label 금지, 타입·Section·Sub Category 변경 금지, 쿼리 문맥 검사(P System의 `:revision`, `:in_*`는 단일 값 Input만, 다른 Item Section 참조 금지), Action Checkbox·Link Input의 기본값 금지.

**Frontend**
- **입력 렌더러 컴포넌트**(Text, Dropdown, Button, Checkbox): 이 단계에서는 미리보기용 표시만 한다. P4에서 같은 컴포넌트로 입력 폼을 만든다.
- S7 System 목록(이 단계의 열만).
- S8 System 편집: Draft 줄(저장 안 됨/저장됨, 변경 건수, 떠날 때 경고, 발행 전 변경 요약), 기본 정보 탭, 입력 정의 3단 편집기(트리, 미리보기, `INPUT_TYPE_ATTR_DEF` 기반 속성 패널, 쿼리 편집기), 버전 탭(목록만).
- 미리보기의 "샘플 Project 선택"과 옵션 쿼리 실행은 P3·P5 이후 연결한다.

**통합 테스트**
- ADMIN이 PR System을 만들고 공통 Section + Block Section, 네 가지 타입 Input, 정규식·정적 옵션·기본값을 넣어 Draft를 저장한다. 새로고침해도 그대로다.
- 발행하면 v1이 되고 변경 요약이 보인다. 최신 발행 버전의 라벨을 바로 고치면 Draft에도 반영된다.
- Input을 추가한 Draft를 폐기하면 그 Input Key를 다시 쓸 수 있다.
- P System에 Block Section을 넣거나 쿼리에 `:revision`을 쓰면 저장이 막힌다.
- 저장하지 않고 탭·화면을 떠나면 경고가 뜬다.

---

## P3. Project · Revision · 허브

**목표**: PM이 Project와 Revision을 만들고 관리한다. 허브는 Registration 없이 뼈대만 보여준다.

**DB** (`V004`)
- `PROJECT`, `PROJECT_ATTR`, `PROJECT_REVISION`, `PROJECT_TEAM`, `PROJECT_ALIAS`, `PROJECT_CODE_HIST`, `REVISION_NAME_HIST`.
- `db/dev`: 전사 Project·Milestone stub 데이터(Product Type마다 다른 Milestone 체계).

**Backend**
- `/erp/projects` 검색·조회·Revision 후보.
- `POST /projects`(Related Team은 넣지 않음. 2026-10 변경: 처음에는 생성자 팀을 넣었다), `PATCH`, `resync`(필드 선택), `PATCH /code`(다른 Project가 쓰면 409 + ID, 이력), teams, aliases, `/admin/aliases` 일괄.
- Revision 추가·수정(이름 정규화 `'evt 1'→'EVT1'`, 이름 이력, MTO)·삭제. 전사 Milestone 매칭 시 전사 이름도 정규화.
- 표시명 계산(조회자 팀 Alias → 공통명)을 screen queries 공통 함수로 둔다.
- `GET /projects/{id}/hub`: Project 정보, `erpDiff`, Revision(MTO, Milestone). System 영역은 빈 배열.
- Project·Revision 삭제(이 단계에는 Registration이 없으므로 규칙은 P4에서 완성).

**Frontend**
- 단계 표시 컴포넌트 `①Project → ②Revision → ③System`.
- S3 신규 모드(전사 검색·자동 채움, LOCAL 직접 입력) → 저장하면 상세 모드.
- S3 상세 모드: 정보 카드, "전사 값과 다름" 배지와 비교·재동기화 대화상자, 관련 팀·팀별 과제명 관리, Revision 열 머리 메뉴([이름 변경] [MTO 수정] [삭제]), [+ Revision 추가](전사 후보 먼저), 종료 전환.
- S11 팀별 과제명·관련 팀 일괄 관리 탭.

**통합 테스트**
- 전사 Project를 골라 만들고 값을 고친다. stub의 전사 값을 바꾸면 "전사 값과 다름"이 뜨고, 고른 필드만 재동기화된다.
- LOCAL Project의 코드를 이미 쓰이는 전사 코드로 바꾸면 409와 그 Project 링크가 보인다. 다른 코드로 바꾸면 `PROJECT_CODE_HIST`에 남는다.
- Revision `evt 1`을 추가하면 `EVT1`로 저장되고 전사 Milestone이 열 머리에 보인다.
- 팀 B의 Alias를 넣으면 팀 B 사용자에게 Alias로 보이고, 검색은 공통명과 Alias 모두로 된다.

---

## P4. Registration 기본: 생성 · 입력 폼 · 상태 엔진

**목표**: PM이 System을 추가하고 값을 입력하면 상태가 규칙대로 계산·저장된다. 시스템의 핵심 엔진을 이 단계에서 만든다.

**DB** (`V005`)
- `REGISTRATION`, `REG_ITEM`, `REG_VALUE`, `REG_VALUE_HIST`, `REG_EVENT_HIST`.

**Backend**
- **status engine** `compute_status(reg)`: 판정 우선순위, 누락 수(공통 필수, `MIN_ITEMS`, Item별 필수), 지원 기간 기본 종료일(PR·P MTO 규칙, KST), 상태가 바뀌면 저장 + `REG_EVENT_HIST`. Link 누락 판정은 자리만 두고 P6에서 채운다.
- **default resolver**: 값 칸이 생길 때 STATIC·QUERY 기본값을 채운다. `:in_*`가 비어 못 채운 칸은 저장 시 참조 값이 채워지고 칸이 비어 있으면 채운다. 옵션에 없는 기본값은 버리고 경고.
- `POST /registrations`(ORIGIN `MANUAL`, `changes` 포함), `GET /registrations/{id}/form`, `PATCH /registrations/{id}/values`(변경된 칸만, 정규식·옵션·4000바이트 검증, `REG_VALUE_HIST`), User Defined Item 추가·삭제(소프트 삭제, 같은 이름 재추가 시 복원), `PATCH /registrations/{id}`(지원 기간, 시작일 ≤ 종료일).
- 재계산 트리거: `CREATE`, `INPUT_CHANGE`, `ITEM_CHANGE`, `SUPPORT_PERIOD`, `MTO_CHANGE`, `REVISION_ADD`·`REVISION_DELETE`.
- 앞 단계 규칙 완성: 등록 건이 있는 System의 Scope 변경·삭제 409, 사용 중지 System은 신규 등록 불가, 미발행 System은 PM에게 숨김, Project·Revision 삭제 규칙(요청자가 지울 수 있는 건만 있으면 함께 삭제, `dryRun`).
- `GET /projects/{id}/system-candidates`(추천 없이 전체 목록, 등록 여부, 내가 담당), 허브의 공통 System·Revision 매트릭스에 등록 건 표시.

**Frontend**
- S4 기본판: 전체 System 표(이름 검색, Scope 필터, [전체 | 내가 담당], 등록된 System 흐리게) → 입력 단계(Registration 없이 폼) → 저장하면 생성 후 S5로 이동. 추천 카드와 등록 계획 패널은 P6·P7.
- S5 입력: 헤더(상태, 버전), 지원 기간(비우면 계산된 기본값·"MTO 미정" 표시), 공통 Section 폼, Sub Category Section의 Item 카드(아코디언, 접으면 요약·상태), "기본값" 배지, Input별 누락 표시, **변경 추적**(바뀐 칸만 전송), [저장].
- S3 허브: 공통 System 칩, Revision 매트릭스 칸(상태 배지, 빈 칸 `+ 추가` → System·Revision이 미리 선택된 S4).

**테스트 중점**: `compute_status`와 지원 기간 기본값은 표 기반 단위 테스트로 spec의 모든 경우를 덮는다(MTO 미정, Revision 없음, 미완료 종료, DEACTIVATED 우선 등).

**통합 테스트**
- 허브 빈 칸 `+ 추가` → S4 → 입력 단계 → 저장 → S5. 필수 2개 누락이면 INCOMPLETE, 누락 2다. 채우면 IN_PROGRESS가 되고 이벤트 이력이 남는다.
- 모든 필수에 기본값이 있는 System은 추가하자마자 IN_PROGRESS다(ADR-0012).
- Block Section `MIN_ITEMS=1`에서 Item이 없으면 누락 1. User Defined Item을 지웠다 같은 이름으로 다시 추가하면 값이 복원된다.
- 오늘을 MTO 다음 날로 고정하면 지원 종료일 기본값이 지나 DONE("미완료 종료" 포함)이 된다. MTO를 고치면 해당 PR Registration과 P Registration이 다시 계산된다.
- 두 브라우저에서 같은 Registration의 서로 다른 칸을 고쳐 저장하면 두 값이 모두 남는다(ADR-0017).
- 정규식 불일치, 4000바이트 초과는 400과 칸별 사유를 보여준다.

---

## P4a. 화면 시안 정렬

**목표**: P1~P4에서 만든 화면을 캔버스 시안(screens.md)에 맞춘다. 업무 규칙과 API 규칙은 바꾸지 않는다. 이후 단계는 처음부터 시안 기준으로 만든다.

**공통**
- 디자인 토큰 한 곳(`frontend/src/app/theme.ts`)을 Ant Design `ConfigProvider` 테마로 쓴다: 글꼴 IBM Plex Sans KR · IBM Plex Mono(코드 값), 포인트 `#1d4fa3`, 바탕 `#f4f5f7`, 카드·표 선 `#dde1e6`, 글자 `#1d232b`, 기본 13px, 입력·버튼 모서리 6px, 카드 8px. 글꼴은 npm 패키지로 번들한다(사내망에서 Google Fonts를 못 쓸 수 있음).
- 상단 메뉴: 높이 52px, 선택 메뉴는 파랑 글자 + 밑줄, 오른쪽에 "이름 · 팀".
- Registration Status 배지(둥근 알약): 지원 중 파랑 채움, 입력 필요 연주황 + 주황 테두리, 완료 회색, 비활성 점선 취소선. System 칩은 모양 기호(●/◐)와 이름을 함께 쓴다.
- 값 출처 배지: 기본값(보라), Link(파랑). 필수 누락 칸은 주황 테두리와 "필수 입력" 안내.
- 단계 표시: 원형 번호(완료 ✓ 채움, 현재 테두리, 남은 단계 회색)와 연결선, Revision·System 개수.
- 문구는 CONTEXT.md·screens.md의 용어를 따른다(시안의 "게시"는 "발행").

**화면**
- S3: Project 정보 카드(이름·코드·Product Type·진행 상태 한 줄, 메타 한 줄), 공통 System 칩, Revision별 System 표(열 머리 = Revision 이름·MTO·Milestone과 메뉴, 마지막 열 [+ Revision 추가], [System 찾기], 빈 칸 `+ 추가`).
- S4: 제목 "System 추가"와 Project/Revision, 이름 검색, [전체 | 내가 담당] 전환과 Scope 선택, 전체 System 표(선택 라디오 · System · 설명 · 담당 · 이 Revision 상태, 등록된 행은 흐리게), 오른쪽 등록 계획 패널(선택한 System → Project/Revision, PR System이면 Revision 선택, [다음]). 추천 카드와 선행 확인은 P6·P7. 이를 위해 `system-candidates`에 설명과 담당자 이름을 더한다.
- S5: 헤더 한 줄(System · Project/Revision · 상태 · 버전), 지원 기간 한 줄("비우면 MTO …"), 공통 Section은 3열 격자 카드, Sub Category Section 카드(제목 · 타입 · 최소 개수 · Item 수)와 Item 행(▶ 이름 · 상태 배지 · 값 요약, 펼치면 3열 격자), 하단 오른쪽 [저장].
- S7: 제목 "System 관리" + ADMIN 전환 버튼 + 이름 검색 + [+ System], 시안의 표 열.
- S8: [← System 목록], 헤더(이름 · Code · Scope · 담당 · 등록 수 · 발행 버전), Draft 줄(연주황 바탕), 탭 모양, 기본 정보 2열 폼.
- S11: 제목과 전환 버튼, 탭 모양.

**통합 테스트**: 컴포넌트 테스트는 바뀐 문구·동작에 맞춰 먼저 고친다. P0~P4 E2E가 모두 다시 통과한다(S4 선택 방식이 바뀌므로 P4 시나리오는 새 흐름으로 고친다). Playwright로 각 화면을 캡처해 시안과 비교한다.

---

## P4b. 입력 정의 구조 정리

**목표**: ADMIN이 Section을 의식하지 않고 Input을 추가할 수 있게 한다. 공통 Section 자동 생성, 목록형 Sub Category Section 타입별 1개, User Defined 고정 제공, Key 자동 생성([ADR-0020](adr/0020-implicit-common-section-and-list-subcat.md), spec.md "Section을 정의한다"·"Key 자동 생성").

**DB** (`V006`)
- `SUBCAT_TYPE`에 `USER_DEFINED`(LIST_QUERY_ID NULL, NEED_REVISION_YN 'N') 행을 넣는다. 이미 같은 코드가 있으면 넣지 않는다.
- 공통 Section이 없는 기존 System에 공통 Section(`common`)을 만들고, Draft와 모든 버전에 빈 공통 Section을 더한다. Input이 없는 Section은 화면과 상태 계산에 영향이 없다. 이미 공통 Section이 있는 System은 Key가 `common`이 아니어도 그대로 둔다(공통 여부는 SUBCAT_TYPE_ID가 NULL인지로 판단한다).
- `db/dev` seed: Block·Label 타입과 stub 목록 쿼리를 넣는다(지금까지는 E2E가 API로 만들었다).
- 후속(`V007`): `SUBCAT_TYPE`에 `UPPER(TYPE_NAME)` 유일 인덱스를 둔다. 이름이 겹치는 행이 이미 있으면 마이그레이션이 실패하므로, 먼저 이름을 정리한다.

**Backend**
- System 생성 시 Draft에 공통 Section을 함께 만든다.
- Draft 검증: 공통 Section 정확히 1개(삭제 불가), 같은 목록형 타입의 Section 2개 이상 금지(409 `SECTION_COUNT`). `EMPTY_DEFINITION`은 Input이 하나도 없을 때로 바꾼다.
- Draft에서 새로 만든 Input·Section은 발행 전까지 Key를 바꿀 수 있다. 발행된 Key는 바꿀 수 없다.
- `/admin/subcat-types`: 새 타입은 `listQueryId` 필수(400), `USER_DEFINED`는 이름만 수정(목록 쿼리 지정·삭제 409). 후속: 이미 있는 이름(대소문자 무시)으로 추가하거나 이름을 바꾸면 409.
- 폼 조회와 상태 엔진은 Input이 없는 Section을 뺀다.
- 바인드 이름 길이 확인: Input Key 30자일 때 `:in_<key>`(33자)가 19c 규칙과 로컬 XE에서 실행되는지 DB 테스트로 확인한다. 안 되면 문서를 먼저 고쳐 Key 한도를 27자로 줄인다.

**Frontend**
- Key 자동 생성 함수(순수 함수, Vitest로 규칙 전부 확인): 소문자화, 영문·숫자 외 → `_`, 앞 글자 보정, 30자 자르기, 중복 시 `_2`. 사용자가 Key를 고치면 더 따라가지 않는다.
- S8 입력 정의 트리: Sub Category Section이 없으면 Section 줄 없이 [+ Input 추가]만, [+ Item별 입력 그룹 추가] 대화상자(반복 기준 먼저, User Defined만 이름·Key), Key 칸 안내 문구(screens.md "입력 정의 트리").
- S11: User Defined 행은 이름만 고칠 수 있게 표시하고, 새 타입은 목록 쿼리를 필수로 받는다.
- S8 미리보기: 정적 옵션 Dropdown·Button은 목록을 펼쳐 골라 볼 수 있다(저장하지 않음). 쿼리 옵션은 그대로 실행하지 않는다(screens.md "PM 화면 미리보기").

**통합 테스트**
- ADMIN이 System을 만들고 Section을 따로 만들지 않고 Input 두 개를 추가해 발행한다. PM 입력 화면에 공통 Input 두 개가 보인다.
- 라벨 "Jira Project Key"를 입력하면 Key가 `jira_project_key`로 채워지고, Key를 고친 뒤 라벨을 바꿔도 Key는 그대로다. 발행 후에는 Key를 고칠 수 없다.
- [+ Item별 입력 그룹 추가]에서 Block을 고르면 이름 칸 없이 Section이 생기고, 같은 System에서 Block은 다시 고를 수 없다. User Defined는 이름을 넣어 두 개 만들 수 있다.
- P System에서는 Block·Label을 고를 수 없다.
- 기준 정보에서 목록 쿼리 없이 새 타입을 추가하면 막힌다. User Defined는 삭제할 수 없다.
- 후속: 기준 정보에서 이미 있는 이름("block"처럼 대소문자만 달라도)으로 타입을 추가하면 막히고, 이유가 보인다.
- 정적 옵션 3개를 넣은 Dropdown을 미리보기에서 펼치면 3개가 보이고 하나를 고를 수 있다. Draft는 "저장 안 됨"이 되지 않는다.
- P0~P4a E2E가 모두 다시 통과한다(Section을 먼저 만들던 P2·P4 시나리오는 새 흐름으로 고친다).

---

## P5. Registration 확장: 런타임 쿼리 · Action · 값 불러오기 · 이력 · 비활성화 · 삭제

**목표**: 쿼리 기반 입력과 Checkbox 검증, 입력 화면의 부가 기능을 완성한다.

**DB** (`V008`, 필요 시): 인덱스 보강 정도. 새 테이블 없음.

**Backend**
- `/runtime/options`, `/runtime/subcat-candidates`, `/runtime/action`: (System, 버전, Project, Revision) + `formValues`로 바인딩, 모두 query executor 경유.
- **action plugins**: SQL Action, 플러그인 레지스트리(플러그인이 인자 목록을 선언)와 `{{in.<key>}}` 템플릿, `GET /admin/action-plugins`, Draft 검사(없는 플러그인·선언 안 한 인자·빠진 필수 인자 400, 템플릿 문맥 422), 로컬 설정에서만 등록되는 가짜 플러그인. 실제 Jira 플러그인은 회사 환경 정보가 필요하므로 인터페이스만 만든다.
- 저장 시 Action 재실행(새로 체크한 칸, 참조 값이 바뀐 칸, COPY로 들어온 체크) → FAIL·오류인 칸만 해제하고 `invalidated`로 응답, OK면 `VERIFIED_AT` 기록.
- 저장 시 쿼리 옵션 칸(바뀐 칸, 참조 Input이 바뀐 칸)을 옵션 쿼리로 다시 확인(`NOT_IN_OPTIONS`, `OPTIONS_UNAVAILABLE`), 새로 추가·복원하는 Block·Label Item을 목록 쿼리로 확인(`NOT_IN_LIST`, `LIST_UNAVAILABLE`). 쿼리 옵션 Input의 기본값도 옵션 쿼리 결과로 거른다.
- Block·Label 원본 목록에서 사라진 Item 표시(`inSourceList`).
- 값 불러오기: `copy-sources`, `copy-preview`(Item 이름은 대상 Project·Revision의 목록 쿼리 결과와 매칭, 미매칭 수, Link 제외, Prefill 우선은 P6) → 적용은 values PATCH `source=COPY`.
- `GET /registrations/{id}/history`(값 이력 + 이벤트, 커서).
- 비활성화·해제(`MANUAL`), 삭제(PM은 `USER`·`COPY` 값이 없는 건만, ADMIN은 언제나, `dryRun`). 후행 영향 목록은 P6에서 채운다.
- 입력 폼 미리보기(S8)에 샘플 Project를 골라 옵션 쿼리를 실행하는 경로 연결: `POST /admin/queries/test`에 `binds`(`:item_name`, `:in_*`)를 더한다.

**Frontend**
- Dropdown·Button 쿼리 옵션(참조 `:in_*`가 비면 비활성, 저장 전 값 사용), 다중 선택 Button, Checkbox 즉시 검증(FAIL이면 체크 막고 메시지), 저장 후 해제된 칸 안내.
- Block·Label 후보에서 Item 고르기, "원본 목록에 없음" 경고.
- [다른 등록에서 불러오기] 대화상자(대상 선택 → 미리보기 → 덮어쓰기 확인), [변경 이력] 탭, 더보기 메뉴([비활성화/해제] [삭제] 확인 대화상자).
- S4 표에서 비활성 등록은 "비활성" 표시와 [해제].
- S8: 플러그인 Action 인자 칸(`GET /admin/action-plugins`), 미리보기의 샘플 Project 선택과 쿼리 옵션·Block 후보 실행.
- 후속(사용자 확인 중 요청): 허브의 [+ System 추가]를 하나로 합친다. S4의 Scope 표시를 "Project 공통"/"Revision별"로 바꾸고 패널이 등록 단위를 안내한다. Revision별 System은 패널의 [+ 새 Revision 추가]로 그 자리에서 Revision을 만든다.

**통합 테스트**
- `jira_key`를 입력하고 **저장하지 않은 채** Button을 누르면 그 값으로 바인딩된 목록이 뜬다. `jira_key`가 비면 버튼이 비활성이다.
- Action이 FAIL을 반환하면 체크가 막힌다. 체크 후 참조 값을 바꿔 저장했는데 서버 재실행이 FAIL이면, 그 칸만 해제되고 나머지는 저장된다.
- Block 후보에서 CPU·NPU를 고르고 stub 목록에서 NPU를 지우면 "원본 목록에 없음"이 뜬다.
- 다른 Project의 Registration에서 불러오면 이름이 같은 Item만 채워지고 미매칭 수가 표시된다. 적용된 값의 출처는 `COPY`다.
- PM은 직접 입력한 값이 있는 Registration을 지울 수 없고, ADMIN은 지울 수 있다. 이력 탭에 생성·상태·Item·값 변경이 모두 보인다.

---

## P6. 선후행 · Link/Prefill · 순차 등록

**목표**: System 간 의존과 값 재사용을 완성한다. 규칙이 가장 많은 단계이므로 단위 테스트 비중을 높인다.

**DB** (`V008`. P5는 마이그레이션이 없어 번호를 당겼다. 뒤 단계 번호도 하나씩 당긴다)
- `SYS_DEP`. (`SYS_INPUT_VER.SRC_INPUT_ID`, `REUSE_MODE`, `REG_VALUE.SRC_VALUE_ID`는 이미 있음)

**Backend**
- `PUT /admin/systems/{id}/predecessors`(순환·PR→P 금지, 연결이 남은 선행 제거 409), `dependents`, `GET /admin/graph`.
- Draft 연결 검증: 선행 목록 안의 System만, Checkbox 금지, Item→공통 금지, Item→Item은 Sub Category 타입 동일, 타입 호환(Text ← Dropdown·단일 Button, Button 다중 여부 동일).
- Scope 변경 검사에 PR→P 관계 추가, System 삭제 시 선행·연결 원본 참조 409.
- **link sync**: 선행 Registration 찾기(Scope 조합, 같은 Revision), Section 조합, Item 이름 매칭, 다중 값 순서 유지, **연쇄 전파**, Prefill은 빈 칸만, 연결 끊김 규칙(없음·DEACTIVATED·선행 목록에서 빠짐·원본 Input 없음, DONE은 유지). 동기화 시점 전부에 연결: 값 저장, 생성, Item 추가·삭제, 비활성화·해제, 삭제. 사용자 저장이 아닌 경로로 참조 값이 바뀐 Checkbox는 유지.
- status engine에 Link 누락(`PRED_EMPTY`, `PRED_DEACTIVATED`)과 트리거 `LINK_CHANGE`, `PRED_*` 추가.
- Link Input 직접 수정 400 `READ_ONLY`. 삭제 `dryRun`에 영향받는 후행 목록.
- `POST /registration-plans`(누락된 선행을 선행의 선행까지 위상 순서로), ORIGIN `PREDECESSOR`.

**Frontend**
- S8 선후행·연결 탭(선행 목록, Input 연결 표, 참조하는 후행, 참조되는 Input 수정·삭제 경고), 속성 패널의 선행 연결 설정.
- S9 의존 그래프(React Flow + dagre, 검색·Scope 필터, 경로 강조, 오른쪽 패널).
- S4 등록 계획 패널(선행 체크박스, 진행 순서) → 하위 단계 줄, [저장하고 다음] / [나중에 입력] / [이 System 제외], `plan`·`step`을 URL에 보관.
- S5: Link 배지("○○에서 연결 · 읽기 전용"), 선행 상태 배지, 누락 원인 구분(직접 입력 필요 / 선행 원인).

**테스트 중점**: link sync는 Scope 조합(P→P, P→PR, PR→PR) × Section 조합 × 끊김 사유를 표 기반으로 테스트한다. 연쇄(A→B→C)와 한 트랜잭션 안에서의 롤백도 DB 통합 테스트로 확인한다.

**통합 테스트**
- Z → A → B 체인(Z는 P, A·B는 PR)을 정의한다. 순환이나 PR→P를 지정하면 409다.
- PM이 B를 추가하면 Z·A를 함께 등록할지 묻는다. Z [저장하고 다음] → 새로고침해도 A 단계에서 이어진다 → A [나중에 입력] → B에서 Link 값이 채워져 있고 선행 배지가 보인다.
- Z 값을 바꾸면 A를 거쳐 B까지 전파되고 각 이력이 남는다. 모든 Revision의 B가 같은 값을 받는다.
- A를 비활성화하면 B가 INCOMPLETE(선행 원인)가 되고, 해제하면 돌아온다.
- Prefill 칸은 사용자가 고친 뒤에는 선행 값이 바뀌어도 그대로다.
- A를 삭제하려 하면 영향받는 B 목록이 확인 대화상자에 나온다.

---

## P7. Default System · 추천 · 알람 · 등록 현황

**목표**: 자동 등록과 추천, Milestone 알람, 그리고 이것들을 모아 보여주는 S1을 완성한다.

**DB** (`V009`)
- `PTYPE_DEFAULT_SYS`, `ALARM_RULE`, `ALARM_RULE_DAY`, `NOTI_LOG`.

**Backend**
- 기본 구성: `default-ptypes`, `product-types/{code}/defaults`, `apply-existing` 미리보기·적용.
- Project 생성 시 P Default System, Revision 생성 시 PR Default System 자동 등록(ORIGIN `DEFAULT_SYS`, `:user_id`는 생성자). 미발행·사용 중지 System은 건너뜀.
- **추천 엔진**: 기본 System 미등록, 알람 도래, 등록된 System의 후행(Scope 조합 규칙, DEACTIVATED 선행 제외). 종료 Project·사용 중지·미발행 제외, DEACTIVATED 등록은 등록됨으로 봄.
- 알람 규칙 CRUD, 알람 도래 계산(PR은 해당 Revision, P는 가장 이른 Revision의 Milestone), **`milestone-alarm` 작업**(가장 작은 N 하나, `NOTI_LOG` UK, 수신자 규칙, 수신자 팀 Alias, 딥링크).
- 메일 adapter(D8), 내부 API 토큰 검사, `scripts/run-job.sh`.
- `GET /overview`(Project·System 보기, 알림 줄, System 필터 열, 개수 정렬용 값), 허브의 추천 행·`recommendedOnly`, system-candidates의 추천 사유, "종료 제안" 배지.

**Frontend**
- S1 등록 현황: Project 기준·System 기준 보기, 전체(기본)/내 팀, 진행 중/전체, System 필터와 상태 열, 검색, 알림 줄 칩(입력 필요 → S5, 곧 등록 필요 → S4). 필터·정렬·스크롤을 URL에 보관하고 허브의 [← 등록 현황]으로 복원.
- S3 추천 칩(점선 + 사유), S4 추천 카드와 [추천 | 전체 | 내가 담당].
- S8 기본 적용·알람 탭(선행 누락 경고, 기존 Project 적용, Alarm Rule 표와 D-N 칩, 다음 발송 예정), S10 기본 구성.

**통합 테스트**
- SoC 기본 System으로 JIRA(P)와 DVFS(PR)를 지정한다. SoC Project를 만들면 JIRA가, Revision을 추가하면 DVFS가 자동 등록된다.
- 기본 목록에 System을 추가해도 기존 Project에는 자동 반영되지 않는다. [기존 진행 중 Project에 적용] 미리보기 후 적용하면 등록된다.
- 규칙(ML2, 30/14/7)을 만들고 오늘을 ML2 10일 전으로 고정해 작업을 실행하면, 수신자마다 D-14 메일 1건이 들어간다. 다시 실행해도 늘지 않는다. 등록해서 IN_PROGRESS가 되면 멈춘다.
- S1에서 알림 칩과 추천 수가 보이고, 칩을 누르면 올바른 화면으로 간다. 허브에서 [← 등록 현황]을 누르면 필터·정렬·스크롤이 복원된다.
- 종료한 Project는 추천과 알람에서 빠진다.

---

## P8. Health Check · 시스템 현황

**목표**: 지원 중인 Registration의 실제 상태를 주기적으로 확인하고 히트맵으로 보여준다.

**DB** (`V010`)
- `HEALTH_LATEST`, `HEALTH_HIST`, `JOB_RUN`(D6), 코드 그룹 `JOB_TYPE`·`JOB_STATUS`.

**Backend**
- `PUT /admin/systems/{id}/health-query`(`:user_id` 금지), `HEALTH_USE_YN`.
- **`health-check` 작업**: 대상(IN_PROGRESS + 쿼리 있음 + 사용), 연속 FAIL 횟수, 정확히 2가 될 때만 Owner에게 메일, OK·WARN이면 0, 쿼리 실행 오류는 FAIL + "체크 쿼리 실행 실패: …".
- `POST /health/{regId}/run`(동기), `POST /health/run-all`(202 + `jobId`), `GET /jobs/{jobId}`(job runner).
- `GET /health/heatmap`(칸 우선순위, Project·Revision 보기, 쓰지 않는 열 숨김, 상태별 건수), `GET /health/{regId}/history`, `purge-history` 작업(`HEALTH_HIST`·`JOB_RUN` 90일).

**Frontend**
- S8 상태 체크 탭(사용 여부, 쿼리 편집기, 샘플 등록으로 테스트, 최근 결과).
- S6 히트맵: 상태별 건수 카드(필터), 범례, 보기 전환, 필터, 고정 Project 열과 가로 스크롤, 칸 툴팁(Revision별 결과, 연속 횟수, 시각), 칸·행·열 머리 이동, [지금 체크]와 진행률.

**통합 테스트**
- 특정 Registration에 FAIL을 반환하는 쿼리를 걸고 작업을 두 번 실행하면 Owner 메일이 1건, 세 번째에는 추가되지 않는다. OK가 한 번 나오면 연속 횟수가 0이 된다.
- 쿼리가 타임아웃이면 FAIL과 "체크 쿼리 실행 실패"가 기록된다.
- 히트맵에서 PR System 칸은 Revision 중 가장 우선순위가 높은 상태를 보이고, 쿼리 없는 System은 초록("체크 없음")이다.
- [지금 체크]를 누르면 진행률이 올라가고 끝나면 히트맵이 갱신된다.

---

## P9. 버전 일괄 적용 · System 기준 화면 · 담당자 View

**목표**: 버전 전환, 여러 Registration 비교, System 담당자에게 주는 SQL 인터페이스를 완성한다.

**DB** (`V011`)
- `V_REG_SUMMARY`, `V_REG_VALUE`(`SUPPORT_END_EFF`, `IN_VERSION_YN`, 삭제 Item 제외, `UPDATED_AT` 규칙).
- 담당자 계정 권한 부여 SQL 템플릿(로컬에서는 테스트용 계정 하나로 확인).

**Backend**
- `apply-preview`·`apply`: 버전 포인터 변경, 새 Input 기본값 채움, link sync, 재계산(`VERSION_APPLY`), Checkbox 유지. 따르는 Registration이 0건이 된 옛 버전은 RETIRED(적용·Registration 삭제·발행 직후 검사).
- `GET /systems/{id}/registrations`, `GET /systems/{id}/compare`(Input Key 맞춤, 최신 라벨, "해당 버전에 없음", Item 이름 매칭, `diff`).
- `GET /admin/systems/{id}/pivot-sql`.
- **`recompute-status` 작업**(모든 Registration, `DATE`).
- S7 등록 수(진행/전체) 열.

**Frontend**
- S8 버전·일괄 적용 탭(현재 → 적용 후, 사유, 대상 선택, 적용 후 INCOMPLETE 건수), 발행 직후 이 탭으로 이동. PIVOT SQL 탭([복사]).
- S12 등록 목록(Input 열 선택을 브라우저에 기억, 체크 후 [선택 비교])과 값 비교(기준 열 전환, 차이 강조, [차이만 보기]).
- S1 System 필터의 [값 비교], S5 [다른 등록과 비교], S6 열 머리에서 S12로 이동 연결.

**통합 테스트**
- v2에서 필수 Input 하나(기본값 있음)를 추가하고 하나를 빼서 발행한다. 미리보기가 현재 → 적용 후 상태를 보여주고, 적용하면 버전이 바뀐다. 빠진 Input의 값은 `V_REG_VALUE`에 `IN_VERSION_YN='N'`으로 남는다. v1을 따르는 건이 없으면 RETIRED다.
- 세 Project의 Registration을 비교하면 기준과 다른 칸이 강조되고, 한쪽에만 있는 Item은 "Item 없음"이다.
- 복사한 PIVOT SQL을 담당자 계정으로 실행하면 가로형 결과가 나온다.
- 오늘을 이동시켜 `recompute-status`를 실행하면 기간이 끝난 건이 DONE이 되고 이벤트 이력(`DATE`)이 남는다.

---

## P9a. System Group

**목표**: System을 System Group으로 묶고, 목록과 현황 화면에서 그룹별로 거른다. 그룹은 문자열 컬럼이며 별도 테이블은 없다. 기존 System은 미분류로 두고, ADMIN이 DB에서 직접 채운다(spec.md "시스템 관리 (ADMIN) 페이지").

**DB** (`V013`)
- `SYS_SYSTEM.SYSTEM_GROUP VARCHAR2(100)`(NULL = 미분류), `R_CK_SYS_SYSTEM_GROUP`(앞뒤 공백, 공백만 있는 이름 금지).
- `V_REG_SUMMARY`, `V_REG_VALUE`에 `SYSTEM_GROUP` 추가. `db/dev/seed`에는 System이 없으므로, 로컬 snapshot(`db/dev/snapshot/snapshot.sql`)의 System에 그룹을 넣는다(일부는 미분류로 남긴다).

**Backend**
- 그룹 이름 검사를 한곳에 둔다: 앞뒤 공백 제거, 빈 값, UTF-8 100바이트, 예약값 `__NONE__`. `POST /admin/systems`(필수)와 `PATCH`(비울 수 없음, `null`은 그대로)가 같이 쓴다.
- System 응답의 `systemGroup`, `/lookups`의 `systems[].group`·`systemGroups`, `system-candidates`의 `group`.
- 그룹 판정(`__NONE__` = 미분류)을 한곳에 두고 overview와 heatmap이 같이 쓴다. `/overview?systemGroup=`: Project 보기는 행과 `counts`를 그룹 System으로 좁히고, System 보기는 그룹 System 행만 보여 준다. 알림 줄에는 적용하지 않는다. `/health/heatmap?systemGroup=`: 열과 `summary`를 좁히고 그룹 System 칸이 없는 행을 뺀다.

**Frontend**
- 그룹 자동완성(대소문자 무시 부분 일치, 같은 이름 맨 위, 새 그룹 안내, 대소문자만 다른 경고): S7 새 System 대화상자(맨 앞, 필수), S8 기본 정보(비울 수 없음). 저장 뒤 `lookups`를 무효화한다.
- S7 그룹 열·필터, S4 그룹 열·필터(전체 표만), S1·S6 그룹 필터(URL `group=`, System 필터 선택지를 그룹으로 좁히고 그룹 밖 선택은 해제, S1은 "<그룹> 그룹 System 기준" 표시).

**통합 테스트**
- 새 그룹 `Infra`로 System을 만들면 다음 생성 때 `infra` 입력에 `Infra`가 맨 위 후보로 나오고, 그대로 `infra`로 저장하면 경고 뒤 별개 그룹이 된다. 공백만, 101바이트, `__NONE__`은 400이다.
- 그룹 System이 하나만 등록된 Project에서 S1 그룹 필터를 걸면 행이 남고 건수가 그 System 기준으로 바뀐다. 그룹 System이 없는 Project는 빠진다. 미분류 필터는 그룹 없는 System만 대상이다.
- S6 그룹 필터에서 열·건수·행이 그룹으로 좁혀지고, System 필터만 걸면 지금처럼 행이 남는다.
- 담당자 계정으로 `V_REG_SUMMARY`의 `SYSTEM_GROUP`이 조회된다. DB에서 앞뒤 공백이 있는 값을 넣으면 제약으로 막힌다.

---

## P9b. 허브 화면 정리

**목표**: S3 Project 허브에서 등록된 System과 추천을 나누고, Project 공통 System과 Revision별 System을 같은 모양의 표로 보여준다(spec.md "Project 허브", screens.md S3). 업무 규칙(상태, 추천 판정)은 바꾸지 않는다. DB 변경이 없으므로 마이그레이션은 추가하지 않는다(P4a처럼 화면 단계).

**Backend**
- `GET /projects/{id}/hub`의 `commonSystems`, `revisionMatrix`, `recommendedOnly` 항목에 `group`(미분류면 `null`)과 `description`(없으면 `null`)을 더한다. 응답 구조와 정렬, 추천 계산은 그대로다. `make gen-api`로 `schema.d.ts`를 다시 만든다.
- 추천 사유(`recommend`)의 `ALARM_DUE`에 `milestoneDate`(알람 판정에 쓴 Milestone 날짜)를 더한다. 엔진의 `Reason`이 날짜를 들고, hub·system-candidates·overview가 같은 `reasons_out`으로 내보낸다. S4의 Revision 병합(`merge`)도 고른 알람의 날짜를 그대로 둔다.

**Frontend**
- 추천 사유 문구(`recommendText.reasonText`): 선행 사유를 "`<선행 이름>`(선행시스템) 등록됨"으로 바꾼다. 여러 선행이면 이름을 `, `로 잇는다. S1 System 기준 보기, S3, S4가 같은 함수를 쓴다. 알람 사유는 S3·S4용 상세 문장 함수(`alarmText(reason, revisionName?)`: `[<Revision> ]<Milestone>(<YY-MM-DD>)까지 등록 필요 · N일 남음/지남/오늘`)를 따로 두고, `reasonText`의 알람 축약형(`알람 ML2 D-N`)은 S1에만 쓴다.
- 허브 표 하나(`HubSystemTable`)를 Project 공통, Revision별, 추천 카드가 같이 쓴다(Group · System 열과 정렬·묶음이 같다).
  - 열: `System Group | System | 상태…`. 공통 표는 "상태" 열 하나, Revision별 표는 Revision마다 열(지금의 열 머리와 메뉴 그대로).
  - System 칸: 이름, 기본·선행 표시, 그 아래 설명 한 줄(줄임, `title`에 전체).
  - Group 칸: 그룹 이름, 없으면 "미분류". 정렬: Group 이름 순(미분류 마지막), 그 안은 System 이름 순. 같은 Group의 연속 행은 Group 칸 하나로 묶는다(`rowSpan`). 정렬·묶음은 순수 함수로 두고 단위 테스트한다.
  - 상태 칸: 등록된 칸은 Registration Status 배지(→ S5). 등록 안 된 칸은 회색 `+ 추가`(→ S4, System·Revision 미리 선택). 추천이어도 추천 표시를 하지 않는다.
  - 공통 표는 등록된 P System만, Revision별 표는 `revisionMatrix`만 쓴다. 공통 칩과 "추천 · 아직 어느 Revision에도 없음" 구역은 없앤다.
  - Revision별 카드 제목 옆은 "등록 N"만, [System 찾기]는 이 표만 거른다. 빈 표 안내 문구는 지금과 같다.
- 추천 System 카드: 공통의 미등록 추천, `revisionMatrix`의 미등록 추천 칸, `recommendedOnly`를 System마다 한 행으로 모은다. 추천이 없으면 카드를 그리지 않는다.
  - 제목 "추천 System · 아직 등록되지 않음 N"(N = 행 수). 열: `System Group | System | 대상 | 추천 사유`. 행 순서는 등록 표와 같다.
  - 대상: "Project 공통" 또는 Revision 이름(Revision 순서)만 쓴 점선 링크 칩. 알람이 도래한 칸은 앞에 `!`와 굵은 주황(곧 등록 필요)·굵은 빨강(기한 지남) 테두리, 툴팁에 그 대상의 사유. 누르면 미리 고른 S4.
  - 추천 사유: 한 줄에 하나. 기본 System·선행 사유는 중복 없이 한 번, 알람 사유는 대상마다 `alarmText`(PR 대상은 Revision 이름을 붙인다).
- S4 추천 카드: 알람 사유 태그를 `alarmText`(Revision 이름 없이)로 바꾼다. 색 테두리는 그대로다.
- 카드 순서: Project 공통 System → Revision별 System → 추천 System.

**테스트 (먼저 쓴다)**
- DB 통합(`test_hub_api.py`): 그룹과 설명이 있는 System, 둘 다 없는 System이 공통·매트릭스·`recommendedOnly`에 `group`·`description`으로 나온다.
- 단위(엔진)·DB 통합(`test_recommendations_api.py`): `ALARM_DUE`에 `milestoneDate`가 실린다. PR은 그 Revision의 날짜, P는 가장 이른 Revision의 날짜이고, S4의 Revision 병합에서도 고른 알람의 날짜가 남는다.
- 단위(Vitest): `reasonText`의 새 선행 문구. `alarmText`(Revision 이름 있음/없음, 남음·지남·오늘). 정렬·묶음 함수(Group 순, 미분류 마지막, 이름 순, `rowSpan`). 추천 행 모으기(공통 + 매트릭스 미등록 칸 + `recommendedOnly`, 같은 System 한 행, 대상 순서, 사유 중복 제거).
- 컴포넌트(`ProjectHubPage.test.tsx`): 두 등록 표가 같은 열 머리를 갖는다. 등록 표에는 추천 칩이 없고, 추천인 미등록 칸도 회색 `+ 추가`다. 추천 카드의 대상 칩은 이름만(알람이면 `!`와 기한 지남 표시) 쓰고, 사유 열에 알람 상세 문장이 대상마다 한 줄로 나오며, 칩 링크가 S4 미리 선택 경로다. S4 추천 카드의 알람 태그가 상세 문장이다(`SystemAddPage.test.tsx`). 추천이 없으면 카드가 없다. 설명이 System 이름 아래에 보인다.
- 기존 테스트 중 공통 칩, 추천 구역 문구, "의 후행" 문구에 기대는 것(`ProjectHubPage`, `RevisionHeaders`, `RecommendChip`, `recommendText`, `OverviewTables`, `SystemAddPage`)은 새 화면에 맞춰 먼저 고친다.

**통합 테스트** (`e2e/p9b`)
- 그룹이 다른 P System 둘(하나는 미분류)과 PR System 셋으로 Project를 만들고, 선행 P System을 등록한다. 허브에서
  - 공통 표에 등록된 P System이 그룹 칸 · 이름 · 설명과 상태 배지로 보이고, 미분류가 마지막이다.
  - 후행 PR System은 Revision별 표에 없고 추천 카드에 "EVT0", "EVT1" 대상 칩과 "`<선행>`(선행시스템) 등록됨"으로 나온다. 칩을 누르면 S4에 System·Revision이 미리 선택된다.
  - 그 System을 EVT0에만 등록하면 Revision별 표에 행이 생기고 EVT1 칸은 회색 `+ 추가`이며, 추천 카드에는 EVT1 대상만 남는다.
  - Alarm Rule(Product Type의 Milestone 기준)이 도래한 PR System은 추천 카드에 `! EVT1` 칩과 "EVT1 `<Milestone>`(`<날짜>`)까지 등록 필요 · N일 남음" 사유로 나오고, S4 추천 카드에도 같은 날짜 문장(Revision 이름 없이)이 나온다.
- 앞 단계 E2E 중 허브 문구에 기대는 것(P7 "추천 · 아직 어느 Revision에도 없음", 공통 칩 링크)은 새 화면에 맞춰 고친다. P0~P9a E2E가 다시 통과한다.
- Playwright로 허브를 캡처해 화면을 확인한다.

---

## P9c. System 편집 정리

**목표**: S7 새 System 대화상자에서 기본 정보를 한 번에 받고, System Owner를 Knox ID로 입력한 그대로 저장한다([ADR-0024](adr/0024-owner-knox-id-free-input.md)). S8 Input 속성 패널의 순서와 문구를 입력 흐름에 맞춘다(screens.md S7·S8). 업무 규칙은 바꾸지 않는다.

**DB**
- `V014__system_edit.sql`: `regex` 속성의 이름을 "입력값 형식 검사"로 바꾼다(`R_INPUT_TYPE_ATTR_DEF.LABEL`).

**Backend**
- `POST /admin/systems`가 `ownerIds`(선택)를 받아 같은 트랜잭션에 저장한다. `PUT /admin/systems/{id}/owners`는 `V_HR_USER` 존재 검사(`UNKNOWN_USER`)를 하지 않는다. 두 곳 모두 앞뒤 공백을 지우고 빈 값과 중복을 뺀다. `make gen-api`.

**Frontend**
- 담당자(Knox ID) 입력칸 `OwnerInput`(태그 입력, 공백 제거·중복 제거)을 S7 대화상자와 S8 기본 정보가 같이 쓴다. 기본 정보는 사용자 검색을 쓰지 않는다.
- S7 새 System 대화상자: Group\*, 이름\*, System Code, Scope\*, 설명, 담당자(Knox ID).
- S8 Input 속성 패널: 라벨 → 타입 → Input Key → 설명 → 필수 → 값 규칙 → 선행 연결 → 기본값. 입력값 형식 검사 안내 문구. 기본값 출처는 값이 없으면 "없음"이 선택된 상태로 보이고 비우는 버튼이 없다.
- 플러그인 인자 [Input 값 넣기 ▾]: 후보 Input은 순수 함수(`definitionModel.templateCandidates`)가 서버 규칙(`draft_validator._bind_not_allowed`)과 같게 고른다.

**테스트 (먼저 쓴다)**
- DB 통합(`test_systems_api.py`): 생성 시 `description`·`ownerIds`가 저장되고 응답에 나온다. HR에 없는 ID도 저장되고 이름 자리에 ID가 나온다. 공백·빈 값·중복이 정리된다. 기존 `UNKNOWN_USER` 테스트는 바뀐 규칙으로 고친다.
- 단위(Vitest): `templateCandidates`(공통 Section의 단일 값 Input, Item Section이면 같은 Section 것도, 다중 선택 Button·다른 Item Section·자기 자신 제외). 
- 컴포넌트: `SystemListPage`(필수 표시, 설명·담당자를 함께 보냄), `BasicTab`(담당자(Knox ID) 태그 입력, 입력한 값 그대로 PUT), `PropertyPanel`(속성 순서, 형식 검사 안내, 기본값 출처 "없음", Input 값 넣기 메뉴가 `{{in.<key>}}`를 붙임), `OwnerInput`.

**통합 테스트** (`e2e/p9c`)
- S7에서 설명과 담당자(Knox ID 두 개, 하나는 HR에 없는 ID)를 넣어 System을 만들면, 목록 담당 열과 S8 기본 정보에 그대로 보인다.
- 입력 정의에서 공통 Section에 Text Input "Jira 프로젝트 키"를 만들고, Checkbox의 플러그인(로컬 가짜 플러그인) 인자에 [Input 값 넣기]로 `{{in.<key>}}`를 넣어 Draft를 저장하면 오류 없이 저장된다.
- P0~P9b E2E가 다시 통과한다.

## P9d. 디자인 적용

**목표**: 화면의 색·글꼴·크기·여백과 S1·S6의 페이지 구성을 [design/ui-guide.md](design/ui-guide.md)와 샘플 HTML에 맞춘다(screens.md → 전역 레이아웃, S1, S6, 공통 표시 규칙, 디자인 적용 규칙). 업무 규칙, API, URL 상태, 권한은 바꾸지 않는다. Backend·DB 변경이 없으므로 마이그레이션은 추가하지 않는다.

**Frontend**
- 글꼴: `@fontsource/inter`, `@fontsource/noto-sans-kr`을 넣고 IBM Plex Sans KR을 뺀다. 코드·ID는 IBM Plex Mono 그대로. 기본 글자 14px.
- 토큰(`app/theme.ts`): `C`의 키는 유지하고 값을 가이드 4장 토큰으로 바꾼다. 상태 색은 `STATE`(Registration Status와 히트맵 상태 → 배경·글자 색) 한 곳에 둔다. antd 테마: Button·Input·Select(radius 6~7px), Table(헤더 11px `#fafbfc`, 행 구분선만), Tabs(밑줄), Menu(활성 밑줄), Drawer, Modal.
- 공통 레이아웃(`AppLayout`): 70px 상단 바, 이니셜 아바타, 본문 최대 폭 1360px. `data-scroll-root`는 그대로 둔다.
- 공통 컴포넌트(`components/Page.tsx`, 크기·반응형은 `styles/page.css`): `PageHeader`(제목 · 설명 · 동작), `StatPanel`(한 패널 n칸, 누를 수 있는 칸은 `aria-pressed`), `Panel`(밑줄 탭 · 오른쪽 메타 · 필터 행 · 본문 · 하단), `Notice`(황색/적색 배너).
- 배지: `StatusBadge`, `HeatSquare`/`HealthBadge`를 옅은 배경 + 점 + 상태명으로 바꾼다. 히트맵 DONE 이름은 "지원 종료".
- S1: 제목·설명·[+ Project] → 요약 4칸(보이는 행의 합) → 알림 배너 → 패널(탭 · 필터 행 · [초기화] · 표 · 결과 수). Project 칸은 이름 아래 코드(mono). 팀 전환은 Select로 바꾼다.
- S6: 제목·설명·[지금 체크]와 체크 시각 → 요약 6칸 → 오류·경고 배너 → 패널(탭 · 필터 행 · [초기화] · 범례 · 2단 머리 히트맵 · 결과 수). 칸은 점 + 상태명 버튼. 상세 Drawer 폭 410px.
- 나머지 화면: 토큰이 바뀌는 것 외에 S3·S4·S5·S12·S7~S11의 제목 글자를 공통 `TITLE`(24px)로 맞춘다. 제목 줄의 배치(배지, 버튼)는 그대로.

**테스트 (먼저 쓴다)**
- 단위(Vitest): S1 요약 수치 함수(Project 기준: 행 수와 `counts` 합, System 기준: System 수와 합).
- 컴포넌트: `PageHeader`, `StatPanel`(누르면 `onSelect`, 선택 칸 `aria-pressed`), `Panel`(탭이 `role="tab"`과 `aria-selected`), `Notice`. `StatusBadge`·`HeatSquare`가 상태명을 쓴다(DONE 히트맵 "지원 종료"). `OverviewPage`: 요약 4칸 수치, 탭으로 보기 전환, 팀 Select, [초기화]가 URL의 검색·필터·정렬을 지운다. `HealthPage`: 요약 6칸을 누르면 `state` 필터, 오류·경고 배너와 [오류 보기 →], [초기화], 범례 7개. `HeatTable`: 칸 버튼 이름에 상태명, Revision 단위 이후 행의 P 칸 "공통".
- Segmented(`radio`)나 "Done" 문구에 기대는 기존 테스트(`OverviewPage`, `HealthPage`, `HeatTable`, `CellDrawer`)는 새 화면에 맞춰 먼저 고친다.

**통합 테스트** (`e2e/p9d`)
- S1: Project 2개를 만들고 하나에 입력 필요 등록을 두면 요약 칸이 "Project 2", "입력 필요 1"이다. [System 기준] 탭으로 바꾸면 첫 칸이 System 수다. 검색어를 넣고 [초기화]를 누르면 검색이 비고 두 Project가 다시 보인다.
- S6: 요약의 "입력 필요" 칸을 누르면 그 상태 칸만 남고 다시 누르면 풀린다. 칸을 누르면 상세 패널이 열리고 Escape로 닫힌다. 범례에 "지원 종료"가 있다.
- 앞 단계 E2E 중 S1·S6의 바뀐 컨트롤(Segmented, "Done")에 기대는 것은 새 화면에 맞춰 고친다. P0~P9c E2E가 다시 통과한다.
- Playwright MCP로 1440 / 820 / 390 폭에서 S1·S6을 캡처해 샘플과 비교하고, 다른 화면도 한 번씩 열어 깨진 곳이 없는지 본다.

---

## P10. 이관 준비 · 전체 회귀

**목표**: 회사 19c 환경으로 옮길 수 있는 상태를 만든다. Airflow 연동은 P11로 넘긴다.

- 전체 E2E 회귀, 운영 규모 seed(예: Project 50 × System 30)로 화면 단위 조회 응답 시간 확인.
- 이관 문서: 환경 변수 목록(`INTERNAL_API_TOKEN` 포함), `V_` View 재정의 대상과 컬럼 대응표, 메일 adapter 교체 지점, auth adapter 교체 지점, 마이그레이션 적용 절차, `V013` 적용 뒤 기존 System의 `SYSTEM_GROUP`을 ADMIN이 DB에서 채우는 절차(앞뒤 공백 없이, 같은 그룹은 같은 표기로).
- 배치 작업 명세(P11에서 회사 Airflow repo의 DAG가 따를 내용): 작업 4종의 엔드포인트, 주기(`recompute-status` 00:10, `milestone-alarm` 08:00, `health-check` 매시간, `purge-history` 매일, KST), 인증 헤더, 응답, 다시 실행해도 되는지, 겹쳐 실행하면 안 되는지.
- 19c 스모크 테스트 체크리스트: 마이그레이션 적용, `/me`, System 정의·발행, Registration 생성·저장, Link 동기화, 배치 4종(`scripts/run-job.sh`나 curl로 회사 Backend의 `/internal/jobs/*`를 직접 호출), 담당자 View 조회.
- `README.md`의 미결 사항(디자인 가이드, iframe 높이, 외부 테이블 이름, ID 전달, 딥링크) 중 확정된 것을 반영한다.

---

## P11. 배치 연동 (Airflow)

**목표**: 회사 Airflow가 배치 작업 4종을 주기대로 실행한다. 회사 환경에 Backend·DB가 올라가고 P10 스모크 테스트를 통과한 뒤 시작한다.

- DAG는 **회사 Airflow repo**에 둔다. 이 repo에는 DAG 코드를 두지 않고, P10의 배치 작업 명세만 유지한다. 명세가 바뀌면 이 repo의 문서를 먼저 고친다.
- DAG 4종: P10 명세의 엔드포인트를 주기대로 호출한다. 업무 로직은 넣지 않는다([ADR-0004](adr/0004-airflow-calls-backend.md)).
- Airflow 설정: Backend 주소와 `INTERNAL_API_TOKEN`은 Connection·Variable에 저장한다. 재시도, 호출 타임아웃, `max_active_runs=1`(같은 작업이 겹치지 않게), 실패 알림을 둔다.

**완료 기준**: 로컬에는 Airflow가 없으므로 공통 완료 기준 대신 회사 환경에서 아래를 확인한다.
- DAG 4종을 수동 실행하면 성공하고, 응답과 결과(이벤트 이력 `DATE`, `NOTI_LOG`·메일 테이블, `HEALTH_LATEST`, 정리된 이력)가 명세와 맞다.
- 토큰이 틀리면 401로 실패하고 Airflow 실패 알림이 온다.
- 스케줄로 한 번씩 실제 실행된 기록이 남는다.

---

## 결정 필요

추천안을 적어 두었다. 표시한 단계를 시작하기 전에 정한다. 정한 항목은 **확정**으로 표시한다.

| # | 항목 | 추천안 | 다른 선택지 | 필요 시점 |
|---|---|---|---|---|
| D1 | 패키지·빌드 도구 | **확정(2026-09-29)** Backend `uv` + ruff, Frontend `npm` | pip/venv, pnpm (회사 사내 미러 지원 여부에 따라) | P0 |
| D2 | 마이그레이션 적용기 | **확정(2026-09-29)** Python 스크립트(python-oracledb, `/` 구분 PL/SQL 지원). 회사에서도 같은 스크립트 사용 | 컨테이너 안 sqlplus로 파일 실행 | P0 |
| D3 | 마이그레이션 불변 시점 | **확정(2026-09-29)** 회사 첫 적용 전까지는 V001~ 파일을 고쳐도 됨(로컬은 `db-reset`). 첫 적용 이후에는 추가만 | 처음부터 추가만 | P0 |
| D4 | dev-shell → 앱 사용자 ID 전달 | **확정(2026-09-29)** iframe src 쿼리 파라미터(`?userId=`)로 받아 메모리에 보관. 포털도 같은 방식으로 확정(2026-10-06, [ADR-0022](adr/0022-portal-integration-contract.md)) | `postMessage` | P0 |
| D5 | API 타입 공유 | **확정(2026-09-29)** FastAPI OpenAPI에서 `openapi-typescript`로 TS 타입 생성(`make gen-api`). `make lint`가 다시 생성한 결과와 커밋된 `schema.d.ts`가 다르면 실패한다 | 손으로 작성 | P1 |
| D6 | 전체 Health Check 진행률 저장 | **확정(2026-10-05)** DB 작업 테이블(`JOB_RUN`, erd.md 7) 추가 — uvicorn worker가 여러 개여도 `GET /jobs/{id}`가 동작. RUNNING이 있으면 그 `jobId`를 반환, 30분 지난 RUNNING은 FAILED 처리, 90일 보관 | 메모리 저장 + worker 1개 고정 | P8 |
| D7 | 테스트용 날짜 고정 | **확정(2026-09-30)** 로컬 전용 환경 변수로 켜는 `POST /internal/dev/clock`(운영 설정에서는 라우트 자체를 등록하지 않음) | 환경 변수 + 재시작 | P4 |
| D8 | 메일 발송 테이블 stub | **확정(2026-09-29, P0에서 stub 생성)** 메일 adapter 한 곳에서 INSERT하고, stub은 제목·본문·수신자·생성 시각만 둔 임시 테이블 | 실제 테이블 구조 확인 후 맞춤 | P7 |
| D9 | Backend DB 테스트 격리 | **확정(2026-09-29)** 같은 XE 컨테이너에 테스트 전용 스키마를 두고, 테스트마다 테이블 비우기 | 테스트마다 트랜잭션 롤백(서비스가 commit하므로 연결 주입 필요) | P0 |
| D10 | E2E 도구 | **확정(2026-09-29)** Playwright(dev-shell iframe 안을 조작) | Cypress | P0 |
