# P9zm. 입력 폼 시트

계획: [plan/P9zm-input-form-sheet.md](../plan/P9zm-input-form-sheet.md)

## 한 일
- 2026-10-28 단계 등록. P9zl을 시안과 비교하다가 폼 시트(최대 790px, Input 1열)가 어느 문서에도 없었던 것을 찾았다.
- 사용자 결정: S5·S4 입력 단계·S8 편집·PM 미리보기에 같은 1열 시트를 쓰고, 구역은 시트 안 가로선으로 나눈다. P9zl 다음, P9zk 앞에 진행한다.
- 문서를 고쳤다(사용자 확인).
  - style.md: 입력 폼 시트, 입력 구역
  - screens.md: S5 폼 시트, S8 폼 편집 영역·PM 미리보기
  - implementation-plan: 그림, 표
  - progress.md
  - P9zk 시작 조건

- 구현 순서 1~5를 TDD로 진행했다.
  - `ZoneBox`: 테두리 상자 대신 `reg-zone`.
  - `InputForm`: `reg-form-sheet` 안에 구역(`reg-zones`)과 하단 버튼 줄(`reg-form-actions`)을 두고, 3열 `GRID`를 1열 `reg-form-fields`로 바꿨다(구역·구역 없음·펼친 Item).
  - `PreviewPane` 정적 미리보기: 같은 시트. 구역이 없는 System은 PM 폼처럼 Section 제목 없이 칸만 보인다(전에는 inner Card 제목이 있었다).
  - `FormCanvas`: 구역은 시트 안, Group 바로가기 줄은 시트 밖.
  - `page.css`: 시트·구분선·1열·버튼 줄, 편집 영역 바탕 `#f7f8fa`, 850px 이하에서 시트 전체 폭.
- 검증: `npm run lint` 통과, Vitest 83파일·713개 통과.

- 브라우저 확인(dev-shell iframe, DOM 측정). S5(Registration 3)·S8(System 4 편집·PM 미리보기)에서 1440은 790px 가운데·Input 1열·둘째 구역부터 1px 선, 1100은 S5·미리보기 790px이고 편집 영역은 영역 폭(642px), 820은 모두 전체 폭이다. 모든 폭에서 가로 넘침이 없다. 바로가기 줄은 시트 밖 sticky이고 편집 영역 바탕은 `#f7f8fa`이다. 콘솔 오류는 Draft 없음 404(`InputsTab`이 처리하는 기존 동작) 하나다.
- 캡처·실제 클릭은 하지 못했다. P9zl의 rAF 문제가 이어진다. 남아 있던 playwright-mcp·Chrome을 사용자 허락을 받고 종료한 뒤에도, 새로 띄운 Chromium(headless·headed, `--disable-gpu`·swiftshader·vsync 해제)의 `data:` 빈 페이지에서도 `requestAnimationFrame`이 1.5초 안에 오지 않는다. 시스템 부하는 정상이다(load 1.3, 8코어). WSL 재시작이 필요해 보인다.
- 구현 순서 6: `e2e/p9zm/input-form-sheet.spec.ts`(계획의 시나리오 1~5)를 썼다. 기존 spec은 구역 상자나 3열 좌표에 기대지 않아(드래그 좌표는 요소 기준) 고치지 않았다. `make lint` 통과, `playwright test --list`로 컴파일 확인.

- 2026-10-29 WSL 재시작 뒤 rAF가 정상이라 캡처로 확인했다(`make up`, 기존 DB 그대로).
  - S5(Registration 3)·S8(System 4 편집·PM 미리보기)·시안을 1440/1100/820에서 찍었다. 가운데 흰 시트, Input 1열, 구역 사이 가로선, 바깥 회색 바탕이 시안과 같다. 820은 시트가 전체 폭이다.
  - S4 입력 단계: 1단계(PAMIR·alchan)는 790px 시트에 [저장하고 등록], 2단계 plan(AMAZON `plan=1,6&step=0`)은 [이 System 제외] [나중에 입력] [저장하고 다음]이 모두 시트 안이다(820은 780px). 가로 넘침 없다. 저장은 하지 않았다.
  - 콘솔 오류는 Draft 없음 404(기존 동작)뿐이다.

