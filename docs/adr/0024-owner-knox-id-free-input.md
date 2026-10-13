# System Owner는 Knox ID를 입력한 그대로 저장한다

**배경**: System Owner는 사용자 검색(`/users?q=`)으로 골랐고, 저장할 때 `V_HR_USER`에 없는 ID면 400(`UNKNOWN_USER`)으로 막았다. ADMIN은 담당자를 Knox ID로 알고 있어서, 이름을 검색해 고르는 단계가 번거롭다. Knox ID는 포털이 넘기는 사용자 ID(`V_HR_USER.USER_ID`)와 같은 값이다.

**결정**:
- 담당자 입력칸은 Knox ID를 적는 태그 입력칸이다(화면 이름 "담당자(Knox ID)"). 검색하지 않는다.
- 서버는 앞뒤 공백을 지우고 빈 값과 중복을 뺀 뒤 그대로 `SYS_OWNER.USER_ID`에 저장한다. `V_HR_USER`에 있는지 검사하지 않는다.
- 이름 표시, 알람·상태 체크 메일 주소, "내 담당" 판정은 지금처럼 이 값으로 `V_HR_USER`에서 찾는다.
- 새 System 대화상자에서 담당자도 함께 받는다. `POST /admin/systems`가 `ownerIds`를 받아 System과 같은 트랜잭션에 저장한다.

## Considered Options

- **검색 유지, 이름만 Knox ID로 표기**: 기각. ADMIN이 원하는 것은 ID를 바로 적는 것이다.
- **자유 입력 + HR 존재 검사 유지**: 기각. HR에 아직 반영되지 않은 사람(입사 직후, 겸직 등)을 넣을 수 없다.

## Consequences

- 오타가 난 Knox ID도 저장된다. 화면에는 이름 대신 ID가 그대로 보이므로 ADMIN이 알아챌 수 있다. 그 담당자에게는 메일이 가지 않는다.
- `GET /users?q=`는 다른 곳에서 쓰이지 않으면 남겨 두고 쓰지 않는다.
