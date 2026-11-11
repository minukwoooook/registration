# P9zu 진행 기록

계획: [plan/P9zu-static-option-order.md](../plan/P9zu-static-option-order.md)

## 완료

- 설계 문서 수정: spec.md(다중 선택 값의 순서, 고정 기본값, Sync 바인드 순서), screens.md(정적 옵션 편집, 고정 기본값 선택).
- 서버: `value_rules.in_option_order`, Registration 저장(사용자 입력·값 불러오기)과 정적 고정 기본값이 정적 옵션 순서를 따른다. 쿼리 옵션 Button은 고른 순서 그대로. PIVOT SQL 테스트의 기대값이 고른 순서(`m2, m1`)였으므로 옵션 순서(`m1, m2`)로 고쳤다.
- 입력 폼: 정적 다중 Button은 고르는 즉시 옵션 순서(`components/optionOrder.ts`).
- S8 정적 옵션: 끌기 핸들(`@dnd-kit/sortable`, 키보드 포함), × 삭제 아이콘. 옵션을 빼거나 값을 고치면 목록에 없는 고정 기본값이 빠지고, 옵션을 옮기면 기본값도 옵션 순서로 바뀐다.
- S8 고정 기본값: 정적 목록이면 옵션 선택 상자(다중 Button은 여러 개).
- E2E 두 곳(p2, p9zk)의 기본값 입력을 선택으로 바꿨다.
- E2E `p9zu/static-option-order.spec.ts`: S8에서 키보드로 C를 맨 위로 옮기고 기본값 Alpha·Gamma 선택 → 발행 → 새 Registration 기본값 `[C, A]` → S5 목록이 Gamma·Alpha·Beta 순, Beta를 마지막에 골라도 `[C, A, B]`로 저장. 처음에는 키를 연달아 눌러 dnd-kit이 위치를 재기 전에 놓여 실패했다(제품은 정상, 키 사이에 잠깐 쉬면 동작). 집어 든 상태와 dnd-kit 안내 문구를 기다리게 고쳤다.
- E2E 회귀 87개 전부 통과(18.1분, P9zu spec 추가 전), P9zu spec 단독 3회 통과. 실행 전 `make db-snapshot`을 받았고, 덮어쓰기 전 snapshot은 scratchpad에 복사해 두었다.
- 확인: unit 573, DB 703, Vitest 841(전체 실행에서 `InputsTab` 삭제 확인 1건 실패, 단독 2회 통과: 알려진 antd 대화상자 flake), lint·tsc 통과. Playwright MCP 1440 / 1100 / 820px에서 옵션 행·마우스 끌기·기본값 선택 확인, 콘솔 오류 없음.

- **추가 요청(2026-11-11): 기본값 출처는 옵션 출처를 따른다.** spec.md(값의 출처와 기본값), screens.md(S8 기본값 출처 후보·이름·안내) 수정. 서버 `draft_validator`가 정적 옵션 + 쿼리 기본값, 쿼리 옵션 + 고정 기본값을 `DEFAULT_SOURCE_MISMATCH`(400)로 거부. S8: `definitionModel.defaultSources`로 후보를 거르고(정적 목록 Dropdown·Button은 고정 값을 "정적 목록"으로 보임), 옵션 출처를 바꿔 못 쓰게 된 기본값 출처는 없음으로, 안내 둘째 문장과 기본값 요약("정적 목록 · N개")도 옵션 출처를 따름. 오류 문구·구역 연결 추가. 저장된 출처 값이 후보 밖이면(예전 조합) 이름은 그대로 보여 거부 링크로 고칠 수 있게 함.
  - 옵션에 없는 기본값을 버리고 경고하는 DB 테스트 두 개가 막힌 조합을 썼으므로 허용 조합으로 바꿨다(정적 옵션 + 목록 밖 고정 값, 쿼리 옵션 + 목록 밖 값을 내는 기본값 쿼리). 실행 시 동작은 그대로.
  - E2E p2·p9zk·p9zu에서 정적 목록 기본값 출처를 "정적 목록"으로 고름.
  - Playwright MCP 1440px: 정적 목록이면 없음/정적 목록, 옵션 출처를 쿼리로 바꾸면 없음으로 돌아가고 없음/쿼리, 안내 문구 바뀜 확인.

  - 확인: unit 517(draft_validator 포함), DB 703, Vitest 847(전체 실행에서 `PivotTab` 처리 안 된 오류 2건, 단독 실행은 오류 없음), lint·tsc·API schema 통과(사용자 파일 `app/db_company.py`의 F841만 남음). E2E p2·p9zk·p9zu 7개 중 p2 첫 시나리오가 한 번 실패했고, 다시 3번 돌려 모두 통과(원인 기록 못 함, 다시 실패하면 대기 조건부터 볼 것).

- 사용자 확인 후 완료(2026-11-11, `p9zu-done`). E2E 뒤 로컬 DB는 `make db-load-snapshot`으로 되돌렸다.

## 남은 일

- 없음.
