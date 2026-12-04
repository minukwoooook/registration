# P9zzi. Dropdown 다중 선택

계획: [plan/P9zzi-dropdown-multi.md](../plan/P9zzi-dropdown-multi.md)

## 한 일
- 2026-12-04: 계획 작성. 결정 1–9 사용자 확인(결정 5: Text는 단일 Dropdown·Button에서만 받음, 결정 9: 선행 Input의 다중 여부 변경이 후행 최신 발행 버전의 연결 호환을 깨면 선행 Draft 저장·발행을 409 `LINK_TARGET_MISMATCH`로 막음, Button 포함). 결정 9 전에 지금 동작을 임시 tests/db로 확인(plan 위험 참조).
- 단계 등록(implementation-plan, progress.md). 작업은 worktree `reg_final_harness-p9zzi`(브랜치 `p9zzi-dropdown-multi`).

## 확인
- `verify.py quick`(문서).

## 남은 일
- 설계 문서 수정(spec, erd, api, screens): 수정 전 사용자 확인.
- 테스트 먼저(결정 4·5·6·9, 저장 규칙) → V028 → backend → frontend → E2E.

## 다음 할 일
- 설계 문서 수정안을 사용자에게 보이고 확인받는다.
