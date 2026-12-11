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
| [P9zzq 외부 API status=ALL](plan/P9zzq-ext-status-all.md) | 진행 중 | 2026-12-11 | |
| [P9zzr Project Status를 View·외부 API에](plan/P9zzr-project-status-everywhere.md) | 진행 중 | 2026-12-11 | |
| P10 이관 준비 | 대기 | | |
| P11 배치 연동 (Airflow) | 대기 | | |

## 열린 항목

P10(이관 준비) 이전에 정리해 둔 것이다. 각 항목의 출처는 괄호 안의 기록이다.

**P10 이관 문서에 넣을 것**
- `R_V_ERP_MILESTONE`을 회사 실제 테이블 위에 다시 정의한다(`R_V_ERP_PROJECT`, `R_V_HR_USER`는 연계 완료) ([notes.md](progress/notes.md) 「DB 객체 `R_` 접두어」).
- `VITE_PORTAL_ORIGIN`, `MAIL_LINK_BASE` 값 ([notes.md](progress/notes.md) 「포털 연동 확정」).
- 회사 DB `V023` 적용([P9zr](plan/P9zr-remove-plm-project-code.md) → 이관):
  - 적용 전에 `SELECT QUERY_ID, PURPOSE FROM R_ADMIN_QUERY WHERE UPPER(SQL_TEXT) LIKE '%PLM_PROJECT_CODE%'`로 저장된 SQL을 점검하고, 행이 나오면 그 SQL을 고친다(Sync Query도 함께 찾아진다). 그대로 두면 실행할 때 `ORA-00904`가 난다.
  - 배포 순서는 백엔드·프론트 → `V023`이다(`V019`, `V022`와 반대). 구버전 백엔드는 이 컬럼을 조회하므로 `V023`을 먼저 적용하면 Project 조회 전체가 실패한다. 프론트는 백엔드와 함께 배포하고, 열려 있던 화면은 새로고침해야 한다.
  - 회사 `R_V_ERP_PROJECT`에서 컬럼이 이미 빠졌다면 현재 배포본의 전사 조회(전사 검색, ERP Project 허브, 수정, 재동기화)가 `ORA-00904`로 실패한다. 먼저 확인하고, 실패하면 이 단계를 우선 배포한다.
  - 사용자에게 공지한다: 'PLM Project Code'가 이제 PLM-0012 같은 값을 보여 주고, 예전 PPC-0012 값은 없어진다.
  - `docs/db-guide.html`의 옛 컬럼·화면 이름은 사용자가 고친다(에이전트 접근 막힘).
- 회사 DB `V024` 적용([P9zs](progress/P9zs-sync-target-rules.md)): Sync Query 변경 이력 보호 트리거 2개라 `CREATE TRIGGER` 권한이 필요하다. 이 단계의 백엔드(앱 스키마·`R_` 테이블에도 쓸 수 있음)와 함께 배포한다.
- 회사 DB `V025` 적용([P9zw](progress/P9zw-s8-form-builder-ui.md)): S8 속성 라벨·옵션 출처 이름만 바꾸는 `UPDATE`라 배포 순서와 상관없다. 적용 전에는 S8에 옛 라벨("정적 목록/쿼리", "옵션 쿼리" 등)이 보인다.
- 회사 DB `V026` 적용([P9zzd](plan/P9zzd-owner-value-status.md)): `R_V_REG_VALUE` 재생성(끝에 `STATUS`, `MISSING_CNT`, 값이 없는 Registration은 빈 행 1개)이라 배포 순서와 상관없고 권한은 유지된다.
  - 적용 전에 `SELECT QUERY_ID, PURPOSE FROM R_ADMIN_QUERY WHERE UPPER(SQL_TEXT) LIKE '%V_REG_VALUE%'`로 저장된 SQL을 점검한다.
  - 담당자에게 공지한다: 열 개수에 기대는 SQL(`INSERT INTO … SELECT *`)은 열 이름을 적고, 빈 행 때문에 `COUNT(*)`·`GROUP BY INPUT_KEY`·`VALUE_TEXT IS NULL`·행 단위 동기화 결과가 달라질 수 있다. 상태 변경을 따라가려면 `V_REG_SUMMARY.UPDATED_AT`을 쓴다.
