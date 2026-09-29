# 이력은 Input 값 변경과 Registration 이벤트로 한정

**결정**: 이력은 두 테이블에만 남긴다. `REG_VALUE_HIST`(값 변경)와 `REG_EVENT_HIST`(생성, 상태, 버전, 비활성화, 지원 기간, Item 추가·삭제)다. 여기에 `PROJECT_CODE_HIST`와 `REVISION_NAME_HIST`만 예외로 둔다. 외부 시스템이 Project Code와 Revision 이름으로 우리 데이터를 조회하기 때문이다. ADMIN이 Registration을 삭제하면 그 건의 이력도 함께 지워진다.

**근거**: 이력의 목적은 문제가 생겼을 때 추적하는 것이다. 모든 테이블을 기록하는 범용 AUDIT_LOG는 이 목적에 비해 과하다. System 정의의 변경 추적은 System Version이 대신한다.
