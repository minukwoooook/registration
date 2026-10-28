# P9zj. S8 입력 정의 추가 · 이동 · 삭제

계획: [plan/P9zj-s8-add-move-delete.md](../plan/P9zj-s8-add-move-delete.md)

완료: 2026-10-28. 사용자가 기존 계획 유지와 남은 검증·완료 처리 진행을 승인했다. 태그: `p9zj-done`.

## 한 일
- 2026-10-28 구현 시작. 승인된 계획과 S8 화면 명세, Frontend·E2E 지침을 확인했다.
- 이동 모델: 대상 구역·삽입 위치 기반의 `canMoveInput`·`moveInputTo`·`moveGroupTo`·`moveSectionTo`. 메뉴·설정의 기존 이동도 같은 함수를 사용한다. Common 고정·Section 간 이동 금지·공통 Section 순서 불변식·없는 대상 거부를 포함해 모델 53개 통과.
- 추가 Modal 하나로 통합. 뒤로 이동 시 입력값 유지, 선택에 따른 위치, 라벨 기반 Key와 직접 수정·검사, 한 번/Item마다 라디오 카드, Item Type 제한. AddDialog 8개 통과.
- ⋯ 메뉴·Alt+방향키·삭제 확인, Group 삭제 시 Input 보존과 선택 복원, 빈 Group 저장 취소·실패 보존. 기존 쿼리·Link·발행 검증을 유지한 InputsTab 30개 통과.
- dnd-kit 고정 버전 3종 설치(package.json·lockfile). 실제 Chromium에서 브라우저 안 임시 Draft로 1440 / 1100 / 820px, 추가·뒤로·Key, Drawer 포커스, 공통 Input·Group 마우스 드래그, Item Input 이동 거부, 키보드 드래그, Group 삭제·미리보기를 확인했다. 서버 변경 요청은 차단했고 실제 요청 0개, pageerror 0개. 스크린샷 `/tmp/p9zj-ui/`.
- 드래그 중 안내 표시로 대상 위치가 밀리지 않게 안내 영역 높이를 고정했다. 빌드 통과(기존 큰 chunk 경고).
- FormCanvas 12개 통과. jsdom에서는 시각적 DragOverlay만 생략하고 실제 KeyboardSensor·이동 판정을 사용한다. Chromium에서는 Overlay를 포함해 검사했고, 820px 포인터 드래그도 Drawer를 열지 않고 동작했다.
- 삭제 후 선택을 가까운 Input으로 복원하는 Item별 Group 테스트와, Input Group 삭제가 보존되는 Input의 후행 연결을 끊는다고 잘못 안내하지 않는 테스트를 추가해 Red → Green을 진행했다.
- Backend 단위 466개·DB 572개 통과. Frontend 전체(`--maxWorkers=2`)는 83개 파일·700개 중 699개 통과, 이동 위치 안내 1개 실패(수정 전 실행 결과). 수정 후 해당 FormCanvas 13개는 모두 통과했다. 최종 InputsTab 31개도 통과했다.
- 실행 전 현재 DB를 `/tmp/p9zj-before-e2e.sql`로 추출했다(464줄, SHA-256 `187f509f1e75a4b0aff5a0be230b941dfa2b260c1f576f15061519c348e89d39`). 저장소 snapshot은 `/tmp/p9zj-repository-snapshot-before-e2e.sql`에 별도 보관했다(원본과 같은 SHA-256 `955b97a9055b552d79b93fe3d27ceadea2f89fe7fc61569eae79e9e6b5fe20a3`). 실제 E2E 실행 직전에 다시 추출해 최신 DB를 보관한다.
- p2·p4b·p9zg E2E를 새 추가·메뉴 흐름으로 변경했고 p9zj 통합 시나리오를 작성해 실행했다(전체 회귀·반복 검증 결과는 아래).
- 최종 InputsTab 31개 통과. FormCanvas의 이동 위치 안내가 같은 구역 끝으로 옮길 때 한 칸 크게 읽히는 문제를 재현했고, 이동 결과의 실제 위치를 안내하도록 고쳤다. 이후 FormCanvas 13개 통과(`/tmp/p9zj-position-green.log`). 전체 Frontend 실행 중의 같은 실패는 수정 전 결과다.
- 사용자 화면 피드백(2026-10-28): 공백과 참조 HTML의 스크롤·추가 화면에 대해 검토했다. 사용자는 계획을 수정하지 않고 기존대로 진행하기로 결정했다. 내부 스크롤·2열 추가 카드 등의 추가 제안은 반영하지 않으며, 기존 P9zi~P9zk의 범위를 유지한다.
- 사용자가 기존 계획을 유지한 채 남은 작업 진행을 승인했다(2026-10-28). 최신 DB·저장소 snapshot을 다시 백업한 뒤 전체 E2E 82개와 필요 재검증을 실행하고 복원한다.
- 승인 후 최신 DB를 `/tmp/p9zj-before-e2e-approved.sql`로 다시 추출했다(464줄, SHA-256 `187f509f1e75a4b0aff5a0be230b941dfa2b260c1f576f15061519c348e89d39`). 저장소 snapshot은 `/tmp/p9zj-repository-snapshot-before-approved-e2e.sql`로 별도 보관했고 원본 해시 `955b97a9055b552d79b93fe3d27ceadea2f89fe7fc61569eae79e9e6b5fe20a3`와 일치한다. 전체 82개 E2E를 실행했다(`/tmp/p9zj-e2e-full.log`). 검사 중 초기화된 로컬 REG는 아래 절차로 복원했다.
- 전체 E2E 중 P2의 첫 System 정의 시나리오가 Item Type 선택 뒤 [추가] 비활성 상태로 실패했다. trace에는 옵션 클릭이 끝났지만 실제 값은 선택되지 않은 상태였고 콘솔 오류는 없었다. 동일한 Item Type 선택은 P4b에서 통과했고, 서버 변경을 차단한 Chromium에서 10회 연속 성공했다(`/tmp/p9zj-item-types-browser.log`). P2는 옵션 클릭 완료 뒤 선택값이 반영됐는지 기다리고, 팝업 전환 중 누락된 경우 선택만 재시도하도록 대기 조건을 보완했다. 전체 실행 뒤 재검증한다.
- 최종 검사: `make lint`(`/tmp/p9zj-lint-final.log`), 이후 테스트 타입 오류를 고친 최종 `npm run lint`(`/tmp/p9zj-frontend-lint-final.log`), `npm run build`(`/tmp/p9zj-build-final.log`), FormCanvas 13개(`/tmp/p9zj-canvas-final-verified.log`), `git diff --check` 통과. 빌드의 기존 큰 chunk 경고는 남는다.
- 최종 Chromium 검사도 같은 3개 폭에서 통과했다. 예상 밖 콘솔 오류·pageerror·서버 변경 요청 0개. 삭제 확인에서 기존 정적 `Modal`의 Ant Design theme context 경고 1개는 따로 기록했다. 최종 스크린샷 `/tmp/p9zj-ui/`.

