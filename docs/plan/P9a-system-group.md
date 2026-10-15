# P9a. System Group

**목표**: System을 System Group으로 묶고, 목록과 현황 화면에서 그룹별로 거른다. 그룹은 문자열 컬럼이며 별도 테이블은 없다. 기존 System은 미분류로 두고, ADMIN이 DB에서 직접 채운다(spec.md "시스템 관리 (ADMIN) 페이지").

**DB** (`V013`)
- `SYS_SYSTEM.SYSTEM_GROUP VARCHAR2(100)`(NULL = 미분류), `R_CK_SYS_SYSTEM_GROUP`(앞뒤 공백, 공백만 있는 이름 금지).
- `V_REG_SUMMARY`, `V_REG_VALUE`에 `SYSTEM_GROUP` 추가. `db/dev/seed`에는 System이 없으므로, 로컬 snapshot(`db/dev/snapshot/snapshot.sql`)의 System에 그룹을 넣는다(일부는 미분류로 남긴다).

**Backend**
- 그룹 이름 검사를 한곳에 둔다: 앞뒤 공백 제거, 빈 값, UTF-8 100바이트, 예약값 `__NONE__`. `POST /admin/systems`(필수)와 `PATCH`(비울 수 없음, `null`은 그대로)가 같이 쓴다.
- System 응답의 `systemGroup`, `/lookups`의 `systems[].group`·`systemGroups`, `system-candidates`의 `group`.
- 그룹 판정(`__NONE__` = 미분류)을 한곳에 두고 overview와 heatmap이 같이 쓴다. `/overview?systemGroup=`: Project 보기는 행과 `counts`를 그룹 System으로 좁히고, System 보기는 그룹 System 행만 보여 준다. 알림 줄에는 적용하지 않는다. `/health/heatmap?systemGroup=`: 열과 `summary`를 좁히고 그룹 System 칸이 없는 행을 뺀다.

**Frontend**
- 그룹 자동완성(대소문자 무시 부분 일치, 같은 이름 맨 위, 새 그룹 안내, 대소문자만 다른 경고): S7 새 System 대화상자(맨 앞, 필수), S8 기본 정보(비울 수 없음). 저장 뒤 `lookups`를 무효화한다.
- S7 그룹 열·필터, S4 그룹 열·필터(전체 표만), S1·S6 그룹 필터(URL `group=`, System 필터 선택지를 그룹으로 좁히고 그룹 밖 선택은 해제, S1은 "<그룹> 그룹 System 기준" 표시).

**통합 테스트**
- 새 그룹 `Infra`로 System을 만들면 다음 생성 때 `infra` 입력에 `Infra`가 맨 위 후보로 나오고, 그대로 `infra`로 저장하면 경고 뒤 별개 그룹이 된다. 공백만, 101바이트, `__NONE__`은 400이다.
- 그룹 System이 하나만 등록된 Project에서 S1 그룹 필터를 걸면 행이 남고 건수가 그 System 기준으로 바뀐다. 그룹 System이 없는 Project는 빠진다. 미분류 필터는 그룹 없는 System만 대상이다.
- S6 그룹 필터에서 열·건수·행이 그룹으로 좁혀지고, System 필터만 걸면 지금처럼 행이 남는다.
- 담당자 계정으로 `V_REG_SUMMARY`의 `SYSTEM_GROUP`이 조회된다. DB에서 앞뒤 공백이 있는 값을 넣으면 제약으로 막힌다.

---
