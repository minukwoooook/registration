# P9g. ADMIN 개인 단위 판정

계획은 [plan/P9g-admin-by-user.md](../plan/P9g-admin-by-user.md).

**상태**: 완료(2026-10-16, 사용자 확인, `p9g-done`). 로컬 DB는 `make db-reset`으로 새 stub·seed를 반영했다. E2E는 실행하지 않았다.

**한 일**
- Stage 등록(plan, implementation-plan, progress)과 판정 규칙 문서 수정(spec, architecture, erd, CONTEXT, backend/CLAUDE.md, README 미결 사항).
- 테스트 먼저: `add_user(admin=)`가 `R_TMP_ADMIN`에 넣고, `test_me_api`에 팀 동료는 ADMIN이 아님·행 삭제로 해제·HR에 없으면 401을 추가했다. `test_codes_api`는 `ADMIN_TEAM` 대신 임의 그룹 `MY_GROUP`을 쓴다. `test_migrate_db`는 seed의 `R_TMP_ADMIN` 2행을 확인한다.
- `app/auth/adapter.py`의 판정 SQL을 `R_TMP_ADMIN` 조회로 교체(`R_CODE` 조회 제거).
- 로컬 stub에 `R_TMP_ADMIN`, seed·snapshot의 `ADMIN_TEAM` 행을 `R_TMP_ADMIN` 행(adm01, adm02)으로 교체. 회사용 스크립트는 INSERT 예시만 바꿨다. `V001`의 `ADMIN_TEAM` 주석 제거(체크섬 없음).
- 결과: Backend `tests/unit` 367개, `tests/db` 전체 통과, `make lint` 통과.

**남은 일**
- `docs/db-guide.html:443`(사람용, 에이전트는 못 읽음)은 사용자가 직접 고친다.
- 회사 DB의 `R_CODE`에 남은 `ADMIN_TEAM` 행은 쓰이지 않는다(S11에 보임). 지울지 정한다.
- 실제 테이블명이 `R_TMP_ADMIN`과 다르면 `adapter.py`의 SQL을 고친다.
- E2E(`npx playwright test`)는 로컬 DB를 지우므로 snapshot 후 사용자 확인을 받고 실행한다. 아직 실행하지 않았다.
