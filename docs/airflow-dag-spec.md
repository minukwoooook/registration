# Airflow DAG 명세 (배치 작업 6종)

Registry Backend의 배치 작업을 사내 Airflow에서 주기적으로 호출하는 DAG를 만들기 위한 명세입니다. 이 문서만 보고 DAG 코드를 작성할 수 있도록 썼습니다. DAG 코드는 사내 Airflow repo에 두고, 이 repo에는 이 명세만 둡니다. 작업이 바뀌면 이 문서를 먼저 고칩니다([implementation-plan.md → P11](implementation-plan.md#p11-배치-연동-airflow)).

## 변경 사항

이미 만든 DAG에서 바꿀 것만 적습니다. 본문은 늘 최신 전체 명세입니다.

| 날짜 | 바꿀 것 |
|---|---|
| 2026-12 (P9zzu) | `registry_recompute_status` DAG에 두 번째 task `close_projects`(`close-projects` 호출)를 추가하고 `recompute >> close_projects`로 잇습니다. 첫 task의 `task_id`는 `recompute`로 둡니다(이전 예시의 `call`이면 바꿉니다). 설정은 [close-projects](#close-projects), 코드는 [예시](#예시-dag-하나)를 봅니다. 다른 DAG 4개는 그대로입니다. Backend(V034 포함)가 먼저 배포된 뒤에 추가합니다. 그 전에 부르면 `404`입니다 |

## 대상 환경

| 항목 | 값 |
|---|---|
| Airflow | **3.0.2** |
| `apache-airflow-providers-http` | **5.3.0** |
| 호출 대상 | Registry Backend, 공용 HTTPS 주소 `https://at.company.net/registration` ([company-handoff.md](company-handoff.md) O9) |
| 시간대 | 모든 주기는 **KST(`Asia/Seoul`)** 기준 |

- Airflow는 Backend와 다른 클러스터에 있으므로 k8s 서비스 이름이 아니라 위 공용 HTTPS 주소로 부릅니다. 토큰이 평문으로 클러스터 사이를 지나가지 않게 하려는 것입니다.
- 공용 ingress가 `/registration`을 떼고 Backend에 넘깁니다. 그래서 호출 주소는 `https://at.company.net/registration/internal/jobs/<작업>`이고, Backend가 받는 경로는 `/internal/jobs/<작업>`입니다. `/api/v1`은 붙지 않습니다.
- Backend는 서버 시간대와 관계없이 날짜를 KST로 계산합니다. DAG의 실행 시각만 KST로 맞추면 됩니다.

## 공통 호출 규약

모든 작업이 같은 규약을 따릅니다.

| 항목 | 값 |
|---|---|
| 메서드 | `POST` |
| URL | `https://at.company.net/registration/internal/jobs/{job}` |
| 요청 헤더 | `Authorization: Bearer <INTERNAL_API_TOKEN>`. `Bearer`와 공백 하나, 토큰을 이 표기 그대로 씁니다 |
| 요청 본문 | 없음. 쿼리 파라미터도 없음 |
| 성공 | `200`, `Content-Type: application/json`, 작업별 JSON(아래). 필드 이름은 camelCase |
| 토큰 없음·틀림 | `401`, 본문 `{"code": "UNAUTHENTICATED", "message": "...", "fields": []}`. 재시도해도 성공하지 않습니다. 다만 `HttpOperator`는 401도 재시도하므로, 실패 알림은 재시도를 다 쓴 뒤에 옵니다 |
| 서버 오류 | `500`. 작업은 하나의 DB 트랜잭션이라 **실패하면 전부 롤백**되고 아무것도 반영되지 않습니다. 예외는 `sync-retry`로, 끊긴 시도 정리와 실패 메일을 먼저 커밋한 뒤 Sync worker에 넘깁니다(다시 실행해도 안전합니다) |
| 응답 대기 한도 | 공용 ingress의 `proxy-read-timeout`이 **330초**입니다. 330초를 넘기면 ingress가 `504`를 돌려주지만 **Backend는 작업을 끝까지 하고 커밋합니다.** 그래서 `504`는 "실패"가 아니라 "결과를 모름"입니다. Airflow는 이를 실패로 보고 재시도하므로, 재시도가 아직 돌고 있는 첫 실행과 겹칠 수 있습니다(`max_active_runs=1`로는 막지 못합니다). 재시도하는 네 작업은 겹쳐도 결과가 같습니다. `recompute-status`는 첫 실행이 잡은 행 잠금을 기다려 늦어질 뿐입니다 |

- 성공 판정은 **HTTP 200**만 봅니다. 응답 JSON의 숫자는 로그로 남기기만 하고 성공·실패 판정에 쓰지 않습니다(0도 정상입니다).
- `INTERNAL_API_TOKEN`은 Backend 환경 변수와 같은 값입니다. Registry 담당자에게 받습니다.

## 작업별 명세

| DAG ID | 작업 (`{job}`) | 주기 (KST) | cron | 재시도 | 재시도 간격 |
|---|---|---|---|---|---|
| `registry_recompute_status` | `recompute-status` → `close-projects` (task 2개, 순서대로) | 매일 00:10 | `10 0 * * *` | 각 2 | 10분 |
| `registry_milestone_alarm` | `milestone-alarm` | 매일 08:00 | `0 8 * * *` | 2 | 10분 |
| `registry_health_check` | `health-check` | 매시간 정각 | `0 * * * *` | 0 | - |
| `registry_purge_history` | `purge-history` | 매일 03:00 | `0 3 * * *` | 2 | 10분 |
| `registry_sync_retry` | `sync-retry` | 5분마다 | `*/5 * * * *` | 0 | - |

### recompute-status

- **하는 일**: 모든 Registration의 상태를 다시 계산합니다. 날짜가 지나 DONE이 된 건과 전사 데이터 변경을 반영합니다. 바뀐 건은 이벤트 이력에 이유 `DATE`, 변경자 `SYSTEM`으로 남습니다.
- **응답**: `{"changed": 12}`: 상태가 바뀐 Registration 수.
- **다시 실행**: 안전합니다. 같은 날 다시 돌리면 이미 반영된 상태라 `changed`가 0입니다.
- **주의**: 실행하는 동안 Registration 행을 잠그고 끝에 한 번 커밋합니다. 그동안 사용자 저장이 기다리므로 사용자가 적은 00:10에 돌립니다. 시각을 낮 시간으로 옮기지 않습니다.

### close-projects

- **하는 일**: 자동 종료 조건을 채운 진행 중 Project를 종료합니다([spec.md](spec.md) → Project Status). 조건: PRA Date + 30일이 지났고, 그 Project의 모든 Registration이 DONE 또는 DEACTIVATED이고, 사람이 다시 연 Project가 아닙니다. 변경자는 `SYSTEM`입니다.
- **실행 위치**: `registry_recompute_status` DAG의 두 번째 task입니다(`recompute >> close_projects`). 저장된 Registration Status를 읽으므로 그날의 `recompute-status`가 성공한 뒤에 돌아야 같은 날 DONE이 된 건까지 보고 닫습니다. `recompute-status`가 최종 실패하면 그날은 돌지 않습니다(Airflow 기본 `all_success`). 다음 날 실행이 이어받으므로 정상입니다.
- **응답**: `{"closed": 2}`: 이번에 종료한 Project 수.
- **다시 실행·겹침**: 안전합니다. 같은 날 다시 돌리면 이미 닫혀 `closed`가 0입니다. 겹쳐 돌아도 종료하는 UPDATE가 조건을 다시 확인하므로 같은 Project를 두 번 세지 않습니다.
- **재시도**: 2번, 간격 10분. `execution_timeout` 10분. 보통 몇 초 안에 끝납니다.

### milestone-alarm

- **하는 일**: Alarm Rule과 전사 Milestone 날짜를 대조해, 오늘 보낼 알림 메일을 메일 발송 테이블에 넣습니다. 보낸 기록(`NOTI_LOG`)으로 같은 알림을 두 번 보내지 않습니다.
- **응답**: `{"sent": 3}`: 이번에 넣은 메일 수.
- **다시 실행**: 안전합니다. 이미 보낸 알림은 건너뜁니다. 하루를 놓쳐도 다음 실행이 아직 지나지 않은 알림을 보냅니다.
- **참고**: 회사 DB에 전사 Milestone View(`R_V_ERP_MILESTONE`)가 아직 연결되지 않아, 연결 전에는 늘 `{"sent": 0}`입니다. 정상입니다.

### health-check

- **하는 일**: 상태 체크 쿼리가 있는 System의 IN_PROGRESS Registration을 하나씩 체크하고 결과를 저장합니다. 연속 FAIL이 정확히 2번째가 되면 담당자에게 메일을 넣습니다.
- **응답**: `{"checked": 40}`: 체크한 Registration 수.
- **다시 실행**: 결과는 덮어쓰지만, **FAIL 연속 횟수가 실행할 때마다 올라갑니다.** 재시도하면 "2시간 연속 FAIL" 메일이 한 시간 안에 나갈 수 있습니다. 그래서 **재시도하지 않습니다.** 다음 정각 실행이 다시 체크합니다.
- **시간**: 체크 하나에 최대 5초가 걸릴 수 있어 대상이 많으면 깁니다. 330초를 넘겨 `504`가 나와도 Backend는 끝까지 실행합니다.

### purge-history

- **하는 일**: 90일이 지난 상태 체크 이력, 화면 작업 기록, Sync 시도 기록과, 삭제된 Registration의 Sync 상태 중 마지막 시도 뒤 90일이 지난 것을 삭제합니다.
- **응답**: `{"healthHist": 120, "jobRuns": 3, "syncRuns": 40, "syncStates": 0}`: 표마다 지운 행 수.
- **다시 실행**: 안전합니다. 두 번째 실행은 지울 것이 없어 모두 0입니다.

### sync-retry

- **하는 일**: 끊긴 Sync 시도를 실패로 정리하고, 새로 실패한 건을 System별 메일로 묶어 넣고, 다시 실행할 Registration을 Backend 안의 Sync worker에 넘긴 뒤 **바로 응답합니다.** Sync 자체는 응답 뒤에 Backend가 실행하므로 호출은 짧습니다.
- **응답**: `{"recovered": 0, "failMails": 0, "queued": 2, "pending": 0}`: 끊긴 시도로 처리한 수, 넣은 실패 메일 수, 이번에 넘긴 수, 자리가 없어 못 넘기고 남은 수(다음 호출이 가져갑니다).
- **다시 실행·겹침**: 안전합니다. 같은 Registration은 Backend가 한 번에 하나만 실행합니다. 그래도 5분마다 도는 작업이라 실패해도 **재시도하지 않습니다.** 다음 실행이 이어받습니다.

## DAG 공통 설정

| 설정 | 값 | 이유 |
|---|---|---|
| DAG 하나에 task 하나 | `HttpOperator` 하나. 예외: `registry_recompute_status`는 `recompute >> close_projects` 두 개 | 업무 로직은 Backend에 있습니다. DAG는 호출만 합니다. `close-projects`는 `recompute-status`가 끝난 뒤에 돌아야 해서 같은 DAG에 둡니다 |
| `start_date` | 배포일 이전의 고정 날짜, `tz="Asia/Seoul"` (`pendulum.datetime(2026, 12, 1, tz="Asia/Seoul")`) | cron을 KST로 해석하게 합니다. Airflow 기본 시간대가 UTC일 수 있습니다 |
| `catchup` | `False` (명시) | 켜는 순간 지난 날짜 실행이 몰리지 않게 합니다. 3.0의 기본값도 `False`지만 사내 설정에 따라 다를 수 있어 적습니다 |
| `max_active_runs` | `1` | 같은 작업이 겹쳐 실행되지 않게 합니다 |
| `max_active_tasks` | `1` | |
| 호출 타임아웃 | 요청 타임아웃 **340초** (`extra_options={"timeout": 340}`) | ingress 한도(330초)보다 조금 길게 둬서, 끊기면 ingress의 `504`가 먼저 오게 합니다 |
| `execution_timeout` | `sync-retry` 2분, 나머지 10분 | Airflow가 task를 무한정 붙잡지 않게 합니다 |
| `retries`·`retry_delay` | 위 작업 표 | |
| 실패 알림 | 사내 Airflow에서 쓰는 방식(메일, 메신저 콜백 등)으로 **모든 DAG**에 겁니다. 재시도를 다 쓰고 최종 실패할 때만 보냅니다 | 토큰이 틀리면 401로 실패하고 알림이 와야 합니다(완료 기준) |
| `tags` | `["registry"]` | |
| 응답 로그 | `log_response=True` | 응답 JSON의 숫자를 실행 로그에서 봅니다 |

### Connection과 토큰

- Connection ID `registry_backend`, 종류 **HTTP**.
  - Host: `https://at.company.net/registration` (scheme과 경로까지 포함)
  - Password: `INTERNAL_API_TOKEN` 값
- Connection은 Airflow UI에서 만듭니다. URI 문자열이나 환경 변수로 주면 Host의 경로(`/registration`)가 다르게 해석될 수 있으므로, 그렇게 만들었다면 첫 실행 로그의 URL을 꼭 확인합니다.
- 헤더는 Connection의 password로 만듭니다: `headers={"Authorization": "Bearer {{ conn.registry_backend.password }}"}`. `headers`는 `HttpOperator`의 템플릿 필드입니다. 토큰을 DAG 코드나 Variable에 평문으로 넣지 않습니다.
- 사내 인증서: `at.company.net`이 사내 CA 인증서를 쓰면 Airflow worker가 그 CA를 신뢰해야 합니다. 신뢰하지 않으면 CA 파일 경로를 `extra_options={"verify": "<CA 파일 경로>"}`로 줍니다. 인증서 검사를 끄지(`verify=False`) 않습니다.

### 버전별 작성 규칙 (Airflow 3.0.2, http provider 5.3.0)

- DAG import: `from airflow.sdk import DAG`.
- operator: `from airflow.providers.http.operators.http import HttpOperator`. `SimpleHttpOperator`는 provider 5.x에 없으므로 쓰지 않습니다.
- 스케줄 인자는 `schedule="<cron>"`입니다. `schedule_interval`은 3.0에서 없어졌습니다.
- `HttpOperator`는 `endpoint`가 `/`로 시작하지 않으면 Connection Host 뒤에 `/`를 넣어 붙입니다. `endpoint="internal/jobs/recompute-status"`로 주고, 실제 호출 URL이 `https://at.company.net/registration/internal/jobs/recompute-status`인지 첫 실행 로그에서 확인합니다.
- 위 내용이 설치된 버전과 다르면 설치된 버전의 문서를 따르고, 이 명세의 설정 값(주기, 재시도, 타임아웃, 겹침 방지)은 그대로 지킵니다.

### 예시 (DAG 하나)

```python
from datetime import timedelta

import pendulum
from airflow.providers.http.operators.http import HttpOperator
from airflow.sdk import DAG

with DAG(
    dag_id="registry_recompute_status",
    schedule="10 0 * * *",
    start_date=pendulum.datetime(2026, 12, 1, tz="Asia/Seoul"),
    catchup=False,
    max_active_runs=1,
    max_active_tasks=1,
    tags=["registry"],
    default_args={
        "retries": 2,
        "retry_delay": timedelta(minutes=10),
        "execution_timeout": timedelta(minutes=10),
        # "on_failure_callback": <사내 실패 알림>,
    },
) as dag:
    recompute = HttpOperator(
        task_id="recompute",
        http_conn_id="registry_backend",
        endpoint="internal/jobs/recompute-status",
        method="POST",
        headers={"Authorization": "Bearer {{ conn.registry_backend.password }}"},
        extra_options={"timeout": 340},
        log_response=True,
    )
    close_projects = HttpOperator(
        task_id="close_projects",
        http_conn_id="registry_backend",
        endpoint="internal/jobs/close-projects",
        method="POST",
        headers={"Authorization": "Bearer {{ conn.registry_backend.password }}"},
        extra_options={"timeout": 340},
        log_response=True,
    )
    recompute >> close_projects
```

나머지 4개는 task 하나(`HttpOperator` 하나)로, 작업 표의 DAG ID, cron, endpoint, 재시도와 `execution_timeout`만 바꿉니다. 한 파일에서 반복문으로 만들어도 됩니다.

## 디버깅할 곳

응답에는 개수만 담습니다. 무엇이 바뀌었는지는 Backend가 DB에 남기고, 실행 시각·걸린 시간·실패 원인은 Backend 로그에 남깁니다. DAG에는 디버깅용 로직을 넣지 않습니다.

| 알고 싶은 것 | 볼 곳 |
|---|---|
| 호출 성공 여부와 개수 | Airflow task 로그(`log_response=True`) |
| Backend에서 언제 시작·끝났고 얼마나 걸렸나, `504` 뒤에 실제로 끝났나, 같은 작업이 겹쳤나 | Backend Pod 로그. 작업마다 `job <작업> started`와 `job <작업> finished in 42.3s: {"changed": 12}`(응답과 같은 JSON) 두 줄을 남깁니다. 실패하면 `job <작업> failed after 3.1s`와 traceback입니다. 로거 이름은 `app.api.jobs`입니다 |
| 어떤 Registration의 상태가 바뀌었나 | 이벤트 이력(이유 `DATE`, 변경자 `SYSTEM`) |
| 어떤 Project가 자동 종료됐나 | Backend 로그의 `closed Projects [12, 15]`(로거 `app.services.project_close`), `R_PROJECT`의 `STATUS = 'CLOSED'`이고 `UPDATED_BY = 'SYSTEM'`인 행 |
| 어떤 알림을 누구에게 보냈나 | `NOTI_LOG`, 메일 발송 테이블(운영은 `ANTS_EMAIL`) |
| 상태 체크 결과와 연속 FAIL 횟수 | 상태 체크 이력·최신 결과(`HEALTH_HIST`, `HEALTH_LATEST`), S8 System 편집 화면의 상태 체크 탭 |
| Sync 시도와 실패 이유 | `SYNC_RUN`, `SYNC_STATE`, S8 System 편집 화면의 Sync 탭 실행 결과 |

- 표의 테이블 이름은 설계 문서 표기이고, DB에서 조회할 때는 앞에 `R_`를 붙입니다(예: `R_NOTI_LOG`). 메일 테이블은 운영에서 `ANTS_EMAIL`입니다.
- `finished` 줄은 커밋 직전에 남습니다. 그 뒤 커밋이 실패하면 `500`과 traceback이 따로 남습니다.
- Airflow 로그와 Backend 로그를 시각으로 맞춰 봅니다. Backend 로그 시각은 Pod 시간대를 따릅니다.

## 적용 후 확인

1. DAG 5개를 하나씩 **수동 실행**해 모두 성공하고(`registry_recompute_status`는 `recompute` 다음에 `close_projects`가 이어 돌고), 로그의 응답 JSON 필드가 위와 같은지 봅니다. Backend 로그에 같은 작업의 `started`·`finished` 줄이 있는지도 봅니다.
2. 실행 로그와 task의 Rendered Template 화면에서 `Authorization` 헤더의 토큰이 `***`로 가려져 보이는지 확인합니다. 그대로 보이면 사내 Airflow의 비밀값 가림 설정을 확인합니다.
3. Connection의 password를 잠시 틀린 값으로 바꿔 한 DAG를 수동 실행하면 `401`로 실패하고 실패 알림이 오는지 봅니다. 확인 뒤 되돌립니다.
4. 하루가 지난 뒤 각 DAG가 스케줄대로 한 번 이상 실행된 기록이 있는지 봅니다. `recompute-status`가 00:10 KST에 실행됐고 `close_projects`가 그 뒤에 이어 돌았는지 확인합니다. Airflow UI가 UTC로 표시하면 전날 15:10으로 보이는 것이 정상이고, 00:10 UTC(09:10 KST)에 실행됐다면 시간대 설정이 잘못된 것입니다.
5. 결과 확인: 상태가 바뀐 Registration의 이벤트 이력(`DATE`), 자동 종료된 Project(`UPDATED_BY = 'SYSTEM'`), 메일 발송 테이블(운영은 `ANTS_EMAIL`), 상태 체크 최신 결과, 이력 정리 건수.
