# 진행 기록: 날짜별 메모

단계에 속하지 않는 날짜별 작업과 작은 변경(단계 등록 기준은 [루트 CLAUDE.md](../../CLAUDE.md) → Rules everywhere)의 기록이다. 작은 변경은 제목과 1~3줄로 적는다. 단계별 기록은 같은 폴더의 `PN-*.md`.

## ADMIN 목록을 View `R_V_ADMIN`으로: 회사 role 테이블 기준 (2026-12-11)

auth adapter가 예전 테이블 `R_TMP_ADMIN` 대신 View `R_V_ADMIN`을 읽는다(사용자 결정, 마이그레이션 없음). 로컬은 stub `DEV_ADMIN`(PK 없음, 회사 View처럼 같은 ID가 여러 행일 수 있음) 위의 View, 회사는 `db/company/006_admin_view.sql`로 `SDPUSER.TN_CF_USER`·`TN_CF_USER_ROLE`(`ROLE_ID='SYSTEM_ADMIN'`, `SINGLE_ID` = 포털 사용자 ID) 위에 만든다. **회사 배포 순서: `006` → 백엔드**, 되돌리기는 이전 백엔드 재배포(`R_TMP_ADMIN`은 그대로 두었다가 나중에 지움). spec·CONTEXT·erd·architecture·README·backend/CLAUDE.md 갱신.
검사: 바뀐 테스트가 `ORA-00942`로 먼저 실패 → `test_me_api`·`test_migrate_db` 17 passed(같은 ID 두 행도 ADMIN 하나), `verify.py focused` 9/9, `tests/db` 전체, E2E p0 7/7. 회사 테이블 흉내 schema에서 View SQL 확인. 로컬 `REG` schema에는 `DEV_ADMIN`·`R_V_ADMIN`을 추가만 했다(`R_TMP_ADMIN`은 남음, 다음 `make db-reset` 때 사라짐).

## 회사 운영 환경 적용 확인 (2026-12-11)

사용자 확인: 회사 DB 마이그레이션 `V023`~`V031`, Jira 연결(P5 플러그인·옵션 API), `VITE_PORTAL_ORIGIN`·`MAIL_LINK_BASE`, 포털 연동(`userId` 덮어쓰기 포함), 메일 발송, Block 목록 ADMIN Query가 운영에 적용되었다. 메일은 운영 배포본의 `mail.py`만 `ANTS_EMAIL`로 고쳤고 이 저장소는 `DEV_MAIL_OUTBOX`를 유지한다(사용자 결정). P10의 전체 E2E 회귀·운영 규모 응답 시간·19c 스모크는 운영 적용으로 대신해 하지 않았다. 남은 것(`R_V_ERP_MILESTONE`, Label, `PRODUCT_TYPE`, 배치 명세·Airflow)은 [progress.md](../progress.md) 열린 항목에 두고, README 미결 사항과 architecture.md 메일 항목을 고쳤다. 검사: `verify.py quick`(링크).

## 회사 환경 적용 요청 문서: 공용 HTTPS `/registration` 이전 (2026-12-08)

포털·운영 담당·외부 호출 시스템에 요청할 일을 [company-handoff.md](../company-handoff.md)에 모았다(`company_env/` 샘플 기준). 앱 코드 변경은 [P9zzn](../plan/P9zzn-base-path.md)에서 한다. 검사: `verify.py quick`(링크).

## 외부 조회 API의 브라우저 호출 허용: `/ext/*`에만 CORS (2026-12-07)

[ADR-0043](../adr/0043-ext-api-browser-cors.md). `main.py`의 `ExtCors`가 `/api/v1/ext/`에만 CORSMiddleware를 거친다(localhost·127.0.0.1 모든 포트 + `CORS_ALLOWED_ORIGINS`, GET·Authorization만, credentials 없음). `.env.example`·`docker-compose.yml`에 예시 origin 2개. api.md·architecture.md·ADR-0041 갱신.
검사: 허용 origin preflight가 405로 먼저 실패함을 확인 → `tests/unit/test_ext_cors.py` 15/15, `tests/db/test_ext_api.py` 40/40, `verify.py focused` 15/15 PASS, 로컬 backend에 curl로 헤더 확인.

## S3·S12·S8 상위 화면 링크: 화살표 없이 목적지로 (2026-11-26)

P9zza의 S4·S5 방식대로 `← Project System 현황`(S3·S12)과 `← System 목록`(S8)을 아이콘 + `Project System 현황으로`/`System 목록으로`(접근 가능한 이름 "… 이동")로 바꿨다. 공용 `components/ParentLink.tsx`(ProjectHubLink도 이를 씀), embed S12의 [← 돌아가기]는 실제 뒤로라 유지. screens.md 공통 규칙·S1/S3·S12·S8, spec.md 2곳 갱신. 검사: 바뀐 이름으로 Vitest 먼저 실패 확인 → 관련 Vitest 836/836, E2E p2·p7·p9zv 11/11, `verify.py focused`, 1440·1100·820px 화면 확인(콘솔 오류 0).

## 사용자 가이드를 화면 중심의 페이지 형식으로 개편 (2026-11-23)

