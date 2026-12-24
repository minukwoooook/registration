# P9zzv 진행 기록: 외부 API 클라이언트별 토큰 · 호출 기록 · API Token 관리 화면

계획: [plan/P9zzv-ext-api-clients.md](../plan/P9zzv-ext-api-clients.md)

## 한 일
- 2026-12-23: 결정 확인(API Client `SYSTEM`/`USER`, 클라이언트당 토큰 여러 개 · 만료일 선택, 호출 1건당 기록 · 401 포함 · 오류 body만 · IP 없음 · 무기한 보관, 호출 기록·집계 화면 없음(DB 직접 조회), 목록에 마지막 호출 시각, 공유 키는 전환 기간 `LEGACY`로 허용, ADMIN ▾ "API Token 관리"). 계획 작성, 단계 등록.
- 2026-12-23: 문서(ADR-0050, ADR-0041·0043 대체 표시, ADR 색인, CONTEXT.md API Client·API Token, erd.md `EXT_CLIENT`·`EXT_TOKEN`·`EXT_CALL_LOG`와 집계 예시 SQL, api.md 외부 조회 인증·ADMIN API, screens.md S13·라우트·메뉴, architecture.md, ext-api-guide.md, company-handoff.md 3절).

- 2026-12-23: 구현(test-first).
  - Red: unit `ModuleNotFoundError: No module named 'app.services.ext_auth'`, tests/db `test_ext_clients_api.py` 24 failed(라우트 없음, 404), `test_ext_auth.py` `ImportError: cannot import name 'ext_call_log'`.
  - `V035`(`R_EXT_CLIENT`·`R_EXT_TOKEN`·`R_EXT_CALL_LOG`, 코드 그룹 `EXT_CLIENT_TYPE`, `LEGACY` 1행), `services/ext_auth`(토큰 규칙, `authenticate`), `repositories/ext_clients`, `api/ext.py` `require_key`(별도 연결로 확인: 조회 트랜잭션은 `SET TRANSACTION READ ONLY`로 시작해야 한다), `api/ext_call_log.py`(ASGI, CORS 안쪽이라 preflight 제외, 응답 뒤 별도 연결), `/admin/ext-clients`, 요청 로그 줄 `user=ext-client:<id>`, tests/db cleanup이 `LEGACY` 행을 남기게 함, `make gen-api`, S13 `ApiTokensPage`, 메뉴·라우트, AdminLayout(S13은 System 관리 머리를 쓰지 않음).
  - 구현 중 발견: Oracle 예약어라 바인드 이름 `:by` 불가(ORA-01745); FastAPI 0.141은 `route.path`에 include prefix가 없어 `/api/v1`을 붙인다; antd Modal은 닫힌 뒤에도 내용을 DOM에 남겨 토큰 대화상자에 `destroyOnHidden`; 화면 확인에서 REQUESTED_AT(앱 KST)과 CREATED_AT(DB 시각)이 어긋나 DB 시각으로 바꿨다.
  - 검사: unit 661 통과(새 16), 새 tests/db 47 통과, 관련 tests/db(ext, transaction, jobs, auth, owner views, migrate) 145 통과, Vitest 새 9 + AdminLayout, `verify.py focused` 12/12, `make e2e-stage S=p9zzv` 2/2, 화면 1440/1100/820 콘솔 오류 없음.

- 2026-12-23: 단계 완료 검사. `verify.py full` 18/18 통과(backend unit 661, tests/db 1033, Vitest 1088, build). `make e2e-smoke` 12/12, `make e2e` 103 통과(실패·flaky 없음).

- 2026-12-23: 독립 검토(하위 에이전트). 받아들인 것: 처리하지 못한 오류의 500은 `ERROR_BODY`를 비우고 원인은 같은 REQUEST_ID의 앱 로그(사용자 결정), 인증 안 된 호출 증가는 위험으로 기록(사용자 결정), `LEGACY` 행이 없으면 500 대신 401, 테스트 추가(DB 시각 범위, 매칭 안 된 경로, 만료·사용 안 함 401 기록, 500 body 없음), 롤백에 `R_CODE` 삭제. 검토의 "USER 사용자 필수 Vitest 없음"은 확인해 보니 틀렸다.
- 2026-12-23: 재설계(사용자 요청). 토큰을 Fernet으로 암호화해 `TOKEN_ENC`에 두고 [보기]로 다시 보며 보기마다 `R_EXT_TOKEN_VIEW`에 기록(키 `EXT_TOKEN_KEY`, 인증은 복호화하지 않음). 화면은 표 하나 · 토큰 1개 = 1행, [Token 발급] 대화상자 안에서 주체(시스템/사용자) 선택 → 정보 → 발급, 행의 [재발급]·[수정]·[폐기], 분할 상세 패널 없음. 샘플 UI 확인 뒤 문서(plan, ADR-0050, erd, api, screens S13, architecture, CONTEXT, company-handoff T0) 수정.
  - Red: unit `ImportError: cannot import name 'TokenKeyMissing' from 'app.services.ext_auth'`, tests/db `pydantic_core ValidationError: 1 validation error for Settings`(56 errors), Vitest 새 엔드포인트 MSW 핸들러 없음으로 실패.
  - 검사: unit test_ext_tokens 20, tests/db test_ext_auth + test_ext_clients_api 56, 변이 확인(시간 단위·LEGACY None 확인을 바꾸면 해당 테스트 실패, 되돌림), Vitest apiTokens 10, `make e2e-stage S=p9zzv` 2/2.
