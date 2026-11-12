# P9zx 진행 기록

계획: [plan/P9zx-s8-publish-review-and-resume.md](../plan/P9zx-s8-publish-review-and-resume.md)

## 완료

- 계획 작성·등록(2026-11-11).
- 시작(2026-11-12, 브랜치 `new_harness`. Harness 적용 결과를 `ui-renewal`과 비교하려고 이 브랜치에서 진행한다는 사용자 결정).
- 「확인할 결정」 네 가지(사용자 2026-11-12, 모두 권장안):
  1. Draft 줄의 [변경 요약]과 "변경 N건"은 검토 대화상자의 "변경 내용" 구역으로 옮긴다. "경고 N건"은 줄에 남긴다.
  2. [발행] 경로의 빈 Input Group 확인 대화상자는 검토 대화상자의 알림으로 대신한다. [Draft 저장]의 기존 확인은 그대로다.
  3. 발행 실패는 대화상자를 닫고 Draft 줄 아래 오류 목록(기존 오류 이동 재사용)에 보인다. 편집 내용은 남는다.
  4. Input이 없는 System은 따로 고르지 않고 그냥 발행할 수 있다(동작 그대로). 검토 대화상자에 "Input 없이 사용 · 사용자에게 추가 정보를 받지 않습니다."만 둔다.

- 문구 대조표 확인(사용자 2026-11-12, 아래 표 그대로).
- 설계 문서 수정(사용자 확인 2026-11-12): screens.md S7(설명, 버전 상태, 미발행 → `tab=inputs`, 빈 목록, 새 System 대화상자), S8(머리, 기본 정보·운영 탭·버전 탭 머리와 안내, 입력 정의의 Draft 줄·다음 할 일·발행 전 검토, 빈 Group 확인은 [Draft 저장]만, SQL 창 [작성 내용 적용], 미리보기 머리·안내·버튼). style.md §6에 "S8 Draft 줄 · 안내 상자 · 검토 대화상자"(다음 할 일 안내는 파랑, 주황 규칙의 예외). spec.md → 저장과 동시 편집의 버튼 이름([Draft 저장], 검토 대화상자의 [vN 발행하기])도 맞췄다. Draft 저장 시각은 API에 없어 이 화면에서 저장한 시각만 보인다(사용자 확인).
- 1번 `SystemListPage`(2026-11-12): Red 8개("+ 새 System" 버튼 없음, "미발행 · Draft" 없음, 미발행 이름 → `?tab=inputs` 아님 등) → Green 13개. Code 자동 생성 불가 이유, 비활성 이유("<빠진 칸>을/를 입력하면 저장할 수 있습니다."), Scope 카드, Code 안내는 툴팁. 공용 칸 `SystemFields.tsx`(`CodeLabel`·`ScopeCards`, 테스트 2개). 기존 테스트의 라벨·버튼 이름을 고쳤다(첫 수정은 Bash 스크립트로 했다. 규칙 위반이라 이후는 Edit로).
- 2번 `SystemEditPage` 머리: Red("미발행" 태그·"발행 v2" 없음) → Green 13개.
- 3번 `BasicTab`: Red 8개 → Green 9개. 탭 머리, 칸 문구, 저장 상태 줄, [기본 정보 저장], 오른쪽 안내(미발행이면 [입력 정의로 이동 →]). S8 테스트의 기본 정보 라벨·버튼 이름을 고쳤다. Scope는 지금처럼 화면에서 잠그지 않는다(서버가 거절, 기존 동작).
- 1~3번 확인: 관련 Vitest 37개 통과, `npm run typecheck`·`eslint src/features/systems` 통과.
- 4번 `DraftBar`: Red 6개 → Green 7개. 새 문구·버튼 순서([Draft 폐기] [Draft 저장] [발행 전 검토 →]), "vN 기준", "Draft 저장됨 · HH:mm"(이 화면에서 저장한 시각), [변경 요약]·"변경 N건" 제거(결정 1), 오류 툴팁(`title`)과 "발행하지 못했습니다", 읽기 전용 `vN · 발행됨`.
- 10번 `labels`(순서를 당겼다. 검토 대화상자가 같은 문장을 쓴다): Red 6개 → Green 10개. 대조표 B 문장, `violationFix`(문장만), `violationTitle`(툴팁), `warningLabel(w, name)`. InputsTab은 오류 문장을 보일 때 지금의 Input 이름·속성 라벨로 만든다.
- 7번 검토 대화상자: `reviewModel.ts`(`draftProblems`·`publishCounts`, 테스트 5개. Red를 따로 보지 않고 구현과 함께 썼다), `PublishReview.tsx`(Red "Failed to resolve import" → Green 5개), `page.css` `.reg-review-body`(851px 이상 2열). InputsTab 연결: [발행 전 검토 →]는 대화상자만 연다, [vN 발행하기]는 저장 → 발행, 발행 경로의 빈 Group 확인 없음(결정 2), 실패는 대화상자를 닫고 "발행하지 못했습니다"(결정 3), [수정하기 ›]·[설정 ›]는 그 Input과 구역으로, [수정]은 기본 정보 탭(`basicDirty`·`onGoBasic`을 SystemEditPage가 넘김). 발행 성공 뒤 결과 대화상자("vN를 발행했습니다")는 기존대로 둔다.
- InputsTab 테스트: 버튼·문구 이름을 고치고 검토 경로로 바꿨다. 새 통합 테스트 2개(문제 → [수정하기 ›] 이동, 빈 Group은 알림만). 테스트 환경에서 대화상자 두 개의 `aria-labelledby` id가 같아 결과 대화상자·SQL 창은 제목(`.ant-modal-title`)으로 찾는다. 48개 통과.

