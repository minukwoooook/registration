# P9zi. S8 입력 정의 배치 전환

**이 단계 세션의 작업 순서** ([P9zh](P9zh-project-new-plm-name-link.md)가 `완료`된 뒤 시작한다)
1. 설계 문서는 이미 고쳤다(사용자 확인 2026-10-28): [ui/screens.md](../ui/screens.md) → S8 입력 정의·입력 정의 편집기, [ui/style.md](../ui/style.md) → 입력 구역·§7 반응형. 화면 명세는 세 단계(P9zi → [P9zj](P9zj-s8-add-move-delete.md) → [P9zk](P9zk-s8-settings-and-review.md))를 모두 마친 최종 상태다. 이 단계는 아래 "범위"만 구현한다. **구현이 문서와 달라져야 하면 문서를 먼저 고치고 사용자에게 묻는다.**
2. 아래 "구현 순서"를 TDD로 진행한다(한 항목 = 실패 테스트 → 최소 구현 → 정리). 끝낸 항목은 [progress/P9zi-s8-form-editor-layout.md](../progress/P9zi-s8-form-editor-layout.md)에 바로 적는다.
3. 통합 확인을 한다.
4. 결과를 보고하고 사용자 확인을 기다린다.
5. 확인을 받으면 커밋하고 `p9zi-done` 태그를 단 뒤, [progress.md](../progress.md)에서 P9zi를 `완료`로 바꾼다.

진행 기록: [progress/P9zi-s8-form-editor-layout.md](../progress/P9zi-s8-form-editor-layout.md)

**목표**: S8 입력 정의의 3단 편집기(`Section / Input` 트리 | `속성` | `미리보기`)를 **하나의 작업 패널(폼 편집 영역 | 설정 영역)**로 바꾸고, 미리보기를 **`편집 | PM 미리보기` 모드**로 분리한다. ADMIN이 PM이 볼 입력 폼에 가까운 모습을 보면서 Input을 고르고 설정하게 한다.

**근거** (2026-10-28, 사용자 검토): 지금은 같은 Input을 트리·속성·미리보기 세 곳에서 찾아야 하고, Input마다 ↑↓·삭제가 반복되며, Input Group과 Item별 Input Group이 같은 모양이라 "한 번 입력"과 "Item마다 입력"의 차이가 보이지 않는다. 폼 빌더 제품(Airtable Forms: 폼에서 고르면 오른쪽 속성, Fillout: 설정과 Preview 분리, Tally: 이어지는 편집면·추가 진입점 하나·블록 드래그)의 패턴을 가져오되, S8의 쿼리·Link/Prefill·Item 반복·버전 관리는 그대로 둔다.

**세 단계의 나눔** (각 단계 끝에 기존 기능이 모두 남아 있어야 한다. 기능을 뺀 채 단계를 마치지 않는다)

| 단계 | 내용 |
|---|---|
| P9zi (이 단계) | 배치 전환: 폼 편집 영역 + 설정 영역, Group 바로가기, PM 미리보기 모드, 850px 이하 Drawer |
| [P9zj](P9zj-s8-add-move-delete.md) | 추가 진입점 하나(`+ 추가`), Group 추가 라디오 카드, ⋯ 메뉴, 드래그(dnd-kit), 삭제 확인 |
| [P9zk](P9zk-s8-settings-and-review.md) | 기본 설정 + 접히는 상세 설정과 요약, SQL 편집 Modal, 오류 목록 바로가기(Draft 줄은 그대로, 2026-10-29) |

## 적용 원칙 (P9zi~P9zk 공통)