[사용자 가이드](../guide-pm.html)를 ADMIN과 같은 33페이지·화면 23장으로 구성했다. Project 확인·추가, P·PR 선택, Input·Item 입력, 저장 결과·지원 상태 확인 순서이며 필요 없는 단계 건너뛰기·목차·방향키·확대·전체 화면·PDF 출력을 지원한다.
새 캡처 19장과 기존 입력 폼 미리보기 4장을 사용했다. 저장 안내 두 화면은 기존 상태로 브라우저에서 재현했다고 표시했으며 실제 데이터는 변경하지 않았다. 본문은 ‘사용자’로 통일하고 정상 표시와 실제 체크 여부를 구분했다.
화면 크기 5종의 165개 페이지 표시, 선택 단계 분기·탐색·확대·상세 안내·ADMIN 링크·33페이지 PDF, HTML 링크·앵커·캡처 번호 위치를 확인했고 브라우저 오류는 없었다. `python3 scripts/verify.py quick`으로 문서 검사를 실행했다.

## ADMIN 발표 가이드를 기본 파일로 통합 (2026-11-23)

`guide-admin-presentation.html`을 [guide-admin.html](../guide-admin.html)로 옮겨 기존 스크롤 문서를 대체하고 README·진행 기록의 링크를 변경했다. 45페이지·화면 29장을 유지하고 이전 문서로 향하던 상세 링크를 페이지 내부 이동으로 바꿨다.
기존 발표 파일이 없는지, 기본 파일의 페이지·이미지 수와 상세 창에서 발행·쿼리 안내로 이동하는 동작을 브라우저에서 확인했다. `python3 scripts/verify.py quick`으로 문서 검사를 실행했다.

## ADMIN 발표 가이드의 섹션 구분·Item별 반복 입력 예시 (2026-11-23)

[발표용 가이드](../guide-admin.html)를 Input Group의 섹션 구분 → 사용자 입력 화면 → Item 개념 → Block 목록 선택 → User Defined 이름 입력 순서로 재구성했다. Group 관련 화면 10장으로 교체·확장해 총 45페이지·29장이며, Item마다 같은 Input 묶음에 다른 값을 받는 예시를 담았다.
PR 예시는 기존 발행 정의를 촬영용 브라우저에서만 임시 Draft로 표시했다. Block 후보 CPU·GPU·NPU는 로컬 조회 결과이며 정의·Item·입력 값을 서버에 저장하지 않았다.
화면 크기 5종에서 225개 페이지 표시, 두 Item 방식으로 이동·상세 설명·확대·목차·전체 화면·45페이지 PDF, HTML 링크·앵커를 확인했고 브라우저 오류는 없었다. `python3 scripts/verify.py quick`으로 문서 검사를 실행했다.

## ADMIN 발표 가이드의 Input 타입별 설정 흐름 연결 (2026-11-23)

[발표용 가이드](../guide-admin.html)의 공통 설정과 Text·Checkbox·Dropdown·Button 설정을 분리했다. Dropdown·Button의 선택지 출처를 직접 목록/Query로 나누고, 같은 Linux·Windows 목록을 만드는 실제 화면 6장을 추가해 총 38페이지·23장으로 구성했다. Query 설정 바로 뒤에 SQL 작성·테스트 결과를 배치하고 직접 목록에서는 저장·발행 확인으로 이동할 수 있다.
로컬 조회 테스트에서 VALUE·LABEL 두 행을 확인했다(정의 저장·발행 없음). 화면 크기 5종의 전체 페이지, 분기 이동·목차·확대·상세 창·전체 화면·38페이지 PDF 및 HTML 링크·앵커를 확인했고 브라우저 오류는 없었다. `python3 scripts/verify.py quick`으로 문서 검사를 실행했다.

## ADMIN 발표용 HTML 가이드 추가 (2026-11-23)

[발표용 가이드](../guide-admin.html)를 실제 캡처 19장·32페이지로 추가했다. 이전/다음·방향키·목차·전체 화면·이미지 확대·상세 규칙 창·페이지별 PDF 인쇄를 지원하고 Group 선택 단계를 건너뛸 수 있다. 기존 가이드의 System Group은 생성 시 필수라는 설명도 바로잡았다.
1440×1000, 1366×768, 1100×900, 820×1000, 390×844에서 페이지 잘림·본문 스크롤을 검사했다. 이동·새로고침·뒤로 가기·확대·상세 창·전체 화면과 32페이지 PDF 출력, HTML 링크·앵커를 확인했고 브라우저 오류는 없었다. `python3 scripts/verify.py quick`으로 문서 검사를 실행했다.

## ADMIN 가이드에서 Group을 선택 단계로 구분 (2026-11-23)

[ADMIN 가이드](../guide-admin.html)의 기본 순서를 System → Input → 미리보기·발행으로 바꾸고 Group·Item 반복 입력을 선택 단계로 표시했다. Common에 바로 Input을 추가하고 발행을 검토하는 실제 화면 4장을 교체했다.
1440/1100/820/390px에서 이미지·확대·접기·인쇄와 가로 넘침을 확인했고 브라우저 오류 0건, HTML 링크 18개와 캡처 번호 위치가 정상이다. `python3 scripts/verify.py quick`으로 문서 링크를 검사했다.

## ADMIN 가이드를 실제 화면 중심으로 개편 (2026-11-23)

[ADMIN 가이드](../guide-admin.html)를 Docker 로컬 앱 캡처 19장, 클릭 번호, 짧은 설명으로 재구성하고 일반 이용자를 ‘사용자’로 표기했다. 상세 규칙·SQL 예시는 접기 영역에 두고 이미지 확대·인쇄를 지원한다.
실제 데이터 저장 없이 촬영했다. 1440/1100/820/390px에서 이미지·가로 넘침·확대/닫기·접기·인쇄를 확인했고 브라우저 오류 0건, HTML 링크 15개·번호 위치 검사와 `python3 scripts/verify.py quick`(3/3)가 통과했다.

## DB 객체 `R_` 접두어 (P10 전, 2026-10-06)

