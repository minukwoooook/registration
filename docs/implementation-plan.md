# 구현 계획

용어는 [CONTEXT.md](../CONTEXT.md), 규칙은 [spec.md](spec.md), 구성은 [architecture.md](architecture.md)를 따른다. 이 문서는 **무엇을 어떤 순서로 만들고, 각 단계를 어떻게 통합 테스트할지**만 다룬다.

## 진행 방식

- **환경 셋업(P0)을 먼저 끝낸 뒤** 기능 단계(P1~P10)를 진행한다. Airflow 배치 연동(P11)은 회사 환경에 Backend·DB가 올라간 뒤 따로 진행한다.
- 각 단계는 DB · Backend · Frontend를 함께 만드는 **세로 조각**이다. 단계가 끝나면 docker compose로 전체를 띄워 통합 테스트를 통과해야 다음 단계로 넘어간다.
- 스키마가 바뀌는 단계만 마이그레이션 파일을 추가한다(`V00N__<단계>.sql`, 규칙은 [db/CLAUDE.md](../db/CLAUDE.md)). 앞 단계의 테이블은 뒤 단계에서 필요한 만큼만 확장한다.
- 설계 문서와 다르게 구현해야 하는 것이 생기면 먼저 문서를 고친다. 되돌리기 어려운 결정이면 ADR을 추가한다.
- 각 단계의 화면은 [ui/screens.md](ui/screens.md)를 기준으로 구현하고, 색·글꼴·크기·배지 모양은 [ui/style.md](ui/style.md)를 따른다. 뒤 단계 기능이 들어갈 자리(추천 카드, [다른 Project에서 불러오기] 등)는 그 단계에서 채운다.
- 아래 **결정 필요** 항목(D1~D10)은 표시한 단계를 시작하기 전에 정한다.

