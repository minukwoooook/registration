# P6. 선후행 · Link/Prefill · 순차 등록

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 250 · DB 통합 280 · Frontend 257), `make e2e`(P0 5 + P1 4 + P2 5 + P3 4 + P4 6 + P4b 6 + P5 6 + P6 4)가 통과했다. S9 그래프를 Playwright로 열어 iframe 안에서 그려지는지 확인했다.

**문서와 달라진 점** (사용자 결정, spec·api·erd·implementation-plan에 반영)
- 누락 수에는 **필수 Link Input만** 센다. 필수가 아닌 Link의 선행 원인은 폼의 `linkIssues`로 안내만 한다(`missing`에는 없음).
- 등록 계획은 미등록 조상을 모두 담는다(중간 선행이 등록되어 있어도). DEACTIVATED는 등록된 것으로 본다. 발행 전·사용 중지 선행은 `unavailable`.
- 연결 원본은 선행의 **최신 발행 버전**에 있는 Input만(409 `SOURCE_NOT_FOUND`).
- 값 불러오기: Link는 `skipped: LINK`, 지금 선행 값이 있는 Prefill 칸은 `skipped: PREFILL`(칸마다). `skipped`에는 `item`이 항상 있다.
- 끊긴 연결의 후행 값은 지우지 않고 남긴다. 연결이 살아 있는데 선행 값이 비면 Link도 비운다.
- API: Draft Input의 `reuse: { mode, systemCode, inputKey }`(조회 시 `systemName`), `GET/PUT /admin/systems/{id}/predecessors`(409 `SELF`·`CYCLE`·`SCOPE_MISMATCH`·`LINK_IN_USE`), `dependents`, `GET /admin/graph`, `POST /registration-plans`, `POST /registrations`의 `origin`(`MANUAL`/`PREDECESSOR`), 폼의 `predecessors`(`registrationId`·`status`)·`linkIssues`, Draft 409 연결 사유(`PRED_NOT_LISTED` 등), 변경 요약 `REUSE_CHANGED`.
- 마이그레이션은 `V008`(SYS_DEP). 뒤 단계 번호를 하나씩 당겼다.
- `REG_VALUE.SRC_VALUE_ID`는 쓰지 않는다(값 저장이 행을 지우고 다시 넣어 FK가 선행 저장을 막음, erd.md).

**구현 메모**
- 순수 규칙은 `app/engine/link_rules.py`(타입 호환, 순환, 등록 계획 순서, `resolve`·`next_value`). 선행 Registration 찾기는 `app/services/link_sync.py`(저장소만 사용), 쓰기·연쇄·재계산은 `app/services/registrations.py`의 `_sync_own`·`sync_successors`다. 연쇄는 같은 후행에 두 번 닿으면 다시 동기화한다(그래프에 순환이 없어 끝남).
- 새 칸은 Link → Prefill → 기본값 순서로 채운다(생성, Item 추가). S4 입력 단계(`new-form`)도 Link·Prefill을 미리 보여준다.
- 선후행 저장소는 `app/repositories/predecessors.py`, 서비스·API는 `predecessors`, `registration_plans`.
- Frontend: S8 "선후행 · 연결" 탭(`DepsTab`)은 선행 목록을 바로 저장하고, Input 연결 표는 보기 전용이다(편집은 입력 정의 탭 속성 패널의 "선행 연결", 새 버전 필요). 후행이 참조하는 Input은 속성 패널에 표시하고 지울 때 확인한다. S9는 `features/graph`(React Flow + dagre, `?focus=`). S4 등록 계획은 `plan`·`step`을 URL에 두고, 하위 단계 줄과 선행 배지(`PredecessorBadges`)를 보여준다.
- React Flow attribution은 숨기지 않는다(Pro 전용 옵션).

**남은 일**
- 버전 일괄 적용 때의 Link 동기화는 P9 일괄 적용과 함께.
- Link 동기화로 바뀐 값을 `:in_*`로 참조하는 기본값 쿼리는 다시 채우지 않는다(생성 때는 Link 다음에 채움).
- 연결 원본의 Button 다중 여부가 선행의 새 버전에서 바뀌어도 기존 연결을 다시 검사하지 않는다.
- 허브의 선행 표시와 "후행 추천"은 P7. 의존 그래프에서 고립된 System은 한 열로 쌓인다(배치 개선 여지).

**다음 단계 전에 정할 것**: 없음(P7에 필요한 결정 항목 없음).
