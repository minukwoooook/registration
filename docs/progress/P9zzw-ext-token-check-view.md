# P9zzw 진행 기록: 다른 시스템 API용 토큰 검증 View

계획: [plan/P9zzw-ext-token-check-view.md](../plan/P9zzw-ext-token-check-view.md)

## 한 일
- 2026-12-24: 결정 확인(검증용 View, 지금 유효한 토큰만, 모든 System 공통, 오늘 = DB `TRUNC(SYSDATE)`(회사 DB는 KST), `V036`). 계획 작성, 단계 등록.

- 2026-12-24: 문서(ADR-0051, erd 7절 `V_EXT_TOKEN_CHECK`, 안내 `ext-token-check-guide.md`, CONTEXT API Token, company-handoff 4절, README·ADR 색인). 검증할 System이 회사 Oracle에서 우리 View를 읽을 수 있다는 것은 전제(System마다 확인)로 적었다.
- 2026-12-24: 구현(test-first). Red: `tests/db/test_ext_token_check_view.py` 7 failed(`ORA-00942: table or view does not exist` 6, 열 목록 비어 있음 1), SQL 해시 = `token_hash` 1 통과. `V036__ext_token_check_view.sql`, `db/grants/ext_token_check.sql` → 8 통과. 변이 확인(만료 `>=`→`>`, `USE_YN` 조건 제거)은 각각 해당 테스트가 실패, 되돌림. 로컬 `REG`에 V036 적용.
  - 검사: `verify.py focused` 9/9(REVIEW REQUIRED: V036, grants), 관련 tests/db(ext_api·ext_auth·ext_clients_api·ext_token_check_view·migrate·owner_views) 185 통과.

- 2026-12-24: 단계 완료 검사. `verify.py full` 18/18(backend unit 665, tests/db 1051, Vitest 1092, build). `make e2e-smoke` 12/12, `make e2e` 103 통과(실패·flaky 없음).

- 2026-12-24: 독립 검토(하위 에이전트). 반영(사용자 승인):
  - 안내서에서 원문을 바인드로 보내 DB에서 해시하는 예시를 지우고 앱에서 해시만 보내라고 적음(원문이 바인드 기록·trace에 남을 수 있음). `Bearer ` 정확 일치와 소문자 16진수를 명시.
  - `LEGACY` 조건 테스트가 늘 참이었다 → `LEGACY` 주체에 토큰 행을 직접 넣어도 View에 없다는 테스트. 변이(조건 삭제)로 실패 확인.
  - View와 `authenticate()` 결과를 상태 7가지로 비교하는 테스트(HR에서 빠진 사용자 포함). 변이(`USE_YN` 조건 삭제)로 실패 확인. 두 테스트는 처음부터 통과(빠진 확인을 채움).
  - 쓰지 않는 `free_clock` fixture 삭제, plan의 handoff 절 번호·erd 예시 문구, ADR-0051에 `LEGACY` 토큰 행 차이.
  - 반영하지 않음(사용자 결정): `GRANT READ`·`WITH READ ONLY`(GRANT는 사용자가 직접 정함), 회사 DB 시간대 확인 절차(이미 확인됨).
  - 검사: tests/db test_ext_token_check_view 10 통과, `verify.py focused` 9/9, 관련 tests/db 187 통과. V036은 이번에 바뀌지 않아(변이 뒤 원본과 `cmp` 일치) `full`·E2E는 다시 돌리지 않았다.

- 2026-12-24: 사용자 확인, 완료(`p9zzw-done`).

## 남은 일
- 회사: [company-handoff.md](../company-handoff.md) 4절(V0~V2), System마다 Oracle 접근 확인.
