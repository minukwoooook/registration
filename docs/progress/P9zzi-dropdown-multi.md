# P9zzi. Dropdown 다중 선택

계획: [plan/P9zzi-dropdown-multi.md](../plan/P9zzi-dropdown-multi.md)

## 한 일
- 2026-12-04: 계획 작성. 결정 1–9 사용자 확인(결정 5: Text는 단일 Dropdown·Button에서만 받음, 결정 9: 선행 Input의 다중 여부 변경이 후행 최신 발행 버전의 연결 호환을 깨면 선행 Draft 저장·발행을 409 `LINK_TARGET_MISMATCH`로 막음, Button 포함). 결정 9 전에 지금 동작을 임시 tests/db로 확인(plan 위험 참조).
- 단계 등록(implementation-plan, progress.md). 작업은 worktree `reg_final_harness-p9zzi`(브랜치 `p9zzi-dropdown-multi`).
- 설계 문서 수정(사용자 확인): spec(Input 타입 표, 다중 선택 값의 순서, 연결을 깨는 다중 여부 변경 막기, 타입 호환, 기본값, Sync·ADMIN Query 바인드), erd(`multi_yn` 대상), api(400 `default_value` `MULTI_NOT_ALLOWED`, 409 `LINK_TARGET_MISMATCH`, Sync 바인드 표), screens(S5 다중 Dropdown, S8 타입 설명·스위치·고정 기본값·미리보기·오류 목록 문구).
- backend(테스트 먼저):
  - Red: unit 9 failed(예: `compatible(Port('DROPDOWN', True), Port('TEXT', False))`가 True, 다중 Dropdown 2값이 `MULTI_NOT_ALLOWED`, 단일 Input 고정 기본값 2개가 통과), `test_draft_validator_dependents.py`는 `Dependent` import 오류. tests/db `test_multi_dropdown_api.py` 12 failed(`KeyError ('DROPDOWN', 'multi_yn')`, `UNKNOWN_ATTR multi_yn`, 결정 9는 `assert 200 == 409`와 발행 성공).
  - 구현: `V028`, `InputDef.takes_many`(다중 판단 한 곳), `link_rules.compatible`, `value_rules`, `draft_validator`(링크·바인드·단일 기본값 여러 개·`LINK_TARGET_MISMATCH`), `versioning._dependents`, `registrations`, `ext`.
- frontend(Vitest 먼저):
  - Red: InputRenderer 4(다중 Dropdown 여러 값 선택·옵션 순서·고른 순서·저장값 표시), PropertyPanel 2(다중 Dropdown 고정 기본값 여러 개, 연결 원본 후보), definitionModel 2(Text ← 다중 Dropdown, `{{in.*}}` 후보), settingSummary 2(요약 "· 다중 선택", 오류 위치), labels 1(`LINK_TARGET_MISMATCH` 문구), FormCanvas 1(타입 설명), PreviewPane 1(기본값 쿼리 모든 행).
  - 구현: `isMulti()`(다중 판단 한 곳), `InputRenderer`(직접 목록·쿼리·API Dropdown 다중 모드), `canLink`, `templateCandidates`, `FormCanvas`, `settingSummary`, `labels`, `PropertyPanel`, `PreviewPane`, `InputsTab`.

## 확인
- frontend Green: typecheck·lint PASS, Vitest(InputRenderer + features/systems) 485 passed.
- backend Green: ruff PASS, unit 590 passed, `test_multi_dropdown_api.py` 16 passed, 관련 tests/db 16개 파일 292 passed(versioning, predecessors, pr_predecessor, link_sync, registrations·rules·checks, defaults, ext, lookups, option_apis, version_apply, runtime, sync_query, systems, copy_values).
- `verify.py quick`: 링크 검사 1건 실패는 worktree에 git 밖 `design-references/`가 없어서다(기존 링크). 그 폴더를 잠시 연결하면 링크 검사 PASS.

## 남은 일
- 화면 확인 → E2E → `verify.py full` → 독립 검토.

## 다음 할 일
- E2E `e2e/p9zzi/` 시나리오를 쓰고, 화면을 1440 / 1100 / 820 px로 확인한다.
