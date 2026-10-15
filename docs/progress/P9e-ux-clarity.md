# P9e. UX 직관성 개선

**결과**: Frontend Vitest 482개, `tsc`·eslint·prettier·문서 링크 검사 통과. `npx playwright test` 전체 69개(P0~P9e) 첫 실행에서 67 통과, p4 2개 실패(아래 "E2E에서 고친 것"). 두 줄을 고쳐 p4 12개 통과. 고친 뒤 전체를 한 번에 다시 돌리지는 않았다. Playwright MCP로 1440 / 820 / 390px에서 S1·S3·S5를 보고 S4를 1440·820에서 읽기만 하며 확인했다(S4 390px는 아래 "남은 일"). Backend·DB 변경 없음.

사용자 피드백 4가지(입력 필요가 눌러도 되는 것으로 안 보임 / Project → Revision → System 단계 표시가 혼란 / 미등록 System 추가 화면에서 뭘 할지 모름 / 저장 뒤 아무 반응이 없음)에서 시작했다. 계획은 [plan/P9e-ux-clarity.md](../plan/P9e-ux-clarity.md).

**문서와 달라진 점** (구현 전에 사용자와 논의해 먼저 고쳤다. screens.md S1·S3·S4·S5, style.md, spec.md 2·3·4장, api.md 한 문장)
- 원칙: 한 사람이 여러 System을 등록하기도 하고 각자 필요한 System만 등록하기도 한다. 그래서 화면은 지금 상태와 누르면 일어날 일만 알려 주고 **다음에 할 일(순서)을 정하지 않는다.** 현황 나열은 허용하고 "모두 끝났습니다" 같은 완료 선언은 쓰지 않는다.
- 단계 표시 `Project → Revision → System`을 모든 화면에서 없앴다.
- S3 허브에 **남은 일 패널**(입력 필요 → 추가 필요, 접기, 8개 초과 시 접힌 채 시작)을 넣고 **추천 System 카드를 없앴다.** 알람이 없는 추천(기본 System, 선행 등록됨)은 허브에서 보이지 않고 S4의 [추천]에서만 본다. 추가 필요 = 알람이 도래한(기한 지남 포함) 미등록 칸.
- S1에서 "추가 추천" 열과 추천 수를 뺐다. 안내 문구를 "Project를 눌러 System을 추가하고 정보를 입력하세요. 입력 필요 건수는 아래 표에서 확인할 수 있습니다."로 바꿨다(옛 문구는 "입력 필요가 0이 되면 끝입니다"라서 위 원칙과 어긋났다).
- S4: 사용법 한 줄, 오른쪽 패널 이름 "등록 계획" → "선택한 System", 버튼 [다음] → [정보 입력으로 →], 비활성 이유 한 줄, 입력 단계에 "아직 저장 전입니다. 저장해야 등록됩니다".
- S5: 저장이 성공하면 폼 위에 결과 배너(화면을 옮기지 않음)와 [첫 빈 칸으로 이동]·[Project로 돌아가기], 변경이 없으면 [저장] 대신 비활성 "저장됨 ✓". S4의 마지막 단계가 S5로 넘어올 때도 같은 배너를 한 번 보인다.
- 허브 등록 표의 입력 필요 칸은 배지가 아니라 주황 채움 버튼 `입력하기 · 필수 N ›`(hover 시 진해짐), 다른 상태 배지는 hover 시 밑줄과 `›`. 범례 한 줄은 두지 않는다.

**구현 메모**
- `features/projects/hubRows.ts`의 `remainingWork(hub)`가 입력 필요·추가 필요 줄을 모으고 정렬한다(Project 공통 → Revision 순 → System Group(미분류 마지막) → 이름). 한 칸에 알람이 여럿이면 가장 급한 하나만 쓰고, 알람 사유는 대상 칩이 이미 Revision을 말하므로 Revision 없이 쓴다. API는 그대로다(`commonSystems`·`revisionMatrix`·`recommendedOnly`에서 화면이 고른다). `RemainingWork.tsx`가 패널을 그린다.
- 쓰이지 않게 된 `StepIndicator`와 `recommendRows`(`Target`, `RecommendRow`)는 지웠다. `needButton` 스타일은 `app/theme.ts`, hover는 `styles/page.css`의 `reg-need-btn`·`reg-status-link`에 있다.
- 저장 배너는 `RegistrationPage`가 `SaveResult`의 상태와 필수 남은 개수로 만든다. S4 → S5는 router state(`saved`)로 넘기고 도착하면 주소를 `replace`해 새로고침에 다시 나타나지 않게 한다.
- 구현하며 정한 값(합의한 방향 안에서, 바꿔도 된다): 섹션 제목 문구, 기한 지남은 굵은 빨강·그 밖은 굵은 주황, 접힘 기준 8개 초과.
- prettier가 파일을 쓰는 순간 개발 서버(Vite)가 빈 모듈을 캐시해 화면이 비는 일이 있었다. `touch <파일>`로 풀린다(소스는 정상).

**E2E에서 고친 것**
- p4·p5·p6: S4 패널 이름 "등록 계획" → "선택한 System", 버튼 [다음] → [정보 입력으로 →].
- p7: S1 "추가 추천" 확인을 "열이 없다"로, 닫힌 Project는 남은 일 패널에 추가 필요가 없는지 확인.
- p9b: 허브 추천 카드 두 시나리오를 "허브에 추천 카드가 없다", "알람은 남은 일 패널에 날짜 문장과 [추가하기 ›]로 나온다"로.
- p4 (전체 실행에서 실패한 2개): 허브의 입력 필요를 `[data-status="INCOMPLETE"]` 배지로 세던 것을 `입력하기 · 필수 1 ›` 링크로, 저장 뒤 비활성 "저장"을 찾던 것을 "저장됨 ✓"로.
- 새 `e2e/p9e/ux-clarity.spec.ts` 4개: S5 저장 결과, S4 안내와 S5 인계, S3 남은 일 패널(접기·링크·S1 열 없음), S3 입력 필요 0.

**남은 일** (progress.md 열린 항목에 옮겼다)
- S4 레이아웃: 표와 오른쪽 패널(폭 320px 고정)이 가로로 나란한 구조라 820px에서 표 열이 줄바꿈되고 오른쪽 끝이 패널 쪽으로 넘치며, 390px에서는 표가 세로로 한 글자씩 깨지고 패널이 겹친다. 이 단계 이전부터 있던 문제다.
- 백엔드 `counts.recommended`는 이제 화면이 쓰지 않는다. 지울 때는 Backend 테스트와 함께 정한다.
- S1 System Group 필터는 여전히 "그룹 System이 등록되었거나 추천되는 Project"를 남긴다. 추천 열이 없어졌으므로 "추가 필요" 기준으로 좁힐지 정한다.
- S1 System 기준 보기의 Project 칩에는 알람 없는 추천 칩이 남아 있다(결정은 "추가 추천 열" 제거까지였다).
- 이번 사용자 피드백 4가지가 실제로 풀렸는지는 같은 사용자에게 다시 보여 주기 전에는 알 수 없다.
- 저장 배너·접기·hover는 정지 화면으로 보지 못하고 테스트로만 확인했다.
- 개발 DB 복원 절차: 백업을 `db/dev/snapshot/snapshot.sql` 자리에 잠시 복사 → `make db-load-snapshot` → `git checkout -- db/dev/snapshot/snapshot.sql`. 이 파일은 git에 추적되므로 덮어쓰지 말고 `export_snapshot.py <경로>`로 다른 곳에 내보낸다.
