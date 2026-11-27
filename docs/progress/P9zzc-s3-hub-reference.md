# P9zzc S3 허브 시안 적용 — 진행 기록

계획: [plan/P9zzc-s3-hub-reference.md](../plan/P9zzc-s3-hub-reference.md) · 결정: [ADR-0039](../adr/0039-s3-hub-actions-and-work-list.md)

## 한 일 (2026-11-27)
- 문서: spec.md → Project 허브(동작 버튼, 두 표 찾기, 남은 일 한 목록·접기, 설명 줄바꿈), screens.md S3(PRA 도움말, 순서, 남은 일, [System 찾기] 줄, 칸·매트릭스, 돌아왔을 때 복원), style.md(허브 표 버튼, 남은 일 패널, Group 칸), ADR-0039.
- 단계 등록: 이 계획 파일, implementation-plan.md, progress.md.

- Vitest 먼저: `hubRows`·`RemainingWork`·`ProjectHubPage`·`ProjectInfoCard`·`HubSystemTable`·새 `HubAction` 테스트. Red 확인: 11 failed(남은 일 heading·`needInput` 없음·접기 없음), 페이지 17 failed(PRA 도움말 버튼 없음 등).
- 프론트 구현: `remainingWork`가 입력 필요 줄(`needInput`)을 돌려줌(사유는 S1 `taskReason`), `RemainingWork` 한 목록·3개 접기·기한 지남 수, `HubAction`([수정]/[보기]/[+ 추가]), `HubSystemTable` 스크롤·머리 줄·Group/System 열 고정·설명 줄바꿈, `RevisionHeaders` `empty`·`scroll` 전달, `ProjectHubPage` [System 찾기] 줄(두 표)·행 수 칩·칸 배지+버튼·`작업` 열·안내 문구·복원(sessionStorage `reg:hub:<pid>`), `ProjectInfoCard` PRA 도움말. 쓰이지 않게 된 `needButton`(theme)과 `.reg-status-link` CSS 삭제.

## 확인
- Vitest `src/features/projects` 9파일 112 passed.
- `verify.py focused`: lint·tsc·docs PASS, Vitest 697 passed / 1 failed — S8 `InputsTab` "publishing saves unsaved edits first…"(이번 변경과 무관한 파일). 같은 파일 단독 실행 2회 50 passed(antd 대화상자 부하 flake로 보임).

- E2E 첫 실행에서 회귀 발견: 지원 종료 칸의 "미완료 종료" 배지가 사라졌다(`statusOf`가 `missingCount`를 넘기지 않음). Vitest 먼저(`Unable to find an element with the text: 미완료 종료`) → DONE이면 `missingCount`를 넘겨 고침.
- E2E 옮김(같은 동작을 새 입구로): `p4/registration`(`+ 추가` 이름, 필수 N개), `p9b/hub-layout`(작업 열, 추가 이름), `p9e/ux-clarity`(남은 일 줄·[수정], 빈 문구), `p9x/hub-remaining-work`(입력 필요 줄), `p7/defaults-alarms` S10(작업 칸 버튼 이름에도 System 이름이 들어가 행으로 찾음). 새 `p9zzc/hub-reference.spec.ts` 3개(접기·두 표 찾기, S5에서 돌아올 때 포커스·매트릭스 스크롤·System 열 고정, [+ 추가] 뒤 같은 칸 [수정] 포커스).
- Playwright MCP 1440 / 1100 / 820px: 공통 표 열이 넓게 퍼지는 것을 보고 `상태` 180 · `작업` 140px, `table-layout: fixed`로 고침. 820px 페이지 가로 넘침 없음, 콘솔 오류 없음.

## 확인 (2단계)
- Vitest projects 113 passed. lint·prettier PASS.
- `npx playwright test p9zzc/`: 3 passed. S3를 쓰는 p4·p5·p7·p9b·p9e·p9q·p9v·p9w·p9x·p9z: 28 passed, 1 failed(p7 S10 선택자) → 고친 뒤 단독 1 passed.

- 전체 E2E(`make e2e`): 99 passed(18.4m), 실패·flaky 없음(p7 고친 뒤 실행. 공통 표 열 너비 변경은 실행 중에 들어감).

- `verify.py full` PASS(18/18): tests/db 753 passed, unit 519 passed, Vitest 104파일 1006 passed, build. 앞서 focused에서 한 번 실패한 S8 `InputsTab`은 다시 나오지 않았다.

## 남은 일
- 없음. 사용자 확인(2026-11-27) 후 완료.
