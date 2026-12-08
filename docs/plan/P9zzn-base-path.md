# P9zzn. 하위 경로 서빙 (`VITE_BASE_PATH`, 운영 `/registration`)

**목표**: 포털(HTTPS)이 앱을 iframe으로 띄우므로 앱도 HTTPS여야 한다. 이미 쓰고 있는 공용 HTTPS 도메인(`atf.company.net`)에 경로 `/registration`으로 붙인다(사용자 요청, 2026-12-08). 공용 ingress는 경로 앞부분을 떼고 우리 front 서비스로 넘긴다. 그래서 앱은 브라우저 주소의 `/registration` 아래에서 동작해야 한다. [ADR-0045](../adr/0045-serve-under-base-path.md)

**결정(사용자 확인 2026-12-08)**
1. prod front 이미지는 하나다. 공용 HTTPS와 전용 HTTP **두 진입로 모두** `/registration` 아래에서 서빙한다. 경로는 빌드할 때 굳으므로 진입로마다 다르게 줄 수 없다.
2. dev와 로컬은 루트(`/`)에서 서빙한다. dev·prod 전용 HTTP 호스트는 모두 유지한다.
3. 경로는 빌드 시점 환경 변수 `VITE_BASE_PATH`(Vite `base`)로만 정한다. 런타임 설정은 두지 않는다.
4. ingress가 경로 앞부분을 떼므로 backend, front nginx `/api/` 프록시, SPA `try_files`는 바꾸지 않는다. 이 저장소에 nginx 설정이나 Dockerfile을 두지 않는다.
5. 공용 backend ingress에서 `/internal/jobs/*`를 막지 않는다(Airflow가 다른 클러스터에 있을 수 있다).
6. 포털·운영 담당에게 요청할 일은 [company-handoff.md](../company-handoff.md)에 모은다.
7. (2026-12-09) prod 전용 HTTP 호스트의 루트는 `/registration/`으로 redirect한다(ingress `app-root`). Airflow는 공용 HTTPS backend 주소로 부른다. E2E는 `make e2e-smoke`만 돌린다(base `/` 회귀). base 아래 동작은 compose E2E로 돌릴 수 없어 운영 구성 흉내로 확인한다.

**범위**
- Frontend: `vite.config.ts`(`base`), `src/app/basePath.ts`(새 파일: base와 앱 경로 변환), `src/app/router.tsx`(`basename`), `src/api/client.ts`(API 주소), `src/app/session.ts`(embed 판정과 진입 주소).
- 문서: ADR-0045(새), ADR-0022·ADR-0037(주소에 base 반영), [architecture.md](../architecture.md)(포털 연동, 이관 표), [company-handoff.md](../company-handoff.md).
- 바뀌지 않는 것: backend, API, DB, 화면 동작, 포털에 보내는 `reg:route`의 `path`(앱 경로), 메일 링크, dev-shell(로컬 루트 전용).

**완료 기준**
1. base가 `/registration/`이면
   - API 요청이 `/registration/api/v1/...`로 간다.
   - `/registration/embed/registration?...`로 처음 열면 embed 모드이고, 진입 주소는 base 없는 앱 경로(`/embed/registration?...`)로 저장된다. 그래서 삭제 후 돌아가기(`navigate`)가 `/registration/embed/...`로 간다.
   - `/registration/registrations/3`으로 열면 embed 모드가 아니다.
   - router의 basename이 `/registration`이다. 포털에 보내는 `reg:route`의 `path`는 base 없는 앱 경로다(포털 주소창 형태 그대로).
2. base가 `/`(기본값)이면 위 동작이 지금과 같다. 기존 테스트가 그대로 통과한다.
3. `VITE_BASE_PATH=/registration/`로 빌드하면 `index.html`의 script·css·favicon 주소가 `/registration/`으로 시작한다. 값이 없으면 `/`로 시작한다. 앞뒤 `/`가 빠진 값(`registration`)도 `/registration/`이 된다.
4. 운영 구성 흉내(scratchpad, 저장소에 넣지 않음): ingress처럼 `/registration`을 떼는 nginx → 회사 `front_nginx.conf` 그대로인 nginx(빌드 결과 서빙, `/api/` → 로컬 backend)에서 다음을 확인한다.
   - deep link와 새로고침이 그 화면을 다시 띄운다.
   - asset과 API가 200이다.
   - 화면 안의 링크와 이동이 `/registration/...`을 유지한다.
   - embed 진입이 동작한다.
   - `/registrations/3`은 우리 앱으로 가지 않는다.
   - 콘솔 오류가 없다.

**테스트 (먼저 쓴다)**: Vitest
- `basePath.test.ts`: base 제거, basename
- `session.test.ts`: base 아래 embed 판정과 진입 주소
- `client.test.ts`: base 아래 API 주소
- `router.test.ts`: basename
- `useRouteNotifier.test.tsx`: basename이 있어도 `path`는 앱 경로

기준 3은 빌드 결과로, 기준 4는 위 구성에서 Playwright MCP로 확인한다.

**위험**
- base 아래 주소를 직접 만드는 코드를 놓치면 운영에서만 깨진다. 지금은 `window.location`·`fetch`·`window.open`·`<a href="/">`를 쓰는 곳을 모두 찾아 다뤘다(`client.ts`, `session.ts`). 앞으로는 `basePath.ts`를 거친다.
- 배포 순서: 새 prod 이미지는 `/registration` 아래에서만 동작한다. 이미지 배포, prod 전용 HTTP ingress 변경, 포털 iframe src 변경을 같은 시간대에 해야 한다([company-handoff.md](../company-handoff.md) 2절).
- 되돌리기: `VITE_BASE_PATH` 없이 다시 빌드하면 루트 서빙으로 돌아간다(ingress, 포털도 함께 되돌림).

**배포**: Frontend만 바뀐다. prod 빌드에 `VITE_BASE_PATH=/registration/`.

**검증**: 위 Vitest, `verify.py focused`, 빌드 두 가지(값 있음, 없음), 운영 구성 흉내, `make e2e-smoke`(base `/` 회귀), 단계 완료 때 `verify.py full`.
