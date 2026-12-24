# 문서 색인

작업에 맞는 문서만 연다. 큰 문서(spec, api, erd)는 상단 목차에서 절을 찾아 그 절만 읽는다. 영역별 규칙은 [../CLAUDE.md](../CLAUDE.md)와 각 디렉터리의 `CLAUDE.md`(`backend/`, `frontend/`, `db/`, `e2e/`, `docs/`)에 있다.

| 문서 | 내용 | 언제 읽는가 |
|---|---|---|
| [guide-admin.html](./guide-admin.html) | ADMIN 화면 가이드: 실제 캡처와 설명으로 System·Input·Group, 발행, 연결, 상태 체크, Sync를 한 페이지씩 안내 | 처음 설정하거나 교육·발표에서 단계별로 따라 할 때 (방향키·목차·전체 화면 지원) |
| [guide-pm.html](./guide-pm.html) | 사용자 화면 가이드: 실제 캡처와 설명으로 Project 확인·추가, P·PR System 선택, Input·Item 입력, 저장 결과와 지원 상태를 한 페이지씩 안내 | 실제 화면에서 단계별로 따라 할 때 (방향키·목차·전체 화면 지원) |
| [../CONTEXT.md](../CONTEXT.md) | 도메인 용어집 | 용어·상태 이름이 헷갈릴 때, 새 문구를 쓰기 전 |
| [progress.md](progress.md) | 현황 표와 열린 항목 | 작업을 시작할 때 (이것만) |
| [implementation-plan.md](implementation-plan.md) | 진행 방식, 단계 완료 기준, 테스트 전략, 남은 단계 P10~P11, 결정 D1~D10 | 단계를 시작·마무리할 때, 테스트 방식을 정할 때 |
| [spec.md](spec.md) | 기능 명세(페이지별)와 비즈니스 규칙 | 기능 동작·업무 규칙을 바꿀 때 (목차에서 절만) |
| [erd.md](erd.md) | 테이블, 관계, 담당자 View | SQL, 마이그레이션, 테이블·컬럼을 건드릴 때 |
| [ext-token-check-guide.md](ext-token-check-guide.md) | 다른 System이 자기 REST API에서 우리 API Token을 검증하는 법: 해시 계산, View 조회, 지킬 것. API를 여는 System에 그대로 전달하는 문서 | 검증용 View를 바꿨을 때(erd.md와 함께 고침), 다른 System에 안내할 때 |
| [ext-api-guide.md](ext-api-guide.md) | 외부 조회 API 사용 안내: 키, 호출 예, 응답 필드, 증분 조회, 오류. 호출하는 부서 시스템에 그대로 전달하는 문서 | 외부 조회 API를 바꿨을 때(api.md와 함께 고침), 호출 시스템에 안내할 때 |
| [airflow-dag-spec.md](airflow-dag-spec.md) | Airflow DAG 명세: 배치 작업 6종의 호출 규약, 응답, 다시 실행, 주기·재시도·타임아웃, Connection, Airflow 3.0.2 작성 규칙. DAG를 작성하는 쪽(LLM 포함)에 그대로 전달하는 문서 | 배치 작업이나 그 응답을 바꿨을 때(api.md·architecture.md와 함께 고침), DAG를 만들거나 고칠 때 |
| [company-handoff.md](company-handoff.md) | 회사 환경 적용 요청: 포털·운영 담당·외부 호출 시스템이 저장소 밖에서 확인·수정할 일, 배포 순서, 적용 후 확인 | 회사 환경(ingress, Dockerfile, 포털 iframe)에 영향을 주는 변경을 할 때, 담당자에게 요청할 때 |
| [api.md](api.md) | API 규약, 엔드포인트, 요청·응답 예시 | 엔드포인트나 응답 모양을 건드릴 때 |
| [architecture.md](architecture.md) | 시스템 구성, Backend 모듈, 배치, 외부 연동, 개발·검증 환경 | 새 모듈·배치·연동을 만들 때, 환경 차이를 확인할 때 |
| [ui/screens.md](ui/screens.md) | 라우트, 화면 간 이동, S1~S12 화면별 동작 | 화면을 만들거나 고칠 때 (해당 화면 절만) |
| [ui/style.md](ui/style.md) | 시각 규칙(글꼴, 상태 표시, 컴포넌트, 반응형). 색 값은 `frontend/src/app/theme.ts` | 화면 모양을 만지거나 새 컴포넌트를 만들 때 |
| [harness.md](harness.md) | 작업 분류 예시, `scripts/verify.py` 모드와 컴포넌트, 테스트 품질, CI 제안 | 분류가 애매할 때, 검증 명령을 고르거나 바꿀 때 |
| [adr/README.md](adr/README.md) | 설계 결정 25개의 한 줄 요약과 태그 | 결정의 이유가 궁금할 때, 결정을 뒤집기 전 |
| [progress/](progress/) | 단계별 진행 기록(`PN-*.md`)과 날짜별 메모(`notes.md`) | 그 단계의 일이 어떻게 달라졌는지 알아야 할 때만 |
| [plan/](plan/) | 끝난 단계(P0~P9e)의 계획과 통합 테스트 시나리오 | 그 단계의 시나리오를 다시 돌리거나 고칠 때만 |
| `db-guide.html` | 개발자용 DB 한눈에 보기 | **사람 전용. agent는 읽지 않는다**(`.claude/settings.json`에서 막음). 원본은 [erd.md](erd.md) |

