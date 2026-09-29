---
status: accepted (초기 결정 "상태는 저장하지 않고 View로 계산"을 대체)
---

# Registration Status는 저장하고, 판정은 Python 함수 한 곳에서

**결정**: 상태 판정 로직은 `compute_status(reg)` 한 곳에 둔다. 그 결과는 `REGISTRATION.STATUS`와 `MISSING_CNT`에 **저장**한다.
- 값 저장, Item 변경, 버전 적용, Link 동기화 같은 이벤트가 생기면 영향받는 Registration을 다시 계산한다. 트리거 목록은 [spec.md](../spec.md)의 Registration Status 규칙을 기준으로 한다.
- 매일 배치로 전체를 다시 계산한다.
- 상태가 바뀌면 `REG_EVENT_HIST`에 기록한다.

**근거**:
- System 담당자는 SQL View에서 상태를 봐야 한다.
- 상태 전이 이력(언제, 왜 DONE이나 INCOMPLETE가 되었는지)을 남겨야 한다.
- 두 요구 모두 매번 계산하는 방식으로는 충족할 수 없다.

## Considered Options

- **SQL View로 계산**: 기각. Link Input의 필수 판정(Scope 매칭, Item 이름 매칭)을 SQL로 표현하면 유지보수가 불가능한 수준이 된다.
