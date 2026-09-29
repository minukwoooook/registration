# 진행 기록

[implementation-plan.md](implementation-plan.md)의 단계별 진행 상황을 기록한다. 계획은 그 문서에, **실제로 된 일**은 이 문서에 적는다.

- 단계를 마치면(완료 기준 통과 + 사용자 확인) 상태를 `완료`로 바꾸고, 완료 커밋에 `pN-done` 태그를 단다(로컬 태그, push 하지 않음).
- 단계마다 아래 세 가지를 남긴다: **문서와 달라진 점**(문서는 이미 고쳤고 여기에는 요약만), **남은 일**(다음 단계로 넘긴 것), **다음 단계 전에 정할 것**.

## 현황

| 단계 | 상태 | 완료일 | 태그 |
|---|---|---|---|
| P0 환경 | 완료 | 2026-09-29 | `p0-done` |
| P1 기반 | 대기 | | |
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
