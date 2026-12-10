# P9zzp 진행 기록: 담당자용 고정 키 `PROJECT_REVISION_ID`

계획: [plan/P9zzp-project-revision-id.md](../plan/P9zzp-project-revision-id.md)

## 한 일 (2026-12-10)
- 문서: erd.md §8(두 View 끝 열, 새 View, 고정 키 설명), api.md(외부 조회 `projectRevisionId`, `/ext/projects`의 `projectRevisions`), ADR-0046, adr/README.md.
- DB: `V030__project_revision_id.sql`(V029의 두 View 끝에 `PROJECT_REVISION_ID`, 새 `R_V_REG_PROJECT_REVISION`), `grants/owner_views.sql`, 로컬 `dev/stub/004_owner_grants_project_revision.sql`(REG_OWNER 권한).
- Backend: `repositories/ext.py`, `models/ext.py`, `services/ext.py`, `make gen-api`.
- 테스트: `tests/db/test_owner_views_db.py`(열 목록, 이름 변경 뒤 키 유지, 새 View 행 단위·이름 변경·삭제, 담당자 계정 읽기), `tests/db/test_ext_api.py`(목록·단건·Project 목록·Project의 System 목록의 새 필드, 이름 변경 뒤 키 유지), `tests/unit/test_ext_grouping.py`(행 모양).

## 확인 결과
- `verify.py focused`: PASS (12/12, unit 607 passed). `REVIEW REQUIRED`(migration, grants).
- Red(2026-12-10): V030과 `stub/004`를 잠시 빼고 새·바뀐 테스트 10개를 실행하니 9 failed(`ORA-00904: "PROJECT_REVISION_ID": invalid identifier`, `ORA-00942: table or view does not exist`). 1개(`/ext/projects` 필드)는 View를 거치지 않고 백엔드가 먼저 바뀌어 있어 통과했다.
- Green: `tests/db/test_owner_views_db.py` + `tests/db/test_ext_api.py` 90 passed. 관련 `tests/db/test_pivot_sql_api.py`, `test_registration_only_system_api.py`, `test_version_apply_api.py`, `test_revisions_api.py` 35 passed.
- `make db-reset` 두 번 모두 V030·`stub/004` 적용 성공.
- 독립 검토(2026-12-10): 막는 문제 없음. 반영한 것: V030·plan의 되돌리기 안내(V029의 View 문장만, `R_SCHEMA_VERSION`의 V030 행 삭제), `docker-init/02_owner_account.sql` 주석, `_revision_id`를 Project로 한정, P System 값 행의 NULL과 `/ext/projects/systems`의 DB 값 비교 테스트 추가 → 두 파일 91 passed. 넣지 않은 것: Revision 삭제 후 재추가 테스트(요구 아님), 담당자 동의어 경로(기존 View와 같음).
- `verify.py full`: PASS 18/18 (backend unit 607, tests/db 933, Vitest 1076, build).

## 남은 일
1. 화면 변경이 없어 E2E를 생략할지 사용자에게 확인한다.
2. 완료 시 progress.md 열린 항목에 회사 DB `V030` 적용(순서 `V030` → 백엔드, 담당자 계정마다 새 View 권한·동의어(빠뜨리면 새 View만 ORA-00942), 담당자 공지)을 넣는다.
