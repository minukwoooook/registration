# 문서 색인

| 문서 | 내용 |
|---|---|
| [../CONTEXT.md](../CONTEXT.md) | 도메인 용어집 |
| [architecture.md](architecture.md) | 시스템 구성, Backend 모듈, 배치, 외부 연동 |
| [spec.md](spec.md) | 기능 명세와 비즈니스 규칙 |
| [erd.md](erd.md) | 테이블, 관계, System 담당자에게 제공하는 View |
| [screens.md](screens.md) | 화면 목록, 라우트, 화면별 구성과 동작 |
| [api.md](api.md) | API 규약, 엔드포인트, 주요 요청·응답 예시 |
| [implementation-plan.md](implementation-plan.md) | 구현 단계(P0~P10), 단계별 통합 테스트, 결정 필요 항목 |
| [progress.md](progress.md) | 단계별 진행 기록 |
| [adr/](adr/) | 되돌리기 어려운 설계 결정 기록 |

## 미결 사항

- **사내 디자인 가이드**: 회사의 디자인 md 파일을 확인한 뒤 색상, 글꼴, 컴포넌트를 조정한다. 지금 화면 후보는 잠정 톤(IBM Plex Sans KR, 파랑 포인트 색 하나)이다.
- **iframe 높이와 주소 반영**: 고정 높이와 `postMessage` 경로 알림으로 가정한다.
- **외부 테이블의 실제 이름과 컬럼**: 전사 Project, 전사 Milestone, 인사, Block/Label 목록, 메일 발송, PRODUCT_TYPE. 확인 전까지는 `V_` View 이름을 가정한다.
- **포털 → iframe 사용자 ID 전달 방식**: 확인 전까지는 "ID가 그대로 전달된다"고 가정한다.
- **포털이 iframe의 src로 경로 파라미터를 넘길 수 있는지**: 메일 딥링크에 필요하다.
