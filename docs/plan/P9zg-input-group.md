# P9zg. Input Group

**이 단계 세션의 작업 순서** ([P9zf](P9zf-s6-filters.md)가 `완료`된 뒤 시작한다)
1. 설계 문서는 이미 고쳤다(사용자 확인 2026-10-26): [CONTEXT.md](../../CONTEXT.md) Input Group, [spec.md](../spec.md) → 1. 시스템 관리 'Input Group'·버전 관리, 4. 입력 폼, [erd.md](../erd.md) §5 `SYS_INPUT_VER`, [api.md](../api.md) → `PUT /admin/systems/{id}/draft`·`GET /registrations/{id}/form`·display PATCH, [ui/screens.md](../ui/screens.md) → S5·S8 입력 정의 트리·미리보기, [ui/style.md](../ui/style.md) → 입력 구역, [ADR-0031](../adr/0031-input-group-not-subcategory.md). **구현이 문서와 달라져야 하면 문서를 먼저 고치고 사용자에게 묻는다.**
2. 아래 "구현 순서"를 TDD로 진행한다(한 항목 = 실패 테스트 → 최소 구현 → 정리). 끝낸 항목은 [progress/P9zg-input-group.md](../progress/P9zg-input-group.md)에 바로 적는다.
3. 통합 확인을 한다.
4. 결과를 보고하고 사용자 확인을 기다린다.
5. 확인을 받으면 커밋하고 `p9zg-done` 태그를 단 뒤, [progress.md](../progress.md)에서 P9zg를 `완료`로 바꾼다.

진행 기록: [progress/P9zg-input-group.md](../progress/P9zg-input-group.md)

**목표**: ADMIN이 공통 Section의 Input을 이름 붙은 구역(Input Group, 예: Regression·Environment)으로 묶고, PM 입력 화면이 그 구역으로 나뉘어 보이게 한다. Item마다 반복하는 Sub Category Section은 화면 이름을 "Item별 Input Group"으로, Sub Category 타입은 "Item Type"으로 바꾼다(S8 대화상자 "반복 기준" 칸·속성 패널, S11 탭·대화상자, 저장 거부 사유, S8 PIVOT SQL·S12 안내 문구. URL `?tab=subcat`과 백엔드 메시지는 그대로).

**근거** (2026-10-26, 동료 ADMIN 요청 + 사용자 논의): 묶음마다 다른 Input을 한 번씩 받아야 한다. Sub Category는 Item마다 같은 Input을 반복하는 장치라 맞지 않는다. 필수 누락 규칙은 이미 "모든 묶음 입력"을 보장하므로, 필요한 것은 화면 묶음뿐이다(ADR-0031).

## 확정된 규칙 (요약. 기준은 위 설계 문서)

| 항목 | 규칙 |
|---|---|
| 저장 | `SYS_INPUT_VER.INPUT_GROUP VARCHAR2(100 BYTE) NULL` + TRIM CHECK. 별도 테이블 없음. Input이 없는 Input Group은 저장되지 않는다 |
| 범위 | 공통 Section의 Input만. Item Section Input은 409 `INPUT_GROUP_NOT_COMMON` |
| 순서 | 공통 Section `inputs` 배열(= `SORT_ORDER`)은 "Input Group 없는 Input 전부 → Input Group별 연속 묶음". 어기면 409 `INPUT_GROUP_ORDER`. `Common`은 맨 위 고정 |
| 이름 | 앞뒤 공백 없음, 비어 있지 않음, UTF-8 100바이트 이내(400 `INPUT_GROUP_FORMAT`). 다른 Input Group·`Common`·Item별 Input Group(Section) 이름과 대소문자 무시로 겹치면 400 `DUPLICATE_GROUP_NAME`. Item별 Input Group 이름도 `Common`일 수 없다. display PATCH로 Section 이름을 바꿔 겹치게 해도 400. 화면은 입력하는 동안 바로 검사한다(대화상자 [추가] 비활성, 속성 패널 칸 아래 오류) |
| 공통 Section 이름 | `Common` 고정(2026-10-27 사용자 결정). 화면에 이름 칸 없음. Draft 저장·display PATCH로 다른 이름을 보내도 `Common`으로 저장하거나 무시(오류 아님) |
| 버전 | Draft에서만 바꾼다(새 버전 필요). display PATCH로는 못 바꾼다. display PATCH의 순서 변경도 순서 규칙을 지켜야 한다(어기면 409 `INPUT_GROUP_ORDER`, 아무것도 안 바뀜). 변경 요약 `INPUT_GROUP_CHANGED`(Input마다). Input Group만 바뀐 버전도 일괄 적용 가능 |
| 영향 없음 | 값 저장, 상태 계산, `:in_*`, Link/Prefill, Health Check, 담당자 View, PIVOT, 메일·비교·불러오기(순서만 S5와 같아짐) |