1. **기존 기능을 없애지 않는다.** 특히 Dropdown·Button의 정적 옵션과 ADMIN Query, 기본값 쿼리, Checkbox Action(SQL·플러그인), Link/Prefill, 발행 버전 표시 정보 편집.
2. **배치와 기능이 보이는 시점만 바꾼다.** 도메인 모델, 권한, 저장·조회·검증 규칙, API, DB는 바꾸지 않는다. 백엔드 변경은 없다.
3. **기존 디자인을 쓴다.** 글꼴·색·크기는 `frontend/src/app/theme.ts`(`C`, `STATE`, `FONT`, `MONO`)와 `page.css`, 컴포넌트는 Ant Design(Tabs, Modal, Drawer, Collapse, Button, Input, Select, Switch)과 `@ant-design/icons` outline. 새 색·폰트·UI 라이브러리·전역 theme 변경은 없다(P9zj의 dnd-kit은 동작만 맡는 라이브러리라 예외).
4. **편집과 PM 값 입력을 나눈다.** 편집 모드에서 폼을 누르면 정의를 고르고, PM 미리보기에서 누르면 테스트 값을 넣는다. 편집 모드의 입력 모양에 값이 들어가 Registration 값이나 기본값이 바뀌는 일은 없다.
5. **필요한 기능은 찾을 수 있어야 한다.** 접힌 설정에는 현재 설정 요약을 보이고, 오류·경고는 접힘과 상관없이 드러낸다(P9zk).
6. **저장은 명시적이다.** 자동 저장이나 localStorage 저장은 없다.
7. **정의 상태는 하나다.** 편집 상태는 지금처럼 `EditorState`(`definitionModel.ts`) 하나이고 폼 편집 영역과 설정 영역이 같은 상태를 본다. 선택은 `uid`(Input Group은 `groupNodeId(name)`)로 한다. 라벨·Key·배열 index로 선택을 추적하지 않는다. 선택·모드·펼침·Modal 열림·테스트 결과 같은 UI 상태는 Draft 요청에 넣지 않는다.

## 화면 용어

| 화면 용어 | ADMIN이 이해할 설명 | 구현 의미 |
|---|---|---|
| Input | 받을 정보 한 가지 | 타입, Key, 라벨, 설명, 필수, 속성, 소속 Section |
| Common | 이름 붙은 Input Group에 속하지 않은 공통 Input | 공통 Section에서 `inputGroup`이 없는 Input |
| Input Group | 관련된 Input을 묶어 보여 주고, 값은 **한 번** 입력 | 공통 Section 안의 표시용 묶음. Section을 만들지 않는다 |
| Item별 Input Group | 같은 Input들을 **Item마다** 반복 입력 | Sub Category Section |
| Item Type | Item을 가져오거나 만드는 방식 | 목록형 타입 또는 User Defined(기준 정보) |
| Item | 반복 입력하는 개별 대상 | Block·Label 목록에서 고르거나 User Defined에서 이름을 정한다 |

예: `Environment` Input Group에 Workspace Path를 넣으면 한 번 입력한다. `Block` Item별 Input Group에 Config Path를 넣으면 CPU, GPU처럼 고른 Item마다 입력한다. 두 Group을 같은 종류의 폴더로 다루지 않는다. Input Group을 만들어도 Section은 생기지 않고, 공통 구역 사이를 옮겨도 Input의 Section은 바뀌지 않는다. 중첩 Group이나 중첩 Item Type은 없다.

## 범위

**배치**

```text
입력 정의                         Draft 줄(이 단계에서는 지금 버튼 그대로)
Draft / 발행 버전 vN              ← 둘 다 있을 때만(지금과 같음)

┌──────────────────────────────────────────────────────────────┐
│ 편집 | PM 미리보기                                   Input N개 │
├────────────────────────────────────────┬─────────────────────┤
│ Common  Regression  Environment  Block │ Input 설정          │
│                                        │ Jira Project Key    │
│ Common · 한 번 입력                    │ (지금 PropertyPanel)│
│   Project URL            [입력 모양]   │                     │
│ Regression · 한 번 입력                │                     │
│   Jira Project Key *     [입력 모양]   │                     │
│ Block · Item마다 입력 · Block          │                     │
│   Config Path *          [입력 모양]   │                     │
└────────────────────────────────────────┴─────────────────────┘
```

- S8 제목, 메타, 탭 순서, Draft 줄, Draft / 발행 버전 `Segmented`는 그대로 둔다. 입력 정의 아래에 새 메뉴나 브레드크럼을 만들지 않는다.
- 작업 영역은 흰 패널 하나(style.md → 패널·탭)이고, 폼 편집 영역과 설정 영역을 1px 세로선으로 나눈다. 상시 트리와 세 번째 미리보기 열은 없앤다.
- 패널 머리 줄: 밑줄 `Tabs`(`편집` / `PM 미리보기`, 기본 `편집`)와 오른쪽 보조 정보 "Input N개"(11px).

