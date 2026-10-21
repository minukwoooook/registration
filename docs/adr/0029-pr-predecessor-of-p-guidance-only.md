# PR 선행 → P 후행은 등록 안내 전용이다

**배경**: POM(PR)은 Revision별 담당자를, Portal(P)은 Project 대시보드를 관리한다. Portal은 POM이 있어야 동작하고 Portal의 Revision Tab은 그 Revision의 POM이 필요하다. 지금까지 PR→P 선행은 금지였다. 금지 이유는 Input 연결에서 어느 Revision 값을 쓸지 정할 수 없다는 것이었다.

**결정**:
- PR 선행 → P 후행 관계를 허용한다. 이 관계에서는 Input 연결(Link/Prefill)을 할 수 없다.
- 그 Project의 Revision마다 선행이 있어야 한다고 보고, 없는 Revision마다 S4 순차 등록, S5, 허브 남은 일, S4 추천, 알람 메일에서 안내한다. 막지는 않는다([ADR-0011](0011-predecessor-warn-and-sequential-flow.md)).
- 필요 없는 Revision은 선행을 추가해 비활성화하면 안내가 사라진다(별도 "해당 없음" 표시는 두지 않는다).

## Considered Options
- **"어느 Revision에든 있으면 충족"**: 기각. Portal의 Revision Tab은 Revision마다 POM이 필요하다.
- **PR→P Link를 대표 Revision(최신 등) 값으로 허용**: 기각. 어느 Revision인지가 시간에 따라 바뀌어 값이 예고 없이 달라진다.
- **관계 없이 System 설명에만 적기**: 기각. 등록 시점과 Revision 추가 시점에 안내가 없다.
- **'해당 없음' 표시 신설**: 기각(사용자 결정). 비활성화로 충분하다.

## Consequences
- 선행 판정이 (System, Revision) 단위가 된다. 순차 등록에서 같은 System이 Revision마다 여러 단계로 나온다.
- Scope 변경 검사는 관계가 아니라 PR→P Input 연결을 막는다.
- 안내 대상이 Revision 수만큼 늘 수 있다. S4 추천 카드는 기본으로 접는다.
