# P9zzs. 화면 구역 이름(Input Group)을 담당자 View와 외부 조회 API에

**목표**: 담당자 View와 외부 조회 API에서 값이 화면(S5)의 어느 구역(`Common`, Input Group, Item별 Input Group)에 있는지 알 수 있게 한다(사용자 요청, 2026-12-11). 지금은 Input Group에 넣은 Input도 View에서 `SECTION_NAME = Common`으로만 보여, ADMIN이 Section과 Input Group의 차이를 알아야 한다.

**결정(사용자 확인 2026-12-15)**
1. Input Group을 Section으로 바꾸지 않는다([ADR-0031](../adr/0031-input-group-not-subcategory.md)의 모델 그대로). 화면 구역 이름을 담는 값만 내보낸다([ADR-0047](../adr/0047-zone-name-for-owners.md)).
2. View: `V_REG_VALUE`에 `INPUT_GROUP_NAME`을 **맨 끝**에 붙인다. 공통 Section의 Input이면 `NVL(INPUT_GROUP, 'Common')`, Item Section의 Input이면 그 행의 `SECTION_NAME`이다. 빈 행은 NULL. `SECTION_KEY`·`SECTION_NAME`은 그대로 둔다.
3. 기준 버전은 Registration이 따르는 버전이다. `IN_VERSION_YN='N'` 행은 공통 Section의 Input이면 `LABEL`처럼 그 Input이 있는 가장 최근 발행 버전의 Input Group이고, Item Section의 Input이면 그 행의 `SECTION_NAME`을 따른다(같은 행의 두 열이 어긋나지 않게, 사용자 결정 2026-12-15).
4. 외부 조회 API:
   - Registration 한 건(목록 `/ext/systems/{systemCode}/registrations`, 단건 `/registration`·`/registrations/{projectCode}`)에 `groups`를 더한다. 화면 순서의 구역 배열이고, Item 없는 구역은 `values`, Item별 구역은 `items[].values`에 값을 담는다. 기존 `values`·`items`는 그대로 둔다(하위 호환).
   - `/ext/systems/{systemCode}/inputs`의 Input마다 `inputGroupName`을 더한다(최신 발행 버전 기준).
   - `/ext/projects/systems`는 값이 없어 바꾸지 않는다.
5. 조회 SQL 복사의 값 목록 SQL(`longSql`)에도 `INPUT_GROUP_NAME` 열을 넣는다(View와 같은 열).

**범위**
- DB: `migrations/V032__input_group_name_in_view.sql`(`R_V_REG_VALUE`만 `CREATE OR REPLACE`, UNION 두 갈래 모두). V031은 회사 DB에 적용했으므로 새 번호다. 권한은 그대로 남는다.
- Backend: `app/models/ext.py`(`ExtGroup`, `ExtGroupItem`, `ExtRegistration.groups`, `ExtInput.input_group_name`), `app/services/ext.py`(구역 조립, 버전 정의는 버전마다 한 번 읽음), `app/repositories/ext.py`(필요하면 버전 ID 조회), `app/engine/pivot_sql.py`(`build_long`), `make gen-api`.
- 문서: [spec.md](../spec.md)(Input Group의 "담당자 View는 보지 않는다"), [erd.md](../erd.md#8-system-담당자-제공-view), [api.md](../api.md#외부-조회), ADR-0047, ADR-0031 결정 문구.
- 바뀌지 않는 것: 테이블, 상태 엔진, 화면, 값 저장, 바인드, 다른 View 두 개, PIVOT SQL(가로형).

**구역 규칙(외부 API `groups`)**: 화면의 `zonesOf`(PM 화면, 빈 구역 숨김)와 같다.
- 순서: `Common` → Input Group(공통 Section의 `SORT_ORDER`상 처음 나오는 순서) → Item별 Input Group(Section `SORT_ORDER`).
- 그 버전에 Input이 하나 이상 있는 구역만 넣는다. 값이 없어도 구역은 나온다(`values: {}`, `items: []`).
- 한 구역은 `{ name, sectionKey, subcatType, values, items }`. Item 없는 구역은 `items: null`, Item별 구역은 `values: null`. `items`는 값이 있는 Item만, Item 이름 순(기존 `items`와 같음).
- 값 규칙은 기존 `values`와 같다(문자열 배열, 값 없는 Input은 키 없음, 버전에서 빠진 Input과 삭제된 Item의 값 제외).

**완료 기준**
1. `V_REG_VALUE`의 마지막 열이 `INPUT_GROUP_NAME`이고, 그 앞의 열 이름·순서는 바뀌지 않는다. 담당자 계정이 읽을 수 있다.
2. 값이 규칙과 같다: Input Group에 넣은 공통 Input은 그 이름, 넣지 않은 공통 Input은 `Common`, Item Section Input은 Section 이름, 빈 행은 NULL.
3. 옛 버전(Input Group 없음)을 따르는 Registration의 같은 Input은 `Common`이다. 버전 일괄 적용 뒤에는 새 이름이다.
4. `IN_VERSION_YN='N'` 행: 공통 Section의 Input은 그 Input이 있는 가장 최근 발행 버전의 구역 이름(그 버전에 Input Group이 없으면 `Common`, Draft는 보지 않음), Item Section의 Input은 그 행의 `SECTION_NAME`이다.
5. 외부 API 목록·단건의 `groups`가 화면 순서와 위 규칙대로이고, 값이 기존 `values`·`items`와 같다. 값이 없는 구역도 나오고, Input이 없는 구역은 나오지 않는다. 서로 다른 버전을 따르는 두 건이 각자 버전의 구역을 받는다.
6. `/inputs`의 Input마다 `inputGroupName`이 있다.
7. `longSql`에 `INPUT_GROUP_NAME`이 있고 실행된다.
8. 기존 테스트가 그대로 통과한다(열 목록 테스트는 끝에 한 열이 붙는 것으로 고친다).

**테스트 (먼저 쓴다)**: `tests/db/test_owner_views_db.py`(기준 1~4), `tests/db/test_ext_api.py`(기준 5, 6), `tests/unit/test_pivot_sql.py`(기준 7의 SQL 모양). 구역 조립은 순수 함수로 두고 `tests/unit`에서 순서·빈 구역 경우를 본다.

**위험과 배포 순서**
- 회사 DB는 손으로 적용한다. **V032를 적용한 뒤 Backend를 배포한다.** 새 Backend는 외부 API에서 View의 새 열을 읽지 않지만 `longSql`이 그 열을 쓴다. V032만 먼저 적용해도 이전 Backend는 동작한다(열 이름으로 읽음).
- 담당자가 `SELECT *`를 열 위치로 읽고 있다면 끝 열 하나가 늘어난다(P9zzm·P9zzp·P9zzr과 같은 방식).
- 외부 API 응답이 커진다(값이 `values`·`items`와 `groups`에 두 번 실린다).
- 되돌리기: Backend를 이전 버전으로 되돌리고, V031의 `R_V_REG_VALUE` `CREATE OR REPLACE VIEW` 문만 다시 실행한 뒤 `DELETE FROM R_SCHEMA_VERSION WHERE VERSION = 'V032'`.

**검증**: 위 테스트 파일, `verify.py focused`, `make gen-api`, 단계 완료 때 `verify.py full`. migration과 외부 API라 독립 검토를 제안한다.
