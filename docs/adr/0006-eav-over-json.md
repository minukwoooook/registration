# 구조화된 값은 JSON이 아니라 EAV 행으로 저장

**결정**:
- Input의 타입별 속성, Action 파라미터, 알람 일수, 다중 선택 값을 모두 **행 단위(EAV)**로 저장한다. 예: `SYS_INPUT_ATTR`, `ALARM_RULE_DAY`, `REG_VALUE.VALUE_SEQ`
- 코드 값은 CHECK 제약 대신 `CODE` 테이블로 관리한다.
- 타입별로 필요한 속성은 `INPUT_TYPE_ATTR_DEF` 메타데이터로 정의한다.

**근거**:
- System 담당자가 SQL로 값을 JOIN하고 필터할 수 있어야 한다.
- 예측하지 못한 Use Case가 생겨도 DDL 없이 행만 추가해서 확장할 수 있다.

## Consequences

- 새 Input 타입을 추가하는 작업은 코드 행과 속성 정의 행 추가, Frontend 렌더러 추가, Backend 검증기 추가로 이루어진다.