## 화면 동작 (요약)

**S8 입력 정의 트리 (Draft에서만 편집)**
- 트리 아래 두 버튼과 안내: [+ Input Group 추가], [+ Item별 Input Group 추가](옛 "Item별 입력 그룹 추가").
- Input Group 또는 Item별 Input Group이 하나라도 있으면 구역으로 나눈다: `Common`(비어도 트리에서는 보임, 맨 위 고정, ↑↓·삭제 없음) → Input Group 구역들 → Item별 Input Group 구역들. 구역마다 [+ Input 추가]가 있다.
- **같은 Input Group 안의 순서**: Input 줄의 ↑↓로 바꾼다. 구역 안에서만 움직이고, 구역 첫 Input의 ↑와 마지막 Input의 ↓는 비활성이다.
- **다른 구역으로 옮기기**: 속성 패널의 "Input Group" 선택("없음(Common)" + Draft의 Input Group들)으로 옮긴다. 대상 구역의 끝으로 간다.
- **Input Group 순서**: Input Group 구역 머리의 ↑↓로 묶음 전체를 옮긴다(Input Group끼리만, `Common` 위로 못 감). 미리보기에서도 같은 ↑↓로 옮길 수 있다.
- Input Group 구역 머리를 고르면 속성 패널에서 이름을 고친다. 삭제하면 안의 Input은 `Common` 구역 끝으로 간다.
- [+ Input Group 추가] 대화상자는 이름만 받는다. 빈 구역이 Input Group들의 끝에 생긴다.
- [저장]·[버전 발행] 때 빈 Input Group이 있으면 "Input이 없는 Input Group은 저장되지 않습니다: <이름들>" 확인([저장] [취소]).

**S8 PM 화면 미리보기**: S5와 같은 구역(빈 구역 숨김). Draft를 편집하는 동안 Input Group 구역 머리에 작은 ↑↓(접근 이름 "<이름> 위로/아래로"). `Common`·Item별 구역과 발행 버전에는 없다. Input 하나의 순서는 트리에서만 바꾼다.

**S5 등록 입력 (S4 입력 단계 포함, `InputForm` 공용)**: 구역 머리 = 이름 + 남은 수("필수 N개 남음" 주황 / ✓ / 필수 없으면 표시 없음). 남은 수는 입력 폼 응답의 `missing`(상태 계산 결과, 마지막 저장 기준)을 구역별로 나눈 것이라 구역별 합 = 저장 배너의 필수 N개(Link 선행 원인 포함, Item 수 부족 `MIN_ITEMS`는 그 Item별 구역). 입력 중에는 안 바뀌고 [저장] 뒤에 바뀐다. 비활성·S4 입력 단계·S8 미리보기에서 숫자 숨김. 구역은 접지 않는다. 구역이 하나도 없으면 지금 화면 그대로.

## 구현 순서 (TDD)

각 항목은 실패 테스트를 먼저 쓰고 실패 이유를 확인한 뒤 구현한다. 코드 파일은 Edit/Write로만 고친다(`scripts/tdd-guard.sh`).

