# PROJECT.PLM_PROJECT_CODE를 지우고 PLM_CODE의 화면 이름을 PLM Project Code로 바꾼다

**배경**: 전사 View `R_V_ERP_PROJECT`에서 `PLM_PROJECT_CODE`가 없어졌다(사용자 확인, 2026-11-06). 우리 `PROJECT`는 전사 값의 스냅샷([ADR-0003](0003-snapshot-erp-project.md))이고 이 값을 비교·재동기화·잠금 필드로 써 왔다([ADR-0026](0026-plm-project-code-replaces-boi.md), [ADR-0027](0027-erp-link-by-plm-code-free-project-code.md)). 전사 연결 키인 `PLM_CODE`는 그대로 남고, 화면에서는 'PLM Functional Project Code'로 불러 왔다.

**결정**:
- `V023`에서 `PROJECT.PLM_PROJECT_CODE`를 지우고, 이 값을 쓰던 기능과 화면을 코드에서 모두 없앤다. 회사 DB에 적용한 `V016`은 고치지 않는다(D3).
- 기존 값은 백업하지 않는다.
- 화면 이름 'PLM Functional Project Code'를 'PLM Project Code'로 바꾼다. 컬럼 `PLM_CODE`, API `plmCode`, URL `?plmCode=`는 바꾸지 않고, 연결 키 역할도 그대로다([ADR-0025](0025-erp-row-by-plm-code.md), ADR-0027).
- Project 입력 항목은 6개이고 순서는 Product Type, PLM Project Name, PLM Project Code, Project NickName, Project Code, PRA Date다. Project 추가와 허브 편집이 같다. 전사 검색 표시는 PLM Project Name, PLM Project Code, Project NickName 순서다.
- 메일의 Project 이름은 PLM Project Name, 비면 Project NickName이다.

'PLM Project Code'의 뜻이 여기서 바뀌었다. 이 결정 전의 문서(ADR-0026, ADR-0027, P9l·P9m 등의 기록)에서 'PLM Project Code'는 지운 값(PPC-0012)을 뜻하고, 이 결정 뒤에는 `PLM_CODE`(PLM-0012)를 뜻한다. ADR-0026의 `PLM_PROJECT_CODE` 결정 전체와 ADR-0027의 잠금 필드 중 `PLM_PROJECT_CODE`를 이 결정이 대체한다.

## Considered Options

- **칸을 숨기거나 잠그기만 하기**: 기각(사용자 결정). 전사에 없는 값이라 비교할 곳이 없고, 남겨 두면 필수 입력을 채울 수 없다.
- **컬럼 `PLM_CODE`와 API 이름도 PLM Project Code에 맞춰 바꾸기**: 기각. 회사 DB, 다른 시스템의 바로가기 URL, 저장된 SQL이 이 이름을 쓴다. 화면 이름만 바꾸면 된다.
- **기존 값을 백업한 뒤 지우기**: 기각(사용자 결정). 쓰는 곳이 없다.

## Consequences

- 지운 값은 되돌릴 수 없다. 전사 View에도 값이 없다.
- 회사 배포 순서가 백엔드·프론트 → `V023`이다. 구버전 백엔드는 이 컬럼을 조회하므로 `V023`을 먼저 적용하면 Project 조회가 실패한다. 저장된 Query가 이 컬럼을 쓰면 적용 전에 고친다([P9zr](../plan/P9zr-remove-plm-project-code.md) → 이관).
- 같은 이름이 다른 값을 보여 주므로 사용자에게 공지한다.
