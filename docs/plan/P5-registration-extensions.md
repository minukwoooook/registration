# P5. Registration 확장: 런타임 쿼리 · Action · 값 불러오기 · 이력 · 비활성화 · 삭제

**목표**: 쿼리 기반 입력과 Checkbox 검증, 입력 화면의 부가 기능을 완성한다.

**DB** (`V008`, 필요 시): 인덱스 보강 정도. 새 테이블 없음.

**Backend**
- `/runtime/options`, `/runtime/subcat-candidates`, `/runtime/action`: (System, 버전, Project, Revision) + `formValues`로 바인딩, 모두 query executor 경유.
- **action plugins**: SQL Action, 플러그인 레지스트리(플러그인이 인자 목록을 선언)와 `{{in.<key>}}` 템플릿, `GET /admin/action-plugins`, Draft 검사(없는 플러그인·선언 안 한 인자·빠진 필수 인자 400, 템플릿 문맥 422), 로컬 설정에서만 등록되는 가짜 플러그인. 실제 Jira 플러그인은 회사 환경 정보가 필요하므로 인터페이스만 만든다.
- 저장 시 Action 재실행(새로 체크한 칸, 참조 값이 바뀐 칸, COPY로 들어온 체크) → FAIL·오류인 칸만 해제하고 `invalidated`로 응답, OK면 `VERIFIED_AT` 기록.
- 저장 시 쿼리 옵션 칸(바뀐 칸, 참조 Input이 바뀐 칸)을 옵션 쿼리로 다시 확인(`NOT_IN_OPTIONS`, `OPTIONS_UNAVAILABLE`), 새로 추가·복원하는 Block·Label Item을 목록 쿼리로 확인(`NOT_IN_LIST`, `LIST_UNAVAILABLE`). 쿼리 옵션 Input의 기본값도 옵션 쿼리 결과로 거른다.
- Block·Label 원본 목록에서 사라진 Item 표시(`inSourceList`).
- 값 불러오기: `copy-sources`, `copy-preview`(Item 이름은 대상 Project·Revision의 목록 쿼리 결과와 매칭, 미매칭 수, Link 제외, Prefill 우선은 P6) → 적용은 values PATCH `source=COPY`.
- `GET /registrations/{id}/history`(값 이력 + 이벤트, 커서).
- 비활성화·해제(`MANUAL`), 삭제(PM은 `USER`·`COPY` 값이 없는 건만, ADMIN은 언제나, `dryRun`). 후행 영향 목록은 P6에서 채운다.
- 입력 폼 미리보기(S8)에 샘플 Project를 골라 옵션 쿼리를 실행하는 경로 연결: `POST /admin/queries/test`에 `binds`(`:item_name`, `:in_*`)를 더한다.

**Frontend**
- Dropdown·Button 쿼리 옵션(참조 `:in_*`가 비면 비활성, 저장 전 값 사용), 다중 선택 Button, Checkbox 즉시 검증(FAIL이면 체크 막고 메시지), 저장 후 해제된 칸 안내.
- Block·Label 후보에서 Item 고르기, "원본 목록에 없음" 경고.
- [다른 등록에서 불러오기] 대화상자(대상 선택 → 미리보기 → 덮어쓰기 확인), [변경 이력] 탭, 더보기 메뉴([비활성화/해제] [삭제] 확인 대화상자).
- S4 표에서 비활성 등록은 "비활성" 표시와 [해제].
- S8: 플러그인 Action 인자 칸(`GET /admin/action-plugins`), 미리보기의 샘플 Project 선택과 쿼리 옵션·Block 후보 실행.
- 후속(사용자 확인 중 요청): 허브의 [+ System 추가]를 하나로 합친다. S4의 Scope 표시를 "Project 공통"/"Revision별"로 바꾸고 패널이 등록 단위를 안내한다. Revision별 System은 패널의 [+ 새 Revision 추가]로 그 자리에서 Revision을 만든다.

**통합 테스트**
- `jira_key`를 입력하고 **저장하지 않은 채** Button을 누르면 그 값으로 바인딩된 목록이 뜬다. `jira_key`가 비면 버튼이 비활성이다.
- Action이 FAIL을 반환하면 체크가 막힌다. 체크 후 참조 값을 바꿔 저장했는데 서버 재실행이 FAIL이면, 그 칸만 해제되고 나머지는 저장된다.
- Block 후보에서 CPU·NPU를 고르고 stub 목록에서 NPU를 지우면 "원본 목록에 없음"이 뜬다.
- 다른 Project의 Registration에서 불러오면 이름이 같은 Item만 채워지고 미매칭 수가 표시된다. 적용된 값의 출처는 `COPY`다.
- PM은 직접 입력한 값이 있는 Registration을 지울 수 없고, ADMIN은 지울 수 있다. 이력 탭에 생성·상태·Item·값 변경이 모두 보인다.

---
