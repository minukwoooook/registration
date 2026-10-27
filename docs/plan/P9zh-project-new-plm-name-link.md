# P9zh. Project 추가 바로가기 URL (PLM Project Name)

**목표**: 다른 시스템이 PLM Project Name만으로 우리 앱을 열 수 있게 한다(사용자 결정, 2026-10-28). 이미 등록된 Project면 그 허브로, 아니면 Project 추가 화면에서 전사 행을 고르게 한다. [P9s](P9s-project-new-deeplink.md)의 `?plmCode=`와 나란히 둔다.

**URL**: `/projects/new?plmName=<PLM Project Name>`. 값은 퍼센트 인코딩해야 한다(`&` `#` `+` `%`가 든 이름). `plmCode`와 함께 오면 `plmCode`만 쓴다(`plmCode`가 전사에 없어도 `plmName`으로 넘어가지 않는다). 값이 비어 있거나 공백뿐이면 파라미터가 없는 것과 같다.

**판정**: 이름은 앞뒤 공백과 대소문자만 무시하고 완전히 같아야 한다(가운데 공백·전각 문자 등은 정규화하지 않는다). 등록된 Project는 (우리 Project 중 PLM Project Name이 같은 것, LOCAL·종료 포함) ∪ (PLM Project Name이 같은 전사 행에 PLM 코드로 연결된 Project)다. 뒤쪽은 전사에서 이름이 바뀌고 우리 값은 옛 이름인 경우를 잡는다.

| 결과 | 화면 |
|---|---|
| 등록된 Project 1개 | `/projects/:pid` 허브로 replace 이동 |
| 등록된 Project 2개 이상 | `/overview?q=<plmName>&status=all`로 replace 이동(전체 팀, 종료 포함). S1 검색은 부분 일치라 다른 Project가 함께 보일 수 있다 |
| 등록된 Project 없음, 전사 행 1개 | 그 행을 고른 상태로 시작(`?plmCode=`와 같음) |
| 등록된 Project 없음, 전사 행 2개 이상 | 검색 상자에 이름을 채우고 목록을 펼친 상태로 시작. 이름이 같은 전사 행을 맨 위에, 그 아래 평소 검색 결과를 중복 없이 둔다. 사용자가 검색어를 바꾸면 평소 검색만 보인다 |
| 둘 다 없음 | 검색 상자에 이름을 채우고 목록을 펼친 상태로 시작(비슷한 이름이 있으면 보인다), "전사에서 찾을 수 없습니다" |

등록된 Project가 하나라도 있으면 아직 등록되지 않은 같은 이름의 전사 행은 보지 않고 이동한다. 판정이 끝날 때까지 검색 상자는 로딩 표시와 함께, [직접 입력]과 같이 비활성이다. 판정 조회가 실패하면(500·네트워크) 검색 상자에 이름을 채우고 목록을 펼친 평소 화면을 연다. 검색 상자(단일 Select)는 목록이 펼쳐진 동안만 검색어를 보이고, 목록을 닫으면 검색어가 지워진다(평소와 같음). 자동 저장은 하지 않는다.

**범위**
- API: `GET /projects/by-plm-name?name=` → `{ projectIds, erpRows }`. `erpRows`는 이름이 같은 전사 행(`GET /erp/projects` 항목과 같은 모양, 코드·PLM 코드순). `name`이 비거나 공백뿐이면 400 `VALIDATION_FAILED`.
- S3 신규 모드: 위 표대로 시작한다.
- 같은 라우트 안에서 쿼리가 바뀌면(바로가기 화면에서 상단 메뉴 [Project 추가]를 누르는 등) 화면 상태를 처음부터 다시 시작한다. `?plmCode=`에도 적용된다.
- 범위 밖: 메일 본문, 자동 저장, e2e 시나리오, 이름 정규화.

**테스트 (먼저 쓴다)**
- `backend/tests/db`: 등록 1건 → 그 id, 같은 이름 2건 → 둘 다, LOCAL 포함, 종료 포함, 대소문자·앞뒤 공백 무시, 부분 일치는 안 잡음, 전사에서 이름이 바뀐 등록 Project(전사 행의 연결로 잡음, 중복 없음), 미등록 전사 행만 → `projectIds` 빈 배열, 없음 → 둘 다 빈 배열, 빈 `name` → 400.
- Vitest `ProjectNewPage.test.tsx`: 다섯 경우, 판정 중 비활성, 판정 실패, `plmCode`가 우선, 빈 `plmName`, 이름이 같은 행이 맨 위·검색어를 바꾸면 평소 검색, 같은 라우트에서 쿼리가 바뀌면 상태 초기화(`plmCode`도).

**통합 확인**
- `make lint`, 백엔드·프론트 테스트.
- Playwright MCP로 다섯 경우를 1440 / 1100 / 820px에서 보고 콘솔 오류를 확인한다. 이름이 겹치는 전사 행이 dev DB에 없으면 넣기 전에 사용자에게 묻는다.