- 2026-12-23: 화면 확인 1440/1100/820(콘솔 경고·오류 없음, 좁은 폭은 표 안 가로 스크롤). 발견: 클립보드 API가 없으면(HTTP 접속) [복사]가 "복사했습니다"라고 거짓으로 알렸다. Red `Unable to find an element with the text: 복사하지 못했습니다. 토큰을 직접 선택해 복사하세요.` → 수정, Vitest apiTokens 12 통과. `verify.py focused` 15/15(unit 665, Vitest 47), tests/db `test_ext_*.py` 135 통과.

- 2026-12-23: 재설계 뒤 단계 완료 검사. `verify.py full` 18/18(backend unit 665, tests/db 1042, Vitest 1091, build). `make e2e-smoke` 12/12. `make e2e` 102 통과 · 1 실패: p9zg "Input Groups made in S8 show as zones …"(알려진 flake, Environment [위로] 뒤 순서가 5초 안에 바뀌지 않음, S8 기능이라 이 단계 변경과 무관). 단독 재실행 `make e2e-stage S=p9zg` 3회 연속 통과.

- 2026-12-24: screens.md S13에 복사 실패 문구 추가(사용자 요청). 재설계 코드로 독립 검토 다시 진행.

- 2026-12-24: 로컬 화면 500(사용자 보고). 원인: 로컬 `REG`에는 재설계 전 V035가 적용돼 있었고 V035 파일을 고친 뒤 다시 돌지 않아 `TOKEN_ENC`·`R_EXT_TOKEN_VIEW`가 없었다(`ORA-00904: "T"."TOKEN_ENC": invalid identifier`). 테스트 스키마는 매번 새로 만들어 드러나지 않았다. 사용자 승인 뒤 `REG`에서 V035 객체·코드·버전 행을 지우고 다시 적용, `GET /admin/ext-tokens` 200 확인. 회사에는 V035가 나가지 않아 영향 없음.
- 2026-12-24: 재검토(하위 에이전트) 결과 반영(사용자 승인).
  - [보기]로 연 채 [폐기]하면 원문이 남았다. Red `Unable to find an element with the text: reg_RNQ7n0ew••••••••` → 폐기 성공 시 그 행의 펼침을 닫음.
  - 원문을 담은 응답(발급·재발급·보기)에 `Cache-Control: no-store`. Red `assert [None, None, None] == ['no-store', ...]` → 세 경로에 의존성 추가. api.md에 적음.
  - tests/db: 실패한 보기(폐기·키 없음·다른 키·PM 403) 뒤 `R_EXT_TOKEN_VIEW` 0행 단언 추가(처음부터 통과, 빠진 확인을 채움). 키 없이 재발급해도 토큰 행이 늘지 않는 것은 기존 `_rows` 단언이 이미 확인한다.
  - company-handoff T0에 로컬 키를 쓰지 말라는 문장.
  - 받아들이지 않음: 폐기와 보기가 동시에 오면 한 번 원문이 나갈 수 있음(보기 기록이 남고 실익 없음).
  - 검사: Vitest apiTokens 13, tests/db test_ext_clients_api 32, `make e2e-stage S=p9zzv` 2/2.

- 2026-12-24: 재검토 반영 뒤 단계 완료 검사. `verify.py full` 18/18(backend unit 665, tests/db 1043, Vitest 1092, build). `make e2e-smoke` 12/12, `make e2e` 103 통과(실패·flaky 없음).

- 2026-12-24: 사용자 확인, 완료(`p9zzv-done`). 다른 시스템 API가 이 토큰을 검증용 View로 쓰는 일은 다음 단계로 잡는다(사용자 결정: 지금 유효한 토큰만, 모든 시스템 공통).

## 남은 일
- 회사: [company-handoff.md](../company-handoff.md) 3절(T0 `EXT_TOKEN_KEY` Secret, T1~T3).