- 2026-10-29 사용자 리뷰로 범위를 넓혔다(사용자 결정). S5 헤더를 세 줄 + 오른쪽 버튼으로 나누고, 안내·지원 기간·배너를 시트와 같은 790px 폭으로 정렬한다(시트 안이 아니다). [변경 이력] 표는 전체 폭. S4 헤더는 그대로. 사용자가 준 S5 레이아웃 시안(저장소에 두지 않음)을 따랐다. screens.md S5·style.md 입력 폼 시트·계획(구현 순서 6, 시나리오, M07)을 고쳤다(사용자 확인).

- 구현 순서 6 (S5 헤더와 정렬)을 TDD로 했다.
  - `RegistrationPage`: 헤더는 `reg-page-head`이다. 왼쪽 `reg-page-identity`에 제목·상태·버전 / Project / 선행 배지 세 줄을 두고(선행이 없으면 두 줄), 오른쪽은 `reg-page-actions`이다. 안내·지원 기간·경고·배너·폼은 `reg-task`(최대 790px, 가운데) 안에 있고, 이력 보기는 그 밖(전체 폭)이다.
  - `page.css`: 헤더 그리드와 아래 선, 1199px 이하 1열, 850px 이하에서 `reg-task` 전체 폭. flex 열 안에서 시트가 줄어들지 않게 `.reg-form-sheet`에 `width: 100%`를 넣었다.
  - 검증: `npm run lint`·`make lint` 통과, Vitest 83파일·717개 통과.
  - 브라우저: S5는 1440(버튼 오른쪽, 지원 기간·시트 x=325, 시트 790), 1100(버튼 줄 아래, 790), 820(전체 폭 780)이다. 이력 표는 전체 폭이고 가로 넘침과 콘솔 오류가 없다. S8 편집·미리보기와 S4 입력 단계는 바뀌지 않았다.
  - e2e p9zm 시나리오 2에 헤더 줄, 왼쪽 끝 정렬, 이력 폭 확인을 더했다(`--list`로 컴파일 확인).

- 2026-10-29 E2E(사용자 허락): `make db-snapshot` → `make e2e` → `make db-load-snapshot`(복원 확인).
  - 전체 84개 중 83개 통과. p9zm 통과.
  - p9zl 하나가 실패했고, 둘 다 spec 문제라 spec만 고쳤다(앱 코드는 그대로).
    - 스크롤 복원 400 기대에 407~423: 바로가기의 smooth 스크롤이 끝나기 전에 400으로 옮겨 남은 애니메이션이 값을 덮었다. 멈춘 뒤 옮기면 400으로 복원된다(진단으로 확인). P9zm으로 폼 높이가 바뀌어 스크롤 거리가 길어지며 드러났다. 스크롤이 멈출 때까지 기다리게 했다.
    - Group 추가 구조 예시: `getByText("Environment", { exact: true })`는 상자 글자가 "EnvironmentWorkspace Path"라 찾지 못한다. P9zl이 전체 E2E 없이 완료돼 남아 있던 버그다. 상자 글자 전체를 확인하게 했다.
  - 고친 p9zl을 3번 반복해 모두 통과했다. 나머지 83개는 앱 코드가 같아 다시 돌리지 않았다.
  - `make db-snapshot`이 바꾼 `db/dev/snapshot/snapshot.sql`(추적 파일)은 사용자 결정으로 되돌렸다.
  - 이 전체 E2E로 P9zl의 남은 확인(전체 회귀, `p9zl`·`p9zj`)도 끝났다. progress.md 열린 항목에서 뺐다.
- 참고 시안(`design-references/`)과 `reports/`는 저장소에 두지 않는다(사용자 결정 2026-10-29). P9zl·P9zm 문서의 시안 경로를 지웠다.
- 2026-10-29 사용자 확인으로 완료. 태그 `p9zm-done`.

## 남은 일
- 없음.

## 문서와 달라진 점
- 없음.
