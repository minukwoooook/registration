# P9z. S1 칩을 추가 필요 기준으로

계획: [plan/P9z-s1-add-needed-chips.md](../plan/P9z-s1-add-needed-chips.md)

## 한 일

- 2026-10-23: 열린 항목의 S1 세 항목(P9e 두 개, P9v 한 개)을 사용자와 정리해 범위를 정하고, 계획 파일을 쓰고 단계를 등록했다(설계 문서와 코드는 아직 고치지 않음).

- 2026-10-23: 설계 문서 수정 — spec.md 등록 현황 페이지(System 필터·System Group 필터는 "등록되었거나 추가 필요인 Project", System 필터 열과 System 기준 보기의 미등록 칸은 추가 필요만), api.md GET /overview(같은 내용, `counts.recommended`와 예시 삭제), ui/style.md 상태 표시 추천 행(S1 작은 칩은 추가 필요만, 선행 누락은 주황 테두리 일반 굵기, 점선 칩 없음), ui/screens.md S1 System 기준 보기.
- 2026-10-23: Backend(TDD) — `_Project.cell()`이 미등록 칸을 `_needs_add`인 것만 돌려준다(System 기준 보기 칩, System 필터 열, System·System Group 필터가 모두 이것을 쓴다). `Counts`·`SystemCounts`의 `recommended` 삭제, `make gen-api`.
  - 새 테스트(`test_overview_api.py`): 기본 System만인 칸은 칩도 아니고 Project를 남기지도 않는다(등록이 있으면 행은 있고 그 칸만 빠짐), 기본 System이면서 알람이 도래한 칸은 칩으로 남고 같은 PR System의 기본 System만인 다른 Revision 칸은 빠진다. 기존 기대값에서 `recommended` 삭제.
- 2026-10-23: Frontend(TDD) — `RecommendChip`의 알람 없는 칩을 파란 점선에서 주황 테두리(1px, 굵기 500, S1 알림 배너의 선행 누락 칩과 같음)로. `OverviewTables` 주석. System 필터 줄 문구 "<System>가 등록·추천된 Project N건" → "<System>가 등록되었거나 추가 필요인 Project N건"(계획에 없던 화면 문구, 규칙이 바뀌어 함께 고침). 테스트 fixture의 `recommended` 삭제, System 필터 열 테스트를 기본 System 칩 → 선행 누락 칩으로.
- 2026-10-23: P9y의 `word-break: keep-all`이 antd Typography(`word-break: break-word`를 직접 씀)에는 먹지 않아 S1 System 기준 보기 요약 칸이 "추/가 필요"로 끊기던 것을 `global.css`에 `body .ant-typography` 규칙을 더해 고쳤다. 13개 화면에서 한글 글자 요소가 모두 `keep-all`임을 확인했다.
- 새 e2e `p9z/s1-add-needed-chips.spec.ts`: 기본 System만인 칸은 System 기준 보기에 행이 없고 System 필터 결과도 0건, 선행 누락 칩은 주황 실선 테두리다.
- 통합 확인: `make lint` 통과, `make test-unit` 427, `make test-db` 549, `make test-frontend` 600 통과. Playwright MCP(로컬 snapshot 데이터, pm01) `/overview?view=system` 1440/1100/820px 가로 넘침 없음, 선행 누락 칩 주황, `?system=5` 필터 줄 새 문구, 콘솔 오류 없음. e2e는 아직 돌리지 않았다(로컬 DB를 지우므로 사용자 확인 필요).

- 2026-10-23: 사용자 확인 후 snapshot을 찍고 e2e 전체를 돌렸다. 79개 중 78개 통과(13.0분)였고, 새 p9z spec만 실패했다. System 이름 링크를 부분 일치로 찾아 BASE의 선행 누락 칩(이름에 SUCC 이름이 들어 있음)까지 잡은 strict mode 위반이었고, 주황 칩 검사는 통과한 뒤였다. `exact: true`로 고치고 p9z만 다시 돌려 통과했다. 이번 실행에서는 열린 항목의 flake가 나오지 않았다.

## 문서와 달라진 점

없음.

## 남은 일

없음. 2026-10-23 사용자 확인 후 로컬 DB를 e2e 전 snapshot으로 되돌리고, progress.md에서 P9z를 완료로 바꾸고 열린 항목의 P9e·P9v S1 정리를 지운 뒤 커밋하고 `p9z-done` 태그를 달았다.