```mermaid
flowchart LR
    P0[P0 환경] --> P1[P1 기반]
    P1 --> P2[P2 System 정의]
    P1 --> P3[P3 Project]
    P2 --> P4[P4 Registration 기본]
    P3 --> P4
    P4 --> P4a[P4a 화면 시안 정렬]
    P4a --> P4b[P4b 입력 정의 구조 정리]
    P4b --> P5[P5 Registration 확장]
    P5 --> P6[P6 선후행 · Link]
    P6 --> P7[P7 기본 System · 추천 · 알람]
    P7 --> P8[P8 Health Check]
    P7 --> P9[P9 일괄 적용 · 비교 · View]
    P8 --> P10[P10 이관 준비]
    P9 --> P9a[P9a System Group]
    P9a --> P9b[P9b 허브 화면 정리]
    P9b --> P9c[P9c System 편집 정리]
    P9c --> P9d[P9d 디자인 적용]
    P9d --> P9e[P9e UX 직관성 개선]
    P9e --> P9f[P9f 자동 등록 연결 · 비활성 입력 차단]
    P9f --> P9g[P9g ADMIN 개인 단위 판정]
    P9g --> P9h[P9h S7·S8 반응형 정리]
    P9h --> P9i[P9i S4 820px 정리]
    P9i --> P9j[P9j 상태 체크 테스트 실행 개선]
    P9j --> P9k[P9k 상태 체크 예제 컬럼 자리 표시]
    P9k --> P9l[P9l BOI 코드 → PLM Project Code]
    P9l --> P9m[P9m Project 추가 폼 PLM 기준]
    P9m --> P9n[P9n Revision MTO → Project PRA Date]
    P9n --> P9o[P9o Input 쿼리 편집기 바인드 표]
    P9o --> P9p[P9p System 입력 완료 알림 메일]
    P9p --> P9q[P9q PR 선행 → P 후행 등록 안내]
    P9q --> P9r[P9r 메일 수신자 묶음 · 허용 도메인]
    P9r --> P9s[P9s Project 추가 바로가기 URL]
    P9s --> P9t[P9t S3 허브 정리]
    P9t --> P9u[P9u S4 선행 System 모달]
    P9u --> P9v[P9v 선행 누락 추천 확장]
    P9v --> P9w[P9w 추가 필요 정의 통일 · S1 알림 배너]
    P9w --> P9x[P9x S3 남은 일 패널]
    P9x --> P9y[P9y 삭제 확인 Registration 수]
    P9y --> P9z[P9z S1 칩 추가 필요 기준]
    P9z --> P9za[P9za 태그 줄바꿈 막기]
    P9za --> P9zb[P9zb 남은 일 패널 구분]
    P9zb --> P9zc[P9zc S5 불러오기·비교 문구]
    P9zc --> P9zd[P9zd S1 필터 범위 정리]
    P9zd --> P9ze[P9ze S1 배치 되돌리기]
    P9ze --> P9zf[P9zf S6 필터 정리]
    P9zf --> P9zg[P9zg Input Group]
    P9zg --> P9zh[P9zh PLM Name 바로가기 URL]
    P9zh --> P9zi[P9zi S8 입력 정의 배치 전환]
    P9zi --> P9zj[P9zj S8 추가 · 이동 · 삭제]
    P9zj --> P9zl[P9zl S8 편집 패널 스크롤 · 추가 카드]
    P9zl --> P9zm[P9zm 입력 폼 시트]
    P9zm --> P9zk[P9zk S8 설정 패널]
    P9zk --> P9zn[P9zn 화면 용어: 추가 · 등록 완료]
    P9zn --> P9zp[P9zp 트랜잭션 경계]
    P9zp --> P9zo[P9zo Sync Query]
    P9zo --> P9zq[P9zq User Defined Item 입력 안내]
    P9zq --> P9zr[P9zr PLM_PROJECT_CODE 삭제]
    P9zr --> P9zs[P9zs Sync 대상 제한 해제]
    P9zs --> P9zt[P9zt SQL 입력 Tab · Sync 표 넘침]
    P9zt --> P9zu[P9zu 정적 옵션 순서 · 고정 기본값]
    P9zu --> P9zv[P9zv S8 편집 보존 · 미리보기 정확성]
    P9zv --> P9zy[P9zy E2E 전용 schema]
    P9zy --> P9zw[P9zw S8 폼 구성 UI]
    P9zw --> P9zx[P9zx S7·S8 발행 검토 · 작업 재개]
    P9zx --> P9zz[P9zz System 페이지 팝업 진입]
    P9zz --> P9zza[P9zza S4 행 안 선택]
    P9zza --> P9zzb[P9zzb S1 남은 일 목록]
    P9zzb --> P9zzc[P9zzc S3 허브 시안 적용]
    P9zzc --> P9zzd[P9zzd 담당자 값 View 상태 열 · 빈 행]
    P9zzd --> P9zze[P9zze PM 화면 영어 전환]
    P9zze --> P9zzf[P9zzf 담당자용 값 목록 SQL 복사]
    P9zzf --> P9zzg[P9zzg 외부 조회 API]
    P9zzg --> P9zzh[P9zzh 옵션 출처 API]
    P9zzh --> P9zzi[P9zzi Dropdown 다중 선택]
    P9zzi --> P9zzj[P9zzj LOCAL PLM 값 선택 · 입력 예시]
    P9zzj --> P9zzk[P9zzk 외부 조회 API: Project 목록]
    P9zzk --> P9zzl[P9zzl 외부 조회 API: System 목록]
    P9zzl --> P9zzm[P9zzm Project Code 중복 허용]
    P9zzm --> P9zzn[P9zzn 하위 경로 서빙]
    P9zzn --> P9zzo[P9zzo 외부 API: Project의 System 목록]
    P9zzo --> P9zzp[P9zzp 담당자용 PROJECT_REVISION_ID]
    P9zzp --> P9zzq[P9zzq 외부 API status=ALL]
    P9zzq --> P9zzr[P9zzr Project Status를 View·외부 API에]
    P9zzr --> P9zzs[P9zzs 구역 이름을 View·외부 API에]
    P9zzs --> P9zzt[P9zzt PLM 코드 공유 · Project Code 제목]
    P9zzt --> P9zzu[P9zzu Project 자동 종료 배치]
    P9zzu --> P10
    P9zzu --> P9zzv[P9zzv 외부 API 클라이언트별 토큰]
    P9zzv --> P9zzw[P9zzw 다른 시스템용 토큰 검증 View]
    P9zzw --> P9zzx[P9zzx 외부 API 전용 인스턴스 · 호출 Host]
    P10 --> P11[P11 배치 연동 · Airflow]
    P10 --> P12[P12 로그 파일 · 디버깅 로그]
```

### 단계 완료 기준 (모든 단계 공통)

