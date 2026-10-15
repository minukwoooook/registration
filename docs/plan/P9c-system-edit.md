# P9c. System 편집 정리

**목표**: S7 새 System 대화상자에서 기본 정보를 한 번에 받고, System Owner를 Knox ID로 입력한 그대로 저장한다([ADR-0024](../adr/0024-owner-knox-id-free-input.md)). S8 Input 속성 패널의 순서와 문구를 입력 흐름에 맞춘다(screens.md S7·S8). 업무 규칙은 바꾸지 않는다.

**DB**
- `V014__system_edit.sql`: `regex` 속성의 이름을 "입력값 형식 검사"로 바꾼다(`R_INPUT_TYPE_ATTR_DEF.LABEL`).

**Backend**
- `POST /admin/systems`가 `ownerIds`(선택)를 받아 같은 트랜잭션에 저장한다. `PUT /admin/systems/{id}/owners`는 `V_HR_USER` 존재 검사(`UNKNOWN_USER`)를 하지 않는다. 두 곳 모두 앞뒤 공백을 지우고 빈 값과 중복을 뺀다. `make gen-api`.

**Frontend**
- 담당자(Knox ID) 입력칸 `OwnerInput`(태그 입력, 공백 제거·중복 제거)을 S7 대화상자와 S8 기본 정보가 같이 쓴다. 기본 정보는 사용자 검색을 쓰지 않는다.
- S7 새 System 대화상자: Group\*, 이름\*, System Code, Scope\*, 설명, 담당자(Knox ID).
- S8 Input 속성 패널: 라벨 → 타입 → Input Key → 설명 → 필수 → 값 규칙 → 선행 연결 → 기본값. 입력값 형식 검사 안내 문구. 기본값 출처는 값이 없으면 "없음"이 선택된 상태로 보이고 비우는 버튼이 없다.
- 플러그인 인자 [Input 값 넣기 ▾]: 후보 Input은 순수 함수(`definitionModel.templateCandidates`)가 서버 규칙(`draft_validator._bind_not_allowed`)과 같게 고른다.

**테스트 (먼저 쓴다)**
- DB 통합(`test_systems_api.py`): 생성 시 `description`·`ownerIds`가 저장되고 응답에 나온다. HR에 없는 ID도 저장되고 이름 자리에 ID가 나온다. 공백·빈 값·중복이 정리된다. 기존 `UNKNOWN_USER` 테스트는 바뀐 규칙으로 고친다.
- 단위(Vitest): `templateCandidates`(공통 Section의 단일 값 Input, Item Section이면 같은 Section 것도, 다중 선택 Button·다른 Item Section·자기 자신 제외). 
- 컴포넌트: `SystemListPage`(필수 표시, 설명·담당자를 함께 보냄), `BasicTab`(담당자(Knox ID) 태그 입력, 입력한 값 그대로 PUT), `PropertyPanel`(속성 순서, 형식 검사 안내, 기본값 출처 "없음", Input 값 넣기 메뉴가 `{{in.<key>}}`를 붙임), `OwnerInput`.

**통합 테스트** (`e2e/p9c`)
- S7에서 설명과 담당자(Knox ID 두 개, 하나는 HR에 없는 ID)를 넣어 System을 만들면, 목록 담당 열과 S8 기본 정보에 그대로 보인다.
- 입력 정의에서 공통 Section에 Text Input "Jira 프로젝트 키"를 만들고, Checkbox의 플러그인(로컬 가짜 플러그인) 인자에 [Input 값 넣기]로 `{{in.<key>}}`를 넣어 Draft를 저장하면 오류 없이 저장된다.
- P0~P9b E2E가 다시 통과한다.
