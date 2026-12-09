# P9zzo. 외부 조회 API: Project에 등록된 System 목록

**목표**: 부서 시스템이 Project 하나를 주면 그 Project에 등록된 System을 한 번에 받게 한다(사용자 요청, 2026-12-09). 지금은 System마다 `/ext/systems/{systemCode}/registration`을 따로 불러야 한다. [P9zzg](P9zzg-external-read-api.md)·[P9zzk](P9zzk-ext-project-list.md)·[P9zzl](P9zzl-ext-system-list.md)의 외부 조회 API에 endpoint 하나를 더하고, 같은 공유 키([ADR-0041](../adr/0041-external-read-api-shared-token.md))로 보호한다.

**결정(사용자 확인 2026-12-09)**
1. Project는 단건 확인 API와 같이 `projectId`, `plmCode`, `projectCode`(+선택 `projectName`) 중 **정확히 하나**로 가리킨다. 판정과 오류(400 `ONE_KEY_REQUIRED`, 404, 409 `AMBIGUOUS`)는 `services/project_ref.resolve`를 그대로 쓴다([ADR-0044](../adr/0044-project-code-not-unique.md)).
2. 기본은 모든 상태(`INCOMPLETE`, `IN_PROGRESS`, `DONE`, `DEACTIVATED`)를 돌려주고 항목마다 `status`를 준다. `status`를 주면(여러 번 가능) 그 상태만 돌려준다.
3. System별로 묶고 그 아래 Registration 목록을 둔다. P System은 1건(`revision: null`), PR System은 Revision마다 1건이다.
4. 입력 값(`values`, `items`)은 넣지 않는다. 값은 단건 확인 API로 받는다.

**범위**
- Backend: `app/api/ext.py`(`projects_router`에 `/systems`, 같은 키 검사), `app/services/ext.py`, `app/repositories/ext.py`(`R_V_REG_SUMMARY`를 `PROJECT_ID`로 읽고 System 이름·Scope는 `R_SYS_SYSTEM`에서), `app/models/ext.py`, `make gen-api`.
- 문서: [api.md](../api.md#외부-조회), ADR-0041(API 목록에 한 줄).
- 바뀌지 않는 것: migration, View, 화면, 상태 엔진, Query executor, 키 검사 로직, Project 판정 로직.

**엔드포인트**: `GET /api/v1/ext/projects/systems?projectId=|plmCode=|projectCode=(&projectName=)&status=`
```json
{ "project": { "projectId": 12, "projectCode": "PRJA", "projectName": "A칩", "plmCode": "PLM-A" },
  "systems": [
    { "systemCode": "BUSCFG", "systemName": "Bus Config", "scope": "PR", "systemGroup": "Infra",
      "registrations": [
        { "revision": "EVT0", "status": "IN_PROGRESS", "missingCount": 0, "supportStart": null,
          "supportEnd": "2027-03-31", "versionNo": 3, "updatedAt": "2026-12-01T10:00:00" } ] } ] }
```
System은 System Code 순, Registration은 Revision 이름 순(P System은 `null` 1건). Registration 필드의 뜻은 `/ext/systems/{systemCode}/registrations`의 한 건과 같다.

**완료 기준**
1. 키가 없거나 틀리면 401 `UNAUTHENTICATED`, 서버에 키가 없으면 어떤 키로도 401, 올바른 키면 `X-User-Id` 없이 200이다.
2. Project 판정이 단건 확인 API와 같다: 키가 없거나 둘 이상이면 400 `ONE_KEY_REQUIRED`, 없는 Project는 404(준 키의 이름), `projectCode`만으로 여럿이면 409 `AMBIGUOUS`, `projectCode`+`projectName`이면 그 한 건. `plmCode`·`projectId`로도 찾는다.
3. `status`가 없으면 그 Project의 모든 Registration(4개 상태)이, 있으면 그 상태만 나온다. 알 수 없는 상태는 400 `VALIDATION_FAILED`.
4. System별로 묶이고, PR System은 Revision마다 1건, P System은 `revision: null` 1건이다. 각 필드가 저장된 값과 같다. 같은 Project Code의 다른 Project, 다른 Project의 Registration은 섞이지 않는다.
5. 등록된 System이 없거나 `status`로 모두 걸러지면 200 `systems: []`(`project`는 채움).
6. 목록은 읽기 전용 트랜잭션에서 읽는다.
7. 기존 테스트가 그대로 통과한다.

**테스트 (먼저 쓴다)**: `tests/db/test_ext_api.py`에 기준 1~6.

**위험**: 낮다. 읽기 전용이고 기존 View와 Project 판정을 재사용한다. 되돌리려면 경로 하나를 뺀다.

**배포**: Backend만 바뀐다. DB 변경 없음(V029의 `R_V_REG_SUMMARY.PROJECT_ID`를 쓰므로 V029가 적용된 DB여야 한다).

**검증**: `tests/db/test_ext_api.py`, `verify.py focused`, `make gen-api`, 단계 완료 때 `verify.py full`. auth 경로(`app/api/ext.py`)를 건드리므로 `REVIEW REQUIRED` 대상이고, 독립 검토를 제안한다.
