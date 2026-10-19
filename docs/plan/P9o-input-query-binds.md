# P9o. Input 쿼리 편집기를 상태 체크와 같게

**목표**: S8 입력 정의 → 속성 패널의 쿼리 편집기(옵션·기본값·Action 쿼리)에서도 S8 상태 체크처럼 예제 쿼리, 바인드 표, 테스트 값 입력, "실행될 쿼리" 미리보기를 쓸 수 있게 한다. 지금은 바인드가 고정 문자열 한 줄이고, `:in_*`·`:item_name`은 테스트에서 늘 NULL로 실행된다. Sub Category 목록 쿼리(S11)는 이번 범위가 아니다(사용자 결정, 2026-10-19).

**범위**
- 바인드 표: 이 Input의 쿼리에 쓸 수 있는 바인드만 보여준다. `:project_code`(샘플), PR System이면 `:revision`(샘플), `:user_id`(지금 ADMIN), Item Section Input이면 `:item_name`(직접 입력), `:in_<key>`(공통 Section과 같은 Item Section의 단일 값 Input, 자기 자신 제외, Draft 기준, 직접 입력). 쿼리에 없는 바인드는 흐리게 "쿼리에서 안 씀". 새 API 없이 화면에서 만든다(`templateCandidates`와 같은 규칙).
- 테스트 값: `:item_name`·`:in_*`는 빈 칸(NULL)으로 시작하고 ADMIN이 넣는다. 저장된 Registration 값으로 채우지 않는다. 미리보기 화면의 입력값과 연동하지 않는다.
- [테스트 실행]: SQL이 `:project_code`나 `:revision`을 쓰면 샘플 Project(쓰는 `:revision`이면 Revision까지)를 고르기 전에는 비활성이다. 바인드를 쓰지 않으면 샘플 없이 실행한다. 이 Input에서 쓸 수 없는 바인드가 SQL에 있으면 비활성으로 두고 그 바인드를 알린다(서버 검사는 지금처럼 Draft 저장 때).
- 실행될 쿼리: SQL이 있으면 바인드에 값을 넣은 SQL을 보기용으로 보여준다.
- 예제 쿼리: 옵션 출처·기본값 출처를 "쿼리"로, Action 종류를 "SQL"로 고를 때 SQL이 비어 있으면 용도별 예제를 넣는다. 고치지 않은 채 다른 출처로 되돌리면 비운다. 자리 표시가 남으면 편집기 아래 "예제에서 바꿀 곳: …"을 보여준다. [저장]은 막지 않고 **[버전 발행]만** 서버가 막는다(422 `QUERY_REJECTED`, `TEMPLATE_PLACEHOLDER`).
  - 옵션: `SELECT <CODE_COLUMN> AS VALUE, <NAME_COLUMN> AS LABEL FROM <YOUR_TABLE> WHERE PROJECT = :project_code`
  - 기본값: `SELECT <VALUE_COLUMN> AS VALUE FROM <YOUR_TABLE> WHERE PROJECT = :project_code`
  - Action: `SELECT CASE WHEN <CONDITION> THEN 'OK' ELSE 'FAIL' END AS STATUS, <MESSAGE_COLUMN> AS MESSAGE FROM <YOUR_TABLE> WHERE PROJECT = :project_code`
  - PR System이면 셋 다 `AND REVISION = :revision`을 붙인다.

**테스트 (먼저 쓴다)**
- Vitest `QueryEditor.test.tsx`: Input 쿼리의 바인드 표(Scope·Item Section·`:in_*` 목록), 테스트 값 전송, 샘플이 필요한 경우, 쓸 수 없는 바인드, 미리보기, 자리 표시 안내.
- Vitest `definitionModel.test.ts`: 출처를 고를 때 예제를 넣고, 되돌리면 비우기.
- Vitest `PropertyPanel`/`InputsTab`: 속성 패널에서 바인드 표가 보이는 것.
- `backend/tests/db`: 자리 표시가 남은 Draft의 발행 거부(저장은 통과).

**통합 확인**
- Playwright MCP로 S8 입력 정의에서 옵션·기본값·Action 쿼리 편집기를 1440/1100/820px로 본다.
- E2E는 로컬 DB를 초기화하므로 돌릴지 사용자에게 묻는다.
