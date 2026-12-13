# P9zzq. 외부 조회 API: `status=ALL`

계획: [plan/P9zzq-ext-status-all.md](../plan/P9zzq-ext-status-all.md)

## 한 일
- 2026-12-11: 사용자 요청(모든 상태를 받는 `ALL`). 결정(`ALL`은 혼자서만, 다른 상태와 함께면 400 `ALL_WITH_OTHERS`, 대상은 `status`를 받는 두 API, 기본값은 그대로). 계획, [api.md](../api.md#외부-조회) 두 행과 Project 목록 설명 작성.
- 테스트 먼저(`tests/db/test_ext_api.py` 6건). Red: `ALL`이 허용 값이 아니라 `assert 400 == 200`, `fields: [{field: status.0, reason: literal_error}]`. 키 검사 2건은 처음부터 통과(키 검사가 값 검증보다 먼저, 회귀 방지용).
- 구현: `app/models/ext.py`(`ExtStatusFilter`, 응답의 `ExtStatus`는 그대로), `app/api/ext.py`(두 경로의 `status` 타입), `app/services/ext.py`(`_status_filter`: 없으면 기본값, `ALL`이면 None = 모든 상태, 섞이면 400), `make gen-api`.
- 독립 검토([test-reviewer](../../harness/prompts/test-reviewer.md)): 결함 없음. 키 없이 닿는 경로 없음, `ALL`은 SQL에 들어가지 않음(None = IN 절 없음), 응답 `status`는 4개 값 그대로, `_status_filter`는 SQL 없이 `SET TRANSACTION READ ONLY` 전에 실행. 후속:
  - 테스트 보강: 4개 상태가 모두 있는 데이터(EVT2 `INCOMPLETE`, EVT3 `DONE` 추가)에서 `ALL`이 전부 돌려주는지, `ALL`을 두 번 준 응답 본문이 한 번과 같은지.
  - 바꾸지 않음(기록만): `ALL_WITH_OTHERS` 검사가 System 조회·Project 판정보다 먼저라, 둘이 함께 틀리면 404·409보다 400이 먼저 나온다(명세에 순서 없음, 기존 값 검증과 같은 방향). `ALL`은 "필터 없음"이라 코드 표에 다섯째 상태가 생기면 응답 검증에서 500이 될 수 있지만, `status` 없는 P9zzo 기본 동작과 같은 기존 구조다.

## 확인
- `tests/db/test_ext_api.py` 72 passed(새 6건 포함), ruff 통과.
- `make gen-api`, `verify.py focused` PASS(9/9).
- 검토 후속 뒤 `tests/db/test_ext_api.py` 72 passed, ruff 통과.
- 사용자 결정(2026-12-11): 검토 후 커밋·push(`d3def70`).
- `verify.py full`(커밋 `8470ae2`, P9zzq·P9zzr 함께): PASS 18/18 (backend unit 607, tests/db 943, Vitest 1076, build).
- E2E: 화면 변경이 없어 생략(P9zzo·P9zzp와 같음).
- 완료(사용자 확인, 2026-12-14). 회사 DB `V031`은 운영에 적용됨([notes.md](notes.md) 「회사 운영 환경 적용 확인」).