회사 DB가 공유 스키마라서 우리가 만드는 테이블·View·제약조건·인덱스 이름을 모두 `R_`로 시작하게 바꿨다. [ADR-0021](../adr/0021-r-prefix-for-db-objects.md)

**결과**: 빈 스키마에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 337 · DB 통합 418 · Frontend 347), `make e2e`(P0~P9 52)가 통과했다. 앱 스키마에서 접두어가 없는 객체는 로컬 전용 `DEV_*`와 외부 테이블 `PRODUCT_TYPE`뿐이다.

**문서와 달라진 점**
- 문서는 논리 이름을 그대로 쓰고, 물리 이름 규칙만 erd.md·architecture.md·CLAUDE.md에 적었다.
- D3에 따라 V001~V011을 직접 고쳤다(추가 마이그레이션 없음).
- `make lint`의 DB 규칙 검사가 `db/migrations`에서 접두어 없는 객체 이름(테이블, View, 인덱스, 이름 붙인 제약조건)을 막는다.

**남은 일**
- 회사 DB에서 `V_` View(`R_V_ERP_*`, `R_V_HR_USER`)를 실제 테이블 위에 다시 정의할 때 새 이름을 쓴다(P10 이관 문서).

## 포털 연동 확정 (P10 전, 2026-10-06)

포털 구조가 확인되어 미결 사항 중 사용자 ID 전달, iframe 높이와 주소 반영, 딥링크를 확정했다. [ADR-0022](../adr/0022-portal-integration-contract.md)

**결과**: `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 337 · DB 통합 418 · Frontend 349), `make e2e`(P0~P9 54)가 통과했다.

**문서와 달라진 점** (사용자 결정, ADR-0002·README·architecture·api·implementation-plan·CLAUDE.md에 반영)
- 포털 `/common/v3/reg/<앱 경로>?<쿼리>` → iframe `<앱 경로>?<쿼리>&userId=`. 포털이 접두 경로를 떼고, 받은 `userId`는 지우고 SSO 결과로 덮어쓴다. 앱은 접두 경로를 모른다(별도 호스트).
- 앱은 라우트가 바뀔 때마다 `reg:route`를 `VITE_PORTAL_ORIGIN`(없으면 같은 origin)으로 보내고, 포털은 `replaceState`만 한다. 부모 → iframe 메시지는 없다.
- 메일 딥링크는 `MAIL_LINK_BASE` + 앱 경로(인코딩 안 함). 로컬 `http://localhost:5173/dev-shell/reg`.
- 쿼리 스트링·헤더 위조 위험은 지금은 받아들인다.

**구현 메모**
- `initUserIdFromUrl()`이 `userId`를 읽고 주소에서 지운다. 브라우저 라우터는 만들 때 주소를 읽으므로 `createRouter()`로 바꿔 그 뒤에 만든다.
- dev-shell은 `/dev-shell/reg/<앱 경로>`를 받는다(Vite 미들웨어가 dev-shell 페이지를 돌려줌). 사용자는 `sessionStorage`, 처음 한 번은 `?devUser=`(양쪽 주소에서 지움). E2E는 `e2e/helpers/shell.ts`의 `shell(user, path)`를 쓴다.

**남은 일**
- 포털 팀에 ADR-0022의 "포털이 지킬 것"을 전달한다(특히 `userId` 덮어쓰기).
- 이관 문서에 `VITE_PORTAL_ORIGIN`, `MAIL_LINK_BASE` 값을 넣는다(P10).

## 화면 확인 피드백 (P10 전, 2026-10-06)

사용자가 화면을 직접 써 보며 준 피드백 다섯 건을 반영했다.

