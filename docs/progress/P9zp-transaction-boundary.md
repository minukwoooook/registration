# P9zp. 트랜잭션 경계: 진행 기록

계획: [plan/P9zp-transaction-boundary.md](../plan/P9zp-transaction-boundary.md)

## 한 일
- 2026-11-04: P9zo 설계 리뷰에서 나온 두 문제(응답 뒤 커밋, `request.state`에 묶인 커밋 후 넘기기)를 P9zo 앞의 별도 단계로 하기로 함(사용자 결정). 계획, [ADR-0034](../adr/0034-commit-before-response-and-after-commit.md) 작성.

- 2026-11-04: 설계 문서 반영(architecture, api 규약, backend/CLAUDE.md)은 등록 커밋(88b655e)에 이미 들어 있음을 확인.
- 2026-11-04: 만드는 순서 1~4 완료.
  - 1: 모든 `Depends(get_conn)` → `scope="function"`(auth adapter 포함). 실제 앱에서 커밋이 실패하면 500이고 저장 안 됨(전에는 200), 응답 뒤 도는 background 작업이 다른 연결에서 커밋된 값을 봄.
  - 2: `tests/unit/test_transaction_scope.py`가 앱의 모든 라우트(포함된 router와 하위 의존성까지)를 훑어 `get_conn` scope를 검사. 엔드포인트와 auth adapter가 연결 하나를 받음(`pool.acquire` 1회).
  - 3: `app/db.py`에 `unit_of_work(pool)`, `commit(conn)`, `after_commit(conn, fn)`. 커밋 후 작업은 연결 ID별 목록에 모으고, 커밋하면 등록 순서대로 실행(실패는 로그만), 롤백·커밋 실패면 버림, `unit_of_work` 밖이면 `RuntimeError`.
  - 4: `job_runner.execute`가 `unit_of_work`를 쓰고 단계마다 `commit(conn)`. 실패하면 롤백·남은 작업 버림 뒤 새 `unit_of_work`로 실패를 기록(전에는 건강한 연결이면 같은 연결을 썼음). `POST /health/run-all`의 요청 중간 `conn.commit()` 제거.

- 2026-11-04: `make lint` 통과. `make test` 백엔드 unit 467, db 582 통과.
- 2026-11-04: 통합 확인(로컬 앱, adm01). S5 Registration 5에서 값 저장 → 다시 불러와도 값이 보이고 상태가 등록 완료. S6 [지금 체크] → job 21 DONE(3/3), 백엔드 로그 오류 없음.

- 2026-11-04: `make test` Frontend 85파일 766건 통과, 다만 Vitest가 처리되지 않은 오류 1건으로 실패 처리(exit 2): `PivotTab.test.tsx` 실행 중 `ReferenceError: window is not defined`(react-dom scheduler, 환경 정리 뒤 실행). 이 단계는 Frontend를 바꾸지 않았고, 단독 3회 재실행은 모두 통과. 원인은 조사하지 않음.

- 2026-11-05: 사용자 확인. PivotTab 오류는 progress.md 열린 항목으로 남김(사용자 결정). 완료.

## 남은 일
- 없음. 다음은 [P9zo](P9zo-sync-query.md)(Sync 실행기 넘기기는 `after_commit`으로).
