# Checkbox Action은 SQL Action과 코드 플러그인을 함께 지원

**결정**: Checkbox Action은 두 종류로 만든다.
- **SQL Action**: ADMIN Query로 판정한다.
- **코드 플러그인**: Jira 권한 확인처럼 외부 API가 필요한 경우를 처리한다. Backend의 `actions/`에 등록하고, 파라미터는 `{{in.<key>}}` 템플릿으로 받는다.

두 종류 모두 결과는 `(OK|FAIL, message)`로 통일한다. FAIL이면 체크를 막는다. 저장할 때 서버가 다시 실행하며(새로 체크한 칸, 참조 값이 바뀐 칸), Checkbox는 선행 연결(Link, Prefill)을 받을 수 없다. 규칙은 [spec.md](../spec.md)를 따른다.

## Considered Options

- **ADMIN이 HTTP 호출을 직접 설정하는 방식**: 기각. 외부 인증 정보를 관리해야 하고, 아무 곳에나 요청을 보낼 수 있다는 보안 부담이 크다.

## Consequences

- 외부 연동 Action을 새로 추가하려면 코드를 배포해야 한다.
