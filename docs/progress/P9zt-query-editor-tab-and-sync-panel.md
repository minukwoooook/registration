# P9zt 진행 기록

계획: [plan/P9zt-query-editor-tab-and-sync-panel.md](../plan/P9zt-query-editor-tab-and-sync-panel.md)

## 완료

- 넘침 재현: 값이 길면 바인드 표가 864px까지 늘어나 360px 칸을 넘는다(1440px 화면에서 오른쪽 끝 1839px).
- 설계 문서 수정: screens.md
- Tab 들여쓰기: `components/sqlIndent.ts`, `QueryEditor`, Sync 문장 입력칸
- 바인드 표: `reg-bind-table`. antd의 `overflow-wrap: break-word`보다 구체적인 선택자가 필요했다.
- Playwright 1440 / 1100 / 820px: 긴 값을 넣어도 표가 칸 안에 있다. 긴 대상 이름의 오류 안내도 넘치지 않는다. Tab은 실제 브라우저에서 커서·여러 줄·Shift+Tab을 확인했다.

## 남은 일

- 사용자 확인

## 알려진 한계

- Tab으로 값을 바꾸면 브라우저의 Ctrl+Z 기록이 끊길 수 있다(값을 코드로 넣기 때문).
