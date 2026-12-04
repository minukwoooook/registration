# P9zzh. 옵션 출처 API

계획: [plan/P9zzh-option-api.md](../plan/P9zzh-option-api.md)

## 한 일
- 2026-12-03: 계획 작성과 단계 등록.
  - 사용자와 정한 것: 사전 정의 방식, 화면 이름 "API로 가져오기", Jira 연결은 Backend 설정, Jira 선택은 Input마다 고정 또는 Jira 목록 Input 참조, 여러 Jira는 User Defined Item별 Input Group, 상한 없음, 포함 일치 필터, 저장 때 재확인, Jira DC 10.3 이상과 `/rest/api/2/project/{key}`의 `issueTypes`.
  - 리뷰 두 번을 반영했다.
    - 입력 폼(`InputForm.tsx`)과 S8 미리보기 경로
    - 저장 재확인 조건
    - 후보 목록 갱신 규칙
    - 저장 안에서 결과 재사용과 연결별 실패 기억
    - 목록 조회 중 DB 연결 놓기
    - 되돌리기 절차

- 2026-12-03: 설계 문서 수정(사용자 확인).
  - [spec.md](../spec.md): Input 타입 표, 입력 폼 → 목록에서 고르는 칸, 기본값 출처, 새 절 [옵션 API](../spec.md#옵션-api), 저장 재확인.
  - [erd.md](../erd.md): `option_source`에 `API`, `option_api_key`, `option_api_param.<name>`.
  - [api.md](../api.md): `GET /admin/option-apis`, `POST /admin/option-apis/test`, `/runtime/options`, 502 `OPTION_API_FAILED`, Draft 오류(`JIRA_REF_NOT_LIST` 등), 저장 오류 설명.
  - [screens.md](../ui/screens.md): S8 선택지 설정의 API 출처, 기본값 출처, 설정 요약, 미리보기, S5 목록 칸과 Dropdown 필터.
  - [architecture.md](../architecture.md): option APIs 모듈, Jira 옵션 API 연결 환경 변수.
  - `CONTEXT.md`: 옵션 API 용어. [ADR-0042](../adr/0042-predefined-option-apis.md)와 ADR 목록.
  - [progress.md](../progress.md) 열린 항목: `V027` 적용 순서, Jira 연결 환경 변수.

- 2026-12-03: 구현(커밋 `9d88884` 이후).
  - 테스트 먼저. Red(구현 전):
    - unit: `ModuleNotFoundError: No module named 'app.option_apis'`, `TypeError: DraftContext.__init__() got an unexpected keyword argument 'option_apis'`.
    - db: 같은 import 오류로 수집 실패.
    - Vitest(후보 목록 갱신, 옛 `InputRenderer`에 쿼리 출처로 돌림): 필터 `expected ['Main','Aux'] to deeply equal ['Aux']`, 늦은 응답 `expect(element).not.toBeInTheDocument()`, 실패 후 `expected ['ABC - Alpha'] to deeply equal []` 등 5건.
  - Backend: `app/option_apis/`(registry, jira, dev_fake), `draft_validator`(옵션 API 검사, `JIRA_REF_NOT_LIST`, `option_api_call_violations`), `runtime`(`is_api`, `prepare_api`, `OptionApiCalls`, `OptionApiFailed` 502), `registrations`(저장 재확인에 API, 저장당 `OptionApiCalls` 하나), `/runtime/options`(연결을 돌려준 뒤 호출), `/admin/option-apis`·`/test`(새 라우터), `auth/adapter`(`current_user_released`, `require_admin_released`), `versioning`(DraftContext), `main`(등록), `V027`.
  - Frontend: `PropertyPanel`(API 선택, Jira 연결 인자, 공용 `TemplateParamField`, 출처 선택지 세로 배치, API 기본값 안내), `definitionModel`(`API_PARAM_PREFIX`, `isJiraList`, 기본값 없음), `settingSummary`(API 태그, 필수 인자 확인), `reviewModel`, `labels`, `InputsTab`/`FormCanvas`(API 이름), `InputRenderer`(API 조회, 모든 Dropdown 포함 일치 필터, `useOptions` 갱신 규칙), `InputForm`(API에 `loadOptions`, `optionsKey`), `PreviewPane`(API는 옵션 API 테스트로).
  - 문서와 달라진 점(문서는 고쳤음):
    - 옵션 API가 받는 등록 정보에서 Item 이름을 뺐다(저장 때 같은 인자 결과 재사용을 위해. spec.md → 옵션 API → 실행).
    - S8 미리보기의 API 출처 칸도 샘플 Project가 필요하다(앞 칸 값을 받는 흐름이 샘플 폼에서만 이어진다. screens.md, plan 결정 11).
    - 출처 선택지 3개는 설정 영역에 나란히 들어가지 않아 세로로 쌓는다(screens.md).
    - `V027`의 `option_api_key` 정렬을 2로(조회 쿼리 자리, Button의 다중 선택 스위치보다 앞). 로컬 `REG`·`REG_E2E`에 이미 적용된 행은 UPDATE로 맞췄다.
  - 기존 테스트 변경: 문구 변경("쿼리나 API로")에 따른 기대 문구 3곳, `test_lookups_api.py`의 OPTION_SOURCE 기대값에 `API` 추가(+ option_api_key 라벨·순서 확인).

- 2026-12-04: 구현 커밋 `575f808`. 독립 검토(`harness/prompts/test-reviewer.md`): 운영 코드 확정 결함 없음. 반영(사용자 확인).
  - Jira redirect를 따라가지 않는다(토큰이 다른 주소로 가지 않게). Project 키 `.`·`..`는 호출하지 않는다. Red: `assert 200 == 302`, dot 키 호출됨.
  - 저장의 `OPTIONS_UNAVAILABLE`(옵션 API 실패)에 `detail`로 실패 메시지(Jira 이름)를 넣고 S5에 사유 뒤에 보인다. Red: `KeyError: 'detail'`, Vitest 문구 없음.
  - Button 목록을 불러오는 중 참조 값이 바뀌면 옛 결과로 창을 열지 않는다(`useOptions`). Red: 빈 대화상자가 열림.
  - 테스트 보강: 401(헤더 없음·모르는 사용자, `/admin/option-apis`·`/test`·`/runtime/options`), 참조 체인 목록 조회도 연결 없이 호출, dev 끔·Jira 설정 없음이면 API 목록이 비고 Draft 거부, JIRA 인자 템플릿의 바인드 규칙(다중 Button, 다른 Item Section). 마지막 둘은 처음부터 통과(공백 보강).
  - 수용하고 plan 위험에 기록: 타임아웃이 호출 전체 상한이 아님, 장애 때 요청 스레드 점유, ADMIN 시험 호출의 `revisionId` 소속 미확인.
  - 문서: spec.md(타임아웃 설명, redirect 실패, 저장 오류 메시지), api.md(`OPTIONS_UNAVAILABLE`의 `detail`), plan 위험.

## 확인
- `verify.py quick` PASS(3/3, 문서만 바뀜).
- 새 테스트: unit 141 passed(옵션 API 검증·Jira·호출 재사용 포함), `tests/db/test_option_apis_api.py` 24 passed, 관련 tests/db(runtime, registration_checks, action_plugins, auth_adapter, versioning, codes) 함께 124 passed.
- `verify.py full`(1차): 17/18. tests/db 818 passed 1 failed(`test_lookups_api.py`, OPTION_SOURCE에 `API`가 생겨 기대값이 달라짐) → 기대값 갱신 뒤 31 passed. Vitest 1034 passed, build PASS.
- 1차 full 도중 Frontend(S8 패널 세로 배치, 필수 인자 확인)와 V027 정렬을 고쳐 `verify.py focused` 다시: PASS 15/15(Vitest changed 508 passed).
- E2E: `make e2e-stage S=p9zzh` 1 passed.
- 전체 회귀 `make e2e`: 99 passed, 1 failed. 실패는 `p9zx/publish-review.spec.ts`의 안내 문구 기대값("쿼리로 가져올지" → "쿼리나 API로 가져올지")이라 기대값을 고친 뒤 그 파일 2 passed. 새 `p9zzh` 시나리오도 전체 회귀에서 통과.
- 화면(Playwright MCP, E2E 환경): S8 선택지 설정 1440 / 1100 / 820 px, 콘솔 오류 0. 1440px에서 출처 선택지가 잘리던 것과, 필수 인자가 비어도 "준비되었어요"로 나오던 것을 찾아 고쳤다.
- 회사 Jira 응답 모양(사용자 확인 2026-12-03): `/rest/api/2/project` 항목에 `key`·`name`·`archived`, `/rest/api/2/project/{key}`의 `issueTypes[]`에 `name`·`subtask`가 있다.

- 독립 검토 후속: unit(Jira 13, Draft 옵션 API 17) passed, `tests/db/test_option_apis_api.py` 27 passed, Vitest InputRenderer·InputForm 75 passed.

- 검토 후속 커밋(`04946c1`) 뒤 `verify.py full`: 17/18. tests/db 822 passed, Vitest 1036 passed, build PASS. 실패는 lint 1건(`useOptions`에서 렌더 중 ref 갱신, `react-hooks/refs`) → `useEffect`로 옮겨 lint PASS, `verify.py focused` 6/6 PASS.
- `make e2e-stage S=p9zzh`: 1 passed.
- lint 수정(`81531c7`) 뒤 frontend full: lint·typecheck PASS, Vitest 1차 1035/1036(`InputsTab.test.tsx` P9zx 검토 이동 테스트 `waitFor` 시간 초과. 그 파일만 3회 50 passed) → 다시 전체 1036 passed, build PASS. backend는 `04946c1` 뒤 바뀌지 않아 그 full 결과(tests/db 822 passed)를 쓴다.

## 남은 일
- 없음. 완료(사용자 확인 2026-12-04), `p9zzh-done`.

## 다음 할 일
- 다음 단계 [P9zzi Dropdown 다중 선택](../plan/P9zzi-dropdown-multi.md).
