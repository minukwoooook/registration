# P4b. 입력 정의 구조 정리

**목표**: ADMIN이 Section을 의식하지 않고 Input을 추가할 수 있게 한다. 공통 Section 자동 생성, 목록형 Sub Category Section 타입별 1개, User Defined 고정 제공, Key 자동 생성([ADR-0020](../adr/0020-implicit-common-section-and-list-subcat.md), spec.md "Section을 정의한다"·"Key 자동 생성").

**DB** (`V006`)
- `SUBCAT_TYPE`에 `USER_DEFINED`(LIST_QUERY_ID NULL, NEED_REVISION_YN 'N') 행을 넣는다. 이미 같은 코드가 있으면 넣지 않는다.
- 공통 Section이 없는 기존 System에 공통 Section(`common`)을 만들고, Draft와 모든 버전에 빈 공통 Section을 더한다. Input이 없는 Section은 화면과 상태 계산에 영향이 없다. 이미 공통 Section이 있는 System은 Key가 `common`이 아니어도 그대로 둔다(공통 여부는 SUBCAT_TYPE_ID가 NULL인지로 판단한다).
- `db/dev` seed: Block·Label 타입과 stub 목록 쿼리를 넣는다(지금까지는 E2E가 API로 만들었다).
- 후속(`V007`): `SUBCAT_TYPE`에 `UPPER(TYPE_NAME)` 유일 인덱스를 둔다. 이름이 겹치는 행이 이미 있으면 마이그레이션이 실패하므로, 먼저 이름을 정리한다.

**Backend**
- System 생성 시 Draft에 공통 Section을 함께 만든다.
- Draft 검증: 공통 Section 정확히 1개(삭제 불가), 같은 목록형 타입의 Section 2개 이상 금지(409 `SECTION_COUNT`). `EMPTY_DEFINITION`은 Input이 하나도 없을 때로 바꾼다.
- Draft에서 새로 만든 Input·Section은 발행 전까지 Key를 바꿀 수 있다. 발행된 Key는 바꿀 수 없다.
- `/admin/subcat-types`: 새 타입은 `listQueryId` 필수(400), `USER_DEFINED`는 이름만 수정(목록 쿼리 지정·삭제 409). 후속: 이미 있는 이름(대소문자 무시)으로 추가하거나 이름을 바꾸면 409.
- 폼 조회와 상태 엔진은 Input이 없는 Section을 뺀다.
- 바인드 이름 길이 확인: Input Key 30자일 때 `:in_<key>`(33자)가 19c 규칙과 로컬 XE에서 실행되는지 DB 테스트로 확인한다. 안 되면 문서를 먼저 고쳐 Key 한도를 27자로 줄인다.

**Frontend**
- Key 자동 생성 함수(순수 함수, Vitest로 규칙 전부 확인): 소문자화, 영문·숫자 외 → `_`, 앞 글자 보정, 30자 자르기, 중복 시 `_2`. 사용자가 Key를 고치면 더 따라가지 않는다.
- S8 입력 정의 트리: Sub Category Section이 없으면 Section 줄 없이 [+ Input 추가]만, [+ Item별 입력 그룹 추가] 대화상자(반복 기준 먼저, User Defined만 이름·Key), Key 칸 안내 문구(screens.md "입력 정의 트리").
- S11: User Defined 행은 이름만 고칠 수 있게 표시하고, 새 타입은 목록 쿼리를 필수로 받는다.
- S8 미리보기: 정적 옵션 Dropdown·Button은 목록을 펼쳐 골라 볼 수 있다(저장하지 않음). 쿼리 옵션은 그대로 실행하지 않는다(screens.md "PM 화면 미리보기").

**통합 테스트**
- ADMIN이 System을 만들고 Section을 따로 만들지 않고 Input 두 개를 추가해 발행한다. PM 입력 화면에 공통 Input 두 개가 보인다.
- 라벨 "Jira Project Key"를 입력하면 Key가 `jira_project_key`로 채워지고, Key를 고친 뒤 라벨을 바꿔도 Key는 그대로다. 발행 후에는 Key를 고칠 수 없다.
- [+ Item별 입력 그룹 추가]에서 Block을 고르면 이름 칸 없이 Section이 생기고, 같은 System에서 Block은 다시 고를 수 없다. User Defined는 이름을 넣어 두 개 만들 수 있다.
- P System에서는 Block·Label을 고를 수 없다.
- 기준 정보에서 목록 쿼리 없이 새 타입을 추가하면 막힌다. User Defined는 삭제할 수 없다.
- 후속: 기준 정보에서 이미 있는 이름("block"처럼 대소문자만 달라도)으로 타입을 추가하면 막히고, 이유가 보인다.
- 정적 옵션 3개를 넣은 Dropdown을 미리보기에서 펼치면 3개가 보이고 하나를 고를 수 있다. Draft는 "저장 안 됨"이 되지 않는다.
- P0~P4a E2E가 모두 다시 통과한다(Section을 먼저 만들던 P2·P4 시나리오는 새 흐름으로 고친다).

---