**1. DB**
- `db/migrations/V019__input_group.sql`: `R_SYS_INPUT_VER`에 `INPUT_GROUP VARCHAR2(100 BYTE)` 추가 + `R_CK_SYS_INPUT_VER_GROUP`. 규칙은 [db/CLAUDE.md](../../db/CLAUDE.md).
- 확인: `make db-reset` 전에 로컬 DB snapshot을 확인하고 사용자에게 묻는다(메모리: E2E와 db-reset은 로컬 DB를 초기화한다).

**2. Backend: 모델·저장·조회** (`description` 필드가 지나는 경로를 따른다)
- `backend/app/models/systems.py`: Input 정의(Draft 저장 요청, 버전 조회 응답, 입력 폼 응답)에 `input_group: str | None`(API `inputGroup`).
- `backend/app/repositories/versioning.py`: `load_definition`의 Input SELECT(약 186행)와 `replace_definition`의 INSERT(약 322행)에 `INPUT_GROUP`. `patch_display`는 건드리지 않는다.
- 입력 폼 응답(`backend/app/services/registrations.py`)에 `inputGroup`.
- 공통 Section 이름 고정: `replace_definition`이 공통 Section의 이름을 `Common`으로 저장하고, `patch_display`는 공통 Section의 `name`을 무시한다.
- 테스트: `backend/tests/db/test_versioning_api.py`(Draft 저장 → 조회 → 발행 → 버전 조회 왕복, 입력 폼에 `inputGroup`, 공통 Section 이름을 다르게 보낸 Draft 저장·display PATCH 뒤에도 `Common`).

**3. Backend: 검사** (`backend/app/engine/draft_validator.py`)
- 400 `INPUT_GROUP_FORMAT`, `DUPLICATE_GROUP_NAME`(Input Group끼리, `Common`, Item Section 이름, Item Section 이름이 `Common`, 대소문자 무시).
- 409 `INPUT_GROUP_NOT_COMMON`, `INPUT_GROUP_ORDER`.
- display PATCH의 Section 이름 변경이 그 버전·Draft의 Input Group 이름과 겹치면 400 `DUPLICATE_GROUP_NAME`.
- display PATCH(`backend/app/services/versioning.py` `patch_display`)는 반영 뒤 대상 버전과 Draft를 다시 읽어 순서 검사를 돌리고, 어기면 409 `INPUT_GROUP_ORDER`로 실패시킨다(트랜잭션이 되돌린다). 순서 검사는 draft_validator의 같은 함수를 쓴다.
- 테스트: `backend/tests/unit/test_draft_validator.py`(경우마다 하나: 형식, 겹침 4종, Item Section 이름 `Common`, Item Section, 순서 — Common이 묶음 뒤에 옴, 같은 묶음이 떨어짐, 정상 순서), `backend/tests/db/test_versioning_api.py`(display PATCH 겹침 400, display PATCH `sortOrder`로 묶음을 떨어뜨리면 409이고 발행 버전·Draft 순서가 그대로, 묶음 안에서만 바꾸는 `sortOrder`는 200).

**4. Backend: 변경 요약·일괄 적용** (`backend/app/engine/version_diff.py`)
- `INPUT_GROUP_CHANGED`(Input마다)를 `_ORDER`에 추가. 순서만 바뀐 것은 기존 `DISPLAY_CHANGED`.
- Input을 Input Group에 넣어 위치도 바뀌면 그 Input에 `INPUT_GROUP_CHANGED`와 `DISPLAY_CHANGED`가 둘 다 나온다(밀린 Input들은 `DISPLAY_CHANGED`). 이 경우를 테스트로 명시한다.
- 테스트: `backend/tests/unit/test_version_diff.py`, `backend/tests/db/test_version_apply_api.py`(Input Group만 바뀐 버전을 일괄 적용할 수 있고 값·상태가 그대로).
- `make gen-api`로 `frontend/src/api/schema.d.ts` 갱신.

