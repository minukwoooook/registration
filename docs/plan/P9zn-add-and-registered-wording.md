# P9zn. 화면 용어: 추가 · 등록 완료

**이 단계 세션의 작업 순서** ([P9zk](P9zk-s8-settings-and-review.md)가 `완료`된 뒤 시작한다)
1. 설계 문서([CONTEXT.md](../../CONTEXT.md), [spec.md](../spec.md), [ui/screens.md](../ui/screens.md), [ui/style.md](../ui/style.md), [api.md](../api.md))를 고치고 ADR을 추가한다(사용자 확인 후).
2. 테스트를 먼저 쓰고 TDD로 문구를 바꾼다.
3. 통합 확인을 한다.
4. 결과를 보고하고 사용자 확인을 기다린다.
5. 확인을 받으면 커밋하고 `p9zn-done` 태그를 단 뒤, [progress.md](../progress.md)에서 P9zn을 `완료`로 바꾼다.

진행 기록: [progress/P9zn-add-and-registered-wording.md](../progress/P9zn-add-and-registered-wording.md)

**목표**: PM 화면에서 "등록"이 세 가지 뜻(Registration 생성, Registration 한 건, IN_PROGRESS)으로 섞여 쓰이지 않게 한다.
- Registration을 만드는 일은 **추가**, Registration이 없는 곳은 **추가 전**이라고 쓴다(CONTEXT.md에 이미 있는 규칙을 끝까지 적용).
- IN_PROGRESS의 화면 표시명을 "입력 완료"에서 **등록 완료**로 바꾼다.
- Registration 한 건은 상황에 맞는 말로 부른다: S5는 System 이름(삭제·비활성은 "이 Project에서"를 붙임), S12는 Project, 건수는 "건".

**근거** (2026-11-02, 사용자 결정): "입력 필요 → 입력 완료"로는 System 추가가 끝났는지 드러나지 않는다. "추가 필요 → 추가 → 입력 필요 → 등록 완료"로 PM 흐름을 한 줄로 읽히게 한다. Registration 한 건을 부르는 말은 세 후보(상황에 맞는 말, "추가 건", "Registration") 중 상황에 맞는 말을 골랐다. P9zc에서 "다른 등록" 대신 "다른 Project"를 쓴 것과 같은 방향이다.

**범위**: 화면·메일·오류 메시지 문구만 바꾼다. 상태 코드(`IN_PROGRESS` 등), API 필드, DB, 동작은 바꾸지 않는다.

문서는 결정 1~4 추천안대로 고쳤다(사용자 확인 2026-11-02, [ADR-0032](../adr/0032-pm-wording-add-and-registered.md)). 바꿀 문구(`frontend/src` 기준 경로):

**상태 표시명**
| 곳 | 지금 | 바꿀 문구 |
|---|---|---|
| `components/statusText.ts` (모든 상태 배지) | 입력 완료 | 등록 완료 |
| `overview/OverviewTables.tsx` 열·진행 막대·System 기준 요약 | 입력 완료 | 등록 완료 |
| `overview/OverviewPage.tsx` 요약 패널 칸 | 입력 완료 | 등록 완료 |
| `registrations/RegistrationPage.tsx` 저장 결과 | ✓ 저장했습니다 · 입력 완료 상태입니다 | ✓ 저장했습니다 · 등록 완료 상태입니다 |
| `health/HealthPage.tsx` 설명 | …정상에는 체크 쿼리 없는 입력 완료 포함 | …정상에는 체크 쿼리 없는 등록 완료 포함 |
| `systems/PivotTab.tsx` (ADMIN) | 입력 완료만 | 등록 완료만 |
| `systems/PropertyPanel.tsx` 기본값 안내 (ADMIN) | 기본값으로 채워진 칸도 입력 완료로 인정됩니다. | 기본값으로 채워진 칸도 채운 것으로 봅니다. |
| backend `services/ready_mail.py` 제목 | [입력 완료] … | [등록 완료] … |
| backend `engine/ready_mail.py` 본문 | 입력 완료 시각, 배지 "입력 완료", "입력이 완료되었습니다.", "System 입력이 처음 완료되면 자동으로 발송되는 메일입니다." | 등록 완료 시각, 배지 "등록 완료", "등록이 완료되었습니다.", "System이 처음 등록 완료되면 자동으로 발송되는 메일입니다." |
| DB `R_CODE` (`REG_STATUS`/`IN_PROGRESS`의 `CODE_NAME`, `/lookups`가 돌려준다) | 입력 완료 | 등록 완료 (`V020__registered_status_name.sql`) |
| backend `services/alarms.py` 상태 표시 | 입력 완료 | 등록 완료 |

