# P9zg. Input Group

계획: [plan/P9zg-input-group.md](../plan/P9zg-input-group.md)

## 한 일

- 2026-10-26: 동료 ADMIN 요청("A System의 Input을 Regression / Common / Environment로 나눠 받기")으로 논의했다. Sub Category가 아니라 공통 Section Input의 표시 속성 Input Group으로 하기로 정했다(ADR-0031). 사용자 결정: 화면 묶음 전용, 이름은 Input Group(Sub Category Section 화면 이름은 Item별 Input Group), 공통 Section만, 구역(아이콘·꼬리표 대신 같은 모양의 구역), `Common` 맨 위 고정, 같은 Input Group의 Input은 연속, Draft→발행, 추가 대화상자는 이름만 + 저장 때 빈 Input Group 확인, 미리보기에서 Input Group 위치 조정, 같은 Input Group 안의 순서는 트리 Input ↑↓(구역 안에서만).
- 2026-10-26: 설계 문서를 고쳤다. CONTEXT.md(Input Group, Item별 Input Group), spec.md(Input Group, 버전 관리, 입력 폼), erd.md(`SYS_INPUT_VER.INPUT_GROUP`), api.md(`inputGroup`, 400/409 사유, `INPUT_GROUP_CHANGED`, display PATCH), screens.md(S5 구역, S8 트리·대화상자·저장 확인·속성·미리보기), style.md(입력 구역), ADR-0031. 계획 파일과 이 기록을 썼다.
- 2026-10-27: 계획 검토 후 사용자 결정 두 가지를 문서에 반영했다(spec.md, api.md, screens.md, 계획). (1) display PATCH의 순서 변경도 Input Group 순서 규칙을 검사해 어기면 409 `INPUT_GROUP_ORDER`. (2) S5 구역별 남은 수는 프론트에서 다시 세지 않고 입력 폼 응답의 `missing`(마지막 저장 기준, `MIN_ITEMS` 부족 포함)을 구역별로 나눈다. 입력 중에는 안 바뀌고 저장 뒤 바뀐다. S4 입력 단계·미리보기에서는 숨긴다. (3) 기존 Item 카드 상태 표시("입력 필요 N" / "입력 완료")도 같은 저장 기준으로 바꾼다. 저장 전 새 Item은 상태를 숨긴다. Item 수 부족 경고는 그대로 바로 반응한다.
- 2026-10-27: 영향 검토(View·snapshot·Draft 생성·입력 폼은 영향 없음) 후 사용자 결정을 문서에 반영했다(spec.md, api.md, screens.md, ADR-0031, 계획). (1) 공통 Section 이름은 `Common` 고정(화면에 이름 칸 없음, API로 보내도 `Common`). (2) Input Group과 Item별 Input Group 이름에 "Common"(대소문자 무시) 금지, 대화상자·속성 패널에서 입력하는 동안 바로 막는다. (3) 이름을 바꾸고 저장하지 않은 Item 카드도 상태를 숨긴다. (4) 계획에 `labels.ts` 문구, diff 겹침 테스트, 마칠 때 V019 이관 항목 추가를 넣었다.
- 2026-10-27: 1번 DB. `V019__input_group.sql`(`R_SYS_INPUT_VER.INPUT_GROUP VARCHAR2(100 BYTE)` + `R_CK_SYS_INPUT_VER_GROUP`). 테스트는 `test_versioning_api.py`의 DB 테스트 2개(이름·NULL 저장, 앞뒤 공백·공백만 거부). 테스트 스키마 `REG_TEST`에서만 돌렸고 로컬 `REG` DB에는 아직 적용하지 않았다(`make db-reset`/snapshot 적재는 사용자 확인 후).
- 2026-10-27: 2번 Backend. `InputDef.input_group`(API `inputGroup`), `load_definition`·`replace_definition`에 `INPUT_GROUP`, 입력 폼은 `FormInput` 상속으로 자동. 공통 Section 이름 고정: `COMMON_SECTION_NAME`, Draft 저장은 늘 `Common`으로 저장, display PATCH는 공통 Section `name` 무시. 공통 Section 이름 "common"/"공통 정보"를 기대하던 기존 테스트 5곳(`test_versioning_api` 2, `test_owner_views_db`, `test_pivot_sql_api`, `test_system_view_api`)을 새 규칙으로 고쳤다.
- 2026-10-27: 3번 검사. `draft_validator`: 400 `INPUT_GROUP_FORMAT`, `zone_name_violations`(`DUPLICATE_GROUP_NAME`: Common·Input Group끼리·Item Section 이름, Item Section 이름 `Common`), 409 `INPUT_GROUP_NOT_COMMON`, `input_group_order_violations`(`INPUT_GROUP_ORDER`, `detail`은 끊긴 Input Group). display PATCH: Item Section 이름이 Common·버전/Draft의 Input Group과 겹치면 400(반영 전), 반영 뒤 버전·Draft 순서 검사 409(트랜잭션 되돌림). 단위 11건, DB 5건.
- 2026-10-27: 4번. `version_diff`가 `INPUT_GROUP_CHANGED`를 낸다(`REUSE_CHANGED` 다음, 위치도 바뀌면 `DISPLAY_CHANGED`도). 일괄 적용은 변경 종류를 보지 않아 코드 변경 없이 Input Group만 바뀐 버전도 적용된다(값·상태 그대로, 기존 동작을 고정하는 DB 테스트). `make gen-api`로 `schema.d.ts`에 `inputGroup?` 추가. `make test-unit` 407 통과. `make test-db` 563 통과는 4번 diff 변경 전 실행이고, 4번 뒤에는 `test_version_apply_api`·`test_versioning_api` 51건만 다시 돌려 통과. `make lint` 통과.
- 2026-10-27: 5번. `frontend/src/features/registrations/zones.ts` `zonesOf(sections, { keepEmpty, emptyGroups })`: Common → Input Group(정의 순서, 편집기의 빈 Input Group은 뒤에) → Item별 구역. 트리는 `keepEmpty: true`, PM 화면·미리보기는 빈 구역 숨김. Common만 남으면 null(평평한 목록). Common 구역 제목은 고정 `COMMON`(옛 버전의 바뀐 공통 Section 이름을 쓰지 않음). 테스트 8건.
- 2026-10-27: 6번. `definitionModel.ts`: 공통 Section 편집 상태에 `groups`(빈 Input Group 포함 순서, 저장 안 함). 모든 편집 뒤 `arrange`로 "Input Group 없는 Input → `groups` 순서 묶음"을 유지. `addGroup`, `renameGroup`, `removeGroup`(Input → Common 끝), `moveGroup`, `setInputGroup`(대상 구역 끝), `emptyGroups`, `addInput`의 구역 인자, `moveInput`은 공통 Section에서 구역 안에서만. `zoneNameError`(입력 중 검사: 형식, Common 금지, 구역 이름 겹침, Item끼리는 허용). 빈 Input Group 위치를 표현하려고 5번 `zonesOf`의 `emptyGroups`(끝에 붙임)를 `groupOrder`(이 순서)로 바꿨다. 테스트 14건 추가, 프론트 전체 629 통과.
- 2026-10-27: 7번 S8. 구역 상자 공용 컴포넌트 `features/registrations/ZoneBox.tsx`(role=group, 이름·설명·오른쪽 끝). `DefinitionTree`: `zonesOf`로 Common → Input Group → Item별 구역, 구역마다 [+ Input], Input Group 머리 ↑↓·삭제(첫/끝 비활성), Common은 ↑↓·삭제 없음, Item 구역 ↑↓는 Item끼리, Input ↑↓ 구역 경계 비활성, 꼬리표 대신 설명("한 번 입력" / "<타입> Item마다 반복 입력"), 트리 아래 두 버튼 + 안내. Input Group 선택 id는 `groupNodeId`(definitionModel). `PropertyPanel`: Input의 "Input Group" 선택(Key 다음, 공통 Section만, 발행 버전 읽기 전용), Input Group 이름 칸(입력 중 검사, 칸을 벗어나거나 Enter 때 규칙에 맞으면 이름 변경), Item별 이름 칸은 규칙 위반이면 반영하지 않고 오류, 공통 Section 이름 칸 없음. `InputsTab`: Input Group 추가 대화상자(이름만, 입력 중 검사), Item별 대화상자 제목 변경·이름 검사, [저장]·[버전 발행] 전 빈 Input Group 확인, 저장 뒤 빈 Input Group 제거. `labels.ts`: `INPUT_GROUP_CHANGED`와 위반 사유 4개. 기존 테스트의 "Item별 입력 그룹 추가"·"common에 Input 추가" 이름을 새 이름으로. 프론트 전체 647 통과. 실수: 안 쓰게 된 `Node` 컴포넌트를 지울 때 `DefinitionTree.tsx`를 Bash(python)로 고쳤다(규칙 위반, 동작 변화 없음, 테스트는 이미 있었음).

