# 진행 기록

[implementation-plan.md](implementation-plan.md)의 단계별 진행 상황을 기록한다. 계획은 그 문서에, **실제로 된 일**은 이 문서에 적는다.

- 단계를 마치면(완료 기준 통과 + 사용자 확인) 상태를 `완료`로 바꾸고, 완료 커밋에 `pN-done` 태그를 단다(로컬 태그, push 하지 않음).
- 단계마다 아래 세 가지를 남긴다: **문서와 달라진 점**(문서는 이미 고쳤고 여기에는 요약만), **남은 일**(다음 단계로 넘긴 것), **다음 단계 전에 정할 것**.

## 현황

| 단계 | 상태 | 완료일 | 태그 |
|---|---|---|---|
| P0 환경 | 완료 | 2026-09-29 | `p0-done` |
| P1 기반 | 완료 | 2026-09-30 | `p1-done` |
| P2 System 정의 | 대기 | | |
| P3 Project | 대기 | | |
| P4 Registration 기본 | 대기 | | |
| P5 Registration 확장 | 대기 | | |
| P6 선후행 · Link | 대기 | | |
| P7 기본 System · 추천 · 알람 | 대기 | | |
| P8 Health Check | 대기 | | |
| P9 일괄 적용 · 비교 · View | 대기 | | |
| P10 이관 준비 | 대기 | | |

## P0. 환경 셋업

**결과**: 빈 볼륨에서 `make up`, `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 28 · DB 통합 17 · Frontend 12), `make e2e`(5)가 통과했다.

**문서와 달라진 점**
- 결정 D1~D4, D8~D10 확정.
- 사용자를 확인할 수 없으면 401 `UNAUTHENTICATED`(api.md). 요청 본문 형식 오류의 `fields`는 `{ field, reason }`(api.md).
- 적용기 기록용 테이블(`SCHEMA_VERSION`, 로컬 전용 `DEV_SCRIPT_LOG`)은 공통 컬럼 예외(erd.md).
- 메일 stub `DEV_MAIL_OUTBOX`를 P0에서 만들었다(D8, 원래 P7).

**구현 메모**
- `db/dev`는 `stub/` → `seed/` 순으로 적용하고 `DEV_SCRIPT_LOG`에 기록한다. `db-init`은 미적용분만, `make db-reset`은 스키마를 비우고 전부 적용한다.
- 테스트 스키마 `REG_TEST`는 XE 볼륨을 처음 만들 때 `db/docker-init`이 만든다.
- Frontend는 `/me`를 `AppLayout` 안에서 조회한다(아직 다른 사용처가 없음).

**남은 일**
- `make job`은 있지만 `/internal/jobs/*`가 P7에 생기기 전까지는 404다.
- 부모 창에 알리는 경로에 `?userId=`가 들어 있다. 포털 연동 방식이 정해지면 뺄지 정한다.

**다음 단계 전에 정할 것**: D5(API 타입 공유, 추천 `openapi-typescript`).

## P1. 기반: 권한 · 기준 데이터 · ADMIN Query 실행기

**결과**: 빈 볼륨에서 `make up`, `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 86 · DB 통합 76 · Frontend 39), `make e2e`(P0 5 + P1 4)가 통과했다.

**문서와 달라진 점**
- D5 확정(`openapi-typescript`, `make gen-api`). openapi-typescript가 TypeScript 5를 요구해서 Frontend TypeScript를 6 → 5.9로 내렸다.
- `QUERY_REJECTED`의 `fields`는 `{ reason, detail }`이고, 사유는 `NOT_SELECT`, `MULTIPLE_STATEMENTS`, `FORBIDDEN_KEYWORD`, `BIND_NOT_ALLOWED`, `MISSING_COLUMN`, `TIMEOUT`, `SQL_ERROR`다(api.md). 실행 중 Oracle 오류와 닫히지 않은 따옴표·주석도 422 `SQL_ERROR`다.
- `POST /admin/queries/test`는 `{ purpose, sqlText, sampleProjectId?, sampleRevisionId? }`를 받는다. P1에서는 `:user_id`만 요청자로 바인딩하고 나머지는 NULL이다. 샘플 Project 선택은 P3에서 연결한다(api.md).
- 참조 중인 쿼리 삭제 409는 P1에서 Sub Category 타입의 목록 쿼리 참조로 먼저 생겼다(implementation-plan.md).
- Block·Label stub은 [Project, Revision]별 `DEV_BLOCK`, `DEV_LABEL`이다(erd.md).

**구현 메모**
- 실행기(`app/engine/query_executor.py`)는 주석을 지우고 문자열(`q'…'` 포함)과 따옴표 식별자를 가린 사본으로 검사한다. 금지 키워드: INSERT, UPDATE, DELETE, MERGE, DROP, CREATE, ALTER, TRUNCATE, GRANT, REVOKE, BEGIN, DECLARE, EXECUTE, EXEC, CALL, COMMIT, ROLLBACK, SAVEPOINT, LOCK. 추가 차단(DB link, DBMS_ 패키지 등)은 하지 않기로 했다.
- 타임아웃은 연결의 `call_timeout`으로 걸고, 끝나면 원래 값으로 되돌린다. thin 드라이버의 타임아웃 코드는 `DPY-4024`이고, 타임아웃 뒤에도 연결은 계속 쓸 수 있다.
- 실행기는 요청의 연결(같은 트랜잭션)에서 돈다.
- 코드 그룹 저장(`PUT /admin/codes/{group}`)은 그룹을 지우고 다시 넣는다. 그래서 행의 생성자·생성 시각이 저장 시점으로 바뀐다.
- DB 테스트는 테스트마다 테이블을 비우되, 마이그레이션이 넣은 시스템 코드(`CODE.SYSTEM_YN='Y'`)와 `INPUT_TYPE_ATTR_DEF`는 남긴다.
- 포털 iframe은 높이가 고정이라, 내용이 긴 대화상자는 본문만 스크롤하고 하단 버튼은 항상 보이게 했다.

**남은 일**
- System 문맥 검사(P System의 `:revision`, `:in_*` 대상)는 P2에서 추가한다. 빈 함수 자리는 두지 않았다.
- Sub Category 타입 삭제 시 Section 참조 검사는 P2, 확장 속성 삭제 시 값 검사는 P3에서 추가한다.
- `ADMIN_QUERY.RESULT_SPEC`, `LAST_TEST_AT`, `LAST_TEST_RESULT`는 테이블에만 있고 아직 쓰지 않는다.
- S11의 "팀별 과제명 · 관련 팀" 탭은 P3에서 채운다.

**다음 단계 전에 정할 것**: 없음(P2에 필요한 결정 항목 없음).
