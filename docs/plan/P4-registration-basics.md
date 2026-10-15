# P4. Registration 기본: 생성 · 입력 폼 · 상태 엔진

**목표**: PM이 System을 추가하고 값을 입력하면 상태가 규칙대로 계산·저장된다. 시스템의 핵심 엔진을 이 단계에서 만든다.

**DB** (`V005`)
- `REGISTRATION`, `REG_ITEM`, `REG_VALUE`, `REG_VALUE_HIST`, `REG_EVENT_HIST`.

**Backend**
- **status engine** `compute_status(reg)`: 판정 우선순위, 누락 수(공통 필수, `MIN_ITEMS`, Item별 필수), 지원 기간 기본 종료일(PR·P MTO 규칙, KST), 상태가 바뀌면 저장 + `REG_EVENT_HIST`. Link 누락 판정은 자리만 두고 P6에서 채운다.
- **default resolver**: 값 칸이 생길 때 STATIC·QUERY 기본값을 채운다. `:in_*`가 비어 못 채운 칸은 저장 시 참조 값이 채워지고 칸이 비어 있으면 채운다. 옵션에 없는 기본값은 버리고 경고.
- `POST /registrations`(ORIGIN `MANUAL`, `changes` 포함), `GET /registrations/{id}/form`, `PATCH /registrations/{id}/values`(변경된 칸만, 정규식·옵션·4000바이트 검증, `REG_VALUE_HIST`), User Defined Item 추가·삭제(소프트 삭제, 같은 이름 재추가 시 복원), `PATCH /registrations/{id}`(지원 기간, 시작일 ≤ 종료일).
- 재계산 트리거: `CREATE`, `INPUT_CHANGE`, `ITEM_CHANGE`, `SUPPORT_PERIOD`, `MTO_CHANGE`, `REVISION_ADD`·`REVISION_DELETE`.
- 앞 단계 규칙 완성: 등록 건이 있는 System의 Scope 변경·삭제 409, 사용 중지 System은 신규 등록 불가, 미발행 System은 PM에게 숨김, Project·Revision 삭제 규칙(요청자가 지울 수 있는 건만 있으면 함께 삭제, `dryRun`).
- `GET /projects/{id}/system-candidates`(추천 없이 전체 목록, 등록 여부, 내가 담당), 허브의 공통 System·Revision 매트릭스에 등록 건 표시.

**Frontend**
- S4 기본판: 전체 System 표(이름 검색, Scope 필터, [전체 | 내가 담당], 등록된 System 흐리게) → 입력 단계(Registration 없이 폼) → 저장하면 생성 후 S5로 이동. 추천 카드와 등록 계획 패널은 P6·P7.
- S5 입력: 헤더(상태, 버전), 지원 기간(비우면 계산된 기본값·"MTO 미정" 표시), 공통 Section 폼, Sub Category Section의 Item 카드(아코디언, 접으면 요약·상태), "기본값" 배지, Input별 누락 표시, **변경 추적**(바뀐 칸만 전송), [저장].
- S3 허브: 공통 System 칩, Revision 매트릭스 칸(상태 배지, 빈 칸 `+ 추가` → System·Revision이 미리 선택된 S4).

**테스트 중점**: `compute_status`와 지원 기간 기본값은 표 기반 단위 테스트로 spec의 모든 경우를 덮는다(MTO 미정, Revision 없음, 미완료 종료, DEACTIVATED 우선 등).

**통합 테스트**
- 허브 빈 칸 `+ 추가` → S4 → 입력 단계 → 저장 → S5. 필수 2개 누락이면 INCOMPLETE, 누락 2다. 채우면 IN_PROGRESS가 되고 이벤트 이력이 남는다.
- 모든 필수에 기본값이 있는 System은 추가하자마자 IN_PROGRESS다(ADR-0012).
- Block Section `MIN_ITEMS=1`에서 Item이 없으면 누락 1. User Defined Item을 지웠다 같은 이름으로 다시 추가하면 값이 복원된다.
- 오늘을 MTO 다음 날로 고정하면 지원 종료일 기본값이 지나 DONE("미완료 종료" 포함)이 된다. MTO를 고치면 해당 PR Registration과 P Registration이 다시 계산된다.
- 두 브라우저에서 같은 Registration의 서로 다른 칸을 고쳐 저장하면 두 값이 모두 남는다(ADR-0017).
- 정규식 불일치, 4000바이트 초과는 400과 칸별 사유를 보여준다.

---
