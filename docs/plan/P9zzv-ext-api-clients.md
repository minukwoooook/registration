# P9zzv. 외부 API 클라이언트별 토큰 · 호출 기록 · API Token 관리 화면

**목표**: 외부 조회 API(`/api/v1/ext/*`)를 부르는 쪽마다 토큰을 따로 발급해, 누가 언제 어떤 엔드포인트를 불렀는지 DB에 남기고, ADMIN 화면에서 토큰을 발급·관리한다. 키가 새면 그 토큰만 끊는다(사용자 요청, 2026-12-23). 공유 키 1개만 두던 [ADR-0041](../adr/0041-external-read-api-shared-token.md)의 인증 부분을 [ADR-0050](../adr/0050-ext-api-client-tokens.md)이 대체한다.

**결정(사용자 확인 2026-12-23)**
1. 호출하는 쪽은 **API Client**(화면 용어 "주체")다. 타입은 `SYSTEM`(부서 시스템)과 `USER`(개인)다. Registry의 System과 다른 개념이다.
2. 클라이언트 하나에 토큰 여러 개. [재발급]으로 새 토큰을 먼저 주고 옛 토큰을 폐기해 끊김 없이 교체한다.
3. **토큰 원문을 나중에 다시 볼 수 있다**(사용자 결정, 해시만 두던 첫 결정을 바꿈). 인증은 SHA-256 해시로 찾고, 원문은 Backend 환경 변수 `EXT_TOKEN_KEY`(Fernet 키)로 암호화해 함께 저장한다. ADMIN은 표의 [보기]로 원문을 보고, 누가 언제 봤는지 `R_EXT_TOKEN_VIEW`와 앱 로그에 남긴다. 폐기한 토큰은 볼 수 없다.
4. 토큰 만료일은 선택이다. 기본은 만료 없음. 만료일 당일까지 쓸 수 있다.
5. `USER` 클라이언트의 사용자가 `V_HR_USER`에서 사라져도 자동으로 막지 않는다. 화면에 경고만 보여 준다.
6. 호출 1건당 기록 1행을 DB에 남긴다: method, 경로, 경로 템플릿, query string, 응답 코드, 소요 시간, 응답 크기, 요청 시각, 요청 ID. **401도 기록한다**. 모르는 토큰이면 클라이언트를 비우고, 알아본 토큰(폐기·만료·사용 중지)이면 그 클라이언트·토큰을 채운다(폐기한 토큰을 아직 쓰는 쪽을 찾을 수 있게).
7. 응답 body는 **오류 응답만** 저장한다. 성공 응답 body와 요청 body는 저장하지 않는다(외부 API는 `GET`만 있고 조회 조건은 query string에 남는다). 처리되지 않은 예외로 난 500은 body가 비어 있고, 원인은 같은 `REQUEST_ID`의 앱 로그에서 찾는다(독립 검토 뒤 사용자 결정). **IP는 저장하지 않는다.** `USER` 클라이언트의 Knox ID는 저장한다.
8. 기록은 **기한 없이 보관**한다. 폴링하는 호출 시스템이 없어 양이 적다(사용자 확인). 조회할 때는 기간(`REQUESTED_AT`)을 걸어 인덱스로 읽는다.
9. 공유 키(`EXTERNAL_API_TOKEN`)는 전환 기간 동안 함께 허용한다. 공유 키 호출은 `LEGACY` 클라이언트로 기록한다. `LEGACY`를 사용 중지하면 재시작 없이 공유 키 호출이 401이 된다.
10. 관리는 ADMIN 화면 **S13 API Token 관리**(`/admin/api-tokens`, `ADMIN ▾` 메뉴만)에서 한다. 호출 기록·집계 화면은 만들지 않는다. 집계는 DB를 직접 조회한다.
11. S13은 **표 하나**이고 **토큰 1개 = 1행**이다. 분할 상세 패널은 없다. [Token 발급] 팝업에서 주체(시스템/사용자)를 고르고 정보를 넣어 바로 발급한다. 주체 정보 수정과 사용 중지는 행의 [수정] 팝업에서 한다. 시안: [API Token 관리 화면 시안](https://claude.ai/artifact/GndkJqrnfmUdUeSmvtBmrp)(사용자 확인).
12. 클라이언트는 지우지 않고 사용 중지만 한다. CORS preflight(`OPTIONS`)는 기록하지 않는다.

**범위**
- DB: `migrations/V035__ext_api_clients.sql`(아직 회사에 적용하지 않았고 커밋 전이라 이 단계 안에서 고친다)
  - `R_EXT_CLIENT`, `R_EXT_TOKEN`(`TOKEN_ENC` 추가), `R_EXT_CALL_LOG`, `R_EXT_TOKEN_VIEW`, 코드 그룹 `EXT_CLIENT_TYPE`, `LEGACY` 1행. 컬럼은 [erd.md](../erd.md#7-운영).
- Backend
  - `app/api/ext.py` `require_key`와 `app/services/ext_auth.py`: 토큰을 해시해 찾는다. 유효 = 폐기 안 됨, 만료일 없음 또는 오늘(`clock.today()`) ≤ 만료일, 클라이언트 사용 중. 못 찾으면 공유 키와 비교하고, 맞고 `LEGACY`가 사용 중이면 통과. `LEGACY` 행이 없으면 공유 키를 받지 않는다(401). 인증에는 `EXT_TOKEN_KEY`를 쓰지 않는다.
  - 호출 기록 미들웨어(`app/api/ext_call_log.py`): 응답 뒤 별도 연결로 INSERT. `REQUESTED_AT`은 DB 시각.
  - 암호화: `cryptography`의 Fernet(이미 `oracledb`의 의존성으로 설치되어 있어 새 패키지는 없다. `pyproject.toml`에 직접 의존성으로 적는다). `EXT_TOKEN_KEY`가 비었거나 형식이 틀리면 발급·보기만 409 `RULE_VIOLATION`(`TOKEN_KEY_MISSING`)이고 앱과 인증은 그대로 동작한다. 키를 바꾸면 그 전 토큰은 볼 수 없고(409 `TOKEN_UNREADABLE`) 인증은 된다.
  - ADMIN API: 아래 표. 기준은 [api.md](../api.md) → ADMIN.
  - `make gen-api`.
- Frontend: S13([screens.md](../ui/screens.md) S13).
- 로컬 설정: `docker-compose.yml`과 `.env.example`에 로컬 전용 `EXT_TOKEN_KEY`.
- 문서: erd.md, api.md, screens.md, architecture.md(환경 변수 표), CONTEXT.md, ext-api-guide.md, company-handoff.md 3절(새 비밀 `EXT_TOKEN_KEY`), ADR-0050.
- 바뀌지 않는 것: 외부 조회 API의 경로·응답 모양·조회 범위, CORS(ADR-0043), `INTERNAL_API_TOKEN`, `purge-history`.

**ADMIN API**

| 메서드 · 경로 | 용도 |
|---|---|
| `GET /admin/ext-tokens` | 표의 행. 토큰 1개 = 1행이고, 토큰이 없는 클라이언트(`LEGACY` 등)는 토큰 칸이 빈 1행 |
| `POST /admin/ext-tokens` | 주체와 첫 토큰을 한 트랜잭션에서 만든다. 응답에 원문 |
| `PATCH /admin/ext-clients/{id}` | [수정]. 이름·담당자·설명·사용 여부. `LEGACY`는 사용 여부만 |
| `POST /admin/ext-clients/{id}/tokens` | [재발급]. 같은 주체에 새 토큰. 응답에 원문 |
| `POST /admin/ext-clients/{id}/tokens/{tokenId}/reveal` | [보기]. 원문을 주고 본 기록을 남긴다 |
| `POST /admin/ext-clients/{id}/tokens/{tokenId}/revoke` | [폐기] |

**완료 기준**
1. 발급한 토큰으로 외부 API를 부르면 200이고, 기록에 그 클라이언트·토큰·method·경로·경로 템플릿·query string·응답 코드·소요 시간·응답 크기·시각(호출 전후 DB 시각 사이)·요청 ID가 남는다. 성공 응답 body는 저장되지 않는다.
2. 폐기한 토큰, 사용 중지한 클라이언트의 토큰, 만료일이 지난 토큰(만료일 당일은 통과, 다음 날 401)은 401이고, 기록에 그 클라이언트·토큰이 남는다.
3. 틀린 키나 키 없는 호출은 401이고, 클라이언트·토큰이 빈 기록과 오류 body가 남는다. 토큰 원문은 기록에 남지 않는다.
4. 공유 키 호출은 `LEGACY`가 사용 중이면 200이고 `LEGACY`로 기록된다. `LEGACY`를 끄거나 행이 없으면 401(500 아님)이다. 공유 키가 설정되지 않았으면 공유 키 비교를 하지 않는다.
5. 4xx 응답은 오류 body가 기록된다. 처리되지 않은 예외의 500은 `STATUS_CODE` 500, `ERROR_BODY` 빈 값으로 기록된다. 없는 경로는 `ROUTE`가 빈 404로 기록된다.
6. 기록 쓰기가 실패해도 외부 API 응답은 그대로다.
7. DB의 토큰은 해시와 암호문뿐이다. [보기]는 ADMIN에게 원문을 주고 본 사람·시각이 남는다. 폐기한 토큰은 볼 수 없다. 키가 없으면 발급·보기가 409이고 인증은 된다.
8. ADMIN API는 ADMIN만 쓸 수 있다(PM은 403). `USER` 주체는 `V_HR_USER`에 없는 ID로 만들 수 없다. `LEGACY`는 만들거나 토큰을 발급할 수 없다.
9. 표의 마지막 호출 시각은 그 토큰(`LEGACY`는 클라이언트)의 가장 최근 기록 시각이다. 401 기록은 세지 않는다.
10. ADMIN이 `ADMIN ▾` → "API Token 관리"에서 [Token 발급]으로 주체를 만들고 토큰을 받아, 그 토큰으로 외부 API를 부르면 그 행에 마지막 호출이 보이고, [보기]로 같은 원문이 보이며, [폐기]하면 401이다. PM은 메뉴가 없고, 주소로 들어오면 권한 없음 화면이다.
11. 기존 외부 API 테스트가 (공유 키로) 그대로 통과한다.

**테스트 (인증·기록은 먼저 쓴다)**
- `tests/unit/test_ext_tokens.py`: 만료 판정, 토큰 형식과 해시, 기록 값 자르기, 암호화 왕복·키 없음·다른 키.
- `tests/db/test_ext_auth.py`: 기준 1~7(인증·기록 쪽).
- `tests/db/test_ext_clients_api.py`: 기준 7~9(ADMIN API 쪽).
- 기존 `tests/db/test_ext_*.py`: 그대로 통과해야 한다.
- Vitest: S13 표·필터·[보기]/[숨기기]·발급 팝업(주체 선택, 사용자 필수)·발급 완료·재발급·수정(`LEGACY`는 사용 여부만)·폐기 확인·`HR 정보에 없음`.
- E2E(`p9zzv`): 기준 10.

**위험과 배포 순서**
- **인증 경로가 바뀐다.** 잘못되면 모든 호출 시스템이 401을 받거나, 폐기한 토큰이 통한다. 독립 검토를 받았다(2026-12-23, [기록](../progress/P9zzv-ext-api-clients.md)).
- **원문을 복구할 수 있다.** DB와 `EXT_TOKEN_KEY`가 함께 새면 모든 토큰이 노출된다. 키는 k8s Secret에만 두고 DB와 다른 곳에 보관한다. 어느 ADMIN이든 모든 토큰을 볼 수 있으므로 본 기록을 남긴다.
- 기록 쓰기가 호출마다 DB 연결을 하나 더 쓴다. 호출량이 적어 받아들인다.
- 기록은 지우지 않으므로 계속 늘어난다. **인증 없는 호출(401)도 1행씩 남고 rate limit이 없어**, 사내망에서 누군가 계속 부르면 표가 커질 수 있다(독립 검토). 사내 전용이고 호출하는 쪽이 적어 받아들인다. 생기면 401 행에 보관 기한을 두거나 `purge-history`에 나눠 지우는 단계를 넣는다(파티셔닝은 회사 DB 라이선스를 알 수 없어 쓰지 않는다).
- 순서: `EXT_TOKEN_KEY`를 Secret에 넣기 → V035 적용 → Backend 배포 → Frontend 배포 → ADMIN이 토큰 발급 → 호출하는 쪽에 전달([company-handoff.md](../company-handoff.md)) → `LEGACY`의 마지막 호출이 멈추면 `LEGACY` 사용 중지 → 다음 배포에서 `EXTERNAL_API_TOKEN` 제거. Backend만 먼저 배포하면 테이블이 없어 모든 외부 호출이 500이다.
- 되돌리기: 이전 Backend로 되돌리면 공유 키만 통한다(발급한 토큰은 401). 테이블은 남겨 두어도 이전 Backend에 영향이 없다. 지우려면 이전 Backend로 되돌린 **뒤에** `DROP TABLE R_EXT_TOKEN_VIEW; DROP TABLE R_EXT_CALL_LOG; DROP TABLE R_EXT_TOKEN; DROP TABLE R_EXT_CLIENT;`, `DELETE FROM R_CODE WHERE CODE_GROUP = 'EXT_CLIENT_TYPE'`, `DELETE FROM R_SCHEMA_VERSION WHERE VERSION = 'V035'`.

**검증**: 위 테스트, `verify.py focused` + 관련 `tests/db`, 화면은 1440 / 1100 / 820 px, 단계 완료 때 `verify.py full`, `make e2e-stage S=p9zzv`, `make e2e-smoke`, `make e2e`(인증과 마이그레이션을 바꾸므로 전체 회귀).
