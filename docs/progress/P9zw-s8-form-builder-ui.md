# P9zw 진행 기록

계획: [plan/P9zw-s8-form-builder-ui.md](../plan/P9zw-s8-form-builder-ui.md)

## 완료

- 계획 작성·등록(2026-11-11).
- 시작(2026-11-12). 상태표 `진행 중`.
- 구현 시작 때 묻기로 한 것 결정(사용자 2026-11-12):
  - Group 바로가기 줄: **유지**. 패널 머리·안내 줄 아래에 둔다.
  - Group 설정: **오른쪽 패널 유지**. 문구만 시안에 맞춘다.
  - Input 추가 대화상자의 Input Key 칸: **자동으로 만들 수 없을 때만 보인다**(이름이 한글뿐일 때 등). 평소에는 숨기고 자동 생성 값을 쓴다.
  - 빈 Group 상자: 안내 아래에 "Input이 없는 Group은 저장되지 않습니다"를 작게 **붙인다**.
  - DB에서 오는 라벨(표 C): **migration으로 DB 값을 바꾼다**(V012·V014와 같은 방식). 회사 DB에는 사용자가 SQL을 직접 적용한다.
- 문구 대조표 확인(사용자 2026-11-12, 아래 표대로).
- 설계 문서 수정(사용자 확인 2026-11-12): screens.md S8 입력 정의 편집기(폼 구성 영역·추가·이동·설정 영역), style.md(주황 규칙을 "사용자가 할 일"로 넓힘, 입력 폼 시트·입력 구역에서 S8 제외, S8 폼 구성 단락 추가), spec.md Text 줄의 "입력 검증", 계획 파일(결정 반영, 0번 migration). `make lint` 통과.
- 0번 V025 `form_builder_labels`: regex·option_query_id·multi_yn 라벨, OPTION_SOURCE 이름. `test_lookups_api.py` Red("옵션 쿼리" ≠ "조회 쿼리") → Green. `db/dev/snapshot/snapshot.sql`의 같은 행도 바꿨다. 회사 DB에는 V025를 직접 적용해야 한다.

- 1·2번 Input 카드와 설정 요약(2026-11-12): `settingSummary.ts`의 `cardSummary`(Red "cardSummary is not a function" → Green). 모자람 판정은 draft_validator의 거절 규칙(필요 속성 없음, 직접 목록에 선택지 없음, 쿼리에 조회 쿼리 없음, 마지막 저장의 거절)을 옮겼다. 클라이언트에 미리 판정하던 코드가 없어서다. screens.md와 계획에도 이렇게 적었다. `FormCanvas` 카드(Red "Unable to find … Text · 직접 적는 짧은 텍스트" → Green). 입력 모양·설명·"*"·"오류" 태그를 빼고 `필수 입력`, "<타입> · <설명>", 요약, "설정하기 ›"/"설정 중"을 넣었다. InputsTab은 `typeNames`(INPUT_TYPE 코드)와 `attrDefs`를 넘긴다. page.css의 `reg-canvas-control`·`reg-canvas-checkbox`를 카드 스타일로 바꿨다. systems 폴더 Vitest 369개 통과.

- 3번 Group 상자·Common 머리·빈 자리·빈 폼(2026-11-12): FormCanvas는 S5와 함께 쓰는 `ZoneBox`·`reg-form-sheet`를 더 쓰지 않고 S8 전용 상자(`reg-canvas-box`)를 그린다(Red "Unable to find … 별도 Group에 속하지 않은 Input" → Green). Group 머리: 아이콘, 이름 + `N개`, 종류 설명, 연필 [<이름> Group 설정](고르기). 몸통 끝 [이 Group에 Input 추가](Common 제외, 읽기 전용 제외). 빈 상자 문구 세 가지와 "Input이 없는 Group은 저장되지 않습니다". 빈 폼(Red → Green): [첫 Input 추가] [Group 먼저 만들기](`onAddGroup`, InputsTab 연결은 5번). 바뀐 기존 기대값: "첫 Input 추가" → "이 Group에 Input 추가", P9zm 폼 시트 테스트 → 시트 없음, 구역 머리 "이름만" → 종류 설명. systems 폴더 Vitest 373개 통과.

