# P9zzi. Dropdown 다중 선택

**목표**: Dropdown도 Button처럼 여러 값을 고를 수 있게 한다(사용자 요청, 2026-12-04). 지금은 Dropdown은 값 1개, 여러 값은 다중 선택 Button으로만 고른다. Button은 [Look up]을 눌러 대화상자에서 고르고, 그 대화상자에는 검색이 없다. 그래서 목록이 길면(예: Jira Issue Type, P9zzh) 고르기 불편하다. 다중 선택 Dropdown은 입력칸에 바로 펼쳐지고, P9zzh에서 넣은 포함 일치 검색을 그대로 쓴다.

**원칙**: 다중 선택 Dropdown은 **다중 선택 Button과 같은 규칙**을 따른다. 새 규칙을 만들지 않고, 지금 "다중 선택 Button"이라고 적힌 규칙을 "다중 선택 Input(Dropdown·Button)"으로 넓힌다. 단일 Dropdown의 동작과 저장 모양은 바뀌지 않는다.

**결정(사용자 확인 2026-12-04)**
1. **설정**: Dropdown에 `multi_yn` 속성("여러 개 선택 허용", 기본 N)을 더한다. Button과 같은 키다. 옵션 출처(직접 목록, 쿼리, API)와 관계없이 쓸 수 있다.
2. **저장**: 값 1개당 1행이다(`VALUE_SEQ`, Button과 같다). 단일 Dropdown에 값을 2개 이상 보내면 지금처럼 `MULTI_NOT_ALLOWED`다.
3. **값 순서**: Button과 같다. 직접 목록이면 옵션 순서(`SORT_ORDER`), 쿼리 옵션과 옵션 API면 고른 순서. Link·Prefill은 원본 순서 그대로.
4. **참조(바인드)**: 다중 선택 Dropdown은 `:in_*`와 `{{in.*}}`로 참조할 수 없다(422 `BIND_NOT_ALLOWED`, 지금의 다중 선택 Button과 같다). 옵션 API의 Jira 인자도 같은 규칙이라 "Jira 목록" Dropdown을 다중으로 만들면 Project 목록 Input이 참조할 수 없다. Sync Query는 다중 선택 Button처럼 참조할 수 있다(`,`로 이은 문자열).
5. **Link·Prefill 타입 호환**: Dropdown → Dropdown은 다중 선택 여부도 같아야 한다(Button과 같다). Text는 **단일** Dropdown과 단일 Button에서만 값을 받는다. 지금은 Text가 모든 Dropdown에서 받는다.
6. **기본값**: 다중 선택 Dropdown은 고정 값 여러 개, 기본값 쿼리 여러 행을 쓸 수 있다(다중 선택 Button과 같다). 단일 Dropdown은 지금처럼 1개다. 고정 값이 여러 개인데 단일이면 Draft에서 막는다(400 `MULTI_NOT_ALLOWED`, `default_value`).
7. **화면(S5·S4·S8 미리보기)**: 다중 선택 Dropdown은 여러 값을 태그로 보이는 선택 상자다(antd `Select` `mode="multiple"`). 펼친 목록에서 여러 개를 고르고, 입력한 글자로 거르는 방식은 단일 Dropdown과 같다(포함 일치, 대소문자 무시). 쿼리·API 목록을 언제 다시 받는지도 단일과 같다(P9zzh의 후보 목록 갱신 규칙).
8. **S8**: Dropdown 설정에 "여러 개 선택 허용" 스위치를 Button과 같은 자리에 둔다. 타입 설명은 다중이면 "목록에서 여러 개 선택"이다(Button은 "여러 개 선택"). 설정 요약은 Button처럼 "· 다중 선택"을 붙인다.
9. **이미 발행한 Input의 다중 선택 여부 바꾸기**: 새 버전에서 바꿀 수 있다. 단, 다른 System의 **최신 발행 버전**이 그 Input을 Link·Prefill 원본으로 쓰고 있고, 바꾸면 그 연결의 타입 호환(결정 5)이 깨지면 막는다. Draft 저장과 발행 모두 409 `RULE_VIOLATION`, 사유 `LINK_TARGET_MISMATCH`이고, 걸리는 후행 Input마다 한 건씩 `detail`에 `<후행 systemCode>.<inputKey>`를 담는다. Dropdown과 Button 모두 해당한다(Button도 지금은 막지 않아 후행 Text에 값 2개가 들어간다, 위험 참조). 후행의 Draft만 있는 연결은 보지 않는다(그 Draft는 저장할 때 `LINK_TYPE_MISMATCH`로 걸린다). 연결이 없는 Input이면 다중에서 단일로 바꿀 수 있고, 이미 저장된 여러 값은 남아 그 칸을 다시 저장할 때 `MULTI_NOT_ALLOWED`로 걸린다.

