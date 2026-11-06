# P9zr. PLM_PROJECT_CODE 삭제 · PLM Project Code 이름 정리

**상태**: 완료(2026-11-06). 한 일은 [진행 기록](../progress/P9zr-remove-plm-project-code.md)에 있다.

**진행 순서**: [P9zq](P9zq-user-defined-item-guidance.md) 다음, P10 앞에 진행한다.

**이 단계 세션의 작업 순서**
1. 단계를 등록한다: [implementation-plan.md](../implementation-plan.md)(다이어그램 노드, 단계 표 행), [progress.md](../progress.md)(`진행 중` 행, 이 파일 링크), 진행 기록 `docs/progress/P9zr-remove-plm-project-code.md`.
2. 아래 "설계 문서 변경"을 먼저 끝낸다.
3. 아래 "만드는 순서"를 TDD로 진행한다. 끝낸 항목은 진행 기록에 바로 적는다.
4. 전체 테스트(`make test`, `make lint`, E2E) → 결과 보고 → 사용자 확인 → 커밋, `p9zr-done` 태그, progress.md `완료`.

**목표**: 전사 View `R_V_ERP_PROJECT`에서 `PLM_PROJECT_CODE`가 없어졌다. 우리 `R_PROJECT`에서도 이 컬럼을 지우고 이 값을 쓰던 기능과 화면을 모두 없앤다. 그다음 화면의 "PLM Functional Project Code"를 "PLM Project Code"로 바꾼다.

**근거** (사용자 결정 2026-11-06):
- 없어지는 것은 `PLM_PROJECT_CODE`(지금 화면 이름 PLM Project Code, 값 예: PPC-0012)뿐이다. `PLM_CODE`(지금 화면 이름 PLM Functional Project Code, 값 예: PLM-0012)는 전사 연결 키라 그대로 둔다.
- 기존 값은 백업하지 않고 지운다. 전사 View에도 값이 없어 되돌릴 수 없다.
- "disable"은 숨기거나 잠그는 것이 아니라 코드와 화면에서 완전히 제거하는 것이다.
- 이름 변경을 같은 단계에서 한다. 단, 삭제가 끝나 테스트가 통과한 뒤에 한다.
- Project 추가 폼뿐 아니라 허브 편집 창의 입력 순서와 전사 검색의 표시 순서도 같게 맞춘다.

## 변경 후 매핑

| 구분 | 지금 | 변경 후 |
|---|---|---|
| `PLM_PROJECT_CODE` 컬럼, API `plmProjectCode` | 화면 이름 PLM Project Code | **삭제** |
| `PLM_CODE` 컬럼, API `plmCode`, URL `?plmCode=` | 화면 이름 PLM Functional Project Code | 이름은 그대로, 화면 이름만 **PLM Project Code** |

`PLM_CODE`의 역할(전사 행 찾기, 등록 여부와 ERP 여부 판단, UNIQUE)은 바뀌지 않는다([ADR-0025](../adr/0025-erp-row-by-plm-code.md), [ADR-0027](../adr/0027-erp-link-by-plm-code-free-project-code.md)). 컬럼을 RENAME하지 않는다.

## 범위

**DB**
- 새 `db/migrations/V023__drop_plm_project_code.sql`: `R_PROJECT.PLM_PROJECT_CODE`를 지운다. 회사 DB에 이미 적용했으므로 [V016](../../db/migrations/V016__plm_project_code.sql)은 고치지 않는다(D3).
- `db/company/`에는 새 스크립트를 만들지 않는다. 회사 `R_V_ERP_PROJECT`는 이미 실제 테이블 위에 있고 임시 테이블 구성은 다시 쓰지 않는다.
- `db/dev/stub/001_external.sql`, `db/dev/seed/003_erp_projects.sql`에서 컬럼과 값을 지운다. `db/dev/snapshot/snapshot.sql`은 손으로 고치지 않고 "만드는 순서" 5번 절차로 다시 내보낸다.