- 5번 다음 할 일 안내: `NextStep.tsx`(Red "Failed to resolve import" → Green 3개), InputsTab에 연결(발행 버전이 없는 System의 Draft만). 통합 테스트 2개(Input 추가 → 설정 이어하기, 발행된 System의 Draft에는 없음). 안내의 [Input 추가]와 머리 줄의 [Input 추가]가 같은 이름이라 테스트 도우미 `openInput`은 마지막 것(머리 줄)을 누른다.
- 8번 버전 탭: Red 3개 → Green 7개. 탭 머리, 발행 버전 없음 안내와 [입력 정의로 이동 →], Registration이 하나도 없을 때 문구(있지만 옛 버전 대상이 없으면 기존 문구 유지), 첫 발행 완료 상자. "직후"는 router state `firstPublished`(InputsTab `onPublished(versionNo)` → SystemEditPage가 v1이면 state를 넣어 이동). [발행한 폼 확인]은 입력 정의 탭의 발행 버전 미리보기(`previewPublished` → Editor가 미리보기 모드로). SystemEditPage 통합 테스트 1개(구현 뒤에 써서 Red는 보지 않았다).
- 11번 SQL 창: [작성 내용 적용] + "Draft 저장을 눌러야 저장됩니다"(읽기 전용 버전은 [닫기]만). 테스트 7개.
- 9번 운영 탭 안내(화면 표시만): `TabIntro.tsx`(탭 머리·회색 안내, `SavedUseTag`, 짧은 렌더 테스트 2개). 선후행·기본 적용·상태 체크·PIVOT SQL 머리와 안내, Sync는 기존 머리 아래 회색 안내, 상태 체크·Sync 사용 선택 옆 "저장된 설정 · 사용/사용 안 함".
- 확인(2026-11-12): `npm run lint` 통과(처음엔 eslint `setMode` 선언 전 사용, `set-state-in-effect`를 고침), `npm run typecheck` 통과, Vitest 전체 98개 파일 922개 통과(직접 실행 exit 0). `verify.py focused`는 두 번 모두 frontend.focused가 922개 통과인데 exit 1로 실패했다(같은 원인이었고 고쳤다: [notes.md](notes.md) 「Vitest `window is not defined`」).

## 다음에 할 일

1. 6번 미리보기: 머리·오른쪽 안내·Input 없음 문구·[시험 값 초기화]·[입력 값 확인]. [입력 값 확인] 범위는 사용자 결정 필요(아래).
2. 12번 E2E(선택자 수정 + `e2e/p9zx/` 시나리오 1–5, 8), 13번 1440·1100·820 px 시안 비교.
3. 사용자에게 물을 것:
   - [입력 값 확인]: 지금 미리보기의 칸(`InputRenderer`)은 시험 값을 각자 들고 있고, 샘플을 고르면 S5의 `InputForm`이 값을 들고 있다. 필수·형식 결과를 모으려면 값을 미리보기로 올려야 한다(S5와 같이 쓰는 컴포넌트를 건드림).
   - 발행 성공 뒤 결과 대화상자("vN를 발행했습니다")를 남길지. 검토 대화상자와 첫 발행 완료 상자가 같은 내용을 보여 겹친다.
