# P9zzt 진행 기록: 같은 PLM Project Code를 여러 Project가 쓰기 · Project 제목은 Project Code

계획: [plan/P9zzt-plm-code-shared.md](../plan/P9zzt-plm-code-shared.md)

## 한 일
- 2026-12-17: 전체 코드에서 PLM_CODE 유일 가정을 조사했다(계획 → 범위). 문서를 먼저 고쳤다: [ADR-0048](../adr/0048-plm-code-shared-by-projects.md), ADR-0027 대체 표시, spec.md(S1 Project 칸, 신규 Project, 연결된 전사 행, 메일 Project 이름), erd.md(`PROJECT`, `V_ERP_PROJECT`, 담당자 View 안내), api.md(`registeredProjects`, 409 `IN_USE`, `plmCode` AMBIGUOUS), screens.md(S1, S2 카드, S3 안내, S5-E 문구). `verify.py quick` 통과(3/3).

- 2026-12-17: 구현. test-first로 진행했고 각 기준의 Red를 확인했다.
  - DB·Backend: `V033`(DROP `R_UK_PROJECT_PLM_CODE`), `_check_plm_code_free` 제거, 전사 조회는 JOIN 대신 등록된 Project를 따로 모아 붙임(`registeredProjects`), `project_ref`의 `plmCode` 중복 시 409 `AMBIGUOUS`, `mail.project_label` = `<Code> (<NickName>)`, `make gen-api`.
  - Red 예: 두 번째 생성 `409 ... Another Project already uses this PLM Project Code`, 검색 `['PLM-0012', 'PLM-0012', 'PLM-PRJ2']`(행 중복), ext `assert 200 == 409`, 메일 `'A Platform' == 'PRJ1 (Nick)'`.
  - Frontend: S3 안내 목록·[Save] 활성·[Open] 전 이력 `state` 저장과 복원, S2 카드 제목 Project Code와 메타데이터 PLM Project Name, S1 Project 칸·Drawer 제목·Project 선택 Drawer는 Project Code, S5-E AMBIGUOUS 문구 두 가지.
  - 문서 추가 수정: screens.md S2 메타데이터의 빈 값 표기("─"), style.md 표의 Project 칸.
  - 검사: tests/db(projects 68, erp·by-plm-name 30, ext·embed 133, 메일 관련 137) 통과, unit 통과, Vitest(S3 34, S2 28, S1 54, S5-E 26, 허브 20) 통과, `make e2e-stage S=p3` 6/6 통과.

- 2026-12-17: 단계 완료 검사.
  - `make e2e`(전체): 98 통과, 3 실패. p8 상태 체크 메일 제목 기대값을 `<Code> (<NickName>)`로 고친 뒤 `make e2e-stage S=p8` 3/3 통과. p6 "cycles and PR → P predecessors are refused"는 선택 항목 클릭 90초 시간 초과였고 `make e2e-stage S=p6` 단독 5/5 통과(이번 변경과 무관한 화면). p9 "the copied PIVOT SQL gives one wide row …"는 P9zzs가 값 목록 SQL에 `INPUT_GROUP_NAME` 열을 넣어 열 위치가 밀린 기존 실패로, 이번 범위 밖이라 고치지 않았다.
  - `verify.py full` 18/18 통과(backend unit 639, tests/db 969, Vitest 1078, build). `make e2e-smoke` 12/12 통과.
  - 화면: E2E 환경에서 S1(1440, 1100), S3 안내(1440, 820), S2 카드(1440, 820) 확인. 새 안내 Alert는 antd 경고를 피하려고 `title`을 쓴다.

- 2026-12-17: 독립 검토(harness/prompts/test-reviewer.md)와 E2E 실패 수정.
  - 검토가 지적한 빈틈 두 가지에 테스트를 더했다. 전사 행이 없어진 ERP Project에 다른 Project가 쓰는 PLM 코드로 PATCH하면 200(tests/db projects 69 통과). S3 복원 테스트는 검색칸이 떠나기 전 값과 같은지, 고른 행이 보이는지도 확인한다. 단일 Select는 닫히면 검색어 대신 고른 행을 보인다(Vitest 통과).
  - p9 PIVOT: 값 목록 SQL 결과를 열 위치 대신 열 이름으로 읽는다(P9zzs가 `INPUT_GROUP_NAME` 열을 넣은 뒤로 실패하던 기존 실패).
  - p6 선행 추가: 목록이 가상 목록이라 전체 실행 때 다른 단계의 System에 밀려 B가 그려지지 않았다. 검색어를 넣은 뒤 고르도록 바꿨다.
  - `make e2e-stage S=p6` 5/5, `S=p9` 4/4, `make e2e` 전체 101/101 통과. `verify.py quick` 10/10 통과.
  - 검토 남은 지적(코드 변경 없음): 배포 순서를 어기면(V033 전에 새 Backend) 두 번째 생성이 500. 회사 DB에 PLM_CODE 인덱스가 따로 있었으면 V033 뒤에도 남을 수 있으니 `USER_INDEXES`로 확인. `db/company/003_plm_code_duplicates.sql` 주석은 아직 "V017 전에 실행"이다.

- 2026-12-17: `db/company/003_plm_code_duplicates.sql` 주석을 V033을 되돌리기 전 확인용으로 고쳤다. 사용자 확인으로 단계 완료.

## 남은 일
- 회사 DB: V033 적용 후 Backend 배포(순서를 어기면 두 번째 생성이 500). 적용 후 `USER_INDEXES`로 PLM_CODE 인덱스가 남지 않았는지 확인. `plmCode`로 부르는 외부 호출자와 메일 제목 필터 사용자에게 공지.
