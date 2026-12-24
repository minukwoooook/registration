# P9zzw. 다른 시스템 API용 토큰 검증 View

**목표**: 다른 System(예: A System)이 자기 REST API를 열 때, 호출하는 쪽이 우리 S13에서 발급받은 API Token을 그대로 쓰게 한다. A의 서버는 받은 토큰의 SHA-256 해시로 우리 DB의 검증용 View를 조회해, 지금 유효한 토큰인지와 누구의 토큰인지 안다. 원문·암호문·`EXT_TOKEN_KEY`는 A에 주지 않는다.

**결정(사용자 확인 2026-12-24)**
1. 방식은 검증용 View다. 검증 API나 평문 저장은 쓰지 않는다.
2. View에는 **지금 유효한 토큰만** 1행씩 있다. 폐기된 토큰, 만료일이 지난 토큰, 사용 중지된 주체의 토큰은 없다. 공유 키(`LEGACY`)는 DB에 토큰이 없으므로 없다. A는 행이 있으면 통과, 없으면 거부한다.
3. 한 토큰은 View를 받은 **모든 System에서 공통**으로 쓴다. 토큰마다 쓸 수 있는 System을 정하지 않는다.
4. 만료 판정의 "오늘"은 DB의 `TRUNC(SYSDATE)`다. 회사 DB 서버가 KST라 Backend의 `clock.today()`(KST)와 같은 날이다. 만료일 당일까지 유효(P9zzv와 같다).
5. 마이그레이션은 `V036`(V035는 P9zzv로 완료했다).
6. A의 호출 기록은 A가 남긴다. 우리 `EXT_CALL_LOG`는 우리 외부 API 호출만 남긴다.

**범위**
- DB: `migrations/V036__ext_token_check_view.sql`, View `V_EXT_TOKEN_CHECK`(물리 `R_V_EXT_TOKEN_CHECK`).
  - 열: `TOKEN_HASH`, `TOKEN_ID`, `CLIENT_ID`, `CLIENT_TYPE`(`SYSTEM`/`USER`), `CLIENT_NAME`, `USER_ID`, `OWNER_ID`, `EXPIRES_ON`. 원문·암호문·접두어·발급자·폐기 정보는 없다.
  - 조건: `REVOKED_AT IS NULL`, `EXPIRES_ON IS NULL OR EXPIRES_ON >= TRUNC(SYSDATE)`, 주체 `USE_YN = 'Y'`, 주체 타입이 `LEGACY`가 아님.
  - `USER` 주체의 사용자가 `V_HR_USER`에서 사라져도 View에서 빼지 않는다(P9zzv 결정 5와 같다).
- `db/grants/ext_token_check.sql`: A의 계정에 `GRANT SELECT`와 synonym을 주는 템플릿(`owner_views.sql`과 같은 방식, 마이그레이터가 적용하지 않음, `<CHECKER>`·`<APP>` 자리표시).
- 문서
  - erd.md 7절: View 행(열·조건). 조회 SQL은 안내 문서에 둔다.
  - 새 안내 `docs/ext-token-check-guide.md`(A의 개발자용): 해시 계산(Java, Oracle SQL), 조회 SQL, 행이 없으면 거부, 원문을 로그에 남기지 말 것, View가 바로 반영하는 것(폐기·사용 중지·만료).
  - ADR-0051: 다른 System이 우리 토큰을 해시 View로 검증한다(검증 API·평문 저장 기각). View의 만료 판정이 `clock.py`가 아닌 DB 날짜를 쓰는 예외.
  - CONTEXT.md API Token 항목에 한 문장, company-handoff.md 4절에 V036 적용과 GRANT 작업, docs/README.md 색인.
- 바뀌지 않는 것: 토큰 발급·저장(해시 + 암호문)·우리 인증·S13 화면·API. Backend 코드 변경 없음.

**완료 기준**
1. 발급한 유효 토큰은 View에 1행이고, 원문의 SHA-256(소문자 16진수)으로 조회하면 그 주체(ID·타입·이름·사용자·담당자)와 만료일이 나온다.
2. 그 SQL 해시가 Backend `token_hash(원문)`과 같다.
3. 만료일이 오늘인 토큰은 View에 있고, 어제인 토큰은 없다.
4. 폐기한 토큰, 사용 중지한 주체의 토큰은 View에 없다. 주체를 다시 사용으로 바꾸면 다시 나온다.
5. View에 원문·암호문(`TOKEN_ENC`) 열이 없다.
7. 토큰의 모든 상태(유효, 오늘 만료, 어제 만료, 폐기, 사용 중지, 폐기 + 사용 중지, HR에서 빠진 사용자)에서 View에 행이 있는지가 우리 `authenticate()` 결과와 같다. 다른 곳은 `LEGACY` 주체의 토큰 행 하나다(API로 만들 수 없고 View에 없다).
6. `make db-reset`을 두 번 해도 같은 결과다(DB 규칙 검사 통과).

**테스트**
- `tests/db/test_ext_token_check_view.py`: 기준 1~5, 7. 주체·토큰은 S13 ADMIN API로 만들고(P9zzv 테스트와 같은 방법), 만료일은 DB의 `TRUNC(SYSDATE)` 기준으로 어제·오늘을 만든다.
- E2E: 화면 변경이 없어 새 E2E는 없다. 마이그레이션이 있으므로 `make e2e-smoke`와 `make e2e`를 돌린다.
- 검사: `verify.py focused`, 관련 tests/db(`test_ext_*.py`, `test_migrate*`), `verify.py full`.

**위험 · 롤백 · 배포 순서**
- 위험
  - View를 받은 System의 DB 계정은 유효 토큰의 해시를 본다. 해시로는 원문을 알 수 없고(256비트 난수), 해시로는 우리 API를 부를 수 없다.
  - 토큰 하나가 여러 System을 연다. 원문이 한 곳에서 새면 모든 System이 열리므로 폐기가 유일한 대응이다. View는 폐기를 바로 반영한다.
  - 로컬 XE 컨테이너는 UTC라 KST 00:00~09:00에는 View의 "오늘"이 하루 늦다. 로컬에서만 생기고 테스트는 DB 날짜 기준이라 영향이 없다.
  - 전제: 검증할 System이 회사 Oracle에서 우리 스키마의 View를 읽을 수 있어야 한다(같은 DB의 계정 또는 DB link). System마다 확인하고, 안 되는 System은 이 단계 범위 밖이다.
- 롤백: `DROP VIEW R_V_EXT_TOKEN_CHECK;`, `DELETE FROM R_SCHEMA_VERSION WHERE VERSION = 'V036';`, 준 GRANT·synonym은 `REVOKE`·`DROP SYNONYM`.
- 배포 순서: P9zzv(V035) 뒤 `V036` 적용 → A 계정에 GRANT(`db/grants/ext_token_check.sql`) → A 개발자에게 안내 문서 전달. Backend·Frontend 배포는 필요 없다.
