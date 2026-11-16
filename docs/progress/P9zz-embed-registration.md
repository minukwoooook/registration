# P9zz. System 페이지 팝업 진입 URL (embed) — 진행 기록

계획: [plan/P9zz-embed-registration.md](../plan/P9zz-embed-registration.md). 결정: [ADR-0037](../adr/0037-system-page-popup-embed.md).

## 한 일 (2026-11-16)

- 설계 문서: screens.md(S5-E), spec.md(4장 팝업 진입, 순차 등록 예외, `ORIGIN`), api.md, architecture.md, ADR-0037. 커밋 `28ce0f2`.
- Backend
  - `GET /embed/registration`(조회만), `POST /embed/registrations`(없는 Revision 추가 → PR Default System 등록 → 대상 저장을 한 트랜잭션), new-form·`/runtime/*`의 `revisionName`.
  - `services/embed.py`는 기존 함수(`revisions.insert`, `defaults.register_for_revision`, `registrations.create`·`save_values`, `unavailable_reason`)를 순서대로 부른다. 판정·저장 로직은 새로 만들지 않았다.
  - `services/registrations.py`: `_target` → `check_target`(public, `revision_name` 추가), `named_revision`. `RevisionRow.id`는 아직 없는 Revision 미리보기에서만 `None`.
- Frontend
  - `session.ts` embed 모드(첫 주소 `/embed/`), AppLayout(메뉴 없음, 열 수 있는 화면 목록), 경로 알림 끔.
  - `EmbedEntryPage`(S5-E), S4 `InputStep` 재사용(export, `revisionName`·`notice`·`onConflict`, 버튼 선택적).
  - S5 숨김(`←`, Project 링크, 저장 배너 [Project로 돌아가기], S4 바로 가기), 삭제 뒤 진입 주소. S12 `← 돌아가기`.

## 문서와 달라진 점

- 구현 중 api.md·계획에 추가: `/runtime/options`·`action`·`subcat-candidates`도 `revisionName`을 받는다(없는 Revision의 입력 단계에서 쿼리 옵션·Action·Block 후보가 동작하도록).
- 화면 확인은 iframe 대신 같은 URL을 각 폭으로 직접 열었다(iframe 안에서는 iframe 폭이 앱의 뷰포트라 배치가 같다). 다른 origin의 iframe 안에서 앱이 뜨는 것은 확인하지 못했다(임시 호스트 서버 재시작이 권한 검사에서 막힘). E2E는 iframe 없이 연다.

## 검사

- `tests/db/test_embed_api.py`: 먼저 쓴 33개가 모두 404로 실패(라우트 없음)하는 것을 확인한 뒤 구현해 33 passed. 리뷰 뒤 2개를 더해 35 passed.
- 관련 `tests/db` 14개 파일(registrations·runtime·revisions·defaults·ready_mail·sync_request·link_sync·hub 등): 163 passed.
- Vitest 영향 파일 11개: 194 passed. embed 판정을 강제로 끄면 embed 테스트 13개가 실패하는 것을 확인(되돌림).
- `make gen-api`, `make check-api` 통과.
- `make e2e-stage S=p9zz`: 4 passed.
- Playwright MCP(E2E 스택 5174, `REG_E2E`): S5 1400, S12 1100, 입력 단계(없는 Revision) 920·820. 앱 콘솔 오류 없음.
- `python3 scripts/verify.py full`: PASS 18/18(backend unit 517, `tests/db` 737, Vitest 953(99개 파일), `npm run build`). 리뷰 반영 뒤 `verify.py quick` 8/8, embed 백엔드 35 passed, Vitest `src/app`·`src/features/embed` 48 passed.
- 전체 회귀 `make e2e`: 96 passed(`@smoke` 포함, 19.7분). 리뷰 반영(진입 화면 hub 오류 처리) 전에 시작했다.

## 독립 리뷰 (2026-11-16, harness/prompts/test-reviewer.md)

- 반영:
  - 동시 Revision 추가 경로(ORA-00001 → 그 Revision 재사용) 테스트를 추가했다. 그 분기를 망가뜨리면 실패하는 것을 확인했다. `assert` 대신 다른 제약이면 다시 올린다.
  - 대상이 Default System일 때 검증 실패 롤백 테스트를 추가했다(Revision·Registration·메일 행 0건).
  - Sync 지문을 직접 비교하도록 테스트를 고쳤다(S1 → S2 → S1에서 처음 지문으로 돌아옴).
  - 팝업에서 S4·S6·ADMIN 경로 차단 테스트를 추가했다.
  - 진입 화면에서 hub 조회가 실패하면 끝없이 로딩하지 않고 오류 문구를 보인다.
- 반영하지 않음(사용자 판단 필요):
  - 같은 대상을 두 요청이 동시에 저장하면 `R_UK_REGISTRATION` 위반이 409가 아니라 500이 된다. 기존 `POST /registrations`도 같다. 팝업은 "알 수 없는 오류" 메시지만 보이고 S5로 가지 않는다.
  - 51자 이상 Revision 이름은 ORA-12899로 500(허브의 Revision 추가도 같음).

## 남은 일

- 사용자 확인 완료(2026-11-16), 태그 `p9zz-done`.
- 위 "반영하지 않음" 두 가지는 별도 버그 수정으로 다음 세션에서 한다(사용자 결정 2026-11-16). 2026-11-16에 고쳤다([notes.md](notes.md) 「같은 대상 동시 추가가 500 → 409」 등).

## 다음 단계 전에 정할 것

- 없음. 외부 전달(각 System 담당자에게 URL 형식·`userId` 규칙·Project Code)과 다른 origin iframe 확인은 하지 않기로 했다(사용자 결정 2026-11-16).
