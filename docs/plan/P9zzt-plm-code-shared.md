# P9zzt. 같은 PLM Project Code를 여러 Project가 쓰기 · Project 제목은 Project Code

**목표**: 전사 행 하나(PLM_CODE 하나)를 Project Code·NickName이 다른 여러 Project로 등록할 수 있게 한다(사용자 요청, 2026-12-17). 같은 PLM 코드의 Project와 PLM Project Name이 없는 LOCAL Project도 같은 기준으로 알아보게, 화면 제목과 메일의 Project 이름을 Project Code 기준으로 바꾼다([ADR-0048](../adr/0048-plm-code-shared-by-projects.md)).

**결정(사용자 확인 2026-12-17)**
1. `R_PROJECT.PLM_CODE`의 UNIQUE(`R_UK_PROJECT_PLM_CODE`, V017)를 없앤다. 유일 키는 (Project Code, NickName) 그대로다(V029). PLM_CODE를 유일 키에 더하지 않는다.
2. 연결된 전사 행, 비교·재동기화, ERP 여부는 지금처럼 PLM_CODE로 찾는다(전사에서 유일).
3. 전사 검색 항목의 `registeredProjectId`를 `registeredProjects: [{ id, code, name }]`로 바꾼다. 전사 행은 등록된 Project 수와 상관없이 한 번만 나온다.
4. S3: 고른 행이 이미 등록되어 있으면 Project마다 `<PLM Project Code> · <Project Code> · <NickName>` [Open]을 안내하고 [Save]를 막지 않는다. [Open] 전에 입력 값을 이력 `state`에 적고, 뒤로 오면 복원한다.
5. 외부 조회 API·팝업 진입(`project_ref`)에서 `plmCode`로 둘 이상이 찾아지면 409 `AMBIGUOUS`(`field: plmCode`).
6. 제목: S1 Project 칸, S1 System 보기 Drawer 제목, S1 Project 선택 Drawer 버튼, S2 정보 카드 제목은 Project Code(그 아래 표시명/NickName). 허브 메타데이터 줄 맨 앞에 PLM Project Name.
7. 메일 Project 이름(`mail.project_label`: 알람, 등록 완료(건별·묶음), 상태 체크 오류, Sync 실패)은 `<Project Code> (<NickName>)`.

**범위**
- DB: `migrations/V033__project_plm_code_not_unique.sql`(`ALTER TABLE R_PROJECT DROP CONSTRAINT R_UK_PROJECT_PLM_CODE`). seed·snapshot은 그대로 두거나, 공유 사례가 필요하면 seed에만 더한다.
- Backend:
  - `app/api/projects.py`: `_check_plm_code_free`와 `_checked_write`의 PLM 분기 제거.
  - `app/repositories/erp.py`: `_SELECT`에서 `R_PROJECT` JOIN을 빼고, 결과 행의 PLM 코드로 등록된 Project를 한 번에 모아 붙인다(`search`, `get_by_plm`, `by_plm_name`). `app/models/projects.py` `ErpProjectOut.registered_projects`.
  - `app/api/projects.py` `by_plm_name`: `registered_projects`의 ID를 합친다.
  - `app/repositories/projects.py`: `id_by_plm_code` → `ids_by_plm_code`. `app/services/project_ref.py`: 둘 이상이면 409 `AMBIGUOUS`.
  - `app/mail.py` `project_label`: `<code> (<name>)`.
  - `make gen-api`.
- Frontend:
  - `features/projects/ProjectNewPage.tsx`: 안내 목록, [Save] 활성, plmCode `IN_USE` 문구 제거, [Open] 전 이력 `state` 저장과 처음 렌더 때 복원.
  - `features/projects/ProjectInfoCard.tsx`: 제목 Project Code, 메타데이터에 PLM Project Name.
  - `features/overview/OverviewTables.tsx`, `OverviewPage.tsx`(Drawer 제목), `ProjectPickerDrawer.tsx`: Project Code.
  - `features/embed/EmbedEntryPage.tsx`: AMBIGUOUS 문구 두 가지(projectCode, plmCode).
- 문서(이 단계에서 이미 고침): ADR-0048, ADR-0027 표시, [spec.md](../spec.md), [erd.md](../erd.md), [api.md](../api.md), [screens.md](../ui/screens.md).
- 바뀌지 않는 것: 유일 인덱스 `R_UX_PROJECT_CODE_NAME`, Hub 비교·재동기화·ERP 잠금 규칙, Milestone·Revision 후보·알람 대상(PROJECT_CODE 기준), 담당자 View, 외부 API 응답 모양, S1 검색 대상.

