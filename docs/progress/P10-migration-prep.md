# P10 진행 기록: 이관 준비 (축소 완료)

계획: [implementation-plan.md](../implementation-plan.md) → P10. 별도 plan 파일은 없다.

## 한 일 (2026-12-11)
- 앱은 이 단계 전에 회사 운영 환경에 적용되어 실사용 중이다(사용자 확인). 그래서 P10을 줄여서 닫았다(사용자 결정).
  - 운영 적용으로 대신한 것: 이관 문서(환경 변수, `V_` View 재정의, adapter 교체 지점, 마이그레이션 적용 절차), 19c 스모크 체크리스트, 운영 규모 응답 시간 확인.
  - 운영에 적용된 것: 마이그레이션 `V023`~`V031`, Jira 연결, `VITE_PORTAL_ORIGIN`·`MAIL_LINK_BASE`, 포털 연동(`userId` 덮어쓰기 포함), 메일(운영 배포본만 `ANTS_EMAIL`), Block 목록 ADMIN Query. 기록: [notes.md](notes.md) 「회사 운영 환경 적용 확인」.
  - P10 중에 한 변경: ADMIN 목록을 View `R_V_ADMIN`(회사 role `SYSTEM_ADMIN`)으로 바꿨다. 기록: [notes.md](notes.md) 「ADMIN 목록을 View `R_V_ADMIN`으로」.
- 배치 작업 명세는 P11로 옮겼다([implementation-plan.md](../implementation-plan.md) → P11).
- README 미결 사항과 [progress.md](../progress.md) 열린 항목을 운영 상태에 맞게 정리했다.

## 확인 결과
- `verify.py full`: PASS 18/18 (backend unit 607, tests/db 944, Vitest 1076, build).
- 전체 회귀 생략(사유: 이미 회사 운영 환경에 적용되어 실사용 중이다. 같은 날 `R_V_ADMIN` 변경 때 `tests/db` 전체 944 passed, E2E p0 7/7을 확인했다).

## 남은 일
- 회사 환경 연계(`R_V_ERP_MILESTONE`, Label 목록, `PRODUCT_TYPE`)와 `006_admin_view.sql` 적용은 [progress.md](../progress.md) 열린 항목에 있다. 단계에 묶지 않는다.
- 배치 작업 명세와 Airflow 연동: P11.