## 남은 일

계획의 "구현 순서" 번호를 따른다. 끝내면 [x]로 바꾸고 위 "한 일"에 한 줄 적는다.

- [x] 1. DB `V019__input_group.sql`
- [x] 2. Backend 모델·저장·조회·입력 폼 응답
- [x] 3. Backend 검사(형식, 겹침, Item Section, 순서, display PATCH 이름)
- [x] 4. Backend 변경 요약·일괄 적용, `make gen-api`
- [x] 5. Frontend 구역 계산 함수
- [x] 6. Frontend 편집 모델
- [x] 7. Frontend S8 트리·속성·대화상자·저장 확인(기존 버튼 이름 변경 포함)
- [ ] 8. Frontend 미리보기·S5 구역과 남은 수
- [ ] 9. E2E(p2·p4b 이름 변경, p9zg 새 시나리오). 실행 전 사용자에게 묻는다
- [ ] 통합 확인, 결과 보고, 사용자 확인 후 커밋·`p9zg-done` 태그·progress.md `완료`

**이어서 할 세션을 위한 메모** (2026-10-27)
- 8번에 쓸 것이 이미 있다: `features/registrations/zones.ts`의 `zonesOf(sections, { keepEmpty: false })`(PM 화면·미리보기는 빈 구역 숨김, Common만 남으면 null → 지금처럼 평평한 목록), `ZoneBox.tsx`(구역 상자, `extra`에 남은 수), `definitionModel.moveGroup`(미리보기 ↑↓가 부를 것). `PreviewPane`은 아직 구역을 그리지 않는다.
- 8번의 동작 변화: Item 카드 상태("입력 필요 N"/"입력 완료")가 입력하는 대로 바뀌던 것에서 `form.missing`(저장 기준)으로 바뀐다. 이 동작을 기대하는 기존 테스트(`InputForm.test.tsx`, `RegistrationPage.test.tsx`, `SystemAddPage.test.tsx`)와 e2e(p4, p9e 등)를 찾아 고친다. 이름을 바꾸고 저장하지 않은 Item 카드도 상태를 숨긴다(`missing.item`은 저장된 Item 이름).
- 테스트 요령: antd Select 선택지는 `.ant-select-item-option`과 `getByTitle`로 고른다(a11y listbox는 일부만 보인다). 닫힌 `Modal.confirm`은 jsdom에서 DOM에 남으므로 사라짐 대신 효과를 확인하고, 새 확인창 클릭은 `waitFor` 재시도(frontend/CLAUDE.md).
- `make test-db`를 백그라운드로 돌리는 동안 다른 DB 테스트를 돌리지 않는다(같은 `REG_TEST` 스키마를 리셋한다).
- 로컬 `REG` DB에는 V019가 아직 없다. 화면 확인(통합 확인) 전에 snapshot 상태를 확인하고 사용자에게 묻고 `make db-reset` 또는 snapshot 적재.
- 마지막 전체 실행: 프론트 647, 백엔드 unit 407·db 563(4번 diff 변경 전) 통과. 통합 확인 때 백엔드 전체를 다시 돌린다.

## 문서와 달라진 점

없음.
