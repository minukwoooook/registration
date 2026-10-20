# P9p. System 입력 완료 알림 메일

계획: [plan/P9p-ready-mail.md](../plan/P9p-ready-mail.md)

## 한 일
- 단계 등록: 계획 파일, `implementation-plan.md`(다이어그램·단계 표), `progress.md` 행, `spec.md` 「입력 완료 알림」 절(2026-10-20).

- 메일 본문 결정: HTML, 맨 위 Direct Access URL, Input 값 표 전체, 200자 자르기, 민감 값 규칙 없음(2026-10-20). spec.md와 계획 파일에 반영.

- 구현(TDD): `engine/ready_mail.py`(판정·수신자·`render_body`, unit 14개), `services/ready_mail.py`(수신자 조회·건별 INSERT), `recompute()`가 이벤트 기록 전에 과거 `IN_PROGRESS` 이력을 확인해 호출, `mail.configure()`/`mail.default_link()`(앱 시작 때 `MAIL_LINK_BASE`), `repo.has_status_event()`. db 테스트 `test_ready_mail_api.py` 9개, `test_mail.py` 1개.
- 기존 `test_health_api.py`의 `mails()`가 모든 메일을 세어 setup의 입력 완료 메일 때문에 2개 실패했다. 상태 체크 메일(제목 `[상태 체크 오류]`)만 보도록 헬퍼를 좁혔다.
- 전체 회귀: backend unit 348, db 510(모두 통과) 확인 후 헬퍼 수정분 재실행, `make lint` 통과.

- 로컬 통합 확인(2026-10-20): 임시 System·Project로 저장 → 추가자·담당자에게 한 통씩 가는 것, 비웠다 채워도 늘지 않는 것을 확인하고 임시 데이터를 지웠다. SOC Project를 만들면 필수 입력이 없는 Default System마다 메일이 나가는 것을 발견했다.
- 묶음 결정(2026-10-20): Default System 자동 등록 건은 수신자별·Project/Revision별로 묶고, 묶음 메일은 System 이름 목록과 Project 허브 링크, 1건이면 건별 메일. spec.md와 계획 파일에 반영.

- 묶음 구현(TDD): `render_bundle_body`(공통 틀 `_page`), `services/ready_mail.bundled()`(자동 등록 구간에서 모았다가 정상 종료 때 수신자·Project/Revision별로 발송, 1건이면 건별), `services/defaults`의 세 진입점(`register_for_project`, `register_for_revision`, `apply`)에서 구간을 연다. unit 355, db 515 통과, 로컬 SOC Project 생성으로 묶음 1통 확인 후 임시 데이터 삭제.

## 남은 일
- 롤백 시 메일도 사라지는 것은 테스트하지 않았다(같은 트랜잭션이라 구조상 보장).
- 회사 메일 테이블이 HTML 본문을 그대로 받는다는 것은 사용자가 확인했다(발송에 문제없음). 테이블 구조가 다르면 `app/mail.py` 한 곳만 고친다(P10).
- 완료(2026-10-20): 사용자 확인 후 `p9p-done` 태그.
