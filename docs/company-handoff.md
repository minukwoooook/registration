# 회사 환경 적용 요청: 포털 · 운영 담당

이 저장소 밖에서 확인하거나 고쳐야 하는 일을 받는 사람별로 모은다. 앱 코드 변경은 해당 단계 문서에 적고, 여기에는 **다른 사람이 해야 하는 일**만 둔다. 일이 끝나면 상태를 `완료`로 바꾸고, 더 필요 없는 절은 지운다.

참고한 회사 설정 샘플(일부): `company_env/`의 Dockerfile, `front_nginx.conf`, ingress YAML. 앱 쪽 변경은 [P9zzn](plan/P9zzn-base-path.md), 결정은 [ADR-0045](adr/0045-serve-under-base-path.md).

## 1. 공용 HTTPS 도메인으로 이전 (`/registration` 경로) — 2026-12-08

**왜**: 포털(HTTPS)이 앱을 iframe으로 띄우므로 앱도 HTTPS여야 한다. 이미 쓰고 있는 공용 HTTPS 도메인에 경로 `/registration`을 추가해서 붙인다.

**결정 사항**
- prod front 이미지는 하나이고, 공용 HTTPS와 전용 HTTP **두 진입로 모두** `/registration` 아래에서 서빙한다. 경로 prefix는 빌드할 때 굳어서(`VITE_BASE_PATH`) 진입로마다 다르게 줄 수 없다.
- dev는 지금처럼 루트(`/`)에서 서빙한다. dev와 prod의 전용 HTTP 호스트는 모두 유지한다.
- ingress가 `/registration`을 떼고 넘기므로 **front nginx.conf, backend 코드는 바꾸지 않는다.**
- backend 전용 HTTP 호스트는 지금처럼 루트 경로를 유지한다(backend는 빌드할 때 경로가 굳지 않는다).
- 공용 backend ingress에서 `/internal/jobs/*`는 막지 않는다. Airflow가 다른 클러스터에 있어 svc로 직접 부를 수 없을 수 있다.

**적용 후 주소**

| 용도 | prod 공용 HTTPS | prod 전용 HTTP | dev 전용 HTTP (변경 없음) |
|---|---|---|---|
| 화면 | `https://atf.company.net/registration/overview` | `http://pdep003--registration-prod.pb01.apps.dks.company.net/registration/overview` | `http://pdep003--registration-dev.pb01.apps.dks.company.net/overview` |
| System 페이지 팝업 | `https://atf.company.net/registration/embed/registration?projectCode=&systemCode=&revisionName=&userId=` | 같은 형태 | `.../embed/registration?...` |
| 화면이 부르는 API | `https://atf.company.net/registration/api/v1/...` (front nginx가 backend로 프록시) | 같은 형태 | 변경 없음 |
| 외부 조회 API | `https://at.company.net/registration/api/v1/ext/...` | `http://pdep003--registration-backend-prod.../api/v1/ext/...` | 변경 없음 |
| 배치(Airflow, O9: 공용 HTTPS 사용) | `https://at.company.net/registration/internal/jobs/...` | (쓰지 않음) `http://pdep003--registration-backend-prod.../internal/jobs/...` | 변경 없음 |

외부 조회 API는 front 주소(`atf…/registration/api/v1/ext/...`)로도 동작하지만, backend 주소를 안내한다. `/internal/jobs/*`는 `/api/` 밖에 있어서 front 주소로는 부를 수 없다.

### 1-1. 포털 담당

| # | 할 일 | 상태 |
|---|---|---|
| P1 | iframe src의 앞부분을 `https://atf.company.net/registration`으로 바꾼다. 포털 주소 `/common/v3/reg/<앱 경로>`에서 `<앱 경로>`를 이 앞부분 뒤에 그대로 붙이는 방식은 같다([ADR-0022](adr/0022-portal-integration-contract.md)). 예: `/common/v3/reg/projects/3` → iframe `https://atf.company.net/registration/projects/3?userId=...` | 요청 전 |
| P2 | 앱이 보내는 `reg:route` 메시지의 보낸 쪽 origin(`event.origin`)을 검사하고 있다면 허용값을 `https://atf.company.net`으로 바꾼다. 메시지의 `path`는 지금처럼 `/registration` 없는 앱 경로(예: `/projects/3`)이므로, 포털 주소창 형태는 바뀌지 않는다. | 확인 필요 |
| P3 | 바꾸지 않는 것: 포털 origin(앱 빌드 값 `VITE_PORTAL_ORIGIN`), 메일 링크 앞부분(`MAIL_LINK_BASE` = 포털 `…/common/v3/reg`). | — |
| P4 | 적용 시점: P1은 새 prod 이미지 배포와 **같은 시간대**에 적용한다(2절 배포 순서). | — |

