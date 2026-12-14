# P11. 배치 연동 (Airflow)

**목표**: 사내 Airflow(3.0.2, `apache-airflow-providers-http` 5.3.0)가 배치 작업 5종을 주기대로 호출한다. 이 repo에서는 DAG 작성용 명세를 쓰고, DAG 코드는 사용자가 이 명세를 LLM에 넘겨 사내 Airflow repo에 작성한다(사용자 결정 2026-12-14).

**범위**
- 명세: [airflow-dag-spec.md](../airflow-dag-spec.md). 이 문서만 보고 DAG를 쓸 수 있게 한다: 호출 규약, 작업별 응답·다시 실행·겹침, DAG 설정 값(cron, 재시도, 타임아웃, `max_active_runs`), Connection·토큰, 버전별 작성 규칙, 예시, 적용 후 확인.
- 토큰 검사 수정: `/internal/jobs/*`의 `require_token`(`app/api/jobs.py`)이 `Authorization`에 ASCII가 아닌 문자가 있으면 401 대신 500이다. 외부 조회 API처럼 바이트로 비교한다. 테스트를 먼저 쓴다(auth, 버그 수정).
- 바뀌지 않는 것: 작업 5종의 동작과 응답 모양, 다른 API, DB.

**결정**
1. 주기(KST): `recompute-status` 00:10, `milestone-alarm` 08:00, `health-check` 매시간 정각, `purge-history` 03:00(architecture.md의 "매일"을 시각으로 정함), `sync-retry` 5분마다.
2. 재시도: `health-check`는 재시도하면 FAIL 연속 횟수가 올라가 메일이 앞당겨지므로 0, `sync-retry`는 5분 뒤 다음 실행이 이어받으므로 0, 나머지 2회·10분 간격.
3. 호출 타임아웃 340초: 공용 ingress `proxy-read-timeout` 330초보다 길게 둬 ingress `504`가 먼저 오게 한다. `504`여도 Backend는 끝까지 실행·커밋한다.
4. 토큰은 Connection `registry_backend`의 password에 두고 헤더 템플릿으로 넣는다.

**완료 기준** (로컬에 Airflow가 없으므로 공통 완료 기준 대신)
1. 명세가 Airflow 3.0.2·http provider 5.3.0 기준으로 DAG 5개를 쓸 수 있는 내용을 담는다(사용자 확인).
2. 토큰에 ASCII가 아닌 문자가 있으면 401 `UNAUTHENTICATED`다. 맞는 토큰은 그대로 200이다.
3. 회사 환경: DAG 5개 수동 실행이 성공하고 응답이 명세와 맞다. 틀린 토큰은 401로 실패하고 실패 알림이 온다. 스케줄로 한 번씩 실행된 기록이 남는다(`recompute-status`가 00:10 KST).
4. `milestone-alarm`의 실제 메일 확인은 `R_V_ERP_MILESTONE` 연결 뒤로 미룬다. 그 전에는 호출 성공(`sent: 0`)만 본다.

**테스트**: 기준 2는 `tests/db/test_jobs*.py`(또는 jobs API를 다루는 기존 파일)에 비ASCII 토큰 401 테스트를 먼저 쓴다. 기준 1·3은 사용자가 확인한다.

**위험과 배포 순서**
- 토큰 수정은 auth 경로다. 독립 검토를 제안한다. 배포는 Backend만, DB 변경 없음. 되돌리기는 이전 Backend 재배포.
- Airflow가 `at.company.net`의 사내 CA를 신뢰하지 않으면 TLS 오류로 실패한다([company-handoff.md](../company-handoff.md) O9). 인증서 검사를 끄지 않고 CA 파일을 준다.
- `recompute-status`는 실행하는 동안 Registration 행을 잠근다. 낮 시간으로 옮기지 않는다.

**검증**: `verify.py focused` + 관련 `tests/db`, 단계 완료 때 `verify.py full`.
