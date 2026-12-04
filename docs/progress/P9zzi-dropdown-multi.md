# P9zzi. Dropdown 다중 선택

계획: [plan/P9zzi-dropdown-multi.md](../plan/P9zzi-dropdown-multi.md)

## 한 일
- 2026-12-04: 계획 작성. 결정 1–9 사용자 확인(결정 5: Text는 단일 Dropdown·Button에서만 받음, 결정 9: 선행 Input의 다중 여부 변경이 후행 최신 발행 버전의 연결 호환을 깨면 선행 Draft 저장·발행을 409 `LINK_TARGET_MISMATCH`로 막음, Button 포함). 결정 9 전에 지금 동작을 임시 tests/db로 확인(plan 위험 참조).
- 단계 등록(implementation-plan, progress.md). 작업은 worktree `reg_final_harness-p9zzi`(브랜치 `p9zzi-dropdown-multi`).
- 설계 문서 수정(사용자 확인): spec(Input 타입 표, 다중 선택 값의 순서, 연결을 깨는 다중 여부 변경 막기, 타입 호환, 기본값, Sync·ADMIN Query 바인드), erd(`multi_yn` 대상), api(400 `default_value` `MULTI_NOT_ALLOWED`, 409 `LINK_TARGET_MISMATCH`, Sync 바인드 표), screens(S5 다중 Dropdown, S8 타입 설명·스위치·고정 기본값·미리보기·오류 목록 문구).

## 확인
- `verify.py quick`: 링크 검사 1건 실패는 worktree에 git 밖 `design-references/`가 없어서다(기존 링크). 그 폴더를 잠시 연결하면 링크 검사 PASS.

## 남은 일
- 테스트 먼저(결정 4·5·6·9, 저장 규칙) → V028 → backend → frontend → E2E.

## 다음 할 일
- 결정 9의 tests/db와 Draft 검증 unit 테스트를 먼저 쓴다(Red 확인).
