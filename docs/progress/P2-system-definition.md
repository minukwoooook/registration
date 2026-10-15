# P2. System 정의와 버전 (ADMIN)

**결과**: 빈 볼륨에서 `make up`, `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 142 · DB 통합 112 · Frontend 97), `make e2e`(P0 5 + P1 4 + P2 5)가 통과했다.

**문서와 달라진 점**
- Draft 저장·발행 검사는 400(형식) → 409(구조) → 422(쿼리 문맥) 순서이고, 앞 단계에 위반이 있으면 그 단계의 위반만 모두 돌려준다. `fields`는 `{ sectionKey, inputKey, reason, detail }`이다(api.md).
- API 추가: `GET /admin/versions/{vid}`(버전 정의 조회), `GET /users?q=`(사용자 검색, 최대 20명)(api.md).
- System을 만들면 빈 Draft가 함께 생긴다. Draft가 이미 있는데 `POST …/draft`를 부르면 409다(api.md).
- 공통 Section의 Input은 Item Section의 Input을 `:in_<key>`로 참조할 수 없고, `:item_name`도 쓸 수 없다(spec.md).
- Input Key·Section Key는 영문 소문자로 시작하는 소문자·숫자·밑줄 30자 이내다. `:in_<key>` 바인드 규칙에서 따라 나왔다(spec.md).
- 포맷터(`npx prettier --write`, `uv run ruff format`)만은 Bash로 코드 파일을 바꿔도 된다(CLAUDE.md).

**구현 메모**
- 검사는 `app/engine/draft_validator.py`(순수 함수, DB가 필요한 정보는 `DraftContext`로 받음), 변경 요약은 `app/engine/version_diff.py`다.
- 논리 Section·Input 행은 어떤 버전이 쓰는 동안만 남긴다. Draft를 저장하거나 폐기하면 아무 버전도 쓰지 않는 논리 행을 지워 Key를 다시 쓸 수 있게 한다. 그래서 발행된 적 없는 Input은 Draft 안에서 타입을 바꿀 수 있고, 발행된 Input만 고정된다(`TYPE_CHANGED` 등은 Draft가 아닌 버전에 쓰인 논리 행과 비교).
- System당 Draft 하나는 함수 기반 유일 인덱스(`UX_SYS_VERSION_DRAFT`)로 막는다.
- 속성은 `INPUT_TYPE_ATTR_DEF.SORT_ORDER` 순서로 돌려준다. CODE 종류 속성의 값은 `CODE`의 그룹(속성 키를 대문자로 바꾼 이름, 예: `option_source` → `OPTION_SOURCE`)에서 검사한다.
- ADMIN Query는 버전에 속하지 않으므로(ADR-0008), 편집기에서 쿼리 SQL을 고치고 저장하면 그 쿼리를 쓰는 모든 버전에 바로 반영된다. 공유 쿼리를 고칠 때(`PATCH /admin/queries/{id}`) 그 쿼리를 쓰는 모든 Draft·발행 버전의 쿼리 문맥을 다시 검사한다.
- S8 입력 정의 탭은 Draft가 있어도 [Draft | 발행 버전 vN]을 전환해 발행 버전의 라벨·설명·이름을 바로 고칠 수 있다(서버가 Draft에도 반영). 저장하지 않은 Draft 변경이 있으면 전환을 막는다.
- dev-shell은 앱이 알린 경로를 자기 URL에 남겨, 새로고침해도 같은 화면으로 돌아온다.
- E2E의 테스트 한 건 제한 시간은 90초다. Ant Design은 로딩이 끝난 버튼에 보이지 않는 로딩 아이콘을 남기기도 해서, 접근성 이름이 "loading 저장"이 될 수 있다. E2E는 버튼을 보이는 글자로 찾는다. 화면 읽기 프로그램이 "loading"을 함께 읽을 수 있는 작은 접근성 문제로 남긴다.

**남은 일**
- Scope 변경·System 삭제 시 Registration 검사는 P4, PR→P 선후행·연결 원본 참조 검사는 P6에서 추가한다.
- 발행 시 옛 버전을 RETIRED로 바꾸는 규칙(따르는 Registration 0건)은 Registration이 생기는 P9 일괄 적용과 함께 만든다. 지금은 옛 버전이 PUBLISHED로 남는다.
- 미리보기의 "샘플 Project 선택"과 옵션 쿼리 실행은 P3·P5에서 연결한다.
- 플러그인 Action의 `action_param.<name>` 속성은 `INPUT_TYPE_ATTR_DEF`에 아직 없다(P5).

**다음 단계 전에 정할 것**: 없음(P3에 필요한 결정 항목 없음).