- 4·5번 머리 줄과 추가 대화상자(2026-11-12): InputsTab은 antd Tabs 대신 Segmented `폼 구성`/`미리보기` + [Group 추가] [Input 추가](Draft·폼 구성 모드만), 패널 머리 "폼 구성 [N개]"와 안내, 끌기 안내(Draft), 끝 줄 [폼 끝에 Input 추가], 아래 상태 줄(`role=status` "폼 구성 상태", 모자란 수는 `cardSummary`), [미리보기로 이동]. 미리보기는 예전 탭처럼 처음 열 때 mount하고 그 뒤 `hidden`으로 남긴다. AddDialog는 `kind`로 Input/Group 대화상자를 바로 연다(선택 화면·[뒤로]·구조 예시 삭제). Input: 이름 칸 "Input 이름", 타입 라디오 카드 네 개, 위치는 구역이 둘 이상일 때만("Common · 별도 Group 없음"), Group에서 시작하면 고정 안내, Key 칸은 자동으로 못 만들 때부터 보임, [추가하고 설정하기 →]. Group: 문구 시안대로, 이름 칸 "Group 이름", [Group 만들기]. 타입 아이콘·설명은 `inputTypes.tsx`(새 파일, 테스트 먼저). AddDialog 테스트 Red(11개 실패) → Green. InputsTab의 새 테스트 5개는 구현 전에 Red를 돌려 보지 않았다(절차 누락). 기존 테스트의 선택자·문구는 새 머리 줄·대화상자에 맞췄다. frontend Vitest 872개 통과.

- 7번 설정 패널 구성(2026-11-12): `PropertyPanel` 기본은 "Input 이름"* → "설명 · Description"(placeholder·도움말) → 스위치 "필수 입력" → "Input 설정은 Draft 저장 후 발행해야 적용됩니다." Dropdown·Button은 접지 않는 "선택지 설정"(+ "이 타입에 필요한 설정", `cardSummary().needs`가 "선택지 설정 필요"면 주황 안내, 아니면 초록), Checkbox는 "체크할 때의 동작", Text는 초록 안내. 이 구역의 오류는 구역 아래 "오류 N". 옵션 출처는 Segmented(라벨 없음, 고르기 전에는 아무것도 선택 안 됨). 접힌 구역은 선행 연결 → 기본값 → 입력 검증(Text) → 위치와 Input Key 순서이고 머리에 "선택 사항"/"상세" + 요약. 위치와 Input Key: "Input 위치"("Common · 별도 Group 없음") 또는 Item별이면 "<이름> · Item별 Input Group / 생성 후에는 소속 Section을 바꿀 수 없습니다." → 타입 → Input Key. 펼침: 기본값 출처가 있으면 기본값, Text에 정규식이 있으면 입력 검증, 오류·경고 구역. area 키(rules/link/default/key)는 그대로다. Text 요약은 "없음"/"입력 검증 규칙 있음"(`settingSummary`). 아래 줄 [위로] [아래로] "같은 구역 안에서 이동"(구역 끝에서 비활성) + 휴지통(InputsTab의 삭제 확인). Group 패널: "Input Group · 한 번 입력"/"Item별 Input Group · Item마다 입력", "Group 이름", [Group 삭제]. 빈 선택은 연필 아이콘 + 새 문구. InputsTab: 설정 머리 "Input 설정" / "<이름> · 필수 입력" / 타입 Tag, `["action-plugins"]` 조회(플러그인 Action이 있을 때만)를 카드 `pluginLabel`·모자란 수 계산에 쓴다. page.css에 `reg-setting-*`. Red: PropertyPanel 새 테스트 11개("Unable to find … 바로 사용할 수 있는 Input이에요" 등), settingSummary 1개("형식 검사 없음"), InputsTab 3개("Jira Key · 필수 입력" 등) → Green. 기존 테스트의 라벨·구역 이름 기대값을 고쳤고, 새 구성과 맞지 않는 P9zk·P9zg 테스트 4개(새 Input의 값 규칙 펼침, 소속 입력칸, Input Group이 타입 바로 다음)는 새 테스트로 대신했다. frontend Vitest 880개, `make lint` 통과. Playwright MCP 1440·1100·820px 확인(콘솔 오류 없음).