2. E2E(12번)에서 고칠 선택자: "+ System", "이름", "Project (P)"·"Project · Revision (PR)", 기본 정보 "저장", "사용" 스위치, "담당자(Knox ID)", "설명", Draft 줄 "저장"·"버전 발행"·"변경 요약", SQL 창 "닫기".
3. 테스트 방식: 테스트는 루트 CLAUDE.md → Tests and verification by change type 표를 따른다.
   - 동작(Vitest를 같은 변경에, 가능하면 먼저): 미발행 System 이름 → `tab=inputs`, 다음 할 일 안내의 상태별 문구·버튼과 숨김, 검토 대화상자(여는 것만으로 요청 없음, 문제 목록·[수정하기] 이동, 발행 = 저장 → 발행, 실패 시 닫힘), 빈 Group 확인 대신 알림, 첫 발행 완료 상자의 표시 조건, [입력 값 확인]·[시험 값 초기화], 오류 문장 대응(`labels`), Code 칸 아래 이유와 비활성 조건.
   - 화면 표시만(새 테스트 없음, 문구가 바뀌어 깨지는 테스트만 고침): 머리·탭 설명 문장, 운영 탭 안내, 색·배치. `quick` + Playwright MCP 1440 / 1100 / 820 px.

## 문구 대조표

"시안"은 [시안](../../design-references/admin-system-creation-sample.html) 문구 그대로이고, "제안"은 시안에 없어 시안 말투에 맞춰 만든 안이다. 계획 「화면 구성」에 적힌 문구는 그대로 쓰므로 여기에는 **현재 문구가 바뀌는 곳**과 계획에 없던 문구만 적는다.

### A. 현재 → 바뀌는 문구

