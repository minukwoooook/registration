# P9zzm 진행 기록: Project Code 중복 허용

계획: [plan/P9zzm-project-code-not-unique.md](../plan/P9zzm-project-code-not-unique.md)

## 한 일
- 2026-12-08: 영향 조사, 사용자 결정(NickName 대소문자·공백 무시, 운영 데이터는 PROJECT_CODE로 유지(임시), 외부 진입 키 3종 중 정확히 하나, ext 단건 새 경로, 응답에 `projectId`·`plmCode`, 담당자 View에 열 추가). 문서 먼저 수정: ADR-0044(0025·0027 일부 대체 표시), spec.md, erd.md, api.md, ui/screens.md, README.md 미결 사항.
- 2026-12-08 구현(테스트 먼저, 실패 확인 후 구현)
  - DB: `V029`(제약 `R_UK_PROJECT_CODE` 삭제, 유일 인덱스 `R_UX_PROJECT_CODE_NAME`, View 2개 재생성).
  - Backend: 조합 검사(생성·코드 변경·NickName 편집, 동시 저장의 ORA-00001도 409), `services/project_ref.py`(Project 키 3종 해석, embed·ext 공용), ext 새 단건 경로 `GET /ext/systems/{s}/registration`, ext 응답의 `projectId`·`plmCode`, ext 묶음·Pivot/Long SQL을 PROJECT_ID로, Revision 후보 `?projectId=`.
  - Frontend: 중복 안내 문구, 편집 대화상자가 코드 변경에 NickName도 보냄, Revision 후보 요청에 `projectId`, S5-E가 Project 키 3종을 넘기고 `AMBIGUOUS`·`ONE_KEY_REQUIRED` 안내.

## 문서와 달라진 점(문서는 이미 고침)
- `PATCH /projects/{id}/code`가 `name`을 선택으로 받는다. 편집 대화상자가 코드와 NickName을 함께 바꿀 때, 옛 NickName으로 검사해 잘못 막히거나 코드만 저장되는 문제가 있었다(api.md, screens.md).
- Pivot/Long SQL 결과에 `PROJECT_ID` 열이 `PROJECT_CODE` 뒤에 붙는다(spec.md 조회 SQL 복사). PIVOT의 묶음 열이라 결과에 나온다.
- 화면은 Revision 후보의 `added`를 쓰지 않고 Project의 Revision 목록으로 판단하고 있었다. 화면 버그는 아니었고 API 응답만 고쳤다.

## 남은 일
- 로컬 개발 DB에 `V029` 적용(`make db-reset`은 화면 데이터를 지운다).
- `docs/guide-admin*.html`의 `:project_code` 설명에 같은 코드 공유 주의를 넣을지 사용자 확인.

## 실행한 검사
- 2026-12-08 `python3 scripts/verify.py quick`: PASS(문서만).
- 2026-12-08 실패 확인(Red): `test_projects_api.py` 3건(같은 코드 409, NickName 편집 검사 없음), 코드+NickName 쌍 2건, `test_embed_api.py` 12건, `test_ext_api.py` 11건, `test_pivot_sql_api.py` 같은 코드 1건(옛 코드에서 값이 'a, a, b, b'로 섞임), Vitest RevisionAddDialog 1건, ProjectInfoCard·ProjectNewPage 3건, EmbedEntryPage 6건.
- 2026-12-08 관련 `tests/db`: test_projects_api 54, test_embed_api 49, test_ext_api 50, test_pivot_sql_api·test_owner_views_db 31, test_erp_api 18 통과. 단위 test_ext_grouping 5, test_pivot_sql 11 통과.
- 2026-12-08 `python3 scripts/verify.py focused`: PASS(12/12). `REVIEW REQUIRED` 출력.

- 2026-12-08 `python3 scripts/verify.py full`: 17/18 PASS. 실패는 `backend.full`(tests/db 2 failed, 896 passed): `test_multi_dropdown_api.py`, `test_registration_only_system_api.py`가 옛 Pivot SQL 열(PROJECT_ID 없음)을 기대했다. 기대값을 새 열에 맞게 고치고 두 파일 재실행 23 passed. 같은 이유로 `e2e/p9/versions-compare-pivot.spec.ts` 기대값도 고침(아직 실행 안 함). frontend.full 1065 passed, build PASS.