## 미결 사항

- **외부 테이블의 실제 이름과 컬럼**: 회사 운영 환경(2026-12-11 기준)에서 인사(`R_V_HR_USER`), 전사 Project(`R_V_ERP_PROJECT`), Block 목록(ADMIN Query), 메일 발송은 실제 테이블로 연결되었다. 남은 것:
  - ADMIN 목록: 백엔드가 예전 테이블 `R_TMP_ADMIN` 대신 View `R_V_ADMIN`을 읽는다. 회사 role 테이블 위에 이 View를 만드는 SQL(`db/company/006_admin_view.sql`)을 회사 DB에 적용한 뒤 백엔드를 배포한다. 적용 뒤 ADMIN은 회사 role `SYSTEM_ADMIN`으로 관리한다.
  - 전사 Milestone: `R_V_ERP_MILESTONE`이 아직 가정 테이블 위에 있다(회사 테이블 정보 대기). 연결 전에는 Milestone 알람, Revision 후보, Milestone 표시가 비어 있다.
  - Label 목록: ADMIN Query가 아직 가정 테이블 `R_EXT_LABEL`을 읽는다.
  - `PRODUCT_TYPE`: `db/company/001_assumed_external.sql`의 대체 테이블이고 전사 Project와 동기화되지 않는다. 새 Product Type은 직접 INSERT 해야 기본 System·알람 규칙을 설정하고 LOCAL Project에서 고를 수 있다. 전사 Project 값으로 만드는 View로 바꿀지는 나중에 정한다.
  - 메일 발송: 운영 배포본은 `backend/app/mail.py`를 회사 `ANTS_EMAIL`에 쓰도록 고쳐 배포한다. 이 저장소는 `DEV_MAIL_OUTBOX`를 유지하므로, 이 저장소로 운영 이미지를 만들 때는 그 수정을 다시 적용해야 한다(사용자 결정, 2026-12-11).
  - 전사 Project의 PRA 일정 컬럼은 `PRA_DATE`로 가정했다([ADR-0028](adr/0028-support-end-by-project-pra-date.md)).
- **같은 Project Code의 Project 구분(임시)**: 우리 Project는 Project Code + NickName으로 유일하지만, 전사 Milestone(Revision 후보·알람), Block/Label 목록, ADMIN Query 바인드 `:project_code`(옵션·Action·Health Check·Sync)는 Project Code로만 찾는다. 같은 코드의 Project는 이 데이터를 공유하므로(Sync는 서로의 대상 행을 덮어쓰거나 지울 수 있다) 담당자가 수동으로 처리한다. 전사·운영 데이터에 구분 방안이 생기면 이 조회와 바인드를 고친다([ADR-0044](adr/0044-project-code-not-unique.md)).