**결과**: `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 337 · DB 통합 421 · Frontend 355), `make e2e`(P0~P9 54)가 통과했다.

**구현 메모**
- P7 E2E "a default added later…"가 전체 실행에서만 실패했다. 기본 구성 탭의 체크박스는 저장 응답 뒤에 체크되는데 Playwright `check()`는 클릭 직후 상태를 본다. `click()` 뒤 `toBeChecked()`로 기다리게 고쳤다.

**문서와 달라진 점** (spec.md·api.md·screens.md·ADR-0020)
- S8 속성 패널: Dropdown·Button의 정적 옵션 목록은 옵션 쿼리와 같은 자리("옵션 출처" 바로 아래, 기본값 속성 앞)에 둔다.
- `default_source`의 이름을 "기본값 방식" → "기본값 출처"로 바꾸고(V012), 무엇을 넣는지 안내를 붙였다.
- Input이 하나도 없는 System도 발행할 수 있다(`EMPTY_DEFINITION` 삭제). 등록 자체가 의미인 System으로, 생성하면 바로 IN_PROGRESS이고 담당자는 `V_REG_SUMMARY`로 등록 여부를 본다. DB 구조 변경은 없다. PM 화면과 S8 미리보기는 "입력 항목이 없는 System입니다. 등록만으로 완료됩니다."를 보여준다.
- System Code: 영문 대문자로 시작하는 대문자·숫자·`_` 30자 이내로 정했다(서버 400 검사). S7 새 System 대화상자는 이름 → Code → Scope 순서이고, 이름에서 Code를 자동으로 만든다(`BUS_CONFIG`, 겹치면 `_2`). 사용자가 Code를 고치면 더 따라가지 않는다. Code 칸에는 담당자 View에서 쓰는 용도를 안내한다.
- S3 허브: [+ Revision 추가]를 표 머리 마지막 열에서 두 카드 위로 옮겨 [+ System 추가] 왼쪽에 둔다(둘 다 primary, 등록 순서대로). 표의 빈 마지막 열은 없앴다. 표가 비었을 때 Revision이 없으면 Revision 추가를 먼저 안내한다.
- `InputsTab.test.tsx`의 "warns before removing an Input a successor links to"가 전체 실행 부하에서 가끔 실패했다(새 확인 대화상자가 나타나기 전 `ant-zoom-appear-prepare` 단계에서는 `pointer-events: none`이고, 부하가 크면 이 단계가 1초를 넘는다). 클릭을 `waitFor`(최대 5초)로 다시 시도하게 고쳤다.

## 로컬 DB snapshot (2026-10-07)

화면에서 직접 입력한 데이터를 `make db-reset` 뒤에도 되살릴 수 있게, 현재 로컬 DB를 파일로 저장·복원하는 명령을 추가했다.

| 명령 | 하는 일 |
|---|---|
| `make db-reset` | 기존과 같다. 스키마를 비우고 마이그레이션, `db/dev` stub, 기본 seed만 적용한다. snapshot은 적용하지 않는다. |
| `make db-snapshot` | 현재 로컬 DB(`REG`)의 데이터를 읽기만 해서 `db/dev/snapshot/snapshot.sql`로 저장한다(호스트 `uv`로 실행). |
| `make db-load-snapshot` | `db-reset`과 같은 초기화 뒤 snapshot을 적용한다. **앱 스키마를 비우므로 그 뒤에 입력한 데이터는 사라진다.** |

**구현 메모**
- snapshot은 `db/dev/seed/`가 아닌 `db/dev/snapshot/`에 둔다. 적용기가 자동으로 읽는 경로(`stub/`, `seed/`)가 아니라서 `db-init`·`db-reset`에는 영향이 없다.
- `snapshot.sql`은 `SCHEMA_VERSION`·`DEV_SCRIPT_LOG`를 뺀 모든 테이블(`DEV_*`, `PRODUCT_TYPE` 포함)을 자식부터 `DELETE`한 뒤 부모부터 `INSERT`한다. 앞선 seed의 행은 snapshot이 대체한다. identity 컬럼은 `START WITH LIMIT VALUE`로 맞춰 새 행이 기존 ID와 겹치지 않는다.
- `migrate.py reset --dev --snapshot`(`migrate.reset(..., snapshot=True)`)와 `db/tools/export_snapshot.py`로 구현했다.
- DB 테스트(`REG_TEST`)는 snapshot을 쓰지 않는다. 테스트는 기존처럼 `reset(dev=True)`만 한다.
- 테스트: `backend/tests/db/test_export_snapshot_db.py`(export → 재로드 시 행 수·특수 문자·CLOB·identity 복원), `test_migrate_db.py`(reset은 snapshot을 안 읽고, `snapshot=True`는 읽는다).

**남은 일**
- E2E는 `db-reset` 기준이다. snapshot을 깐 상태에서는 E2E를 돌려 보지 않았다.

## 팀 필터 · 팀 매핑 · 막힌 Link 안내 · 돌아가기 링크 (2026-10-08 ~ 10-12)

문서 변경(`50f28a8`)의 다섯 항목을 구현했다. 항목마다 커밋했다.

**결과**: `make lint`, Backend 단위 339 · DB 통합 428(아래 남은 일의 1건 실패, 1건 제외) · Frontend 375, `make e2e`(55)가 통과했다.

**문서와 달라진 점** (사용자 결정, api.md에 반영)
- 막힌 Link 바로 가기의 S4 링크에 선행 System ID가 필요한데, 폼 응답에서 알 방법이 없었다(System 이름은 유일하지 않음). `linkIssues` 항목에 `predecessorSystemId`를 `predecessorRegistrationId` 옆에 더했다.

**구현 메모**
- 팀 필터: `/overview`, `/health/heatmap`, `/systems/{id}/registrations`의 `team` 기본값이 `all`이다. 화면은 `team=mine`일 때만 URL에 넣는다. S1 알림 줄은 목록과 같은 팀 필터를 따르고(상태 필터·검색은 적용 안 함), 이름이 "Project 알림"/"내 팀 Project 알림"으로 바뀐다.
- 팀 매핑: `POST /projects`는 관련 팀을 넣지 않는다. `PUT /projects/{id}/teams`·`/aliases`는 `require_admin`(403). 허브의 [관리]는 ADMIN에게만 보인다(`ProjectInfoCard`의 `canManageTeams`). 이미 있는 Project의 관련 팀(예전에 자동으로 들어간 생성자 팀)은 데이터 마이그레이션 없이 그대로 두고 ADMIN이 S11에서 정리한다. DB 테스트는 `helpers.set_teams`(ADMIN)로 팀을 명시한다.
- 막힌 Link: `InputForm`의 `linkExits`(S5만, S4 입력 단계에는 없음)와 `focus`. S5 `?focus=&item=`는 그 Item 카드를 펼치고 스크롤해 2초간 강조하며, 첫 저장 뒤에는 쓰지 않는다. 공통 Section Input의 `item`은 무시한다. S5에서 다른 S5로 가므로 `RegistrationPage`는 `regId`마다 새로 마운트한다. "값 필요 N"은 `components/waitingValues.ts`(필수 Link Input 중 선행 Registration이 있는 칸만 센다).
- Draft 경고: `draft_validator.draft_warnings`(순수 함수, `SourceInput.required` 추가). Draft 조회·저장과 발행 응답의 `warnings`. 지금 S8은 발행 전 확인 단계가 없어 발행 결과 대화상자에 경고를 보여준다. 속성 패널 경고는 저장 전 편집 상태로 바로 계산한다.
- 돌아가기 링크: S5에 [← <Project 이름>](허브)을 더했다. 나머지 화면은 이미 정해진 부모로 가고 있었다.

**남은 일**
- E2E의 global setup은 로컬 `REG` 스키마를 초기화한다. 손으로 넣은 데이터가 있으면 `make db-snapshot` 뒤에 돌리고 `make db-load-snapshot`으로 되살린다.

## DB 테스트 두 건 · 타임아웃으로 끊긴 연결 (2026-10-12)

앞 절의 남은 일 중 DB 테스트 두 건을 원인대로 고쳤다.

**결과**: `make lint`, Backend 단위 339, DB 통합 433(전체 실행 2회 연속 통과).

**원인**
- snapshot 테스트: `app.db`가 import될 때 `oracledb.defaults.fetch_lobs = False`를 프로세스 전체에 건다. 테스트는 드라이버 기본값(LOB 객체)을 가정하고 `.read()`를 불렀다. 그 조회에 `fetch_lobs=False`를 명시했다.
- 타임아웃 segfault: 쿼리가 `call_timeout`을 넘기면 thin 드라이버는 서버에 break를 보내고 응답을 **같은 시간만큼** 기다린다. DB가 바빠 그 안에 응답이 없으면 드라이버가 연결을 끊는다(`DPY-4011`, "socket timed out while recovering from previous socket timeout"). 그 뒤 실행기가 `finally`에서 `call_timeout`을 되돌리면, oracledb 26.0.1(현재 최신)의 `set_call_timeout`이 `None`이 된 transport를 None 검사 없이 써서 프로세스가 죽는다. 운영에서도 바쁠 때 5초를 넘긴 ADMIN Query 하나가 uvicorn worker를 죽일 수 있었다. `timeout_ms=1`이면 매번 재현된다.

**문서와 달라진 점** (사용자 결정, api.md·spec.md)
- 타임아웃으로 연결이 끊기면 Action `ERROR`·Health Check FAIL·빈 기본값으로 바꾸지 않고 요청 전체를 422 `QUERY_REJECTED`(`TIMEOUT`)로 끝낸다. 전체 Health Check 작업은 FAILED로 끝나고 남은 대상은 확인하지 않는다.

**구현 메모**
- 실행기는 오류 뒤 연결이 끊겼으면(`is_healthy()`가 거짓) `QueryConnectionLost`를 낸다. 응답은 `QueryRejected`와 같은 422지만 하위 클래스가 아니라서 `except QueryRejected`로 이어 가는 호출자가 잡지 않는다. `call_timeout`은 살아 있는 연결에서만 되돌린다.
- 오류 뒤 연결이 끊겼으면 원인을 가리지 않고 타임아웃으로 본다. 쿼리 도중 네트워크가 끊긴 경우도 같은 응답이 된다(테스트로 재현하기 어려워 구분하지 않았다).
- `get_conn`과 job runner는 끊긴 연결에서 rollback하지 않는다(서버가 이미 롤백했고, 하면 `DPY-1001`이 원래 오류를 덮는다). job runner는 새 연결을 받아 FAILED를 기록한다.
- "연결이 살아남는" 테스트는 `admin_conn` 대신 자기 연결을 쓰고 타임아웃을 2초로 늘렸다. 한가한 DB는 break에 수 ms 안에 응답한다. 끊기는 경우는 `timeout_ms=1`로 테스트한다(50/50 재현).

## Python 3.10 전환 · API 타입 검사 (2026-10-13)

회사 Backend 런타임이 Python 3.10이고 패키지를 pip로 설치해서, Backend를 3.10에 맞췄다. [ADR-0023](../adr/0023-python-310-runtime.md)

**결과**: `make lint`, Backend 단위 358 · DB 통합 454 · Frontend 397(모두 3.10 venv·컨테이너)이 통과했다. 깨끗한 3.10 venv에 `pip install -r backend/requirements.txt`로 설치해 앱 import를 확인했다. `make db-reset`과 `make e2e`는 돌리지 않았다(사용자 판단, 로컬 데이터는 `make db-snapshot`으로 저장).

**문서와 달라진 점** (architecture.md, ADR-0023, implementation-plan.md D5, CLAUDE.md)
- Python 3.10 호환 규칙: 3.11 이후 기능을 쓰지 않는다. ruff `target-version = "py310"`, `requires-python >=3.10`, `backend/.python-version`, `python:3.10-slim`.
- 회사 설치용 `backend/requirements.txt`를 `make requirements`로 `uv.lock`에서 만든다(런타임 의존성만, 해시 없음). 의존성을 바꾸면 다시 만든다.
- `make lint`가 `make check-api`를 돌린다. 다시 생성한 타입이 커밋된 `frontend/src/api/schema.d.ts`와 다르면 실패한다.

**구현 메모**
- 3.11 이후 기능은 `enum.StrEnum`(4개 파일)과 `datetime.UTC`(`app/clock.py`)뿐이었다. 3.10으로 compile하면 문법 오류는 없었다.
- `app.compat.StrEnum`은 `str, Enum`에 `__str__`이 값을 돌려주게 한 것이다. 그냥 `(str, Enum)`이면 3.10에서 `str(X.A)`가 `'X.A'`가 된다. `make gen-api` 결과가 그대로라서 API 명세의 enum 값도 같다.
- `uv.lock`을 3.10으로 다시 풀면서 `websockets`가 3.10에서는 16.1.1이 된다(17.x는 3.11 이상).
- 기존 코드 중 `ruff format --check`에서 걸리는 파일 5개(`tests/db/test_heatmap_api.py` 등)는 3.12 기준에서도 같았고 손대지 않았다. `make lint`에는 format 검사가 없다.

## S8 바로가기 줄 고정 위치 · 화면 문구에서 PM 빼기 (P9zk 뒤, 2026-11-02)

사용자 확인 피드백 두 건을 고쳤다.

**결과**: Frontend Vitest(`features/registrations`·`features/systems`) 443, `npm run lint`, E2E p4b(입력 정의)·p9zg·p9zi·p9zj·p9zl·p9zm 11개 통과(snapshot → E2E → `make db-load-snapshot` 복원).

**원인**
- S8 Group 바로가기 줄이 폼 영역 맨 위가 아니라 20px 아래에 고정되어, 그 틈으로 폼이 비쳐 지나갔다. 폼 영역(`.reg-def-canvas`)에 `padding: 20px`이 있고 sticky는 padding 안쪽을 기준으로 붙기 때문이다.

**문서와 달라진 점** (사용자 결정, screens.md·style.md)
- 화면 문구에 "PM"을 쓰지 않는다(screens.md 전역 레이아웃). S8 탭 `PM 미리보기` → `미리보기`, 설정 도움말 세 곳은 주어 없이 쓴다.
- 구역 머리는 이름만 쓴다. 편집의 "한 번 입력"·"Item마다 입력 · <Item Type>"과 미리보기의 "Item 예시"를 없앴다. 구역 종류는 구역을 고르면 설정 영역에서 본다.

**구현 메모**
- 바로가기 줄은 `top: -20px`(폼 영역 padding만큼)로 틈 없이 맨 위에 붙는다. p9zl e2e가 스크롤 뒤 두 top이 1px 안인지 본다.
- 틈을 없애자 p9zj 드래그가 Common 구역 머리를 바로가기 줄 아래에서 찾지 못했다(전에는 틈으로 보여서 통과했다). 구역·Input에만 있던 `scroll-margin-top: 64px`를 폼 영역의 `scroll-padding-top: 64px`로 바꿔, 바로가기·포커스·드래그 등 무엇으로 스크롤해도 바로가기 줄 아래에 멈춘다. 850px 이하는 0.
- 쓰는 곳이 없어진 `FormCanvas`의 `subcatTypes` prop과 `ZoneBox`의 `description` prop을 지웠다.

## P0 ADMIN 메뉴 E2E flake (2026-11-12)

사용자 전환(`selectOption`)이 iframe의 앱 전체를 다시 띄우는데 그 로드를 기다리지 않아, Vite 개발 서버 콜드 부팅(약 5초)이 기본 expect 5초를 넘겼다(10회 중 2회 실패, trace 확인). 전환 뒤 첫 확인만 15초로 늘렸고 20회 반복 통과했다.

## 개발 Harness 통합: 작업 분류 · 변경 유형별 검증 · `scripts/verify.py` (2026-11-12)

루트 CLAUDE.md에 QUICK/STANDARD/COMPLEX(=단계) 분류, 변경 유형별 테스트 표, 완료 보고 규칙을 넣고 `scripts/verify.py` + `harness/commands.json`을 추가했다. 상세는 [harness.md](../harness.md), CI는 `harness/ci/`에 비활성 제안으로만 둔다.

**결과**: `scripts/tests/test_verify.py` 16개 통과. `verify.py full` 17개 중 16개 통과(Backend 단위 517 · DB 통합 704(15분) · DB 도구 25 · scripts 50 · lint·typecheck·check-api·build·md 링크). Vitest 전체 실행에서 `InputsTab` "confirms deleting an Item group …"과 "confirms Group deletion …" 2건이 `waitFor` 시간 초과로 실패했다(전체 890초, 단독 재실행 46/46 통과). frontend 코드는 바꾸지 않았고 원인은 조사하지 않았다.

Agent hook은 쓰지 않기로 했다(사용자 결정): `.claude/settings.json`에서 TDD guard 등록을 빼고, Codex는 `features.hooks = false`. `scripts/tdd-guard.sh`, Codex 어댑터와 그 테스트, `.codex/hooks.json`을 지웠다. 테스트 선택은 CLAUDE.md 변경 유형 표에 따른 에이전트 판단이다. `verify.py quick` 통과.

## `verify.py focused`의 frontend를 바뀐 파일 관련 테스트로 (2026-11-12)

frontend `focused`를 Vitest 전체(98파일, 515~722초, 부하로 antd 대화상자 시간 초과)에서 `vitest --run --changed HEAD`로 바꾸고 Vitest 전체는 `full`로 옮겼다([harness.md](../harness.md) → 검증 명령). Vitest 5.0.2의 `--changed`는 untracked 파일도 잡고(probe 테스트로 확인), 관련 테스트가 없으면 exit 0이라 `--passWithNoTests`는 넣지 않았다.

**결과**: `scripts/tests` 26 통과(`full`에 Vitest 전체가 들어 있는지 보는 테스트 추가), `verify.py quick`·링크 통과. `KeyHelp.tsx` 한 파일을 바꾼 상태의 `verify.py focused` 8/8 통과: Vitest 5파일 152개 215초(lint 64초, typecheck 37초 별도).

## Vitest `window is not defined`: antd 정적 message를 act 안에서 (2026-11-12)

원인: `message.success()`는 컴포넌트 트리 밖의 별도 React root를 `act` 밖에서 그린다. 그 렌더가 끝나기 전에 테스트가 끝나면(`PivotTab` "copies the SQL"은 `writeText` 호출 확인으로 끝난다), React scheduler가 Node `setImmediate`(jsdom 정리가 지우지 않는다)로 남은 작업을 jsdom 환경 정리 뒤에 실행해 `react-dom-client.development.js:19555`의 `window.event`에서 오류가 났다. 실패 기록: 2026-11-12 `verify.py focused` 로그의 "ReferenceError: window is not defined … originated in PivotTab.test.tsx"(파일마다 worker 1개라 그 파일의 정리 중). 단독 실행으로는 재현되지 않았다.
수정: `src/test/setup.ts`에서 antd 테스트 hook `actWrapper`(`antd/lib/message`, 테스트는 antd CJS 빌드를 읽는다)로 정적 message 렌더를 `act`로 감싸고, `afterEach`에서 `message.destroy()`. 테스트는 고치지 않았다. **결과**: Vitest 전체 3회 연속 98파일 922개 통과, 처리되지 않은 오류 0(421~459초). 함께 실패하던 `InputsTab` P9zv 테스트도 3회 모두 통과해 고치지 않았다. message를 쓰는 11파일 124개, typecheck·eslint·prettier 통과.

## 코드 파일을 Bash로 고치는 것 허용 (2026-11-13)

이 Harness에는 도구를 막는 hook이 없으므로 코드 파일을 Edit/Write뿐 아니라 Bash(`sed -i`, 스크립트)로도 고칠 수 있게 했다(사용자 결정). 루트 CLAUDE.md·harness.md를 고쳤고, 어느 쪽이든 보고 전에 diff를 읽는다. 끝난 단계 기록의 "규칙 위반" 메모는 당시 규칙의 이력이라 그대로 둔다. 검사: `verify.py quick`(링크).

## 같은 대상 동시 추가가 500 → 409 (2026-11-16)

`registrations.create`가 `R_UK_REGISTRATION` 위반(ORA-00001)만 잡아 409 `RULE_VIOLATION` "이미 추가된 System입니다"(`{field: systemId, reason: ALREADY_ADDED, detail: 그 Registration ID}`, 순차 중복도 같은 모양)로 돌려준다. `POST /registrations`·`POST /embed/registrations` 둘 다. P System(REVISION_ID NULL)도 Oracle이 중복으로 막는 것을 테스트로 확인했다. 검사: 동시 추가 재현 테스트 Red(ORA-00001) → Green, 관련 `tests/db` 138 통과, `verify.py focused` 통과.

## Revision 이름 50바이트 · S8 Input 이름 200바이트 초과가 500 → 400 (2026-11-16)

Revision 이름은 정규화 뒤 UTF-8 50바이트를 넘으면 400 `TOO_LONG`(`POST /projects/{id}/revisions`·`PATCH /revisions/{rid}`는 `name`, `POST /embed/registrations`는 `revisionName`; 모델의 글자 수 `max_length=50`은 이 검사로 대체). S8 Input 이름(`label`)은 Draft 저장·`PATCH …/display`에서 UTF-8 200바이트를 넘으면 400 `LABEL_TOO_LONG`, 화면 문구 "Input 이름을 UTF-8 200바이트 이내로 줄이세요."(api.md 갱신). 검사: Red(ORA-12899) → Green, 단위·`tests/db`·Vitest `labels.test.ts` 통과.

## `review_paths`에 불변식 진입점 서비스 추가 (2026-11-16)

`services/`의 `registrations`·`defaults`·`embed`·`version_apply`·`ready_mail`·`runtime`·`health`·`alarms`·`job_runner`를 넣었다(조회 전용 서비스는 제외, [harness.md](../harness.md) → 작업 분류). 검사: `verify.py quick`(tooling 테스트 포함) 통과, 위 수정에서 `registrations.py`·`embed.py`가 `REVIEW REQUIRED`로 나오는 것 확인.

## CLAUDE.md 편집 도구 문구 정리, AGENTS.md를 Bash 편집 허용으로 맞춤 (2026-11-17)

루트 `CLAUDE.md`의 코드 편집 규칙에서 없어진 hook과 날짜 언급을 빼고 현재 규칙만 남겼다. 로컬 전용 `AGENTS.md`(Codex)에 남아 있던 "Bash로 코드 수정 금지"를 루트와 같게 바꿨다. 검사: `verify.py quick`.

## Revision 추가 대화상자: EVT0·EVT1 고정 후보와 늘 보이는 입력칸 (2026-11-24)

EVT0·EVT1을 모든 Project에 늘 후보로 보이고 전사 후보와 이름을 합쳤다(이미 추가된 Revision은 비활성). [직접 입력] 라디오 대신 목록 아래 입력칸을 늘 둔다. spec.md·screens.md S4 문구를 고쳤다. `verify.py focused` 통과(Vitest 75/75), 1440/1100/820px 화면 확인(콘솔 오류 없음).

## S8 미리보기: 샘플을 고르면 쿼리 기본값을 채움 (2026-11-24)
샘플 Project를 고르면 공통 Section 칸의 쿼리 기본값을 쿼리 테스트 API(`DEFAULT`)로 실행해 처음 값으로 채운다(Registration 생성과 같은 규칙. Item 칸은 저장 때라 제외). screens.md S8 미리보기 갱신, `PreviewPane.test.tsx` 4건 추가(먼저 실패 확인). `verify.py focused` PASS(Vitest 84). 실제 앱 1440·820px에서 쿼리 기본값 Button이 체크된 것 확인(콘솔 오류 없음).

## S8 미리보기: 샘플 Revision에 EVT0·EVT1과 직접 입력 (2026-11-24)
미리보기 샘플 Revision 칸이 그 Project의 Revision에 아직 없는 EVT0·EVT1을 더해 보이고, 목록에 없는 이름도 입력해 고를 수 있다(대문자·공백 제거). 아직 없는 Revision은 쿼리 테스트 API의 새 선택 필드 `sampleRevisionName`으로 `:revision`에만 바인딩한다(상태 체크·Sync 테스트는 그대로). api.md·screens.md S8 갱신. 테스트 먼저 실패 확인: `tests/db/test_admin_queries_api.py` 3건(31 passed), Vitest `SampleProjectPicker` 5건·`PreviewPane` 1건. `verify.py focused` PASS(backend unit 519, Vitest 236). 실제 앱 1440·1100·820px에서 PVT1 입력 → `sampleRevisionName: "PVT1"` 요청 확인(콘솔 오류 없음).

## 화면의 ERP 표기를 PLM으로 (2026-12-01)
S3 신규 모드·Project 정보 카드·Revision 추가 창의 화면 문구와 백엔드 오류 메시지 4개에서 "ERP"를 "PLM"으로 바꿨다(코드 값 `source: "ERP"`, `erp*` 이름, `V_ERP_*`, reason 코드는 그대로). screens.md S3·spec.md 인용 문구 갱신. `verify.py focused` PASS(Vitest 149), `tests/db/test_projects_api.py` 40 passed, E2E `p3/project.spec.ts` 6 passed.

## P9zze 독립 검토 후속: 쿼리 오류 영어, 알림 메일 D-day (2026-12-01)
PM 화면(S4·S5 목록, S6 지금 체크)에 그대로 나오는 Query executor 오류 메시지 2개를 영어로 바꿨다(코드·`reason`은 그대로, ADMIN 화면은 `reason`으로 한국어 문구를 만든다). 알림 메일 본문은 Milestone 당일이면 `D-0` 대신 `D-day`. spec.md 메일 형식·문구 표 G11-36 갱신. 테스트 먼저 실패 확인 3건(`test_runtime_api` 옵션 쿼리 오류, `test_job_runner_api` 타임아웃, `test_alarms_api` 당일) + 단수/복수 고정값 단언. `verify.py focused` PASS, `tests/db` 전체 765 passed.

## 외부 조회 API 사용 안내 문서 (2026-12-03)
호출하는 부서 시스템에 전달할 `docs/ext-api-guide.md`를 추가했다(키, curl·Python 호출 예, 응답 필드, 값 다루기, 증분 조회, 오류). 기준은 api.md → 외부 조회이고 바뀌면 함께 고친다. docs/README.md 색인에 추가. `verify.py quick` 실행.

## 공용 backend ingress에서 화면용 API 막기: 요청 문서 (2026-12-24)
company-handoff.md 6절(G0~G3)에 `at-ing` 경로를 ①(ext API·배치·healthz) ②(나머지 `/registration…` → 우리 Backend 404) 두 줄로 바꾸는 요청, 정규식 동작, 전후 비교, 확인·되돌리기를 남겼다(요청 보류: 그 사이트를 외부 조회 API로 옮긴 뒤). progress.md 열린 항목 추가. 검사: `verify.py quick`.

## EXT_ONLY는 폐쇄망 전용, 운영 제한은 Ingress로 (2026-12-30)
architecture.md(외부 조회 API 전용 인스턴스 단락, 회사 환경 표의 `EXT_ONLY` 행)와 `backend/ext-only.env.example`에 적었다. `EXT_ONLY=true`는 폐쇄망에서만 넣는다. 운영에서 외부 조회 API 말고는 막으려면 Ingress를 바꾼다(company-handoff 6절). 확인: `verify.py quick`.

## S5 쿼리·API Button: 고른 값 나열 제거, Look up을 버튼답게 (2026-12-30)
`InputRenderer`의 QueryButton에서 버튼 옆 태그·"Nothing selected"를 빼고, [Look up]을 기본 크기 + 돋보기 아이콘으로 바꿨다(고른 값은 대화상자에서 본다). screens.md S5 한 줄 추가. 검사: Vitest 3파일 104건, e2e `p5/registration-extended` query Button 1건, `verify.py focused`, 1440·820px 화면 확인.

## S5 직접 목록 Button도 Look up 대화상자로 (2026-12-31)
직접 목록 Button은 입력 화면에서 Dropdown과 같은 선택 상자였다. 쿼리 Button과 같은 [Look up] + 선택 대화상자로 바꿨다(다중 선택 값은 옵션 순서 유지, S8 미리보기도 같음). screens.md S5 줄 수정. 검사: Vitest(InputRenderer 3건 Red→Green), e2e `p9zu/static-option-order`·`p5` query Button, `verify.py focused`, 화면 확인.

## S4 Revision 고르기를 목록 하나로, 새 Revision은 Enter details에서 생성 (2026-12-31)
S4 행 안 설정에서 [+ Add Revision]·[Add and select]를 없애고 한 라디오 목록(있는 Revision → `EVT0 · New` 등 → `Other…`)으로 합쳤다. 새 Revision은 [Enter details →]를 누를 때 만들고 이어서 판단한다(자동 등록 S5 / 선행 모달 / 입력 단계). 후보 목록은 `projects/revisionCandidates.ts`로 옮겨 S3 대화상자와 함께 쓴다. screens.md S4 수정. 검사: Vitest(SystemAddPage 8건 Red→Green, revisionCandidates 3건), e2e `p5` Revision 없는 Project·`p9f` Default System, `verify.py focused`, 1440·1100·820px 확인.

## S4 `Other…` → `Type a new Revision` (2026-12-31)
새 이름을 적는 라디오가 이미 있는 Revision과 헷갈리지 않게 이름을 바꿨다. 테스트·e2e·screens.md 문구 함께 수정. 검사: `verify.py quick`, SystemAddPage Vitest, e2e `p5` Revision 없는 Project.