**폼 편집 영역** (새 `FormCanvas`, `DefinitionTree`의 자리)
- 구역 순서: Common → Input Group들 → Item별 Input Group들. 구역 계산은 `zonesOf(…, keepEmpty: true)`(`features/registrations/zones.ts`)를 그대로 쓴다.
- Input Group도 Item별 Input Group도 없으면 구역 머리 없이 Input 목록만 보인다(단순한 System에 구조를 보이지 않는 지금 동작).
- Group이 하나라도 있으면 Common은 비어 있어도 편집 모드에서 보인다. 맨 위 고정이고 이름 변경·이동·삭제가 없다.
- 구역 머리: 이름(13px 600) + 작은 보조 글자(11px 회색). Common·Input Group은 `한 번 입력`, Item별 Input Group은 `Item마다 입력 · <Item Type 이름>`. 이 보조 글자는 편집 모드에만 있고 PM 화면(S5)과 PM 미리보기에는 넣지 않는다.
- Item별 Input Group에는 Input 정의를 **한 벌만** 보인다(CPU·GPU처럼 복제하지 않는다).
- Input 줄(`data-node`는 Input 줄에 유지):
  1. 라벨 + 필수 표시(PM 화면과 같은 모양). 오른쪽에 타입을 작은 보조 글자로(강한 색 배지 없음).
  2. 입력 모양: Text는 입력창, Dropdown은 선택창, Button은 조회·선택 버튼, Checkbox는 체크 모양. 고르는 대상일 뿐이라 값을 넣을 수 없다(`InputRenderer`를 쓰면 `inert`/비활성으로 감싼다).
  3. 설명이 있으면 그 아래 작은 글자.
  4. Link가 설정된 Input은 기존 값 출처 배지(style.md → 상태 표시)로 표시한다.
  - Input Key는 줄에 보이지 않는다(설정 영역에서 본다). 오류가 있는 Input은 지금처럼 `오류` 태그를 붙인다.
  - 고른 Input은 옅은 파랑 배경 + primary 테두리로 강조하고 `aria-pressed`를 단다.
  - 선택 대상(버튼)과 ↑↓·삭제 버튼을 중첩하지 않는다. 포커스와 이벤트 영역을 나눈다.
- **이 단계의 이동·삭제·추가는 지금 그대로 둔다**: Input 줄의 `<key> 위로/아래로/삭제`, 구역 머리의 `<구역> 위로/아래로/삭제`, `<구역>에 Input 추가`, 아래쪽 `Input Group 추가`·`Item별 Input Group 추가` 버튼과 안내. 이름도 바꾸지 않는다. P9zj에서 `+ 추가`·⋯ 메뉴·드래그로 바꾼다.
- 지금 PM 미리보기에 있던 Input Group ↑↓는 편집 모드의 Input Group 구역 머리 ↑↓가 맡는다(이미 트리에 있는 같은 동작). 미리보기에서는 없앤다.

**Group 바로가기**
- 폼 편집 영역 위 한 줄(머리 배경). 구역마다 버튼 하나("이름 Input 수"). 누르면 그 구역으로 스크롤하고 그 구역을 고른다. 고른 구역의 버튼은 선택 모양.
- 긴 폼에서 위치를 찾는 용도이고 필터가 아니다. 많으면 그 줄 안에서 가로 스크롤한다(페이지 가로 스크롤 없음).
- 구역 머리가 없는 System(Group 없음)에서는 숨긴다.

**선택**
- 처음 열면 표시 순서상 첫 Input을 고른다(설정만 보이고 Modal·Drawer는 열지 않는다). Input이 없으면 아무것도 고르지 않고 폼 편집 영역에 "아직 Input이 없습니다"와 [Input 추가]를 보인다. Input 없이 발행할 수 있는 지금 규칙은 그대로다.
- Input을 누르면 그 Input의 설정이, 구역 머리를 누르면 그 구역의 설정이 보인다.
  - Common: "Input Group이 없는 공통 Input입니다" 안내와 [Input 추가](누르면 Common에 Input 추가 대화상자). 이름 칸 없음.
  - Input Group: 지금 `GroupPanel`(이름).
  - Item별 Input Group: 지금 `SectionPanel`(Section Key, 이름, Item Type 읽기 전용, 최소 Item 수).
- 라벨·이름을 고쳐도 선택이 풀리지 않는다(uid 기준).

**설정 영역**
- 지금 `PropertyPanel`을 그대로 쓴다(속성 순서·QueryEditor 인라인·LinkField·PluginFields 그대로. 접기와 SQL Modal은 P9zk).
- 머리: `Input 설정` / `Input Group 설정` / `Item별 Input Group 설정`(작은 라벨) + 고른 대상의 이름.
- 아무것도 고르지 않았을 때 안내 "왼쪽에서 Section이나 Input을 고르세요"를 "폼에서 Input이나 Group을 고르세요"로 바꾼다.

