# Link 값도 REG_VALUE에 실제 값으로 저장

**결정**: Link Input의 값을 조회할 때마다 선행 System에서 읽지 않고, `REG_VALUE`에 `VALUE_SOURCE='LINK'`, `SRC_VALUE_ID`와 함께 **복사해서 저장**한다. 선행 값이 바뀌면 link sync가 후행 값을 갱신하고, 상태를 다시 계산하고, 값 이력을 남긴다.

**근거**: System 담당자 View가 선행/후행 Scope 매칭 로직을 모르고도 모든 값을 그대로 조회할 수 있게 하기 위해서다.

## Consequences

- 값을 쓰는 모든 경로에서 link sync를 호출해야 한다. 한 경로라도 빠뜨리면 선행 값과 후행 값이 어긋난다.
