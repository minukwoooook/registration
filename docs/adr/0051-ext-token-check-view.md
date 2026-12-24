# 다른 System은 우리가 발급한 API Token을 해시 View로 검증한다

**배경**: 다른 System(예: A System)이 자기 REST API를 열면서, 호출하는 쪽이 따로 키를 받지 않고 우리 S13에서 발급받은 API Token을 그대로 쓰게 하고 싶어 한다(사용자 요청, 2026-12-24). 그러려면 A의 서버가 받은 토큰이 유효한지와 누구의 것인지 알아야 한다. 우리 DB에는 토큰의 SHA-256 해시와 `EXT_TOKEN_KEY`로 만든 암호문이 있다([ADR-0050](0050-ext-api-client-tokens.md)).

**결정**:
- 우리 스키마에 View `V_EXT_TOKEN_CHECK`를 두고 A의 DB 계정에 `SELECT`를 준다(`V_REG_*` owner view와 같은 방식, [ADR-0015](0015-long-format-owner-views.md)).
- View에는 **지금 유효한 토큰만** 1행씩 있다: 폐기 안 됨, 만료일 없음 또는 오늘 ≤ 만료일, 주체가 사용 중, `LEGACY` 아님. 열은 해시와 주체 정보(ID·타입·이름·사용자·담당자)와 만료일뿐이고 원문·암호문은 없다.
- A는 받은 원문의 SHA-256(소문자 16진수)을 계산해 `TOKEN_HASH`로 조회한다. 행이 있으면 통과, 없으면 거부한다. 해시에는 키가 필요 없어 `EXT_TOKEN_KEY`를 A와 나누지 않는다.
- 한 토큰은 View를 받은 모든 System에서 쓸 수 있다(사용자 결정). A의 호출 기록은 A가 남긴다.
- 만료 판정의 "오늘"은 DB의 `TRUNC(SYSDATE)`다. View는 DB 안에서 판정하므로 Backend의 `clock.py`를 쓸 수 없다. 회사 DB 서버가 KST라 `clock.today()`와 같은 날이다(사용자 확인). Backend 코드는 계속 `clock.py`만 쓴다.

## Considered Options

- **검증 API**(A가 우리 Backend에 토큰을 물어봄): 기각. 호출마다 우리 Backend를 거쳐 우리 서버가 멈추면 A의 인증도 멈춘다. View는 A가 회사 Oracle에서 우리 스키마의 View를 읽을 수 있어야 한다(전제, System마다 확인). 읽을 수 없는 System이 생기면 그때 검증 API를 다시 본다.
- **원문을 평문으로 저장해 A가 비교**: 기각. A의 DB 권한·로그·백업 중 하나만 새도 우리 API와 A의 API를 모두 여는 토큰이 전부 노출된다. 비교에는 해시면 충분하다.
- **`EXT_TOKEN_KEY`를 A와 공유해 암호문을 풀게 함**: 기각. 키가 퍼지고, 원문을 알 필요가 없다.
- **모든 토큰 + 상태 열**: 기각(사용자 결정). A가 `VALID`만 통과시키는 조건을 직접 짜야 하고, 빠뜨리면 폐기한 토큰이 통한다.
- **토큰마다 쓸 수 있는 System 지정**: 하지 않는다(사용자 결정). 필요해지면 토큰-System 표를 붙이고 View에 대상 System 열을 둔다.

## Consequences

- 폐기·사용 중지·만료가 View에 바로 반영되어 A에서도 즉시 막힌다. A가 결과를 캐시하면 그만큼 늦어진다(안내 문서에 적는다).
- View를 받은 계정은 유효 토큰의 해시를 본다. 해시로 원문을 알아낼 수 없고(256비트 난수) 해시로는 API를 부를 수 없다.
- 토큰 하나가 여러 System을 연다. 원문이 한 곳에서 새면 모든 System이 열리므로 폐기가 유일한 대응이다.
- View의 판정은 우리 인증(`authenticate`)과 같다(테스트로 맞춤). 다른 곳은 하나다: `LEGACY` 주체의 토큰 행은 View에 없지만 인증은 받는다. 그런 행은 API로 만들 수 없다(`LEGACY_READ_ONLY`).
- View 열은 A의 SQL이 기대는 계약이다. 열을 바꿀 때는 뒤에 붙이고 기존 열 이름·뜻을 지킨다.
- `backend/CLAUDE.md`의 clock 불변식은 Backend 코드에 대한 것이고, 이 View는 DB 날짜를 쓰는 예외다. 로컬 XE 컨테이너는 UTC라 KST 00:00~09:00에는 하루 늦다(로컬만).