1. 빈 DB에서 `make db-reset`으로 모든 마이그레이션과 stub·seed가 적용된다.
2. `make lint`를 통과한다. DB 규칙 검사(식별자 30자, 19c 금지 기능)와 Frontend 타입 검사(`tsc -b`)가 여기에 들어 있다. Vitest·Vite 개발 서버·E2E는 타입을 검사하지 않으므로, 타입 오류는 이 검사가 없으면 회사 환경의 `npm run build`에서야 드러난다.
3. Backend 단위·DB 통합 테스트, Frontend 컴포넌트 테스트가 통과한다.
4. 그 단계의 **통합 테스트 시나리오**와 `@smoke` 시나리오가 compose 환경에서 E2E로 통과한다(`make e2e-stage S=pN`, `make e2e-smoke`). **전체 회귀**(`make e2e`)는 아래 중 하나일 때만 돌린다.
   - 단계가 backend 불변식(상태 엔진, Link sync, Query executor, System Version, auth, Sync), 마이그레이션, API 응답 모양, 여러 화면이 쓰는 공용 컴포넌트(`frontend/src/components/`)를 바꿨다.
   - `main`에 합치기 전이다.
   - P10 이관 준비다.

   전체 회귀를 건너뛰었으면 progress 파일에 "전체 회귀 생략(사유)"를 적는다.
5. 구현이 바꾼 것에 맞게 문서를 확인하고 달라진 점을 반영했다. 바뀐 종류별 대상 문서는 [루트 CLAUDE.md](../CLAUDE.md)의 "Task → file" 표를 따른다(용어·상태 → `CONTEXT.md`, 업무 규칙 → `spec.md`, 테이블·마이그레이션 → `erd.md`, 엔드포인트·에러 코드 → `api.md`, 화면 → `ui/screens.md`, 모듈·배치 → `architecture.md`, 되돌리기 어려운 결정 → `adr/`).

## 저장소 구성 (P0에서 만든다)

```
docker-compose.yml     oracle · db-init · backend · frontend
Makefile               up, down, db-reset, test, e2e, job, lint
db/
  migrations/          V001__base.sql … (회사 환경에도 그대로 적용)
  dev/                 외부 테이블 stub, V_ View, seed (로컬 전용)
  tools/               마이그레이션 적용기, DB 규칙 검사
backend/
  app/                 api/ · auth/ · repositories/ · services/ · engine/ · jobs/ · actions/
  tests/               unit/ · db/
frontend/
  src/                 app/ · api/ · components/ · features/<화면>/
  dev-shell/           포털 대신 사용자 ID를 고르고 앱을 iframe으로 띄우는 페이지
e2e/                   Playwright 시나리오 (단계별 폴더)
scripts/               run-job.sh (Airflow 대신 /internal/jobs/* 호출)
```

## 테스트 전략

| 층 | 도구 | 대상 |
|---|---|---|
| DB | 적용기 + 검사 스크립트 | 빈 DB에서 전체 적용, 식별자 30자, 금지 기능(JSON 타입, SQL 매크로 등) grep, View 조회 |
| Backend 단위 | pytest | DB 없이 도는 순수 로직: 상태 판정, 누락 수, 지원 기간 기본값, 연결 매칭, 추천, 칸 우선순위, Revision 정규화, 쿼리 검증 |
| Backend DB 통합 | pytest + XE 컨테이너 | Repository, 트랜잭션 단위 서비스(값 저장 → Link 동기화 → 상태 → 이력), API(httpx TestClient) |
| Frontend | Vitest + Testing Library + MSW | 입력 렌더러, 폼 변경 추적, 화면 상태(URL 쿼리) |
| 통합(E2E) | Playwright | compose 전체. dev-shell에서 사용자를 골라 화면을 조작하고, 필요하면 DB를 직접 조회해 확인 |
| 배치 | `scripts/run-job.sh` + pytest | 날짜를 고정하고 내부 API 호출 후 결과 테이블 확인 |

- **시각 고정**: DONE, D-N, 기한 지남은 날짜에 의존한다. Backend의 "오늘"은 clock 모듈 한 곳에서만 얻고, 로컬에서는 고정할 수 있게 한다(D7).
- **테스트 데이터**: seed는 화면 확인용 기본 시나리오(A칩 등)만 둔다. E2E 시나리오는 시작할 때 API로 필요한 데이터를 만들고, 스위트 시작 전에 E2E 전용 스키마 `REG_E2E`를 초기화한다. 로컬 `REG`는 건드리지 않는다([P9zy](plan/P9zy-e2e-schema.md)).

---

## 단계별 계획 파일

