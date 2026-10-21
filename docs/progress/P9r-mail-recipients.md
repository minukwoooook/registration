# P9r. 메일 수신자 묶음 · 허용 도메인 · PLM 이름 (완료 2026-10-21)

계획: [plan/P9r-mail-recipients.md](../plan/P9r-mail-recipients.md)

**한 일**
- 단계 등록, 문서(plan, implementation-plan, progress, spec 메일 수신자·Alias 문구, architecture) 수정.
- `app/mail.py`: 주소 검증(`valid_recipients`), 묶음(`group_mails`, `send_grouped`), `project_label`, `parse_domains`, `configure(link_base, allowed_domains)`. `send`는 `send_grouped`의 래퍼.
- `MAIL_ALLOWED_DOMAINS` 설정(기본 회사 3개), `docker-compose.yml`에 로컬용으로 `example.com` 추가.
- 호출부 3곳(알람 `alarms.run`, 입력 완료 `ready_mail.notify`·`_flush`, 상태 체크 `health._mail_owners`)을 수신자 모아 한 통으로 바꾸고 Alias 제거.
- 테스트: unit 25건(`test_mail_recipients.py`), db(`test_mail`, `test_alarms_api`, `test_ready_mail_api`, `test_health_api`)에 묶음·불허 도메인·PLM 이름 대체 추가. unit 389건, db 540건 통과.
- e2e `p7`·`p8` 기대값을 코드로 고침(p7·p8 8건 통과).

**남은 일**
- 없음.