**범위 밖**
- Button 목록 대화상자의 검색(사용자 결정 2026-12-04: 필요 없음).
- 다중 값을 `:in_*`·`{{in.*}}`로 넘기는 방법(지금 다중 선택 Button도 안 된다).
- Button과 Dropdown 중 무엇을 쓸지 ADMIN에게 따로 안내하는 문구. 타입 설명으로 충분한지 화면 확인 때 본다.

**범위**
- DB: `V028`
  - `R_INPUT_TYPE_ATTR_DEF`에 `('DROPDOWN', 'multi_yn', '여러 개 선택 허용', 'YN', 'N', 'N', 3)`.
  - `DROPDOWN`의 `default_value` 행을 `MULTI_YN = 'Y'`로 바꾼다(여러 기본값 허용. 단일 Dropdown은 결정 6의 Draft 검사가 막는다).
- Backend: "다중 = Button이고 `multi_yn = Y`"로 판단하는 곳을 "Dropdown·Button이고 `multi_yn = Y`"로 바꾼다. 판단은 한 함수로 모은다.
  - `app/engine/draft_validator.py`: Link 타입 호환(491), 바인드 대상 다중 판단(561), 단일 Dropdown 기본값 여러 개 검사(새로).
  - `app/engine/link_rules.py`: `compatible()`의 Text 예외를 단일 Dropdown만으로.
  - `app/services/registrations.py`: 기본값 쿼리 결과를 다중이면 모두 쓰는 곳(234).
  - 결정 9: Draft 저장·발행 검사에 "후행 최신 발행 버전의 연결 호환" 검사를 더한다. 호환 판단은 `link_rules.compatible()` 하나를 쓴다. 이 규칙 전에 이미 선행의 최신 발행 버전과 맞지 않던 연결은 대상에서 뺀다(바꾸지 않은 Input 때문에 선행의 모든 Draft 저장이 막히지 않게. 그 후행의 Draft 저장이 `LINK_TYPE_MISMATCH`로 알린다).
  - `app/engine/value_rules.py`: 저장 값 개수 검사가 Button만 다중으로 보던 곳(구현 중 발견).
  - 이미 타입과 관계없이 `multi_yn`을 보는 곳(값 형식 검사 615, `versioning` 연결 원본, `ext`)도 같은 판단 함수(`InputDef.takes_many`)를 쓰게 하고 테스트로 확인한다.
- Frontend:
  - `InputRenderer.tsx`: 직접 목록 Dropdown과 `QueryDropdown`에 다중 모드. 직접 목록이면 옵션 순서로 저장한다.
  - `PropertyPanel.tsx`: Dropdown의 스위치, 고정 기본값을 여러 개 고르기(891, 1085).
  - `definitionModel.ts`: 다중 선택 Dropdown을 `{{in.*}}` 후보에서 뺀다(213).
  - `FormCanvas.tsx`, `settingSummary.ts`, `labels.ts`, `PreviewPane.tsx`(366): 다중 판단과 문구.
- 문서
  - spec.md: Input 타입 표, 다중 선택 값의 순서, 기본값, Link 타입 호환, Sync Query 바인드, ADMIN Query 바인드 변수, 선후행 관계의 "참조되는 Input을 바꾸면 경고"에 결정 9의 막는 경우.
  - erd.md: `multi_yn` 대상에 Dropdown.
  - api.md: "다중 선택 Button" 표현을 "다중 선택 Input"으로, `RULE_VIOLATION` 사유에 `LINK_TARGET_MISMATCH`.
  - screens.md: S8 Dropdown 설정의 스위치와 타입 설명, S5 목록 칸.
  - ADR은 만들지 않는다(기존 규칙을 Dropdown으로 넓히는 것이고, 되돌리기도 쉽다).

**완료 기준**
1. ADMIN이 Dropdown에 "여러 개 선택 허용"을 켜고 발행하면, PM은 S5에서 그 칸에 여러 값을 고르고 저장한다. 다시 열면 같은 값과 순서다. 직접 목록, 쿼리, API 세 출처 모두 된다.
2. 다중 선택 Dropdown에서도 입력한 글자로 목록이 걸러진다.
3. 직접 목록 다중 Dropdown은 고른 순서와 관계없이 옵션 순서로 저장된다. 쿼리·API는 고른 순서다.
4. 저장 재확인: 쿼리·API 다중 Dropdown은 저장한 **모든 값**이 다시 받은 목록에 있어야 한다. 하나라도 없으면 `NOT_IN_OPTIONS`.
5. 거부되는 경우
   - 단일 Dropdown에 값 2개를 저장하면 400 `MULTI_NOT_ALLOWED`.
   - 다중 선택 Dropdown을 `:in_*`(쿼리)·`{{in.*}}`(플러그인·옵션 API 인자)로 참조하는 Draft는 422 `BIND_NOT_ALLOWED`.
   - 다중 Dropdown ↔ 단일 Dropdown, 다중 Dropdown → Text 연결은 `LINK_TYPE_MISMATCH`.
   - 단일 Dropdown에 고정 기본값 2개는 400 `MULTI_NOT_ALLOWED`.
   - 다른 System의 최신 발행 버전이 Link·Prefill로 받는 Input의 다중 여부를 바꿔 호환이 깨지면 Draft 저장·발행이 409 `RULE_VIOLATION` `LINK_TARGET_MISMATCH`(Dropdown, Button 모두). 후행이 그 연결을 뺀 새 버전을 발행한 뒤이거나, 연결이 없으면 저장된다.
