# Input 정의 버전 관리: 논리 ID와 버전별 정의를 분리

**문제**: Input 정의를 제자리에서 수정하면, 과거 Registration이 어떤 정의로 입력되었는지 잃어버린다.

**결정**:
- Section과 Input의 **정체성**(`SYS_SECTION`, `SYS_INPUT`: 논리 ID와 Key)은 영구적으로 둔다.
- **정의**(`SYS_SECTION_VER`, `SYS_INPUT_VER`, `SYS_INPUT_ATTR`, `SYS_INPUT_OPTION`)는 `SYS_VERSION`에 속하게 한다.
- `REGISTRATION`은 자신이 따르는 `SYS_VERSION_ID`를 가진다.
- `REG_VALUE`와 `REG_ITEM`은 **논리 ID**를 참조한다. 따라서 일괄 적용은 Registration의 버전 포인터만 바꾸면 되고, 값 행은 수정하지 않는다.

## Consequences

- Input의 타입과 소속 Section, Section의 Sub Category 타입은 논리 ID에 고정된다. 이것을 바꾸려면 새 Key를 만든다.
- 라벨, 설명(도움말 역할), 순서는 새 버전 없이 최신 발행 버전을 직접 수정할 수 있고, Draft가 있으면 Draft에도 반영한다. 그 밖의 변경은 새 버전이 필요하다.
- ADMIN Query(`ADMIN_QUERY`)는 버전에 속하지 않는다. 정의는 쿼리 ID만 참조하므로, 쿼리를 고치면 참조하는 모든 버전에 즉시 반영된다. 쿼리 버그를 한 번에 고칠 수 있도록 의도한 예외다.
- 새 버전에서 빠진 Input의 값은 보존하고, View에서 `IN_VERSION_YN='N'`으로 노출한다.
