# 진행 기록

[implementation-plan.md](implementation-plan.md)의 단계별 진행 상황이다. 계획은 그 문서에, **실제로 된 일**은 단계별 파일에 적는다. 작업 전에는 이 파일(현황 표와 열린 항목)만 읽고, 단계 기록은 필요할 때 연다.

- 단계 등록 기준과 작은 변경 기록 방법은 [루트 CLAUDE.md](../CLAUDE.md) → Rules everywhere를 따른다. 다른 세션은 `진행 중` 행에서 이어간다.
- 단계를 마치면(완료 기준 통과 + 사용자 확인) 아래 표의 상태를 `완료`로 바꾸고, 완료 커밋에 `pN-done` 태그를 단다(로컬 태그, push 하지 않음).
- 단계 기록은 [progress/](progress/)에 한 단계당 한 파일(`PN-<이름>.md`)로 둔다. 단계마다 **문서와 달라진 점**(문서는 이미 고쳤고 여기에는 요약만), **남은 일**(다음 단계로 넘긴 것), **다음 단계 전에 정할 것**을 남긴다.
- 단계에 속하지 않는 날짜별 작업과 작은 변경(R_ 접두어, 포털 연동 확정, DB snapshot, Python 3.10 전환 등)은 [progress/notes.md](progress/notes.md).
- 단계 기록에서 "남은 일"을 모두 읽을 필요는 없다. 아직 안 끝난 것만 아래 **열린 항목**에 모은다. 항목을 끝내면 여기서 지운다.

## 현황

