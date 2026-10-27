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
- 2026-10-27: 8번. `InputForm`: `zonesOf(keepEmpty: false)`로 구역을 한 Card 안에 `ZoneBox`로 그린다(구역 없으면 예전 평평한 목록). 구역 머리의 남은 수는 `form.missing`을 구역별로 나눈다(공통 Section은 `inputKey`의 Input Group, Item Section은 `sectionKey`, `MIN_ITEMS`는 `minItems − 저장된 Item 수`). 필수 Input이 없고 `MIN_ITEMS`도 없는 구역은 표시 없음. Item 카드 상태도 `form.missing` 기준(`isMissing` 셈 삭제), 저장된 Item만. 비활성·S4(`registration` 없음)·미리보기는 숫자와 카드 상태를 숨긴다. Item Section 카드는 구역 안에 들어가 제목 대신 "최소 N개 · Item K개". `GroupMove`(↑↓)는 `ZoneBox.tsx`에 두고 `InputForm`(`onMoveGroup`)과 `PreviewPane`의 정적 미리보기가 같이 쓴다. `PreviewPane`: 정적 미리보기도 구역, `onEdit`(Draft만)이 있으면 ↑↓, 숨은 빈 Input Group은 건너뛰어 다음 보이는 Input Group과 자리를 바꾼다. `InputsTab`이 Draft일 때 `onEdit`을 넘긴다. 기존 테스트 수정: `InputForm.test.tsx` 픽스처에 Registration을 넣음(S5), Link 테스트에 `missing` 추가, Item Section 부제 문구, `InputsTab` 이름 변경 테스트는 미리보기에도 같은 구역이 생겨 트리 안에서 찾게 함. `RegistrationPage`·`SystemAddPage` 테스트는 고칠 것이 없었다. 실수: `InputForm.test.tsx`에 새 테스트를 Bash heredoc으로 붙였고, `InputForm.tsx`의 변수 이름 하나를 `sed`로 바꿨다(규칙 위반, 동작 변화 없음).
- 2026-10-27: 로컬 `REG` DB에 V019가 없어 S8 입력 정의가 500(`ORA-00904: "IV"."INPUT_GROUP"`)이었다. 사용자 확인 후 `docker compose run --rm db-init`(`migrate.py apply --dev`, 데이터 유지)로 V019만 적용. 로컬 버전 7개·입력 폼 14건 모두 200 확인. 회사 DB도 같은 이유로 V019를 백엔드 배포보다 먼저 적용해야 한다(아래 통합 확인 항목의 이관 메모).
- 2026-10-27: 사용자 결정으로 구역 설명 문구("한 번 입력" / "<타입> Item마다 반복 입력")를 트리·미리보기·S5에서 모두 없앴다(미리보기 Item 구역의 "Item 예시"만 남김, `ZoneBox`의 `description`은 선택). 트리 아래 버튼 안내를 "Input을 Group으로 묶어서 보여주고 싶을 때 추가하세요" / "사전 정의된 Item마다 같은 Input들을 입력받도록 할 때 추가하세요"로 바꿨다("PM 화면"이라는 말은 쓰지 않는다). spec.md·screens.md·style.md·계획 먼저 수정.
- 2026-10-27: 사용자 결정으로 화면의 "Sub Category"·"반복 기준"을 **Item Type**으로 바꿨다(이름 "Item별 Input Group"은 유지). CONTEXT.md(화면 이름 Item Type, _Avoid_에 반복 기준), screens.md(S8 대화상자·속성 패널, S11 탭), 계획 먼저. 코드: S8 Item별 Input Group 대화상자 칸과 안내("원하는 Item Type이 없으면…"), 속성 패널 칸 "Item Type"과 공통 Section 값 "없음 (Common)", S11 탭·대화상자 제목("Item Type", "Item Type 추가/수정"), `labels.ts` 위반 사유 5개, S8 PIVOT SQL·S12 안내 문구는 "Item별 Input Group". URL `?tab=subcat`, S11 [타입 추가] 버튼, 백엔드 404 메시지 4개("Sub Category 타입이 없습니다" 등)는 그대로. e2e p2·p4b의 대화상자 이름(옛 "Item별 입력 그룹 추가")과 "반복 기준"도 고쳤다(실행은 안 함).
- 2026-10-27: 사용자 결정으로 S8 미리보기 카드 제목을 "PM 화면 미리보기"에서 "미리보기"로 바꾸고(화면 문구에 "PM 화면"을 쓰지 않는다), Input Group 추가 대화상자의 안내 문구를 없앴다. screens.md·계획 먼저. e2e p4b의 미리보기 카드 찾기는 제목이 정확히 "미리보기"인 카드로.
- 2026-10-27: 9번. 사용자 확인 후 `make db-snapshot`(옛 snapshot은 git에 있음) → e2e → `make db-load-snapshot`으로 복구(System 6개 확인). 새 `e2e/p9zg/input-group.spec.ts`: v1(필수 `jira`) 등록 1건 → v2 Draft(API로 Regression에 필수 2개) → S8에서 Environment 추가와 Input "Env Path", 빈 Empty 추가, 트리 ↑로 `reg_owner`를 Regression 안에서 위로, 미리보기 ↑로 Environment를 Regression 위로, 발행 때 빈 Input Group 확인 → v2 Input 순서·Input Group을 API로 확인 → 1건 일괄 적용 → S5 구역 Common·Environment·Regression, Common ✓, Environment 표시 없음, Regression "필수 2개 남음"(입력해도 저장 전에는 그대로) → 저장하면 "입력 완료"와 ✓. 전체 e2e 80건 중 p9a 1건 실패: 앞 단계가 바꾸고 e2e를 돌리지 않은 것(P9zd에서 "미분류 System 기준" 안내가 알림 줄 범위 "· 미분류"로, P9zf에서 S6 System 필터만으로도 칸 없는 행을 숨김). p9a를 지금 규칙으로 고쳐 3건 통과.
- 2026-10-27: 통합 확인. `make lint` 통과, backend unit 441·db 564, 프론트 664, e2e 80(p9a 수정 후 p9a 재실행 통과). Playwright MCP 1440/1100/820(JIRA_DASHBOARD Draft에 저장하지 않은 Input Group): 트리·미리보기 구역에 설명 문구 없음, 버튼 안내 새 문구, Input Group 대화상자 안내 없음, Item별 대화상자 칸 "Item Type", S11 탭 "Item Type", 1100에서 미리보기가 아래로, 820에서 한 열, 콘솔 오류 없음. S5 구역은 로컬 데이터를 바꾸지 않으려고 e2e로만 확인. 입력 완료 메일 칸 순서는 코드로 확인: `ready_mail._sections`가 Section·Input을 정의 순서(SORT_ORDER)대로 쓰고, 저장 검사(INPUT_GROUP_ORDER)가 "Input Group 없는 Input → Input Group별 묶음" 순서를 지키게 하므로 S5와 같다(메일에는 구역 머리가 없다).
- 2026-10-27: 전체 프론트 실행의 간헐 실패 원인. 실패한 테스트들은 변경 전(HEAD)에도 같은 시간대였고 바꾼 컴포넌트를 쓰지 않는 파일도 있었다. (1) 첫 화면에 조회 두 번 + antd 렌더가 필요한 테스트(`HealthTab` binds, `DefaultsTab` ML2)가 단독 0.6~1초라 `findBy` 기본 1초를 부하 때 넘었다 → `src/test/setup.ts`에서 `asyncUtilTimeout` 3초. (2) 파일의 첫 테스트는 첫 렌더 준비 시간 약 1.7초를 더 떠안는다. `InputsTab`의 P9zg 묶음이 파일 맨 앞이라 가장 긴 흐름(약 3.5초)에 더해져 약 5초, 전체 실행 부하(약 3배)로 15초를 넘었다 → P9zg 묶음을 파일 끝으로 옮기고(3.5초), `testTimeout` 30초. 글자 입력을 `paste`로 바꾸는 것은 재 보니 효과가 없어 되돌렸다. 실수: 테스트 중 `git stash`가 실제로 실행되어 변경 파일 7개가 잠시 빠졌다(사용자가 본 "미리보기에서 Input이 Common에 보임"은 이 때문, `git stash pop`으로 복구 후 Playwright로 Regression 구역에 보이는 것 확인).

