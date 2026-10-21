# P9q. PR 선행 → P 후행 등록 안내 · 선행 배지 개선

**목표**: Revision별 System(PR)을 Project 공통 System(P)의 선행으로 지정할 수 있게 한다. 이 관계는 **등록 안내 전용**이다. Input 연결(Link/Prefill)은 하지 않고, 그 Project의 Revision마다 선행이 등록되어 있는지 안내한다. 예: POM(PR, Revision별 담당자) → Portal(P, Project 대시보드, Revision Tab은 그 Revision의 POM이 필요). 함께 S5 선행 배지의 문구와 동작을 고친다(사용자 결정, 2026-10-21). 규칙은 [spec.md](../spec.md) → PR 선행 → P 후행, 결정은 [ADR-0029](../adr/0029-pr-predecessor-of-p-guidance-only.md).

**범위**
- ADMIN: PR→P 선행 지정 허용. PR→P Input 연결은 Draft 저장·발행에서 409 `LINK_PR_TO_P`. Scope 변경으로 PR→P Input 연결이 생기면 409(관계만 있으면 허용).
- 판정: 후행 P Registration의 Project의 **Revision마다** 선행 Registration이 있는지. DEACTIVATED는 등록됨.
- S4 선행 확인·순차 등록: P 대상이면 선행 PR을 미등록 Revision마다 한 단계로(`POM(EVT1) → POM(EVT2) → Portal`). Revision이 없으면 안내 한 줄만. PR 대상의 연쇄에 P가 끼면 고른 Revision만. 순차 등록 URL의 단계를 `systemId:revisionId`로.
- S5: 선행 배지 개선(모든 선행), PR→P 집계 배지와 팝오버, 미등록 Revision 안내 줄.
- 허브: 남은 일 '추가 필요'에 미등록 Revision 줄(S1 집계 제외).
- S4 추천: 새 사유 `PREDECESSOR_OF_REGISTERED`(`<후행>의 선행 시스템`). 추천 카드 접기(기본 접힘, 모든 추천).
- 추천 규칙 3(선행 등록됨 → 후행 추천)은 PR→P에서 "어느 Revision에든 등록됨"을 근거로 한다.
- 알람 메일: Portal 알람의 선행 줄에 POM 미등록 Revision과 링크.
- 등록할 수 없는 선행(미발행·사용 중지): S5 배지에만 "등록할 수 없음", 버튼·안내 줄·남은 일·추천 없음.
- 안내 대상 제외: 후행이 DONE·DEACTIVATED, 마감된 Project.

**테스트 (먼저 쓴다)**
- unit: link_rules/draft_validator `LINK_PR_TO_P`; Revision별 판정 함수; plan_order가 (System, Revision) 노드로 1-1/1-2/1-3·연쇄(E8); recommend 규칙 4(후행 DONE·DEACTIVATED 제외, 등록 불가 선행 제외)와 규칙 3의 PR→P; merge 순서.
- db: PUT predecessors PR→P 200; Draft PR→P 연결 409; Scope 변경 409/허용; registration-plans 응답; form·system-candidates의 PR→P `revisions`; hub 남은 일 줄과 S1 `dueSoon` 불변; 알람 메일 본문.
- Vitest: PredecessorBadges(라벨, `+ 추가` 링크, S4에선 비활성, 등록할 수 없음, PR→P 집계·팝오버); S4 순차 등록 URL에 같은 System 두 Revision·한 단계만 제외; S4 선행 확인 Revision별 체크박스와 Revision 0개 안내; S4 추천 카드 접기; S5 안내 줄; 허브 남은 일 줄; PropertyPanel 연결 후보에서 PR 선행 제외; DepsTab 문구.
- 기존 SCOPE_MISMATCH 테스트(선행 지정 거부)는 허용으로 바뀐다.

**통합 확인 (e2e)**: Portal 추가 → POM(EVT1)·POM(EVT2) 순차 등록 → Portal S5 배지 `2/2 등록`; Revision EVT3 추가 → 허브 남은 일·Portal S5 안내 → [등록하러 가기] → POM·EVT3 S4. E2E는 로컬 DB를 초기화하므로 돌리기 전에 묻는다.

