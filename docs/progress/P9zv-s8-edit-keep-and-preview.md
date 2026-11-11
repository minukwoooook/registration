# P9zv 진행 기록

계획: [plan/P9zv-s8-edit-keep-and-preview.md](../plan/P9zv-s8-edit-keep-and-preview.md)

## 완료

- 계획 작성·등록(2026-11-11). S7·S8 시안 적용 세 단계(P9zv·P9zw·P9zx)를 함께 계획했다. 미완성 Draft 저장 허용, 빈 Input Group의 서버 보존은 하지 않기로 했다(사용자 결정 2026-11-11, 배경은 계획 파일).
- 설계 문서 수정(사용자 확인 2026-11-11): screens.md S8 상단(탭 이동 보존·미저장 점·페이지 이탈 경고), 기본 정보 저장 안내, Sync의 이탈 경고 문구, 미리보기의 샘플 요구 범위·Revision 칸·플러그인 미실행 문구. spec.md 「저장과 동시 편집」에 "탭 이동은 떠나는 것이 아니다". 샘플 안내 문구는 "샘플 Project"로 정했다(시안의 "예시 Project"는 P9zx에서 이름과 함께 검토).
- 만드는 순서 1–4(Vitest, `SystemEditPage.test.tsx`·`useLeaveGuard.test.tsx`):
  - `Tabs`의 `destroyOnHidden`을 뺐다. 처음 연 탭부터 마운트가 유지된다.
  - 미저장 판정: 기본 정보(`BasicTab`이 폼 값과 서버 값을 비교), 입력 정의(기존 `editorDirty`), Sync(기존 `SyncSettings`의 `dirty`). 상태 체크는 미저장 판정이 없어 점을 붙이지 않았다(계획대로).
  - 이탈 경고는 페이지 하나(`SystemEditPage`)로 모았다(사용자 결정 2026-11-11). `useLeaveGuard(dirty, { allowSearchChange: true })`는 경로가 같으면(`?tab=`만 바뀜) 막지 않는다. 입력 정의 `Editor`와 `SyncSettings`의 자체 guard는 지웠다. S4·S5 등 다른 화면은 그대로다.
  - 기본 정보 저장 안내는 antd `message.success`로 띄운다. 같은 파일 안 두 번째 테스트에서 static message가 그려지지 않아, 입력 정의 시나리오 테스트는 안내 대신 점이 사라지는 것으로 저장을 확인한다.

- 만드는 순서 5–7(Vitest, `PreviewPane.test.tsx`·`InputRenderer.test.tsx`):
  - 샘플 없는 미리보기(`StaticPreview`)의 Input은 모두 시험할 수 있다(`InputRenderer`가 `onChange` 없이 그려지면 자체 상태로 입력). 쿼리 옵션·쿼리 기본값·SQL Action Input은 `unavailable`(비활성 + 이유 문구)이다.
  - `PreviewPane`에 `scope`를 넘긴다. P System이면 샘플 Revision 칸이 없고 이유 문구가 "샘플 Project를 고르면 조회합니다"다. 샘플 옆에 "샘플을 바꾸면 시험 값이 초기화됩니다". 예전 안내 "샘플 Project를 고르면 쿼리 옵션과 Block 목록을 실행해 봅니다"와 placeholder의 "(미리보기에서는 실행하지 않음)"은 지웠다.
  - 플러그인 Action: 미리보기의 `runAction`이 상태 `SKIPPED`(`NOT_CHECKED_IN_PREVIEW`, 프론트 전용. 서버는 OK/FAIL/ERROR만 준다)를 주면 체크하고 "미리보기에서는 검증하지 않음"을 보인다. 샘플 유무와 관계없이 서버를 부르지 않는다.
  - `InputRenderer`의 비활성은 `disabled={off || undefined}`로 준다. `false`를 명시하면 antd 폼의 비활성(S5 비활성 Registration 잠금)을 덮어써 풀린다(전체 실행에서 발견).

- 만드는 순서 8: `e2e/p9zv/edit-keep-and-preview.spec.ts`(시나리오 1–4) 통과(사용자 확인 후 `make db-snapshot` 받고 실행, 2026-11-11).
- 첫 전체 E2E에서 회귀 5건(84 통과). 원인과 처리:
  - 발행 뒤 입력 정의로 돌아오면 옛 Draft가 남음(p2 발행, p4b Key 고정, p9zk 편집 시작): 탭이 마운트된 채라 Draft를 다시 읽지 않았다. 발행할 때 Draft 쿼리를 무효화한다(`InputsTab.test` 재현 테스트).
  - 상태 체크 최근 결과가 갱신되지 않음(p8): 보존 대상이 아닌 탭(선후행·기본 적용·상태 체크·버전·PIVOT)은 예전처럼 숨길 때 내린다(탭별 `destroyOnHidden`). 남기는 탭은 기본 정보·입력 정의·Sync뿐이다(`SystemEditPage.test` 재현 테스트).
  - p2 "leaving with unsaved changes asks first"는 탭 이동에 묻는 옛 동작을 확인하던 시나리오라, 이 단계의 결정대로 "탭 이동은 묻지 않고 ← System 목록에서 묻는다"로 고쳤다.
  - 실패 5개 파일 + p9zv 재실행 16건 통과.

- 전체 E2E 재실행 89건 모두 통과(2026-11-11).
- 만드는 순서 9: Playwright MCP 1440·1100·820px 확인. 탭 점(기본 정보·입력 정의), 미리보기(Text 입력, 쿼리 옵션 비활성과 이유, 샘플 안내), 820px Drawer에서 라벨을 고치고 닫은 뒤 탭을 옮겼다 돌아와도 라벨·선택 유지(Drawer는 자동으로 다시 열리지 않음), ← System 목록 이탈 경고와 [계속 편집]. Drawer는 모달이라 연 상태로는 탭을 누를 수 없다. 콘솔 오류는 antd static `Modal.confirm` 경고 1건뿐이고 기존 `useLeaveGuard`에서 나던 것이다.

- 사용자 확인, 완료 처리(2026-11-11). E2E 뒤 로컬 DB는 받아 둔 snapshot으로 되돌렸고, `db/dev/snapshot/snapshot.sql`은 커밋하지 않았다.

## 남은 일

- 상태 체크 탭의 미저장 SQL 보존은 열린 항목으로 남겼다(사용자 결정 2026-11-11, [progress.md](../progress.md) → 열린 항목).
- 다음 단계는 [P9zw](../plan/P9zw-s8-form-builder-ui.md).
