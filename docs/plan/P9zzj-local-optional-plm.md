# P9zzj. LOCAL PLM 값 선택 · 입력 예시

**목표**: PLM에 아직 Project가 없어 PLM Project Name·PLM Project Code를 모르는 경우에도 Project를 먼저 추가하고, 나중에 PLM에 생기면 채울 수 있게 한다. 또 추가·편집 폼의 각 칸에 예시를 보여 어떤 값을 넣을지 한눈에 알게 한다(사용자 요청, 2026-12-07).

**결정(사용자 확인 2026-12-07)**
1. LOCAL 생성에서 PLM Project Name과 PLM Project Code는 선택이다. 비우면 NULL로 저장한다. ERP 생성은 지금처럼 6개 모두 필수다(P9m의 "ERP·LOCAL 모두 6개 필수"를 바꾼다).
2. 나중에 채우는 길은 지금의 허브 편집이다. LOCAL의 PLM Project Code를 전사에 있는 값으로 바꾸면 ERP가 된다([ADR-0027](../adr/0027-erp-link-by-plm-code-free-project-code.md), 바뀌지 않음).
3. 추가 폼과 편집 대화상자의 placeholder(예시만): PLM Project Name `e.g. PG-xxx, xxx-B01, xxx-D01`, PLM Project Code `e.g. RGExxxx-01CS`, Project NickName `e.g. Thetis`, Project Code `e.g. S5x9999`. Project Code 라벨 옆 (?) 도움말 "The code used in the Perforce depot path".
4. 형식은 검사하지 않는다(안내만).

ADR은 만들지 않는다. "6개 필수"는 P9m 계획과 spec의 규칙이었고, `R_PROJECT.PLM_CODE`·`PLM_NAME`은 이미 NULL을 허용한다(스키마 변경 없음).

**범위**
- 문서: spec.md 3장(신규 Project), screens.md S3(신규 모드 `*`·placeholder·도움말, 편집 대화상자), api.md `POST /projects`.
- Backend: `ProjectIn`의 `plmCode`·`plmName`을 선택으로 하고 빈 값은 NULL로. `source: ERP`이면 필수(400 `VALIDATION_FAILED`, reason `REQUIRED`). `create`는 PLM 코드가 있을 때만 전사 조회·중복 검사. `make gen-api`.
- Frontend: `ProjectNewPage`(LOCAL이면 PLM 두 칸 `*` 없음·Save 조건에서 제외, placeholder, 도움말), `ProjectInfoCard` 편집 대화상자(placeholder, 도움말).

**범위 밖**: 편집에서 PLM 값을 비울 수 있는 지금 동작(바꾸지 않음), PLM 값 형식 검사, DB 제약 변경.

**수용 기준**
1. LOCAL 생성에서 PLM Project Name·PLM Project Code를 비워도 [Save]가 켜지고 저장된다. DB에는 NULL. 나머지 4개는 지금처럼 필수.
2. PLM 코드가 빈 LOCAL Project를 여러 개 만들 수 있다.
3. ERP 생성은 지금과 같다(6개 필수, 전사 값이 빈 칸만 입력).
4. API: LOCAL로 `plmCode`·`plmName`을 생략·빈 문자열·null로 보내면 201. ERP로 비우면 400.
5. 나중에 편집으로 PLM 코드를 채우면 저장되고, 전사에 있는 값이면 ERP가 된다.
6. 추가 폼과 편집 대화상자에 placeholder 4개와 Project Code (?) 도움말이 보인다.

**테스트 (먼저 쓴다)**
- `backend/tests/db/test_projects_api.py`: 수용 기준 1·2·4·5(LOCAL 빈 PLM 값 201·NULL 저장, 두 개 생성, ERP 빈 값 400, 비운 LOCAL에 나중에 전사 PLM 코드 → ERP).
- Vitest `ProjectNewPage.test.tsx`: LOCAL에서 PLM 두 칸이 비어도 Save 가능, 요청 본문에 null, ERP 행에서 전사 값이 빈 칸을 비우면 Save 불가, placeholder·도움말 표시. `ProjectInfoCard.test.tsx`: 편집 대화상자 placeholder·도움말.

**통합 확인**
- `python3 scripts/verify.py focused`, `tests/db/test_projects_api.py`, `full`.
- Playwright MCP로 S3 신규 모드(LOCAL 빈 PLM 값 저장, ERP 잠금)와 편집 대화상자를 1440 / 1100 / 820px로 본다.
- E2E `make e2e-stage`(p3 project) — 로컬 DB를 초기화하므로 사용자 확인 후.

**이관**: DB 변경 없음. 코드 배포만.