- 6번 추가 뒤 이동(2026-11-12): Input을 추가하면 설정 영역(좁은 화면은 Drawer 본문)만 "선택지 설정" 구역까지 스크롤한다. `scrollIntoView`는 설정 영역이 iframe 아래로 넘칠 때 페이지까지 움직여서(1440px에서 확인) 설정 영역의 `scrollTo`로 바꿨다. 포커스는 지금처럼 카드에 둔다(screens.md는 스크롤만 적는다). 850px 이하에서는 추가 뒤 설정 Drawer를 연다. Group을 만든 뒤 Input 추가가 열리지 않는 것은 이미 그래서 기존 테스트에 기대값만 더했다. Red: "expected [ 'Run Env' ] to include '선택지 설정'", "Unable to find … Run Env 설정", 스크롤 방식 변경 뒤 "expected [] to include <section…>" → Green. frontend Vitest 882개, `make lint` 통과. Playwright MCP 1440·1100·820px 확인(콘솔 오류 없음). 1100px에서는 기존 카드 스크롤(P9zl)이 폼 아래쪽 새 카드를 보이려고 페이지를 조금 내린다(이 단계 변경과 무관).

- 8번 선택지 편집기(2026-11-12): 직접 목록은 "핸들을 끌어 표시 순서를 바꾸세요." → 머리 `표시 이름 | 저장 값`(표시 이름 칸이 앞으로) → 행(핸들 "선택지 N 이동", "선택지 N 표시 이름"·"선택지 N 저장 값", × "선택지 N 삭제") → [+ 선택지 추가]와 "위에서부터 표시됩니다" → "표시 이름은 사용자에게 보이고, 저장 값은 내부에서 사용됩니다." 비면 "아직 선택지가 없습니다. / 선택지를 추가하고 표시 이름과 저장 값을 작성하세요." "정적 옵션" 제목은 뺐다. 쿼리는 라벨 대신 "ADMIN Query로 선택 목록을 가져옵니다.", 버튼 [조회 쿼리 작성](저장된 쿼리 id 없음)/[조회 쿼리 편집](있음), 도움말 "선택지의 표시 이름과 저장 값을 반환하는 쿼리가 필요합니다.", 대화상자 제목 "<이름> · 조회 쿼리". `QueryModal`에 `buttonLabel`(기본 "SQL 편집 · 테스트")을 더했다. 기준을 저장된 id로 한 이유: 쿼리 출처를 고르면 예제 SQL이 바로 채워져 SQL 유무로는 처음부터 [편집]이 된다. Red: QueryModal 1개, PropertyPanel 2개("Unable to find … 아직 선택지가 없습니다.", "… ADMIN Query로 선택 목록을 가져옵니다.") → Green. 기존 테스트의 옵션 문구·버튼 이름을 고쳤다. frontend Vitest 885개, `make lint` 통과. Playwright MCP 1440·1100·820px 확인(콘솔 오류 없음).

- 9번 남은 문구(2026-11-12): 입력 검증은 placeholder "예: ^[A-Z][A-Z0-9_]*$", 도움말 "특정한 형식만 허용할 때 사용합니다. 비워 두어도 됩니다.", 긴 안내는 라벨 옆 정보 아이콘("입력 검증 안내")의 툴팁. 정적 목록 기본값은 빈 값 "기본값 없음", 도움말은 선택지가 없으면 "선택지를 먼저 추가하면 기본값을 고를 수 있어요.", 있으면 "사용자가 나중에 바꿀 수 있습니다. 지정하지 않아도 발행할 수 있어요." Text 고정 기본값 라벨 "처음 보여 줄 값". Checkbox Action 방식은 빈 값 "확인 여부만 받기", 도움말은 Action 없음 "외부 검증이 필요한 경우에만 Action을 연결하세요." / 플러그인 "미리보기에서는 검증하지 않습니다." 타입 변경 확인 "타입을 바꾸면 선택지·기본값 설정이 지워집니다". Input Key 안내 첫 문장 "자동으로 부여한 내부 식별자입니다. 영문 소문자로 시작하며 발행 후에는 바꿀 수 없습니다." Red: 조건에 따라 바뀌는 4가지(입력 검증 툴팁, 기본값 도움말, Text 라벨, Checkbox 도움말) → Green. 단순 문구는 기존 테스트 기대값만 고쳤다. frontend Vitest 889개, `make lint` 통과. Playwright MCP 1440·1100·820px 확인(콘솔 오류 없음).
  - screens.md의 입력 검증 툴팁과 플러그인 인자 안내에서 "PM이"를 뺐다(사용자 결정 2026-11-12). 코드는 예전부터 "PM"을 쓰지 않았다(테스트 "without saying PM").

