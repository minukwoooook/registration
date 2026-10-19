# P9o. Input 쿼리 편집기 바인드 표 — 진행 기록

계획: [plan/P9o-input-query-binds.md](../plan/P9o-input-query-binds.md)

## 한 일 (2026-10-19)

- 단계 등록(plan, implementation-plan, progress.md). 결정은 모두 권장안(사용자, 2026-10-19): 샘플은 쓰는 바인드만큼 필요, [저장]은 막지 않고 발행만 막음, `:in_*`는 빈 칸에서 시작(미리보기와 별개), 쓸 수 없는 바인드는 화면에서만 막음.
- 문서: spec.md(저장과 동시 편집 → Input 쿼리 예제와 자리 표시), api.md(`TEMPLATE_PLACEHOLDER`, 발행), ui/screens.md(S8 속성 패널의 쿼리 편집기).
- Backend: 발행 때 `draft_validator.placeholder_violations`로 자리 표시가 남은 Input 쿼리를 422 `TEMPLATE_PLACEHOLDER`로 거부한다(Draft 저장은 통과).
- Frontend: `queryExamples.ts`(예제·자리 표시), `definitionModel.chooseAttr`(출처 선택 때 예제 넣기·빼기), `SampleProjectPicker`가 `projectCode`·`revisionName`도 넘김, `QueryEditor`의 `inputBinds`(바인드 표, 테스트 값, 샘플 필요 판단, 쓸 수 없는 바인드, 미리보기, 자리 표시 안내), `PropertyPanel`에 `scope`.

- 확인: backend 834, Vitest 539(+ 바인드 안내 문구 수정 후 QueryEditor 16), `make lint` 통과. Playwright MCP로 RTLCIC(P System)의 Action 쿼리를 1440/1100/820px에서 봤다(`:revision`·`:item_name` 없음, `:in_*` 2개, 콘솔 오류는 Draft 없음 404뿐). 로컬 데이터를 바꾸지 않으려고 발행 버전(읽기 전용)으로만 봤다.
- 1440px의 좁은 속성 칸에서 "쿼리에서 안 씀"이 두 줄로 접힌다(상태 체크 탭보다 칸이 좁음). 동작에는 문제없다.
- E2E(2026-10-20): `make db-snapshot` 후 전체 73 passed(11.5분), `make db-load-snapshot`으로 로컬 DB를 되돌렸다.

## 남은 일

- 없음. 사용자 확인으로 완료(2026-10-20).
