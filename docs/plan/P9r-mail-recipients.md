# P9r. 메일 수신자 묶음 발송 · 허용 도메인 · PLM 이름

**목표**: 같은 내용의 메일은 수신자를 쉼표로 이어 한 통으로 보내고, 회사 도메인이 아닌 주소는 보내기 전에 수신자에서 뺀다. 메일의 Project 이름은 팀 Alias 대신 모든 팀에 같은 PLM 이름을 쓴다(사용자 결정, 2026-10-21).

**범위**
- 메일 adapter(`app/mail.py`)가 유일한 INSERT 경로이므로 주소 검증과 묶음은 거기에만 둔다. 호출부 4곳(알람 `alarms.run`, 입력 완료 `ready_mail.notify`·`_flush`, 상태 체크 `health._mail_owners`)은 수신자 목록을 모아 한 번에 넘긴다.
- 수신자 `RECIPIENT`는 `"a@samsung.com, b@partner.samsung.com"`처럼 `, `로 이은 문자열이다(회사 메일 인프라가 그대로 다중 수신으로 처리). 한 사용자의 EMAIL 컬럼에 쉼표로 여러 주소가 있어도 풀어서 각각 검증한다.
- 허용 도메인은 `samsung.com`, `partner.sec.co.kr`, `partner.samsung.com` 세 개이고 **정확히 일치**만 허용한다(서브도메인 `x@mail.samsung.com`, 유사 도메인 `evil-samsung.com`, 형식 오류는 제거). 설정은 `MAIL_ALLOWED_DOMAINS`(쉼표 구분)이고 기본값이 이 세 개라 설정을 빠뜨리면 외부로 나가지 않는다. 허용 주소가 하나도 없으면 INSERT하지 않는다.
- 같은 (제목, 본문)은 한 통이다. 수신자끼리 주소가 서로 보이는 것은 의도다. 사용자 단위 발송 기록(`NOTI_LOG`, 입력 완료 "Registration당 1회")은 그대로다.
- Project 이름: `PLM_NAME`, 비면 `PLM_PROJECT_CODE`, 그것도 비면 `PROJECT_NAME`. 화면의 Team Alias 표시(알람 규칙의 "다음 발송" 라벨 포함)는 바꾸지 않는다.
- `RECIPIENT` 컬럼 타입·길이는 회사 환경(CLOB)에서 사용자가 맞춘다. DDL은 바꾸지 않는다.
- 알람 잡 응답 `sent`는 보낸 메일(행) 수다.

**테스트 (먼저 쓴다)**
- `backend/tests/unit`: 주소 검증(세 도메인 통과, 외부·서브도메인·유사 도메인·`@` 둘·공백·세미콜론·None 제거, 대소문자 무시, 중복 제거), 묶음(같은 제목·본문은 한 묶음, 다른 본문은 분리), PLM 이름 대체 순서.
- `backend/tests/db`: `test_mail.py`(다중 주소 한 행, 일부 허용, 전부 불허면 행 없음), 알람(Alias가 있어도 제목은 PLM 이름, 같은 Project 수신자 한 행, 불허 사용자는 `NOTI_LOG`만 남음, `sent` = 행 수), 입력 완료(`notify`·`_flush` 묶음, 1회 유지), 상태 체크(Owner 한 행). 기존 Alias 테스트 둘은 새 규칙으로 바꿔 쓴다.
- 설정 `MAIL_ALLOWED_DOMAINS` 파싱. 테스트와 로컬은 `example.com`을 허용 목록에 더한다.

**통합 확인**
- 기본 도메인 설정으로 외부 도메인 사용자의 알림이 `DEV_MAIL_OUTBOX`에 쌓이지 않고 같은 알림의 수신자가 한 행에 묶이는지 로컬에서 본다.
- E2E(`p7`, `p8`)는 `RECIPIENT`를 행 단위로 읽으므로 기대값을 고치고, 로컬 DB를 초기화하므로 돌릴지 사용자에게 묻는다.
