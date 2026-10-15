# P2. System 정의와 버전 (ADMIN)

**목표**: ADMIN이 System과 Input을 정의하고 Draft → 발행까지 할 수 있다. (선후행 연결 설정은 P6, 일괄 적용은 P9)

**DB** (`V003`)
- `SYS_SYSTEM`, `SYS_OWNER`, `SYS_VERSION`, `SYS_SECTION`, `SYS_SECTION_VER`, `SYS_INPUT`, `SYS_INPUT_VER`, `SYS_INPUT_ATTR`, `SYS_INPUT_OPTION`.

**Backend**
- `/admin/systems` 목록·생성·조회·수정·삭제, owners. (등록 건·참조 검사는 해당 테이블이 생기는 P4·P6에서 추가)
- **versioning**: Draft 생성(최신 발행 버전 복사), 조회, 전체 저장, 폐기(Draft에서 새로 만든 논리 Section·Input 삭제), 발행(변경 요약), `PATCH /admin/versions/{vid}/display`, 버전 목록.
- Draft 검증: Sub Category 없는 System은 Section 1개(P4b에서 "공통 Section 항상 1개, 목록형 Sub Category Section은 타입별 1개"로 바꿈), P System에 Block·Label 금지, 타입·Section·Sub Category 변경 금지, 쿼리 문맥 검사(P System의 `:revision`, `:in_*`는 단일 값 Input만, 다른 Item Section 참조 금지), Action Checkbox·Link Input의 기본값 금지.

**Frontend**
- **입력 렌더러 컴포넌트**(Text, Dropdown, Button, Checkbox): 이 단계에서는 미리보기용 표시만 한다. P4에서 같은 컴포넌트로 입력 폼을 만든다.
- S7 System 목록(이 단계의 열만).
- S8 System 편집: Draft 줄(저장 안 됨/저장됨, 변경 건수, 떠날 때 경고, 발행 전 변경 요약), 기본 정보 탭, 입력 정의 3단 편집기(트리, 미리보기, `INPUT_TYPE_ATTR_DEF` 기반 속성 패널, 쿼리 편집기), 버전 탭(목록만).
- 미리보기의 "샘플 Project 선택"과 옵션 쿼리 실행은 P3·P5 이후 연결한다.

**통합 테스트**
- ADMIN이 PR System을 만들고 공통 Section + Block Section, 네 가지 타입 Input, 정규식·정적 옵션·기본값을 넣어 Draft를 저장한다. 새로고침해도 그대로다.
- 발행하면 v1이 되고 변경 요약이 보인다. 최신 발행 버전의 라벨을 바로 고치면 Draft에도 반영된다.
- Input을 추가한 Draft를 폐기하면 그 Input Key를 다시 쓸 수 있다.
- P System에 Block Section을 넣거나 쿼리에 `:revision`을 쓰면 저장이 막힌다.
- 저장하지 않고 탭·화면을 떠나면 경고가 뜬다.

---