**5. Frontend: 구역 계산** (순수 함수, 트리·미리보기·S5 공용)
- 새 모듈(예: `frontend/src/features/registrations/zones.ts` + `zones.test.ts`): Section·Input 정의 → 구역 목록 `[{ kind: "common" | "group" | "item", name, sectionKey, inputs }]`. 옵션으로 빈 구역 포함 여부(트리 = 포함, PM = 숨김). 구역이 Common 하나뿐이면 "구역 없음"으로 알려 평평한 목록을 그리게 한다.
- 테스트: 구역 없음(Common만), Item별만 있음, Input Group 2개 + Common, Common 비어 있음(트리 포함/PM 숨김), Item별 구역 뒤에 오는지.

**6. Frontend: 편집 모델** (`frontend/src/features/systems/definitionModel.ts` + `definitionModel.test.ts`)
- 상태에 Input의 `inputGroup`과, 아직 Input이 없는 Input Group 이름 목록(편집기 전용, 저장 안 함)을 둔다.
- 함수: `addGroup(name)`(Input Group들의 끝), `renameGroup`, `removeGroup`(Input → Common 끝), `moveGroup(name, dir)`(묶음 전체, Input Group끼리), `setInputGroup(uid, name|null)`(대상 구역 끝으로), `moveInput`을 구역 안으로 제한(경계에서 움직이지 않음), `addInput`에 대상 구역 인자, `emptyGroups(state)`.
- `toDefinition`이 `inputGroup`을 보내고 순서 불변식을 지키는지, 서버 응답 → 상태 변환이 묶음을 복원하는지.
- 테스트: 위 함수마다 + "모든 편집 뒤 순서 불변식 유지" 하나.

**7. Frontend: S8 트리·속성·대화상자·저장 확인**
- `DefinitionTree.tsx`: 구역 모양(5의 함수 사용), 구역마다 [+ Input 추가], Input Group 머리 ↑↓·삭제, Input ↑↓ 경계 비활성, 트리 아래 두 버튼 + 안내. 버튼 이름 `Item별 Input Group 추가`.
- 이름 규칙 검사 함수(순수 함수, 6의 편집 모델 옆): 이름 + 지금 구역 이름들 → 오류 문구 또는 없음. "Common"(대소문자 무시), 겹침, 형식. 대화상자와 속성 패널이 같이 쓴다.
- `InputsTab.tsx`: Input Group 추가 대화상자(이름만, 입력하는 동안 바로 검사해 칸 아래 오류 + [추가] 비활성), Item별 대화상자 제목 변경과 User Defined 이름 칸의 같은 검사, [저장]·[버전 발행] 전 빈 Input Group 확인.
- `PropertyPanel.tsx`: Input의 "Input Group" 선택(공통 Section만, 라벨 → 타입 → Key 다음), Input Group 머리 선택 시 이름 칸(같은 검사), Item별 Input Group 이름 칸도 같은 검사, 공통 Section(`Common` 구역)은 이름 칸 없음.
- `labels.ts`: 변경 요약 `INPUT_GROUP_CHANGED`, 위반 사유 `INPUT_GROUP_FORMAT`·`DUPLICATE_GROUP_NAME`·`INPUT_GROUP_NOT_COMMON`·`INPUT_GROUP_ORDER` 문구.
- 테스트: `DefinitionTree.test.tsx`, `InputsTab.test.tsx`(대화상자에 "common"을 입력하면 저장 전에 오류와 [추가] 비활성), `PropertyPanel.test.tsx`(공통 Section 이름 칸 없음), `labels.test.ts`, 이름 검사 함수 테스트. 기존 `"Item별 입력 그룹 추가"` 이름을 쓰는 테스트를 새 이름으로 고친다. 대화상자 클릭은 frontend/CLAUDE.md의 waitFor 재시도 패턴을 쓴다.