**Registration 생성 → 추가**
| 곳 | 지금 | 바꿀 문구 |
|---|---|---|
| `registrations/SystemAddPage.tsx` 사용법 | 등록할 System을 고르세요. … 저장해야 등록됩니다. | 추가할 System을 고르세요. … 저장해야 추가됩니다. |
| 〃 입력 단계 안내 | 아직 저장 전입니다. 저장해야 등록됩니다 | 아직 저장 전입니다. 저장해야 추가됩니다 |
| 〃 저장 버튼 | 저장하고 등록 | 저장하고 추가 |
| 〃 목록 머리 | 이미 등록된 System은 흐리게 | 이미 추가된 System은 흐리게 |
| 〃 Scope 필터·열 | 등록 단위, 등록 단위 전체 | 추가 단위, 추가 단위 전체 |
| 〃 상태 열 제목(Revision 없음) | 등록 | 상태 |
| 〃 패널 안내 | Project 전체에 한 번 등록합니다 / Revision마다 따로 등록합니다 | Project 전체에 한 번 추가합니다 / Revision마다 따로 추가합니다 |
| 〃 선행 | 함께 등록, 등록할 수 없음, N/M 등록, …함께 등록할 수 없습니다 | 함께 추가, 추가할 수 없음, N/M 추가, …함께 추가할 수 없습니다 |
| 〃 PR 안내 | Revision이 생기면 Revision마다 등록이 필요합니다 | Revision이 생기면 Revision마다 추가해야 합니다 |
| 〃 경고 | …체크 N건을 해제하고 등록했습니다 | …체크 N건을 해제하고 추가했습니다 |
| `components/PredecessorBadges.tsx` | 등록할 수 없음(…), N/M 등록 ▾ | 추가할 수 없음(…), N/M 추가 ▾ |
| `registrations/PredecessorDialog.tsx` | <이름>: 등록할 수 없음 (…) | <이름>: 추가할 수 없음 (…) |
| `registrations/RegistrationPage.tsx` 안내 줄 | EVT2에 POM이 등록되지 않았습니다(…) [등록하러 가기 →] | EVT2에 POM이 추가되지 않았습니다(…) [추가하러 가기 →] |
| 〃 자동 안내 | 이 System은 기본 System으로 자동 등록되었습니다 | 이 System은 기본 System으로 자동 추가되었습니다 |
| `registrations/InputForm.tsx` | 입력 항목이 없는 System입니다. 등록만으로 완료됩니다. / [<선행> 등록 →] | 입력 항목이 없는 System입니다. 추가만으로 등록 완료됩니다. / [<선행> 추가 →] |
| `projects/ProjectHubPage.tsx` | Project에 한 번 등록하는 System / 등록된 공통 System이 없습니다 / 개발 차수마다 등록하는 System | Project에 한 번 추가하는 System / 추가된 공통 System이 없습니다 / 개발 차수마다 추가하는 System |
| `projects/RevisionHeaders.tsx` | …Revision을 추가한 뒤 등록하세요 / Revision별로 등록된 System이 없습니다 | …Revision을 추가한 뒤 System을 추가하세요 / Revision별로 추가된 System이 없습니다 |
| `projects/hubRows.ts` 삭제 확인 | 등록된 System N건과 입력값도… | 추가된 System N건과 입력값도… |
| `projects/RemainingWork.tsx` | 등록 기한이 다가왔거나, 선행 시스템이 없습니다 | 추가 기한이 다가왔거나, 선행 시스템이 없습니다 |
| `overview/OverviewPage.tsx` 결과 수 | <System>가 등록되었거나 추가 필요인 Project N건 | <System>가 추가되었거나 추가 필요인 Project N건 |
| `systems/DefaultsTab.tsx` 알람 설명 (ADMIN) | Milestone 도래 전에 미등록·입력 필요 건을 메일로 알림 | Milestone 도래 전에 추가 전·입력 필요 건을 메일로 알림 |
| backend `services/registrations.py`, `registration_plans.py` | 등록 대상을 확인하세요 / 사용 중지된 System은 새로 등록할 수 없습니다 / 이미 등록된 System입니다 | 추가할 대상을 확인하세요 / 사용 중지된 System은 새로 추가할 수 없습니다 / 이미 추가된 System입니다 |