| 단계 | 상태 | 완료일 | 태그 |
|---|---|---|---|
| P0 환경 | 완료 | 2026-09-29 | `p0-done` |
| P1 기반 | 완료 | 2026-09-30 | `p1-done` |
| P2 System 정의 | 완료 | 2026-09-30 | `p2-done` |
| P3 Project | 완료 | 2026-09-30 | `p3-done` |
| P4 Registration 기본 | 완료 | 2026-09-30 | `p4-done` |
| P4a 화면 시안 정렬 | 완료 | 2026-09-30 | `p4a-done` |
| P4b 입력 정의 구조 정리 | 완료 | 2026-10-01 | `p4b-done` |
| P5 Registration 확장 | 완료 | 2026-10-01 | `p5-done` |
| P6 선후행 · Link | 완료 | 2026-10-02 | `p6-done` |
| P7 기본 System · 추천 · 알람 | 완료 | 2026-10-02 | `p7-done` |
| P8 Health Check | 완료 | 2026-10-05 | `p8-done` |
| P9 일괄 적용 · 비교 · View | 완료 | 2026-10-06 | `p9-done` |
| P9a System Group | 완료 | 2026-10-13 | `p9a-done` |
| P9b 허브 화면 정리 | 완료 | 2026-10-13 | `p9b-done` |
| P9c System 편집 정리 | 완료 | 2026-10-13 | `p9c-done` |
| P9d 디자인 적용 | 완료 | 2026-10-13 | `p9d-done` |
| P9e UX 직관성 개선 | 완료 | 2026-10-15 | `p9e-done` |
| P9f 자동 등록 연결 · 비활성 입력 차단 | 완료 | 2026-10-16 | `p9f-done` |
| P9g ADMIN 개인 단위 판정 | 완료 | 2026-10-16 | `p9g-done` |
| P9h S7·S8 반응형 정리 | 완료 | 2026-10-16 | `p9h-done` |
| P9i S4 820px 정리 | 완료 | 2026-10-16 | `p9i-done` |
| P9j 상태 체크 테스트 실행 개선 | 완료 | 2026-10-16 | `p9j-done` |
| P9k 상태 체크 예제 컬럼 자리 표시 | 완료 | 2026-10-19 | `p9k-done` |
| P9l BOI 코드 → PLM Project Code | 완료 | 2026-10-19 | `p9l-done` |
| P9m Project 추가 폼 PLM 기준 | 완료 | 2026-10-19 | `p9m-done` |
| P9n Revision MTO → Project PRA Date | 완료 | 2026-10-19 | `p9n-done` |
| [P9o Input 쿼리 편집기 바인드 표](plan/P9o-input-query-binds.md) | 완료 | 2026-10-20 | `p9o-done` |
| [P9p System 입력 완료 알림 메일](plan/P9p-ready-mail.md) | 완료 | 2026-10-20 | `p9p-done` |
| [P9q PR 선행 → P 후행 등록 안내](plan/P9q-pr-predecessor-of-p.md) | 완료 | 2026-10-21 | `p9q-done` |
| [P9r 메일 수신자 묶음 · 허용 도메인](plan/P9r-mail-recipients.md) | 완료 | 2026-10-21 | `p9r-done` |
| [P9s Project 추가 바로가기 URL](plan/P9s-project-new-deeplink.md) | 완료 | 2026-10-22 | `p9s-done` |
| [P9t S3 허브 정리](plan/P9t-s3-hub-cleanup.md) | 완료 | 2026-10-22 | `p9t-done` |
| [P9u S4 선행 System 모달](plan/P9u-s4-predecessor-dialog.md) | 완료 | 2026-10-22 | `p9u-done` |
| [P9v 선행 누락 추천 확장](plan/P9v-missing-predecessor.md) | 완료 | 2026-10-22 | `p9v-done` |
| [P9w 추가 필요 정의 통일 · S1 알림 배너](plan/P9w-add-needed-alerts.md) | 완료 | 2026-10-22 | `p9w-done` |
| [P9x S3 남은 일 패널](plan/P9x-hub-remaining-work.md) | 완료 | 2026-10-23 | `p9x-done` |
| [P9y 삭제 확인 Registration 수](plan/P9y-delete-confirm-count.md) | 완료 | 2026-10-23 | `p9y-done` |
| [P9z S1 칩 추가 필요 기준](plan/P9z-s1-add-needed-chips.md) | 완료 | 2026-10-23 | `p9z-done` |
| [P9za 태그 줄바꿈 막기](plan/P9za-tag-nowrap.md) | 완료 | 2026-10-23 | `p9za-done` |
| [P9zb 남은 일 패널 구분](plan/P9zb-remaining-work-sections.md) | 완료 | 2026-10-23 | `p9zb-done` |
| [P9zc S5 불러오기·비교 문구](plan/P9zc-s5-copy-compare-labels.md) | 완료 | 2026-10-23 | `p9zc-done` |
| [P9zd S1 필터 범위 정리](plan/P9zd-s1-filter-scope.md) | 완료 | 2026-10-26 | `p9zd-done` |
| [P9ze S1 배치 되돌리기](plan/P9ze-s1-layout-back.md) | 완료 | 2026-10-26 | `p9ze-done` |
| [P9zf S6 필터 정리](plan/P9zf-s6-filters.md) | 완료 | 2026-10-26 | `p9zf-done` |
| [P9zg Input Group](plan/P9zg-input-group.md) | 완료 | 2026-10-28 | `p9zg-done` |
| [P9zh PLM Name 바로가기 URL](plan/P9zh-project-new-plm-name-link.md) | 완료 | 2026-10-28 | `p9zh-done` |
| [P9zi S8 입력 정의 배치 전환](plan/P9zi-s8-form-editor-layout.md) | 완료 | 2026-10-28 | `p9zi-done` |
| [P9zj S8 추가 · 이동 · 삭제](plan/P9zj-s8-add-move-delete.md) | 완료 | 2026-10-28 | `p9zj-done` |
| [P9zl S8 편집 패널 스크롤 · 추가 카드](plan/P9zl-s8-scroll-and-add-cards.md) | 완료 | 2026-10-28 | `p9zl-done` |
| [P9zm 입력 폼 시트](plan/P9zm-input-form-sheet.md) | 완료 | 2026-10-29 | `p9zm-done` |
| [P9zk S8 설정 패널](plan/P9zk-s8-settings-and-review.md) | 완료 | 2026-10-29 | `p9zk-done` |
| [P9zn 화면 용어: 추가 · 등록 완료](plan/P9zn-add-and-registered-wording.md) | 완료 | 2026-11-03 | `p9zn-done` |
| [P9zp 트랜잭션 경계](plan/P9zp-transaction-boundary.md) | 완료 | 2026-11-05 | `p9zp-done` |
| [P9zo Sync Query](plan/P9zo-sync-query.md) | 완료 | 2026-11-05 | `p9zo-done` |
| [P9zq User Defined Item 입력 안내](plan/P9zq-user-defined-item-guidance.md) | 완료 | 2026-11-05 | `p9zq-done` |
| [P9zr PLM_PROJECT_CODE 삭제 · PLM Project Code 이름 정리](plan/P9zr-remove-plm-project-code.md) | 완료 | 2026-11-06 | `p9zr-done` |
| [P9zs Sync 대상 제한 해제 · 변경 이력 보호](plan/P9zs-sync-target-rules.md) | 완료 | 2026-11-08 | `p9zs-done` |
| [P9zt SQL 입력 Tab 들여쓰기 · Sync 바인드 표 넘침](plan/P9zt-query-editor-tab-and-sync-panel.md) | 완료 | 2026-11-08 | `p9zt-done` |
| [P9zu 정적 옵션 순서 · 고정 기본값 선택](plan/P9zu-static-option-order.md) | 완료 | 2026-11-11 | `p9zu-done` |
| [P9zv S8 편집 내용 보존 · 미리보기 정확성](plan/P9zv-s8-edit-keep-and-preview.md) | 완료 | 2026-11-11 | `p9zv-done` |
| [P9zy E2E 전용 schema (REG_E2E)](plan/P9zy-e2e-schema.md) | 완료 | 2026-11-12 | `p9zy-done` |
| [P9zw S8 입력 정의 폼 구성 UI](plan/P9zw-s8-form-builder-ui.md) | 완료 | 2026-11-12 | `p9zw-done` |
| [P9zx S7·S8 발행 검토 · 안내 · 작업 재개](plan/P9zx-s8-publish-review-and-resume.md) | 완료 | 2026-11-14 | `p9zx-done` |
| [P9zz System 페이지 팝업 진입 URL](plan/P9zz-embed-registration.md) | 완료 | 2026-11-16 | `p9zz-done` |
| [P9zza S4 행 안 선택](plan/P9zza-s4-inline-selection.md) | 완료 | 2026-11-26 | `p9zza-done` |
| [P9zzb S1 남은 일 목록](plan/P9zzb-s1-work-list.md) | 완료 | 2026-11-26 | `p9zzb-done` |
| [P9zzc S3 허브 시안 적용](plan/P9zzc-s3-hub-reference.md) | 완료 | 2026-11-27 | `p9zzc-done` |
| [P9zzd 담당자 값 View에 상태 열 · 빈 행](plan/P9zzd-owner-value-status.md) | 완료 | 2026-11-27 | `p9zzd-done` |
| [P9zze PM 화면 영어 전환](plan/P9zze-pm-english-ui.md) | 완료 | 2026-12-01 | `p9zze-done` |
| [P9zzf 담당자용 값 목록 SQL 복사](plan/P9zzf-long-format-sql.md) | 완료 | 2026-12-01 | `p9zzf-done` |
| [P9zzg 외부 조회 API](plan/P9zzg-external-read-api.md) | 완료 | 2026-12-02 | `p9zzg-done` |
| [P9zzh 옵션 출처 API](plan/P9zzh-option-api.md) | 완료 | 2026-12-04 | `p9zzh-done` |
| [P9zzi Dropdown 다중 선택](plan/P9zzi-dropdown-multi.md) | 완료 | 2026-12-04 | `p9zzi-done` |
| [P9zzj LOCAL PLM 값 선택 · 입력 예시](plan/P9zzj-local-optional-plm.md) | 완료 | 2026-12-07 | `p9zzj-done` |
| [P9zzk 외부 조회 API: Project 목록](plan/P9zzk-ext-project-list.md) | 완료 | 2026-12-07 | `p9zzk-done` |
| [P9zzl 외부 조회 API: System 목록](plan/P9zzl-ext-system-list.md) | 완료 | 2026-12-07 | `p9zzl-done` |
| [P9zzm Project Code 중복 허용](plan/P9zzm-project-code-not-unique.md) | 완료 | 2026-12-08 | `p9zzm-done` |
| [P9zzn 하위 경로 서빙](plan/P9zzn-base-path.md) | 완료 | 2026-12-09 | `p9zzn-done` |
| [P9zzo 외부 API: Project의 System 목록](plan/P9zzo-ext-project-systems.md) | 완료 | 2026-12-09 | `p9zzo-done` |
| [P9zzp 담당자용 PROJECT_REVISION_ID](plan/P9zzp-project-revision-id.md) | 완료 | 2026-12-10 | `p9zzp-done` |
| [P9zzq 외부 API status=ALL](plan/P9zzq-ext-status-all.md) | 완료 | 2026-12-14 | `p9zzq-done` |
| [P9zzr Project Status를 View·외부 API에](plan/P9zzr-project-status-everywhere.md) | 완료 | 2026-12-14 | `p9zzr-done` |
| [P9zzs 구역 이름을 View·외부 API에](plan/P9zzs-input-group-name-for-owners.md) ([기록](progress/P9zzs-input-group-name-for-owners.md)) | 완료 | 2026-12-15 | `p9zzs-done` |
| [P9zzt PLM 코드 공유 · Project Code 제목](plan/P9zzt-plm-code-shared.md) ([기록](progress/P9zzt-plm-code-shared.md)) | 완료 | 2026-12-17 | `p9zzt-done` |
| [P9zzu Project 자동 종료 배치](plan/P9zzu-auto-close-projects.md) ([기록](progress/P9zzu-auto-close-projects.md)) | 완료 | 2026-12-21 | `p9zzu-done` |
| [P9zzv 외부 API 클라이언트별 토큰](plan/P9zzv-ext-api-clients.md) ([기록](progress/P9zzv-ext-api-clients.md)) | 완료 | 2026-12-24 | `p9zzv-done` |
| [P9zzw 다른 시스템용 토큰 검증 View](plan/P9zzw-ext-token-check-view.md) ([기록](progress/P9zzw-ext-token-check-view.md)) | 완료 | 2026-12-24 | `p9zzw-done` |
| [P9zzx 외부 API 전용 인스턴스 · 호출 Host](plan/P9zzx-ext-only-instance.md) ([기록](progress/P9zzx-ext-only-instance.md)) | 완료 | 2026-12-24 | `p9zzx-done` |
| [P10 이관 준비 (축소)](progress/P10-migration-prep.md) | 완료 | 2026-12-11 | `p10-done` |
| [P11 배치 연동 (Airflow)](plan/P11-airflow.md) | 진행 중 | | |
| [P12 로그 파일 · 디버깅 로그](plan/P12-logging.md) | 진행 중 | | |

