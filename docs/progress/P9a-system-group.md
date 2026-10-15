# P9a. System Group

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 357 · DB 통합 454 · Frontend 397), `make e2e`(P0~P9 55 + P9a 3 = 58)가 통과했다.

**문서와 달라진 점** (사용자 결정, erd·api·implementation-plan에 반영)
- `R_CK_SYS_SYSTEM_GROUP`은 `SYSTEM_GROUP IS NULL OR (TRIM(SYSTEM_GROUP) IS NOT NULL AND SYSTEM_GROUP = TRIM(SYSTEM_GROUP))`이다. Oracle에서 `TRIM(' ')`은 NULL이라 원래 식으로는 공백만 있는 이름이 통과한다.
- `/lookups`의 `systemGroups`는 대소문자를 무시한 이름순, 대소문자만 다르면 대문자 먼저다.
- `db/dev/seed`에는 System이 없으므로 그룹은 로컬 snapshot(`db/dev/snapshot/snapshot.sql`)의 System에 넣었다: Bus Config `Config`, Jira Dashboard·dv dashboard `Dashboard`, POM·RTLCIC 미분류.

**구현 메모**
- 그룹 이름 검사와 필터 판정은 `app/engine/system_group.py`(`clean_group`, `in_group`, `UNCLASSIFIED`) 한곳이다. `SystemIn`(필수)과 `SystemPatch`(`null`이면 그대로)가 Pydantic `AfterValidator`로 `clean_group`을 쓴다. Frontend는 `features/systems/systemGroup.ts`(`inGroup`, `groupMatches`, `groupHint`)가 같은 규칙을 둔다.
- overview: `systemGroup`이 있으면 Project 보기는 그룹 System 칸이 있는 Project만 남기고 `counts`를 그룹 System만 센다. `system=`과 함께면 두 조건을 따로 적용한다(그룹 밖 System을 고르면 그룹 System과 그 System이 둘 다 있는 Project가 남는다. 화면은 그룹을 바꿀 때 그룹 밖 System 선택을 해제하므로 생기지 않는다).
- heatmap: 열·`summary`를 그룹 System으로 좁히고, 칸이 없는 행(Revision 보기는 Project·Revision 행)을 뺀다.
- Frontend 공통 부품: `SystemGroupInput`(자동완성, S7·S8), `SystemGroupFilter`(전체 그룹 / 그룹들 / 미분류, S1·S4·S6·S7). S4 필터는 전체 표에만 걸리고 선택지는 후보 System의 그룹이다. S6은 그룹을 바꾸면 고른 System 중 그룹 밖의 것만 해제한다. S1의 미분류 표시는 "미분류 System 기준"이다.
- 테스트 helper(`create_system`·`publish_system`, E2E `createSystem`)는 기본 그룹 `Core`를 보낸다. 미분류 System은 테스트에서 DB로 `SYSTEM_GROUP`을 NULL로 바꿔 만든다.

**남은 일**
- 회사 DB에 `V013`을 적용한 뒤 기존 System의 `SYSTEM_GROUP`을 ADMIN이 DB에서 채운다(P10 이관 문서).
- 전체 E2E 첫 실행에서 P0 "an ADMIN sees the ADMIN menu"가 한 번 실패했다(iframe이 5초 안에 그려지지 않음, 실행 첫 테스트). 다시 실행하면 통과했다. Frontend 파일이 바뀐 직후 Vite 첫 컴파일 때문으로 보인다.
