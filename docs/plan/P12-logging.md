# P12. Backend 로그 파일 · 디버깅 로그

**목표**: 회사 Backend Pod의 PVC(`/logs`)에 KST 날짜별 로그 파일을 남기고, 지난 달 파일은 월별로 압축하고, 3개월이 지난 것은 지운다. 이슈가 났을 때 요청 하나를 로그로 따라갈 수 있게 로그를 보강한다(사용자 요청 2026-12-14).

**범위**
- 로그 출력(`app/logging_config.py`): 환경 변수 `LOG_DIR`가 있으면 표준 출력(stderr)과 함께 `$LOG_DIR/registration-YYYY-MM-DD.log`(KST 날짜)에 쓴다. 없으면 지금처럼 표준 출력만. 시각은 KST로 찍는다.
- 정리: 날짜가 바뀌어 새 파일을 열 때(시작 포함) 백그라운드 thread가 지난 달의 일별 파일을 `registration-YYYY-MM.tar.gz`로 묶고 원본을 지운다. 이번 달 기준 4개월 이상 지난 달(이번 달이 12월이면 8월과 그 이전)의 압축·일별 파일을 지운다.
- 요청 로그: 요청마다 요청 ID를 만들어 응답 헤더 `X-Request-Id`로 돌려주고, 그 요청 안에서 찍힌 모든 로그 줄에 붙인다. 요청이 끝나면 method, 경로, 상태 코드, 걸린 시간, 사용자 ID를 한 줄로 남긴다(`/healthz` 제외). 처리되지 않은 예외는 traceback과 함께 남긴다.
- 오류 로그: `ApiError`·검증 오류·HTTP 오류 응답의 상태, 코드, 메시지, fields를 남긴다. 서비스가 삼켜서 화면에 빈 값·실패 문구로만 보이던 것(Query executor의 거부·시간 초과·SQL 오류, 옵션 API 실패, Action 플러그인 실패)을 WARNING으로 남긴다.
- 바뀌지 않는 것: 응답 본문, 상태 코드, 트랜잭션 경계, Query executor의 판정, DB, Frontend.

**결정**
1. 회사 Backend는 Pod 1개, uvicorn 프로세스 1개다(CMD에 `--workers` 없음, 사용자 확인 2026-12-14). 파일 이름에 Pod 이름을 넣지 않는다. 그래도 여러 프로세스가 같은 디렉터리에 써도 깨지지 않게, 파일 이름을 바꾸는(rotate) 대신 날짜 이름 파일에 이어 쓰고 정리는 잠금 파일(`flock`)로 한 프로세스만 한다.
2. `LOG_DIR`가 있는데 디렉터리를 만들거나 쓸 수 없으면 시작할 때 멈춘다(PVC 설정 오류가 조용히 묻히지 않게). 실행 중 쓰기 오류는 Python logging 기본대로 stderr에 알리고 요청은 계속한다.
3. 로그에 입력값 내용, 토큰, ADMIN SQL 전문은 남기지 않는다. 사용자 ID, 경로(경로 파라미터의 ID 포함), 오류 코드, Oracle 오류 메시지는 남긴다.
4. 로그 날짜는 실제 시각 기준이다(`app.clock`의 고정 날짜·dev clock을 따르지 않는다. 그것은 업무 판정용이다).
5. 처리되지 않은 예외의 500 응답은 Starlette의 바깥 미들웨어가 만들어 `X-Request-Id` 헤더가 붙지 않는다. 같은 요청 ID가 traceback 줄과 요청 줄에 붙으므로 시각·사용자·경로로 찾는다.

**완료 기준**
1. `LOG_DIR`가 없으면 파일을 만들지 않는다. 있으면 기록 시각의 KST 날짜 파일에 쓰고, KST 자정(UTC 15:00)을 넘으면 다음 날짜 파일에 쓴다.
2. 정리: 이번 달이 2026-12이면 11월 일별 파일은 `registration-2026-11.tar.gz` 하나가 되고 원본은 없다. 8월과 그 이전의 압축·일별 파일은 지워지고 9·10·11월 압축과 12월 일별 파일은 남는다. 다시 실행해도 결과가 같다.
3. 모든 응답에 `X-Request-Id`가 있고, 요청 안의 로그 줄과 요청 줄에 같은 ID가 찍힌다. 요청 줄에 사용자 ID가 있다.
4. 처리되지 않은 예외는 ERROR와 traceback으로 남고 응답은 지금처럼 500이다.
5. 삼켜지던 Query executor 거부, 옵션 API 실패, 플러그인 실패가 WARNING으로 남는다.

**테스트**: 1·2는 `tests/unit/test_logging_files.py`(임시 디렉터리, 시각 주입). 3·4는 `tests/unit/test_request_log.py`(작은 FastAPI 앱 + `TestClient`). 사용자 ID는 `tests/db/test_auth_adapter.py`. 5는 `tests/unit/test_query_executor.py`와 옵션 API·플러그인 단위 테스트 파일. 테스트를 먼저 쓴다.

**위험과 배포 순서**
- auth adapter와 Query executor를 건드린다(로그만 추가, 판정은 그대로). 독립 검토를 제안한다.
- 배포: k8s에서 PVC를 `/logs`에 마운트하고 `LOG_DIR=/logs`를 넣은 뒤 Backend를 배포한다. 컨테이너 사용자가 `/logs`에 쓸 수 있어야 한다(아니면 시작 실패, 결정 2). DB 변경 없음. 되돌리기는 `LOG_DIR`를 빼거나 이전 Backend 재배포.
- 표준 출력에는 uvicorn 기본 access 로그와 이 단계의 요청 줄이 둘 다 찍힌다. 파일에는 이 단계의 줄만 남는다.

**검증**: `verify.py focused` + `tests/db/test_auth_adapter.py`·jobs 관련 `tests/db`, 단계 완료 때 `verify.py full`. 화면 변경이 없으므로 E2E는 `make e2e-smoke`만.
