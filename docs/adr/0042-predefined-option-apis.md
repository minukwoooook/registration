# Dropdown·Button 목록은 코드에 등록된 옵션 API로 가져온다

**배경**: ADMIN이 Dropdown·Button의 목록을 외부 시스템 API에서 받아 오려 한다(사용자 요청, 2026-12-03). 예를 들면 Jira의 Project 목록이나, 고른 Project의 Issue Type 목록이다. 지금은 목록을 직접 쓰거나(STATIC) ADMIN Query로 가져오는(QUERY) 방법뿐이다. 사내에 Jira Data Center가 5개 있고 연결마다 `at.sec` PAT가 다르다. ADMIN 페이지는 부서원 누구나 쓸 수 있다([ADR-0005](0005-admin-query-execution-policy.md)).

**결정**:
- 옵션 출처에 `API`를 더한다. 호출할 수 있는 것은 **Backend 코드에 등록된 옵션 API뿐**이다. ADMIN은 그중 하나를 고르고 인자만 적는다. Checkbox 플러그인([ADR-0014](0014-checkbox-actions-sql-and-plugins.md))과 같은 모양이다.
- 외부 연결 정보(주소, 토큰)는 **Backend 환경 설정**에만 둔다(`JIRA_INSTANCES`와 키별 `_URL`·`_NAME`·`_TOKEN`). DB와 화면에는 두지 않는다.
- 어느 Jira를 쓸지는 **Jira 연결 인자**로 정한다. 값은 설정에 있는 키로 고정하거나, 같은 System의 "Jira 목록" Input을 참조하는 것만 허용한다. 그래서 설정 키와 어긋나는 값이 구조적으로 들어오지 않는다.
- Query executor를 거치지 않는 별도 출처다. 저장 때 재확인, `:in_*` 의존, 비활성 규칙은 쿼리 옵션과 같다. 다만 ADMIN Query의 1000행 상한은 적용하지 않는다.

## Considered Options

- **ADMIN이 URL·헤더·인증을 직접 적는 범용 HTTP**: 기각. URL만 바꾸면 Jira 토큰을 다른 서버로 보낼 수 있고, Backend가 닿는 내부망 어디로든 요청을 보낼 수 있다. 응답 모양(페이지 나눔, 중첩 JSON)도 ADMIN이 감당하기 어렵다. ADR-0014에서 기각한 이유와 같다.
- **ADMIN이 DB에 Jira 목록과 토큰을 정의**: 기각. 부서원이 DB 계정을 공유하므로 누구나 토큰을 읽을 수 있다. 토큰을 빼고 이름표만 DB에 두면 설정과 DB 두 곳을 맞춰야 한다.
- **Jira 선택을 정적 목록이나 쿼리 Input으로 받기**: 기각. ADMIN은 설정 키를 모르고, 어긋나도 Draft 단계에서 잡을 수 없으며, 설정이 바뀌면 조용히 깨진다.
- **Item 자체를 Jira로 고르는 목록형 Item Type**: 이번에는 하지 않는다. Item 후보 출처를 넓히는 일이 크다(후보 조회, 저장 확인, 값 불러오기, 비교, Link 매칭). 또 Item 이름이 겹칠 수 없어 같은 Jira를 두 번 넣을 수 없다. 여러 Jira는 User Defined Item별 Input Group으로 넣는다.
- **등록된 연결 + ADMIN이 경로와 응답 경로를 적는 방식**: 나중의 확장 후보다. 토큰이 연결 주소에 묶여 있어 유출 위험이 낮다. 지금은 요구가 Jira 두 가지뿐이라 만들지 않는다. 출처 이름을 일반적인 `API`로 둔 것은 이 확장을 위해서다.

## Consequences

- 새 옵션 API를 추가하려면 코드를 배포해야 한다. Jira 연결을 추가하거나 토큰을 바꾸는 것은 설정 변경과 재시작으로 된다.
- 외부 시스템 장애가 저장을 막을 수 있다(값이 바뀐 API 출처 칸의 재확인). 저장 한 번 안에서는 결과를 재사용하고 실패를 연결 단위로 기억해 대기 시간을 줄인다.
- 목록 조회는 외부 호출 전에 DB 연결을 돌려준다. 저장 재확인은 트랜잭션 안에서 해야 하므로 연결을 잡은 채 호출한다.
- API 출처 Input을 발행한 뒤에는 코드를 이전 버전으로 되돌리면 안 된다. 이전 코드는 `option_source = API`를 몰라 값 검사 없이 저장한다. 되돌릴 때는 설정을 빼는 방법만 쓴다.
- 연결 키(`JIRA_A` 등)는 저장된 값에 들어가므로 바꾸지 않는다.
