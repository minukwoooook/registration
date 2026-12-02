# P9zzg. 외부 조회 API

**목표**: ADMIN(부서원)이 만든 다른 시스템이 HTTP로 Registration을 조회하게 한다(사용자 요청, 2026-12-01). System Code를 주면 그 System이 지원하는 Project(PR이면 Revision까지)와 입력된 값을 돌려준다. 지금 담당자가 정보를 받는 방법은 DB View(`V_REG_SUMMARY`, `V_REG_VALUE`, [ADR-0015](../adr/0015-long-format-owner-views.md))와 Sync Query(push, [ADR-0033](../adr/0033-sync-query-writes-to-system-db.md))이고, 이 단계는 세 번째 방법으로 **읽기 전용 pull API**를 더한다. 왜 이렇게 정했는지는 [ADR-0041](../adr/0041-external-read-api-shared-token.md)에 있다.

**결정(사용자 확인 2026-12-01)**
1. 인증은 공유 키 1개(`EXTERNAL_API_TOKEN`, `Authorization: Bearer …`)다. `INTERNAL_API_TOKEN`과 다른 키다. `X-User-Id`는 보지 않는다.
2. 키 하나로 모든 System을 조회할 수 있다(System별 제한 없음).
3. 읽기만 한다. 외부에서 Registration을 만들거나 값을 쓰는 API는 두지 않는다.
4. API는 3개다: System별 Registration 목록, 단건 확인, Input 정의.
5. 목록은 기본적으로 `IN_PROGRESS`만 돌려주고, `status`를 주면 그 상태들을 돌려준다.
6. 값은 Input Key마다 **항상 문자열 배열**로 준다(단일 값도 `["ABC"]`). 정의에서 다중 여부가 바뀌어도 호출하는 쪽 코드가 깨지지 않는다. 값이 없는 Input은 키를 넣지 않는다. 버전에서 빠진 Input의 값(`IN_VERSION_YN = 'N'`)과 삭제된 Item의 값은 넣지 않는다(P9zzf 값 목록 SQL과 같은 기준).
7. 경로 접두어는 `/api/v1/ext`이고, 응답 모양은 [api.md](../api.md#외부-조회)의 예시대로다(사용자 확인 2026-12-02).

**범위**
- Backend: `app/api/ext.py`(라우터, 토큰 검사), `app/services/ext.py`(묶기), `app/repositories/ext.py`(조회 SQL), `app/models/ext.py`, `app/config.py`(`external_api_token: str = ""`), `app/main.py`(라우터 등록).
- 조회는 `R_V_REG_SUMMARY`, `R_V_REG_VALUE`를 읽는다. View, 화면, API가 같은 정의로 "지원 중"을 판단하게 하려는 것이다. Input 정의는 System의 최신 PUBLISHED 버전에서 읽는다.
- 설정: `.env.example`, `docker-compose.yml`에 `EXTERNAL_API_TOKEN`을 추가한다.
- 문서: [api.md](../api.md)(규약, 외부 조회, 예시), ADR-0041, [architecture.md](../architecture.md)(auth adapter 옆에 외부 조회 토큰 한 줄), P10 이관 문서의 환경 변수 목록.
- 바뀌지 않는 것: migration, View, 화면(`schema.d.ts`는 `make gen-api`로 갱신만), 상태 엔진, Query executor.

**엔드포인트** (자세한 내용은 [api.md](../api.md#외부-조회))
1. `GET /api/v1/ext/systems/{systemCode}/registrations?status=&updatedSince=`
2. `GET /api/v1/ext/systems/{systemCode}/registrations/{projectCode}?revision=`
3. `GET /api/v1/ext/systems/{systemCode}/inputs`

**완료 기준**
- 인증
  - 토큰이 없거나 틀리면 401 `UNAUTHENTICATED`다.
  - `INTERNAL_API_TOKEN`으로 호출해도 401이다.
  - `EXTERNAL_API_TOKEN`이 설정되지 않았으면(빈 값) 어떤 토큰으로도 401이다(닫힌 상태가 기본).
  - 올바른 토큰이면 `X-User-Id` 없이 200이다. 반대로 외부 토큰으로 `/internal/jobs/*`를 호출하면 401이다.
- 목록
  - `status`가 없으면 IN_PROGRESS만 나온다. `status=IN_PROGRESS&status=INCOMPLETE`처럼 여러 개를 줄 수 있다.
  - 알 수 없는 상태 값이면 400 `VALIDATION_FAILED`다.
  - 없는 System Code는 404다. 사용 중지된 System의 Registration도 나온다.
  - 각 Registration에는 `projectCode`, `projectName`, `revision`(P System이면 `null`), `status`, `missingCount`, `supportStart`, `supportEnd`(PRA Date로 대체한 값), `versionNo`, `updatedAt`과 값이 있다.
  - 값: 공통 Section 값은 Input Key마다 배열이고, 다중 값은 `VALUE_SEQ` 순서다. Item별 Input Group은 Item마다 묶인다. Link 값도 들어간다.
  - 빠지는 값: 버전에서 빠진 Input의 값, 삭제된 Item의 값, 값이 없는 Input의 키.
  - Input이 없는 System이나 값이 없는 Registration은 빈 값으로 나온다.
  - `updatedSince`: `V_REG_SUMMARY.UPDATED_AT >= updatedSince`인 건만 나온다(경계 포함). 형식이 틀리거나 시간대가 붙어 있으면 400이다. 시각은 DB 시각 그대로이고 시간대가 없다(사용자 결정 2026-12-02: 로컬 DB는 UTC, 회사 DB 시간대는 모름).
- 단건
  - Registration이 있으면 상태에 상관없이 200이고, 응답 모양은 목록의 한 건과 같다. 없으면 404다.
  - PR System에 `revision`이 없거나, P System에 `revision`이 있으면 400이다.
- 정의: 최신 PUBLISHED 버전의 `versionNo`와 Section(key, 이름, Sub Category 타입), Input(key, 라벨, 타입, 필수, 다중)이 나온다. 발행된 버전이 없으면 `versionNo: null`, `sections: []`다.
- 기존 테스트가 그대로 통과한다.

**테스트 (먼저 쓴다)**
- `tests/db/test_ext_api.py`: 위 기준을 API로 확인한다(XE). P·PR System, Item Section, 다중 값, Link 값, 버전에서 빠진 Input, 삭제된 Item, 상태 필터, `updatedSince` 경계(같은 시각 포함·이전 시각 제외)를 다룬다. 시각은 clock 모듈로 고정할 수 없으므로(View가 DB 시각을 씀) 실제 값을 읽어 경계에 사용한다.
- `tests/unit/test_ext_grouping.py`: View 행 → 응답 묶기(공통·Item, 순서, 빈 행)를 확인한다.

**위험**
- **키 하나 공유**: 누가 호출했는지 구분하지 못하고, 키를 바꾸면 모든 호출 시스템을 함께 바꿔야 한다(사용자 수용). 호출하는 쪽은 키를 서버 설정에만 두어야 한다.
- **식별자 변경**: Project Code와 Revision 이름은 바꿀 수 있다(이력 테이블이 있음). 바뀌면 호출하는 쪽의 매핑이 깨진다. 응답의 `projectCode`는 현재 값이다.
- **증분 조회의 빈틈**: `updatedSince`로는 삭제된 Registration을 알 수 없다. `status=IN_PROGRESS`와 함께 쓰면 DONE이나 DEACTIVATED로 바뀐 건이 빠진다. 증분으로 받으려면 모든 상태를 요청하고, 가끔 전체를 다시 받으라고 안내한다(api.md에 적는다).
- **성능**: `V_REG_SUMMARY.UPDATED_AT`은 이력 테이블로 계산한다. System 하나의 Registration 수에서는 문제가 없을 것으로 보지만, 로컬 시드에서 응답 시간을 재서 기록한다.

**배포**: Backend만 바뀐다. 회사 환경에 `EXTERNAL_API_TOKEN`을 설정하기 전에는 API가 닫혀 있다(401). 되돌리려면 라우터 등록만 빼면 된다.

**검증**: `tests/db/test_ext_api.py`, `verify.py focused`, `make gen-api`, 단계 완료 때 `verify.py full`. 화면이 바뀌지 않아 E2E는 추가하지 않는다(단계 완료 기준의 E2E는 따른다). auth 경로를 건드리므로 `REVIEW REQUIRED` 대상이고, 독립 검토를 제안한다.