- 실제 Jira 연결 확인(`jira_project_admin` 플러그인, `JIRA_BASE_URL`, `at.sec` PAT)은 회사 환경에서 한다 ([P5](progress/P5-registration-extensions.md)).
- 회사 DB `V027` 적용([P9zzh](plan/P9zzh-option-api.md)): 옵션 출처 코드 `API`와 S8 속성 정의 행만 넣는다. **코드를 먼저 배포한 뒤** 적용한다. API 출처 Input을 발행한 뒤에는 코드 롤백을 하지 않고 Jira 연결 설정을 빼는 것으로 되돌린다(발행 전 코드 롤백이면 `V027`의 `R_CODE` 행도 지운다).
- 회사 DB `V028` 적용([P9zzi](plan/P9zzi-dropdown-multi.md)): Dropdown `multi_yn` 속성 행과 Dropdown `default_value`의 여러 값 허용. **코드를 먼저 배포한 뒤** 적용한다. 적용 전에 고정 기본값이 2개 이상인 단일 Dropdown·Button을 조회해(0행이어야 한다) 있으면 담당 ADMIN에게 알린다(다음 Draft 저장이 막힌다).
  - `SELECT s.SYSTEM_CODE, i.INPUT_KEY, a.SYS_VERSION_ID, COUNT(*) FROM R_SYS_INPUT_ATTR a JOIN R_SYS_INPUT i ON i.INPUT_ID = a.INPUT_ID JOIN R_SYS_SYSTEM s ON s.SYSTEM_ID = i.SYSTEM_ID WHERE a.ATTR_KEY = 'default_value' AND NOT EXISTS (SELECT 1 FROM R_SYS_INPUT_ATTR m WHERE m.SYS_VERSION_ID = a.SYS_VERSION_ID AND m.INPUT_ID = a.INPUT_ID AND m.ATTR_KEY = 'multi_yn' AND m.ATTR_VALUE = 'Y') GROUP BY s.SYSTEM_CODE, i.INPUT_KEY, a.SYS_VERSION_ID HAVING COUNT(*) > 1`
- 회사 DB `V029` 적용([P9zzm](plan/P9zzm-project-code-not-unique.md)): Project Code 유일 제약을 지우고 (Project Code, NickName) 유일 인덱스를 만들며 담당자 View 두 개 끝에 열을 붙인다. **`V029`를 먼저 적용하고 코드를 배포한다**(반대면 그 사이 같은 코드 저장이 500). 적용 전에 제약 이름이 `R_UK_PROJECT_CODE`인지 확인하고, `db/company/005_project_code_name_duplicates.sql`로 대소문자·앞뒤 공백만 다른 (Project Code, NickName) 조합이 없는지 본다(행이 나오면 NickName을 고친 뒤 적용). 같은 코드의 Project가 생긴 뒤에는 옛 제약으로 되돌릴 수 없다.
  - 적용 전에 `SELECT QUERY_ID, PURPOSE FROM R_ADMIN_QUERY WHERE UPPER(SQL_TEXT) LIKE '%V_REG_%'`로 `SELECT *`에 기대는 저장 SQL을 점검하고, 담당자에게 View 열 추가와 PROJECT_ID로 Project를 구분하라는 것, 이전에 복사한 Pivot SQL은 같은 코드의 Project 값이 섞이므로 S8에서 다시 복사하라는 것을 공지한다.
  - System 페이지 팝업과 외부 조회 단건을 부르는 쪽에 `projectId`·`plmCode`(또는 `projectName`)를 보내도록 안내한다. 같은 코드의 Project가 생기면 코드만 보내는 호출은 409가 된다.