- 10번 E2E(2026-11-12): `e2e/p9zw/form-builder.spec.ts`에 통합 시나리오 1–6을 한 흐름으로 넣었다(빈 폼 → Dropdown 추가 뒤 주황 안내까지 스크롤 → 선택지 두 개와 순서 바꾸기 → 빈 Group → 끌어 놓기와 이동 안내 → Group에서 Input 추가 → 저장된 Draft 확인). 7–9는 Vitest와 기존 p9zj·p9zi의 820px Drawer 시나리오가 다룬다. 실행 전 snapshot은 받지 않았다(P9zy 이후 E2E는 `REG_E2E`만 초기화).
  - 문구 대조표의 이동 안내 두 줄(거절 이유, "<이름> · <구역>의 N번째로 이동했어요.")이 1–9번에서 빠져 있었다. `canMoveInput`의 거절 문구를 시안대로 바꾸고, 놓은 뒤 이동 안내 줄에 결과 위치를 보인다. 끄는 동안의 "놓을 수 없는 위치입니다." 앞말은 뺐다. Red: FormCanvas 3개(`Expected "A · Empty의 1번째로 이동했어요." Received ""` 등) → Green.
  - 기존 S8 시나리오(p2, p4b, p9c, p9zg, p9zi, p9zj, p9zk, p9zl, p9zm, p9zq, p9zu, p9zv)의 선택자·문구를 새 화면에 맞췄다. 추가·Group 추가·모드 전환은 `helpers/s8.ts`(`addInput`, `fillInputDialog`, `addInputGroup`, `addItemGroup`, `showMode`)로 모았다. 없어진 화면을 보던 부분은 같은 의도로 바꿨다: p4b Key 자동 생성은 대화상자 대신 설정의 "위치와 Input Key"에서 확인, p9zl의 "무엇을 추가할까요?"·구조 예시는 머리 줄 [Group 추가]의 키보드 열기·생성 뒤 선택과 [Input 추가]의 기본 위치로, p9zm의 S8 폼 시트는 "폼 구성에는 시트가 없다"로, p9zk의 "값 규칙" 머리 요약은 카드 요약("Linux · Windows")과 선택지 설정 구역의 "오류 1"로.
  - p2·p4b 11개, 나머지 S8 13개 통과. 처음 실행한 전체 E2E는 Vitest와 동시에 돌려 느려서 중간에 멈췄고, 그때 Vitest의 InputsTab 삭제 확인 테스트 2개가 실패했다(단독 재실행 통과, 알려진 antd 대화상자 flake).

  - 전체 회귀 `make e2e`(V025 migration이 있어 돌림): 90개 중 89개 통과, p9zl 1개 실패. 820px Group 대화상자의 두 라디오 카드 위치를 열리는 확대 애니메이션 도중에 재서 3px 겹쳤다(직전 S8 실행에서는 통과). 위치가 자리 잡을 때까지 다시 재도록 바꾼 뒤 p9zl 단독 3회 연속 통과. 전체 회귀는 다시 돌리지 않았다.
  - `make lint` 통과. frontend Vitest 전체 890개 통과, 다만 두 번 모두 처리되지 않은 오류 1건(`ReferenceError: window is not defined`, react-dom scheduler, `VersionsTab.test.tsx` 실행 중)으로 `make test-frontend`가 실패했다. `VersionsTab.test.tsx` 단독 3회는 오류 없음. 열린 항목의 `PivotTab` 오류와 같은 종류다. 원인은 조사하지 않았다.

  - Vitest `window is not defined`는 열린 항목으로 둔다(사용자 결정 2026-11-12).