| 위치 | 현재 | 바뀐 뒤 | 근거 |
|---|---|---|---|
| S7 머리 버튼 | System 추가 | + 새 System | 시안 |
| S7 버전 열 | 발행 vN / (없으면) 미발행 | 발행 vN / `미발행 · Draft`(주황 태그) | 시안 |
| 새 System 대화상자 제목 | System 추가 | 새 System | 제안 |
| 새 System 확인 버튼 | 저장 | 저장하고 입력 정의로 → | 시안 |
| 새 System·기본 정보 칸 | 이름 | System 이름* (예: Regression Manager) | 시안 |
| 〃 | System Code 도움말 "담당자가 View에서 SYSTEM_CODE = '…'로 … 만든 뒤에는 바꿀 수 없습니다" | 필수 표시 + "영문 대문자로 시작 · 대문자, 숫자, 밑줄만 사용 · 30자 이내". 담당자 View 설명은 정보 아이콘 툴팁으로 남긴다 | 시안 + 제안(기존 정보 보존) |
| 〃 | (Code 자동 생성 불가 시 안내 없음) | "이름에 영문이 없어 Code를 자동으로 만들 수 없습니다. 직접 입력하세요." | 제안 |
| 〃 | Scope 도움말 "추가 단위입니다. Registration이 생기면 바꿀 수 없습니다" | 라디오 카드 두 개(계획 문구) + "Registration이 생기면 Scope를 바꿀 수 없습니다." | 시안 |
| 〃 | 설명 / 도움말 "System 추가 화면의 표에 표시됩니다" | 설명 · 선택 / placeholder "어떤 용도로 사용하는 System인지 적어 주세요." 도움말은 유지 | 시안 + 기존 |
| 〃 | 담당자(Knox ID) | 담당자 · Knox ID (도움말 "알람·상태 체크 메일을 받습니다 · 입력한 ID 그대로 저장됩니다" 유지) | 시안 |
| 〃 | System Group 오류 "System Group은 비울 수 없습니다" | "System Group을 선택하거나 새 이름을 입력하세요." | 시안 |
| 〃 | (비활성 이유 없음) | 버튼 옆 회색 한 줄: "<빠진 칸>을 입력하면 저장할 수 있습니다." | 제안 |
| 기본 정보 Code | 도움말 "담당자 View에서 쓰는 키 · 만든 뒤에는 바꿀 수 없습니다" | "System 생성 시 정한 Code · 변경할 수 없습니다" | 시안 |
| 기본 정보 사용 | 스위치 "사용" / "사용 중지하면 신규 등록만 막고 기존 등록은 유지합니다" | "System 사용" / "기본 정보 저장 후 적용됩니다. 사용 중지하면 신규 System 추가만 막고 기존 Registration은 유지됩니다." | 시안 |
| 기본 정보 저장 | 저장 / 성공 메시지 "기본 정보를 저장했습니다. Input Draft는 별도로 저장합니다." | [기본 정보 저장] + 상태 줄 "기본 정보 변경 · 저장 안 됨" / "기본 정보 저장됨". 성공 메시지는 유지 | 시안 |
| S8 머리 | 이름 · Code · Scope · "담당 … · 등록 N · 발행 vN/미발행" | 이름 · Code · Scope 태그 · 상태 태그(`미발행` 주황 / `발행 vN` 초록), 아래 "담당 … · 등록 N · <System Group>"(+ " · 아직 사용자가 사용할 수 없습니다" / " · 사용 중지") | 시안 |
| Draft 줄 | `Draft` · "발행된 vN 기준으로 편집 중"/"편집 중" · 저장 안 됨/저장됨 · 변경 N건 · 경고 N건 | `Draft` · "저장해도 사용자에게 공개되지 않습니다" · "저장하지 않은 변경"(시계) / "Draft 저장됨 · HH:mm"(체크) · 경고 N건 | 시안 + 결정 1 |
| 〃 버튼 | [저장](기본) [변경 요약] [Draft 폐기](위험) [버전 발행] | [Draft 폐기](보조) [Draft 저장] [발행 전 검토 →](기본) | 시안 |
| 〃 기존 System | "발행된 vN 기준으로 편집 중" | 태그 옆 작은 글씨 "vN 기준"으로 남긴다 | 제안(기존 정보 보존) |
| 읽기 전용 줄 | "vN · 읽기 전용" + 설명 + [편집 시작] | 회색 상자, `vN · 발행됨` 태그 + 같은 설명·버튼 | 시안 |
| 저장 실패 제목 | 저장하지 못했습니다 | 저장하지 못했습니다 (발행 실패면 "발행하지 못했습니다") | 제안 |
| SQL 창 | [닫기] | [작성 내용 적용] + "Draft 저장을 눌러야 저장됩니다" | 시안 |
| 변경 요약 창 제목 | 변경 요약 (최신 발행 버전 대비, 저장된 Draft 기준) | (창 없음) 검토 대화상자 "변경 내용" 구역 머리: "vN 대비 · 마지막 저장 기준" | 결정 1 + 제안 |
| 버전 탭 | `vN 발행됨 · 옛 버전을 따르는 등록에 적용할지 선택하세요` | 탭 머리 문장(계획) 아래 유지. "등록"은 "Registration"으로 바꾸지 않는다(이 탭의 다른 문구와 같이 둠) | 제안 |

### B. 저장·발행 거부 오류 (`labels.ts` → `violationLabel`)

모양: `<Input 이름> · <해결 문장>`. Input이 없는 오류는 `<Group 이름> · …`, 둘 다 없으면 문장만. Key·속성 이름·`detail`은 줄의 툴팁(`title`)으로 보인다. `<속성 라벨>`은 `R_INPUT_TYPE_ATTR_DEF.LABEL`(P9zw C표의 라벨). 오류 위치 이동·구역 자동 펼침은 그대로다.

