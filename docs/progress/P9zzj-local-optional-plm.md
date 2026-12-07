# P9zzj. LOCAL PLM 값 선택 · 입력 예시

계획: [plan/P9zzj-local-optional-plm.md](../plan/P9zzj-local-optional-plm.md)

## 한 일
- 2026-12-07: 계획 작성, 결정 1–4 사용자 확인. 단계 등록(implementation-plan, progress.md). 설계 문서 수정(사용자 확인): spec 3장, screens S3, api `POST /projects`.
- backend(테스트 먼저): `tests/db/test_projects_api.py`의 "6개 필수" 테스트를 규칙에 맞게 바꾸고(LOCAL 4개 필수, ERP는 PLM 두 값 `REQUIRED`) LOCAL 빈 PLM 값 NULL 저장·세 개 생성, 나중에 채워 ERP가 되는 흐름을 더했다.
  - Red: 6 failed(`string_type`·`string_too_short`·`missing`으로 400, ERP 빈 PLM 코드가 `NOT_IN_ERP`).
  - 구현: `ProjectIn.plm_code`·`plm_name` 선택(빈 값·공백 → None), `create`에서 ERP면 두 값 필수(400 `REQUIRED`), PLM 코드 중복 검사는 값이 있을 때만. `make gen-api`.
  - Green: `test_projects_api.py`·`test_erp_api.py` 62 passed.
- frontend(Vitest 먼저): `ProjectNewPage.test.tsx`(LOCAL `*` 4개·PLM 두 값 null로 저장, ERP 행에 없는 PLM 값은 필수, placeholder·도움말), `ProjectInfoCard.test.tsx`(편집 대화상자 placeholder·도움말).
  - Red: 3 failed(placeholder 없음, LOCAL에서 6개 모두 `*`). 
  - 구현: `fieldHints.tsx`(placeholder·도움말 공용), `ProjectNewPage`(LOCAL이면 PLM 두 칸 선택), `ProjectInfoCard`. projects 폴더 Vitest 121 passed.
- `verify.py focused` PASS(9/9). Playwright: 신규 LOCAL 폼 1440·820, 편집 대화상자 1100. 콘솔 오류 없음.

- `verify.py full` PASS(18/18): backend unit 590, tests/db 849, Vitest 1057, build.

- 완료(사용자 확인 2026-12-07). E2E는 사용자 결정으로 돌리지 않았다(로컬 DB 초기화).

## 남은 일
- 화면에서 `e.g. S5x9999`의 `x`가 Inter 글꼴의 문맥 대체로 `×`처럼 보인다. 사용자에게 알렸고 고치지 않았다.
