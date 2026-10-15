# P9c. System 편집 정리

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 358 · DB 통합 459, Frontend 421), `make e2e`(P0~P9b 60 + P9c 2 = 62)가 통과했다. E2E가 로컬 `REG`를 비우므로 실행 전 `make db-snapshot`, 실행 뒤 `make db-load-snapshot`으로 되돌렸다.

**문서와 달라진 점** (사용자 결정, spec·screens·api·erd·CONTEXT·implementation-plan에 반영, [ADR-0024](../adr/0024-owner-knox-id-free-input.md))
- System Owner는 Knox ID(= 포털 사용자 ID)를 입력한 그대로 저장한다. `V_HR_USER` 존재 검사(`UNKNOWN_USER`)를 없앴다. 이름·메일·"내 담당"은 지금처럼 HR에서 찾고, HR에 없는 ID는 ID 그대로 보이며 메일은 가지 않는다.
- S7 새 System 대화상자가 기본 정보 전체(Group\*, 이름\*, Code, Scope\*, 설명, 담당자(Knox ID))를 받는다. `POST /admin/systems`가 `ownerIds`를 같은 트랜잭션에 저장한다.
- Text의 `regex` 속성 이름을 "입력값 형식 검사"로 바꾸고(`V014`) 용도·예시 안내를 붙였다.
- S8 Input 속성 순서: 라벨 → 타입 → Input Key → 설명 → 필수 → 값 규칙 → 선행 연결 → 기본값. 기본값 출처는 값이 없으면 "없음"으로 보이고 비우는 버튼이 없다.
- 플러그인 인자에 [Input 값 넣기 ▾]를 두었다(`{{in.<key>}}` 후보 목록).

**구현 메모**
- Knox ID 정리(공백 제거, 빈 값·중복 제거, 50자)는 Backend `models/systems.OwnerIds`, Frontend `OwnerInput`(태그 입력, S7·S8 공용)이 같은 규칙으로 한다. 기존 담당자는 "이름 (ID)"로 보인다. 목록의 담당자 순서는 기존대로 ID 순이다.
- `users.missing`과 Frontend의 사용자 검색 호출이 없어졌다. `GET /users?q=`와 `UserSummary` 타입은 남아 있고 지금은 쓰는 곳이 없다.
- `{{in.<key>}}` 후보는 `definitionModel.templateCandidates`(공통 Section, Item Section이면 같은 Section, 다중 Button·자기 자신 제외)가 서버 `_bind_not_allowed`와 같은 규칙으로 고른다. 메뉴에서 고르면 칸 끝에 붙인다.
- E2E 창 높이를 900으로 올렸다(`e2e/playwright.config.ts`). dev-shell iframe이 800px 고정이라 기본 720에서는 길어진 S7 대화상자의 [저장]이 화면 밖으로 나가 P2·P9a 시나리오가 실패했다. 실제 포털은 iframe 높이 100%라 해당 없다.

**남은 일**
- 회사 DB에 `V014` 적용(P10 이관 문서).
