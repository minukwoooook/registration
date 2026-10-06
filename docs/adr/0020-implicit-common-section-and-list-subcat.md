# 공통 Section은 항상 1개, 목록형 Sub Category Section은 타입별 1개, User Defined만 목록 쿼리 없이

**문제**: Input을 추가하려면 Section을 먼저 만들어야 했다. Sub Category가 없는 System에서도 Section Key·이름·Sub Category를 정해야 했는데, ADMIN에게 Section이라는 개념은 잘 와닿지 않는다. 또 같은 목록형 타입의 Section을 여러 개 만들거나, 목록 쿼리가 없는 타입을 User Defined 말고도 만들 수 있어서 같은 뜻의 구성이 여러 모양으로 나올 수 있었다.

**결정**:
- System을 만들면 공통 Section(Key `common`)이 자동으로 생긴다. 공통 Section은 모든 System에 항상 1개 있고 삭제할 수 없다. Input이 없으면 PM 화면에 보이지 않는다.
- Sub Category Section은 Input을 Item마다 받으려 할 때만 추가한다. 추가할 때는 Sub Category 타입을 먼저 고른다.
  - **목록형**(목록 쿼리가 있는 타입: Block, Label 등)은 System마다 타입별 1개다. 이름은 타입 이름, Key는 타입 코드의 소문자다.
  - **User Defined**는 여러 개 둘 수 있고, 이름을 입력한다.
- User Defined(`USER_DEFINED`)는 마이그레이션으로 제공하는 유일한 비목록형 타입이다. 기준 정보에서 추가하는 타입은 목록 쿼리가 반드시 있어야 한다.

**근거**: 가장 흔한 경우(Item 반복 없음)에는 Section을 의식하지 않고 Input만 추가하면 된다. 같은 목록 타입의 Section이 두 개면 PM 화면에 같은 Item 카드가 두 벌 생겨 헷갈린다. 목록형 타입이 Section 하나뿐이면 Item → Item 연결에서도 대상 Section이 모호하지 않다. 목록 쿼리가 없는 타입을 따로 만드는 것은 User Defined Section에 이름을 붙이는 것과 같으므로 하나로 모은다.

## Considered Options

- **Section을 먼저 만들고 그 안에 Input 추가(기존)**: 기각. 구조는 맞지만 Sub Category가 없는 System에서도 의미 없는 단계를 거친다.
- **공통 Section 0~1개 유지, Input이 생길 때 자동 생성**: 기각. 공통 Section이 있다가 없어지는 경우가 생겨 규칙과 검사가 늘어난다. 항상 1개가 더 단순하다.
- **같은 목록형 타입의 Section 여러 개 허용(이름으로 구분)**: 기각. 필요한 사례가 없고, 같은 Item 목록이 두 번 나온다. Input이 많으면 한 Section에 모두 넣는다.

## Consequences

- [ADR-0007](0007-system-level-scope-and-sections.md)의 "공통 Section 0~1개"를 "항상 1개"로 바꾼다.
- 발행 검사 `EMPTY_DEFINITION`은 "Section이 없음"이 아니라 "Input이 하나도 없음"을 본다.
  - (2026-10-06 변경) 등록 자체가 의미인 System을 위해 `EMPTY_DEFINITION`을 없앴다. Input이 하나도 없는 Draft도 발행할 수 있다(spec.md → System 정의).
- Section Key는 사용자가 거의 보지 않는다. User Defined Section만 이름에서 Key를 자동으로 만들고, 사용자가 고칠 수 있다.