### 1-2. 운영 담당

| # | 할 일 | 상태 |
|---|---|---|
| O1 | **prod front Dockerfile**: `VITE_PORTAL_ORIGIN`과 같은 방식으로 빌드 인자를 추가하고, prod 빌드에 `/registration/`을 넘긴다. dev 빌드에는 넘기지 않는다(넘기지 않으면 `/`). 아래 예시 참고 | 요청 전 |
| O2 | **공용 front HTTPS ingress** `atf-ing`(`atf.company.net`)에 경로를 추가한다. 아래 예시 참고 | 요청 전 |
| O3 | **공용 backend HTTPS ingress** `at-ing`(`at.company.net`)에 경로를 추가한다. 아래 예시 참고. 이 ingress의 catch-all `/()(.*)`(at-django)보다 우리 경로가 먼저 매치되는지 적용 후 확인한다(ingress-nginx는 regex 경로를 긴 것부터 비교한다). | 요청 전 |
| O4 | **prod front 전용 HTTP ingress** `pdep003--registration-prod-ing`의 경로를 `/registration`으로 바꾼다. 아래 예시 참고. 루트 `/`는 `app-root` annotation으로 `/registration/`에 redirect한다(사용자 결정 2026-12-09). 경로만 바꾸면 루트는 어떤 경로에도 걸리지 않아 404가 되고, 예전 주소를 쓰는 포털 설정이나 즐겨찾기가 깨진다. | 요청 전 |
| O5 | 바꾸지 않는 것: dev front HTTP ingress, dev/prod backend HTTP ingress, front `nginx.conf`. | — |
| O6 | **namespace 확인**: Ingress는 같은 namespace의 Service만 가리킬 수 있다. 공용 ingress는 `atservice-prod`에 있으니 `pdep003--registration-prod-svc`, `pdep003--registration-backend-prod-svc`가 그 namespace에 있는지 확인한다. 다르면 공용 도메인에 붙이는 방식을 따로 정해야 한다. | 확인 필요 |
| O7 | **prod front nginx.conf의 `/api/` 프록시 대상**: 샘플(dev)은 `pdep003--registration-backend-dev-svc`다. prod 이미지는 `…-backend-prod-svc`를 가리키는지 확인한다. | 확인 필요 |
| O8 | **CORS는 ingress에서 켜지 않는다**(변경 없음, [ADR-0043](adr/0043-ext-api-browser-cors.md)). 헤더가 두 번 붙으면 브라우저가 거부한다. 호출하는 부서 시스템의 origin은 지금처럼 backend 설정 `CORS_ALLOWED_ORIGINS`에 둔다. | — |
| O9 | **Airflow 연결**(P11): Backend 주소는 공용 HTTPS `https://at.company.net/registration`이다(사용자 결정 2026-12-09). 배치 호출 헤더의 토큰(`INTERNAL_API_TOKEN`)이 클러스터 사이를 평문으로 지나가지 않게 하려는 것이다. Airflow가 사내 인증서(CA)를 신뢰하는지 확인한다. 토큰 방식은 같다. | 요청 전 · 확인 필요 |

**O1 Dockerfile (prod)**

```dockerfile
ARG VITE_PORTAL_ORIGIN
ENV VITE_PORTAL_ORIGIN=$VITE_PORTAL_ORIGIN
ARG VITE_BASE_PATH
ENV VITE_BASE_PATH=$VITE_BASE_PATH
# 빌드: docker build --build-arg VITE_BASE_PATH=/registration/ ...
```

**O2 공용 front HTTPS ingress에 추가** (`rewrite-target: /$2`는 이미 있음)

```yaml
        - backend:
            service:
                name: pdep003--registration-prod-svc
                port:
                    number: 80
          path: /registration(/|$)(.*)
          pathType: ImplementationSpecific
```

**O3 공용 backend HTTPS ingress에 추가** (`rewrite-target: /$2`와 timeout·body-size annotation은 이미 있음)

```yaml
        - backend:
            service:
                name: pdep003--registration-backend-prod-svc
                port:
                    number: 80
          path: /registration(/|$)(.*)
          pathType: ImplementationSpecific
```

**O4 prod front 전용 HTTP ingress** (경로 부분)

