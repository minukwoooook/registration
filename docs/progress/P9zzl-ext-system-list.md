# P9zzl. 외부 조회 API: System 목록

계획: [plan/P9zzl-ext-system-list.md](../plan/P9zzl-ext-system-list.md)

## 한 일
- 2026-12-07: P9zzk 검토 때 제안했다가 범위에서 빠진 System 목록 API를 사용자가 요청. 결정(사용 중지 System 포함 + `inUse`, 추가 필드 없음). 계획, [api.md](../api.md#외부-조회), [ADR-0041](../adr/0041-external-read-api-shared-token.md)(API 목록에 한 줄) 작성.
- 테스트 먼저(`tests/db/test_ext_api.py` 5건). Red: 라우트 없음 `assert 404 == 401`·`assert 404 == 200`, `KeyError: 'systems'`.
- 구현: `app/models/ext.py`(`ExtSystemListed`, `ExtSystemList`), `app/services/ext.py`(`system_list`, 기존 `repositories/systems.list_all` 재사용), `app/api/ext.py`(`systems_router`, 같은 `require_key`), `app/main.py`, `make gen-api`.
- 독립 검토([test-reviewer](../../harness/prompts/test-reviewer.md)): 결함 없음. 키 없이 닿는 경로 없음(끝 `/`는 본문 없이 307, HEAD·OPTIONS·POST는 405), `/ext/systems/{system_code}` 라우터와 충돌 없음, 기준 1~4 모두 단언 있음. 후속:
  - 테스트 보강: 사용 중이면서 발행 전인 System(BETA, 그룹 `Infra`)을 fixture에 더해 "발행 전"을 "사용 중지"와 분리해 확인.
  - 바꾸지 않음(추정 위험, 기록만): `systems.list_all`은 System마다 건수·버전·Sync 서브쿼리와 담당자(`R_V_HR_USER`) 조회를 해서 외부 목록에는 필요 이상이다. 관리자 System 목록과 같은 쿼리·의존성이고 System 수가 적어 그대로 둔다. 잦은 호출로 부하가 보이면 4개 컬럼 전용 쿼리로 바꾼다. `SCOPE`에 CHECK 제약이 없어 P/PR 외 값이 DB에 직접 들어가면 500(관리자 목록과 같은 영향).

## 확인
- `tests/db/test_ext_api.py` 39 passed(새 5건 포함).
- 검토 후속 뒤 `tests/db/test_ext_api.py` 39 passed, ruff 통과.
- `verify.py focused` PASS(9/9). 처음 실행은 테스트 한 줄 E501, 다음은 import 순서(I001)로 FAIL, 고친 뒤 통과.
- 검토 후속 뒤 `verify.py full` PASS(18/18: tests/unit 590, tests/db 862, Vitest 1057, build).
- E2E는 실행하지 않았다(화면 변경 없음, P9zzk와 같은 사용자 결정).

## 남은 일
- 없음. 사용자 확인(2026-12-07: 검토 후 full 통과면 커밋) 후 완료 처리, `p9zzl-done` 태그.
