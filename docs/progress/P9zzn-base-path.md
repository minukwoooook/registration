# P9zzn. 하위 경로 서빙 (`VITE_BASE_PATH`, 운영 `/registration`)

계획: [plan/P9zzn-base-path.md](../plan/P9zzn-base-path.md)

## 한 일
- 2026-12-08: 사용자가 공용 HTTPS 도메인 이전을 요청하고 회사 설정 샘플(`company_env/`)을 줌. 결정(prod 모든 진입로 `/registration`, dev 루트, dev·prod HTTP 유지, `/internal` 공용 ingress 허용). 계획, [ADR-0045](../adr/0045-serve-under-base-path.md), ADR-0022·0037 한 줄, [architecture.md](../architecture.md)(서빙 경로, 이관 표), `frontend/CLAUDE.md` 규칙 한 줄, [company-handoff.md](../company-handoff.md) 작성.
- 정정: 외부 조회 API는 `/api/v1/ext/*`라 front nginx `/api/` 프록시로도 간다. 공용 backend ingress가 꼭 필요한 이유는 `/internal/jobs/*`(다른 클러스터의 Airflow)다. handoff 문서에 반영.
- 테스트 먼저(Vitest): `basePath.test.ts`, `router.test.ts`(새 파일), `session.test.ts`·`client.test.ts`·`useRouteNotifier.test.tsx`에 base 아래 경우. Red:
  - `expected false to be true`(base 아래 embed 판정)
  - MSW `Cannot bypass a request`(API가 `/api/v1`로 감)
  - `expected '/' to be '/registration'`(basename)
  - `Failed to resolve import "./basePath"`

  `useRouteNotifier`의 base 아래 경우는 처음부터 통과(React Router가 basename을 뗀 경로를 줌, 계약 고정용).
- 구현: `src/app/basePath.ts`(`routerBasename`, `toAppPath`, `withBase`), `router.tsx`(`basename`), `client.ts`(`withBase`), `session.ts`(`toAppPath`로 embed 판정·진입 주소), `vite.config.ts`(`base` ← `loadEnv`의 `VITE_BASE_PATH`, 앞뒤 `/` 보정).
- 테스트 고침(내 단언 오류): router의 `state.location`·`createHref`는 basename을 빼지도 붙이지도 않는다. 매치된 라우트와 `navigate` 후 주소로 바꿨다. basename 없이 돌려 다시 실패하는 것 확인.

## 확인
- 관련 Vitest 5파일 25 passed.
- 빌드: `VITE_BASE_PATH=registration`(앞뒤 `/` 없음) → `index.html`의 script·css·favicon이 `/registration/…`. 값 없음 → `/…`.
- 운영 구성 흉내(scratchpad, 저장소 밖): ingress 흉내 nginx(`/registration(/|$)(.*)` → `/$2`) → 회사 `front_nginx.conf` 그대로(프록시 대상만 로컬 backend)인 nginx → 로컬 backend.
  - curl: `/registration/`, `/registration`, `/registration/projects/3`, `/registration/embed/registration?…`, favicon, asset JS, `/registration/api/v1/me` 모두 200(올바른 Content-Type). `/registrations/3`과 `/pbd/x`는 우리 앱으로 가지 않음(404).
  - Playwright:
    - `/registration/?userId=pm01` → `/registration/overview`로 이동, 화면 링크 모두 `/registration/…`.
    - Project 링크 클릭 → `/registration/projects/1`.
    - `/registration/registrations/14` 직접 진입 → API 3건 `/registration/api/v1/…` 200.
    - `/registration/embed/registration?projectId=1&systemCode=RTLCIC` → `/registration/registrations/14`로 열리고 상단 메뉴 없음(embed 모드).
    - 콘솔 오류·경고 0.

- 2026-12-09 결정: prod HTTP 루트 → `/registration/` redirect(O4), Airflow는 공용 HTTPS(O9), E2E는 smoke만. handoff·계획에 반영.
- `verify.py focused` 1차 FAIL(5/6): Vitest 1076 중 1 실패, `SystemEditPage.test.tsx` "after the first publish, shows the published form from the versions tab (P9zx)". 그 파일만 다시 돌리면 14/14 통과. memory router에 basename이 없어 이번 변경은 이 테스트에서 경로를 그대로 둔다. 전체 부하 때 생기는 시간 문제로 보고 다시 실행.
- `verify.py focused` 2차 PASS(6/6, Vitest 1076/1076).
- `make e2e-smoke` 12 passed(base `/` 회귀). `make e2e-stage`는 없음: base 아래 동작은 compose E2E로 돌릴 수 없어 운영 구성 흉내로 확인했다(사용자 결정). 전체 회귀(`make e2e`) 생략(사용자 결정: 화면 동작 변경 없음, basename `/`의 동작은 단위 테스트가 고정).

- `verify.py full` PASS(18/18: tests/unit, tests/db, Vitest 105파일 1076, build, lint·DB 규칙·링크).

## 남은 일
- 없음(앱 쪽). 사용자 확인(2026-12-09) 후 완료 처리, `p9zzn-done` 태그. 회사 쪽 요청은 [company-handoff.md](../company-handoff.md).
- 회사 쪽 요청: [company-handoff.md](../company-handoff.md).
