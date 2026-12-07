# P9zzk. 외부 조회 API: Project 목록

**목표**: 부서 시스템이 이 시스템에서 관리하는 Project(`R_PROJECT`) 전체를 HTTP로 받게 한다(사용자 요청, 2026-12-07). [P9zzg](P9zzg-external-read-api.md)의 외부 조회 API에 endpoint 하나를 더한다. 같은 공유 키(`EXTERNAL_API_TOKEN`, [ADR-0041](../adr/0041-external-read-api-shared-token.md))로 보호한다.

**결정(사용자 확인 2026-12-07)**
1. PLM 연결 여부는 저장된 `SOURCE` 기준이다. `source`(`ERP`/`LOCAL`)를 그대로 주고, `plmLinked`(= `source == 'ERP'`)를 함께 준다. 지금 전사 행이 있는지는 조회하지 않는다(허브의 `erpRowMissing`은 넣지 않음).
2. PRA Date, Revision 목록, Product Type 이름을 함께 준다.
3. 증분 조회(`updatedSince`)는 두지 않는다. 항상 전체를 돌려준다.
4. "System별로 등록된 Project 목록"과 "System별 입력 값(Project 또는 PR 단위)"은 새 API를 만들지 않고 기존 `GET /ext/systems/{systemCode}/registrations`를 쓴다(모든 상태가 필요하면 `status`를 4개 모두 준다).

**범위**
- Backend: `app/api/ext.py`(`/ext/projects` 라우터, 같은 키 검사), `app/services/ext.py`, `app/repositories/ext.py`(`R_PROJECT` + `PRODUCT_TYPE` LEFT JOIN, `R_PROJECT_REVISION`), `app/models/ext.py`, `app/main.py`(라우터 등록), `make gen-api`.
- 문서: [api.md](../api.md#외부-조회), ADR-0041(API 목록에 한 줄 추가).
- 바뀌지 않는 것: migration, View, 화면, 상태 엔진, Query executor, 키 검사 로직.
- Project 목록은 담당자 View에 대응하는 것이 없어 `R_PROJECT`를 직접 읽는다(ADR-0041의 "View를 읽는다"는 Registration 조회에 대한 것이다).

**엔드포인트**: `GET /api/v1/ext/projects` → `{ "projects": [ … ] }`, Project Code 순. 한 건의 필드:
`projectCode`, `projectName`(NickName), `productTypeCode`, `productTypeName`(`PRODUCT_TYPE`에 없으면 null), `plmCode`, `plmName`, `praDate`, `source`, `plmLinked`, `status`(Project Status `ONGOING`/`CLOSED`), `createdAt`, `updatedAt`, `revisions`(Revision 이름 배열, 허브와 같은 순서).

**완료 기준**
1. 키가 없거나 틀리면 401 `UNAUTHENTICATED`, 서버에 키가 없으면 어떤 키로도 401, 올바른 키면 `X-User-Id` 없이 200이다.
2. `R_PROJECT`의 모든 Project가 Project Code 순으로 나온다(ONGOING·CLOSED, ERP·LOCAL, Registration이 없는 Project 포함). Project가 없으면 `projects: []`.
3. 각 필드가 저장된 값과 같다. ERP Project는 `plmLinked: true`, LOCAL은 `false`. PLM 값이 빈 LOCAL Project는 `plmCode`·`plmName`이 null. PRA Date가 빈 Project는 `praDate: null`.
4. `productTypeName`은 `PRODUCT_TYPE.NAME`이고, 그 코드가 `PRODUCT_TYPE`에 없으면 null이다(Project는 빠지지 않는다).
5. `revisions`는 그 Project의 Revision 이름을 허브와 같은 순서(`SORT_ORDER`, `REVISION_ID`)로 담는다. 없으면 `[]`.
6. `createdAt`·`updatedAt`은 DB 시각 그대로, 시간대 없이 준다(P9zzg와 같음). `updatedAt`은 Project 행을 편집할 때만 바뀐다(Revision·Team·Alias 변경은 반영하지 않음, api.md에 적는다).
7. Project 목록과 Revision 목록은 읽기 전용 트랜잭션 하나에서 읽는다.
8. 기존 테스트가 그대로 통과한다.

**테스트 (먼저 쓴다)**: `tests/db/test_ext_api.py`에 기준 1~7(API로 확인, 7은 기존 snapshot 테스트와 같은 방식).

**위험**
- 한 응답에 모든 Project가 들어간다. 지금 Project 수(수백 건 이하로 예상)에서는 문제가 없을 것으로 보고, 페이지 나누기는 두지 않는다.
- 삭제된 Project와 Project Code 변경은 호출하는 쪽이 전체를 다시 받아 비교해야 안다(P9zzg와 같은 한계).
- `source`는 저장 시점의 판단이다. 전사 행이 나중에 사라져도 `ERP`로 남는다(사용자 결정 1).

**배포**: Backend만 바뀐다. DB 변경 없음. 되돌리려면 라우터 등록만 뺀다.

**검증**: `tests/db/test_ext_api.py`, `verify.py focused`, `make gen-api`, 단계 완료 때 `verify.py full`. 화면이 바뀌지 않아 E2E는 추가하지 않는다. auth 경로(`app/api/ext.py`)를 건드리므로 `REVIEW REQUIRED` 대상이고, 독립 검토를 제안한다.
