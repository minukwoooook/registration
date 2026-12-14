# P12. Backend 로그 파일 · 디버깅 로그: 진행 기록

계획: [plan/P12-logging.md](../plan/P12-logging.md)

## 2026-12-14

**한 것**
- 문서 먼저: 계획 파일, [implementation-plan.md](../implementation-plan.md) P12 절·도표, [architecture.md](../architecture.md) → 로그 절과 이관 표의 `LOG_DIR`, [api.md](../api.md) 규약 표의 `X-Request-Id`.
- 테스트 먼저(Red 확인):
  - `tests/unit/test_logging_files.py`, `tests/unit/test_request_log.py`: `ModuleNotFoundError: No module named 'app.api.request_log'`(아직 없는 모듈).
  - 옵션 API 실패: `AssertionError: assert [] == ['WARNING', 'WARNING']`. 플러그인 실패·Query executor 거부: `ValueError: not enough values to unpack (expected 1, got 0)`(로그가 없음).
  - `tests/db/test_auth_adapter.py`(요청 줄의 사용자), `tests/db/test_query_executor_db.py`(ORA 메시지 로그)는 구현과 함께 추가해 Red를 따로 보지 않았다.
- 구현:
  - `app/logging_config.py`: KST 날짜 파일 handler, 월별 압축·삭제(`housekeep`, flock), 요청 ID record factory, KST 시각 형식.
  - `app/api/request_log.py`: 요청 ID·`X-Request-Id`·요청 줄·처리되지 않은 예외 traceback.
  - `app/api/errors.py`: 오류 응답을 로그로. `app/auth/adapter.py`: 요청 줄에 사용자 ID. `app/engine/query_executor.py`: 거부 사유 WARNING(SQL은 남기지 않음). `app/services/runtime.py`: 옵션 API·플러그인 실패 WARNING.
  - `app/config.py`: `LOG_DIR`(`log_dir`, 기본 빈 값 = stdout만). `app/main.py`: 설정을 읽은 뒤 로그 설정, `RequestLog`를 가장 바깥 미들웨어로.

**검사**
- 새·바뀐 단위 테스트 5개 파일: 90 passed.
- 관련 `tests/db`(auth adapter, Query executor, jobs, runtime, 트랜잭션, Action 플러그인, Health): 101 passed.
- `verify.py focused`: 6/6 PASS(단위 632).

**남은 것**
- 독립 검토(auth adapter·Query executor 경로라 `REVIEW REQUIRED`).
- 단계 완료: `verify.py full`, `make e2e-smoke`, 사용자 확인.
- 회사 환경: PVC를 `/logs`에 마운트, `LOG_DIR=/logs`, 배포 뒤 `/logs/registration-YYYY-MM-DD.log`가 생기고 요청 줄이 찍히는지 확인. 월별 압축은 1일 첫 로그 때 확인.

**독립 검토**(2026-12-14): 막는 문제 없음, 커밋해도 됨. 검토자가 단위 90 passed, `test_auth_adapter`·`test_query_executor_db` 24 passed를 직접 확인. 반영: 자정에 늦게 온 전날 줄이 지난 파일을 다시 만들지 않게(테스트 먼저, Red `assert 'new day\n' == 'new day\nlate\n'`), 표준 출력이 stderr임을 문서에, `/healthz`에 `X-Request-Id`가 없음을 api.md에, 걸린 시간에 background task가 들어감을 문서에. 남긴 참고: 줄마다 flush(네트워크 PVC면 지켜볼 것), Query 거부 WARNING이 많을 수 있음, `.tmp`·flock 경합·쓰기 오류 테스트 없음.

**단계 완료 검사**(2026-12-14, 커밋 `b87a255`)
- `verify.py full`: 17/18. Backend 단위 633·DB 950 passed, Frontend build PASS. 실패 1건은 Frontend `SystemEditPage.test.tsx` 「after the first publish, shows the published form from the versions tab (P9zx)」(문구 찾기 시간 초과, 5.4초). 이 단계는 Frontend를 바꾸지 않았고, 그 파일만 다시 돌리면 14 passed, Frontend 전체를 다시 돌리면 1076 passed(105 파일)라 부하로 인한 흔들림으로 본다.
- `make e2e-smoke`: 12 passed. 화면 변경이 없어 전체 회귀는 생략(계획의 검증 항목).

## 2026-12-15

- 파일 이름 앞부분을 `app`에서 `registration`으로(사용자 결정). `logging_config.PREFIX` 상수 하나로 만들 이름과 정리 패턴을 같이 바꾼다. 테스트를 먼저 바꿔 Red(`FileNotFoundError: …/registration-2026-12-14.log`) 확인. 늦은 전날 줄 테스트는 시작 날짜를 12-01로 바꿔 정리 thread 경합에 기대지 않게 했다(수정 전 코드로 되돌리면 여전히 실패). 이미 `/logs`에 쌓인 `app-*` 파일은 정리 대상이 아니므로 손으로 지운다.

**다음 행동**: 회사 환경 적용과 확인(`/logs` 날짜 파일, 요청 줄), 그 뒤 사용자 확인으로 완료.
