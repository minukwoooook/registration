# 문서 색인

| 문서 | 내용 |
|---|---|
| [../CONTEXT.md](../CONTEXT.md) | 도메인 용어집 |
| [architecture.md](architecture.md) | 시스템 구성, Backend 모듈, 배치, 외부 연동 |
| [spec.md](spec.md) | 기능 명세와 비즈니스 규칙 |
| [erd.md](erd.md) | 테이블, 관계, System 담당자에게 제공하는 View |
| [screens.md](screens.md) | 화면 목록, 라우트, 화면별 구성과 동작 |
| [api.md](api.md) | API 규약, 엔드포인트, 주요 요청·응답 예시 |
| [implementation-plan.md](implementation-plan.md) | 구현 단계(P0~P11), 단계별 통합 테스트, 결정 필요 항목 |
| [progress.md](progress.md) | 단계별 진행 기록 |
| [design/](design/) | 시각 디자인 가이드(`ui-guide.md`)와 샘플 화면(`index.html`, `health.html`) |
| [adr/](adr/) | 되돌리기 어려운 설계 결정 기록 |

## 미결 사항

- **사내 디자인 가이드**: [design/ui-guide.md](design/ui-guide.md)와 샘플 HTML을 P9d에서 적용했다. 회사의 공식 디자인 가이드가 따로 정해지면 그 차이를 다시 맞춘다.
- **외부 테이블의 실제 이름과 컬럼**: 전사 Project, 전사 Milestone, 인사, Block/Label 목록, 메일 발송, PRODUCT_TYPE. 확인 전까지는 `V_` View 이름을 가정한다.