**PM 미리보기 모드**
- 지금 `PreviewPane`(샘플 Project·Revision 선택, 정적 미리보기, 샘플을 고르면 쿼리 테스트 API로 옵션·Item 후보 실행)을 그대로 쓰고 패널 전체 폭으로 보인다. 설정 영역·Group 바로가기·추가·↑↓·삭제는 숨긴다.
- 저장 전 Draft를 포함한 지금 편집 상태로 그린다(미리보기를 보려고 저장할 필요 없음). 구역은 S5와 같고 빈 구역은 숨긴다.
- 미리보기 값·샘플 Project는 모드를 바꿔도 남는다(PreviewPane을 숨기기만 하고 unmount하지 않거나 상태를 위로 올린다). 미리보기 값은 Registration에 저장되지 않고 QueryEditor 테스트 바인드와도 별개다.
- 편집으로 돌아오면 이전 선택과 폼 스크롤 위치를 복원한다. 모드 전환은 이탈이 아니다(이탈 경고 없음).
- 미리보기가 실제 PM 실행을 다 대신하지 않는다. 플러그인 Action은 실행하지 않고(지금처럼 OK), 서버의 초기값 계산·Link 동기화를 흉내 내지 않는다.

**반응형** (style.md §7)

| iframe 안 폭 | 편집 모드 | 설정 |
|---|---|---|
| 1200px 이상 | 폼 + 오른쪽 설정 2열 | 약 360px, 나머지는 폼 |
| 851~1199px | 폼 + 오른쪽 설정 2열 | 약 320px |
| 850px 이하(820 확인) | 폼 전체 폭 | Input·Group을 고르면 오른쪽 `Drawer`(상세 Drawer 410px, 뷰포트를 넘지 않음) |

- 850px 이하에서 처음 열 때는 Drawer를 자동으로 열지 않는다. 닫아도 고른 대상은 폼에서 강조된 채 남고, 다시 누르면 연다.
- 폭이 바뀌어 패널과 Drawer가 바뀌어도 선택과 편집값을 잃지 않는다(설정은 같은 `EditorState`를 본다).
- 넓은 화면의 설정 영역은 `position: sticky`일 수 있다. 화면 높이에 맞춘 고정 높이로 폼 아래쪽·오류·버튼을 가리지 않는다.
- PM 미리보기는 모든 폭에서 설정 없이 넓게.
- 확인 폭은 1440 / 1100 / 820px. 페이지 가로 넘침 없음. 긴 라벨·Key는 줄바꿈하거나 `…`로 줄이고 전체 이름을 `title`로 볼 수 있다. 버튼 글자가 세로로 쪼개지지 않는다.

**접근성**
- Input·구역 선택 대상, Group 바로가기, 모드 Tabs는 키보드로 쓸 수 있다. 선택은 `aria-pressed`, 모드는 Tabs의 `aria-selected`.
- Drawer는 접근 가능한 제목("<이름> 설정"), 포커스 가둠, Escape 종료, 닫으면 고른 Input으로 포커스를 돌린다.

## 구현 순서 (TDD)

각 항목은 실패 테스트를 먼저 쓰고 실패 이유를 확인한 뒤 구현한다. 코드 파일은 Edit/Write로만 고친다(`scripts/tdd-guard.sh`). 대화상자 클릭은 frontend/CLAUDE.md의 waitFor 재시도 패턴을 쓴다.