- 11번 시안 비교(2026-11-12): E2E 환경(`REG_E2E`)에 시안 "예시 불러오기"와 같은 System(Regression Manager, Jira Project Key · 실행 설정 Group의 실행 환경·실행 모드)을 만들어 1440·1100·820px로 시안과 나란히 찍었다. 선택지 없는 Dropdown은 Draft 저장이 거절하므로 실행 환경은 화면에서 추가한 저장 전 상태다. 콘솔 오류 없음, 가로 넘침 없음, 820px에서 설정 Drawer가 열린다.
  - 고친 것(화면 표시만, 새 테스트 없음): 바로가기 줄의 `margin-top: -20px`(P9zl에서 폼 맨 위에 붙이던 값)이 새 안내 줄과 10px 겹쳐 0으로 바꿨다. S5 입력 구역의 구역 사이 가로선·간격(`.reg-zones`)이 폼 구성에도 걸려 있어 폼 구성에서는 선을 뺐다. frontend lint, E2E p9zg·p9zi·p9zj·p9zl·p9zw 통과.
  - 시안과 다르게 남은 것: Draft 줄과 "다음 할 일" 안내(P9zx 범위), Group 바로가기 줄(사용자 결정으로 유지), 옵션 출처는 고르기 전까지 아무것도 선택되지 않아 빈 선택지 목록이 보이지 않는다(7번 구현 결정), Group 상자는 머리 배경이 있는 상자(style.md).

  - 바로가기 줄 아래 빈 이동 안내 줄 자리(22px + 여백)는 그대로 둔다. 끄는 도중 문구가 나타날 때 카드가 밀리지 않게 하는 자리다(사용자 결정 2026-11-12).
- 사용자 확인, 완료 처리(2026-11-12). 완료 기준: 빈 schema 적용은 E2E global-setup의 `REG_E2E` reset으로 V025까지 확인했다(로컬 REG는 reset하지 않음). `make lint` 통과, backend unit 576개·DB 704개 통과, frontend Vitest 890개 통과(처리되지 않은 오류 1건은 열린 항목), 전체 회귀 89/90 → p9zl 대기 조건 수정 뒤 단독 3회 통과, 마지막 CSS 수정 뒤 p9zg·p9zi·p9zj·p9zl·p9zw 통과.

## 문구 대조표

"시안"은 시안 문구 그대로이고, "제안"은 시안에 없어 시안 말투에 맞춰 만든 안이다. 사용자 확인(2026-11-12).

### A. 시안에 대응이 있는 문구

