# P9zj. S8 입력 정의 추가 · 이동 · 삭제

**이 단계 세션의 작업 순서** ([P9zi](P9zi-s8-form-editor-layout.md)가 `완료`된 뒤 시작한다)
1. 설계 문서는 이미 고쳤다(사용자 확인 2026-10-28): [ui/screens.md](../ui/screens.md) → S8 입력 정의 편집기. 적용 원칙과 화면 용어는 [P9zi → 적용 원칙](P9zi-s8-form-editor-layout.md#적용-원칙-p9zip9zk-공통)을 따른다. **구현이 문서와 달라져야 하면 문서를 먼저 고치고 사용자에게 묻는다.**
2. 시작할 때 [progress.md](../progress.md)에서 P9zj를 `진행 중`으로 바꾸고 `progress/P9zj-s8-add-move-delete.md`를 만든다.
3. 아래 "구현 순서"를 TDD로 진행한다. 끝낸 항목은 진행 기록에 바로 적는다.
4. 통합 확인 → 결과 보고 → 사용자 확인 → 커밋, `p9zj-done` 태그, progress.md `완료`.

**목표**: 흩어진 추가 버튼을 `+ 추가` 하나로 모으고, Input과 Group의 순서를 **드래그**로 바꾸게 한다. 매 줄에 반복되던 ↑↓·삭제는 ⋯ 메뉴로 옮긴다. 드래그 없이도(키보드, 메뉴, 설정의 Input Group 선택) 같은 작업을 끝낼 수 있다.

**dnd-kit을 쓰는 이유** (사용자 결정 2026-10-28): ADMIN에게는 메뉴·키보드보다 드래그가 편하다. HTML5 기본 drag 이벤트와 달리 dnd-kit은 키보드 드래그(KeyboardSensor)와 스크린리더 안내(announcements)를 기본으로 갖추고, 놓기 전에 금지된 대상을 판단할 수 있으며, 포인터 이벤트라 포털 iframe 안에서도 브라우저 차이가 적다. 사내 registry에서 `@dnd-kit/core@6.3.1`, `@dnd-kit/sortable@10.0.0`, `@dnd-kit/utilities@3.2.2`의 조회·peerDependencies(React `>=16.8`)·`npm pack`을 사용자가 확인했다(2026-10-28). 이 세 버전으로 고정한다.

## 범위

**하나의 추가 진입점**
- 패널 머리 줄 오른쪽에 `+ 추가`(Draft 편집 모드에서만. 발행 버전·PM 미리보기에는 없음).
- 누르면 Modal "추가"에 두 선택:

  | 선택 | 설명 |
  |---|---|
  | `Input 추가` | 텍스트, 목록 선택, 조회 후 선택, 체크로 받을 정보를 만듭니다. |
  | `Group 추가` | 공통 Input을 묶거나, Item마다 같은 Input을 받습니다. |

  하나를 고르면 **같은 Modal 안에서** 그 폼으로 바뀐다(Modal을 겹치지 않음). [뒤로]로 돌아가도 입력한 내용은 지우지 않는다.
- 빈 구역에는 "아직 Input이 없습니다"와 `첫 Input 추가`를 둔다(그 구역이 위치로 정해진 Input 추가 폼을 연다). Common 설정의 [Input 추가]도 같다.
- 없애는 것: 구역마다 있던 `<구역>에 Input 추가`, 폼 아래의 `Input Group 추가`·`Item별 Input Group 추가` 버튼과 안내.

**Input 추가**

| 순서 | 칸 | 동작 |
|---|---|---|
| 1 | 라벨 | PM에게 보이는 이름. 필수 |
| 2 | 타입 | Text, Dropdown, Button, Checkbox(코드와 이름은 기존 기준 정보) |
| 3 | 추가할 위치 | Common / Input Group들 / Item별 Input Group들. Item별은 이름 옆에 "· Item마다 입력" |
| 4 | Input Key | 라벨로 자동 생성하고 고칠 수 있다(지금 `useSuggestedKey`) |

- 위치의 기본값: 고른 Input의 구역, 또는 고른 구역. 아무것도 고르지 않았으면 Common.
- 라벨·Key 오류는 칸 아래에 보이고 [추가]가 비활성이다. 한글만 입력해 Key를 만들 수 없으면 직접 입력하라고 안내한다(번역이나 무작위 Key를 만들지 않는다). 사용자가 Key를 고친 뒤에는 라벨을 바꿔도 덮어쓰지 않는다.
- [추가]하면 위치한 구역의 **끝**에 넣고, 새 Input을 골라 보이는 위치로 스크롤한다. Input Group을 고르면 공통 Section + `inputGroup`, Item별을 고르면 그 Sub Category Section에 넣는다. 정한 Section은 나중에 바뀌지 않는다.
- 필수·옵션·쿼리·기본값·연결은 대화상자에 넣지 않는다(추가 뒤 설정에서 정한다).

**Group 추가: 입력 횟수로 고르기**
- 첫 칸은 라디오 카드 두 개(Ant Design Radio + Typography, 작은 구조 예시 포함):

  | 카드 | 도메인 이름 | 예시 |
  |---|---|---|
  | `한 번 입력받기` (기본) | Input Group | Environment 안에 Workspace Path 한 칸 |
  | `Item마다 입력받기` | Item별 Input Group | CPU와 GPU 각각에 Config Path 한 칸 |

  만든 뒤 두 방식 사이를 바꾸는 기능은 없다.
- **한 번 입력받기**: 이름 하나만 받는다(Key·Item Type 없음). Input Group들의 끝에 빈 Group을 만들고, 그 Group을 골라 `첫 Input 추가`를 보인다.
- **Item마다 입력받기**: 지금 `AddGroupDialog` 규칙 그대로.
  - Item Type을 먼저 고른다(기준 정보에서 읽고 Block·Label을 하드코딩하지 않는다). 이 System이 이미 쓰는 목록형 타입은 비활성 + "이미 있음", P System에서 Revision이 필요한 타입은 비활성 + "P System에서 쓸 수 없음".
  - 목록형이면 이름과 Section Key가 타입에서 정해지고 칸이 없다. User Defined면 이름과 Section Key를 받는다(이름으로 Key 자동 생성, 고칠 수 있음, `KeyHelp`). User Defined는 여러 개 둘 수 있다.
  - Item별 Input Group들의 끝에 넣는다. 최소 Item 수는 1.
  - "원하는 Item Type이 없으면 기준 정보에서 추가하세요"와 S11 링크. 저장하지 않은 변경이 있으면 이동 전에 경고한다.
- 이름 검사: `zoneNameError`를 그대로 쓴다(앞뒤 공백, 길이, `Common` 금지, Common·Input Group·Item별 Input Group 사이 대소문자 무시 겹침). 입력하는 동안 칸 아래에 보이고 [추가]가 비활성이다.
- 지금의 `AddInputDialog`·`AddInputGroupDialog`·`AddGroupDialog`(InputsTab.tsx)는 이 Modal 하나로 합친다.

**이동 규칙**

| 대상 | 허용 | 금지 |
|---|---|---|
| Common | 없음 | 모든 위치 변경 |
| Input Group | 다른 Input Group과 순서 바꾸기 | Common 위, Item별 구역, 다른 Group 안 |
| Item별 Input Group | 다른 Item별 Input Group과 순서 바꾸기 | 공통 구역들 사이, 다른 Group 안 |
| 공통 Section Input | 구역 안 정렬, Common ↔ Input Group 사이 이동 | Item별 구역으로 |
| Item별 구역의 Input | 같은 Section 안 정렬 | 다른 Section, 공통 구역으로 |

- Group을 옮기면 안의 Input은 순서를 지킨 채 함께 간다.
- 옮긴 결과는 Draft를 "저장 안 됨"으로 만들고, 폼·Group 바로가기·PM 미리보기에 같은 순서로 보인다. 공통 Section 순서 불변식(Input Group 없는 Input 전부 → Input Group별 연속 묶음, 서버 409 `INPUT_GROUP_ORDER`)을 늘 지킨다.

**드래그** (dnd-kit)
- Input 줄 왼쪽과 Input Group·Item별 Input Group 머리 왼쪽에 핸들(`HolderOutlined`, 접근 이름 "<라벨> 옮기기"). Common 머리에는 없다. 핸들만 끌 수 있고 줄 전체를 누르면 선택이다.
- 놓는 위치: 다른 Input 위면 그 Input **앞**, 구역의 빈 곳이나 끝이면 그 구역 **끝**. Group 핸들은 같은 종류 Group 사이에만 놓인다.
- 금지된 대상 위에서는 놓을 수 없음 표시(커서와 테두리)와 이유("Item별 Input Group의 Input은 다른 구역으로 옮길 수 없습니다" 등)를 보인다. 놓아도 상태는 바뀌지 않는다(바꾼 뒤 되돌리지 않는다).
- 키보드: 핸들에 포커스 → Space로 잡기 → ↑↓로 위치 → Space로 놓기, Esc로 취소. announcements는 한국어("Jira Key를 잡았습니다", "Regression의 2번째 위치", "놓을 수 없는 위치입니다").
- 외부 정렬 라이브러리와 무관하게 이동 결과는 `definitionModel`의 순수 함수가 정한다(메뉴·키보드·드래그가 같은 함수).

**⋯ 메뉴와 키보드 보조**
- Input 줄: 고른 줄, hover, 키보드 focus에서 ⋯(`MoreOutlined`, 접근 이름 "<라벨> 더보기")가 보인다. 메뉴: 위로 / 아래로(같은 구역 안 한 칸. 구역의 첫째·마지막에서 비활성) / 삭제.
- Input Group·Item별 Input Group 머리: 고르거나 hover·focus에서 ⋯. 메뉴: 위로 / 아래로(같은 종류 안) / 삭제. Common에는 없다.
- 고른 Input에 포커스가 있을 때 Alt+↑/↓로 한 칸 옮긴다. 텍스트·SQL 입력 중에는 가로채지 않는다.
- 공통 Input을 다른 공통 구역으로 옮기는 확실한 방법은 지금처럼 설정의 `Input Group` 선택이다(대상 구역 끝으로).
- 매 줄에 늘 보이던 ↑↓·삭제 버튼은 없앤다.

**삭제**

| 대상 | 확인에 보일 것 | 확인 후 |
|---|---|---|
| Input | 라벨·Key, 후행이 연결한 Input이면 그 후행(지금 "후행이 연결한 Input입니다" 확인) | 이 Draft에서 Input을 뺀다 |
| Input Group | 이름, 안의 Input 수, "Input은 Common으로 이동합니다" | Input을 남기고 Common 끝으로 순서대로 옮긴다 |
| Item별 Input Group | 이름, 안의 Input 수, "안의 Input도 함께 삭제합니다" | Section과 안의 Input을 이 Draft에서 뺀다 |

- 위험은 색만으로 알리지 않는다(문구 + 위험 버튼). 취소하면 상태와 선택이 그대로다.
- 삭제 뒤에는 이웃 Input, 없으면 원래 구역을 고른다.
- 빈 Input Group은 편집 중에는 남는다(마지막 Input을 옮기거나 지워 빈 경우도). [저장]·[버전 발행] 때 지금의 확인 "Input이 없는 Input Group은 저장되지 않습니다: <이름들>"을 보이고, 취소하면 빈 Group과 편집 내용이 남는다. 저장이 **성공한 뒤에만** 화면에서 빈 Group을 정리한다. 빈 Item별 Input Group은 이 규칙으로 지우지 않는다(Section 저장 규칙은 지금 그대로).

**의존성**
- `frontend/`에서 `npm install @dnd-kit/core@6.3.1 @dnd-kit/sortable@10.0.0 @dnd-kit/utilities@3.2.2`(정확한 버전). `package.json`과 `package-lock.json`을 함께 커밋한다.
- 회사 빌드는 따로 할 일이 없다(사용자 확인 2026-10-28). 회사 Dockerfile은 `RUN npm config set registry`로 사내 registry를 잡고 `npm ci && npm run build`를 한다. lockfile의 `resolved`는 모두 `registry.npmjs.org`인데도 지금 빌드가 되는 것은 `npm ci`가 그 주소를 설정한 registry로 바꿔 받기 때문이다(npm `replace-registry-host` 기본값 `npmjs`). dnd-kit도 같은 주소로 기록되므로 같은 방식으로 받는다.

## 구현 순서 (TDD)

1. **편집 모델** (`definitionModel.ts` + `definitionModel.test.ts`)
   - `canMoveInput(state, uid, target)`: 허용 여부와 금지 이유. `target` = `{ zone, beforeUid? }`.
   - `moveInputTo(state, uid, target)`: 금지면 상태를 그대로 돌려준다. 공통 구역 사이면 `inputGroup`도 바꾼다.
   - `moveGroupTo(state, name, beforeName?)`, `moveSectionTo(state, uid, beforeUid?)`: 같은 종류 안에서만.
   - 지금 `moveInput`·`setInputGroup`·`moveGroup`·`moveSection`이 이 함수들을 쓰게 정리한다(동작은 그대로, 기존 테스트 통과).
   - 테스트: 표의 허용·금지 칸마다 하나 + "어떤 이동 뒤에도 공통 Section 순서 불변식이 지켜진다" 하나.
2. **추가 Modal** (`AddDialog.test.tsx` → `AddDialog.tsx`): 선택 → 폼 전환과 [뒤로] 시 입력 유지, Input 추가의 위치 기본값(고른 Input의 구역 / 고른 구역 / Common), 라디오 카드 기본값, 한 번 입력받기의 이름 검사, Item마다 입력받기의 기존 검사(이미 있음, P System, User Defined 이름·Key). 기존 `InputsTab.test.tsx`의 대화상자 테스트를 옮긴다.
3. **⋯ 메뉴, Alt+↑↓, 삭제 확인**: 경계 비활성, 구역을 넘지 않음, Input Group 삭제 문구와 Common 끝 이동, Item별 삭제 문구, 취소 시 그대로, 삭제 뒤 선택.
4. **드래그 연결** (`FormCanvas`): 컴포넌트 테스트는 KeyboardSensor로 한다(Space → ↓ → Space). 공통 Input을 Input Group으로, Item Input을 Common으로 옮기려 하면 상태가 그대로이고 이유가 보이는지.
5. `DefinitionTree.tsx`와 `DefinitionTree.test.tsx`가 더 쓰이지 않으면 지운다.
6. **e2e**: 기존 spec에서 `<구역>에 Input 추가`, `Input Group 추가`, `Item별 Input Group 추가`, `<key> 위로/아래로/삭제`를 쓰는 곳(`p2`, `p4b`, `p9zg`, `p9zi`)을 `+ 추가`와 ⋯ 메뉴로 고친다. 새 `e2e/p9zj/add-move-delete.spec.ts`(아래 시나리오, 마우스 드래그 포함).

## 통합 시나리오

**P9zj** (`e2e/p9zj/add-move-delete.spec.ts`): ADMIN이 Item별 Input Group(Block)이 있는 System의 Draft를 연다 → `+ 추가` → `Group 추가` → `한 번 입력받기` "Environment" → 새 Group이 선택되고 `첫 Input 추가` → "Owner Email", Text, 위치 Environment, Key `owner_email` → Common의 Input 하나를 마우스로 끌어 Environment의 Owner Email 앞에 놓는다 → Block 구역의 Input을 Common으로 끌면 놓을 수 없다고 나오고 그대로다 → Environment 머리를 끌어 다른 Input Group 앞에 놓는다 → `PM 미리보기`의 구역·Input 순서가 같다 → Environment를 ⋯ → 삭제하면 안의 Input이 Common 끝으로 간다 → [저장] → 다시 열어도 순서가 같다.

## 인수 기준

| ID | 작업 | 기대 결과 |
|---|---|---|
| U01 | Input이 없는 System에서 Text Input 추가 | 폼에 보이고 선택된다. 기본값·옵션 없이도 기본 설정 가능 |
| U02 | `Owner Email`을 Environment에 추가 | 자동 Key와 위치를 확인하고, Environment 끝에 들어간다 |
| U03 | 한글 라벨만 입력 | Key 직접 입력 안내. 번역·무작위 Key 없음 |
| U04 | `한 번 입력받기`로 Input Group 생성 | Key를 묻지 않고 공통 Section 안에 표시용 Group이 생긴다 |
| U05 | `Item마다 입력받기`로 목록형 Group 생성 | 이름·Section Key는 Item Type에서 정해지고 Input 정의는 한 벌 |
| U06 | User Defined Group 생성 | 이름·Section Key 입력과 검사, User Defined 여러 개 허용 |
| U07 | Common이나 다른 구역과 같은 이름 | 바로 구체적인 오류, 생성 불가. 대소문자 차이로 피할 수 없음 |
| U08 | P System에서 Revision 필요 Item Type | 비활성과 이유 |
| U09 | 이미 쓰는 목록형 Item Type 다시 추가 | 불가. User Defined에는 이 제한이 없음 |
| S01 | 구역 첫/마지막 Input의 이동 메뉴 | 경계에서 비활성, 다른 구역으로 넘어가지 않음 |
| S02 | 공통 Input을 다른 Input Group으로 | Section 유지, 대상 끝(드래그는 놓은 위치), PM 순서도 같음 |
| S03 | Item Input을 공통이나 다른 Item Section에 놓기 | 상태 변화 없이 불가 이유 |
| S04 | Group 이동 | 같은 종류끼리만. Common은 맨 위 |
| S05 | Input Group 삭제 | Input은 남고 Common 끝으로 |
| S06 | Item별 Input Group 삭제 | 함께 지워진다는 확인 뒤 제거 |
| S07 | 빈 Input Group 저장 확인에서 취소 | 빈 Group과 편집 내용이 남는다 |
| S08 | 빈 Group이 있는 채 저장 실패 | 성공 전에는 빈 Group을 화면에서 지우지 않는다 |
| S17 | 키보드로 추가·선택·이동·삭제·Modal 닫기 | 마우스 드래그 없이 끝낼 수 있고, 포커스가 돌아온다 |

## 통합 확인 (단계 완료 기준은 [implementation-plan.md](../implementation-plan.md) → 단계 완료 기준)
- `make lint`, `make test-frontend`, `make test-unit`, `make test-db`.
- 허락을 받으면 `make e2e`(p9zj와 전체 회귀).
- Playwright MCP로 1440 / 1100 / 820px: 마우스 드래그(허용·금지), 키보드 드래그, ⋯ 메뉴, 추가 Modal 전환, 삭제 확인, 820px에서 드래그와 Drawer가 겹치지 않는지, 콘솔 오류.
