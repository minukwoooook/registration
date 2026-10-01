# Scope는 System 단위로 고정하고, Sub Category는 Section 단위로 한 단계만

**결정**:
- 한 System의 Scope는 P 또는 PR 하나로 고정한다.
- Input은 Section으로 묶는다. 모든 System은 공통 Section 1개를 가지고, Item마다 입력받을 때만 Sub Category Section을 더한다. ([ADR-0020](0020-implicit-common-section-and-list-subcat.md)에서 "공통 Section 0~1개"를 바꿨다.)
- 선후행 관계에서 PR→P는 금지한다. 어느 Revision의 값을 쓸지 모호하기 때문이다.

**근거**: 등록 단위와 지원 기간을 명확히 하기 위해서다.

## Considered Options

- **Section 단위 Scope**: 기각. 한 System 안에 Project 단위와 Revision 단위가 섞이면 등록 단위와 지원 기간이 모호해진다.
- **Input 단위 Scope**: 기각. 같은 이유다.
- **2단 Sub Category**: 기각. 필요한 사례가 없다.