6. Sync Query는 다중 선택 Dropdown을 `:in_*`로 쓸 수 있고 `,`로 이은 값이 바인딩된다.
7. 다중 선택 Dropdown의 고정 기본값 여러 개, 기본값 쿼리 여러 행이 새 칸에 채워진다.
8. 다중 Dropdown → 다중 Dropdown Link·Prefill은 모든 값을 순서대로 복사한다.
9. 단일 Dropdown은 화면, 저장, 참조, 연결 모두 지금과 같다(기존 테스트가 그대로 통과).
10. 외부 조회 API(P9zzg)와 담당자 View(`V_REG_*`)는 다중 Dropdown 값을 다중 Button과 같은 모양으로 낸다(배열, 값 1개당 1행).

**통합 시나리오(E2E)**
1. ADMIN이 S8에서 직접 목록 Dropdown과 API Dropdown(P9zzh의 Jira Issue Type)에 "여러 개 선택 허용"을 켜고 발행한다.
2. PM이 S5에서 직접 목록 Dropdown에 두 값을 거꾸로 고르고, Issue Type Dropdown에서 글자를 입력해 걸러 두 개를 고른 뒤 저장한다.
3. 다시 열어 값을 확인한다. 직접 목록은 옵션 순서, Issue Type은 고른 순서다.

**테스트(Draft 검증과 저장 규칙은 먼저 쓴다)**
- unit
  - `link_rules`: 다중·단일 Dropdown 조합, Text ← 다중 Dropdown 거부.
  - `draft_validator`: 다중 Dropdown 참조 `BIND_NOT_ALLOWED`(`:in_*`, `{{in.*}}`, Jira 인자), Sync Query는 허용, 단일 Dropdown 기본값 여러 개 거부, 다중이면 허용.
- tests/db(결정 9, 먼저 쓴다): 지금 동작 확인에 쓴 순서(선행 단일 Button → 후행 Text Link, 둘 다 발행)에서 선행의 다중 변경 Draft 저장이 409 `LINK_TARGET_MISMATCH`(`detail` 후행). Dropdown → Text, Dropdown ↔ Dropdown(다중 → 단일), Prefill도. 후행이 연결을 뺀 새 버전을 발행하면 저장됨. 후행 Draft에만 있는 연결은 막지 않음.
- tests/db
  - 저장: 다중 Dropdown 직접 목록(옵션 순서), 쿼리·API(고른 순서), 단일 Dropdown 2개 거부, 재확인에서 일부 값이 목록에 없을 때.
  - 기본값: 고정 여러 개, 쿼리 여러 행.
  - Link·Prefill: 다중 Dropdown 복사.
  - Sync 바인드: 실행 때 값을 잇는 곳(`sync_rules`)은 타입을 보지 않으므로, Draft 검사(unit)로 다중 Dropdown 참조 허용만 확인한다.
  - `test_lookups_api.py`: Dropdown 속성 정의에 `multi_yn`.
  - 외부 조회 API: 다중 Dropdown 값이 배열.
- Vitest
  - `InputRenderer`: 다중 Dropdown(직접 목록, 쿼리·API) 여러 값 선택과 걸러 보기, 직접 목록 옵션 순서.
  - `PropertyPanel`: Dropdown 스위치, 다중이면 고정 기본값 여러 개.
  - `definitionModel`: 다중 Dropdown이 `{{in.*}}` 후보에서 빠짐.
  - `settingSummary`·`FormCanvas`: 다중 문구.
- E2E: 위 시나리오(`e2e/p9zzi/`).

