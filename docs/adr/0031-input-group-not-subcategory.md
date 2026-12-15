# Item 반복이 아닌 Input 묶음은 Sub Category가 아니라 Input Group(표시 속성)으로

**배경**: ADMIN 요청(2026-10-26). A System의 Input을 Regression / Common / Environment 같은 묶음으로 나눠 받고 싶다. 묶음마다 Input이 다르고, 모든 묶음이 입력되어야 System이 정상 동작한다. 지금 Input을 묶는 장치는 Sub Category Section(Item마다 같은 Input을 반복)뿐이다.

**결정**:
- 공통 Section의 Input에 표시 속성 **Input Group**(`SYS_INPUT_VER.INPUT_GROUP`)을 둔다. 값 저장, 상태 계산, 바인드, Link/Prefill, Health Check, 담당자 View는 Input Group을 보지 않는다. (담당자 View와 외부 조회 API는 [ADR-0047](0047-zone-name-for-owners.md)에서 화면 구역 이름을 내보내도록 바꿨다.) "모든 묶음이 입력되어야 한다"는 기존 필수 Input 규칙이 그대로 처리한다.
- 화면(S8 트리·미리보기, S5)은 `Common` → Input Group들 → Item별 Input Group(Sub Category Section)들을 같은 모양의 구역으로 나눈다. Sub Category Section의 화면 이름은 "Item별 입력 그룹"에서 "Item별 Input Group"으로 바꾼다.
- 공통 Section의 Input 순서는 "Input Group 없는 Input → Input Group별 연속 묶음"이다. `SORT_ORDER`만 보는 화면도 S5와 순서가 같다.
- Input Group은 버전 관리 대상이다(Draft에서 바꾸고 발행).
- 구역 이름은 System 안에서 겹칠 수 없다(대소문자 무시).
- 공통 Section의 이름은 `Common`으로 고정한다. 그래서 `Common` 구역 제목은 늘 같고, Input Group과 Item별 Input Group은 `Common`이라는 이름을 쓸 수 없다. 화면은 이름을 입력하는 동안 바로 막는다.

## Considered Options
- **Sub Category Section(User Defined)으로 묶음마다 Section 하나, `MIN_ITEMS=1`**: 기각. PM이 의미 없는 Item 이름을 붙여야 하고 Item을 여러 개 추가할 수도 있다. Item Section의 Input은 Health Check, 공통 Input의 `:in_*`, Item → 공통 Link에서 쓸 수 없다.
- **User Defined Section 하나에 Item Regression/Common/Environment**: 기각. Item마다 같은 Input을 받으므로 "묶음마다 다른 Input"이 되지 않는다.
- **공통 Section(Item 없는 Section)을 여러 개 허용**: 기각. [ADR-0020](0020-implicit-common-section-and-list-subcat.md)의 "공통 Section은 항상 1개"를 뒤집어야 하고, 공통 Section을 가정한 규칙(바인드, Link 공통→공통, 비교 열, Health Check) 약 20곳을 일반화해야 한다. Input의 Section은 바꿀 수 없어서 묶음을 옮기려면 Input을 다시 만들어야 한다. 요청은 화면 묶음이면 충분했다(사용자 확인).
- **표시 속성처럼 새 버전 없이 수정**: 기각. 발행 버전 화면에서는 트리를 편집하지 않는다. 묶음을 바꾸면 순서도 같이 바뀐다. 새 버전 없이 고쳐도 옛 버전을 따르는 등록에는 반영되지 않는다.
- **구역 종류를 아이콘·꼬리표로 구별**: 기각(사용자). 같은 모양의 구역으로 나누는 편이 직관적이다.
- **`Common` 구역도 위아래로 옮기기**: 기각(사용자). 규칙이 하나 늘어난다. `Common`은 맨 위에 고정한다.

## Consequences
- Input Group 이름은 컬럼 값이므로 Input이 없는 Input Group은 저장되지 않는다. 저장할 때 빈 Input Group을 알리고 확인을 받는다.
- 옛 버전을 따르는 Registration에는 Input Group이 보이지 않는다. 버전 일괄 적용으로 반영한다.
- 입력 완료 메일, 값 비교, 불러오기 미리보기, PIVOT, 담당자 View는 구역 없이 나열한다. 순서는 S5와 같다.
- Item Section에 Input Group이 필요해지면 같은 컬럼을 Item Section까지 넓힌다.