| 위치 | 현재 | 바꿀 문구 |
|---|---|---|
| InputsTab 모드 전환 | 편집 / 미리보기 (밑줄 탭) | 폼 구성 / 미리보기 (Segmented, 아이콘 + 글자) |
| InputsTab 머리 오른쪽 | Input N개 · [+ 추가] | Input N개 · [Group 추가] [+ Input 추가] |
| AddDialog 첫 화면 | 무엇을 추가할까요? / Input 추가 · Group 추가 카드 / 뒤로 · 취소 · 추가 | 없앤다 |
| AddDialog Input 제목 | Input 추가 | Input 추가 + 머리말 "사용자에게 받을 정보 한 가지를 만듭니다." |
| AddDialog 이름 | 라벨 / "라벨을 입력하세요" | Input 이름* / placeholder "예: 실행 환경, Jira Project Key" |
| AddDialog 타입 | 타입 (선택 상자) | "어떤 방식으로 받을까요?" 타입 카드 4개 |
| AddDialog 위치 | 추가할 위치 / "현재 위치: …" / " · Item마다 입력" | 구역이 둘 이상일 때만 "추가할 위치": Common · 별도 Group 없음 / Group들 / "<이름> · Item마다 입력". Group에서 시작하면 "<Group 이름> / 이 Group의 Input으로 추가합니다." |
| AddDialog 안내·버튼 | (없음) · [추가] | "추가한 뒤 오른쪽에서 이름과 필요한 값 규칙을 정할 수 있어요." · [취소] [추가하고 설정하기 →] |
| AddDialog Group 제목 | Group 추가 / 이 정보는 몇 번 입력받나요? | Input을 Group으로 묶기 + 머리말 "Group은 관련된 Input을 묶는 영역입니다. 실제로 받을 정보는 Group 안의 Input으로 만듭니다." / 어떻게 묶을까요? |
| AddDialog Group 카드 1 | 한 번 입력받기 / 한 번만 입력할 정보를 묶습니다. | 관련된 Input을 한곳에 모으기 / "Input Group · 실행 환경과 실행 모드를 '실행 설정'으로 묶습니다. 값은 한 번 입력합니다." |
| AddDialog Group 카드 2 | Item마다 입력받기 / Item별 Input Group / Item마다 같은 정보를 반복해서 받습니다. | Item마다 같은 Input 받기 / "Item별 Input Group · 사용자가 이름 붙인 각 Item에 같은 정보를 받습니다." |
| AddDialog Group 끝 | (구조 예시 그림) · [추가] | 그림 없앰 · 도움말 "Group만 먼저 만들 수 있습니다. 기존 Input은 나중에 끌어 놓으세요." · [취소] [Group 만들기] |
| FormCanvas 패널 머리 | (없음) | 폼 구성 [N개] / "Input을 선택하면 설정 패널이 열립니다. 실제 값은 '미리보기'에서 입력하세요." |
| FormCanvas 본문 위 | (없음) | "왼쪽 핸들을 끌어 순서를 바꾸거나 Group으로 옮기세요." |
| FormCanvas Common | (구역 머리 이름만) | Common + "별도 Group에 속하지 않은 Input" / 비면 "Group에 속하지 않을 Input을 여기에 놓으세요." |
| FormCanvas Input 카드 | 실제 입력칸 모양 · "목록에서 선택" · 선택/확인 | 타입 아이콘 · 이름 + `필수 입력` · "<타입> · <타입 설명>" · 설정 요약 · "설정하기 ›" / "설정 중" |
| FormCanvas 타입 설명 | (없음) | Text "직접 적는 짧은 텍스트" · Dropdown "목록에서 하나 선택" · Button "선택지를 버튼으로 표시"(다중이면 "여러 개 선택") · Checkbox "확인 여부를 체크" |
| FormCanvas Group 상자 | (구역 머리 이름만) · 아직 Input이 없습니다 · 첫 Input 추가 | "<이름> [N개]" / "Input Group · 아래 정보를 한 번 입력" / [Group 설정] / "+ 이 Group에 Input 추가" / 비면 "아직 Input이 없습니다 / 기존 Input을 여기에 끌어 놓거나, 아래에서 새로 추가하세요." + 작게 "Input이 없는 Group은 저장되지 않습니다" |
| FormCanvas Item별 상자 | (위와 같음) | "Item별 Input Group · 사용자가 이름 붙인 Item마다 입력" / 비면 "이 Group에서 Item마다 받을 Input을 새로 추가하세요." |
| FormCanvas 끝 줄 | (없음) | "실제 값은 '미리보기'에서 시험하세요." + "+ Input 추가" |
| InputsTab 아래 줄 | (없음) | "**N개 Input**에 설정이 더 필요해요. 미리보기에서도 확인할 수 있습니다." / "Input **N개**를 구성했어요. 다음은 입력 화면에서 직접 입력해 보세요." / "사용자에게 받을 정보를 하나씩 추가하세요." · [미리보기 →] |
| FormCanvas 빈 폼 | 아직 Input이 없습니다 · 첫 Input 추가 | "사용자에게 어떤 정보를 받을까요?" / "Input을 추가하거나 Group을 먼저 만들어 보세요. Input은 나중에 드래그해서 Group으로 옮길 수 있어요." / [+ 첫 Input 추가] [Group 먼저 만들기] |
| FormCanvas 이동 거절 | 놓을 수 없는 위치입니다. <이유> | Item별 Input을 밖으로: "Item별 Input은 같은 Group 안에서만 순서를 바꿀 수 있습니다." · Item별 Group으로: "Item별 Input Group에는 기존 Input을 옮길 수 없습니다. 이 Group에서 새 Input을 추가하세요." |
| FormCanvas 이동 뒤 | <이름>를 놓았습니다 (스크린 리더) | 화면 안내 "<이름> · <구역>의 N번째로 이동했어요." |
| 카드 요약 | 정적 목록 · N개 / 쿼리 사용 / 옵션 출처 미설정 / 다중·단일 선택 | 표시 이름을 ` · `로 / `조회 쿼리` + "선택지를 쿼리로 가져옴" / 주황 "선택지 설정 필요" · "설정 확인 필요" / 보라 `기본값 <이름>` |
| 카드 요약 Checkbox | Action 없음 / SQL 검증 / 플러그인 | "확인 여부만 입력" / "<Action 이름> 연결 · 미리보기에서는 검증하지 않음" |
| 카드 요약 Text | 형식 검사 사용 / 형식 검사 없음 | "입력 검증 규칙 있음" / "텍스트 직접 입력" |
| PropertyPanel 빈 상태 | 폼에서 Input이나 Group을 고르세요 | "Input을 추가하거나 선택하면 이곳에서 이름과 값 규칙을 정할 수 있어요." |
| PropertyPanel 머리 | Input 설정 (Drawer 제목은 "<이름> 설정") | Input 설정 / "<이름> · 필수 입력" / 타입 태그 |
| PropertyPanel 기본 | 라벨 · 타입 · 소속/Input Group · 설명 · 필수 | Input 이름* · 설명 · Description(placeholder·도움말 계획대로) · 필수 입력 · "Input 설정은 Draft 저장 후 발행해야 적용됩니다." |
| PropertyPanel 구역 | 값 규칙 (접힘) | Dropdown·Button "선택지 설정" + "이 타입에 필요한 설정"(접지 않음) / Checkbox "체크할 때의 동작" / Text는 초록 안내 "바로 사용할 수 있는 Input이에요 / 텍스트를 직접 받습니다. 필요하면 설명이나 기본값을 더해 주세요." |
| 선택지 안내 상자 | (없음) | 주황 "다음으로, 선택지를 정해 주세요 / 사용자가 고를 수 있는 목록이 있어야 이 Input을 사용할 수 있어요." · 초록 "선택지가 준비되었어요 / 기본값은 아래에서 선택적으로 지정할 수 있어요." |
| 선택지 편집기 | 정적 옵션 · 옵션 이름/표시 이름 · 옵션 값/값 · 옵션 추가 · 옵션 삭제 · 옵션 옮기기 | 머리 `표시 이름 \| 저장 값` · "핸들을 끌어 표시 순서를 바꾸세요." · "+ 선택지 추가" · "위에서부터 표시됩니다" · "표시 이름은 사용자에게 보이고, 저장 값은 내부에서 사용됩니다." · 선택지 N 삭제 · 선택지 N 이동 · 비면 "아직 선택지가 없습니다. / 선택지를 추가하고 표시 이름과 저장 값을 작성하세요." |
| 쿼리 출처 | (옵션 쿼리 칸 + SQL 편집 · 테스트) | "ADMIN Query로 선택 목록을 가져옵니다." [조회 쿼리 작성]/[조회 쿼리 편집] · "선택지의 표시 이름과 저장 값을 반환하는 쿼리가 필요합니다." |
| Checkbox 도움말 | (없음) | Action 없음 "외부 검증이 필요한 경우에만 Action을 연결하세요." · 플러그인 "미리보기에서는 검증하지 않습니다." |
| 접히는 구역 이름 | 선행 연결 · 기본값 · Input Key | 선행 연결 · 선택 사항 / 기본값 · 선택 사항 / 입력 검증 · 선택 사항(Text) / 위치와 Input Key · 상세 |
| 기본값 | 정적 옵션에서 선택 · 긴 도움말 | 선택 상자 "기본값 없음" · "사용자가 나중에 바꿀 수 있습니다. 지정하지 않아도 발행할 수 있어요." · 선택지가 없으면 "선택지를 먼저 추가하면 기본값을 고를 수 있어요." · Text 라벨 "처음 보여 줄 값" |
| 입력 검증 | 긴 정규식 도움말 | placeholder "예: ^[A-Z][A-Z0-9_]*$" · "특정한 형식만 허용할 때 사용합니다. 비워 두어도 됩니다." · 긴 설명은 툴팁 |
| 위치와 Input Key | Input Group 선택 "없음(Common)" · 소속 · Input Key 도움말(KeyHelp) | Input 위치 "Common · 별도 Group 없음" / Item별 "<이름> · Item별 Input Group / 생성 후에는 소속 Section을 바꿀 수 없습니다." · "자동으로 부여한 내부 식별자입니다. 영문 소문자로 시작하며 발행 후에는 바꿀 수 없습니다." |
| PropertyPanel 아래 줄 | (FormCanvas [⋯] 메뉴의 위로/아래로/삭제) | [↑] [↓] "같은 구역 안에서 이동" · 휴지통. [⋯] 메뉴는 그대로 둔다 |
| Group 설정 패널 | Input Group 이름 / Input Group 설정 / Item별 Input Group 설정 | Group 이름 / "Input Group · 한 번 입력" / "Item별 Input Group · Item마다 입력" / [Group 삭제] |

