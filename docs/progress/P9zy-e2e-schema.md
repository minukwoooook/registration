# P9zy 진행 기록

계획: [plan/P9zy-e2e-schema.md](../plan/P9zy-e2e-schema.md)

## 완료

- 계획 작성·등록(2026-11-12). compose profile `e2e`, 포트 8001·5174, P9zw 앞에 진행(사용자 결정 2026-11-12).
- 만드는 순서 1: `db/docker-init/04_e2e_schema.sql`(`REG_E2E`, `REG_TEST`와 같은 권한, `REG_SYNC_T` 권한). 지금 volume에는 주석의 `sqlplus` 명령으로 적용했고 `migrate.py reset --dev`가 `REG_E2E`에서 통과했다.
- 만드는 순서 2: compose에 `backend-e2e`(8001, `REG_E2E`)·`frontend-e2e`(5174, `npm ci` 없이 `frontend` 뒤에)를 profile `e2e`로 추가. 둘 다 healthy, 5174의 dev-shell과 `/api/v1/me`가 응답했다.
- 만드는 순서 3: `playwright.config.ts` 5174, `helpers/api.ts` 8001, `p1/foundation.spec.ts`는 helper의 `API`를 쓴다. `helpers/db.ts`·`global-setup.ts`는 `E2E_DB_USER`/`E2E_DB_PASSWORD`(기본 `REG_E2E`)를 쓴다. `DB_USER`는 `.env`에서 `REG`이므로 쓰지 않는다. `make e2e*`가 profile을 먼저 띄우고, `make down`은 profile 컨테이너도 내린다.
- 만드는 순서 4: [e2e/CLAUDE.md](../../e2e/CLAUDE.md)(초기화 경고·snapshot 절차 삭제), [architecture.md](../architecture.md)(서비스 표, 로컬 스키마), [implementation-plan.md](../implementation-plan.md) → 테스트 데이터. [progress.md](../progress.md) 열린 항목 "E2E는 `db-reset` 기준, snapshot 상태로는 안 돌려 봄"은 E2E가 항상 초기화된 `REG_E2E`에서 돌므로 지웠다.
- 통합 시나리오 1·2: `make e2e-smoke` 11 passed(3.0분). 실행 전후 `REG`의 Project 4 · Registration 15 · 값 4 · 마지막 값 이력 시각이 같았고, 테스트 데이터는 `REG_E2E`에만 생겼다(Project 23).

- 통합 시나리오 3: 전체 회귀 `make e2e` 89 passed(15.8분, 실패·flake 없음). 실행 뒤에도 `REG`는 그대로였다. `make lint` 통과.

**문서와 달라진 점**
- 마이그레이션을 추가하지 않았다(앱 스키마가 바뀌지 않는 실행 환경 단계). "단계마다 마이그레이션 하나 이상" 규칙을 "스키마가 바뀌는 단계만"으로 고쳤다([db/CLAUDE.md](../../db/CLAUDE.md), [implementation-plan.md](../implementation-plan.md), 사용자 결정 2026-11-12).

## 남은 일

- 없음. 완료(사용자 확인 2026-11-12).
