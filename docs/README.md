# 문서 색인

작업에 맞는 문서만 연다. 큰 문서(spec, api, erd)는 상단 목차에서 절을 찾아 그 절만 읽는다. 영역별 규칙은 [../CLAUDE.md](../CLAUDE.md)와 각 디렉터리의 `CLAUDE.md`(`backend/`, `frontend/`, `db/`, `e2e/`, `docs/`)에 있다.

| 문서 | 내용 | 언제 읽는가 |
|---|---|---|
| [../CONTEXT.md](../CONTEXT.md) | 도메인 용어집 | 용어·상태 이름이 헷갈릴 때, 새 문구를 쓰기 전 |
| [progress.md](progress.md) | 현황 표와 열린 항목 | 작업을 시작할 때 (이것만) |
| [implementation-plan.md](implementation-plan.md) | 진행 방식, 단계 완료 기준, 테스트 전략, 남은 단계 P10~P11, 결정 D1~D10 | 단계를 시작·마무리할 때, 테스트 방식을 정할 때 |
| [spec.md](spec.md) | 기능 명세(페이지별)와 비즈니스 규칙 | 기능 동작·업무 규칙을 바꿀 때 (목차에서 절만) |
| [erd.md](erd.md) | 테이블, 관계, 담당자 View | SQL, 마이그레이션, 테이블·컬럼을 건드릴 때 |
| [api.md](api.md) | API 규약, 엔드포인트, 요청·응답 예시 | 엔드포인트나 응답 모양을 건드릴 때 |
| [architecture.md](architecture.md) | 시스템 구성, Backend 모듈, 배치, 외부 연동, 개발·검증 환경 | 새 모듈·배치·연동을 만들 때, 환경 차이를 확인할 때 |
| [ui/screens.md](ui/screens.md) | 라우트, 화면 간 이동, S1~S12 화면별 동작 | 화면을 만들거나 고칠 때 (해당 화면 절만) |
| [ui/style.md](ui/style.md) | 시각 규칙(글꼴, 상태 표시, 컴포넌트, 반응형). 색 값은 `frontend/src/app/theme.ts` | 화면 모양을 만지거나 새 컴포넌트를 만들 때 |
| [adr/README.md](adr/README.md) | 설계 결정 25개의 한 줄 요약과 태그 | 결정의 이유가 궁금할 때, 결정을 뒤집기 전 |
| [progress/](progress/) | 단계별 진행 기록(`PN-*.md`)과 날짜별 메모(`notes.md`) | 그 단계의 일이 어떻게 달라졌는지 알아야 할 때만 |
| [plan/](plan/) | 끝난 단계(P0~P9e)의 계획과 통합 테스트 시나리오 | 그 단계의 시나리오를 다시 돌리거나 고칠 때만 |
| `db-guide.html` | 개발자용 DB 한눈에 보기 | **사람 전용. agent는 읽지 않는다**(`.claude/settings.json`에서 막음). 원본은 [erd.md](erd.md) |

## 미결 사항

- **사내 디자인 가이드**: [ui/style.md](ui/style.md)를 P9d에서 적용했다. 회사의 공식 디자인 가이드가 따로 정해지면 그 차이를 다시 맞춘다.
- **외부 테이블의 실제 이름과 컬럼**: 전사 Project, 전사 Milestone, 인사, Block/Label 목록, 메일 발송, PRODUCT_TYPE. 확인 전까지는 `V_` View 이름을 가정한다. 전사 Project의 PRA 일정 컬럼은 `PRA_DATE`로 가정했다([ADR-0028](adr/0028-support-end-by-project-pra-date.md)).
- **ADMIN 목록 테이블 `R_TMP_ADMIN`**: 회사 DB에 이미 있고 `USER_ID` 컬럼이 `V_HR_USER.USER_ID`와 같다고 가정한다. 앱이 View 없이 직접 읽으므로, 실제 이름이 다르면 `backend/app/auth/adapter.py`의 SQL을 고친다.
- **해제한 선행의 사후 안내**: S4 모달에서 해제한 P→P·PR→PR 선행은 허브 "추가 필요"에 올라오지 않는다(`PREDECESSOR_OF_REGISTERED`가 PR→P만 다룬다. `backend/app/engine/recommend.py`, `frontend/src/features/projects/hubRows.ts`). S5의 Link 바로 가기, S5 헤더 `+ 추가` 배지, S4 추천으로만 되돌릴 수 있다. 해제된 선행을 놓치지 않도록 허브 "추가 필요"(또는 S5 안내)에 올리는 수정이 필요하다([P9u](plan/P9u-s4-predecessor-dialog.md)에서 알게 됨).
