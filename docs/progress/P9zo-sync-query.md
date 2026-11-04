# P9zo. Sync Query: 진행 기록

계획: [plan/P9zo-sync-query.md](../plan/P9zo-sync-query.md)

## 한 일
- 2026-11-04: 설계 결정(사용자와 논의). 설계 문서 수정, [ADR-0033](../adr/0033-sync-query-writes-to-system-db.md) 추가.
- 2026-11-04: 설계 리뷰 반영(사용자 확인). Registration별 실행 직렬화와 `SKIPPED`·`SUPERSEDED`, `get_conn` 커밋 후 넘기기, 문장별 실행 단위(Item Section 명시), 쓰기 대상 문법 축소와 DB 사전 확인, 실행 직전 확인, 시도별 정의 이력 ID, 로컬 대상 스키마 `REG_SYNC_T`. 앞서 확인 요청한 다섯 가지(등록 완료 범위, ORA-00904, 문제 상태에서도 실행, ADMIN 누구나 재실행, 30분 끊김)는 제안대로 확정.
- 2026-11-04: 두 번째 설계 리뷰 반영(사용자 확인). 커밋 후 넘기기와 응답 전 커밋은 [P9zp](../plan/P9zp-transaction-boundary.md)로 먼저 한다. 대기 행(`SYNC_JOB`)을 Registration별 변경 번호(`SYNC_STATE`: 요청 번호·반영 번호)로 바꿈, 반영 기준은 현재 값. 트리거를 이유 코드 대신 결과(상태 전환, 값 지문)로 판정. 바인드 값 한 번 읽기, 큐 크기 제한, `GET /registrations/{id}/sync` 추가. 문장 안 함수 호출 위험은 수용. Sync 전용 DB 계정은 회사 DB에서 불가.
- 2026-11-05: P9zp 완료 뒤 세 번째 설계 수정(사용자 결정, 코드 없음). 질문할 때 기술 용어는 영어로 썼다(실행기 → Sync worker).
  - lost wakeup: 시도가 잠금을 **푼 뒤에** `SYNC_STATE`를 다시 읽고 남은 요청이 있으면 다시 시작. 잠금을 쥔 채 확인하면, 확인과 해제 사이에 커밋된 저장을 넘겨받은 worker가 SKIP LOCKED로 끝나 다음 `sync-retry`까지 늦어졌다. spec의 "기다렸다가 실행"과 architecture의 "그대로 둔다" 불일치도 함께 정리.
  - 요청 번호를 값보다 먼저 읽는다(반대 순서면 옛 값을 반영하고 반영 번호를 올릴 수 있음). 잠금 행 동시 생성의 ORA-00001은 이미 있는 것으로 본다.
  - Item 삭제·이름 변경: S5의 이름 변경은 삭제 + 추가다(`REG_ITEM` 이름을 UPDATE하지 않음). Registration 단위 DELETE + Item 단위 INSERT의 **전체 교체 작성법**을 spec·S8 안내 예시로 둔다. 그래서 "Item 삭제"를 미룬 목록에서 뺐다. 삭제된 Item 전용 문장은 기각(ADR-0033).
  - `sync-retry`는 Sync Query를 요청 안에서 실행하지 않고 Sync worker queue에 빈 자리만큼 넘긴 뒤 바로 응답(`{ recovered, queued, pending }`). time budget 방식은 기각(ADR-0033).
  - Sync worker: `SYNC_WORKERS`(기본 2), `SYNC_QUEUE_SIZE`(기본 1000), Sync pool 최대 worker 수 × 2, queue 중복 ID 안 넣음, 종료 때 새 넘기기 거부와 진행 중 시도 최대 30초 대기.
  - 고친 문서: spec.md(Sync Query), architecture.md(sync runner, 배치 작업), api.md(재실행, `sync-retry` 응답), erd.md(`SYNC_REG_LOCK`), ui/screens.md(S8 Sync 탭 예시), ADR-0033, ADR-0034(용어), 계획, progress.md.

## 남은 일
- 다른 세션에서 설계 평가 → 반영할 것이 있으면 사용자 확인 후 문서 수정.
- 계획의 "만드는 순서" 1~6 전부.
- 통합 확인, 사용자 보고.