```yaml
metadata:
    annotations:
        nginx.ingress.kubernetes.io/rewrite-target: /$2
        # 루트(/) 접속을 /registration/으로 보낸다(O4)
        nginx.ingress.kubernetes.io/app-root: /registration/
spec:
    rules:
        - host: pdep003--registration-prod.pb01.apps.dks.company.net
          http:
            paths:
                - path: /registration(/|$)(.*)
                  pathType: ImplementationSpecific
                  backend:
                      service:
                          name: pdep003--registration-prod-svc
                          port:
                              number: 80
```

**경로 패턴 주의**
- `/registration(/|$)(.*)`로 쓴다. 기존 `/pbd/(/|$)(.*)` 형태를 복사하면 `/registration/overview`가 매치되지 않는다(`/registration/` 다음에 `/`나 끝이 와야 해서).
- 이 패턴은 `/registrations/3` 같은 비슷한 이름의 경로나 다른 시스템 경로를 삼키지 않는다.

**샘플에서 보인 점 (확인 요청)**
- HTTP ingress 샘플 4개는 `pathType`·`backend`가 `- path:`보다 바깥 열에 있어 YAML로 읽히지 않는다. 옮기면서 생긴 것인지 확인한다. backend ingress label `…-pbrod`도 오타로 보인다.
- `rewrite-target: /`(캡처 그룹 없음)에 `path: /`를 쓰면 ingress-nginx는 모든 요청을 `/`로 바꿀 수 있다. backend 전용 HTTP 호스트(바꾸지 않음)에서 `/api/v1/...`가 그대로 전달되는지 확인한다.
- front `nginx.conf`의 `location = /assets/`는 정확히 `/assets/`만 매치해서 asset 장기 캐시 헤더가 실제로 붙지 않는다. 의도가 `location /assets/`였는지 확인한다(이번 이전과는 관계없음).

### 1-3. 그 밖에 알릴 곳

| # | 받는 쪽 | 할 일 | 상태 |
|---|---|---|---|
| E1 | System 페이지 담당(팝업으로 앱을 여는 쪽, [ADR-0037](adr/0037-system-page-popup-embed.md)) | 팝업 iframe 주소를 `https://atf.company.net/registration/embed/registration?...`으로 바꾼다. 쿼리는 같다. | 요청 전 |
| E2 | 외부 조회 API를 부르는 부서 시스템([ext-api-guide.md](ext-api-guide.md)) | 주소를 `https://at.company.net/registration/api/v1`로 바꾼다. 키와 경로 뒤쪽은 같다. | 요청 전 |

## 2. 배포 순서 (1절)

1. 운영: O2, O3을 적용한다. 새 경로가 생길 뿐이라 기존 주소에는 영향이 없다. 적용한 뒤 `https://at.company.net/registration/api/v1/...`로 backend가 응답하는지 확인한다.
2. 같은 시간대에 함께 적용한다:
   - 운영: O1로 빌드한 prod front 이미지 배포, O4 적용
   - 포털: P1(필요하면 P2)

   새 이미지는 `/registration` 아래에서만 동작한다. 그래서 새 이미지 배포와 P1 사이에는 포털 화면이 열리지 않는다.
3. 적용 후 확인(아래 표). 문제가 있으면 이전 이미지, O4 이전 ingress, 포털 이전 src로 함께 되돌린다. O2, O3은 그대로 두어도 된다.
4. E1, E2를 안내한다.

**적용 후 확인**

| 확인 | 기대 결과 |
|---|---|
| 포털에서 화면 열기, 화면 안에서 이동 | 앱이 뜨고, 포털 주소창이 `/common/v3/reg/<앱 경로>`로 바뀐다 |
| 포털 주소로 바로 들어가기(deep link), 새로고침 | 같은 화면이 다시 뜬다 |
| 브라우저 개발자 도구 네트워크 | asset은 `/registration/assets/...`, API는 `/registration/api/v1/...`에서 200, mixed content 경고 없음 |
| `https://atf.company.net/registration/embed/registration?...` | 팝업 화면(embed)이 뜬다 |
| `http://pdep003--registration-prod.../registration/overview` | 같은 앱이 뜬다 |
| `http://pdep003--registration-prod.../` | `/registration/`으로 redirect된다(O4) |
| `https://atf.company.net/registrations/3`, 다른 시스템 경로(`/pbd/...`) | 우리 앱이 응답하지 않는다 |
| `https://at.company.net/registration/api/v1/ext/systems` (키 포함) | 200 |
| 메일 링크 | 포털 주소로 열리고 해당 화면이 뜬다 |

