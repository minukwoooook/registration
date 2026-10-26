# P9zf. S6 필터 정리

계획: [plan/P9zf-s6-filters.md](../plan/P9zf-s6-filters.md)

## 한 일

- 2026-10-26: 사용자 리뷰(S1과 같은 관점)로 단계를 등록했다. 필터 행을 S1 배치로, Project·System 다중 선택은 그대로, 배너 범위 표시 없음, System 필터만으로도 칸 없는 행 숨김을 사용자가 정했다. 확인해 보니 지금은 System 필터만 걸면 행이 그대로 남는다(로컬 데이터 dv dashboard: A-Chip 정상, AMAZON·PAMIR 추가 전). spec.md(시스템 현황), api.md(`GET /health/heatmap`), screens.md S6, style.md(필터 행)를 고쳤다.

- 2026-10-26: Backend TDD — `test_heatmap_api.py`의 `test_a_system_filter_alone_keeps_rows_without_its_cells`를 `…_hides_rows_without_its_cells`(PERF만 → A-Chip, PERF·JIRA → 둘 다, Revision 단위 → A-Chip EVT0·EVT1)로 바꿔 실패를 확인한 뒤 `services/heatmap.py`에서 `system_ids`만 있어도 칸 없는 행을 뺀다.
- 2026-10-26: Frontend TDD — `HealthPage.test.tsx`의 토글 테스트(팀·상태 radio, URL)와 필터 순서·System 축 묶음 테스트를 먼저 써 실패를 확인한 뒤 `HealthPage`의 상태·팀을 Segmented(S1과 같은 순서·이름)로, 구분선·"System 범위"·`›`와 `.reg-filter-axis` 묶음을 넣었다. Project·System 다중 선택은 그대로.
- Playwright MCP(로컬 데이터, pm01): System 필터 dv dashboard에서 A-Chip만 남는다(이전엔 AMAZON·PAMIR "추가 전" 행도 남음). 1440 / 1100px 한 줄, 820px에서 System 축이 라벨과 함께 내려간다. 820px에서는 세로 구분선만 윗줄 끝에 남는다(S1 960px과 같은 현상). 콘솔 오류 없음. e2e는 돌리지 않았다(S6 e2e `p9d/design`·`p8/health-check`·`p9a/system-group`은 등록된 Project만 보므로 영향 없다고 판단).

- 2026-10-26: 사용자 요청 — 820px에서 세로 구분선도 System 축과 함께 내려가게. style.md(필터 행)를 먼저 고치고, S1·S6 테스트에 "구분선도 `.reg-filter-axis` 안"을 넣어 실패를 확인한 뒤 두 화면 모두 구분선을 묶음 안 맨 앞으로 옮겼다. 줄바꿈되면 구분선이 둘째 줄 맨 앞에 온다. 1440px 한 줄, S6 820px·S1 960px 확인, 콘솔 오류 없음.
- 통합 확인: `make lint` 통과, `make test-unit` 427 통과, `make test-db` 549 통과, `make test-frontend` 606 통과 + `HealthTab` 1건 실패(전체 실행 부하, 단독 재실행 12 통과, P9ze와 같은 테스트 → progress.md 열린 항목에 올림).

## 문서와 달라진 점

없음.

## 남은 일

- 없음. 2026-10-26 사용자 확인 후 progress.md에서 P9zf를 완료로 바꾸고 커밋하고 `p9zf-done` 태그를 달았다.
- S6·S1을 보는 e2e(p8, p9a, p9d 등)는 돌리지 않았다(로컬 DB 초기화). 다음 e2e 전체 실행 때 확인한다.
