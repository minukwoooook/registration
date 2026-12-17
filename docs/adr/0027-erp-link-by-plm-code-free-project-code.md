# 등록·ERP 여부는 PLM_CODE로 판단하고, PROJECT_CODE는 사용자가 고친다

> **일부 대체됨**: "우리 PROJECT_CODE는 UNIQUE이므로 둘째부터는 다른 코드를 쓴다"는 [ADR-0044](0044-project-code-not-unique.md)에서 바뀌었다. 같은 코드의 Project는 NickName이 다르면 함께 등록할 수 있다.

> **일부 대체됨**: "우리 `PROJECT.PLM_CODE`는 UNIQUE다"와 "PLM_CODE 중복 허용: 기각"은 [ADR-0048](0048-plm-code-shared-by-projects.md)에서 바뀌었다. 같은 PLM 코드를 여러 Project가 쓸 수 있다.

> **일부 대체됨**: `PLM_PROJECT_CODE`는 [ADR-0035](0035-drop-plm-project-code.md)에서 지웠다. 이 문서의 'PLM Project Code'는 그 예전 값(PPC-0012)을 뜻한다.

**배경**: Project 추가 폼을 PLM 기준으로 바꾸면서(P9m) 전사에서 고른 PLM 값은 잠그고 Project NickName(PROJECT_NAME)과 Project Code(PROJECT_CODE)는 사용자가 고칠 수 있게 했다. [ADR-0025](0025-erp-row-by-plm-code.md)는 "ERP 등록 검사·코드 변경 시 SOURCE는 PROJECT_CODE로 판단하고, 같은 코드의 변형은 한 Project"로 정했다. PROJECT_CODE를 고칠 수 있으면 이 판정이 맞지 않는다. 회사의 다른 데이터(Milestone 등)는 PROJECT_CODE로 관리하고, 보통 PLM_CODE와 PROJECT_CODE는 1:1이다.

**결정**:
- "전사에 있는 Project인가"(생성 시 SOURCE, LOCAL의 PLM 코드 편집)와 "이미 등록된 전사 행인가"는 PLM_CODE로 판단한다. 우리 `PROJECT.PLM_CODE`는 UNIQUE다(NULL은 여러 개 허용).
- Milestone·Revision 후보·알람은 지금처럼 우리 PROJECT_CODE로 찾는다. 고친 코드에 전사 Milestone이 없어도 경고하지 않는다.
- 같은 PROJECT_CODE의 변형은 각각 별도 Project로 등록할 수 있다. 우리 PROJECT_CODE는 UNIQUE이므로 둘째부터는 다른 코드를 쓴다.
- 코드 변경은 코드와 이력만 바꾸고 SOURCE는 바꾸지 않는다. LOCAL을 ERP로 바꾸는 길은 PLM 코드 편집이다.
- ERP Project의 PLM 값(Product Type, PLM_NAME, PLM_PROJECT_CODE, PLM_CODE)은 연결된 전사 행에 값이 있으면 고칠 수 없고 재동기화로만 바뀐다. 전사 행을 찾지 못하면 모두 고칠 수 있다(PLM 코드를 고쳐 다시 연결한다).
- 비교·재동기화 필드에서 PROJECT_NAME을 뺀다(사용자 값).

ADR-0025의 "전사 행은 PLM_CODE로 찾는다"는 그대로이고, "ERP 여부는 PROJECT_CODE", "같은 코드의 변형은 한 Project" 부분을 이 결정이 대체한다.

## Considered Options

- **Milestone·Revision 후보·알람도 PLM_CODE로 찾은 전사 행의 PROJECT_CODE로 찾기**: 기각(사용자 결정). 회사 데이터가 PROJECT_CODE 기준이고, PLM 코드가 비었거나 틀린 기존 Project의 Milestone이 사라진다.
- **고친 코드에 전사 Milestone이 없으면 경고**: 기각(사용자 결정). 사용하는 코드를 넣으므로 이상한 값이 들어가지 않는다.
- **PLM_CODE 중복 허용**: 기각. 전사 행 하나에 우리 Project가 여럿이면 등록 여부를 정할 수 없다.

## Consequences

- 회사 DB에 `V017`을 적용하기 전에 `R_PROJECT.PLM_CODE` 중복을 정리해야 한다.
- Project Code를 전사와 다르게 고치면 그 Project에는 전사 Milestone이 없다.
