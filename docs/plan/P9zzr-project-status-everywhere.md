# P9zzr. Project Status를 담당자 View와 외부 조회 API에 함께

**목표**: Project 정보를 주는 담당자 View와 외부 조회 API 어디서나 Project Status(`ONGOING`/`CLOSED`)도 보이게 한다(사용자 요청, 2026-12-11). 지금은 외부 API `/ext/projects`에만 있다.

**결정(사용자 확인 2026-12-11)**
1. 범위: View 3개(`V_REG_SUMMARY`, `V_REG_VALUE`, `V_REG_PROJECT_REVISION`)와 외부 API 3곳(Registration 목록 `/ext/systems/{systemCode}/registrations`, 단건 확인 `/registration`·`/registrations/{projectCode}`, `/ext/projects/systems`의 `project`).
2. 이름: Registration Status(`STATUS`/`status`)와 같은 행에 있으므로 View는 `PROJECT_STATUS`, Registration 한 건은 `projectStatus`다. `/ext/projects/systems`의 `project` 블록은 그 객체가 Project이므로 `/ext/projects`와 같은 `status`다.
3. 값은 `R_PROJECT.STATUS` 그대로(`ONGOING`/`CLOSED`). 거르지 않는다(CLOSED Project의 Registration도 지금처럼 나온다).
4. (독립 검토 뒤 추가) `V_REG_SUMMARY.UPDATED_AT`(외부 API `updatedAt`·`updatedSince`)이 Project 편집에도 움직인다. 종료·재개, 이름·Code·PLM Code·PRA Date 변경 모두 `R_PROJECT.UPDATED_AT`으로 잡는다(새 열 없음). 바뀐 것 없이 저장해도 움직이지만 다시 받을 뿐이다. Revision 이름 변경은 `R_PROJECT_REVISION`이라 포함하지 않는다.

**범위**
- DB: `migrations/V031__project_status_in_views.sql`. 세 View를 `CREATE OR REPLACE`로 다시 만들고 `PROJECT_STATUS`를 **맨 끝**에 붙인다(기존 열 순서 유지, `V_REG_VALUE`는 UNION 두 갈래 모두). `V_REG_SUMMARY.UPDATED_AT`의 `GREATEST`에 `p.UPDATED_AT`을 더한다(결정 4). 권한은 그대로 남는다. V031은 회사 DB에 아직 적용 전이라 새 번호 없이 V031을 고친다.
- Backend: `app/repositories/ext.py`(`summaries`가 `PROJECT_STATUS`를 읽음), `app/models/ext.py`(`ExtRegistration.project_status`, `ExtProjectRef.status`), `app/services/ext.py`, `make gen-api`.
- 문서: [erd.md](../erd.md#8-system-담당자-제공-view), [api.md](../api.md#외부-조회).
- 바뀌지 않는 것: 테이블, 상태 엔진, 화면, 키 검사, 필터. Pivot SQL 복사(`pivot_sql.py`)는 열 이름으로 읽으므로 그대로다.

**완료 기준**
1. 세 View의 마지막 열이 `PROJECT_STATUS`이고, 그 앞의 열 이름·순서는 바뀌지 않는다.
2. 값이 그 Project의 Project Status와 같다. Project를 CLOSED로 바꾸면 세 View(값 행, 빈 행, Revision 없는 Project 행 포함)에 바로 `CLOSED`로 보인다.
3. 담당자 계정이 세 View의 `PROJECT_STATUS`를 읽을 수 있다(권한 유지).
4. 외부 API: Registration 목록·단건의 각 건에 `projectStatus`, `/ext/projects/systems`의 `project`에 `status`가 있고 저장된 값과 같다. CLOSED로 바꾸면 응답에 반영된다.
5. Project를 편집하면(종료 포함) 그 Project의 모든 Registration의 `V_REG_SUMMARY.UPDATED_AT`이 편집 시각 이상이 되고, 외부 목록 `updatedSince`에 나온다. 다른 Project의 Registration은 움직이지 않는다.
6. 기존 테스트가 그대로 통과한다(열 목록 테스트는 끝에 한 열이 붙는 것으로 고친다).

**테스트 (먼저 쓴다)**: `tests/db/test_owner_views_db.py`(기준 1~3), `tests/db/test_ext_api.py`(기준 4, 5).

**위험과 배포 순서**
- 회사 DB는 손으로 적용한다. **V030 다음에 V031을 적용하고, 그 뒤에 Backend를 배포한다.** 새 Backend는 `R_V_REG_SUMMARY.PROJECT_STATUS`를 읽으므로 V031 없이 배포하면 외부 Registration API가 500이다. V031만 먼저 적용한 상태에서는 이전 Backend도 동작한다(열 이름으로 읽음).
- 담당자가 `SELECT *`를 열 위치로 읽고 있다면 끝 열 하나가 늘어난다(P9zzm·P9zzp와 같은 방식).
- 되돌리기: V030의 `CREATE OR REPLACE VIEW` 문 세 개만 다시 실행하고 `DELETE FROM R_SCHEMA_VERSION WHERE VERSION = 'V031'`. 그 전에 Backend를 이전 버전으로 되돌린다.

**검증**: 위 두 `tests/db` 파일, `verify.py focused`, `make gen-api`, 단계 완료 때 `verify.py full`. migration과 auth 경로(`app/api/ext.py`는 안 바뀌지만 외부 API 응답)라 독립 검토를 제안한다.