1. **`FormCanvas`** (`features/systems/FormCanvas.test.tsx` → `FormCanvas.tsx`): 구역 없음이면 평평한 목록, 구역 머리 보조 글자(`한 번 입력` / `Item마다 입력 · Block`), 빈 Common이 보임, Item별 구역의 Input 한 벌, 타입별 입력 모양(값을 넣을 수 없음), Key가 보이지 않음, 누르면 `onSelect(uid)`·구역 머리면 `onSelect(groupNodeId|sectionUid)`, 고른 Input `aria-pressed`, 기존 버튼 이름(`<key> 위로`, `<구역>에 Input 추가` 등)이 그대로 동작. `DefinitionTree.test.tsx`의 동작 테스트를 옮겨 온다.
2. **Group 바로가기**: 구역이 있을 때만 보임, 누르면 `scrollIntoView` + 선택(jsdom은 `scrollIntoView` mock).
3. **`InputsTab` 배치**: 2영역 + `Tabs`. 처음 열면 첫 Input 선택, Input이 없으면 빈 안내. 설정 머리(`Input 설정` + 이름). `InputsTab.test.tsx`의 카드 제목 순서 테스트(`Section / Input` → `속성` → `미리보기`)와 `card(title)`로 트리·미리보기를 함께 찾는 테스트("moves an Input Group from the preview, and the tree follows")는 새 구조로 고친다. 라벨 칸 조회(`getByLabelText("라벨")` 등)는 설정 영역 안으로 범위를 좁힌다.
4. **PM 미리보기 모드**: 탭을 바꾸면 설정·추가·↑↓가 사라지고 PreviewPane이 보임, 저장 전 라벨 변경이 미리보기에 보임, 미리보기 값·샘플이 탭 전환 뒤에도 남음, 돌아오면 선택이 그대로. `PreviewPane`/`ZoneBox`의 `GroupMove`를 미리보기에서 없앤다(`PreviewPane.test.tsx`의 ↑↓ 테스트는 "미리보기에는 ↑↓ 없음"으로 바꾸고, 같은 이동은 FormCanvas 테스트가 맡는다). `InputForm`의 `onMoveGroup` prop이 더 쓰이지 않으면 없앤다.
5. **850px 이하 Drawer**: 폭 판단 훅(`matchMedia("(max-width: 850px)")`, 테스트는 훅을 mock). 고르면 Drawer가 열리고, 처음 열 때는 열리지 않고, 닫아도 선택이 남는다.
6. **CSS**: `styles/page.css`의 `.reg-def-editor` 3열 그리드와 1199px·850px 규칙을 새 2열(`minmax(0,1fr) 360px` / 1199px 이하 `320px` / 850px 이하 1열)로 바꾼다. 새 색은 만들지 않는다.
7. **e2e**: `e2e/p2/system-definition.spec.ts`, `e2e/p4b/input-definition.spec.ts`, `e2e/p9zg/input-group.spec.ts`에서 `.ant-card-head-title`("Section / Input", "미리보기")로 카드를 찾는 곳과 미리보기 ↑↓를 새 구조(편집 영역, `PM 미리보기` 탭)로 고친다. 새 `e2e/p9zi/form-editor.spec.ts`(아래 시나리오).

## 통합 시나리오

**P9zi** (`e2e/p9zi/form-editor.spec.ts`): ADMIN이 Input Group 하나와 Item별 Input Group 하나가 있는 System의 Draft를 연다 → 첫 Input이 선택되어 설정이 보인다 → Group 바로가기로 Item별 구역을 누르면 그 구역 설정이 보인다 → 다른 Input을 골라 라벨을 고친다 → `PM 미리보기`로 바꾸면 고친 라벨이 보이고 설정 영역이 없다 → `편집`으로 돌아오면 같은 Input이 선택되어 있다 → [저장] → 다시 열어도 라벨이 남아 있다. 820px에서는 Input을 누르면 설정 Drawer가 열리고 Escape로 닫힌다.

## 인수 기준

| ID | 작업 | 기대 결과 |
|---|---|---|
| S13 | 편집 ↔ PM 미리보기 전환 | 선택과 미저장 정의가 남는다. 미리보기는 실제 Registration을 바꾸지 않는다 |
| S16 | 1440 / 1100 / 820px, 긴 이름 | 페이지 가로 넘침 없음. 버튼·내용 접근 가능. 820px은 Drawer |
| L01 | Group이 없는 System | 구역 머리·바로가기 없이 Input 목록(지금과 같음) |
| L02 | 처음 열기 | 첫 Input 선택. Input이 없으면 빈 안내와 [Input 추가] |
| L03 | 이 단계 끝의 기능 | 추가·↑↓·삭제·Input Group 선택 이동·쿼리 테스트·Link·기본값·발행·폐기·표시 정보 저장이 모두 동작한다 |

## 통합 확인 (단계 완료 기준은 [implementation-plan.md](../implementation-plan.md) → 단계 완료 기준)
- `make lint`, `make test-frontend`. 백엔드는 바뀌지 않지만 `make test-unit`, `make test-db`도 돌린다.
- 허락을 받으면 `make e2e`(p2, p4b, p9zg, p9zi와 전체 회귀). e2e는 로컬 DB를 초기화하므로 실행 전에 snapshot을 확인하고 묻는다.
- Playwright MCP로 1440 / 1100 / 820px: 구역 머리 보조 글자, 바로가기 스크롤, 선택 강조, PM 미리보기 전환과 복원, 820px Drawer, 긴 라벨, 콘솔 오류.
