# P9zn. 화면 용어: 추가 · 등록 완료 — 진행 기록

계획: [plan/P9zn-add-and-registered-wording.md](../plan/P9zn-add-and-registered-wording.md)

## 한 일
- 2026-11-02: 단계 등록(계획 파일, implementation-plan.md, progress.md). 설계 문서 수정안을 사용자에게 보임.
- 2026-11-02: 결정 1~4 추천안 확정(사용자). CONTEXT.md, spec.md, ui/screens.md, ui/style.md, api.md 수정, ADR-0032 추가, 계획 파일 범위 표 채움.

- 2026-11-02: TDD로 문구 변경(계획 파일 범위 표). backend(메일·알람·오류 메시지), `V020` 마이그레이션(`R_CODE` 표시명), frontend PM 화면과 ADMIN 상태 관련 문구, e2e 기대 문구, 문서 제목을 가리키는 코드 주석. 새 테스트: 알람 메일의 선행 상태 "등록 완료", S4 체크 해제 경고, S5 삭제 제목·비활성화 안내, 변경 이력 "추가 방식", S12 빈 비교, S6 요약 설명, 오류 메시지. `make lint` 통과.

## 문서와 달라진 점
- S5 선행 배지 툴팁은 수정안의 "<이 System 이름>이 기다리는 값 N칸" 대신 "이 선행에서 받을 값 N칸"으로 했다(배지 컴포넌트에 현재 System 이름이 없어 새 prop 없이 뜻이 분명한 문구). screens.md에 반영.
- S5 삭제 확인 제목은 조사가 맞도록 `이 Project(의 <Revision>)에서 <System>을(를) 삭제할까요?` 형태로 했다(예: "이 Project의 EVT1에서 Bus Config를 삭제할까요?").
- 변경 이력의 생성 줄은 "추가: <경로>" 대신 "추가 방식: <경로>"(경로 이름 "직접 추가"와 겹치지 않게).
- 상태 표시명은 DB `R_CODE`에도 있어 `V020`을 추가했다.

- 2026-11-02: 전체 테스트 통과(backend unit 466, db 572, frontend 766). InputsTab 1건은 알려진 antd 대화상자 flake라 단독 재실행에서 통과.

- 2026-11-02: 로컬 `REG`를 스냅샷으로 백업한 뒤 이 체크아웃으로 `make up`. 브라우저 확인: S1, S3, S4(Revision별 System 선택 포함), S5(변경 이력 "추가 방식", 삭제 확인 제목), S6, S12를 1440px에서, S1·S4는 820px, S3는 1100px에서 확인. 바꾼 문구가 모두 보이고 레이아웃이 깨지지 않음. 다른 체크아웃(dryforge)의 작업은 이 단계에 반영하지 않음(사용자 결정).

- 2026-11-02: 전체 e2e 85개 통과(사용자 확인 후 실행, 로컬 `REG` 초기화). 초기화로 이 체크아웃의 `V020`까지 적용되어 `R_CODE` IN_PROGRESS가 '등록 완료'.

- 2026-11-03: 사용자 확인으로 완료. progress.md 열린 항목에 "회사 DB에 `V020` 적용" 추가.

## 남은 일
- 없음.
- 완료 시 progress.md 열린 항목에 "회사 DB에 `V020` 적용" 추가.