**완료 기준**
1. 같은 PLM 코드로 Code나 NickName이 다른 두 번째 Project를 만들 수 있다(ERP·LOCAL 모두). 같은 Code+NickName은 여전히 409 `IN_USE`(`field: code`)다.
2. PATCH로 LOCAL Project의 PLM 코드를 다른 Project가 쓰는 전사 PLM 코드로 바꾸면 성공하고 SOURCE가 ERP가 된다.
3. `GET /erp/projects`, `/erp/projects/by-plm-code/{plmCode}`, `/projects/by-plm-name`에서 두 Project가 쓰는 전사 행이 한 번만 나오고 `registeredProjects`에 두 Project(ID순)가 있다. 등록되지 않은 행은 `[]`다. `total`과 20건 제한이 행 기준이다.
4. 같은 PLM 코드의 두 Project의 허브가 각자 같은 전사 행과 비교하고, 재동기화가 서로에게 영향을 주지 않는다.
5. 외부 단건 확인·`/ext/projects/systems`·`/embed/registration`에 `plmCode`를 주면, 그 코드의 Project가 하나일 때 지금처럼 찾고, 둘이면 409 `RULE_VIOLATION`(`{ field: "plmCode", reason: "AMBIGUOUS" }`), 없으면 404다.
6. 메일(알람, 등록 완료 건별·묶음, 상태 체크 오류, Sync 실패)의 Project 이름이 `<Project Code> (<NickName>)`이다.
7. S3: 이미 등록된 행을 고르면 안내에 Project마다 PLM Project Code·Project Code·NickName과 [Open] 링크가 있고 [Save]가 활성이다. [Open] 후 뒤로 오면 검색어, 고른 행, 고친 NickName·Code·PRA Date가 그대로다. `?plmCode=`로 들어온 경우도 같다.
8. S1 Project 칸·System 보기 Drawer 제목·Project 선택 Drawer·S2 카드 제목이 Project Code이고, PLM Project Name이 없는 LOCAL도 같다. S2 메타데이터에 PLM Project Name이 있다.
9. 팝업 진입 화면이 두 AMBIGUOUS를 각각의 문구로 보인다.
10. 기존 테스트가 통과한다(이전 규칙을 확인하던 테스트는 새 규칙의 기대값으로 고친다).

**테스트 (먼저 쓴다)**
- `tests/db/test_projects_api.py`(기준 1, 2, 4), `tests/db/test_erp_api.py`·`test_projects_by_plm_name_api.py`(기준 3), `tests/db/test_ext_api.py`·`test_embed_api.py`(기준 5), 메일 제목을 확인하는 `tests/db/test_alarms_api.py`·`test_ready_mail_api.py`와 상태 체크·Sync 메일 테스트(기준 6), `project_label`은 `tests/unit`에서도.
- Vitest: `ProjectNewPage.test.tsx`(기준 7), `ProjectInfoCard.test.tsx`·Overview 테스트(기준 8), `EmbedEntryPage.test.tsx`(기준 9).
- E2E: `e2e/p3/project.spec.ts`의 "이미 등록됨" 시나리오를 "안내 후 같은 PLM 코드로 두 번째 Project 추가"로 바꾼다. 제목 텍스트로 찾는 다른 spec도 고친다.

**위험과 배포 순서**
- 회사 DB는 손으로 적용한다. **V033을 적용한 뒤 Backend를 배포한다.** 이전 Backend는 V033 뒤에도 PLM 코드 중복을 API에서 막으므로 함께 동작한다. 새 Backend를 V033 전에 배포하면 두 번째 Project 생성이 ORA-00001로 500이 된다.
- 되돌리기: Backend를 이전 버전으로 되돌린다. 중복이 아직 없으면(`db/company/003_plm_code_duplicates.sql`로 확인) `ALTER TABLE R_PROJECT ADD CONSTRAINT R_UK_PROJECT_PLM_CODE UNIQUE (PLM_CODE)`와 `DELETE FROM R_SCHEMA_VERSION WHERE VERSION = 'V033'`. 중복이 생긴 뒤에는 제약을 되돌릴 수 없다.
- 외부 호출자: `plmCode`로 부르던 System 페이지·외부 시스템은 그 PLM 코드가 공유되면 409를 받는다. 배포 전에 알린다.
- 메일 제목이 바뀐다. 제목으로 메일을 거르던 사람에게 알린다.
- E2E와 화면 테스트 중 제목(PLM Project Name) 텍스트로 Project를 찾는 것이 많을 수 있다.

**검증**: 위 테스트, `verify.py focused`, `make gen-api`, 1440/1100/820 px에서 S1·S2·S3 화면 확인, 단계 완료 때 `verify.py full`과 `make e2e-stage`. migration이라 독립 검토를 제안한다.
