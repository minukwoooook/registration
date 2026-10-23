# P9zc. S5 불러오기·비교 문구

**이 단계 세션의 작업 순서** ([P9zb](P9zb-remaining-work-sections.md)가 `완료`된 뒤 시작한다)
1. 설계 문서([ui/screens.md](../ui/screens.md) → S5·S12, [spec.md](../spec.md))의 버튼 이름을 고친다(사용자 확인 2026-10-23).
2. 테스트를 먼저 쓰고 TDD로 고친다.
3. 통합 확인을 한다.
4. 결과를 보고하고 사용자 확인을 기다린다.
5. 확인을 받으면 커밋하고 `p9zc-done` 태그를 단 뒤, [progress.md](../progress.md)에서 P9zc를 `완료`로 바꾼다.

진행 기록: [progress/P9zc-s5-copy-compare-labels.md](../progress/P9zc-s5-copy-compare-labels.md)

**목표**: S5 헤더 버튼과 불러오기 대화상자에서 "등록"이라는 말을 뺀다.

**근거** (2026-10-23, 사용자 의견): "다른 등록에서 불러오기"의 "등록"이 어색하다. 한국어 "등록"은 행위로 읽혀 무엇에서 가져오는지 손에 잡히지 않는다. Scope와 관계없이 "다른 Project"로 통일한다. PR System은 대화상자 목록(`Project / Revision` 열)에서 Revision까지 고른다(같은 Project의 다른 Revision도 목록에 나온다).

**범위**: Frontend 문구만 바꾼다(동작·API 변경 없음).

| 곳 | 지금 | 바꿀 문구 |
|---|---|---|
| S5 버튼 | 다른 등록에서 불러오기 | 다른 Project에서 불러오기 |
| S5 버튼 | 다른 등록과 비교 | 다른 Project와 비교 |
| 불러오기 대화상자 제목 | 다른 등록에서 불러오기 | 다른 Project에서 불러오기 |
| 대화상자 설명 | 같은 System의 다른 등록에서 값을 가져옵니다. … | 같은 System을 추가한 다른 Project에서 값을 가져옵니다. 적용하면 화면에 채워지고, [저장]해야 반영됩니다. |
| 빈 목록 | 불러올 수 있는 등록이 없습니다 | 이 System이 다른 Project에 추가되어 있지 않아 불러올 값이 없습니다. |

**테스트 (먼저 쓴다)**
- `CopyDialog.test.tsx`: 대화상자 이름, 설명, 빈 목록 문구.
- `RegistrationPage.test.tsx`: 두 버튼 이름.
- e2e `p5/registration-extended`, `p9f/default-system`의 버튼·대화상자 이름.

**통합 확인**: `make lint`, `make test-frontend`. Playwright MCP(로컬 데이터)로 S5(P System, PR System) 헤더와 불러오기 대화상자를 1440 / 1100 / 820px에서 보고 버튼 줄이 넘치지 않는지, 콘솔 오류가 없는지 확인한다. e2e는 로컬 DB를 초기화하므로 사용자에게 묻는다.