- 전체 E2E 첫 실행은 80개 통과·2개 실패(21.2분). P9zg·P9zi를 포함한 기존 회귀는 P2의 위 1건 외에 모두 통과했다. P9zj는 Modal의 하위 Select 안에서 다시 Modal 전체 기준 locator를 찾는 테스트 작성 오류로 실패했다. 추가 위치의 실제 표시값을 Modal 안에서 직접 확인하도록 고쳤다. 실패 trace·화면은 `/tmp/p9zj-e2e-full-results/`에 보관했다.
- P1의 Item Type 생성 → P2의 전체 Input 정의 → P9zj의 추가·이동·삭제를 각각 3회 반복 검증해 9개 모두 통과했다(4.6분, `/tmp/p9zj-e2e-recheck.log`). 실패했던 P2·P9zj가 각각 3회 연속 통과했으며, 검증 중 production code는 바꾸지 않았다.
- 최종 E2E 후 승인 시점 DB 백업을 snapshot으로 적재했다(`/tmp/p9zj-db-restore.log`). `/tmp/p9zj-after-e2e-restored.sql`로 다시 추출한 42개 테이블·332행·464줄의 모든 SQL과 SHA-256이 백업과 일치한다(`187f509f1e75a4b0aff5a0be230b941dfa2b260c1f576f15061519c348e89d39`). 저장소 snapshot도 별도 보관본으로 되돌렸고 원래 해시 `955b97a9055b552d79b93fe3d27ceadea2f89fe7fc61569eae79e9e6b5fe20a3`와 일치한다.

## 남은 일
- 없음. 다음 단계는 기존 계획의 P9zk 설정 패널·저장 흐름이다.

## 문서와 달라진 점
- 없음.

## 다음 단계 전에 정할 것
- 없음. 다음 단계는 [P9zk](../plan/P9zk-s8-settings-and-review.md).