**Backend**
- `repositories/erp.py`: `_SELECT`, `_out`, 검색 조건 `_MATCH`에서 제거. PLM_NAME, PROJECT_NAME, PLM_CODE 검색은 남는다.
- `repositories/projects.py`, `models/projects.py`: 조회·추가·수정, `ErpProjectOut`, `ProjectIn`, `ProjectPatch`, 허브 카드 모델에서 제거. `_row`는 위치로 값을 읽으므로(`r[7]`, `r[:7]`) 인덱스도 함께 고친다.
- `api/projects.py`: 재동기화 필드 매핑 `_FIELD_ATTR`에서 제거. 오류 메시지 2곳의 이름 변경.
- `engine/project_rules.py`: `ERP_FIELDS`는 `plmName, productType, praDate`, `LOCKED_FIELDS`는 `productType, plmName, plmCode`로.
- `services/hub.py`: 비교 값과 카드 값에서 제거.
- `mail.py`: `project_label`을 PLM Name → NickName으로.

**Frontend**
- `ProjectNewPage.tsx`: 입력 칸, `Fields`, `EMPTY`, `pick`, `locked` 타입에서 제거. 필수 입력은 7개에서 6개가 된다.
- `ProjectInfoCard.tsx`: 카드 표시, 편집 칸, `FIELD_LABEL`, `ErpField`에서 제거.
- 입력 순서(Project 추가와 허브 편집 창 모두): Product Type, PLM Project Name, **PLM Project Code**(`plmCode`), Project NickName, Project Code, PRA Date.
- 전사 검색 표시 `erpLabel`과 안내 문구 `SEARCHED`: PLM Project Name, PLM Project Code, Project NickName 순서.
- 허브 카드: 예전 코드 줄이 빠지면 `plmCode` 줄이 앞으로 오므로 이름만 바꾼다.
- `frontend/src/api/schema.d.ts`는 `make gen-api`로 만든다.

**영향 없음**: S1 Project 검색(`PROJECT_CODE`, `PROJECT_NAME`, 별칭만 찾음), `V_REG_*` View, Sync Query, Query 바인드 변수. 저장소 코드 기준이다. 회사 DB에 저장된 SQL은 아래 "이관"의 점검으로 확인한다.

**범위 밖**: `PLM_CODE`의 역할과 컬럼 이름, URL `?plmCode=`와 `?plmName=` 바로가기, API 이름 `plmCode`, 과거 이력 문서(`docs/plan/`, `docs/progress/`의 P9l·P9m 등).

## 설계 문서 변경

- [spec.md](../spec.md): 3. Project 허브(입력 항목 6개, 고정 필드, 비교·재동기화 필드, 잠금 필드, 이름 변경), Milestone 알람과 등록 완료 메일의 Project 이름 순서.
- [api.md](../api.md): `GET /erp/projects`, `POST /projects`, `PATCH /projects/{id}`, `POST /projects/{id}/resync`, 응답 예시.
- [erd.md](../erd.md): `V_ERP_PROJECT`, `PROJECT` 컬럼과 화면 이름(`PLM_CODE = PLM Project Code`).
- [ui/screens.md](../ui/screens.md): 신규 모드, Project 정보 카드.
- 새 ADR-0035와 [adr/README.md](../adr/README.md): 컬럼 삭제와 이름 변경을 기록한다. 'PLM Project Code'의 뜻이 이 단계에서 바뀌었고 그 전 문서는 예전 값을 뜻한다고 적는다. [ADR-0026](../adr/0026-plm-project-code-replaces-boi.md)과 ADR-0027의 해당 부분을 대체한다고 표시한다.
- [progress.md](../progress.md) → 열린 항목: 아래 "이관"의 내용을 넣는다. `V013`~`V022` 적용 항목은 후속 작업까지 끝나 2026-11-06에 지웠다.
- `docs/db-guide.html`: 검색어에 걸리는 줄이 4개 있고 화면 이름도 바꿔야 할 수 있다. 에이전트 접근이 막혀 있으므로 사용자가 직접 고치거나 접근을 허용해야 한다.

## 만드는 순서 (각 줄이 테스트 → 구현)

컬럼을 지우기 전에 백엔드에서 먼저 뺀다. 회사 배포 순서(백엔드 → `V023`)를 그대로 검증하기 위해서다.

**테스트를 고치는 원칙**: 이 필드로 증명하던 규칙이 남으면 테스트를 지우지 않고 남는 필드로 옮긴다.