| 사유 | 현재 | 해결 문장 | 근거 |
|---|---|---|---|
| `KEY_FORMAT` | Key 형식 오류 (영문 소문자로 시작, …) | Input Key는 영문 소문자로 시작하는 30자 이내의 영문 소문자·숫자·밑줄로 입력하세요. | 시안 |
| `DUPLICATE_KEY` | Key 중복 | Input Key가 다른 Input과 같습니다. | 시안 |
| `MISSING_OPTIONS` | 정적 옵션이 없음 | 선택지를 하나 이상 추가하세요. | 시안 |
| `MISSING_ATTR` (`option_source`) | 필요한 속성이 없음 (option_source) | 선택지를 직접 작성할지, 쿼리로 가져올지 고르세요. | 제안 |
| `MISSING_ATTR` (`option_query_id`) | 〃 | 선택지를 가져올 조회 쿼리를 작성하세요. | 시안 |
| `MISSING_ATTR` (플러그인 인자 `action_param.*`) | 〃 | <인자 이름>을 입력하세요. | 제안 |
| `MISSING_ATTR` (그 밖) | 〃 | <속성 라벨>을 설정하세요. | 제안 |
| `DUPLICATE_OPTION` | 옵션 값 중복 | 선택지의 저장 값이 서로 같아요. 다른 값으로 바꾸세요. | 시안 |
| `BAD_REGEX` | 정규식 오류 | 입력 검증 규칙을 올바른 정규식으로 수정하세요. | 시안 |
| `EMPTY_ATTR` | 속성 값이 비어 있음 | <속성 라벨>의 값을 채우세요. | 제안 |
| `BAD_VALUE` (`action_key`) | 속성 값 형식 오류 | 연결한 Action을 찾을 수 없습니다. Action을 다시 고르세요. | 제안 |
| `BAD_VALUE` (그 밖) | 〃 | <속성 라벨>의 값 형식을 확인하세요. | 제안 |
| `UNKNOWN_QUERY` | 없는 쿼리 | 연결한 쿼리를 찾을 수 없습니다. SQL을 다시 작성하세요. | 제안 |
| `WRONG_PURPOSE` | 용도가 다른 쿼리 | 다른 용도의 쿼리가 연결되어 있습니다. SQL을 다시 작성하세요. | 제안 |
| `OPTIONS_NOT_ALLOWED` | 정적 옵션을 쓸 수 없음 | 쿼리로 가져올 때는 직접 작성한 선택지를 둘 수 없습니다. 선택지를 지우세요. | 제안 |
| `DEFAULT_SOURCE_MISMATCH` | 기본값 출처가 옵션 출처와 맞지 않음 (…) | 선택지를 가져오는 방법이 바뀌었어요. 기본값을 다시 선택하세요. | 시안(기본값 문장) + 제안 |
| `DEFAULT_NOT_ALLOWED` | Action이 있는 Checkbox와 Link Input은 기본값을 둘 수 없음 | Action을 연결한 Checkbox와 Link로 받는 Input은 기본값을 둘 수 없습니다. 기본값을 지우세요. | 제안 |
| `UNKNOWN_ATTR` · `DUPLICATE_ATTR` · `MULTI_NOT_ALLOWED` | 이 타입에 없는 속성 / 속성 중복 / 값을 하나만 넣을 수 있는 속성 | <속성 라벨> 설정이 이 타입에 맞지 않습니다. 해당 설정을 다시 고르세요. (화면에서는 거의 나지 않는 오류) | 제안 |
| `UNKNOWN_SUBCAT` | 없는 Item Type | Item별 Input Group의 Item Type을 찾을 수 없습니다. | 제안 |
| `SUBCAT_NOT_ALLOWED` | P System에서 쓸 수 없는 Item Type | Project마다 한 번(P) System에서는 이 Item Type을 쓸 수 없습니다. | 제안 |
| `SECTION_COUNT` | Section 구성: … | Item별 Input Group은 목록형 Item Type마다 하나만 둘 수 있습니다. | 제안 |
| `TYPE_CHANGED` | 발행된 Input의 타입은 바꿀 수 없음 | 발행한 Input의 타입은 바꿀 수 없습니다. 새 Input으로 추가하세요. | 시안(발행 영향 문장) + 제안 |
| `SECTION_CHANGED` | 발행된 Input의 Section은 바꿀 수 없음 | 발행한 Input은 Item별 Input Group 밖으로 옮길 수 없습니다. | 제안 |
| `SUBCAT_CHANGED` | 발행된 Section의 Item Type은 바꿀 수 없음 | 발행한 Item별 Input Group의 Item Type은 바꿀 수 없습니다. | 제안 |
| `PRED_NOT_LISTED` | 선행 목록에 없는 System을 가리킴 | 연결한 System이 선행 목록에 없습니다. 선후행 · 연결 탭에서 선행으로 추가하세요. | 제안 |
| `SOURCE_NOT_FOUND` | 선행의 최신 발행 버전에 없는 Input | 연결한 Input이 선행 System의 최신 발행 버전에 없습니다. 연결을 다시 고르세요. | 제안 |
| `LINK_CHECKBOX` | Checkbox는 연결할 수 없음 | Checkbox는 Link·Prefill로 연결할 수 없습니다. | 제안 |
| `LINK_ITEM_TO_COMMON` | Item Section의 값은 공통 Section에 연결할 수 없음 | Item별 Input Group의 값은 Common·Input Group의 Input에 연결할 수 없습니다. | 제안 |
| `LINK_SUBCAT_MISMATCH` | Item Type이 다른 Section끼리는 연결할 수 없음 | Item Type이 다른 Item별 Input Group끼리는 연결할 수 없습니다. | 제안 |
| `LINK_TYPE_MISMATCH` | 선행 Input과 타입이 맞지 않음 | 연결한 선행 Input과 타입이 다릅니다. 같은 타입의 Input을 고르세요. | 제안 |
| `LINK_PR_TO_P` | Revision별 선행의 Input은 Project 공통 System에 연결할 수 없음 | Revision마다(PR) 받는 선행의 Input은 Project마다 한 번(P) System에 연결할 수 없습니다. | 제안 |
| `INPUT_GROUP_FORMAT` | Input Group 이름 형식 오류 (…) | Group 이름을 앞뒤 공백 없이 100바이트 이내로 입력하세요. | 시안("Group 이름을 입력하세요") + 제안 |
| `DUPLICATE_GROUP_NAME` | 다른 구역(…)과 같은 이름 | Common 이외의 중복되지 않는 이름을 사용하세요. | 시안 |
| `INPUT_GROUP_NOT_COMMON` · `INPUT_GROUP_ORDER` | Input Group은 공통 Section의 Input에만… / Input Group 순서: … | Input Group의 구성이 맞지 않습니다. 폼 구성에서 Input을 다시 옮기세요. (끌어 옮기기가 막아 화면에서는 거의 나지 않는 오류) | 제안 |
| `ITEM_GUIDE_TOO_LONG` | Item 입력 안내가 UTF-8 바이트 한도를 넘음 | Item 입력 안내를 줄이세요. | 제안 |
| `ITEM_GUIDE_NOT_ALLOWED` | Item 입력 안내는 User Defined Item별 Input Group에만… | Item 입력 안내는 User Defined Item별 Input Group에만 둘 수 있습니다. | 제안 |
| 쿼리 거부(`BIND_NOT_ALLOWED` 등, `queryRejection.ts`) | `<sectionKey> › <inputKey>: 허용되지 않는 바인드 변수: :x` | `<Input 이름> · <쿼리 라벨>: <기존 문장>`. 문장은 Sync·S9와 같이 쓰므로 바꾸지 않는다 | 제안 |
| 알 수 없는 사유 | `REASON (detail)` | 그대로(툴팁 없이) | 기존 |

- `BasicTab`의 System 저장 오류(`field: systemGroup`·`systemCode`)는 위 A표의 칸 오류 문장(시안 `basicIssues`)을 쓴다.
- Draft 경고(`warningLabel`)는 검토 대화상자의 "변경 내용"에 그대로 보인다. 앞부분 `<sectionKey> › <inputKey>:`만 `<Input 이름> ·`로 바꾼다(제안).

### C. 검토 대화상자의 클라이언트 문제 문장

계획대로 기존 클라이언트 검사(`cardSummary`·`definitionModel`)가 아는 문제만이다. 문장은 B표에서 같은 사유의 문장을 쓴다: "선택지 설정 필요" → `MISSING_OPTIONS`/`MISSING_ATTR` 문장, "설정 확인 필요"(필요한 속성 없음) → `MISSING_ATTR` 문장, 이름 비었음 → "Input 이름을 입력하세요."(시안), 중복 Key → `DUPLICATE_KEY`.

## 남은 일

- 문구 대조표 확인부터 전부.
