# P9t. S3 허브 정리 (Project 정보 카드 · 남은 일 패널 · 등록 표)

**목표**: Project 허브(S3)를 더 직관적으로 만든다(사용자 요청, 2026-10-22). 화면에서 PM에게 필요 없는 것을 빼고, 한 가지 일을 한 곳에서 하게 한다. 백엔드·DB 변경은 없다.

**범위**
1. Project 정보 카드에서 관련 팀·팀별 과제명과 [관리] 링크를 뺀다. ADMIN은 기준 정보 화면의 일괄 관리를 쓴다. 허브용 팀 편집 대화상자(`TeamsAliasesDialog`)와 `canManageTeams`도 함께 지운다. 관련 팀·팀별 과제명 API와 기준 정보 화면은 그대로다.
2. 카드의 ⋯ 메뉴 [코드 변경]을 없애고, [편집] 대화상자에 Project Code 칸을 넣는다(Project NickName 아래, 신규 폼과 같은 순서). 코드가 바뀐 경우에만 기존 `PATCH /projects/{id}/code`를 함께 부른다. 다른 Project가 쓰는 코드면 칸 아래에 오류와 그 Project 링크를 보인다. 변경 이력이 남는다는 안내를 칸 아래에 둔다.
3. 남은 일 패널의 두 섹션은 항목 수와 상관없이 접힌 채 시작한다(집계 줄은 늘 보인다). 입력 필요 섹션 제목의 안내 문구를 "System이 Project에 등록되었으나 필수 정보가 입력되지 않았습니다. 클릭하여 목록을 확인하세요"로 바꾼다.
4. [+ Revision 추가] [+ System 추가]를 남은 일 패널 위, Project 정보 카드 바로 아래로 옮기고 두 버튼의 크기를 같게 한다.
5. Revision별 System 카드 제목 옆 "등록 N"을 뺀다(Project 공통 System 카드에는 없으므로).
6. 두 등록 표의 System 칸에서 "선행 …" 표시를 뺀다. 선행 정보는 S5 헤더와 S4에서 본다.

**범위 밖**: 백엔드, S4·S5, 남은 일 패널의 항목·정렬.

**테스트 (먼저 쓴다)**
- `ProjectInfoCard.test.tsx`: 관련 팀·팀별 과제명이 없다, ⋯ 메뉴에 [코드 변경]이 없다, 편집 대화상자에서 Project Code만 바꾸면 `/code`만, 다른 값도 바꾸면 `/code`와 PATCH 둘 다 부른다, 중복 코드면 오류와 링크를 보이고 PATCH를 보내지 않는다.
- `RemainingWork.test.tsx`: 섹션이 접힌 채 시작한다(항목 수와 무관), 집계 줄이 보인다, 새 안내 문구.
- `ProjectHubPage.test.tsx`: 두 버튼이 남은 일 패널 위에 있다, Revision별 카드에 "등록 N"이 없다.
- `HubSystemTable.test.tsx`: 선행 표시가 없다.

**통합 확인**: `make lint`, 프론트 테스트, 영향받는 e2e 문구, Playwright MCP로 1440 / 1100 / 820 px에서 S3.
