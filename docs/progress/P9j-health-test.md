# P9j. 상태 체크 테스트 실행 개선 — 진행 기록

계획: [plan/P9j-health-test.md](../plan/P9j-health-test.md)

## 한 일 (2026-10-16)

- 문서: spec.md(시스템 현황 → S8 [테스트 실행]), ui/screens.md(S8 상태 체크 행), api.md(`GET /projects?registered=`, `GET /admin/systems/{id}/health-query/binds`, `POST /admin/queries/test`의 HEALTH `systemId`, health-query 응답에서 `samples` 제거).
- Backend:
  - `projects.search(registered=)`.
  - `health.sample()`: 샘플 Project·Revision 확인. 쿼리 테스트와 바인드 API가 같이 쓴다.
  - `health.bind_rows()`: 쓸 수 있는 바인드 판정은 `health_bind_violations`를 그대로 쓴다.
  - `test_query`: HEALTH면 `systemId` 필수, `check_sql`로 검사한다.
  - `sampleRegId`·`samples`·`SampleReg` 제거.
- Frontend:
  - `SampleProjectPicker`에 `registeredOnly`·`withRevision` 추가.
  - `QueryEditor`의 `samples`를 `healthSystemId`로 바꿨다. 바인드 표(`:in_*` 테스트 값 입력), 샘플 필수, "실행될 쿼리" 미리보기를 넣었다.
  - `bindPreview.fillBinds`: 리터럴·주석은 그대로 둔다.
- 테스트: backend unit·db, Vitest, `make lint` 통과.
- Playwright MCP 확인(1440 / 1100 / 820px, 로컬 DB의 Bus Config, 샘플 PAMIR/EVT0): 바인드 표, 미리보기, 판정이 나오고 콘솔 오류는 없다. 미리보기가 값 중간에서 줄바꿈되던 것을 `overflow-wrap: anywhere`로 고쳤다.
- 사용자 확인 후 수정: 샘플 Project 상자를 열면 검색어 없이 앞 20건이 바로 보인다(상태 체크는 등록 있는 Project만, PM 화면 미리보기는 전체). `GET /projects`는 `q`가 비어 있으면 코드순 앞 20건을 준다(전에는 빈 목록). api.md·ui/screens.md 반영.
- 사용자 확인 후 수정: 바인드 표 제목 "쿼리에 사용 가능한 바인드 변수". 지금 쿼리에 없는 바인드는 흐리게 "쿼리에서 안 씀"으로 보인다(`bindPreview.usedBinds`, 리터럴·주석 제외). ui/screens.md 반영.
- E2E `p8/health-check.spec.ts`를 새 샘플 흐름으로 고쳤고 통과했다. 전체 E2E 회귀는 아직이다.
- 사용자 확인 후 추가: [사용]으로 바꿀 때 SQL이 비어 있으면 예제 쿼리를 넣는다(Scope별). 고치지 않은 채 [사용 안 함]으로 되돌리면 비운다. `<YOUR_STATUS_TABLE>`이 남으면 화면은 [저장]을 막고, 서버 `check_sql`은 422 `TEMPLATE_PLACEHOLDER`로 거부한다(저장과 테스트 모두). [사용 안 함]을 고른 동안은 샘플 선택과 [테스트 실행]이 비활성이다. spec.md·api.md·ui/screens.md·plan 반영. E2E `p8/health-check.spec.ts`도 이 흐름(예제 → 쿼리 입력 → 테스트 → 저장)으로 고쳤다.

## 완료 (2026-10-16)

- backend unit 333, DB 테스트, Vitest 515, `make lint` 통과. 전체 E2E 72개 통과(로컬 DB는 E2E 전 snapshot으로 되돌렸다).
- 작업 중 코드 파일 일부(`services/health.py`, 테스트 2개)를 Bash 스크립트로 고친 적이 있다(규칙 위반, 이후 Edit/Write만 씀).
- 이력 문서 `progress/P8-health-check.md`의 `sampleRegId`·`samples` 언급은 당시 기록으로 그대로 둔다.
- 남은 사소한 것: 샘플 상자의 placeholder는 공용이라 상태 체크에서도 "(선택)"으로 보인다.
