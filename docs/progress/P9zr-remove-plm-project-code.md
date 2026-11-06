# P9zr. PLM_PROJECT_CODE 삭제 · PLM Project Code 이름 정리 — 진행 기록

계획: [plan/P9zr-remove-plm-project-code.md](../plan/P9zr-remove-plm-project-code.md)

## 한 일

- 단계 등록(implementation-plan, progress), 설계 문서 변경(spec, api, erd, ui/screens, ADR-0035, ADR-0026·0027 표시), 열린 항목에 이관 내용 추가.

- A 1~4(규칙, 메일, 전사 검색, Project API), 5 중 `V023`·stub·seed·`helpers.py`, 6 `make gen-api`, 7~8(Project 추가, 허브 카드·편집). `make test-unit`, `make test-frontend` 통과.
- B 10~12(이름 변경, 입력 순서, `erpLabel`, `SEARCHED`, 오류 메시지). `SEARCHED`가 NickName으로 끝나 조사를 '으로/을'로 바꿨다.
- E2E `p3/project.spec.ts`, `helpers/api.ts` 수정(아직 실행 전). 잔여 검색 완료: 남은 것은 `snapshot.sql`과 계획이 뺀 항목뿐이다.
- 로컬 REG 이전 완료(사용자 확인): `V023` 적용, 로컬 `R_V_ERP_PROJECT`·`DEV_ERP_PROJECT` 정리, `snapshot.sql` 재내보내기. 스냅샷 DB 테스트 통과.
- `V023` 뒤 `R_V_REG_SUMMARY`, `R_V_REG_VALUE`가 잠시 INVALID로 보였다. 두 View는 이 컬럼을 쓰지 않고, 처음 조회할 때 Oracle이 자동으로 재컴파일해 VALID가 됐다. 회사 DB에서도 같게 보일 수 있다.

## 검증 (2026-11-06)

- `make test-unit` 571, `make test-db` 692, Vitest 822, E2E 87 모두 통과.
- `make db-reset` 두 번 결과 같음(테이블별 행 수, 객체 목록, `R_PROJECT` 컬럼 비교).
- Playwright MCP: Project 추가 1440 / 820px, 허브 카드·편집 창 1440 / 1100 / 820px. 콘솔 오류 없음. 칸 순서와 `PLM-…` 값 확인.
- E2E 뒤 `make db-load-snapshot`으로 로컬 REG 복원.

## 남은 일

- `docs/db-guide.html`은 사용자가 고친다(에이전트 접근 막힘).
- `make lint`의 ruff는 미추적 파일 `backend/app/db_company.py:35`(F841)에서 멈춘다. 이 단계의 변경이 아니다.
