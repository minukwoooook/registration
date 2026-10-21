# P9s. Project 추가 바로가기 URL

계획: [plan/P9s-project-new-deeplink.md](../plan/P9s-project-new-deeplink.md)

## 한 일
- `GET /erp/projects/by-plm-code/{plmCode}` (없으면 404 `NOT_FOUND`), `test_erp_api.py` 3건.
- `ProjectNewPage`가 `?plmCode=`로 그 전사 행을 고른 상태로 시작한다. 이미 등록됨 / 전사에 없음 안내. Vitest 3건.
- `docs/api.md`, `docs/ui/screens.md`(S3 신규 모드), `schema.d.ts` 갱신.

## 남은 일
- (끝남) Playwright MCP로 세 경우(등록 전 1440, 이미 등록됨 1440·820, 없는 코드 820)를 확인했다. 없는 코드는 전역 오류 토스트가 겹쳐 떠서 조회에 `meta: { silent: true }`를 달았다.
- 없음. 사용자 확인 뒤 2026-10-22에 완료 처리했다.