### B. 시안에 없어 맞춘 제안 (기존 기능)

| 위치 | 현재 | 제안 |
|---|---|---|
| 타입 변경 확인 | 타입을 바꾸면 값 규칙·기본값 설정이 지워집니다 | 타입을 바꾸면 선택지·기본값 설정이 지워집니다 |
| 후행 참조 | 후행이 참조합니다: <이름> | 그대로 |
| 선행 연결 구역 | 연결 원본 · 연결 안 함 · Link/Prefill 설명 | 그대로 (시안에 없음, 이 단계 범위 밖 문구) |
| Link 기본값 | Link로 값을 받으므로 기본값을 사용하지 않습니다 | 그대로 |
| Item별 Group 패널 | 최소 Item 수 · Item 명칭 · 입력 안내 · 이름 입력 예시 | 그대로 |
| 삭제 확인 | 그대로 (InputsTab 삭제 대화상자) | 그대로 |
| 저장 확인 | Input이 없는 Input Group은 저장되지 않습니다: <이름> | 그대로 |
| 키보드 이동 안내 | Space로 잡고 위아래 화살표로 옮기세요. … | 그대로 |
| Key 오류 | Key를 만들 수 없습니다. Input Key를 직접 입력하세요 | 그대로 (이때만 칸이 보인다) |
| Group 바로가기 | <이름> Input N개 | 그대로 |
| 서버 오류 문구(labels.ts) | 정적 옵션이 없음 · 옵션 값 중복 등 | 이 단계에서는 그대로 (설정 화면 밖에서도 보인다) |

