# P9p. System 입력 완료 알림 메일

**목표**: Registration이 처음 입력 완료(`IN_PROGRESS`)가 되면 관계자에게 알림 메일을 보낸다. 규칙은 [spec.md](../spec.md) → 입력 완료 알림이다(사용자 결정, 2026-10-20).

**범위**
- 대상: Registration당 **최초 1회**. `IN_PROGRESS`로 간 STATUS 이력(`R_REG_EVENT_HIST`)이 아직 없을 때 `IN_PROGRESS`가 되는 경우다. 생성 즉시 `IN_PROGRESS`인 경우도 포함한다. `INCOMPLETE`로 갔다가 다시 입력 완료가 되거나, `DONE`·`DEACTIVATED`에서 돌아와도 다시 보내지 않는다.
- 수신자(중복 제거, 본인 제외 안 함)
  - 일반 System(`ORIGIN` ≠ `DEFAULT_SYS`): System을 추가한 사람(`R_REGISTRATION.CREATED_BY`) + System Owner(`SYS_OWNER`).
  - Default System(`ORIGIN = DEFAULT_SYS`): Project를 추가한 사람(`R_PROJECT.CREATED_BY`) + System Owner. Revision 생성 때 자동 등록된 PR System도 Revision을 추가한 사람이 아니라 Project를 추가한 사람이다.
  - `V_HR_USER`에 없거나 메일 주소가 비면 건너뛴다(알람·상태 체크 메일과 같다).
- 발송: 상태 변경을 기록하는 `recompute()`와 같은 트랜잭션에서 건별로 `mail.send()`한다. 롤백되면 메일도 없다. 버전 일괄 적용·Link 동기화로 여러 건이 바뀌면 건마다 한 통씩 보낸다.
- 묶음(사용자 결정, 2026-10-20): Default System 자동 등록(Project 생성, Revision 생성, 기존 Project에 적용)으로 만들자마자 입력 완료가 된 건은 수신자별·Project/Revision별로 한 통에 묶는다. 한 수신자에게 1건뿐이면 건별 메일이다. 묶음 메일은 System 이름 목록만 담고(입력 값 없음) 바로가기는 Project 허브(`/projects/{id}`)다. 구현은 자동 등록 진입점(`defaults`)이 묶음 구간을 열고, 그 안의 `recompute()`가 보낼 건을 모아 두었다가 구간이 끝날 때 한 번에 보낸다.
- 링크: 메일 adapter(`app/mail.py`)가 `MAIL_LINK_BASE`를 설정에서 한 번 읽어 두고 `mail.link()`가 쓴다. `recompute()`의 호출처(9곳)에는 `link_base`를 넘기지 않는다. 기존 알람·상태 체크 메일은 지금처럼 `link_base`를 인자로 받는 호출을 유지한다(바꾸는 것은 이번 범위가 아니다).
- 메일 내용: 제목 `[입력 완료] <Project>/<Revision> · <System 이름>`(P System은 Revision 생략), Project 이름은 수신자 팀의 Alias. 본문은 HTML이고(회사 메일 인프라가 그대로 발송함, 사용자 확인), 맨 위에 Direct Access URL(`/registrations/{id}`), 이어서 Project·Revision·System·입력 완료 시각 표, 그 아래 **입력 정보**(공통 Section의 Input은 Section 이름 없이 표 하나로 합치고, 그 아래에 Item Section을 소제목과 함께 Item별 행으로 잇는다. 입력 폼과 같은 순서, Input 이름은 줄바꿈 없음, 빈 값은 "(비어 있음)")를 둔다. 값은 HTML 이스케이프하고 200자를 넘으면 200자에서 자르고 `…`를 붙인다. 민감 값 제외 규칙은 없다. 본문 생성은 순수 함수(`engine/ready_mail.py`의 `render_body`)로 둔다.
- 배포 전부터 이미 `IN_PROGRESS`였던 Registration은 그 이력이 있어 메일이 가지 않는다. 화면·API 변경은 없다.

**테스트 (먼저 쓴다)**
- `backend/tests/unit`: 대상 판정(새 상태가 `IN_PROGRESS`이고 과거 `IN_PROGRESS` 이력이 없음), 수신자 집합(일반/Default, 중복 제거), 본문(바로가기 링크가 맨 위, HTML 이스케이프, Section·Input 순서, Item 행, 다중 값, 빈 값, 200자 자르기와 `…`, P System의 Revision 생략).
- `backend/tests/db`: INCOMPLETE→IN_PROGRESS 일반·Default 수신자, 다시 INCOMPLETE를 거쳐 입력 완료가 돼도 재발송 없음, 생성 즉시 `IN_PROGRESS`이면 발송, HR 미등록·주소 없음 건너뜀, 롤백 시 메일 없음, `DONE`→`IN_PROGRESS`는 보내지 않음.
- 묶음: unit — 묶음 본문(허브 링크가 맨 위, System 이름 목록, Revision 생략, 이스케이프). db — Project 생성 시 완료된 Default System 2개가 pm01 한 통, 담당자는 자기 System 1개라 건별 통; 1건이면 건별 형식; Revision 생성 묶음; 일괄 적용이 Project·Revision별로 나뉨; 입력이 남은 Default System은 묶음에 없고 나중에 건별로 감.
- `test_mail.py`: `mail.link()`가 설정의 `MAIL_LINK_BASE`를 쓰는 것.
- 기존 메일·알람·상태 변경 테스트가 `DEV_MAIL_OUTBOX` 행 수를 단정하면 새 메일 때문에 깨지는지 확인하고 고친다.

**통합 확인**
- 로컬에서 INCOMPLETE Registration의 마지막 필수 값을 저장해 `DEV_MAIL_OUTBOX`에 한 통이 들어가는 것, 같은 Registration을 다시 비웠다 채워도 늘지 않는 것을 확인한다.
- E2E는 로컬 DB를 초기화하므로 돌릴지 사용자에게 묻는다.
