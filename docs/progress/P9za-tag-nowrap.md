# P9za. 태그 줄바꿈 막기

계획: [plan/P9za-tag-nowrap.md](../plan/P9za-tag-nowrap.md)

## 한 일

- 2026-10-23: 사용자 요청으로 단계를 등록하고 계획 파일을 썼다.
- 2026-10-23: TDD — `OverviewTables.test.tsx`(System 기준 보기 Scope 태그), `DefaultsPage.test.tsx`(Scope 태그)에 `white-space: nowrap` 기대를 넣어 실패를 확인한 뒤, `OverviewTables`의 `chipTag`와 `DefaultsPage`의 `chip`에 `whiteSpace: "nowrap"`을 더했다.
- 통합 확인: `make lint` 통과, `make test-frontend` 600 통과. Playwright MCP(로컬 snapshot 데이터) 820px에서 S1 System 기준 보기의 Scope 태그 6개가 모두 한 줄(`nowrap`), 가로 넘침·콘솔 오류 없음. S10은 snapshot에 기본 System이 없어 화면에 태그가 없었다(테스트로 확인).

## 문서와 달라진 점

없음.

## 남은 일

없음. 2026-10-23 사용자 확인 후 progress.md에서 P9za를 완료로 바꾸고 커밋하고 `p9za-done` 태그를 달았다.