**8. Frontend: 미리보기·S5**
- `features/registrations/InputForm.tsx`: 구역 렌더링 + 구역별 남은 수(프론트에서 누락을 다시 세지 않는다. `form.missing`을 구역으로 나눈다: Item Section 항목은 `sectionKey`, 공통 Section 항목은 `inputKey`의 Input Group). 기존 Item 카드 상태 표시("입력 필요 N" / "입력 완료")도 `form.missing`의 그 Item 몫으로 바꾸고 지금의 `isMissing` 셈은 없앤다(저장 전 새 Item·비활성·S4 입력 단계·미리보기는 숨김). Item 수 부족 경고는 그대로 바로 반응한다. 미리보기용 prop으로 Input Group 머리 ↑↓ 콜백을 받는다(없으면 버튼 없음).
- `features/systems/PreviewPane.tsx`: Draft면 `moveGroup` 콜백을 넘긴다.
- 테스트: `InputForm.test.tsx`(구역 순서, 빈 구역 숨김, 남은 수·✓·표시 없음, 구역 합 = 전체 누락 수, `MIN_ITEMS` 부족이 그 Item별 구역에 세짐, 값을 입력해도 저장 전에는 숫자가 그대로, 비활성·Registration 없음(S4)에서 숫자 숨김, Item 카드 상태가 `form.missing` 기준이고 입력해도 저장 전에는 그대로, 저장 전 새 Item 카드와 이름을 바꾸고 저장하지 않은 Item 카드는 상태 없음(입력하는 대로 카드 상태가 바뀐다고 기대하는 기존 테스트 — `InputForm.test.tsx`, `RegistrationPage.test.tsx`, `SystemAddPage.test.tsx`, e2e p4·p9e 등 — 를 찾아 새 규칙으로 고친다), 구역 없을 때 기존 모양), `PreviewPane.test.tsx`(Draft에서만 ↑↓, 누르면 순서 바뀜).

**9. E2E**
- 기존 이름 변경: `e2e/p2/system-definition.spec.ts`, `e2e/p4b/input-definition.spec.ts`의 `Item별 입력 그룹 추가` → `Item별 Input Group 추가`.
- 새 `e2e/p9zg/input-group.spec.ts`: ADMIN이 Input Group 2개를 만들어 Input을 넣고(하나는 Common에 둠), 트리 ↑↓로 같은 Input Group 안의 순서를 바꾸고, 미리보기 ↑↓로 Input Group 순서를 바꾸고, 빈 Input Group 확인을 거쳐 발행 → PM S5에서 구역 순서·남은 수 확인 → 모두 채우면 "입력 완료". 기존 Registration은 일괄 적용 후 구역이 보인다.
- e2e는 로컬 DB를 초기화하므로 실행 전에 사용자에게 묻는다.

## 통합 확인 (단계 완료 기준은 [implementation-plan.md](../implementation-plan.md) → 단계 완료 기준)
- `make lint`(md 링크 포함), `make test-unit`, `make test-db`, `make test-frontend`, 허락을 받으면 `make e2e`(p2, p4b, p9zg).
- Playwright MCP(로컬 데이터)로 1440 / 1100 / 820px: S8 트리 구역·버튼 안내·Input ↑↓ 경계·Input Group ↑↓·미리보기 ↑↓·빈 Input Group 확인, S5 구역·남은 수, Common만 있는 System은 지금과 같은지, 콘솔 오류.
- 입력 완료 메일(로컬 `DEV_MAIL_OUTBOX`)의 칸 순서가 S5와 같은지.
- 단계를 마칠 때 [progress.md](../progress.md) → 열린 항목 "P10 이관 문서에 넣을 것"에 "회사 DB에 `V019` 적용"을 추가한다. 적용 전에 회사 DB에 이름이 `Common`(대소문자 무시)인 Sub Category Section이나 공통 Section 이름을 바꾼 System이 있는지 점검한다(있으면 그 System의 다음 Draft 저장이 400이 되거나 이름이 `Common`으로 돌아간다).
