# P4. Registration 기본: 생성 · 입력 폼 · 상태 엔진

**결과**: 빈 볼륨에서 `make up`, `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 185 · DB 통합 185 · Frontend 151), `make e2e`(P0 5 + P1 4 + P2 5 + P3 4 + P4 6)가 통과했다.

**문서와 달라진 점**
- D7 확정: `POST /internal/dev/clock`(`{date | null}`)은 `DEV_CLOCK_ENABLED`가 켜진 로컬에서만 라우트를 등록한다(implementation-plan.md, api.md).
- API 추가: `GET /systems/{id}/new-form?projectId=&revisionId=`(S4 입력 단계, Registration 없이 기본값이 채워진 폼)(api.md).
- `POST /registrations`·values `PATCH` 응답에 `warnings`(`DEFAULT_NOT_IN_OPTIONS`)를 더했다. 화면은 경고 메시지로 보여준다(api.md).
- 폼의 Input `attrs`는 정의와 같은 `[{key, values}]` 모양이고, `dependsOn`(기본값 쿼리가 기다리는 `:in_*` Input)을 더했다(api.md).
- Project·Revision `DELETE ?dryRun=true` 응답은 `{deletable, registrations:[{id, systemName, revisionName, deletable}]}`이다. 값 검증 실패 사유 코드를 api.md에 적었다.

**구현 메모**
- 상태 판정은 `app/engine/status_engine.py`의 `compute_status(RegFacts, today)`(순수 함수), 값 검증·정적 기본값은 `app/engine/value_rules.py`다. 서비스(`app/services/registrations.py`)의 `recompute`가 저장 상태와 다르면 `REGISTRATION`을 고치고 `REG_EVENT_HIST`(STATUS, 사유)를 남긴다.
- 값 저장은 모든 칸을 먼저 검증하고, 하나라도 틀리면 아무것도 저장하지 않는다(400, 칸별 사유). 그다음 Item 삭제 → Item 추가·복원(새 칸에 기본값) → 값 변경 → 기다리던 쿼리 기본값 순서로 처리한다.
- DEACTIVATED는 따로 플래그를 두지 않고 저장된 상태 자체로 판단한다(P5의 비활성화가 이 값을 쓴다).
- 등록 건이 있는 System은 Scope 변경·삭제가 409다(P2에서 미룬 규칙).
- S4의 [저장하고 등록]은 바꾼 칸이 없어도 누를 수 있다(필수가 모두 기본값인 System, ADR-0012). 저장 후 이동은 이탈 경고가 풀린 뒤에 한다.
- 날짜 고정은 backend 프로세스 메모리에 있다. 로컬 compose는 worker 하나라서 문제없다. E2E는 테스트가 끝나면 고정을 푼다.
- 날짜만 바꿔서는 저장된 상태가 바뀌지 않는다. 이벤트(값 저장, MTO 변경 등)가 있어야 다시 계산한다. 매일 도는 재계산 배치는 P9다.

**남은 일**
- Block처럼 목록이 있는 Sub Category의 Item 고르기, 쿼리 옵션 목록, Action, 값 불러오기, 이력 화면, 비활성화, 삭제 화면은 P5다. P4 E2E의 MIN_ITEMS·Item 복원 시나리오는 User Defined Sub Category로 확인했다.
- Link 누락 판정과 동기화(`linkedUpdated`, `invalidated`)는 자리만 있고 P6에서 채운다.
- S4의 추천 카드·등록 계획 패널은 P6·P7이다.

**다음 단계 전에 정할 것**: 없음(P5에 필요한 결정 항목 없음).