| 남는 규칙 | 지금 테스트 위치 | 옮길 필드 |
|---|---|---|
| 고른 필드만 재동기화 | `e2e/p3/project.spec.ts:60-80`, `test_projects_api.py:217-229` | `praDate` 또는 `productType` |
| 변형 행과만 비교·재동기화 | `test_projects_api.py:341-349` | `plmName` |
| 전사 값이 null이어도 차이로 표시 | `test_project_rules.py:50-53` | `plmName` |
| 전사 값이 비면 잠그지 않음 | `test_project_rules.py:92-93`, `test_projects_api.py:107-109, 307-311`, `ProjectInfoCard.test.tsx:185`, `ProjectNewPage.test.tsx:186-203` | `plmName` 또는 `productType` |
| 전사 행이 없으면 409 | `test_projects_api.py:366` | `plmName` |

**A. 삭제**
1. 규칙(unit): `ERP_FIELDS`, `LOCKED_FIELDS`에서 제거. `test_project_rules.py`.
2. 메일(unit, db): PLM Name이 비면 NickName. `test_mail_recipients.py`, `test_ready_mail_api.py`, `test_alarms_api.py`의 대체 이름 테스트를 바꾼다.
3. 전사 검색(db): 응답에 `plmProjectCode`가 없고 이 값으로 찾아지지 않는다. `test_erp_api.py`.
4. Project API(db): 생성·수정·허브·비교·재동기화에서 제거, 재동기화에 `plmProjectCode`를 보내면 400 `UNKNOWN_FIELD`, 생성·수정에 보내면 무시된다. `test_projects_api.py`, `test_hub_api.py`, `helpers.py`의 요청 값.
5. `V023`, stub, seed, snapshot. `helpers.py`의 `DEV_ERP_PROJECT` INSERT 컬럼은 여기서 뺀다. 3번의 "찾아지지 않음" 테스트는 stub 컬럼이 없어지면 뜻이 없어지므로 지운다. 로컬 REG는 사용자 확인 후 아래 순서로 옮긴다(`make test`는 `REG_TEST`를 쓰므로 영향이 없다). `make up`은 `db-init`으로 밀린 마이그레이션을 자동 적용하므로, `V023` 파일을 만든 뒤에는 1번을 끝낼 때까지 `make up`을 실행하지 않는다.
   1. `make db-snapshot`으로 현재 데이터를 받는다. 이 파일은 옛 컬럼을 포함하므로 `V023` 뒤에는 불러올 수 없다.
   2. `docker compose run --rm db-init`으로 `V023`을 적용하고, 로컬 `R_V_ERP_PROJECT`를 컬럼 없이 다시 정의한 뒤 `DEV_ERP_PROJECT`에서 컬럼을 지운다. stub은 다시 실행되지 않으므로 직접 한다.
   3. `make db-snapshot`을 다시 실행해 새 구조의 `snapshot.sql`을 만든다.
6. `make gen-api`.
7. Project 추가(Vitest): 칸 제거, 6개 입력으로 저장, 전사 행을 고르면 값이 채워짐. `ProjectNewPage.test.tsx`, `projectFixtures.ts`. `ProjectNewPage.tsx:42`의 주석과 테스트 이름의 "seven"도 고친다(`ProjectNewPage.test.tsx`, `project.spec.ts`, `test_projects_api.py`).
8. 허브 카드·편집(Vitest): 표시, 편집 칸, 비교 라벨 제거. `ProjectInfoCard.test.tsx`.
9. 여기서 `make test`, `make lint`가 통과해야 B로 넘어간다.

**B. 이름 변경과 위치 이동**

'PLM Project Code'가 삭제 대상이면서 새 이름이기도 해서, A를 끝낸 뒤에 시작한다. 함께 바꾸면 테스트가 다른 칸을 찾고도 통과할 수 있다.

10. Project 추가(Vitest): 새 이름의 칸이 `plmCode` 값을 쓰고, 입력 순서, 중복 등록 안내 문구, `erpLabel`, `SEARCHED`.
11. 허브 카드·편집(Vitest): 카드 표시, 편집 칸 이름과 순서, "전사에서 … 찾을 수 없음" 문구.
12. 오류 메시지(db): `api/projects.py`의 "이미 다른 Project가 쓰는 …", "전사에 없는 …". `test_projects_api.py`.

## 통합 확인

