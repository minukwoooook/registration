# P9zs. Sync 대상 제한 해제 · 변경 이력 보호

**진행 순서**: [P9zr](P9zr-remove-plm-project-code.md) 다음, P10 앞에 진행한다.

진행 기록: [progress/P9zs-sync-target-rules.md](../progress/P9zs-sync-target-rules.md)

**목표**: 운영 테이블이 앱과 같은 스키마에 있어도 Sync Query로 쓸 수 있게 한다. 대신 Sync Query를 저장한 사람의 이력은 Sync 문장으로도 지울 수 없게 한다. 결정의 이유는 [ADR-0036](../adr/0036-sync-target-admin-responsibility.md)이다.

**근거** (사용자 결정 2026-11-06):
- 회사 환경에서 `JIRA_SERVICE_LIST`가 앱과 같은 `ANTSDB` 스키마에 있어 `WRITE_TARGET_FORBIDDEN`으로 저장할 수 없었다.
- 쿼리는 ADMIN만 작성하므로 대상 소유자와 `R_` 이름을 제한하지 않는다.

## 범위

- 대상 확인에서 앱 스키마 조건과 `R_` 조건을 뺀다. 이유 코드 `WRITE_TARGET_FORBIDDEN`과 화면 문구도 없앤다.
- 최종 객체가 TABLE이어야 한다는 조건과, 따라갈 수 없는 대상을 거부하는 조건은 그대로다. 문장 형식 검사(PL/SQL, DDL, COMMIT 등 금지)도 그대로다.
- `V024`: `R_SYNC_DEF_HIST`, `R_SYNC_DEF_HIST_STMT`의 UPDATE·DELETE를 막는 트리거. Sync 문장이 이 테이블을 고치면 ORA-20901로 실패한다(재시도하는 실패).

**범위 밖**: 옵션·기본값·Action·상태 체크 쿼리의 변경 이력, [재개]·[재실행]·[테스트 실행]을 한 사람의 기록(사용자 결정: 저장 이력만).

## 만드는 순서 (각 줄이 테스트 → 구현)

1. 대상 확인(db): 앱 스키마 테이블, 앱 스키마로 가는 synonym, `R_` 테이블이 대상으로 인정된다. View와 없는 이름은 여전히 거부한다.
2. 화면 문구(Vitest): `WRITE_TARGET_FORBIDDEN` 문구를 없앤다.
3. 이력 보호(db): 저장한 이력을 UPDATE·DELETE하면 ORA-20901이고, 새 저장은 이력을 쌓는다. Sync 문장으로 이력을 지우는 시도도 실패하고 이력이 남는다.

## 통합 시나리오

- 앱 스키마의 `R_`가 아닌 테이블을 대상으로 Sync Query를 저장하고 [테스트 실행]을 하면 성공한다.

## 회사 DB 적용

- `V024`에는 서비스 계정의 `CREATE TRIGGER` 권한이 필요하다.
