# PRA Date 30일 뒤 모든 Registration이 끝난 Project는 배치가 종료하고, 사람이 다시 연 Project는 건드리지 않는다

**배경**: Project Status(진행/종료)는 사람이 직접 바꿨다. PRA Date가 지나면 "Close this Project?" 배지만 보였다. 그래서 지원이 끝난 Project가 계속 진행 중으로 남아 S1 기본 목록에 보였다(PRA 2025-12-31인 LOCAL Project가 2026-12에도 진행 중). `recompute-status`는 Registration Status만 바꾸므로 Project는 닫히지 않는다(사용자 요청, 2026-12-17).

**결정**:
- 새 배치 `POST /internal/jobs/close-projects`가 매일 조건을 채운 진행 중 Project를 종료한다. 판정과 변경은 Backend가 하고 Airflow는 호출만 한다([ADR-0004](0004-airflow-calls-backend.md)). `recompute-status`와 나눈다(사용자 결정): 결과 수와 실패가 따로 보이고 따로 끄고 켤 수 있다.
- 조건: PRA Date가 있고, 오늘(KST) ≥ PRA Date + 30일(처음에는 "+ 1개월"이었으나, 달 끝 처리가 Oracle `ADD_MONTHS`와 달라 회사 DB 미리보기 SQL과 배치가 다른 날짜를 내므로 사용자 결정으로 30일로 바꿨다. 30일이면 SQL `PRA_DATE + 30`과 Python이 같다), 그 Project의 모든 Registration이 `DONE` 또는 `DEACTIVATED`(없으면 날짜만). 기준과 예외는 사용자 결정이다(DEACTIVATED는 막지 않음, Registration 0건은 닫음, PRA가 비면 그대로). 규칙의 본문은 [spec.md](../spec.md) → Project Status.
- 사람이 종료된 Project를 다시 열면 `R_PROJECT.AUTO_CLOSE_YN = 'N'`으로 표시하고 배치는 그 Project를 다시 닫지 않는다(사용자 결정). 사람이 다시 닫는 것은 언제든 된다.
- 판정은 저장된 Registration Status를 읽는다. 그래서 Airflow에서는 `registry_recompute_status` DAG의 다음 task로 `recompute-status` 뒤에 실행한다([airflow-dag-spec.md](../airflow-dag-spec.md#close-projects)).

## Considered Options

- **`recompute-status`에 합치기**: 기각(사용자 결정). DAG는 그대로지만 응답에 숫자가 섞이고 한쪽 실패가 다른 쪽을 막는다.
- **다시 연 Project도 PRA Date가 바뀌면 다시 대상**: 기각. "다시 열었는데 PRA를 고쳤더니 닫혔다"는 경우가 생겨 예측하기 어렵다.
- **매번 다시 닫기**: 기각. [Mark as ongoing]이 다음 실행까지만 유효해 의미가 없다.
- **표시 대신 상태 이력 테이블로 판단**: 기각. 지금 Project Status 변경 이력이 없고, 필요한 것은 "사람이 다시 열었는지" 하나다.

## Consequences

- 이 결정 전에는 다시 연 기록이 없다. 첫 실행에서 예전에 사람이 일부러 다시 연 Project도 조건을 채우면 닫힌다. 배포 전에 `db/company/007_auto_close_preview.sql`로 목록을 보고, 닫히면 안 되는 Project는 `AUTO_CLOSE_YN = 'N'`으로 둔다.
- 종료의 효과는 사람이 닫은 것과 같다(알람·추천 중지, 기본 목록에서 빠짐). 지원 기간을 PRA 뒤로 늘린 Registration이 있으면 그 건이 DONE이 될 때까지 닫히지 않는다.
- 배포 순서는 V034 → Backend → Airflow다.
