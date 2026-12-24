# 외부 조회 API는 브라우저에서도 호출할 수 있게 CORS를 연다 (`/ext/*`만)

> **참고**: 공유 키는 [ADR-0050](0050-ext-api-client-tokens.md)에서 호출하는 쪽별 API Token으로 바뀌었다. 아래 "공유 키"는 브라우저에 들어가는 토큰으로 읽는다. 새면 그 토큰만 폐기한다.

**배경**: 부서 시스템의 브라우저 화면이 외부 조회 API([ADR-0041](0041-external-read-api-shared-token.md))를 직접 호출하려 했고, origin이 달라 CORS 오류로 막혔다(사용자 요청, 2026-12-07). 지금 Backend에는 CORS 설정이 없다. 우리 Frontend는 같은 origin으로 호출하므로 필요가 없었다.

**결정**:
- CORS는 `/api/v1/ext/*`에만 적용한다. 다른 경로에는 허용 헤더를 붙이지 않는다.
- 허용 origin은 두 가지다.
  - `localhost`·`127.0.0.1`의 모든 포트(`http`·`https`). 회사 환경에서도 허용한다(사용자 결정).
  - 환경 변수 `CORS_ALLOWED_ORIGINS`(콤마로 구분한 정확한 origin)에 적은 origin. 비어 있으면 localhost만 허용한다.
- 허용 범위는 `GET`과 `Authorization` 헤더다. 쿠키는 쓰지 않는다(credentials 없음).
- 키 검사는 그대로다. preflight(OPTIONS)는 키 없이 응답하고, 실제 요청은 지금처럼 키가 맞아야 한다.
- 회사에서는 이 값을 k8s ConfigMap(비밀이 아님)으로 넣는다. CORS는 Backend 한 곳에서만 처리하고 Ingress에서는 켜지 않는다(헤더가 두 번 붙으면 브라우저가 거부한다).

## Considered Options

- **호출하는 쪽 서버가 중계**: 기각(사용자 결정). 키가 브라우저에 나가지 않아 더 안전하지만, 호출하는 부서 시스템이 브라우저에서 직접 불러야 한다.
- **앱 전체에 CORS**: 기각. 일반 API는 `X-User-Id`만으로 사용자를 믿으므로([ADR-0022](0022-portal-integration-contract.md)) 다른 origin에 열 이유가 없다.
- **와일드카드 `*`**: 기각. 허용 origin을 설정으로 관리할 수 있다.

## Consequences

- 공유 키가 호출하는 쪽의 브라우저 코드에 들어가 사용자에게 보인다. 키가 새면 모든 System의 값이 보이고, 키를 바꾸면 모든 호출 시스템을 함께 고쳐야 한다(사용자 수용). ADR-0041의 "브라우저 코드에 넣지 않는다"를 이 범위에서 대체한다.
- localhost를 늘 허용하므로, 키를 가진 사람은 자기 PC의 페이지에서 바로 호출할 수 있다.
- 허용 origin을 바꾸려면 설정을 바꾸고 Backend를 재시작한다(설정은 시작할 때 읽는다).