**Registration 한 건 → 상황에 맞는 말**
| 곳 | 지금 | 바꿀 문구 |
|---|---|---|
| `registrations/RegistrationPage.tsx` 삭제 확인 제목 | 이 등록을 삭제할까요? | <System>(<Revision>)을 이 Project에서 삭제할까요? |
| 〃 삭제 확인 본문 | 이 등록의 값을 Link로 받는 후행 N건은… | <System>의 값을 Link로 받는 후행 N건은… |
| 〃 삭제 불가 | 직접 입력하거나 불러온 값이 있는 등록은 ADMIN만… | 직접 입력하거나 불러온 값이 있는 System은 ADMIN만… |
| 〃 비활성화 확인 | 비활성인 등록은 지원 대상에서 빠집니다. … | 비활성화하면 이 Project의 지원 대상에서 빠집니다. … |
| `components/PredecessorBadges.tsx` 툴팁 | 이 등록이 기다리는 값 N칸 | 이 선행에서 받을 값 N칸 |
| `registrations/RegistrationHistory.tsx` | 등록 생성: <경로> | 추가 방식: <경로> (경로가 "직접 추가"라 "추가: 직접 추가"는 겹친다) |
| `systemView/SystemViewPage.tsx` | 등록 목록 · N / 행 = 이 System의 등록 건 전체 / 비교할 등록을 고르세요 / 비교할 등록을 추가하세요 / 값을 누르면 그 등록의 입력 화면 | Project 목록 · N / 행 = 이 System을 추가한 Project·Revision 전체 / 비교할 Project를 고르세요 / 비교할 Project를 추가하세요 / 값을 누르면 그 Project의 입력 화면 |
| `health/HealthPage.tsx` | 상태별 등록 건수 / 필수 입력이 빈 등록 / 등록 건 기준 · … | 상태별 건수 / 필수 입력이 빈 건 / 추가된 System 기준 · … |
| `overview/OverviewPage.tsx` 요약 패널 이름(aria) | 등록 요약 | 현황 요약 |
| backend `services/registrations.py` | 비활성인 등록은 수정할 수 없습니다 | 비활성인 System은 수정할 수 없습니다 |

**그대로 둠**: Item 카드의 "입력 필요 N / 입력 완료"(Item 단위), "이미 등록된 Project"(Project), "등록된 플러그인", 알람 메일 `[등록 알림] … 등록을 확인해 주세요`·" · 등록: <링크>", ADMIN의 명사 문구("옛 버전을 따르는 등록 N건", "등록 수", "이 Project에 등록 없음", 기본 구성 화면의 "자동 등록").

**코드 주석**: 이름을 바꾼 문서 제목(`spec.md → 등록 현황 페이지`, `입력 완료 알림`, `screens.md → S1 등록 현황`)을 가리키는 주석도 새 제목으로 고친다.

**테스트 (먼저 쓴다)**
- Vitest: 위 문구를 확인하는 각 화면 테스트(`OverviewTables`, `OverviewPage`, `RegistrationPage`, `InputForm`, `SystemAddPage`, `PredecessorBadges`, `ProjectHubPage`, `HealthPage`, `SystemViewPage` 등)의 기대 문구를 먼저 바꾼다.
- backend: 완료 메일 제목·본문, 알람 메일 상태 표시, 오류 메시지 테스트.
- e2e: 문구로 요소를 찾는 시나리오.

**통합 확인**: `make lint`(문서 제목을 바꾸므로 링크 확인 포함), `make test-backend`, `make test-frontend`. Playwright MCP(로컬 데이터)로 S1, S3, S4, S5, S6, S12에서 바뀐 문구와 줄 넘침, 콘솔 오류를 확인한다. e2e는 로컬 DB를 초기화하므로 사용자에게 묻는다.
