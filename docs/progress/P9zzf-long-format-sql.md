# P9zzf 담당자용 값 목록 SQL 복사 — 진행 기록

계획: [plan/P9zzf-long-format-sql.md](../plan/P9zzf-long-format-sql.md)

## 한 일 (2026-12-01)
- 결정(사용자): 값 열은 생성 SQL의 별칭 `INPUT_DATA`(View 변경 없음), System 전체 Section 한 SQL, 다중 값은 `VALUE_SEQ`별 행, 빈 행 포함, `IN_VERSION_YN = 'Y'` 항상. 가로형은 Section별 그대로, 화면은 카드 두 개.
- 문서 먼저: spec.md → PIVOT SQL 복사(세로형 하위 항목), api.md(`longSql`), ui/screens.md S8 PIVOT SQL 탭, ADR-0015 갱신. 단계 등록: 계획 파일, implementation-plan.md, progress.md.
- 테스트 먼저. Red: unit `ImportError: cannot import name 'build_long'`, db 4개 `KeyError: 'longSql'`, Vitest `Unable to find ... "PIVOT SQL 복사"`, `Unable to find ... SELECT INPUT_DATA -- true`.
- 구현: `engine/pivot_sql.py` `build_long`, 서비스·`PivotOut.long_sql`, `make gen-api`, `PivotTab.tsx`("등록 완료만"을 탭 머리로 옮기고 카드 두 개, 복사 버튼 aria-label "PIVOT SQL 복사"/"값 목록 SQL 복사"). E2E `versions-compare-pivot.spec.ts`에 값 목록 SQL 복사·담당자 실행 단언.

## 확인
- unit `test_pivot_sql.py` 10 passed, `tests/db/test_pivot_sql_api.py` 9 passed(담당자 계정으로 실행: 전체 Section, 다중 값 행, 빈 행, 등록 완료만, v2 발행·일괄 적용 뒤 빠진 Input 제외, P System 열).
- `verify.py focused`: PASS(10/10). Vitest PivotTab·SystemEditPage 18 passed.
- `make e2e-stage S=p9`: 4 passed.
- 화면 1440 / 1100 / 820 px: 가로 스크롤 없음, 콘솔 오류 없음.
- 820px에서 PIVOT 카드 머리 줄이 선택칸 사이에서 쪼개지던 것(사용자 요청으로 수정): 기준 버전·Section·[복사]를 줄바꿈하지 않는 한 묶음으로 두어, 좁으면 묶음 전체가 다음 줄 오른쪽으로 내려간다(style.md §7). 1440·1100은 한 줄 그대로. PivotTab 4 passed, eslint·prettier·tsc 통과.

- 화면 이름 "세로형 SQL" → "값 목록 SQL"(사용자 결정): 카드 제목, 복사 버튼 aria-label, Vitest·E2E, spec.md·api.md·screens.md·계획. ADR-0015·erd.md의 "세로형"은 View 모양을 뜻하는 개념이라 그대로.
- `verify.py full`(이름 변경 전 코드): PASS(18/18). 이어 돌던 전체 E2E는 화면 정리를 위해 사용자 요청으로 중단.
- 화면 정리(사용자 결정, A안): 탭 이름 "PIVOT SQL" → "조회 SQL"(URL `tab=pivot` 유지), 탭 머리 설명 "System 담당자가 이 System의 값을 조회할 SQL을 복사합니다.", "등록 완료만"을 탭 머리 줄 오른쪽으로, 카드 순서 값 목록 SQL → PIVOT SQL, 카드 제목에서 "담당자용" 뺌, PIVOT 카드 설명 "선택한 버전·Section의 Input을 열로 펼침". spec.md 규칙 이름 "PIVOT SQL 복사" → "조회 SQL 복사"(코드 주석의 참조도 함께), screens.md S8 탭 행.
- PivotTab·SystemEditPage Vitest 18 passed, eslint·prettier·tsc 통과. 화면 1440 / 1100 / 820 px 가로 스크롤·콘솔 오류 없음, 1100 이상은 머리 줄·PIVOT 조작 줄이 한 줄, 820은 PIVOT 조작 묶음만 다음 줄.

- 전체 회귀 `make e2e`: 98 passed, 1 failed. 실패는 p9 PIVOT 시나리오로, 카드 순서를 바꾼 뒤 첫 `pre`가 값 목록 SQL이 되어 "PIVOT (MAX(VALUE_TEXT)"를 찾지 못함. `pre`를 "PIVOT (" 내용으로 골라 수정.
- 같은 때의 `verify.py full`: 17/18. `InputsTab.test.tsx` 2개 `Timed out in waitFor`(이번에 안 건드린 파일, 단독 실행 50 passed. frontend/CLAUDE.md의 antd 대화상자 부하 flake).
- 재실행: `make e2e-stage S=p9` 4 passed. 나머지 E2E 98개는 직전 전체 회귀에서 통과했고 그 뒤 바뀐 것은 이 E2E 파일뿐이라 전체 회귀는 다시 돌리지 않음. `verify.py full` PASS(18/18): tests/db 769 passed, Vitest 102파일 1016 passed, build.
- 사용자 확인: 검사 통과 시 커밋·태그 요청(2026-12-01). 완료.