## 남은 일

계획의 "구현 순서" 번호를 따른다. 끝내면 [x]로 바꾸고 위 "한 일"에 한 줄 적는다.

- [x] 1. DB `V019__input_group.sql`
- [x] 2. Backend 모델·저장·조회·입력 폼 응답
- [x] 3. Backend 검사(형식, 겹침, Item Section, 순서, display PATCH 이름)
- [x] 4. Backend 변경 요약·일괄 적용, `make gen-api`
- [x] 5. Frontend 구역 계산 함수
- [x] 6. Frontend 편집 모델
- [x] 7. Frontend S8 트리·속성·대화상자·저장 확인(기존 버튼 이름 변경 포함)
- [x] 8. Frontend 미리보기·S5 구역과 남은 수 (간헐 실패 원인 수정 후 전체 664 통과, `make lint` 통과)
- [x] 9. E2E(p2·p4b 이름 변경, p9zg 새 시나리오)
- [x] 통합 확인, 결과 보고
- [x] 사용자 확인(2026-10-28) 후 커밋·`p9zg-done` 태그·progress.md `완료`

**이어서 할 세션을 위한 메모** (2026-10-27)
- 8번에 쓸 것이 이미 있다: `features/registrations/zones.ts`의 `zonesOf(sections, { keepEmpty: false })`(PM 화면·미리보기는 빈 구역 숨김, Common만 남으면 null → 지금처럼 평평한 목록), `ZoneBox.tsx`(구역 상자, `extra`에 남은 수), `definitionModel.moveGroup`(미리보기 ↑↓가 부를 것). `PreviewPane`은 아직 구역을 그리지 않는다.
- 8번의 동작 변화: Item 카드 상태("입력 필요 N"/"입력 완료")가 입력하는 대로 바뀌던 것에서 `form.missing`(저장 기준)으로 바뀐다. 이 동작을 기대하는 기존 테스트(`InputForm.test.tsx`, `RegistrationPage.test.tsx`, `SystemAddPage.test.tsx`)와 e2e(p4, p9e 등)를 찾아 고친다. 이름을 바꾸고 저장하지 않은 Item 카드도 상태를 숨긴다(`missing.item`은 저장된 Item 이름).
- 테스트 요령: antd Select 선택지는 `.ant-select-item-option`과 `getByTitle`로 고른다(a11y listbox는 일부만 보인다). 닫힌 `Modal.confirm`은 jsdom에서 DOM에 남으므로 사라짐 대신 효과를 확인하고, 새 확인창 클릭은 `waitFor` 재시도(frontend/CLAUDE.md).
- `make test-db`를 백그라운드로 돌리는 동안 다른 DB 테스트를 돌리지 않는다(같은 `REG_TEST` 스키마를 리셋한다).
- 로컬 `REG` DB에는 V019를 적용했다(2026-10-27, `apply`, 데이터 유지). e2e·`make db-reset`은 여전히 로컬 DB를 지우므로 실행 전에 묻는다.
- 마지막 전체 실행: 프론트 647, 백엔드 unit 407·db 563(4번 diff 변경 전) 통과. 통합 확인 때 백엔드 전체를 다시 돌린다.

## 문서와 달라진 점

없음.
