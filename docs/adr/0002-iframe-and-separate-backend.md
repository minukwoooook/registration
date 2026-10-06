# 포털 iframe 삽입 + 별도 FastAPI 서비스 + 인증 어댑터

**배경**: SSO 로그인은 기존 사내 포털이 이미 처리한다.

**결정**:
- 우리 Frontend는 포털 안에 **iframe**으로 들어간다.
- Backend는 기존 서비스와 분리된 **신규 FastAPI 서비스**로 만든다. ADMIN Query 실행기와 배치 부하가 기존 서비스에 영향을 주지 않게 하기 위해서다.
- 사용자 ID 전달 방식은 아직 정해지지 않았다. 지금은 "ID가 그대로 전달된다"고 가정하고, ID는 **auth adapter 한 곳에서만** 읽는다. 이 가정에서는 ID를 위조할 수 있으므로, 전달 방식이 확정되면 이 어댑터만 바꾼다. → [ADR-0022](0022-portal-integration-contract.md)에서 확정(쿼리 스트링 `userId`, 위조 위험 수용).

## Consequences

- 메일 딥링크는 포털 URL에 우리 경로를 파라미터로 붙여야 한다. 그러려면 포털이 그 경로를 iframe의 src로 넘겨줄 수 있어야 한다. → [ADR-0022](0022-portal-integration-contract.md)에서 확정.
