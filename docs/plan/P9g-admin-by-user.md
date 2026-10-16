# P9g. ADMIN 개인 단위 판정

**목표**: ADMIN 판정을 팀 단위(`CODE` 그룹 `ADMIN_TEAM`)에서 사용자 단위로 바꾼다. 회사 DB의 `R_TMP_ADMIN`(USER_ID)에 사용자 ID가 있으면 ADMIN이다. 팀 단위 판정은 없애고 권한 종류는 두지 않는다.

**가정**: `R_TMP_ADMIN`은 회사 DB에 이미 있는 테이블이고 `USER_ID`가 `V_HR_USER.USER_ID`와 같은 값이다. 이름은 가정이며 [README.md](../README.md) 미결 사항에 적는다. 앱은 View 없이 이 테이블을 직접 읽는다(이름이 바뀌면 `backend/app/auth/adapter.py`의 SQL 한 곳을 고친다).

**Backend**
- auth adapter(`app/auth/adapter.py`)의 ADMIN 판정 SQL만 바꾼다: `R_TMP_ADMIN`에 `USER_ID`가 있으면 ADMIN. 여전히 `V_HR_USER`에 없으면 401. `CurrentUser`, `require_admin`, `/admin/*`, Frontend는 그대로다.
- DB 마이그레이션 없음. 로컬 stub에 `R_TMP_ADMIN`을 만들고 seed의 ADMIN 두 명을 넣는다. 회사용 `db/company/001_assumed_external.sql`은 CREATE 없이 INSERT 예시만 바꾼다.
- `CODE`의 `ADMIN_TEAM` 그룹은 더 이상 쓰이지 않는다.

**테스트 (먼저 쓴다)**
- `tests/db/test_me_api.py`: `R_TMP_ADMIN`에 있는 사용자는 `isAdmin=true`, 같은 팀의 다른 사용자는 `false`, 행을 지우면 `false`, `R_TMP_ADMIN`에만 있고 HR에 없는 사용자는 401.
- `tests/db/helpers.py`의 `add_user`가 `R_TMP_ADMIN`에 넣도록 바꾼다. `test_migrate_db.py`의 `ADMIN_TEAM` 행 수 검증은 없앤다.

**통합 테스트**: `/admin/*`는 `R_TMP_ADMIN`에 있는 사용자만 호출할 수 있고 같은 팀의 PM은 403이다(`tests/db`의 기존 admin API 테스트가 새 헬퍼로 계속 통과). 앞 단계 E2E는 seed의 ADMIN 계정으로 그대로 통과해야 한다. E2E는 로컬 DB를 지우므로 실행 전에 사용자에게 알리고 `make db-snapshot`을 권한다([e2e/CLAUDE.md](../../e2e/CLAUDE.md)).

**이 단계에서 하지 않는 것**
- ADMIN을 앱 안에서 추가·삭제하는 화면. `R_TMP_ADMIN`은 DB에서 관리한다.
- `CODE`의 `ADMIN_TEAM` 행 삭제(쓰이지 않는 데이터로 남긴다. 지울지는 사용자와 정한다).
- `db-guide.html`(사람용, 에이전트가 읽지 않는다)의 수정.