단계별 계획·통합 테스트 시나리오는 한 단계당 한 파일이다. 필요한 단계만 연다.

| 단계 | 파일 |
|---|---|
| P0. 환경 셋업 | [plan/P0-environment.md](plan/P0-environment.md) |
| P1. 기반: 권한 · 기준 데이터 · ADMIN Query 실행기 | [plan/P1-foundation.md](plan/P1-foundation.md) |
| P2. System 정의와 버전 (ADMIN) | [plan/P2-system-definition.md](plan/P2-system-definition.md) |
| P3. Project · Revision · 허브 | [plan/P3-project.md](plan/P3-project.md) |
| P4. Registration 기본: 생성 · 입력 폼 · 상태 엔진 | [plan/P4-registration-basics.md](plan/P4-registration-basics.md) |
| P4a. 화면 시안 정렬 | [plan/P4a-screen-alignment.md](plan/P4a-screen-alignment.md) |
| P4b. 입력 정의 구조 정리 | [plan/P4b-input-definition.md](plan/P4b-input-definition.md) |
| P5. Registration 확장: 런타임 쿼리 · Action · 값 불러오기 · 이력 · 비활성화 · 삭제 | [plan/P5-registration-extensions.md](plan/P5-registration-extensions.md) |
| P6. 선후행 · Link/Prefill · 순차 등록 | [plan/P6-link-prefill.md](plan/P6-link-prefill.md) |
| P7. Default System · 추천 · 알람 · 등록 현황 | [plan/P7-default-recommend-alarm.md](plan/P7-default-recommend-alarm.md) |
| P8. Health Check · 시스템 현황 | [plan/P8-health-check.md](plan/P8-health-check.md) |
| P9. 버전 일괄 적용 · System 기준 화면 · 담당자 View | [plan/P9-bulk-apply.md](plan/P9-bulk-apply.md) |
| P9a. System Group | [plan/P9a-system-group.md](plan/P9a-system-group.md) |
| P9b. 허브 화면 정리 | [plan/P9b-hub-cleanup.md](plan/P9b-hub-cleanup.md) |
| P9c. System 편집 정리 | [plan/P9c-system-edit.md](plan/P9c-system-edit.md) |
| P9d. 디자인 적용 | [plan/P9d-design.md](plan/P9d-design.md) |
| P9e. UX 직관성 개선 | [plan/P9e-ux-clarity.md](plan/P9e-ux-clarity.md) |
| P9f. 자동 등록 연결 · 비활성 입력 차단 | [plan/P9f-default-system-registration.md](plan/P9f-default-system-registration.md) |
| P9g. ADMIN 개인 단위 판정 | [plan/P9g-admin-by-user.md](plan/P9g-admin-by-user.md) |
| P9h. S7·S8 반응형 정리 | [plan/P9h-admin-responsive.md](plan/P9h-admin-responsive.md) |
| P9i. S4 820px 정리 | [plan/P9i-s4-responsive.md](plan/P9i-s4-responsive.md) |
| P9j. 상태 체크 테스트 실행 개선 | [plan/P9j-health-test.md](plan/P9j-health-test.md) |
| P9k. 상태 체크 예제 컬럼 자리 표시 | [plan/P9k-health-example.md](plan/P9k-health-example.md) |
| P9l. BOI 코드 → PLM Project Code | [plan/P9l-plm-project-code.md](plan/P9l-plm-project-code.md) |
| P9m. Project 추가 폼 PLM 기준 | [plan/P9m-plm-first-project-form.md](plan/P9m-plm-first-project-form.md) |
| P9n. Revision MTO → Project PRA Date | [plan/P9n-project-pra-date.md](plan/P9n-project-pra-date.md) |
| P9o. Input 쿼리 편집기 바인드 표 | [plan/P9o-input-query-binds.md](plan/P9o-input-query-binds.md) |
| P9p. System 입력 완료 알림 메일 | [plan/P9p-ready-mail.md](plan/P9p-ready-mail.md) |
| P9q. PR 선행 → P 후행 등록 안내 | [plan/P9q-pr-predecessor-of-p.md](plan/P9q-pr-predecessor-of-p.md) |
| P9r. 메일 수신자 묶음 · 허용 도메인 | [plan/P9r-mail-recipients.md](plan/P9r-mail-recipients.md) |
| P9s. Project 추가 바로가기 URL | [plan/P9s-project-new-deeplink.md](plan/P9s-project-new-deeplink.md) |
| P9t. S3 허브 정리 | [plan/P9t-s3-hub-cleanup.md](plan/P9t-s3-hub-cleanup.md) |
| P9u. S4 선행 System 모달 | [plan/P9u-s4-predecessor-dialog.md](plan/P9u-s4-predecessor-dialog.md) |
| P9v. 선행 누락 추천 확장 | [plan/P9v-missing-predecessor.md](plan/P9v-missing-predecessor.md) |
| P9w. 추가 필요 정의 통일 · S1 알림 배너 | [plan/P9w-add-needed-alerts.md](plan/P9w-add-needed-alerts.md) |
| P9x. S3 남은 일 패널 | [plan/P9x-hub-remaining-work.md](plan/P9x-hub-remaining-work.md) |
| P9y. 삭제 확인 Registration 수 | [plan/P9y-delete-confirm-count.md](plan/P9y-delete-confirm-count.md) |
| P9z. S1 칩 추가 필요 기준 | [plan/P9z-s1-add-needed-chips.md](plan/P9z-s1-add-needed-chips.md) |
| P9za. 태그 줄바꿈 막기 | [plan/P9za-tag-nowrap.md](plan/P9za-tag-nowrap.md) |
| P9zb. 남은 일 패널 구분 | [plan/P9zb-remaining-work-sections.md](plan/P9zb-remaining-work-sections.md) |
| P9zc. S5 불러오기·비교 문구 | [plan/P9zc-s5-copy-compare-labels.md](plan/P9zc-s5-copy-compare-labels.md) |
| P9zd. S1 필터 범위 정리 | [plan/P9zd-s1-filter-scope.md](plan/P9zd-s1-filter-scope.md) |
| P9ze. S1 배치 되돌리기 | [plan/P9ze-s1-layout-back.md](plan/P9ze-s1-layout-back.md) |
| P9zf. S6 필터 정리 | [plan/P9zf-s6-filters.md](plan/P9zf-s6-filters.md) |
| P9zg. Input Group | [plan/P9zg-input-group.md](plan/P9zg-input-group.md) |
| P9zh. PLM Name 바로가기 URL | [plan/P9zh-project-new-plm-name-link.md](plan/P9zh-project-new-plm-name-link.md) |
| P9zi. S8 입력 정의 배치 전환 | [plan/P9zi-s8-form-editor-layout.md](plan/P9zi-s8-form-editor-layout.md) |
| P9zj. S8 추가 · 이동 · 삭제 | [plan/P9zj-s8-add-move-delete.md](plan/P9zj-s8-add-move-delete.md) |
| P9zl. S8 편집 패널 스크롤 · 추가 카드 (P9zj 다음, P9zk 앞에 진행) | [plan/P9zl-s8-scroll-and-add-cards.md](plan/P9zl-s8-scroll-and-add-cards.md) |
| P9zm. 입력 폼 시트 (P9zl 다음, P9zk 앞에 진행) | [plan/P9zm-input-form-sheet.md](plan/P9zm-input-form-sheet.md) |
| P9zk. S8 설정 패널 | [plan/P9zk-s8-settings-and-review.md](plan/P9zk-s8-settings-and-review.md) |
| P9zn. 화면 용어: 추가 · 등록 완료 | [plan/P9zn-add-and-registered-wording.md](plan/P9zn-add-and-registered-wording.md) |
| P9zp. 트랜잭션 경계: 응답 전 커밋 · 커밋 후 작업 (P9zn 다음, P9zo 앞에 진행) | [plan/P9zp-transaction-boundary.md](plan/P9zp-transaction-boundary.md) |
| P9zo. Sync Query | [plan/P9zo-sync-query.md](plan/P9zo-sync-query.md) |
| P9zq. User Defined Item 입력 안내 | [plan/P9zq-user-defined-item-guidance.md](plan/P9zq-user-defined-item-guidance.md) |
| P9zr. PLM_PROJECT_CODE 삭제 · PLM Project Code 이름 정리 | [plan/P9zr-remove-plm-project-code.md](plan/P9zr-remove-plm-project-code.md) |
| P9zs. Sync 대상 제한 해제 · 변경 이력 보호 | [plan/P9zs-sync-target-rules.md](plan/P9zs-sync-target-rules.md) |
| P9zt. SQL 입력 Tab 들여쓰기 · Sync 바인드 표 넘침 | [plan/P9zt-query-editor-tab-and-sync-panel.md](plan/P9zt-query-editor-tab-and-sync-panel.md) |
| P9zu. 정적 옵션 순서 · 고정 기본값 선택 | [plan/P9zu-static-option-order.md](plan/P9zu-static-option-order.md) |
| P9zv. S8 편집 내용 보존 · 미리보기 정확성 | [plan/P9zv-s8-edit-keep-and-preview.md](plan/P9zv-s8-edit-keep-and-preview.md) |
| P9zy. E2E 전용 schema (REG_E2E) | [plan/P9zy-e2e-schema.md](plan/P9zy-e2e-schema.md) |
| P9zw. S8 입력 정의 폼 구성 UI (시안 적용) | [plan/P9zw-s8-form-builder-ui.md](plan/P9zw-s8-form-builder-ui.md) |
| P9zx. S7·S8 발행 검토 · 안내 · 작업 재개 (시안 적용) | [plan/P9zx-s8-publish-review-and-resume.md](plan/P9zx-s8-publish-review-and-resume.md) |
| P9zz. System 페이지 팝업 진입 URL (embed) | [plan/P9zz-embed-registration.md](plan/P9zz-embed-registration.md) |
| P9zza. S4 행 안 선택 (시안 적용) | [plan/P9zza-s4-inline-selection.md](plan/P9zza-s4-inline-selection.md) |
| P9zzb. S1 남은 일 목록 (시안 적용) | [plan/P9zzb-s1-work-list.md](plan/P9zzb-s1-work-list.md) |
| P9zzc. S3 허브 시안 적용 | [plan/P9zzc-s3-hub-reference.md](plan/P9zzc-s3-hub-reference.md) |
| P9zzd. 담당자 값 View에 상태 열 · 빈 행 | [plan/P9zzd-owner-value-status.md](plan/P9zzd-owner-value-status.md) |
| P9zze. PM 화면 영어 전환 | [plan/P9zze-pm-english-ui.md](plan/P9zze-pm-english-ui.md) |
| P9zzf. 담당자용 값 목록 SQL 복사 | [plan/P9zzf-long-format-sql.md](plan/P9zzf-long-format-sql.md) |
| P9zzg. 외부 조회 API | [plan/P9zzg-external-read-api.md](plan/P9zzg-external-read-api.md) |
| P9zzh. 옵션 출처 API (Jira Project · Issue Type 목록) | [plan/P9zzh-option-api.md](plan/P9zzh-option-api.md) |
| P9zzi. Dropdown 다중 선택 | [plan/P9zzi-dropdown-multi.md](plan/P9zzi-dropdown-multi.md) |
| P9zzj. LOCAL PLM 값 선택 · 입력 예시 | [plan/P9zzj-local-optional-plm.md](plan/P9zzj-local-optional-plm.md) |
| P9zzk. 외부 조회 API: Project 목록 | [plan/P9zzk-ext-project-list.md](plan/P9zzk-ext-project-list.md) |
| P9zzl. 외부 조회 API: System 목록 | [plan/P9zzl-ext-system-list.md](plan/P9zzl-ext-system-list.md) |
| P9zzm. Project Code 중복 허용 (Project Code + NickName 유일) | [plan/P9zzm-project-code-not-unique.md](plan/P9zzm-project-code-not-unique.md) |
| P9zzn. 하위 경로 서빙 (`VITE_BASE_PATH`, 운영 `/registration`) | [plan/P9zzn-base-path.md](plan/P9zzn-base-path.md) |
| P9zzo. 외부 조회 API: Project에 등록된 System 목록 (`/ext/projects/systems`) | [plan/P9zzo-ext-project-systems.md](plan/P9zzo-ext-project-systems.md) |
| P9zzp. 담당자용 고정 키 `PROJECT_REVISION_ID` (View · 외부 조회 API) | [plan/P9zzp-project-revision-id.md](plan/P9zzp-project-revision-id.md) |
| P9zzq. 외부 조회 API `status=ALL` | [plan/P9zzq-ext-status-all.md](plan/P9zzq-ext-status-all.md) |
| P9zzr. Project Status를 담당자 View·외부 조회 API에 (`PROJECT_STATUS`, `projectStatus`) | [plan/P9zzr-project-status-everywhere.md](plan/P9zzr-project-status-everywhere.md) |
| P9zzs. 화면 구역 이름(Input Group)을 담당자 View·외부 조회 API에 (`INPUT_GROUP_NAME`, `groups`) | [plan/P9zzs-input-group-name-for-owners.md](plan/P9zzs-input-group-name-for-owners.md) |
| P9zzt. 같은 PLM Project Code를 여러 Project가 쓰기 · Project 제목은 Project Code | [plan/P9zzt-plm-code-shared.md](plan/P9zzt-plm-code-shared.md) |
| P9zzu. PRA Date 30일 뒤 Project 자동 종료 (`close-projects` 배치) | [plan/P9zzu-auto-close-projects.md](plan/P9zzu-auto-close-projects.md) |
| P9zzv. 외부 API 클라이언트별 토큰 · 호출 기록 · API Token 관리 화면 (S13) | [plan/P9zzv-ext-api-clients.md](plan/P9zzv-ext-api-clients.md) |
| P9zzw. 다른 시스템 API용 토큰 검증 View (`V_EXT_TOKEN_CHECK`) | [plan/P9zzw-ext-token-check-view.md](plan/P9zzw-ext-token-check-view.md) |
| P9zzx. 외부 조회 API 전용 인스턴스 (`EXT_ONLY`, 폐쇄망) · 호출 기록에 Host (`REQUEST_HOST`) | [plan/P9zzx-ext-only-instance.md](plan/P9zzx-ext-only-instance.md) |

