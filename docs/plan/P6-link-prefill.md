# P6. 선후행 · Link/Prefill · 순차 등록

**목표**: System 간 의존과 값 재사용을 완성한다. 규칙이 가장 많은 단계이므로 단위 테스트 비중을 높인다.

**DB** (`V008`. P5는 마이그레이션이 없어 번호를 당겼다. 뒤 단계 번호도 하나씩 당긴다)
- `SYS_DEP`. (`SYS_INPUT_VER.SRC_INPUT_ID`, `REUSE_MODE`, `REG_VALUE.SRC_VALUE_ID`는 이미 있음)

**Backend**
- `PUT /admin/systems/{id}/predecessors`(순환·PR→P 금지, 연결이 남은 선행 제거 409), `dependents`, `GET /admin/graph`.
- Draft 연결 검증: 선행 목록 안의 System만, Checkbox 금지, Item→공통 금지, Item→Item은 Sub Category 타입 동일, 타입 호환(Text ← Dropdown·단일 Button, Button 다중 여부 동일).
- Scope 변경 검사에 PR→P 관계 추가, System 삭제 시 선행·연결 원본 참조 409.
- **link sync**: 선행 Registration 찾기(Scope 조합, 같은 Revision), Section 조합, Item 이름 매칭, 다중 값 순서 유지, **연쇄 전파**, Prefill은 빈 칸만, 연결 끊김 규칙(없음·DEACTIVATED·선행 목록에서 빠짐·원본 Input 없음, DONE은 유지). 동기화 시점 전부에 연결: 값 저장, 생성, Item 추가·삭제, 비활성화·해제, 삭제. 사용자 저장이 아닌 경로로 참조 값이 바뀐 Checkbox는 유지.
- status engine에 Link 누락(`PRED_EMPTY`, `PRED_DEACTIVATED`)과 트리거 `LINK_CHANGE`, `PRED_*` 추가.
- Link Input 직접 수정 400 `READ_ONLY`. 삭제 `dryRun`에 영향받는 후행 목록.
- `POST /registration-plans`(누락된 선행을 선행의 선행까지 위상 순서로), ORIGIN `PREDECESSOR`.

**Frontend**
- S8 선후행·연결 탭(선행 목록, Input 연결 표, 참조하는 후행, 참조되는 Input 수정·삭제 경고), 속성 패널의 선행 연결 설정.
- S9 의존 그래프(React Flow + dagre, 검색·Scope 필터, 경로 강조, 오른쪽 패널).
- S4 등록 계획 패널(선행 체크박스, 진행 순서) → 하위 단계 줄, [저장하고 다음] / [나중에 입력] / [이 System 제외], `plan`·`step`을 URL에 보관.
- S5: Link 배지("○○에서 연결 · 읽기 전용"), 선행 상태 배지, 누락 원인 구분(직접 입력 필요 / 선행 원인).

**테스트 중점**: link sync는 Scope 조합(P→P, P→PR, PR→PR) × Section 조합 × 끊김 사유를 표 기반으로 테스트한다. 연쇄(A→B→C)와 한 트랜잭션 안에서의 롤백도 DB 통합 테스트로 확인한다.

**통합 테스트**
- Z → A → B 체인(Z는 P, A·B는 PR)을 정의한다. 순환이나 PR→P를 지정하면 409다.
- PM이 B를 추가하면 Z·A를 함께 등록할지 묻는다. Z [저장하고 다음] → 새로고침해도 A 단계에서 이어진다 → A [나중에 입력] → B에서 Link 값이 채워져 있고 선행 배지가 보인다.
- Z 값을 바꾸면 A를 거쳐 B까지 전파되고 각 이력이 남는다. 모든 Revision의 B가 같은 값을 받는다.
- A를 비활성화하면 B가 INCOMPLETE(선행 원인)가 되고, 해제하면 돌아온다.
- Prefill 칸은 사용자가 고친 뒤에는 선행 값이 바뀌어도 그대로다.
- A를 삭제하려 하면 영향받는 B 목록이 확인 대화상자에 나온다.

---
