# 문서 색인

| 문서 | 내용 |
|---|---|
| [../CONTEXT.md](../CONTEXT.md) | 도메인 용어집 |
| [architecture.md](architecture.md) | 시스템 구성, Backend 모듈, 배치, 외부 연동 |
| [spec.md](spec.md) | 기능 명세와 비즈니스 규칙 |
| [erd.md](erd.md) | 테이블, 관계, System 담당자에게 제공하는 View |
| [ui/screens.md](ui/screens.md) | 화면 목록, 라우트, 화면별 구성과 동작 |
| [ui/style.md](ui/style.md) | 시각 규칙(글꼴, 크기, 상태 표시, 컴포넌트, 반응형). 색 값은 `frontend/src/app/theme.ts` |
| [api.md](api.md) | API 규약, 엔드포인트, 주요 요청·응답 예시 |
| [implementation-plan.md](implementation-plan.md) | 진행 방식, 단계 완료 기준, 테스트 전략, 남은 단계(P10~P11), 결정 D1~D10. 끝난 단계(P0~P9d)의 계획은 [plan/](plan/) |
| [progress.md](progress.md) | 현황 표와 열린 항목. 단계별 기록은 [progress/](progress/) |
| [adr/](adr/) | 되돌리기 어려운 설계 결정 기록 |

## 미결 사항

- **사내 디자인 가이드**: [ui/style.md](ui/style.md)를 P9d에서 적용했다. 회사의 공식 디자인 가이드가 따로 정해지면 그 차이를 다시 맞춘다.
- **외부 테이블의 실제 이름과 컬럼**: 전사 Project, 전사 Milestone, 인사, Block/Label 목록, 메일 발송, PRODUCT_TYPE. 확인 전까지는 `V_` View 이름을 가정한다.