- 회사 DB `V030` 적용([P9zzp](plan/P9zzp-project-revision-id.md)): 담당자 View 두 개 끝에 `PROJECT_REVISION_ID`, 새 View `R_V_REG_PROJECT_REVISION`. **`V030`을 먼저 적용하고 백엔드를 배포한다**(새 백엔드는 새 열을 읽는다). 담당자 권한 부여와 공지는 하지 않는다(사용자 결정, 2026-12-10).
- 회사 DB `V031` 적용([P9zzr](plan/P9zzr-project-status-everywhere.md)): 담당자 View 세 개 끝에 `PROJECT_STATUS`. **`V030` 다음에 `V031`을 적용하고 백엔드를 배포한다**(새 백엔드는 `R_V_REG_SUMMARY.PROJECT_STATUS`를 읽는다).
- 회사 `PRODUCT_TYPE`에서 `PRODUCT_TYPE_CODE`가 유일한지 확인한다. 중복이면 외부 조회 Project 목록(`/ext/projects`)에 같은 Project가 여러 번 나온다(LEFT JOIN) ([P9zzk](progress/P9zzk-ext-project-list.md)).
- Jira 옵션 API 연결 환경 변수(`JIRA_INSTANCES`와 키마다 `_URL`·`_NAME`·`_TOKEN`, Jira 5개)를 설정하고, 회사 환경에서 401·타임아웃 응답과 실제 목록을 확인한다 ([P9zzh](plan/P9zzh-option-api.md)).

**외부 전달**
- 포털 팀에 [ADR-0022](adr/0022-portal-integration-contract.md)의 "포털이 지킬 것"을 전달한다(특히 `userId` 덮어쓰기) ([notes.md](progress/notes.md) 「포털 연동 확정」).

**확인하지 못한 것**
- P9e에서 사용자 피드백 4가지를 고쳤지만 실제 사용자가 풀렸다고 보는지는 아직 모른다. 같은 사용자에게 다시 보여 주고 막히는 곳을 확인한다 ([P9e](progress/P9e-ux-clarity.md)).
- E2E가 한 번씩 실패하고 원인을 조사하지 않았다: P3 "a team's alias …", P4 "a regex mismatch and a value over 4000 bytes …"(P9l 전체 실행에서 실패, 단독 재실행은 통과. 2026-11-12 단독 10회 반복에서는 재현되지 않았다). 다시 나오면 해당 대기 조건을 본다. P0 "an ADMIN sees the ADMIN menu"는 원인을 확인·수정했다([notes.md](progress/notes.md) 「P0 ADMIN 메뉴 E2E flake」). P8 상태 체크 탭 대기는 [P9zi](progress/P9zi-s8-form-editor-layout.md)에서 원인을 확인·수정하고 3회 연속 통과했다. P9zx 전체 실행(2026-11-14)에서 S4 세 건(p9e "S4: the page says how it works …", p9f "S4: a new Revision already holds the Default System …", p9f "S4 → S5: a deactivated one asks before 해제 …")이 5초 대기 초과로 실패했고 두 파일 단독 재실행은 통과했다(trace 없음, 메모리 부족 중 실행). 그 전 구역 카드 확인 실행(p9zm·p9zg·p9zq)에서 p9zg "Input Groups made in S8 show as zones …"도 한 번 실패 후 5회 연속 통과했다(출력 없음).
- Vitest가 전체 실행(`verify.py full`)에서 한 번씩 `waitFor`·문구 대기 시간 초과로 실패하고, 그 파일만 다시 돌리면 통과한다(원인 미조사): `InputsTab.test.tsx` "leads from a problem in the review to the Input's settings (P9zx)"([P9zzh](progress/P9zzh-option-api.md) 완료 때, 단독 3회 50 passed), `SystemEditPage.test.tsx` "after the first publish, shows the published form from the versions tab (P9zx)"([P9zzi](progress/P9zzi-dropdown-multi.md) 완료 때, 그 파일이 전체 실행에서 60초 걸림. 단독 3회 14 passed). 둘 다 S8 발행 흐름이다. 다시 나오면 그 테스트의 대기 조건과 시간 제한을 본다.
- Vitest 전체 실행에서 `HealthTab` "shows the binds of this System's check query"가 한 번씩 실패한다(P9ze·P9zf에서 각 1회, 단독 재실행은 통과). 원인은 조사하지 않았다 ([P9zf](progress/P9zf-s6-filters.md)).

**보완이 필요한 오류**
- `/internal/jobs/*`의 토큰 검사(`app/api/jobs.py` `require_token`)는 `Authorization`에 ASCII가 아닌 문자가 있으면 `hmac.compare_digest`가 `TypeError`를 내 401 대신 500이다(우회는 없음). P9zzg 독립 검토에서 확인했고, 외부 조회 API는 바이트로 비교하도록 고쳤다 ([P9zzg](progress/P9zzg-external-read-api.md)).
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
