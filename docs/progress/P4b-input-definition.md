# P4b. 입력 정의 구조 정리

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, Backend 단위 186 · DB 통합 193, `make e2e`(P0 5 + P1 4 + P2 5 + P3 4 + P4 6 + P4b 5)가 통과했다. Frontend 182는 `--maxWorkers=4`로 모두 통과했다(기본 worker 수에서는 부하로 시간 초과가 났다). 그 뒤 `maxWorkers: 4`를 설정에 넣었고, 사용자 판단으로 설정을 넣은 뒤의 `make test-frontend` 재확인은 하지 않았다.

**문서와 달라진 점**
- 공통 Section은 모든 System에 항상 1개, 목록형 Sub Category의 Section은 타입별 1개, User Defined만 목록 쿼리 없는 타입으로 고정했다(ADR-0020, ADR-0007 수정, spec.md·erd.md·api.md·CONTEXT.md).
- Key 자동 생성 규칙과 Key 칸 안내 문구를 더했다(spec.md "Key 자동 생성", screens.md "입력 정의 트리").
- S8 미리보기에서 정적 옵션 Dropdown·Button을 펼쳐 골라 볼 수 있게 했다(screens.md "PM 화면 미리보기"). 사용자가 확인 중에 요청했다.
- 구현 계획에 P4b 단계를 더했다(implementation-plan.md).

**구현 메모**
- `V006`: `USER_DEFINED` 타입을 넣고, 공통 Section이 없는 기존 System의 모든 버전에 빈 공통 Section을 더한다. 공통 여부는 SUBCAT_TYPE_ID가 NULL인지로 판단한다.
- `db/dev/seed/004_subcat_types.sql`: 로컬 Block·Label 타입과 stub 목록 쿼리.
- Input이 없는 Section은 폼 응답(`_form_sections`)과 상태 엔진에서 빠진다.
- Draft의 Key 변경은 기존 전체 저장 구조로 처리된다(새 Key는 새 논리 행, 남은 행은 정리). 발행된 Key는 화면에서만 잠근다.
- Key 제안은 `frontend/src/features/systems/keyGen.ts`, 따라가기 여부는 `EInput`·`ESection`의 `keyFollowsName`이다. 불러온 항목은 따라가지 않는다.
- 30자 Key의 `:in_<key>`(33자) 바인드가 실행되는 것을 DB 테스트로 확인했다(XE 21c. 19c도 12.2 이후라 128바이트 식별자를 허용한다).
- Frontend Vitest는 `maxWorkers: 4`로 돌린다. Oracle·compose 스택과 메모리를 나눠 쓰는 환경에서 worker가 많으면 시간 초과가 난다.

**후속 (2026-10-01, 별도 커밋. `p4b-done` 태그는 후속까지 포함한 커밋으로 옮겼다)**: Sub Category 타입 이름도 코드처럼 겹칠 수 없게 했다(대소문자 무시). 사용자 결정.
- 문서: spec.md 기준 정보, erd.md `SUBCAT_TYPE`, api.md `/admin/subcat-types`, implementation-plan.md P4b. 이 후속이 `V007`을 쓰므로 P5~P9 계획의 마이그레이션 번호를 `V008`~`V012`로 바꿨다.
- `V007`: `UK_SUBCAT_TYPE_NAME`(`UPPER(TYPE_NAME)` 유일 인덱스). API는 먼저 검사해 409 "이미 있는 타입 이름입니다"를 돌려준다.
- P1 E2E가 seed와 같은 이름 "Block"으로 타입을 만들던 것을 고유한 이름으로 바꿨다.
- 결과: 빈 DB에서 db-reset(두 번), lint, Backend 단위 186 · DB 통합 196, Frontend 182(`maxWorkers: 4` 설정), `make e2e` 30(P4b 6)이 통과했다.
- 알려진 점: S11에서 저장할 때 목록 쿼리를 먼저 만들고 타입을 저장하므로, 타입 저장이 409로 막히면 그 쿼리가 참조 없이 남는다(코드 중복 때도 전부터 같음).

**남은 일**
- 미리보기의 쿼리 옵션 실행(샘플 Project)은 P5.

**다음 단계 전에 정할 것**: 없음.
