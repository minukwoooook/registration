# API Token 검증 안내 (다른 System의 REST API용)

자기 System의 REST API를 부르는 쪽이 Registration에서 발급받은 API Token을 그대로 쓰게 할 때, 그 토큰을 검증하는 방법이다. 이 문서는 API를 여는 System의 개발자에게 그대로 전달한다. 결정과 이유는 [ADR-0051](adr/0051-ext-token-check-view.md).

## 1. 준비

- Registration 운영 담당이 귀 System의 DB 계정에 View `R_V_EXT_TOKEN_CHECK`의 조회 권한(과 synonym)을 준다([db/grants/ext_token_check.sql](../db/grants/ext_token_check.sql)).
- 토큰은 Registration ADMIN이 "API Token 관리"에서 발급한다. 귀 System에 따로 키를 둘 필요가 없다.

## 2. 검증 순서

1. 요청 헤더 `Authorization`이 정확히 `Bearer `(대문자 B, 공백 한 칸)로 시작하면 그 뒤를 토큰으로 꺼낸다. 헤더가 없거나 다른 모양이면 거부(401). Registration의 외부 조회 API와 같은 규칙이다.
2. 토큰의 SHA-256을 **소문자** 16진수(64자)로 계산한다. 비밀 키는 필요 없다. View의 `TOKEN_HASH`는 소문자라 대문자로 비교하면 모두 거부된다.
3. View를 해시로 조회한다. **행이 있으면 통과, 없으면 거부(401)**. 폐기·만료·사용 중지된 토큰은 View에 없으므로 따로 확인할 것이 없다.

```sql
SELECT CLIENT_ID, CLIENT_TYPE, CLIENT_NAME, USER_ID, OWNER_ID, EXPIRES_ON
  FROM R_V_EXT_TOKEN_CHECK
 WHERE TOKEN_HASH = :token_hash
```

해시는 반드시 귀 System의 앱에서 계산해 해시만 DB로 보낸다. 원문을 바인드 값으로 보내 DB에서 계산하면(`STANDARD_HASH(:token, …)`) 원문이 DB의 바인드 기록·trace에 남을 수 있다.

Java로 해시를 계산하는 예:

```java
byte[] d = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
String tokenHash = HexFormat.of().formatHex(d); // Java 17+, 소문자 16진수
```

## 3. View 열

| 열 | 뜻 |
|---|---|
| `TOKEN_HASH` | 토큰 원문의 SHA-256(소문자 16진수 64자) |
| `TOKEN_ID` | 토큰 ID. 같은 주체가 재발급하면 바뀐다 |
| `CLIENT_ID` | 주체 ID. 호출한 쪽을 기록할 때 쓴다 |
| `CLIENT_TYPE` | `SYSTEM`(부서 시스템) 또는 `USER`(개인) |
| `CLIENT_NAME` | 주체 이름(Registration ADMIN이 정함) |
| `USER_ID` | `USER` 주체의 Knox ID. `SYSTEM`이면 비어 있다 |
| `OWNER_ID` | 담당자 Knox ID(없을 수 있다) |
| `EXPIRES_ON` | 만료일(이날까지 유효). 없으면 만료 없음 |

열은 뒤에 붙일 수 있으니 `SELECT *` 대신 열 이름을 적는다.

## 4. 지킬 것

- **토큰 원문을 로그·DB·오류 메시지에 남기지 않는다.** 남겨야 하면 `CLIENT_ID`나 `TOKEN_ID`를 남긴다.
- 결과를 캐시하지 않는 것을 권한다. 캐시하면 폐기한 토큰이 그 시간만큼 더 통한다(쓴다면 1분 이하).
- 호출 기록은 귀 System이 남긴다. Registration은 자기 외부 조회 API 호출만 기록한다.
- 토큰이 새었다고 의심되면 Registration ADMIN에게 폐기를 요청한다. 폐기하면 View에서 바로 빠진다.
