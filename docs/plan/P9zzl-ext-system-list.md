# P9zzl. 외부 조회 API: System 목록

**목표**: 부서 시스템이 어떤 System Code가 있는지 API로 알 수 있게 한다(사용자 요청, 2026-12-07). 지금 외부 조회 API는 `{systemCode}`를 알아야만 부를 수 있다. [P9zzg](P9zzg-external-read-api.md)·[P9zzk](P9zzk-ext-project-list.md)의 외부 조회 API에 endpoint 하나를 더하고, 같은 공유 키([ADR-0041](../adr/0041-external-read-api-shared-token.md))로 보호한다.

**결정(사용자 확인 2026-12-07)**
1. 사용 중지된 System도 넣고 `inUse: false`로 표시한다(사용 중지된 System도 `/registrations`로 조회할 수 있다).
2. 필드는 다른 외부 API 응답의 `system`과 같은 4개(`systemCode`, `systemName`, `scope`, `systemGroup`)에 `inUse`만 더한다. 버전 번호, 등록 건수는 넣지 않는다.
3. 필터와 증분 조회는 없다. System Code 순으로 전체를 돌려준다.

**범위**
- Backend: `app/api/ext.py`(`/ext/systems` 라우터, 같은 키 검사), `app/services/ext.py`, `app/models/ext.py`, `app/main.py`, `make gen-api`. 조회는 기존 `repositories/systems.list_all`을 쓴다.
- 문서: [api.md](../api.md#외부-조회), ADR-0041(API 목록에 한 줄).
- 바뀌지 않는 것: migration, View, 화면, 상태 엔진, Query executor, 키 검사 로직.

**엔드포인트**: `GET /api/v1/ext/systems` → `{ "systems": [ { systemCode, systemName, scope, systemGroup, inUse } ] }`.

**완료 기준**
1. 키가 없거나 틀리면(내부 토큰 포함) 401 `UNAUTHENTICATED`, 서버에 키가 없으면 어떤 키로도 401, 올바른 키면 `X-User-Id` 없이 200이다.
2. 모든 System이 System Code 순으로 나온다. 사용 중지된 System은 `inUse: false`, 발행된 버전이 없는 System도 나온다. System이 없으면 `systems: []`.
3. 각 필드가 저장된 값과 같다. 그룹이 없는 System은 `systemGroup: null`.
4. 목록의 System Code로 `/ext/systems/{systemCode}/registrations`를 부를 수 있다(기존 경로와 충돌 없음).
5. 기존 테스트가 그대로 통과한다.

**테스트 (먼저 쓴다)**: `tests/db/test_ext_api.py`에 기준 1~4.

**위험**: 낮다. 읽기 전용이고 기존 System 조회를 재사용한다. 되돌리려면 라우터 등록만 뺀다.

**배포**: Backend만 바뀐다. DB 변경 없음.

**검증**: `tests/db/test_ext_api.py`, `verify.py focused`, `make gen-api`, 단계 완료 때 `verify.py full`. auth 경로(`app/api/ext.py`)를 건드리므로 `REVIEW REQUIRED` 대상이고, 독립 검토를 제안한다.
