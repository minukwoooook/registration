# P9u. S4 선행 System 모달

계획: [plan/P9u-s4-predecessor-dialog.md](../plan/P9u-s4-predecessor-dialog.md)

## 한 일
- 설계 문서 갱신(사용자 승인): `docs/ui/screens.md` S4·S5, `docs/spec.md` 선행 System 순차 등록, `docs/README.md` 미결 사항(해제한 P→P·PR→PR 선행의 사후 안내).
- 단계 등록: `implementation-plan.md`, `docs/progress.md`.
- `PredecessorDialog.tsx`(새, 테스트 5건), `SystemAddPage.tsx`: 패널의 선행 체크박스·진행 순서를 읽기 전용 안내(`PredecessorNotice`)로 바꾸고, [정보 입력으로 →]에서 선택할 수 있는 선행이 있으면 모달을 연다. 선행 단계의 입력 화면 위에 맥락 안내 한 줄(`why`).
- `SystemAddPage.test.tsx`: 체크박스 테스트 2건을 모달 기준으로 다시 썼고 모달·입력 단계 안내 테스트를 추가했다.
- e2e `p6/predecessors`, `p9q/pr-predecessor`를 모달 단계로 고쳤다(아직 실행하지 않았다).
- Vitest 전체 590건, `tsc`, eslint·prettier, `make lint` 통과. Playwright MCP로 1440px에서 S4 패널 안내 → 모달 → 입력 단계 안내를 확인했고 콘솔 오류는 없다.

- e2e 실행(스냅샷 뒤, 2026-10-22): `p6/predecessors`, `p9q/pr-predecessor`(S4), `p4`, `p5`, `p9e`, `p9f` 통과.
- P9t에서 "남은 일" 섹션이 접힌 채 시작하도록 바뀐 뒤 깨져 있던 e2e 두 건을 함께 고쳤다(사용자 요청): `p9q/pr-predecessor.spec.ts`(허브 문구를 보기 전에 [추가 필요]를 펼침), `p9e/ux-clarity.spec.ts`(섹션을 이름으로 펼침 — 이전 `.all()`의 `.nth(1)`은 첫 섹션을 펼치면 대상이 사라졌다 — 허브를 다시 연 뒤에도 펼침).

- `make e2e` 전체(2026-10-22): 75건 중 74건 통과, 1건 실패였다. 실패한 `p9b/hub-layout.spec.ts`("a due alarm …")도 같은 P9t 원인(접힌 "남은 일" 섹션)이라 [추가 필요]를 펼친 뒤 찾도록 고쳤고, 그 스펙 2건이 통과했다. 전체를 다시 돌리지는 않았다.

- Playwright MCP 820px: 모달(선행 체크, 해제 시 보조 안내 두 줄 줄바꿈)과 패널 안내가 넘치지 않고 콘솔 오류도 없다.

## 남은 일
- 없음. 1100px 확인은 하지 않았다(1440·820은 확인함). 완료 처리함(2026-10-22).
- 후속(미결 사항): 해제한 P→P·PR→PR 선행의 사후 안내 — `docs/README.md` 참고.
