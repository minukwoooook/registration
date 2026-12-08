# 운영 front는 모든 진입로에서 `/registration` 아래에서 서빙하고, 경로는 빌드 시점에 정한다

**배경**: 포털(HTTPS)이 앱을 iframe으로 띄우는데, 앱은 인증서 없는 전용 HTTP 호스트에서 서빙하고 있었다. 사내 공용 HTTPS 도메인(`atf.company.net`, backend는 `at.company.net`)은 여러 시스템이 경로로 나눠 쓴다(`/pbd`, …). 여기에 우리 경로 `/registration(/|$)(.*)`를 더한다. ingress는 `rewrite-target: /$2`로 경로 앞부분을 떼고 서비스에 넘긴다(사용자 요청, 2026-12-08). [ADR-0022](0022-portal-integration-contract.md)는 "서빙 위치를 하위 경로로 옮기면 서빙용 base를 별도 환경 변수로 추가하고, 포털 네임스페이스와는 묶지 않는다"고 정해 두었다.

**결정**:
- 서빙 base는 빌드 시점 환경 변수 `VITE_BASE_PATH`(Vite `base`)로 정한다. 값이 없으면 `/`다. prod는 `/registration/`, dev와 로컬은 `/`다.
- prod 이미지는 하나다. 공용 HTTPS와 전용 HTTP 진입로 **모두** `/registration` 아래에서 서빙하고, 두 ingress 모두 앞부분을 떼고 넘긴다. backend 전용 HTTP 호스트는 루트 그대로 둔다(backend는 경로가 빌드에 굳지 않는다).
- 앱 안의 경로(라우트, `reg:route`의 `path`, 메일 링크 뒤쪽, embed 진입 주소 저장)는 모두 base 없는 **앱 경로**다. base는 경계에서만 붙이고 뗀다: Vite가 asset에, React Router `basename`이 이동에 붙인다. `fetch`와 `window.location`을 직접 쓰는 곳은 `src/app/basePath.ts`를 거친다.
- backend, front nginx(`/api/` 프록시, `try_files`)는 바꾸지 않는다. ingress가 앞부분을 떼므로 base를 모른다.

## Considered Options

- **진입로마다 다른 이미지**(공용 HTTPS용 `/registration`, 전용 HTTP용 `/`): 기각. 같은 버전을 두 번 빌드하고 둘을 함께 배포해야 한다. 진입로가 늘 때마다 빌드가 는다.
- **런타임에 base를 정함**(`index.html`에 상대 경로 asset, 첫 경로에서 basename 추측): 기각. deep link(`/registration/projects/3`)에서는 상대 경로가 깨지고, 추측은 경로 모양에 따라 틀린다.
- **ingress가 앞부분을 떼지 않고 front nginx가 `/registration` 아래에서 서빙**: 기각. 서빙 계층(nginx 설정)을 이 저장소 밖 회사 이미지에서 바꿔야 하고, 공용 ingress의 기존 방식(`/$2`)과 다르다.
- **backend도 `root_path`로 base를 앎**: 기각. ingress가 떼므로 필요 없다. API 문서 화면(`/docs`)만 공용 주소에서 깨지고, 그것은 받아들인다.

## Consequences

- 포털은 iframe src 앞부분을 `https://atf.company.net/registration`으로 바꾼다. 앱이 보내는 `path`와 포털 주소창 형태(`/common/v3/reg/<앱 경로>`)는 그대로다.
- System 페이지 팝업([ADR-0037](0037-system-page-popup-embed.md))과 외부 조회 API 호출 측([ADR-0041](0041-external-read-api-shared-token.md))에 새 주소를 알린다. 요청할 일은 [company-handoff.md](../company-handoff.md)에 모은다.
- 새 prod 이미지는 `/registration` 아래에서만 동작한다. 이미지 배포, prod 전용 HTTP ingress 변경, 포털 iframe src 변경을 같은 시간대에 해야 한다.
- 앞으로 `fetch`, `window.location`, `window.open`, `<a href>`로 주소를 직접 만들면 `basePath.ts`를 거쳐야 한다. 거치지 않으면 base `/`인 로컬·dev에서는 드러나지 않고 운영에서만 깨진다.
- 로컬 dev-shell은 루트 서빙만 흉내 낸다. base 아래 동작은 P9zzn의 운영 구성 흉내로 확인했다.
