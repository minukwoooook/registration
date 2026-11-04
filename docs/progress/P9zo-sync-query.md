# P9zo. Sync Query: 진행 기록

계획: [plan/P9zo-sync-query.md](../plan/P9zo-sync-query.md)

## 한 일
- 2026-11-04: 설계 결정(사용자와 논의). 설계 문서 수정, [ADR-0033](../adr/0033-sync-query-writes-to-system-db.md) 추가.
- 2026-11-04: 설계 리뷰 반영(사용자 확인). Registration별 실행 직렬화와 `SKIPPED`·`SUPERSEDED`, `get_conn` 커밋 후 넘기기, 문장별 실행 단위(Item Section 명시), 쓰기 대상 문법 축소와 DB 사전 확인, 실행 직전 확인, 시도별 정의 이력 ID, 로컬 대상 스키마 `REG_SYNC_T`. 앞서 확인 요청한 다섯 가지(등록 완료 범위, ORA-00904, 문제 상태에서도 실행, ADMIN 누구나 재실행, 30분 끊김)는 제안대로 확정.

## 남은 일
- 계획의 "만드는 순서" 1~6 전부.
- 통합 확인, 사용자 보고.
