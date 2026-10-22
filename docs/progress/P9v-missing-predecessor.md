# P9v. 선행 누락 추천 확장

계획: [plan/P9v-missing-predecessor.md](../plan/P9v-missing-predecessor.md)

## 한 일

- 2026-10-22: 사용자와 범위를 정하고 계획 파일을 쓰고 단계를 등록했다.
- 2026-10-22: 문서 수정. `spec.md` 추천(3번을 선행 누락으로 바꾸고 4번을 합침, 쌍별 표), 추천 사유 문구, 'PR 선행 → P 후행', 허브 추가 필요 / `ui/screens.md` S3 / `ui/style.md` 4절 / `api.md` 예시와 `recommend` 설명 / `CONTEXT.md` Recommendation.

- 2026-10-22: Backend. `recommend.py`에서 추천 3번(`SUCCESSOR_OF_REGISTERED`)을 지우고 선행 누락을 네 쌍으로 넓혔다(등록된 후행마다 선행 칸을 모은다. 이름은 집합이라 P→PR 후행이 여러 Revision에 있어도 한 번). `Reason.predecessors`·API `predecessors` 삭제, `make gen-api`. unit 47, db 전체 통과. `test_hub_api.py`의 Group·설명 테스트는 후행 추천으로 행을 만들던 것을 후행 등록 → 선행 누락으로 바꿨다.
- 2026-10-22: Frontend. `recommendText.ts` 3번 문구 삭제, `hubRows.ts`의 P 대상은 `null`, `RemainingWork.tsx`는 대상이 없으면 태그를 그리지 않고 링크 이름은 `<System> 추가하기`. 테스트 fixture의 `predecessors` 사유 필드 삭제. Vitest 593 통과, `make lint` 통과.
- 2026-10-22: e2e. `p9b/hub-layout`의 옛 문구 확인 삭제, `p9q/pr-predecessor`에 Revision 줄 형식과 [추가하기 ›] 확인, 새 `p9v/missing-predecessor`(S4 모달에서 P 선행 해제 → 허브 줄 `<선행>  <후행>의 선행 시스템` → S4). 
- 2026-10-22: snapshot 후 e2e 전체 76개 통과(12.3분), snapshot 복원. Playwright MCP 화면 확인은 사용자 결정으로 건너뛰었다(e2e로 대신함). README 미결 사항 "해제한 선행의 사후 안내" 삭제, S1 관련은 `progress.md` 열린 항목으로 옮겼다. 사용자 확인 후 완료.

## 문서와 달라진 점

없음(문서를 먼저 고쳤다).

## 남은 일

- S1 "추가 필요"에 선행 누락을 셀지, S1 칩과 Group 필터 기준([progress.md](../progress.md) 열린 항목).
