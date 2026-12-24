# P9zzx. 외부 조회 API 전용 인스턴스(`EXT_ONLY`) · 호출 기록에 Host

**목표**: 사내 폐쇄망에서도 외부 조회 API(`/api/v1/ext/*`)를 제공한다. 폐쇄망은 k8s가 아니라 Linux에서 명령어로 Backend를 띄우고, 운영과 같은 Oracle DB에 접속한다. 이 인스턴스는 외부 조회 API만 열고 화면용 API·내부 API는 열지 않는다. 어느 환경으로 들어온 호출인지 `EXT_CALL_LOG`에서 구분한다.

**결정(사용자 확인 2026-12-24)**
1. 같은 소스·같은 DB를 쓰고, 환경 변수 `EXT_ONLY=true`로 외부 조회 API만 등록한다(Ingress 제한에만 기대지 않는다. 화면용 API는 `X-User-Id` 헤더만으로 사용자를 정하므로 열리면 누구나 다른 사용자·ADMIN으로 부를 수 있다).
2. 호출 기록에는 요청의 `Host` 헤더를 그대로 남긴다(`REQUEST_HOST`). 인스턴스 이름 설정은 두지 않는다. 운영은 Ingress가 Host로 나누므로 믿을 만하고, 폐쇄망은 호출하는 쪽이 보낸 값이다(기록 용도로 충분).
3. 마이그레이션은 `V037`(V036은 P9zzw).
4. 독립 리뷰 반영(2026-12-24): 이 모드에서는 API 문서(`/docs`, `/redoc`, `/openapi.json`)도 끈다. 폐쇄망에도 공유 키 `EXTERNAL_API_TOKEN`을 넣는다(전환 기간의 `LEGACY` 호출도 받음).

**범위**
- `app/config.py`: `ext_only: bool = False`.
- `app/main.py`: `ext_only`이면
  - `/api/v1` 아래에는 `ext.router`, `ext.projects_router`, `ext.systems_router`만 등록하고, `/healthz`는 그대로 둔다. `/internal/jobs/*`, `/internal/dev/*`, 화면용 API, API 문서(`/docs`, `/redoc`, `/openapi.json`)는 등록하지 않는다(404).
  - Checkbox Action 플러그인·옵션 API를 등록하지 않는다.
  - Sync worker와 Sync pool을 띄우지 않는다(`SYNC_WORKERS`와 무관).
  - 미들웨어(요청 로그, CORS, 호출 기록)와 요청 pool은 그대로다.
- 호출 기록: `app/api/ext_call_log.py`가 `host` 헤더(없으면 NULL)를 255바이트에서 잘라 `REQUEST_HOST`에 넣는다. 두 모드 모두 같다.
- DB: `migrations/V037__ext_call_log_host.sql`: `R_EXT_CALL_LOG`에 `REQUEST_HOST VARCHAR2(255)`(NULL 허용). 기존 행은 NULL.
- 문서: architecture.md(외부 조회 API 단락, 회사 환경 표, 폐쇄망 실행), erd.md 7절 `EXT_CALL_LOG`, ADR-0050(Host는 저장), company-handoff.md 5절.
- 바뀌지 않는 것: 외부 조회 API의 경로·응답·인증, S13 화면·API, 기본 모드(`EXT_ONLY` 없음)의 등록 라우터.

**완료 기준**
1. `EXT_ONLY=true`에서 API Token으로 `/api/v1/ext/*`를 부르면 200이고, 호출 기록이 1행 남는다.
2. `EXT_ONLY=true`에서 `X-User-Id`(ADMIN 포함)로 화면용 API(`/api/v1/me`, `/api/v1/admin/...`)를 부르면 404다.
3. `EXT_ONLY=true`에서 올바른 내부 토큰으로 `/internal/jobs/*`를 불러도 404다. API 문서 경로도 404이고, 등록된 경로는 모두 `/api/v1/ext/` 아래이거나 `/healthz`다. 외부 조회 API 라우터 3개가 모두 등록된다.
4. `EXT_ONLY=true`이면 `SYNC_WORKERS`가 1 이상이어도 Sync worker가 설치되지 않는다.
5. 두 모드 모두 호출 기록의 `REQUEST_HOST`가 요청의 Host 값이다(포트 포함). 255바이트를 넘으면 자른다.
6. 기본 모드는 그대로다(기존 tests/db 통과).
7. `make db-reset`을 두 번 해도 같은 결과다(DB 규칙 검사 통과).

**테스트**
- `tests/db/test_ext_only_app.py`: 기준 1~4, 기준 5의 `EXT_ONLY` 쪽.
- `tests/db/test_ext_auth.py`: 기준 5(Host 저장, 자르기).
- E2E: 화면 변경이 없어 새 E2E는 없다. 마이그레이션이 있으므로 `make e2e-smoke`와 `make e2e`를 돌린다.
- 검사: `verify.py focused`, 관련 tests/db(`test_ext_*.py`, `test_migrate*`), `verify.py full`.

**위험 · 롤백 · 배포 순서**
- 위험
  - `EXT_ONLY`를 빠뜨리고 폐쇄망에 띄우면 화면용 API가 모두 열린다. 실행 명령(architecture.md)에 반드시 넣고, 띄운 뒤 `/api/v1/me`가 404인지 확인한다.
  - 폐쇄망 인스턴스도 같은 DB 계정으로 접속한다(요청 pool `DB_POOL_MAX`만큼 연결이 늘어난다).
  - `REQUEST_HOST`는 호출하는 쪽이 보낸 값이라 폐쇄망에서는 꾸밀 수 있다. 인증에는 쓰지 않는다.
- 롤백: 폐쇄망 인스턴스를 멈추고 운영 Backend를 이전 버전으로 되돌린 뒤 `ALTER TABLE R_EXT_CALL_LOG DROP COLUMN REQUEST_HOST;`, `DELETE FROM R_SCHEMA_VERSION WHERE VERSION = 'V037';`.
- 배포 순서: `V037` 적용 → 운영 Backend 배포(새 Backend는 이 컬럼에 쓴다. 먼저 배포하면 호출 기록만 실패하고 응답은 그대로다) → 폐쇄망 인스턴스 실행.
