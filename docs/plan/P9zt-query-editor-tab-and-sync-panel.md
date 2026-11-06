# P9zt. SQL 입력 Tab 들여쓰기 · Sync 바인드 표 넘침

**진행 순서**: [P9zs](P9zs-sync-target-rules.md) 다음, P10 앞에 진행한다.

진행 기록: [progress/P9zt-query-editor-tab-and-sync-panel.md](../progress/P9zt-query-editor-tab-and-sync-panel.md)

**목표**: ADMIN이 SQL 입력칸에서 Tab으로 들여쓸 수 있게 하고, Sync 탭의 샘플로 테스트 영역이 긴 값 때문에 화면 밖으로 나가지 않게 한다(사용자 요청 2026-11-06).

## 범위

**Tab 들여쓰기** (쿼리 편집기 `QueryEditor`, Sync 문장 SQL 입력칸)
- Tab: 커서 위치에 공백 2칸을 넣는다. 여러 줄을 선택했으면 선택한 줄마다 앞에 공백 2칸을 넣는다.
- Shift+Tab은 바꾸지 않는다. 키보드 사용자가 입력칸을 빠져나가는 길이다.
- 읽기 전용 입력칸과 한글 조합 중에는 동작하지 않는다.

**바인드 표 넘침** (S8 Sync → 샘플로 테스트)
- 값 칸의 긴 문자열은 칸 안에서 줄을 바꾼다. 그래도 표가 칸보다 넓으면 표 안에서 가로로 스크롤한다.

**범위 밖**: 상태 체크·입력 정의의 바인드 표, 일반 입력칸(설명 등)의 Tab.

## 만드는 순서 (각 줄이 테스트 → 구현)

1. 들여쓰기 계산(Vitest): 커서 위치, 한 줄 선택, 여러 줄 선택.
2. `QueryEditor`·Sync 문장 입력칸(Vitest): Tab을 누르면 값이 바뀌고 포커스가 남는다. 읽기 전용은 그대로다.
3. 바인드 표(Vitest + Playwright 1440 / 1100 / 820px): 긴 값이 들어가도 표 오른쪽 끝이 칸 안에 있다.