- 2026-12-08 두 테스트 수정 후 `python3 scripts/verify.py full`: PASS(18/18). tests/db 898 passed, 단위 607, Vitest 1065, build PASS.
- 2026-12-08 `make e2e`(전체 회귀): 100 passed, 1 failed. 실패는 `p3/project.spec.ts` "a LOCAL project … cannot take a code in use"로, 옛 규칙(같은 코드 거부)을 기대했다. 새 규칙에 맞게 고쳤다: 같은 코드 + NickName(대소문자 무시)은 막히고 안내와 링크가 보인다, 같은 코드에 다른 NickName은 저장된다, 코드 변경 이력은 순서대로 두 건. `npx playwright test p3/project.spec.ts` 6 passed, `verify.py quick` PASS(10/10). 전체 회귀는 다시 돌리지 않았다(바뀐 것은 이 spec 하나이고 나머지 100건은 같은 코드로 통과).

- 2026-12-08 독립 검토(test-reviewer): 막는 결함 없음. 반영:
  - 공백뿐인 NickName은 Oracle에서 NULL이 되어 조합 검사를 빠져나가 500이 될 수 있었다 → 생성·편집·`/code`에서 400(`field: name`).
  - `/code`가 코드가 그대로면 `name`을 무시했다 → 저장한다(이력은 코드가 바뀔 때만).
  - 계획의 "V029 전 새 백엔드 → 409"가 틀렸다(실제 500) → 배포 순서를 `V029` 먼저로 바꿨다(plan, progress.md, V029 주석). 회사 제약 이름 확인 절차 추가.
  - 이전에 복사한 Pivot SQL이 같은 코드에서 섞이는 위험 → 담당자 공지에 "다시 복사" 추가.
  - 테스트 추가: 공백 NickName(Red 확인: 201), 코드 그대로 + 새 `name`(Red 확인: 이름 무시), 동시 저장의 ORA-00001 → 409(생성·NickName 편집·코드 변경, 사전 검사를 건너뛰게 해 실제 유일 인덱스 위반을 일으킴. 기존 코드로 통과), ERP 생성으로 같은 코드(통과), `projectId=abc`·빈 `projectName`(embed·ext, 통과).
- 2026-12-08 검토 반영 후: `test_projects_api`·`test_embed_api`·`test_ext_api` 163 passed, `verify.py focused` PASS(13/13), E2E `p3/project`·`p9zz/embed`·`p9/versions-compare-pivot` 14 passed(로그 보관). 로그: 세션 scratchpad `review_db.log`, `review_focused.log`, `review_e2e.log`.

- 2026-12-08 사용자 결정: Project Code도 대소문자·앞뒤 공백을 무시한다. 유일 인덱스를 `(UPPER(TRIM(PROJECT_CODE)), UPPER(TRIM(PROJECT_NAME)))`로, 중복 검사와 외부 진입(embed·ext)의 `projectCode` 조회도 같은 방식으로 바꿨다. 공백뿐인 Project Code는 400. 전사·운영 데이터 조회(Milestone, 바인드)는 그대로. 회사 사전 점검 `db/company/005_project_code_name_duplicates.sql` 추가. 테스트 먼저(Red 7건 확인: 대소문자만 다른 코드가 201, 공백 코드 201, `" twin "`·`"Twin "` 조회 실패) → 관련 tests/db 170 passed.

- 2026-12-08 사용자 확인으로 완료(상태 표, `p9zzm-done`). 완료 뒤 로컬 개발 DB에 `V029` 적용, `verify.py full`과 `make e2e` 재실행.

## 다음 행동
- 회사 DB: `005_project_code_name_duplicates.sql` 확인 → `V029` → 코드 배포(progress.md 미결 사항). 담당자 공지.