## P10. 이관 준비 · 전체 회귀

**목표**: 회사 19c 환경으로 옮길 수 있는 상태를 만든다. Airflow 연동은 P11로 넘긴다.

**축소 완료(2026-12-11, 사용자 결정)**: 앱이 이 단계 전에 회사 운영 환경에 적용되어 실사용 중이므로, 아래 전체 회귀·응답 시간·이관 문서·스모크는 운영 적용으로 대신했다. 배치 작업 명세는 P11로 옮겼고, 남은 외부 연계는 [progress.md](progress.md) 열린 항목에 둔다. 기록: [progress/P10-migration-prep.md](progress/P10-migration-prep.md).

- 전체 E2E 회귀, 운영 규모 seed(예: Project 50 × System 30)로 화면 단위 조회 응답 시간 확인.
- 이관 문서: 환경 변수 목록(`INTERNAL_API_TOKEN`, `EXTERNAL_API_TOKEN` 포함), `V_` View 재정의 대상과 컬럼 대응표, 메일 adapter 교체 지점, auth adapter 교체 지점, 마이그레이션 적용 절차, `V013` 적용 뒤 기존 System의 `SYSTEM_GROUP`을 ADMIN이 DB에서 채우는 절차(앞뒤 공백 없이, 같은 그룹은 같은 표기로).
- 19c 스모크 테스트 체크리스트: 마이그레이션 적용, `/me`, System 정의·발행, Registration 생성·저장, Link 동기화, 배치 5종(`scripts/run-job.sh`나 curl로 회사 Backend의 `/internal/jobs/*`를 직접 호출), 담당자 View 조회.
- `README.md`의 미결 사항(iframe 높이, 외부 테이블 이름, ID 전달, 딥링크) 중 확정된 것을 반영한다.

