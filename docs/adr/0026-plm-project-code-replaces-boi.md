# PROJECT.BOI_CODE를 지우고 PLM_PROJECT_CODE를 둔다

> **일부 대체됨**: `PLM_PROJECT_CODE`는 [ADR-0035](0035-drop-plm-project-code.md)에서 지웠다. 이 문서의 'PLM Project Code'는 그 예전 값(PPC-0012)을 뜻한다.

**배경**: 전사 Project View(`V_ERP_PROJECT`)에서 BOI_CODE가 없어지고 PLM_PROJECT_CODE가 생겼다. 우리 `PROJECT`는 전사 값의 스냅샷([ADR-0003](0003-snapshot-erp-project.md))이고 BOI_CODE를 비교·재동기화 필드로 써 왔다. 회사 DB에는 이미 마이그레이션을 적용했으므로 V004를 고치지 않고 새 파일을 추가한다(D3).

**결정**:
- `V016`에서 `PROJECT.PLM_PROJECT_CODE`를 추가하고 `BOI_CODE`를 지운다. 컬럼 이름만 바꾸지(RENAME) 않는다. 두 값은 뜻이 달라 BOI 값을 옮기면 틀린 값이 남는다.
- 기존 Project의 PLM_PROJECT_CODE는 마이그레이션에서 채우지 않는다. 사용자가 직접 채운다.
- PLM_PROJECT_CODE는 BOI_CODE 자리를 이어 전사 값과 비교·재동기화하는 필드다. 전사 행은 그대로 PLM_CODE로 찾는다([ADR-0025](0025-erp-row-by-plm-code.md)).
- 전사 검색 대상과 목록 항목에 PLM Project Code를 더한다.

## Considered Options

- **RENAME COLUMN으로 BOI 값을 그대로 옮기기**: 기각. 뜻이 다른 값이 PLM Project Code로 보인다.
- **마이그레이션에서 전사 View 값으로 채우기**(PLM_CODE로 찾아 UPDATE): 기각(사용자 결정). 사용자가 직접 채운다.
- **BOI_CODE를 남겨 두기**: 기각. 전사에 없는 값이라 비교할 곳이 없고 화면에서 쓰지 않는다.

## Consequences

- 지운 BOI 값은 되돌릴 수 없다. 회사 DB에 `V016`을 적용하기 전에 필요하면 백업한다.
- 채우기 전까지 ERP Project는 PLM Project Code가 비어 있어 "전사 값과 다름"으로 보이고, [재동기화]로 채울 수 있다.
