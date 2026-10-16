# P9j. 상태 체크 테스트 실행 개선

**목표**: System을 처음 만든 ADMIN이 PM에게 등록을 부탁하기 전에 S8 상태 체크 쿼리를 테스트할 수 있게 한다. 쿼리에 어떤 바인드가 어떤 값으로 들어가는지 화면에서 보이게 한다(사용자 결정, 2026-10-16).

**범위**
- 샘플은 Registration이 아니라 **Project(PR System이면 Revision까지)**로 고른다. 목록에는 아무 System이든 등록이 1건 이상 있는 Project만 나온다.
- 샘플은 필수다. 고르기 전에는 [테스트 실행]을 비활성으로 둔다.
- **바인드 표**:
  - 이 System의 상태 체크 쿼리에 쓸 수 있는 바인드(`:project_code`, `:revision`(PR만), 공통 Section 단일 값 Input의 `:in_<key>`)를 라벨·타입과 함께 보여준다.
  - 샘플을 고르면 값을 채운다. `:in_*`는 그 Project·Revision에 이 System의 Registration이 있으면 저장된 값으로 미리 채우고, 없으면 비운다. 테스트용으로 고칠 수 있으며 저장하지 않는다.
- **SQL 미리보기**: 바인드 자리에 값을 넣은 SQL을 보기용으로 보여준다. 실제 실행은 바인드로 한다.
- 결과를 저장하지 않는 것은 그대로다.
- 추가 (사용자 결정, 2026-10-16):
  - 샘플 Project 상자는 열면 검색어 없이 앞 20건을 보여준다.
  - 바인드 표에서 쿼리에 없는 바인드는 흐리게 "쿼리에서 안 씀"으로 보인다.
  - [사용]으로 바꿀 때 SQL이 비어 있으면 예제 쿼리를 넣는다. `<YOUR_STATUS_TABLE>`이 남으면 화면과 서버에서 저장을 막는다(`TEMPLATE_PLACEHOLDER`).
  - 화면에서 [사용 안 함]을 고른 동안은 샘플 선택과 [테스트 실행]을 막는다.

**테스트 (먼저 쓴다)**
- `backend/tests/db/test_health_api.py`:
  - 바인드 목록 API: 이름만 주는 경우, 등록이 있을 때 저장 값, 등록이 없을 때 빈 값.
  - 테스트 실행: 등록 없는 Project로 실행, `binds` 값 사용, P System에서 `:revision` 쓰면 422.
- Project 검색 API: `registered=true`는 등록이 없는 Project를 빼고 돌려준다.
- Vitest:
  - `bindPreview.test.ts`: 리터럴과 주석 안의 바인드는 바꾸지 않는다.
  - `QueryEditor.test.tsx`: 샘플이 없으면 버튼 비활성, 바인드 표와 미리보기를 보여준다.
  - `HealthTab.test.tsx`.

**통합 확인**
- 상태 체크 E2E 시나리오를 다시 통과시킨다.
- Playwright MCP로 등록이 없는 System에서 샘플 Project를 골라 바인드 표, 미리보기, 판정이 나오는지 본다(1440 / 1100 / 820px).

**이 단계에서 하지 않는 것**: 다른 용도(OPTION·DEFAULT·ACTION 등)의 쿼리 테스트 화면은 바꾸지 않는다.