---

## P11. 배치 연동 (Airflow)

**목표**: 회사 Airflow가 배치 작업 5종을 주기대로 실행한다. 회사 환경에 Backend·DB가 올라간 뒤 시작한다.

- 배치 작업 명세(회사 Airflow repo의 DAG가 따를 내용, P10에서 옮김): 작업 5종의 엔드포인트, 주기(`recompute-status` 00:10, `milestone-alarm` 08:00, `health-check` 매시간, `purge-history` 매일, `sync-retry` 5분마다, KST), 인증 헤더, 응답, 다시 실행해도 되는지, 겹쳐 실행하면 안 되는지.
- DAG는 **회사 Airflow repo**에 둔다. 이 repo에는 DAG 코드를 두지 않고, 위 배치 작업 명세만 유지한다. 명세 문서: [airflow-dag-spec.md](airflow-dag-spec.md), 계획: [plan/P11-airflow.md](plan/P11-airflow.md). 명세가 바뀌면 이 repo의 문서를 먼저 고친다.
- DAG 5종: 명세의 엔드포인트를 주기대로 호출한다. 업무 로직은 넣지 않는다([ADR-0004](adr/0004-airflow-calls-backend.md)).
- Airflow 설정: Backend 주소와 `INTERNAL_API_TOKEN`은 Connection·Variable에 저장한다. 재시도, 호출 타임아웃, `max_active_runs=1`(같은 작업이 겹치지 않게), 실패 알림을 둔다.

