# P9zzq. 외부 조회 API: `status=ALL`

**목표**: 외부 조회 API의 `status` 필터에 모든 상태를 뜻하는 `ALL`을 더한다(사용자 요청, 2026-12-11). 지금은 모든 상태를 받으려면 4개 값(`INCOMPLETE`, `IN_PROGRESS`, `DONE`, `DEACTIVATED`)을 모두 적어야 한다. 받는 값만 늘어나므로 기존 호출은 그대로 동작한다.

**결정(사용자 확인 2026-12-11)**
1. `status=ALL`은 4개 상태 전부다.
2. `ALL`은 혼자서만 쓴다. 다른 상태값과 함께 주면(예: `status=ALL&status=DONE`) 400 `VALIDATION_FAILED`(`{ field: "status", reason: "ALL_WITH_OTHERS" }`)다. `ALL`을 두 번 준 것은 한 번과 같다.
3. 대상은 `status`를 받는 두 API다: `GET /ext/systems/{systemCode}/registrations`, `GET /ext/projects/systems`. `status`가 없을 때의 기본값은 바꾸지 않는다(앞은 `IN_PROGRESS`만, 뒤는 모든 상태).
4. 응답의 `status`는 그대로 4개 값 중 하나다(`ALL`은 요청에만 쓴다).

**범위**
- Backend: `app/models/ext.py`(요청용 상태 타입에 `ALL`), `app/services/ext.py`(`ALL` 해석과 혼합 검사), `app/api/ext.py`(두 경로의 `status` 타입), `make gen-api`.
- 문서: [api.md](../api.md#외부-조회)의 두 행.
- 바뀌지 않는 것: 키 검사, 응답 모양, SQL, View, migration, 화면.

**완료 기준**
1. `/registrations?status=ALL`은 4개 상태의 Registration과 값을 모두 돌려주고, 4개 값을 모두 준 것과 응답이 같다. `updatedSince`와 함께 쓸 수 있다.
2. `/ext/projects/systems?status=ALL`은 `status` 없이 부른 것과 응답이 같다.
3. 두 API 모두 `ALL`과 다른 상태를 함께 주면 400 `ALL_WITH_OTHERS`, `ALL`을 두 번 주면 200이다.
4. `status` 없이 부른 기본 동작, 개별 상태 필터, 알 수 없는 상태의 400은 그대로다.
5. 키 없이 부르면 `status`와 상관없이 401이다.
6. 기존 테스트가 그대로 통과한다.

**테스트 (먼저 쓴다)**: `tests/db/test_ext_api.py`에 기준 1~5.

**위험**: 낮다. 읽기 전용 필터 값 하나를 더한다. 되돌리려면 타입에서 `ALL`을 뺀다(그 사이 `ALL`을 쓰기 시작한 호출은 400이 된다).

**배포**: Backend만 바뀐다. DB 변경 없음.

**검증**: `tests/db/test_ext_api.py`, `verify.py focused`, `make gen-api`, 단계 완료 때 `verify.py full`. auth 경로(`app/api/ext.py`)를 건드리므로 `REVIEW REQUIRED` 대상이고, 독립 검토를 제안한다.
