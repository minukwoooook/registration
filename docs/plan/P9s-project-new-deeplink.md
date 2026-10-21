# P9s. Project 추가 화면 바로가기 URL (전사 Project 미리 선택)

**목표**: 다른 시스템이 아직 등록되지 않은 전사 Project를 Project 추가 화면에 미리 골라 둔 채로 열 수 있는 URL을 둔다(사용자 결정, 2026-10-21). 메일에는 쓰지 않는다.

**URL**: `/projects/new?plmCode=<PLM Functional Project Code>` (`plmCode` 하나만 받는다)

**범위**
- API: `GET /erp/projects/by-plm-code/{plmCode}`가 전사 행 하나(`ErpProjectOut`)를 돌려준다. 없으면 404 `NOT_FOUND`. 경로가 `/{code}/revisions`와 겹치지 않게 `by-plm-code`를 둔다.
- S3 신규 모드: 쿼리에 `plmCode`가 있으면 그 행을 찾아 목록에서 고른 것과 같은 상태로 시작한다(전사 값 잠금, Project NickName·Project Code·PRA Date는 수정 가능). 자동 저장은 하지 않는다.
- 이미 등록된 전사 Project면 기존 "이미 등록되어 있습니다" 안내와 링크를 보여준다.
- 전사에 없으면(404) 빈 신규 화면과 "전사에서 찾을 수 없습니다" 안내를 보여준다.
- 사용자가 검색 상자에서 다른 행을 고르거나 직접 입력으로 바꾸면 그 선택이 URL 값보다 앞선다.
- 범위 밖: 메일 본문, 다른 쿼리 파라미터, 자동 저장.

**테스트 (먼저 쓴다)**
- `backend/tests/db/test_erp_api.py`: plmCode로 한 건 조회, 없으면 404, `registeredProjectId` 포함.
- Vitest `ProjectNewPage.test.tsx`: 쿼리로 선택된 상태(잠금·값), 이미 등록됨 안내, 전사에 없음 안내, 쿼리 없으면 지금과 같음.

**통합 확인**
- `make lint`, 백엔드·프론트 테스트.
- Playwright MCP로 `/projects/new?plmCode=…` 세 경우(등록 전, 이미 등록됨, 없는 코드)를 본다.
