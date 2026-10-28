# P9zi. S8 입력 정의 배치 전환

계획: [plan/P9zi-s8-form-editor-layout.md](../plan/P9zi-s8-form-editor-layout.md)

완료: 2026-10-28, 사용자 확인. 태그: `p9zi-done`.

## 한 일
- 문서 먼저(2026-10-28): plan P9zi·P9zj·P9zk, `implementation-plan.md`, `progress.md`, `docs/ui/screens.md`(S8 Draft 줄·입력 정의·"입력 정의 편집기", 세 단계를 마친 최종 상태), `docs/ui/style.md`(입력 구역, S8 편집기 패널, §7 반응형).
- `FormCanvas`와 Group 바로가기: 기존 트리 테스트를 옮겨 Red → Green 확인. 구역 순서·빈 Common·종류 안내, 값 입력 없는 타입별 모양, Link 배지, 키보드 선택, 기존 추가·이동·삭제 이름과 동작 유지. `ZoneBox`의 구역 선택을 키보드로 조작할 수 있는 버튼으로 변경. 관련 테스트 20개 통과.
- `InputsTab`을 한 패널 안의 폼·설정 2영역으로 전환. 표시 순서의 첫 Input 선택, Common 안내, `편집` / `PM 미리보기` 탭과 스크롤 복원. 미리보기의 정의 이동 버튼과 쓰이지 않는 `GroupMove` 경로 제거.
- 850px 이하 설정 Drawer, 선택·편집값 유지와 Escape 종료·포커스 복원. `matchMedia` 구독 훅 테스트 통과. CSS는 360px / 320px 설정 열과 좁은 화면의 폼 단독 배치.
- p2·p4b·p9zg E2E를 새 화면 구조에 맞추고, p9zi의 구역 선택·라벨 편집·미리보기·저장·재조회·3개 폭·Drawer 시나리오 작성.
- 검증(2026-10-28): `make lint`, `npm run build` 통과. Backend 단위 466개·DB 572개 통과. Frontend 전체 82개 파일·686개 통과(`--maxWorkers=2`, 메모리 사용량 때문에 동시 실행 수 축소). 이후 Common 고정 이름·Drawer 포커스 복원 보완을 포함한 최종 `InputsTab` 28개도 통과. 기존 버전에서 공통 Section 이름이 바뀌어 있어도 설정 머리는 `Common`으로 보인다.
- 실제 Chromium(dev-shell iframe, 기존 System, 서버 저장 없음)에서 1440 / 1100 / 820px 배치·긴 라벨·가로 넘침·모드 전환·선택 유지·Drawer Escape·포커스 복원 확인. Drawer의 자동 포커스 복원이 선택 버튼 복원을 덮어쓰지 않게 정리. 예상 밖 콘솔 오류 없음(발행 버전의 Draft 조회 404는 기존 정상 경로). 스크린샷: `/tmp/p9zi-ui/`.
- 전체 E2E(2026-10-28): 24개 파일·81개 실행, 최초 79개 통과·2개 실패(17.2분). p2·p4b·p9zg와 기존 회귀는 통과했다. P8은 `기본 정보`로 전환되기 전에 기존 `상태 체크` 탭을 눌러 화면이 `기본 정보`에 남는 문제를 trace로 확인했다. 각 탭의 `aria-selected`를 기다리도록 테스트를 고쳐 3회 연속 통과했다.
- P9zi E2E에서 Drawer가 열리는 중 Escape로 닫히면 애니메이션 콜백 없이 unmount되어 포커스 복원이 빠지는 경우를 재현했다. 열림 상태의 effect에서 포커스를 복원하도록 수정했다. 이후 1440 / 1100 / 820px·미저장 라벨·미리보기·선택 유지·Drawer·저장·재조회 시나리오 3회 연속 통과(2.0분). 최종 `InputsTab` 28개, `make lint`, `npm run build` 재검증도 통과했다. 빌드는 기존 큰 chunk 경고만 남는다.
- 긴 라벨 테스트 데이터는 기존 `LABEL` 200바이트 한도 내의 192바이트로 정리했다. 282바이트 라벨은 기존 DB 제약에서 HTTP 500(`ORA-12899`)이 됨을 확인했다. 바이트 길이를 사전에 검증하지 않는 문제는 [열린 항목](../progress.md#열린-항목)에 기록했고, P9zi의 API·DB 범위는 바꾸지 않았다.
- 사용자 허락 후 최신 DB를 `/tmp/p9zi-before-e2e-approved.sql`로 백업(464줄)하고 E2E를 실행했다. 끝난 뒤 `make db-load-snapshot`으로 복원하고 `/tmp/p9zi-after-e2e-restored.sql`로 재추출했다. 42개 테이블·332행, 모든 SQL 문과 SHA-256이 백업과 일치한다(`187f509f1e75a4b0aff5a0be230b941dfa2b260c1f576f15061519c348e89d39`). 저장소 snapshot도 별도 보관본으로 되돌렸고 원래 해시와 일치한다. 검증 로그: `/tmp/p9zi-e2e-full.log`, `/tmp/p9zi-e2e-recheck.log`, `/tmp/p9zi-e2e-final.log`, `/tmp/p9zi-db-restore.log`.

## 완료 확인
- 구현·검증·DB 복원을 마쳤고 사용자가 완료 처리·커밋·태그를 승인했다(2026-10-28).
- 후속 단계는 [P9zj S8 추가 · 이동 · 삭제](../plan/P9zj-s8-add-move-delete.md)다.