**완료 기준**: 로컬에는 Airflow가 없으므로 공통 완료 기준 대신 회사 환경에서 아래를 확인한다.
- DAG 5종을 수동 실행하면 성공하고, 응답과 결과(이벤트 이력 `DATE`, `NOTI_LOG`·메일 테이블, `HEALTH_LATEST`, 정리된 이력)가 명세와 맞다.
- 토큰이 틀리면 401로 실패하고 Airflow 실패 알림이 온다.
- 스케줄로 한 번씩 실제 실행된 기록이 남는다.

---

## P12. Backend 로그 파일 · 디버깅 로그

**목표**: 회사 Backend Pod의 PVC에 KST 날짜별 로그 파일을 남기고(지난 달은 월별 압축, 3개월 지나면 삭제), 요청 ID로 요청 하나를 따라갈 수 있게 로그를 보강한다. 계획: [plan/P12-logging.md](plan/P12-logging.md).

**완료 기준**: 공통 완료 기준(화면 변경이 없어 E2E는 `make e2e-smoke`)과 계획 파일의 완료 기준. 회사 환경에서 `/logs`에 날짜 파일이 생기는지 확인한다.

---

## 결정 필요

추천안을 적어 두었다. 표시한 단계를 시작하기 전에 정한다. 정한 항목은 **확정**으로 표시한다.