**위험**
- **다중 → 단일 변경**: 이미 저장된 여러 값은 그대로 남는다. 그 칸은 다시 저장할 때 `MULTI_NOT_ALLOWED`로 막히고, PM이 하나만 남겨야 저장된다. 다중 선택 Button도 지금 같다. 규칙을 새로 두지 않고 S8 발행 검토에서 따로 안내하지 않는다. 필요하면 별도 단계로 다룬다.
- **선행 Input이 다중으로 바뀜(지금 동작 확인, 2026-12-04 → 결정 9로 막는다)**: 지금은 후행의 Link 타입 호환을 후행 Draft를 저장·발행할 때만 검사한다. tests/db 임시 테스트로 확인한 지금 동작은 다음과 같다(다중 선택 Button으로 확인. 다중 Dropdown도 같은 길을 탄다).
  1. 선행 Z의 단일 Button `pick`을 후행 A의 Text `t`가 Link로 받는 상태로 둘 다 발행한다.
  2. Z의 새 Draft에서 `pick`을 다중으로 바꿔 저장(200)하고 발행(200)한다. 막지 않는다.
  3. Z Registration에 `pick = [a, b]`를 저장하면 A의 Text `t`에 Link로 **값 2개**(`['a', 'b']`)가 들어간다. Text는 값 1개 칸인데 2행이 생긴다.
  4. A Registration의 다른 저장은 그대로 된다(200).
  5. A의 새 Draft를 저장하면 그때서야 409 `LINK_TYPE_MISMATCH`(`Z.pick`)로 걸린다. 그래서 A의 ADMIN은 연결을 고치기 전까지 Draft를 저장할 수 없다.
- **Text 호환 축소(결정 5)**: 지금 Text ← Dropdown 연결이 있는 후행은 모두 단일 Dropdown이 원본이므로 영향이 없다. 원본을 다중으로 바꾸는 경우만 위 위험과 같다.
- **(독립 검토) 단일 Button의 고정 기본값 여러 개**: Button의 `default_value`는 처음부터 여러 값을 받았으므로, 이미 고정 기본값이 2개 이상인 단일 Button이 있으면 그 System의 다음 Draft 저장이 400 `MULTI_NOT_ALLOWED`(`default_value`)다. 회사 DB에서 `V028` 적용 전에 조회한다(progress.md 열린 항목). 쿼리 기본값은 정의에 값이 없으므로 해당 없다.
- **(독립 검토) 후행의 옛 버전에 묶인 Registration**: 결정 9는 후행의 최신 발행 버전만 본다. 일괄 적용 전이라 옛 버전을 따르는 후행 Registration은, 그 버전의 Text ← 단일 원본 연결이 남아 있으면 원본이 다중으로 바뀐 뒤 Text 칸에 값이 여러 개 들어갈 수 있다. 스펙 범위로 받아들인다.
- **(독립 검토) 동시 발행**: 선행 Z와 후행 A를 동시에 발행하면 서로의 검사를 지나칠 수 있다(확인하지 않은 추정). 다른 System의 발행을 잠그지 않는 지금 구조의 한계로 기록만 한다.
- **(독립 검토) Scope 변경**: Scope 변경 검사는 Draft 규칙을 모두 다시 보므로, 저장해 둔 다중 변경이 후행의 나중 발행 때문에 연결을 깨게 되면 Scope 변경도 409 `LINK_TARGET_MISMATCH`로 막힌다(메시지는 Scope 변경 문구). 테스트로 고정했다.
- **성능**: 후행 정의 읽기는 Draft 저장·발행·Scope 변경에서만 한다. Draft·버전 조회의 경고와 공용 쿼리 편집 검사는 이 결과를 쓰지 않으므로 건너뛴다(독립 검토 후속).

**배포**: 백엔드·프론트를 함께 배포한 뒤 `V028`을 적용한다. `V028`이 없으면 S8에 스위치가 나오지 않을 뿐 깨지지 않는다. 순서가 거꾸로면 위험하다. 속성 정의는 DB에서 읽기 때문에, 이전 백엔드도 `V028`이 있으면 Dropdown의 `multi_yn`을 받아들인다. 그런데 참조와 연결 검사(결정 4, 5)는 하지 않는다.

**되돌리기**
- 다중 선택 Dropdown을 발행하기 전: `V028` 행을 지우고(`DROPDOWN` `default_value`는 `MULTI_YN = 'N'`으로) 코드를 되돌린다.
- 발행한 뒤: 코드를 이전 버전으로 되돌리지 않는다. 이전 코드는 다중 Dropdown 값을 한 값으로 보여 주거나 저장을 막는다. 필요하면 그 Input을 단일로 바꾼 새 버전을 발행한다.

**검증**: 위 테스트, `verify.py focused` + 관련 `tests/db`, 화면 1440 / 1100 / 820 px, 단계 완료 때 `verify.py full`과 단계 완료 기준의 E2E. 마이그레이션과 저장 규칙(registrations, draft_validator, Link 호환)을 건드리므로 `REVIEW REQUIRED` 대상이고, 독립 검토를 제안한다.

**확인할 것**
1. ~~결정 5~~: 막는다(사용자 확인 2026-12-04).
2. ~~결정 9~~: 선행 쪽에서 막는다, Button 포함(사용자 확인 2026-12-04).
3. ~~단계 이름과 범위~~: `P9zzi`, Button 검색 제외(사용자 확인 2026-12-04).
