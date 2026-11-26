# P9zza. S4 행 안 선택 — 진행 기록

[계획](../plan/P9zza-s4-inline-selection.md)

## 한 일
- 2026-11-26: spec.md(System 선택, 추천 사유 문구, Revision 추가, 추천 쓰임), screens.md S4 갱신. 단계 등록.
- 2026-11-26: `SystemAddPage` Picker를 한 패널(머리 · 필터 줄 · 표 · 하단 수)과 행 안 추가 설정으로 바꿈. 추천 카드·오른쪽 패널·`내가 담당` 삭제, 추천 사유는 상태 열. `RevisionAddDialog`를 hook + 목록으로 나눠 `RevisionAddInline`(S4 행 안)과 대화상자(S3)가 같이 씀. `page.css`에 `reg-pick-*`, `reg-sr-only`.
- Vitest 먼저 수정 → 30건 실패 확인(대부분 `Unable to find ... role "region" and name "Bus Config 추가 설정"`) → 구현 후 통과. 카드 전용 테스트 "counts a PR predecessor of a P System on its card"는 카드가 없어져 삭제(표의 선행 열은 이름만).
- E2E 8개 스펙(p4·p5·p6·p9b·p9e·p9f·p9q·p9v) 셀렉터를 새 구조로. p5·p9f는 예전 라벨 `Revision 이름`(2026-11-24 대화상자 변경 이후 맞지 않음)을 쓰고 있었다.
- 사용자 확인 피드백: 행 안 설정이 시안처럼 들여써지지 않음. 원인은 antd 작은 표의 셀 padding 규칙(`.ant-table-wrapper .ant-table.ant-table-small … td`)이 `reg-pick-*` 규칙보다 구체적이라 `padding-left 56px`가 `12px`로 덮인 것. 셀렉터를 `.reg-pick-table.ant-table-wrapper .ant-table …`로 올리고 들여쓰기를 52px(선택 열 40px + 셀 padding 12px)로 맞춰 설정 내용이 System 이름과 같은 선에서 시작한다(1440·1100·820px 측정 141/101/73px 일치, 콘솔 오류 0).
- 사용자 피드백: S4·S5 왼쪽 위 `← <Project>`가 뒤로 가기처럼 보이는데 허브로 감. 추천안 확정(2026-11-26): 화살표 없이 `ProjectOutlined` 아이콘 + `<Project> Project 현황으로`, 접근 가능한 이름·툴팁 "… Project 현황으로 이동". 공용 `components/ProjectHubLink.tsx`(+ 테스트). [← System 선택]은 실제 뒤로라 화살표 유지. S3·S12·S8 부모 링크는 범위 밖. screens.md 공통 규칙·S4·S5·embed 줄 갱신. 테스트 먼저 3건 실패 확인 → 통과. `verify.py focused` PASS(Vitest 125), 1440·820px 확인·허브 이동 확인, 콘솔 오류 0.
- screens.md 딥링크 문구 정정: System을 정한 딥링크는 지금처럼 입력 단계로 바로 가고, PR인데 Revision이 없을 때만 행을 펼친다.

## 문서와 달라진 점
- spec.md(System 선택, 추천 사유 문구, Revision 추가, 추천 쓰임), screens.md(공통 상위 화면 링크, S4, S5, embed) 갱신 완료.
- `system-candidates`의 `mine`은 화면에서 쓰지 않게 되었지만 API는 그대로 둔다(api.md 변경 없음).

## 남은 일
- 없음. S3·S12·S8의 `← <부모 화면>` 링크를 S4·S5처럼 바꿀지는 따로 판단(사용자 결정 2026-11-26: 이번 범위 밖).

## 검사
- `verify.py full` PASS 18/18(Vitest 전체 100파일 972건, 빌드 포함).
- `make e2e-smoke` 12/12 통과(2.4분).
- E2E 변경 스펙 8개 29/29 통과(행 안 선택 구현 직후. 이후 바뀐 Project 링크는 E2E 셀렉터에 쓰이지 않음).
- Playwright MCP 1440·1100·820px: 행 안 설정·들여쓰기·Revision 추가·Project 현황 링크, 콘솔 오류 0.
- 사용자 확인 2026-11-26.

## 다음 할 일
- 없음(완료).
