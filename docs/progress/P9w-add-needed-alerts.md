# P9w. "추가 필요" 정의 통일 · S1 알림 배너 정리

계획: [plan/P9w-add-needed-alerts.md](../plan/P9w-add-needed-alerts.md)

## 한 일

- 2026-10-22: S1·S3 Nielsen 사용성 검토 후 사용자와 범위를 정하고, P9w·P9x·P9y 세 단계로 나누어 계획 파일을 쓰고 단계를 등록했다(설계 문서와 코드는 아직 고치지 않음).
- 2026-10-22: 사용자 결정으로 `counts.dueSoon`을 `counts.addNeeded`로 이름을 바꾸기로 하고 계획 파일에 반영했다.
- 2026-10-22: 설계 문서 수정 — spec.md(등록 현황 페이지의 추가 필요 정의와 알림 줄, 허브 남은 일의 선행 줄, Milestone 알람 화면 표시, 추천 마지막 문단), ui/screens.md S1 알림 배너, ui/style.md 추천 행, api.md `GET /overview`(`MISSING_PREDECESSOR`, `successors`, INCOMPLETE는 알람 건만, 정렬, `addNeeded`).
- 2026-10-22: Backend(TDD) — `services/overview.py`에 `_needs_add`·`_successors`, `_project_row`·`_system_rows`가 추가 필요를 알람 + 선행 누락으로 셈, `_alerts`가 기한 있는 건(`DUE_SOON`, 알람 도래 `INCOMPLETE`)을 `(daysLeft, label)`로 먼저, `MISSING_PREDECESSOR`를 label 순으로 뒤에 둠. `Alert.successors`, `Counts`·`SystemCounts`의 `add_needed`. `make gen-api`.
- 2026-10-22: Frontend(TDD) — `AlertBar`의 머리 건수·`|`·텍스트 기호 제거, 선행 누락 칩 문구. `dueSoon` → `addNeeded`(`overviewStats`, `OverviewTables`, `OverviewPage`).
- 기존 테스트에서 기대값이 바뀐 것:
  - `test_overview_api.py` 알림 테스트: 알람 없는 BUS의 INCOMPLETE가 알림에서 빠진다(새 정의).
  - `test_pr_predecessor_api.py`: EVT2의 POM 선행 누락을 S1이 1로 센다(전에는 0).
  - e2e `p7/defaults-alarms`: 알람 없는 BUS의 입력 필요 칩이 배너에 없음을 확인하도록 바꿈.
- 새 e2e `p9w/add-needed-alerts.spec.ts`.
- 통합 확인: `make lint` 통과, unit 427, db 547 통과. frontend 595 중 1개가 첫 실행에서 실패했고 다시 돌리니 모두 통과했다(어느 테스트인지 출력에 남지 않음, antd 대화상자 flake로 보임).
- Playwright MCP(로컬 seed, pm01) 1440/1100/820px: A-Chip 추가 필요 2, 배너 맨 앞 `A-Chip/EVT0 · Bus Config D+221`(빨강), 선행 누락 칩 3개가 뒤에, 기한 없는 입력 필요 칩 없음, 820px에서 칩 줄바꿈, 콘솔 오류 없음.
- e2e 전체 77개 통과(12.5분, `make db-snapshot` 후 실행).

## 문서와 달라진 점

없음.

## 남은 일

없음. 사용자 확인을 받아 완료했다(2026-10-22).
