# P11 배치 연동 (Airflow) 진행 기록

계획: [plan/P11-airflow.md](../plan/P11-airflow.md)

## 된 일

- 2026-12-14: DAG 작성용 명세 [airflow-dag-spec.md](../airflow-dag-spec.md) 작성(Airflow 3.0.2, http provider 5.3.0). 응답 모양, 다시 실행 안전성, 타임아웃은 코드(`app/api/jobs.py`, 서비스, `app/clock.py`)와 회사 ingress 설정(`proxy-read-timeout` 330초)에서 확인했다.

- 2026-12-14: 토큰 검사 수정. `require_token`이 외부 조회 API처럼 바이트로 비교한다(비ASCII `Authorization`이 500 → 401). 테스트 먼저: `tests/unit/test_jobs_token.py`가 `TypeError: comparing strings with non-ASCII characters is not supported`로 실패하는 것을 확인한 뒤 고쳤다. `tests/db/test_jobs_api.py`에도 HTTP 경로 테스트를 더했다
- 2026-12-14: 빈 토큰 거부. `INTERNAL_API_TOKEN`이 비어 있으면 `Bearer `만으로 통과하던 것을 모든 호출 401로 막았다(외부 조회 API와 같음, [api.md](../api.md#내부)). 단위 테스트가 `DID NOT RAISE ApiError`로 실패하는 것을 확인한 뒤 고쳤다.

- 2026-12-14: 독립 검토 OK(차단 문제 없음). 지적에 따라 명세 보완: `sync-retry`는 중간 커밋이 있음, `504` 뒤 재시도가 첫 실행과 겹칠 수 있음, 401도 재시도됨, Connection은 UI로 만들고 토큰 가림 확인.
- 2026-12-14: 배치 작업 로그. `/internal/jobs/*` 다섯 개가 Backend 로그에 시작, 걸린 시간과 응답 JSON, 또는 실패와 traceback을 남긴다(`app/api/jobs.py` `_logged`, 응답·동작은 그대로). 명세에 "디버깅할 곳" 절 추가. 테스트 먼저: `tests/db/test_jobs_api.py` 두 개가 `IndexError`·`assert 0 == 1`(로그 없음)로 실패하는 것을 확인한 뒤 고쳤다. 명세 적용 후 확인 4번의 시간대 문장도 바로잡았다.

## 남은 일

- 명세 사용자 확인(완료 기준 1).
- 회사 환경: DAG 작성·배포, 수동 실행, 틀린 토큰 확인, 스케줄 실행 확인(완료 기준 3).

## 검사

- 2026-12-14 `verify.py quick`: 통과 3/3(링크 포함).
- 2026-12-14 토큰 수정 뒤 `tests/unit/test_jobs_token.py` 5 passed, `verify.py focused` 통과 6/6(backend unit 612). `REVIEW REQUIRED`(auth 경로).
- 2026-12-14 빈 토큰 수정 뒤: `test_jobs_token.py`와 jobs 관련 `tests/db` 6개 파일 84 passed, `verify.py focused` 6/6(backend unit 615).
- 2026-12-14 배치 로그 독립 검토 OK(차단 문제 없음, 명세 화면 이름·`R_` 접두어 문구 보완).
- 2026-12-14 배치 로그 추가 뒤: `test_jobs_token.py`와 jobs 관련 `tests/db` 6개 파일 86 passed, `verify.py focused` 6/6(backend unit 615). `REVIEW REQUIRED`(batch 경로).

## 다음 행동

명세 사용자 확인 뒤 회사 환경에서 DAG 작성·확인(완료 기준 3).