### C. DB 기준 데이터에서 오는 라벨 (migration으로 바꾼다)

설정 패널 속성 칸의 라벨은 `R_INPUT_TYPE_ATTR_DEF.LABEL`에서, 출처 선택지 이름은 `R_CODE.CODE_NAME`에서 온다. 코드에 있는 문구가 아니다. 예전에도 V012·V014에서 migration으로 라벨을 바꾼 적이 있다.

| 키 | 현재 (DB) | 시안 |
|---|---|---|
| `option_source` | 옵션 출처 | (전환 버튼이라 라벨 없음) |
| `OPTION_SOURCE.STATIC` / `QUERY` | 정적 목록 / 쿼리 | 직접 목록 작성 / 쿼리로 가져오기 |
| `option_query_id` | 옵션 쿼리 | 조회 쿼리 |
| `multi_yn` | 다중 선택 | 여러 개 선택 허용 |
| `regex` | 입력값 형식 검사 | 입력 검증 · 정규식 |
| `action_type` | Action 방식 | (체크할 때의 동작 안의 칸) |

## 남은 일

- 회사 DB에는 사용자가 V025를 직접 적용한다. 로컬 DB(REG)에는 적용되어 있다(2026-11-12 확인: `make e2e*`가 띄우는 `db-init`의 `apply --dev`가 적용, 새 라벨 응답 확인).
- 다음 단계는 [P9zx](../plan/P9zx-s8-publish-review-and-resume.md).
