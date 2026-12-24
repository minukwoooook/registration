# ADR 색인

되돌리기 어려운 설계 결정의 기록이다. 규칙 자체는 [spec.md](../spec.md)·[db/CLAUDE.md](../../db/CLAUDE.md)가 소유하고, ADR은 **왜 그렇게 정했는가**를 적는다. 관련 태그로 고르고, 필요한 ADR만 연다.

태그: `db` · `api` · `backend` · `ui` · `batch` · `integration`(외부 연동) · `domain`(업무 규칙)

| # | 결정 | 태그 |
|---|---|---|
| [0001](0001-python-oracledb-without-orm.md) | ORM 없이 python-oracledb로 직접 SQL 작성 | backend, db |
| [0002](0002-iframe-and-separate-backend.md) | 포털 iframe 삽입 + 별도 FastAPI 서비스 + 인증 어댑터 (사용자 ID 전달 방식은 [0022](0022-portal-integration-contract.md)가 확정) | integration, backend |
| [0003](0003-snapshot-erp-project.md) | 전사 Project는 스냅샷으로 복사하고, 차이를 표시해 재동기화 | db, integration |
| [0004](0004-airflow-calls-backend.md) | 배치는 Airflow가 Backend 내부 API(`/internal/jobs/*`)를 호출 | batch, api |
| [0005](0005-admin-query-execution-policy.md) | ADMIN Query는 서비스 계정으로 실행하되 단일 실행기에서 제한 | backend, db |
| [0006](0006-eav-over-json.md) | 구조화된 값은 JSON이 아니라 EAV 행으로 저장 | db |
| [0007](0007-system-level-scope-and-sections.md) | Scope는 System 단위로 고정, Sub Category는 Section 단위로 한 단계만 ([0020](0020-implicit-common-section-and-list-subcat.md)이 Section 구성을 보완) | domain, db |
| [0008](0008-input-definition-versioning.md) | Input 정의 버전 관리: 논리 ID와 버전별 정의를 분리 | domain, db |
| [0009](0009-stored-status-single-engine.md) | Registration Status는 저장하고, 판정은 Python 함수 한 곳에서 | domain, backend |
| [0010](0010-materialize-link-values.md) | Link 값도 `REG_VALUE`에 실제 값으로 저장 | domain, db |
| [0011](0011-predecessor-warn-and-sequential-flow.md) | 선행 System은 차단 대신 경고하고 순차 등록 흐름으로 안내 | domain, ui |
| [0012](0012-default-value-counts-as-filled.md) | 기본값은 어떤 경로로 채워졌든 입력 완료로 인정 | domain |
| [0013](0013-history-scope.md) | 이력은 Input 값 변경과 Registration 이벤트로 한정 | domain, db |
| [0014](0014-checkbox-actions-sql-and-plugins.md) | Checkbox Action은 SQL Action과 코드 플러그인을 함께 지원 | backend, domain |
| [0015](0015-long-format-owner-views.md) | System 담당자 View는 세로형, PIVOT SQL은 복사 기능으로 | db, integration |
| [0016](0016-open-edit-with-history.md) | 수정 권한은 열어 두고 이력으로 추적 | domain |
| [0017](0017-changed-fields-last-write-wins.md) | 값 저장은 변경된 칸만 보내고, 잠금 없이 마지막 저장이 이긴다 | api |
| [0018](0018-screen-level-read-apis.md) | 조회 API는 화면 단위, 쓰기 API는 자원 단위 | api |
| [0019](0019-local-container-env-21c-xe.md) | 로컬 검증은 21c XE 컨테이너, 19c 호환 규칙 준수 | db |
| [0020](0020-implicit-common-section-and-list-subcat.md) | 공통 Section은 항상 1개, 목록형 Sub Category Section은 타입별 1개, User Defined만 목록 쿼리 없이 | domain, ui |
| [0021](0021-r-prefix-for-db-objects.md) | 우리가 만드는 DB 객체 이름에는 모두 `R_` 접두어 | db |
| [0022](0022-portal-integration-contract.md) | 포털 연동 계약: 경로 전달, 사용자 ID, 경로 알림 | integration, ui |
| [0023](0023-python-310-runtime.md) | Backend는 Python 3.10에서 돌아가게 만든다 | backend |
| [0024](0024-owner-knox-id-free-input.md) | System Owner는 Knox ID를 입력한 그대로 저장 | domain |
| [0025](0025-erp-row-by-plm-code.md) | 우리 Project는 `PROJECT_CODE` 단위, 연결된 전사 행은 `PLM_CODE`로 찾는다 | db, integration |
| [0026](0026-plm-project-code-replaces-boi.md) | `PROJECT.BOI_CODE`를 지우고 `PLM_PROJECT_CODE`를 둔다 | db, integration |
| [0027](0027-erp-link-by-plm-code-free-project-code.md) | 등록·ERP 여부는 `PLM_CODE`로 판단하고, `PROJECT_CODE`는 사용자가 고친다 | db, integration |
| [0028](0028-support-end-by-project-pra-date.md) | 지원 기간의 기본 종료일은 Project의 PRA Date다 (Revision MTO 폐지) | domain, db |
| [0029](0029-pr-predecessor-of-p-guidance-only.md) | PR 선행 → P 후행은 등록 안내 전용이다 | domain |
| [0030](0030-s1-filters-scope.md) | S1의 필터는 요약·알림 줄·표를 함께 바꾼다 | ui |
| [0031](0031-input-group-not-subcategory.md) | Item 반복이 아닌 Input 묶음은 Sub Category가 아니라 Input Group(표시 속성)으로 | domain, ui |
| [0032](0032-pm-wording-add-and-registered.md) | PM 화면 용어: Registration 생성은 "추가", IN_PROGRESS는 "등록 완료" | ui |
| [0033](0033-sync-query-writes-to-system-db.md) | Sync Query: 등록 완료·변경을 System 운영 테이블에 쓰는 쿼리를 커밋 후 실행 | domain, backend, db |
| [0034](0034-commit-before-response-and-after-commit.md) | 응답 전에 커밋하고, 커밋 뒤의 작업은 연결에 등록한다 | backend, api |
| [0035](0035-drop-plm-project-code.md) | `PROJECT.PLM_PROJECT_CODE`를 지우고 `PLM_CODE`의 화면 이름을 PLM Project Code로 바꾼다 | db, integration, ui |
| [0036](0036-sync-target-admin-responsibility.md) | Sync Query 대상의 소유자와 이름을 제한하지 않고, 변경 이력은 DB 트리거로 지킨다 | db, backend |
| [0037](0037-system-page-popup-embed.md) | System 페이지 팝업은 앱 주소를 직접 iframe으로 열고, 없는 Revision은 저장할 때 추가한다 | integration, ui, backend |
| [0038](0038-s1-row-remaining-work.md) | S1은 알림 배너 대신 행마다 남은 일을 보여 준다 ([0030](0030-s1-filters-scope.md)의 배치를 대체) | ui |
| [0039](0039-s3-hub-actions-and-work-list.md) | S3 등록 표는 배지와 동작 버튼을 나누고, 남은 일은 한 목록으로 접어 보인다 (P9x·P9zb의 남은 일 규칙을 대체) | ui |
| [0040](0040-pm-screens-in-english.md) | PM 화면과 PM이 받는 메일은 영어, ADMIN 화면은 한국어 (i18n 라이브러리 없음) | ui |
| [0041](0041-external-read-api-shared-token.md) | 부서 시스템용 외부 조회 API는 읽기 전용이고, 공유 키 하나로 보호한다 | api, integration |
| [0042](0042-predefined-option-apis.md) | Dropdown·Button 목록은 코드에 등록된 옵션 API로 가져온다 | api, integration |
| [0043](0043-ext-api-browser-cors.md) | 외부 조회 API는 브라우저에서도 호출할 수 있게 CORS를 연다 (`/ext/*`만) | api, integration |
| [0044](0044-project-code-not-unique.md) | 우리 Project는 `PROJECT_CODE` + NickName 조합으로 유일하고, 전사·운영 데이터는 지금처럼 `PROJECT_CODE`로 찾는다 | db, api, integration |
| [0045](0045-serve-under-base-path.md) | 운영 front는 모든 진입로에서 `/registration` 아래에서 서빙하고, 경로는 빌드 시점(`VITE_BASE_PATH`)에 정한다 | integration, ui |
| [0046](0046-project-revision-id-for-owners.md) | 담당자에게 (Project, Revision)의 고정 키로 `REVISION_ID`를 `PROJECT_REVISION_ID`라는 이름으로 내보낸다 | db, api, integration |
| [0047](0047-zone-name-for-owners.md) | 담당자 View와 외부 조회 API에 화면 구역 이름을 내보낸다 (Input Group은 Section으로 바꾸지 않는다) | db, api, integration |
| [0048](0048-plm-code-shared-by-projects.md) | 여러 Project가 같은 PLM Project Code를 쓸 수 있고, Project 제목은 Project Code다 | db, api, ui, integration |
| [0049](0049-auto-close-projects.md) | PRA Date 30일 뒤 모든 Registration이 끝난 Project는 배치가 종료하고, 사람이 다시 연 Project는 건드리지 않는다 | db, batch |
| [0050](0050-ext-api-client-tokens.md) | 외부 조회 API는 호출하는 쪽(API Client)마다 토큰을 발행하고, 호출을 모두 DB에 기록한다 | db, api, ui, integration |
| [0051](0051-ext-token-check-view.md) | 다른 System은 우리가 발급한 API Token을 해시 View로 검증한다 | db, integration |

[0036](0036-sync-target-admin-responsibility.md)은 [0033](0033-sync-query-writes-to-system-db.md)의 쓰기 대상 제한(앱 스키마, `R_` 접두어)을 대체했다.

[0035](0035-drop-plm-project-code.md)는 [0026](0026-plm-project-code-replaces-boi.md)의 `PLM_PROJECT_CODE`와 [0027](0027-erp-link-by-plm-code-free-project-code.md)의 잠금 필드 중 그 값을 대체했다.

[0044](0044-project-code-not-unique.md)는 [0025](0025-erp-row-by-plm-code.md)·[0027](0027-erp-link-by-plm-code-free-project-code.md)의 `PROJECT_CODE` UNIQUE를 대체했다.

[0048](0048-plm-code-shared-by-projects.md)은 [0027](0027-erp-link-by-plm-code-free-project-code.md)의 `PLM_CODE` UNIQUE를 대체했다.

[0050](0050-ext-api-client-tokens.md)은 [0041](0041-external-read-api-shared-token.md)의 공유 키 1개 인증을 대체했다.

[0009](0009-stored-status-single-engine.md)는 "상태는 저장하지 않고 View로 계산"하던 초기 결정을 대체했다.
