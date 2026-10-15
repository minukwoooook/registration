# P5. Registration 확장: 런타임 쿼리 · Action · 값 불러오기 · 이력 · 비활성화 · 삭제

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 201 · DB 통합 251 · Frontend 218), `make e2e`(P0 5 + P1 4 + P2 5 + P3 4 + P4 6 + P4b 6 + P5 6)가 통과했다. S5를 Playwright로 열어 캔버스 F5와 배치를 비교했다.

**문서와 달라진 점** (사용자 결정, spec·api·erd·screens·implementation-plan에 반영)
- 플러그인 Action은 플러그인 코드가 인자 목록을 선언한다(`action_param.<name>`). Draft 검사가 없는 플러그인·선언 안 한 인자·빠진 필수 인자(400)와 `{{in.<key>}}` 문맥(422)을 막는다. `GET /admin/action-plugins` 추가.
- 쿼리 옵션 값은 저장할 때 서버가 옵션 쿼리를 다시 실행해 확인한다. 대상은 바뀐 칸과 참조 Input이 바뀐 칸이다(`NOT_IN_OPTIONS`, 쿼리 실패는 `OPTIONS_UNAVAILABLE`). 화면은 참조 칸이 바뀌어도 고른 값을 비우지 않는다. 처음에는 "바뀐 칸만"으로 적었다가, 참조 칸만 바꾼 경우를 거르도록 고쳤다.
- 새로 추가·복원하는 Block·Label Item은 목록 쿼리로 확인한다(`NOT_IN_LIST`, `LIST_UNAVAILABLE`). 쿼리 옵션 Input의 기본값도 옵션 쿼리 결과로 거른다.
- 값 불러오기의 Block·Label 매칭 대상은 대상 Project·Revision의 목록 쿼리 결과(+ 이미 고른 Item)다. 원본에서 값이 있는 칸만 가져온다.
- S8 미리보기는 `POST /admin/queries/test`에 `binds`(`:item_name`, `:in_*`)를 더해 샘플 Project로 실행한다.
- `/runtime/action`은 항상 200 `{status: OK|FAIL|ERROR, message}`. 폼 응답에 `versionId`를 더했다(S4 입력 단계가 runtime을 부르기 위해).
- 비활성화·해제는 `DEACTIVATE` 이벤트(`Y`/`N`) + 상태 이벤트(`MANUAL`), 응답 `{status, missingCount}`. 이력은 `{entries, nextCursor}`(값·이벤트 합본, 최신순).
- 후속(사용자 확인 중 요청): 허브의 [+ System 추가]를 하나로 합쳤다. S4는 Scope를 "Project 공통"/"Revision별"로 쓰고 패널이 등록 단위를 안내하며, Revision별 System은 패널의 [+ 새 Revision 추가]로 그 자리에서 Revision을 만든다(spec.md 허브·System 선택, screens.md S3·S4).

**구현 메모**
- 바인드 계산과 옵션·Action·후보 실행은 `app/services/runtime.py` 한 곳이다(저장 경로와 `/runtime/*`가 함께 쓴다, `Lookup`으로 값 출처를 받음). 값 불러오기는 `app/services/copy_values.py`, 플러그인은 `app/actions/`(레지스트리, 템플릿, 로컬 가짜 플러그인 `dev_prefix`).
- 가짜 플러그인은 `DEV_PLUGINS_ENABLED`(compose 로컬 설정, DB 테스트 설정)일 때만 등록한다.
- 저장은 형식 검사 → Item·옵션 쿼리 확인(실패면 400, 아무것도 저장 안 함) → Action 재실행(실패 칸만 비움) → 쓰기 → `VERIFIED_AT` 순서다.
- 이력 커서는 (시각, 종류, HIST_ID)다. python-oracledb는 `datetime`을 DATE로 바인딩해 소수 초를 버리므로 TIMESTAMP로 지정한다.
- Frontend: `InputForm`이 `Runtime` 어댑터를 받는다(S4·S5는 `/runtime/*`, S8 미리보기는 쿼리 테스트 API). 미리보기는 샘플 Project를 고르면 `InputForm`(저장 없음)으로 그린다. 샘플 선택은 `SampleProjectPicker`, Revision 추가 대화상자는 `RevisionAddDialog`로 뽑아 함께 쓴다.
- 테스트 환경에서 rc-util이 모든 id를 `test-id`로 만들어, 대화상자 두 개나 id 없는 Select가 있으면 대화상자의 접근성 이름이 엉킨다. 그런 테스트는 문구로 찾고, 공용 Select에는 id를 준다.
- 마이그레이션 추가는 없다(V008 불필요).

**남은 일**
- 값 불러오기의 Link 제외·Prefill 우선, 삭제 확인의 후행 목록, 비활성화·삭제 시 후행 재계산은 P6.
- Jira 플러그인 `jira_project_admin`을 추가했다(`JIRA_BASE_URL`이 있을 때만 등록, `at.sec` PAT 전제). 실제 Jira 연결 확인은 회사 환경에서 한다. S8 미리보기는 플러그인 Action을 실행하지 않는다.
- [다른 등록과 비교]는 비활성으로 두었다(S12, P9).
- 폼의 `dependsOn`은 옵션·기본값·Action 쿼리의 참조를 합친 것이라, 기본값 쿼리만 참조하는 칸도 버튼을 끈다(P4와 같음).

**다음 단계 전에 정할 것**: 없음(P6에 필요한 결정 항목 없음).