| # | 항목 | 추천안 | 다른 선택지 | 필요 시점 |
|---|---|---|---|---|
| D1 | 패키지·빌드 도구 | **확정(2026-09-29)** Backend `uv` + ruff, Frontend `npm` | pip/venv, pnpm (회사 사내 미러 지원 여부에 따라) | P0 |
| D2 | 마이그레이션 적용기 | **확정(2026-09-29)** Python 스크립트(python-oracledb, `/` 구분 PL/SQL 지원). 회사에서도 같은 스크립트 사용 | 컨테이너 안 sqlplus로 파일 실행 | P0 |
| D3 | 마이그레이션 불변 시점 | **확정(2026-09-29)** 회사 첫 적용 전까지는 V001~ 파일을 고쳐도 됨(로컬은 `db-reset`). 첫 적용 이후에는 추가만 | 처음부터 추가만 | P0 |
| D4 | dev-shell → 앱 사용자 ID 전달 | **확정(2026-09-29)** iframe src 쿼리 파라미터(`?userId=`)로 받아 메모리에 보관. 포털도 같은 방식으로 확정(2026-10-06, [ADR-0022](adr/0022-portal-integration-contract.md)) | `postMessage` | P0 |
| D5 | API 타입 공유 | **확정(2026-09-29)** FastAPI OpenAPI에서 `openapi-typescript`로 TS 타입 생성(`make gen-api`). `make lint`가 다시 생성한 결과와 커밋된 `schema.d.ts`가 다르면 실패한다 | 손으로 작성 | P1 |
| D6 | 전체 Health Check 진행률 저장 | **확정(2026-10-05)** DB 작업 테이블(`JOB_RUN`, erd.md 7) 추가 — uvicorn worker가 여러 개여도 `GET /jobs/{id}`가 동작. RUNNING이 있으면 그 `jobId`를 반환, 30분 지난 RUNNING은 FAILED 처리, 90일 보관 | 메모리 저장 + worker 1개 고정 | P8 |
| D7 | 테스트용 날짜 고정 | **확정(2026-09-30)** 로컬 전용 환경 변수로 켜는 `POST /internal/dev/clock`(운영 설정에서는 라우트 자체를 등록하지 않음) | 환경 변수 + 재시작 | P4 |
| D8 | 메일 발송 테이블 stub | **확정(2026-09-29, P0에서 stub 생성)** 메일 adapter 한 곳에서 INSERT하고, stub은 제목·본문·수신자·생성 시각만 둔 임시 테이블 | 실제 테이블 구조 확인 후 맞춤 | P7 |
| D9 | Backend DB 테스트 격리 | **확정(2026-09-29)** 같은 XE 컨테이너에 테스트 전용 스키마를 두고, 테스트마다 테이블 비우기 | 테스트마다 트랜잭션 롤백(서비스가 commit하므로 연결 주입 필요) | P0 |
| D10 | E2E 도구 | **확정(2026-09-29)** Playwright(dev-shell iframe 안을 조작) | Cypress | P0 |
