# P9zzg. 외부 조회 API

계획: [plan/P9zzg-external-read-api.md](../plan/P9zzg-external-read-api.md)

## 한 일
- 2026-12-01: 계획, [ADR-0041](../adr/0041-external-read-api-shared-token.md), [api.md](../api.md#외부-조회) 초안 작성. 공유 키 1개, System 제한 없음, 읽기 전용 3개 API는 사용자가 확인했다.
- 2026-12-02: 사용자 확인(값은 항상 문자열 배열, 값 없는 키 생략, `/api/v1/ext`, 응답 예시대로).
- 테스트 먼저. Red:
  - db: `external_api_token — Extra inputs are not permitted`(설정 없음). 설정을 더한 뒤에는 17건 `assert 404 == …`(라우트 없음).
  - unit: `ModuleNotFoundError: No module named 'app.repositories.ext'`.
- 구현: `app/api/ext.py`(키 검사 `require_key`, 라우터 3개), `app/services/ext.py`(`assemble`, Revision 정규화, 정의), `app/repositories/ext.py`(`R_V_REG_SUMMARY`·`R_V_REG_VALUE` 조회), `app/models/ext.py`, `config.py`(`external_api_token`, 기본 빈 값), `main.py`, `.env.example`, `docker-compose.yml`, `make gen-api`.
- 독립 검토([test-reviewer](../../harness/prompts/test-reviewer.md)) 후속:
  - 버그: `Authorization`에 ASCII가 아닌 문자가 있으면 500. Red `TypeError: comparing strings with non-ASCII characters is not supported` → 바이트로 비교해 401.
  - 목록과 값 조회를 읽기 전용 트랜잭션 하나로 묶음(`SET TRANSACTION READ ONLY`). Red `Failed: DID NOT RAISE DatabaseError`(조회 뒤 쓰기가 막히지 않음) → ORA-01456.
  - 테스트 보강: `VALUE_SEQ` 순서(옵션 순서가 알파벳 순이 아닌 경우), DONE 건의 값(목록·단건), 같은 Project를 지원하는 두 System의 값 분리, API 저장 뒤 `updatedSince`에 잡힘, `supportStart` 실제 값 비교.
  - 바꾸지 않음: Sub Category 없는 Section의 Item(도메인상 생기지 않음).
- 시간대(사용자 결정 2026-12-02, "DB 시각 그대로"): 로컬 DB가 UTC(`SYSTIMESTAMP … +00:00`)라 "KST로 바꿔 비교"가 틀림. `updatedAt`은 DB 시각 그대로 시간대 없이 주고, 시간대가 붙은 `updatedSince`는 400(`HAS_TIME_ZONE`). Red `assert 200 == 400` → 통과.
- 문서와 달라진 점(문서는 고쳤음): `supportStart`도 `null` 가능, 시각 규칙(위), `Bearer` 표기 그대로, Project Code 대소문자 그대로, 읽기 전용 트랜잭션. `architecture.md`에 외부 조회 키 한 줄, P10 환경 변수 목록에 `EXTERNAL_API_TOKEN`. `jobs.py`의 같은 500 문제는 열린 항목에 남김.

## 확인
- 검토 전 코드: `verify.py full` PASS(18/18: tests/db 787, Vitest 1016, build). 전체 회귀 `make e2e` 99 passed(인증 경로·API 응답 모양이 바뀌어 전체 회귀, `@smoke` 포함).
- 검토 후속 뒤: `tests/db/test_ext_api.py` 26 passed, `tests/unit/test_ext_grouping.py` 4 passed.
- 응답 시간(로컬 시드, System `POM` 3건, 실행 중 backend 컨테이너에 키 설정 후): 첫 호출 0.07~0.39초, 이후 8~14ms. 키 없이 401. 시드가 작아 큰 System의 성능은 알 수 없다.
- 검토 후속 뒤 `verify.py full`: 17/18. 실패는 `backend.quick` ruff E501(`test_ext_api.py` 한 줄 101자)뿐이고 tests/db 795, Vitest 1016, build는 통과. 줄을 나눈 뒤 `verify.py quick` PASS(11/11), ext 테스트 30 passed. 바뀐 것이 테스트 한 줄의 줄바꿈뿐이라 `full`은 다시 돌리지 않았다.
- E2E는 검토 후속이 ext 모듈과 그 테스트만 바꿔 다시 돌리지 않았다(검토 전 전체 회귀 99 passed).

## 남은 일
- 없음. 사용자 확인(2026-12-02) 후 완료 처리, `p9zzg-done` 태그. 회사 환경에 `EXTERNAL_API_TOKEN`을 설정하기 전에는 API가 닫혀 있다(P10 이관 문서의 환경 변수 목록).
