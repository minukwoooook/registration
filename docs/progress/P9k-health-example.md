# P9k. 상태 체크 예제 컬럼 자리 표시 — 진행 기록

계획: [plan/P9k-health-example.md](../plan/P9k-health-example.md)

## 한 일 (2026-10-19)

- 단계 등록(plan, implementation-plan, progress.md).
- 문서: spec.md(시스템 현황 → 예제 쿼리, 자리 표시, CASE WHEN 예), ui/screens.md(S8 상태 체크 행), api.md(`TEMPLATE_PLACEHOLDER`).

- Backend: `check_sql`이 `TEMPLATE_PLACEHOLDERS` 중 남은 것마다 `TEMPLATE_PLACEHOLDER`로 거부한다. CASE WHEN·별칭으로 success/fail을 OK/FAIL로 바꾸는 쿼리의 판정을 테스트로 고정했다.
- Frontend: 예제 쿼리 변경, "예제에서 바꿀 곳: …"(남은 것만), `queryRejection` 문구.
- 확인: health API 33, Vitest 516, `make lint`, 전체 E2E 72 통과(로컬 DB는 E2E 전 snapshot으로 되돌리고 `snapshot.sql`은 커밋된 버전으로 되돌렸다). Playwright MCP로 Bus Config에서 예제와 안내를 봤다.
- Vitest 전체 실행 중 한 번 `HealthTab`의 "shows the binds…"가 실패했다. 단독 3회와 전체 재실행에서는 통과해 부하 때 타이밍 문제로 본다.

## 완료 (2026-10-19)

- 사용자 확인 후 완료 처리, 태그 `p9k-done`.