## 열린 항목

P10(이관 준비) 이전에 정리해 둔 것이다. 각 항목의 출처는 괄호 안의 기록이다. 회사 운영 환경 적용(마이그레이션 `V031`까지, Jira, 포털, 메일)은 끝났다([notes.md](progress/notes.md) 「회사 운영 환경 적용 확인」).

**회사 환경에서 남은 것**
- `R_V_ERP_MILESTONE`을 회사 실제 테이블 위에 다시 정의한다. 회사 테이블 정보를 받지 못해 대기 중이다. 그 전에는 Milestone 알람, Revision 후보, Milestone 표시가 비어 있다 ([README.md](README.md) → 미결 사항).
- Label 목록 ADMIN Query가 아직 가정 테이블 `R_EXT_LABEL`을 읽는다 ([README.md](README.md) → 미결 사항).
- `PRODUCT_TYPE`은 대체 테이블이라 전사 Project와 동기화되지 않는다. 전사 Project 값으로 만드는 View로 바꿀지 나중에 정한다(사용자 결정, 2026-12-11). 대체 테이블은 PK라 `/ext/projects` 중복 행 걱정은 없다 ([P9zzk](progress/P9zzk-ext-project-list.md)).
- 회사 DB에 `db/company/006_admin_view.sql`을 적용한 뒤 백엔드를 배포한다(ADMIN 목록 View `R_V_ADMIN`). 적용 전에 회사 role 테이블에 사용 여부 열이 있으면 조건에 넣을지 확인한다(독립 검토) ([notes.md](progress/notes.md) 「ADMIN 목록을 View `R_V_ADMIN`으로」).
- 다른 사이트의 Backend가 공용 backend 주소로 화면용 API(`/api/v1/overview`)를 `X-User-Id`로 직접 부른다. 그 사이트를 외부 조회 API로 옮긴 뒤 `at-ing`에서 화면용 API를 막는다(요청 보류, [company-handoff.md](company-handoff.md#6-공용-backend-https-ingress에서-화면용-api-막기--2026-12-24-요청-보류) G0~G3). front 주소로 부르는 길은 포털 서명 토큰 전까지 남는다.
- 배치 작업 명세와 Airflow 연동은 P11에서 한다(P10에서 옮김, 사용자 결정 2026-12-11). 명세: [airflow-dag-spec.md](airflow-dag-spec.md), 기록: [progress/P11-airflow.md](progress/P11-airflow.md).

**확인하지 못한 것**
- P9e에서 사용자 피드백 4가지를 고쳤지만 실제 사용자가 풀렸다고 보는지는 아직 모른다. 같은 사용자에게 다시 보여 주고 막히는 곳을 확인한다 ([P9e](progress/P9e-ux-clarity.md)).
- E2E가 한 번씩 실패하고 원인을 조사하지 않았다: P3 "a team's alias …", P4 "a regex mismatch and a value over 4000 bytes …"(P9l 전체 실행에서 실패, 단독 재실행은 통과. 2026-11-12 단독 10회 반복에서는 재현되지 않았다). 다시 나오면 해당 대기 조건을 본다. P0 "an ADMIN sees the ADMIN menu"는 원인을 확인·수정했다([notes.md](progress/notes.md) 「P0 ADMIN 메뉴 E2E flake」). P8 상태 체크 탭 대기는 [P9zi](progress/P9zi-s8-form-editor-layout.md)에서 원인을 확인·수정하고 3회 연속 통과했다. P9zx 전체 실행(2026-11-14)에서 S4 세 건(p9e "S4: the page says how it works …", p9f "S4: a new Revision already holds the Default System …", p9f "S4 → S5: a deactivated one asks before 해제 …")이 5초 대기 초과로 실패했고 두 파일 단독 재실행은 통과했다(trace 없음, 메모리 부족 중 실행). 그 전 구역 카드 확인 실행(p9zm·p9zg·p9zq)에서 p9zg "Input Groups made in S8 show as zones …"도 한 번 실패 후 5회 연속 통과했다(출력 없음). P9zzv 전체 실행(2026-12-23)에서 다시 실패했다(Environment [위로] 뒤 `zones(tree)` 순서가 5초 안에 바뀌지 않음, `e2e/p9zg/input-group.spec.ts:128`). 단독 3회는 통과. 두 번째 재발이라 다음에는 [위로] 클릭 뒤 대기 조건부터 본다.
- P9zzx 전체 E2E(2026-12-24)에서 S8 두 건이 한 번 실패했고 단독 3회 연속 통과했다: p9zl "S8 scrolls each editor region …"(`scroll-and-add-cards.spec.ts:60` `toHaveValue`), p9zq "Item guidance set in S8 …"(`item-guidance.spec.ts:84` `toBeVisible`). 원인은 조사하지 않았다. 다시 나오면 그 줄의 대기 조건을 본다 ([P9zzx](progress/P9zzx-ext-only-instance.md)).
- Vitest가 전체 실행(`verify.py full`)에서 한 번씩 `waitFor`·문구 대기 시간 초과로 실패하고, 그 파일만 다시 돌리면 통과한다(원인 미조사): `InputsTab.test.tsx` "leads from a problem in the review to the Input's settings (P9zx)"([P9zzh](progress/P9zzh-option-api.md) 완료 때, 단독 3회 50 passed), `SystemEditPage.test.tsx` "after the first publish, shows the published form from the versions tab (P9zx)"([P9zzi](progress/P9zzi-dropdown-multi.md) 완료 때, 그 파일이 전체 실행에서 60초 걸림. 단독 3회 14 passed). 둘 다 S8 발행 흐름이다. 다시 나오면 그 테스트의 대기 조건과 시간 제한을 본다.
- Vitest 전체 실행에서 `HealthTab` "shows the binds of this System's check query"가 한 번씩 실패한다(P9ze·P9zf에서 각 1회, 단독 재실행은 통과). 원인은 조사하지 않았다 ([P9zf](progress/P9zf-s6-filters.md)).

**보완이 필요한 오류**
- 요청 모델이 글자 수로만 제한하고 DB 컬럼은 바이트인 곳이 더 있다(2026-11-16 Revision·Input 이름 수정 중 확인, 재현은 안 함): Input `description`(4000자 / `VARCHAR2(4000)`), Section `name`(200자 / 200), Project `name`·`code` 등(`models/projects.py`). 한글이 많으면 ORA-12899로 500일 수 있다.
- S8 상태 체크 탭에서 저장하지 않은 SQL·사용 여부는 탭을 옮기면 경고 없이 사라진다(P9zv 이전과 같음). 미저장 판정이 없어 탭 점·이탈 경고 대상이 아니고, 최근 결과를 다시 불러오려고 숨길 때 내린다. 보존하려면 미저장 판정과 점을 넣고, 내용은 남기되 최근 결과는 다시 불러오게 해야 한다(사용자 결정 2026-11-11: 열린 항목으로 남김) ([P9zv](progress/P9zv-s8-edit-keep-and-preview.md)).

**Sync Query에서 미룬 것** ([P9zo](progress/P9zo-sync-query.md), 사용자 결정 2026-11-04)
- 비활성화, 지원 종료(DONE), Registration 삭제를 Sync 이벤트로 넣을지.
- Sync Query를 처음 켤 때 이미 등록 완료인 건을 한꺼번에 반영하는 기능.
- (Item 삭제·이름 변경은 2026-11-05 설계 수정에서 전체 교체 작성법으로 다루기로 해 여기서 뺐다, [spec.md](spec.md#sync-query).)

**알려진 한계 (설계상 남겨 둠)**
- Link 동기화로 바뀐 값을 `:in_*`로 참조하는 기본값 쿼리는 다시 채우지 않는다 ([P6](progress/P6-link-prefill.md), [P9](progress/P9-bulk-apply.md)).
- 연결 원본의 Button 다중 여부가 선행의 새 버전에서 바뀌어도 기존 연결을 다시 검사하지 않는다 ([P6](progress/P6-link-prefill.md)).
- 값 비교의 Link 칸은 "연결"만 표시한다(원본 System 이름은 응답에 없음) ([P9](progress/P9-bulk-apply.md)).

**다음 단계 전에 정할 것**: 없음(D1~D10 모두 확정).
