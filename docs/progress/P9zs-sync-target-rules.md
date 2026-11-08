# P9zs 진행 기록

계획: [plan/P9zs-sync-target-rules.md](../plan/P9zs-sync-target-rules.md)

## 완료

- 설계 문서 수정: spec, erd, api, ADR-0036, backend/CLAUDE.md
- 대상 확인에서 앱 스키마 조건과 `R_` 조건 제거, `WRITE_TARGET_FORBIDDEN`과 화면 문구 제거
- `V024` 이력 보호 트리거. 테스트 정리(`clean_tables`)는 정리하는 동안만 트리거를 끈다.
- 테스트: Backend unit 571, DB 700, Vitest 822 통과
- E2E 87 통과(2026-11-07). 사용자 확인 후 완료(2026-11-08).

## 회사 환경에 남은 일

- 회사 DB: `V024`에 `CREATE TRIGGER` 권한이 필요하다. 새 Backend 배포와 함께 적용한다.
- `make lint`는 미추적 파일 `backend/app/db_company.py:35`(F841)에서 멈춘다. 이 단계의 변경이 아니다.