- E2E `e2e/p3/project.spec.ts`, `e2e/helpers/api.ts`를 고친다.
  - 전사 값 변경 시나리오의 `PLM_PROJECT_CODE` UPDATE를 `PRA_DATE` UPDATE로 바꾼다. PLM Project Name만 재동기화한 뒤 PM이 고른 2027-04-30이 남고 "전사 값과 다름 1"이 보이는지 확인한다.
  - "전사 값이 비어 있으면 PM이 입력" 시나리오는 Uly 행의 INSERT에서 `PRODUCT_TYPE`을 빼고, PM이 Product Type을 고를 때까지 저장이 잠기는지 확인한다.
  - `getByLabel("PLM Project Code")`가 `PLM_CODE` 값(`PLM-…`)을 가리키는지 값까지 확인한다.
- `make db-reset` 두 번 같은 결과, `make test`, `make lint`, 앞 단계 E2E 회귀.
- 잔여 검색: 코드·현재 문서에서 `PLM_PROJECT_CODE`, `plmProjectCode`, `plm_project_code`, `PPC-`, `PLM Functional`이 0건이다. 다음은 뺀다: 이력 문서(`docs/plan/`, `docs/progress/`), `V016`, `V023`, `db/company/002·004`, ADR-0026·0027·0035, `UNKNOWN_FIELD`와 필드 무시를 확인하는 테스트, `docs/db-guide.html`(사용자가 고친다).
- `seven`, `7개`도 Project 입력 항목을 뜻하는 곳에 남지 않았는지 찾는다.
- Playwright MCP로 Project 추가와 허브 카드·편집을 1440 / 1100 / 820px로 본다.
- E2E와 `make db-reset`은 로컬 REG 데이터를 지운다. 미리 알리고, "만드는 순서" 5번을 마친 로컬 REG에서 snapshot을 받은 뒤 사용자 확인 후 실행하고 `make db-load-snapshot`으로 복원한다.

## 이관

- 회사 DB는 `V022`까지 적용됐고, 사용자가 SQL을 파일별로 직접 수행한다. 회사 `R_V_ERP_PROJECT`는 이미 실제 테이블 위에 있다.
- **`V023` 적용 전에 저장된 SQL을 점검한다.** `SELECT QUERY_ID, PURPOSE FROM R_ADMIN_QUERY WHERE UPPER(SQL_TEXT) LIKE '%PLM_PROJECT_CODE%'`를 실행한다. Sync Query도 `R_SYS_SYNC_STMT.QUERY_ID`로 이 테이블의 SQL을 쓰므로 함께 찾아진다. 행이 나오면 그 SQL을 고친 뒤 적용한다. 그대로 두면 실행할 때 `ORA-00904`가 난다.
- **배포 순서는 백엔드·프론트 → `V023`이다.** `V019`, `V022`와 반대다. 구버전 백엔드는 `R_PROJECT`를 읽을 때 이 컬럼을 조회하므로 `V023`을 먼저 적용하면 Project 조회 전체가 실패한다. 새 백엔드는 컬럼이 남아 있어도 동작한다.
- 프론트는 백엔드와 함께 배포한다. 구버전 화면은 전사 행을 골라도 없어진 값이 필수로 남아 저장 버튼이 잠긴다. 열려 있던 화면은 새로고침해야 한다.
- 회사 `R_V_ERP_PROJECT`에서 컬럼이 이미 빠졌다면, 현재 배포본의 전사 조회(전사 검색, ERP Project 허브, 수정, 재동기화)는 `ORA-00904`로 실패한다. 회사 환경에서 먼저 확인하고, 실패하면 이 단계를 우선 배포한다.
- 사용자에게 공지: 'PLM Project Code'가 이제 PLM-0012 같은 값을 보여 준다. 예전 PPC-0012 값은 없어진다.

## 검토 결과 (2026-11-06)

- 재동기화 요청의 `plmProjectCode`는 400 `UNKNOWN_FIELD`로 거절한다. 새 백엔드는 이 필드를 차이로 내보내지 않으므로 배포 전에 열어 둔 화면에서만 보낼 수 있다.
- `ProjectIn`, `ProjectPatch`는 모르는 필드를 무시한다. `CamelModel`에 `extra` 설정이 없기 때문이다. 구버전 요청은 오류 없이 그 값만 버려진다.
- E2E의 "전사 값이 비어 있으면 PM이 입력" 시나리오는 `PRODUCT_TYPE`으로 바꾼다.
