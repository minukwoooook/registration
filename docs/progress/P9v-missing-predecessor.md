# P9v. 선행 누락 추천 확장

계획: [plan/P9v-missing-predecessor.md](../plan/P9v-missing-predecessor.md)

## 한 일

- 2026-10-22: 사용자와 범위를 정하고 계획 파일을 쓰고 단계를 등록했다.

## 남은 일

1. 문서 먼저: `spec.md`(추천 3·4번, 추천 사유 문구, 'PR 선행 → P 후행', 허브 추가 필요), `ui/screens.md` S3·S4, `ui/style.md` 4절, `api.md`. 고치기 전에 사용자에게 확인한다.
2. Backend `recommend.py`: 테스트 먼저(`tests/unit/test_recommend.py`), 그다음 db 테스트, `make gen-api`.
3. Frontend `recommendText.ts`, `hubRows.ts`, `RemainingWork.tsx`와 테스트.
4. e2e p9q 수정과 새 시나리오(snapshot 후 사용자 확인).
5. 완료 때: README 미결 사항 "해제한 선행의 사후 안내" 삭제, `progress.md` 열린 항목에 S1("추가 필요"에 선행 누락을 셀지, 칩과 Group 필터) 추가.
