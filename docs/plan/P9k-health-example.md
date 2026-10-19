# P9k. 상태 체크 예제 컬럼 자리 표시

**목표**: 상태 테이블마다 상태·메시지 컬럼 이름과 값이 다르므로, S8 상태 체크의 예제 쿼리에 컬럼 자리도 비워 두고 ADMIN이 채우게 한다. 채우지 않은 예제는 저장하지 못한다(사용자 결정, 2026-10-19).

**범위**
- 예제 쿼리를 `SELECT <STATUS_COLUMN> AS STATUS, <MESSAGE_COLUMN> AS MESSAGE FROM <YOUR_STATUS_TABLE> WHERE PROJECT = :project_code`(PR System이면 `AND REVISION = :revision`)로 바꾼다.
- 서버 검사: 세 자리 표시 `<STATUS_COLUMN>`, `<MESSAGE_COLUMN>`, `<YOUR_STATUS_TABLE>` 중 남은 것마다 `TEMPLATE_PLACEHOLDER`(`detail`에 그 문구)로 거부한다(저장과 테스트). `<...>` 모양 전체가 아니라 이 세 문구만 찾는다.
- 화면: 남은 자리 표시가 있으면 [저장]을 막고 "예제에서 바꿀 곳: <…>, <…>"로 남은 것만 보여준다.
- 별칭(`AS STATUS`)과 CASE WHEN으로 다른 문구(success 등)를 OK/WARN/FAIL로 바꾸는 쿼리가 판정되는 것을 테스트로 고정한다(동작은 이미 된다).

**테스트 (먼저 쓴다)**
- `backend/tests/db/test_health_api.py`: 남은 자리 표시마다 거부, CASE WHEN·별칭 쿼리의 판정.
- Vitest: `HealthTab.test.tsx`(예제 문장, 바꿀 곳 안내), `queryRejection.test.ts`.

**통합 확인**
- E2E `p8/health-check.spec.ts`(예제 확인 부분)를 다시 통과시킨다. 로컬 DB를 초기화하므로 사용자 확인 후 돌린다.
- Playwright MCP로 S8 상태 체크에서 예제와 안내를 본다.
