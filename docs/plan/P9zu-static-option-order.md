# P9zu. 정적 옵션 순서 · 고정 기본값 선택

**진행 순서**: [P9zt](P9zt-query-editor-tab-and-sync-panel.md) 다음, P10 앞에 진행한다.

진행 기록: [progress/P9zu-static-option-order.md](../progress/P9zu-static-option-order.md)

**목표**: 정적 목록 다중 선택 Button 값을 고른 순서가 아닌 옵션 순서로 저장하고, ADMIN이 정적 옵션 순서를 바꾸며, 고정 기본값을 정적 옵션에서 고르게 한다(사용자 요청·결정 2026-11-11).

## 범위

**저장 순서** ([spec.md](../spec.md) → 1. 시스템 관리 (ADMIN) 페이지 → 다중 선택 값의 순서)
- 서버: 정적 목록 Button 값은 저장할 때(사용자 입력, 값 불러오기) 옵션 순서로 정렬한다. 정적 고정 기본값도 옵션 순서로 채운다.
- 입력 폼: 고르는 즉시 옵션 순서로 보인다.
- 쿼리 옵션 Button, Link·Prefill은 바꾸지 않는다. 이미 저장된 값은 마이그레이션하지 않는다(다시 저장할 때 바뀜).

**정적 옵션 편집** (S8 값 규칙, [screens.md](../ui/screens.md))
- 행마다 끌기 핸들(`@dnd-kit/sortable`, 키보드 이동 포함)로 순서를 바꾼다.
- [빼기] 버튼 대신 × 아이콘(접근 이름 "옵션 삭제").

**고정 기본값** (S8 기본값)
- 정적 목록 Dropdown·Button이면 옵션을 후보로 보여 주는 선택 상자(다중 Button은 여러 개, 직접 입력 없음). 값은 옵션 순서.
- 옵션을 빼거나 옵션 값을 고치면 목록에 없게 된 기본값을 함께 뺀다.

**기본값 출처는 옵션 출처를 따른다** ([spec.md](../spec.md) → 값의 출처와 기본값, 사용자 결정 2026-11-11)
- 정적 목록이면 없음 / 정적 목록(고정 값의 화면 이름), 쿼리면 없음 / 쿼리만 고른다. 저장 값(`default_source`)은 그대로라 마이그레이션이 없다.
- 옵션 출처를 바꿔 지금 기본값 출처를 못 쓰게 되면 "없음"으로 되돌린다. 안내 문구와 기본값 요약도 옵션 출처를 따른다.
- 서버 Draft 검증: 맞지 않는 조합은 `DEFAULT_SOURCE_MISMATCH`(400).

**범위 밖**: 쿼리 옵션 순서, 서버의 Draft 검증에 고정 기본값-옵션 값 검사 추가(실행 시 버리고 경고하는 기존 동작은 그대로), 기존 값 재정렬.

## 만드는 순서 (각 줄이 테스트 → 구현)

1. `value_rules`(unit): 옵션 순서 정렬, `static_default`가 옵션 순서로 돌려준다.
2. Registration 저장(db): 정적 다중 Button을 C→A로 저장하면 `VALUE_SEQ`가 A, C. 쿼리 옵션 Button은 고른 순서 그대로.
3. 입력 폼(Vitest): 정적 다중 Button에서 고른 값이 옵션 순서로 `onChange`된다.
4. `OptionsEditor`(Vitest): × 아이콘으로 삭제, 키보드 끌기로 순서 변경. 빼거나 값을 고치면 기본값에서도 빠진다.
5. 기본값 칸(Vitest): 정적 옵션이 후보로 보이고, 고른 값이 옵션 순서로 저장된다.
6. Playwright: S8에서 옵션 순서를 바꾸고 기본값을 고른 뒤 발행 → S5에서 목록 순서·저장 순서 확인.
7. `draft_validator`(unit): 정적 옵션 + 쿼리 기본값, 쿼리 옵션 + 고정 기본값은 `DEFAULT_SOURCE_MISMATCH`.
8. `definitionModel`·`PropertyPanel`·`settingSummary`(Vitest): 기본값 출처 후보가 옵션 출처를 따르고, 옵션 출처를 바꾸면 없음으로 돌아가며, 안내·요약 문구가 바뀐다.