## 3. 외부 조회 API 토큰 전환 — 2026-12-23

**왜**: 외부 조회 API를 공유 키 하나 대신 호출하는 쪽(API Client)마다 발행한 토큰으로 부르게 해, 누가 부르는지 기록하고 새어 나간 토큰만 끊는다. 앱 쪽 변경은 [P9zzv](plan/P9zzv-ext-api-clients.md), 결정은 [ADR-0050](adr/0050-ext-api-client-tokens.md).

| # | 받는 쪽 | 할 일 | 상태 |
|---|---|---|---|
| T0 | 운영(비밀) | 토큰 암호화 키 `EXT_TOKEN_KEY`를 새로 만들어 backend의 k8s Secret에 넣는다. 만드는 법: `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. `.env.example`·`docker-compose.yml`의 로컬 키는 공개된 값이라 쓰지 않는다. DB와 다른 곳에 보관하고 바꾸지 않는다(바꾸면 발급한 토큰을 화면에서 다시 볼 수 없다. 호출은 그대로 된다). | 요청 전 |
| T1 | 운영(배포) | 순서대로: T0 → 마이그레이션 `V035` 적용 → Backend 배포 → Frontend 배포. Backend만 먼저 배포하면 테이블이 없어 외부 조회 API가 모두 500이다. `EXTERNAL_API_TOKEN`은 전환이 끝날 때까지 그대로 둔다. | 요청 전 |
| T2 | 외부 조회 API를 부르는 부서 시스템·개인([ext-api-guide.md](ext-api-guide.md)) | ADMIN이 "API Token 관리"에서 발급한 토큰으로 `Authorization` 값을 바꾼다. 주소·경로·응답은 같다. | 요청 전 |
| T3 | ADMIN(우리) | 공유 키 행의 마지막 호출 시각이 더 갱신되지 않으면 공유 키 행을 사용 중지하고, 다음 배포에서 `EXTERNAL_API_TOKEN`을 비운다. | T2 뒤 |

## 4. 다른 System API용 토큰 검증 View — 2026-12-24

**왜**: 다른 System이 자기 REST API에서 우리가 발급한 API Token을 그대로 받아 검증할 수 있게 한다. 앱 쪽 변경은 [P9zzw](plan/P9zzw-ext-token-check-view.md), 결정은 [ADR-0051](adr/0051-ext-token-check-view.md). Backend·Frontend 배포는 없다.

| # | 받는 쪽 | 할 일 | 상태 |
|---|---|---|---|
| V0 | 운영(DB) | 3절 T1(`V035`) 뒤 마이그레이션 `V036` 적용. | 요청 전 |
| V1 | 운영(DB) | 토큰을 검증할 System의 DB 계정마다 [db/grants/ext_token_check.sql](../db/grants/ext_token_check.sql)로 `SELECT`와 synonym을 준다. | 요청 전, System마다 |
| V2 | API를 여는 System의 개발자 | [ext-token-check-guide.md](ext-token-check-guide.md)를 받아 검증을 넣는다. | V1 뒤 |

## 5. 폐쇄망 외부 조회 API 인스턴스 — 2026-12-24

**왜**: 사내 폐쇄망에서도 외부 조회 API를 제공한다. 같은 소스를 `EXT_ONLY=true`로 띄워 외부 조회 API만 연다. 앱 쪽 변경은 [P9zzx](plan/P9zzx-ext-only-instance.md), 실행 방법은 [architecture.md](architecture.md#폐쇄망-외부-조회-api-인스턴스).

| # | 받는 쪽 | 할 일 | 상태 |
|---|---|---|---|
| X0 | 운영(DB) | 4절 V0(`V036`) 뒤 마이그레이션 `V037` 적용(`R_EXT_CALL_LOG.REQUEST_HOST`). | 요청 전 |
| X1 | 운영(배포) | X0 뒤 운영 Backend 배포. 먼저 배포하면 호출 기록만 실패하고 응답은 그대로다. `EXT_ONLY`는 넣지 않는다. | 요청 전 |
| X2 | 폐쇄망 서버 담당(우리) | X0 뒤 폐쇄망 Linux에서 `EXT_ONLY=true`로 실행하고(`EXTERNAL_API_TOKEN`은 운영과 같은 값) `/api/v1/me`가 404, `/api/v1/ext/systems`(토큰 포함)가 200인지 확인한다. | 요청 전 |
| X3 | 폐쇄망 부서 시스템 | 폐쇄망 인스턴스 주소로 호출한다. 토큰·경로·응답은 운영과 같다. | X2 뒤 |
