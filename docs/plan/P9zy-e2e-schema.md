# P9zy. E2E 전용 schema (REG_E2E)

**진행 순서**: [P9zv](P9zv-s8-edit-keep-and-preview.md) 다음, [P9zw](P9zw-s8-form-builder-ui.md) 앞에 진행한다(사용자 결정 2026-11-12).

진행 기록: [progress/P9zy-e2e-schema.md](../progress/P9zy-e2e-schema.md)

**목표**: E2E가 로컬 `REG` 대신 전용 schema `REG_E2E`만 쓰게 해서, `make e2e*`를 실행해도 손으로 넣은 로컬 데이터가 지워지지 않게 한다. 지금은 `global-setup.ts`가 `REG`를 초기화하므로 E2E 전에 snapshot을 뜨고 끝나면 되돌려야 한다.

## 범위

**DB** (로컬 전용, 회사 DB와 무관)
- `db/docker-init/04_e2e_schema.sql`: `REG_E2E` 사용자와 권한(`REG_TEST`와 같게), `REG_SYNC_T` 테이블 권한, owner View 확인용 권한. 이미 있는 XE volume에는 한 번 손으로 적용하고, 그 명령을 파일 주석에 적는다.

**compose** (profile `e2e`: 평소 `make up`에는 뜨지 않는다)
- `backend-e2e`: `backend`와 같은 이미지·설정에 `DB_USER=REG_E2E`, 포트 8001, `MAIL_LINK_BASE`는 5174.
- `frontend-e2e`: 포트 5174, `BACKEND_URL=http://backend-e2e:8000`. `node_modules` volume을 `frontend`와 같이 쓰므로 `npm ci`를 하지 않고 `frontend`가 준비된 뒤 뜬다.

**E2E 설정**
- `playwright.config.ts` 기본 baseURL 5174, `helpers/api.ts` 기본 API 8001, `p1/foundation.spec.ts`의 고정 주소는 helper를 쓴다.
- `helpers/db.ts` 기본 사용자 `REG_E2E`(owner 조회의 `CURRENT_SCHEMA` 포함).
- `global-setup.ts`는 `DB_USER=REG_E2E`로 `migrate.py reset --dev`를 실행한다.

**Makefile**: `e2e`·`e2e-stage`·`e2e-smoke`가 먼저 `e2e` profile 컨테이너를 띄운다(이미 떠 있으면 그대로).

**문서**: [e2e/CLAUDE.md](../../e2e/CLAUDE.md)의 로컬 DB 초기화 경고·snapshot 절차, [architecture.md](../architecture.md)의 로컬 환경, [implementation-plan.md](../implementation-plan.md) → 테스트 전략·D9.

**범위 밖**: 조사하지 않은 flake 3건, `workers` 늘리기(다음 단계).

## 만드는 순서

production 코드는 바꾸지 않는다(SQL·compose·E2E 설정·Makefile). 새 단위 테스트 없이 아래 시나리오로 확인한다.

1. `04_e2e_schema.sql` 작성, 지금 volume에 적용 → `REG_E2E`로 접속되고 `migrate.py reset --dev`가 통과한다.
2. compose profile → `backend-e2e`·`frontend-e2e`가 healthy, `http://localhost:5174/dev-shell/reg/overview`가 열린다.
3. E2E 설정·Makefile → 아래 통합 시나리오.
4. 문서 정리.

## 통합 시나리오

1. `REG`에 표시용 행을 하나 넣고 `make e2e-smoke`를 돌린 뒤 그 행과 `REG`의 행 수가 그대로다.
2. `@smoke` 11개가 `REG_E2E`에서 통과한다.
3. 전체 회귀(`make e2e`) 1회가 통과한다. E2E 실행 환경을 바꾸는 단계라서 돌린다. 조사하지 않은 flake 3건이 실패하면 단독 재실행으로 확인하고 기록한다.
