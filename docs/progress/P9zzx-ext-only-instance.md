# P9zzx. 외부 조회 API 전용 인스턴스 · 호출 기록에 Host

계획: [plan/P9zzx-ext-only-instance.md](../plan/P9zzx-ext-only-instance.md)

## 한 일 (2026-12-24)
- 문서 먼저: architecture.md(외부 조회 API 전용 인스턴스 단락, 회사 환경 표 `EXT_ONLY` 행, 「폐쇄망 외부 조회 API 인스턴스」 실행 방법), erd.md 7절 `REQUEST_HOST`, ADR-0050(Host 저장), company-handoff.md 5절(X0~X3).
- 테스트 먼저(Red 확인): `tests/db/test_ext_only_app.py`(기준 1~4), `tests/db/test_ext_auth.py`에 Host 2개와 기존 기록 테스트의 `request_host` 확인.
  - 실패 이유: `ORA-00904: "REQUEST_HOST": invalid identifier`, `assert 200 == 404`(`/api/v1/me`·`/internal/jobs/recompute-status`가 열려 있음), `assert <SyncWorker …> is None`.
- 구현: `V037__ext_call_log_host.sql`, `config.ext_only`, `main.py`(`ext_only`이면 외부 조회 API 라우터 3개와 `/healthz`만 등록, Sync worker 없음), `ext_call_log.py`(Host 255바이트), `ext_clients.insert_call`.

## 검사
- `tests/db/test_ext_only_app.py tests/db/test_ext_auth.py`: 36 passed. 관련 tests/db(`test_ext_auth`, `test_ext_only_app`, `test_ext_api`, `test_ext_clients_api`, `test_ext_token_check_view`): 157 passed.
- `verify.py focused`: PASS (9/9).
- `verify.py full`: PASS (18/18). tests/db 1064 passed, unit 665 passed, Vitest 1092 passed, build 통과. 첫 실행은 도중에 `make db-reset`을 함께 돌려 Oracle 컨테이너가 다시 뜨면서 tests/db가 접속 오류(`DPY-6001`)로 실패했고, 다른 작업 없이 다시 돌려 통과했다.
- `make db-reset` 2회: 두 번 다 V001~V037과 dev 파일이 같게 적용됨.
- 실제 프로세스 확인(로컬 `REG`, `EXT_ONLY=true`를 환경 변수로): `/healthz` 200, `/api/v1/me`·`/api/v1/admin/ext-tokens`(`X-User-Id: adm01`) 404, `/internal/jobs/recompute-status`(토큰 포함) 404, `/api/v1/ext/systems`(공유 키) 200이고 `R_EXT_CALL_LOG`에 `200 closed-host.example.net:8765`. `--env-file`로 띄웠을 때는 `/api/v1/me` 404만 확인했다.
- `make e2e-smoke`: 12 passed.
- `make e2e`: 101 passed, 2 failed. 실패는 S8 두 건으로 이번 변경과 관계없고, 두 파일 단독 3회 연속 통과(3 passed ×3).
  - `p9zl/scroll-and-add-cards.spec.ts:60` `toHaveValue` 실패
  - `p9zq/item-guidance.spec.ts:84` `toBeVisible` 실패

## 독립 리뷰 반영 (2026-12-24)
- 리뷰 지적(확인함): `EXT_ONLY`에서도 `/docs`·`/redoc`·`/openapi.json`이 200, 테스트가 외부 조회 API 라우터 3개 중 1개만 부름, 전체 경로 목록 검사 없음, `EXT_ONLY` 쪽 Host 단언 없음, 공유 키·롤백 순서가 문서에 없음.
- 반영: `EXT_ONLY`이면 API 문서 끔(`main.py`). 테스트 추가(라우터 3개 각 200, 앱 경로와 `app.openapi()` 경로가 모두 `/api/v1/ext/` 또는 `/healthz`, 문서 경로 404, `EXT_ONLY` 호출 기록의 `CLIENT_ID`·`REQUEST_HOST`). 문서: 폐쇄망에도 `EXTERNAL_API_TOKEN`을 넣음(사용자 결정), 롤백은 폐쇄망 인스턴스를 먼저 멈춤.
- Red 확인: `/docs` `assert 200 == 404`, 경로 목록에 `/docs`·`/openapi.json`·`/redoc`. 변이 확인: `EXT_ONLY` 분기에 `me.router`를 넣으면 3개 실패, `projects_router`를 빼면 1개 실패(되돌림).
- 검사: `test_ext_only_app.py` 14 passed, 관련 tests/db 162 passed, `verify.py focused` PASS (9/9). `verify.py full`·E2E는 다시 돌리지 않았다(바뀐 것은 `EXT_ONLY` 분기와 테스트·문서뿐이고 기본 모드 경로는 그대로).

## 남은 일
- 회사 적용: company-handoff.md 5절 X0~X3.

## 다음 행동
- 완료(사용자 확인 2026-12-24, `p9zzx-done`). 회사 적용은 company-handoff.md 5절.
