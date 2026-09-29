# Scope는 System 단위로 고정하고, Sub Category는 Section 단위로 한 단계만

**결정**:
- 한 System의 Scope는 P 또는 PR 하나로 고정한다.
- Input은 Section으로 묶는다. Sub Category가 없는 System은 Section이 1개이고, Sub Category가 있는 System은 공통 Section 0~1개와 Sub Category Section 여러 개를 가진다.
- 선후행 관계에서 PR→P는 금지한다. 어느 Revision의 값을 쓸지 모호하기 때문이다.

**근거**: 등록 단위와 지원 기간을 명확히 하기 위해서다.

## Considered Options

- **Section 단위 Scope**: 기각. 한 System 안에 Project 단위와 Revision 단위가 섞이면 등록 단위와 지원 기간이 모호해진다.
- **Input 단위 Scope**: 기각. 같은 이유다.
- **2단 Sub Category**: 기각. 필요한 사례가 없다.
