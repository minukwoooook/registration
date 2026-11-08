# P9zt 진행 기록

계획: [plan/P9zt-query-editor-tab-and-sync-panel.md](../plan/P9zt-query-editor-tab-and-sync-panel.md)

## 완료

- 넘침 재현: 값이 길면 바인드 표가 864px까지 늘어나 360px 칸을 넘는다(1440px 화면에서 오른쪽 끝 1839px).
- 설계 문서 수정: screens.md
- Tab 들여쓰기: `components/sqlIndent.ts`, `QueryEditor`, Sync 문장 입력칸
- 바인드 표: 처음에는 값 열에만 `overflow-wrap: anywhere`를 줬다. 사용자 확인에서 Item 단위 문장의 값 열이 40px까지 줄어 글자가 세로로 쌓이는 문제가 나왔다(그 값이 열의 최소 폭을 없앤다). `tableLayout="fixed"`와 열 비율(28/20/20/32%)로 바꾸고 CSS 규칙은 지웠다. Item별 입력칸을 묶는 `Space`도 칸 폭을 따르게 했다.
- Playwright 1440 / 1100 / 820px: Item 단위 문장, Item 3개(mock 응답), 긴 값과 긴 Item 이름에서 표와 입력칸이 칸 안에 있다. 긴 대상 이름의 오류 안내도 넘치지 않는다. Tab은 실제 브라우저에서 커서·여러 줄·Shift+Tab을 확인했다.
- 사용자 확인 후 완료(2026-11-08).

## 알려진 한계

- Tab으로 값을 바꾸면 브라우저의 Ctrl+Z 기록이 끊길 수 있다(값을 코드로 넣기 때문).
