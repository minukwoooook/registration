# 담당자 View와 외부 조회 API에 화면 구역 이름을 내보낸다 (Input Group은 Section으로 바꾸지 않는다)

**배경**: ADMIN이 Input Group을 여러 개 만들고 Input을 넣은 뒤 `V_REG_VALUE`를 조회하자 모든 값이 `SECTION_NAME = Common`으로 나왔다(사용자 문의, 2026-12-11). [ADR-0031](0031-input-group-not-subcategory.md)은 Input Group을 공통 Section 안의 표시 속성으로 두고 담당자 View는 보지 않게 했다. 화면(S5, S8)은 `Common`, Input Group, Item별 Input Group을 같은 모양의 구역으로 보여 주어 Section과 Input Group의 차이를 숨기지만, View와 외부 조회 API는 Section만 보여 주어 그 차이를 ADMIN과 담당자가 알아야 했다.

**결정**:
- 화면 구역 이름을 하나의 값으로 내보낸다. 공통 Section의 Input이면 `NVL(INPUT_GROUP, 'Common')`, Item Section의 Input이면 Section 이름이다. 구역 이름은 같은 System 버전 안에서 겹치지 않으므로(spec → Input Group) 이 값 하나로 구역이 구별된다.
- View `V_REG_VALUE`에는 `INPUT_GROUP_NAME` 열을 맨 끝에 붙인다. 이름은 화면이 모든 구역을 "… Input Group"으로 부르는 것을 따르고, 같은 View의 `SYSTEM_GROUP`과 헷갈리지 않게 했다(사용자 결정).
- 외부 조회 API의 Registration 한 건에는 화면 순서의 구역 배열 `groups`를 더하고 값을 구역 아래에 담는다. 기존 `values`·`items`는 그대로 둔다. `/inputs`의 Input마다 `inputGroupName`을 더한다(사용자 결정).
- 기준 버전은 Registration이 따르는 버전이다. 버전에서 빠진 Input의 값(`IN_VERSION_YN='N'`)은 공통 Section이면 `LABEL`처럼 그 Input이 있는 가장 최근 발행 버전의 Input Group을, Item Section이면 같은 행의 `SECTION_NAME`을 따른다(두 열이 어긋나지 않게).
- Input Group의 모델은 바꾸지 않는다. 값 저장, 상태 계산, 바인드, Link/Prefill, Health Check는 여전히 Input Group을 보지 않는다.

## Considered Options

- **Input Group을 Section으로 만들기**: 기각. ADR-0031에서 기각한 "공통 Section 여러 개"와 같다. 바인드, Link 공통→공통, 비교 열, Health Check, Sync Query 실행 단위 등 공통 Section 하나를 가정한 규칙 약 20곳을 바꿔야 하고, Input의 Section은 바꿀 수 없어 묶음을 옮기면 값이 끊긴다.
- **View의 `SECTION_KEY`·`SECTION_NAME`에 Input Group을 넣기**: 기각. Input Group에는 키가 없고, `SECTION_KEY = 'common'`이나 `SUBCAT_TYPE IS NULL`로 거르던 담당자 SQL이 깨진다.
- **View에 `INPUT_GROUP` 원래 값(없으면 NULL)만 붙이기**: 기각. 담당자가 다시 Section과 Input Group을 조합해야 한다. 화면과 같은 이름 하나가 목적이다.
- **외부 API `values`·`items`를 구역 구조로 교체**: 기각(사용자 결정). 이미 부르는 부서 시스템이 깨진다. 새 필드를 더한다.
- **외부 API에 Input Key → 구역 이름 맵만 더하기**: 기각(사용자 결정). 구역 구조대로 값을 받고 싶다는 요청이었고, 맵은 순서를 보장하지 않는다.

## Consequences

- 같은 System이라도 따르는 버전이 다르면 같은 Input의 구역 이름이 다를 수 있다(옛 버전은 `Common`). 화면과 같으며 버전 일괄 적용으로 맞춘다. 여러 Registration을 구역 이름으로 묶어 집계할 때는 이 점을 감안한다.
- 외부 API 응답에 값이 두 번(`values`·`items`, `groups`) 실려 커진다.
- 구역 이름은 표시용이라 바뀔 수 있다. 담당자 SQL의 조건에는 여전히 `SECTION_KEY`·`INPUT_KEY`를 쓴다.
