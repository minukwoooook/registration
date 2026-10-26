# P9zd. S1 필터 범위 정리

계획: [plan/P9zd-s1-filter-scope.md](../plan/P9zd-s1-filter-scope.md)

## 한 일

- 2026-10-26: 사용자 UX 리뷰(필터 기준이 없어 보임, 영향 범위가 제각각)로 단계를 등록했다. C안(컨트롤을 위로, 아래 전부가 따름), 검색은 알림 제외, 배너 이름 뒤에 범위, 탭도 위로, 그룹 표시 제거, 팀·상태 토글을 사용자가 정했다. spec.md(등록 현황 페이지), screens.md S1, style.md, api.md를 고치고 ADR-0030을 썼다.

- 2026-10-26: Backend TDD — `test_overview_api.py`의 "그룹 필터는 알림을 건드리지 않는다" 테스트를 "알림이 그룹·System 필터를 따른다"로 바꿔 실패를 확인한 뒤 `services/overview.py`에서 알림을 보이는 System(`shown`)과 `system_id`로 거른다.
- 2026-10-26: Frontend TDD(첫 배치, 뒤에 바뀜) — `AlertBar`는 `team` 대신 `scope`(걸린 범위 이름 목록)를 받아 "Project 알림" 뒤에 회색(`C.muted`)으로 `· 내 팀 · Power 그룹 · Perf`를 붙인다. `OverviewPage`는 컨트롤 패널(탭 + 필터 행)을 요약 위로 옮기고, 상태·팀을 Segmented(`name`을 따로 줘야 두 토글의 radio가 서로 묶이지 않는다)로, System 축 앞에 구분선·"System 범위"·`›`를 둔다. 그룹 표시(`meta`)는 없앴다. `Panel`의 `children`은 선택으로(컨트롤 패널은 표가 없다). e2e `p9a/system-group`의 그룹 표시 확인을 배너 범위로 바꿨다.
- 주의: `AlertBar.tsx`·`AlertBar.test.tsx`를 Bash(Python)로 고쳤다(규칙 위반, 테스트 먼저 → 실패 확인 → 구현 순서는 지켰다). 이후 코드 파일은 Edit로만 고쳤다.
- 통합 확인: `make lint` 통과, `make test-frontend` 604 통과, `make test-unit` 427 통과, `make test-db` 549 통과. Playwright MCP(로컬 데이터, pm01)로 1440 / 1100 / 820px에서 탭·필터가 요약 위, 토글 선택 상태, 내 팀 + 미분류에서 배너 "Project 알림 · 내 팀 · 미분류"와 알림이 걸러지는 것을 확인했다. 콘솔 오류 없음. e2e는 돌리지 않았다(로컬 DB 초기화).

- 2026-10-26: 사용자 피드백 "필터·요약·알림·표 섹션이 모두 별개로 보인다"로 배치를 다시 잡았다. 시안 세 번(① 컨트롤 패널을 요약 위에 따로 → ② 한 패널에 탭·필터를 맨 위 → ③ 탭만 위, 필터 행은 알림 아래 표 바로 위) 끝에 ③으로 확정했다. 각 시안은 `OverviewPage.test.tsx`의 순서 테스트를 먼저 고쳐 실패를 확인한 뒤 바꿨다. `Page.tsx`에 `FilterRow`를 꺼내 `Panel`과 S1이 함께 쓰고, `page.css`에서 패널 안의 요약(`.reg-panel > .reg-stats`: 테두리 없음, 옅은 회색 바탕, 숫자 22px)과 알림(`.reg-panel > .reg-notice`: 폭 전체 띠)을 그린다. `Panel`의 `children`은 다시 필수로 되돌렸다. screens.md S1, style.md(목록 화면 순서, 요약 패널, 알림 배너), spec.md를 확정 배치로 고치고 ADR-0030을 `0030-s1-one-panel-filters-scope.md`로 이름과 내용을 바꿨다(기각한 시안을 Considered Options에 적음).
- 통합 확인(확정 배치): `make lint` 통과, `make test-frontend` 604 통과(backend는 앞의 실행 뒤 바뀌지 않음). Playwright MCP로 1440 / 1100 / 820px, 콘솔 오류 없음.

## 문서와 달라진 점

없음.

## 남은 일

- 없음. 2026-10-26 사용자 확인 후 progress.md에서 P9zd를 완료로 바꾸고 커밋하고 `p9zd-done` 태그를 달았다.
- 바뀐 e2e(`p9a/system-group`)와 S1을 보는 e2e(p7, p9d, p9e, p9w, p9z)는 돌리지 않았다(로컬 DB 초기화). 다음 e2e 전체 실행 때 확인한다.
