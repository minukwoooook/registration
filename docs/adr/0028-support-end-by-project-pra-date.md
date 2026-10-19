# 지원 기간의 기본 종료일은 Project의 PRA Date다 (Revision MTO 폐지)

**배경**: 지금까지 기본 종료일은 Revision마다 우리 쪽에서 입력하는 MTO였다(PR은 그 Revision의 MTO, P는 가장 늦은 MTO). 실제로는 Revision별 일정을 관리하지 않고 Project 단위 PRA 일정으로 지원을 마친다. 전사 Project 테이블에 Project별 PRA 일정이 있거나 NULL이다.

**결정**:
- `PROJECT.PRA_DATE`를 둔다. Project 추가와 편집에서 필수다. 전사 행을 고르면 그 PRA로 미리 채우되 사용자가 고칠 수 있다(PLM 값처럼 잠그지 않는다). 전사 값과 다르면 비교·재동기화로 보여준다.
- 기본 종료일은 PR·P 모두 Project의 PRA Date다. 비어 있으면 무기한("PRA 미정")이다.
- PRA Date는 Milestone 알람 규칙과 무관하다.
- Revision의 MTO 입력을 없앤다. `PROJECT_REVISION.MTO_DATE` 컬럼은 지우지 않고 쓰지 않는다(기존 값 보존, 나중에 정리).
- 기존 Project는 PRA NULL로 시작한다.

## Considered Options

- **P만 PRA, PR은 무기한**: 기각(사용자 결정). Revision별 등록도 Project가 끝나면 지원이 끝난다.
- **전사 PRA가 있으면 잠금**: 기각(사용자 결정). 우리 지원 종료 일정은 전사 일정과 다를 수 있다.
- **MTO_DATE 삭제 / 기존 Project를 전사 PRA로 채우기**: 기각(사용자 결정). 컬럼은 남겨 두고 기존 Project는 사용자가 채운다.

## Consequences

- 기존 Project는 PRA가 NULL이라, MTO로 DONE이던 Registration이 다음 재계산에서 IN_PROGRESS로 돌아간다. 이관 때 채우지 않기로 했다(사용자 결정, 2026-10-19). PM이 허브에서 PRA를 입력하거나 전사 값으로 재동기화하면 다시 계산된다.
- `V_REG_SUMMARY`의 `MTO_DATE` 열이 `PRA_DATE`로 바뀐다. 담당자 쿼리가 영향을 받는다.
- 전사 View의 PRA 컬럼 이름(`PRA_DATE`)은 가정이다.
