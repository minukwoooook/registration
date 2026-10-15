# P0. 환경 셋업

**결과**: 빈 볼륨에서 `make up`, `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 28 · DB 통합 17 · Frontend 12), `make e2e`(5)가 통과했다.

**문서와 달라진 점**
- 결정 D1~D4, D8~D10 확정.
- 사용자를 확인할 수 없으면 401 `UNAUTHENTICATED`(api.md). 요청 본문 형식 오류의 `fields`는 `{ field, reason }`(api.md).
- 적용기 기록용 테이블(`SCHEMA_VERSION`, 로컬 전용 `DEV_SCRIPT_LOG`)은 공통 컬럼 예외(erd.md).
- 메일 stub `DEV_MAIL_OUTBOX`를 P0에서 만들었다(D8, 원래 P7).

**구현 메모**
- `db/dev`는 `stub/` → `seed/` 순으로 적용하고 `DEV_SCRIPT_LOG`에 기록한다. `db-init`은 미적용분만, `make db-reset`은 스키마를 비우고 전부 적용한다.
- 테스트 스키마 `REG_TEST`는 XE 볼륨을 처음 만들 때 `db/docker-init`이 만든다.
- Frontend는 `/me`를 `AppLayout` 안에서 조회한다(아직 다른 사용처가 없음).

**남은 일**
- `make job`은 있지만 `/internal/jobs/*`가 P7에 생기기 전까지는 404다.
- 부모 창에 알리는 경로에 `?userId=`가 들어 있다. 포털 연동 방식이 정해지면 뺄지 정한다.

**다음 단계 전에 정할 것**: D5(API 타입 공유, 추천 `openapi-typescript`).
