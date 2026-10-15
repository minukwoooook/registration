# P0. 환경 셋업

**목표**: `make up` 한 번으로 DB · Backend · Frontend가 뜨고, 세 층이 연결된 것을 E2E로 확인한다.

**DB**
- compose `oracle`: `gvenzl/oracle-xe:21`, PDB `XEPDB1`, 앱 계정 생성, 데이터 볼륨, healthcheck.
- 마이그레이션 적용기(D2): `db/migrations`의 미적용 파일을 순서대로 실행하고 `SCHEMA_VERSION`에 기록한다. `db-init` 서비스가 적용기 → `db/dev` stub → seed 순으로 실행한다.
- `V001__base.sql`: `SCHEMA_VERSION`, `CODE`(최소한 `ADMIN_TEAM` 그룹).
- `db/dev`: `V_HR_USER`, `V_ERP_PROJECT`, `V_ERP_MILESTONE`, `PRODUCT_TYPE`, 메일 발송 테이블의 stub(D8)과 `V_` View. seed: PM 사용자 2명, ADMIN 사용자 2명, Product Type 3종.
- DB 규칙 검사 스크립트(식별자 30자, 금지 기능).

**Backend**
- FastAPI 골격, 환경 변수 설정(DSN, 계정, 내부 API 토큰), python-oracledb thin 동기 풀.
- **트랜잭션 헬퍼**: 요청 하나를 연결 하나·트랜잭션 하나로 묶는다. 이후 "원래 작업과 같은 트랜잭션에서 Link 동기화·상태·이력"을 이 위에서 구현한다.
- 공통: camelCase 응답 모델 기반 클래스, 오류 응답 형식(`code`, `message`, `fields`), clock 모듈, 로깅.
- auth adapter 최소판: `X-User-Id` → `V_HR_USER` 조회 → `ADMIN_TEAM`이면 ADMIN. `GET /api/v1/me`.
- pytest 구성: 테스트용 스키마(D9), DB fixture.

**Frontend**
- Vite + React + TypeScript, Ant Design, React Router, TanStack Query, ESLint/Prettier, Vitest.
- API 클라이언트: 메모리에 보관한 사용자 ID를 `X-User-Id`로 붙이고, 오류 응답을 공통 처리한다(D4).
- 전역 레이아웃 골격: 상단 가로 메뉴, 사용자 이름·팀, 라우트 변경 시 `postMessage`로 경로 알림.
- dev-shell: 사용자 선택 → 앱을 iframe(고정 높이)으로 띄움.

**브라우저 확인 (Claude Code)** — 설정 완료
- Claude Code가 WSL 안의 헤드리스 Chromium으로 화면을 직접 열어 클릭·입력·스크린샷·콘솔 에러를 확인한다. `e2e/`의 Playwright 시나리오와는 별개인 개발 보조 도구다.
- Playwright MCP `@playwright/mcp@0.0.83`을 user 범위로 등록한다. 옵션은 `--headless --browser chromium`이다.
  ```bash
  sudo npx playwright install-deps chromium                        # Chromium용 OS 라이브러리 (별도 터미널에서 실행)
  npx @playwright/mcp@0.0.83 install-browser chrome-for-testing    # MCP 버전에 맞는 브라우저 빌드
  claude mcp add playwright -s user -- npx -y @playwright/mcp@0.0.83 --headless --browser chromium
  ```
- 기본값(`chrome` 채널)은 설치되지 않은 Google Chrome을 찾으므로 `--browser chromium`을 붙인다.
- MCP는 버전마다 필요한 브라우저 빌드가 다르다. 그래서 버전을 고정하고, 올릴 때는 새 버전으로 `install-browser`를 먼저 실행한다.
- sudo는 `!` 프롬프트에서 비밀번호를 받지 못하므로 별도 터미널에서 실행한다.

**통합 테스트**
- 빈 볼륨에서 `make up` → `SCHEMA_VERSION`에 V001이 기록된다. `make db-reset`을 두 번 실행해도 결과가 같다.
- dev-shell에서 PM을 고르면 이름·팀이 보이고 `ADMIN ▾`이 없다. ADMIN을 고르면 `ADMIN ▾`이 보인다.
- `make test`, `make e2e`, `make lint`가 모두 돈다.

---
