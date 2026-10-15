# P9. 버전 일괄 적용 · System 기준 화면 · 담당자 View

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 332 · DB 통합 418 · Frontend 347), `make e2e`(P0~P8 48 + P9 4 = 52)가 통과했다.

**문서와 달라진 점** (사용자 결정, spec·erd·api·screens·architecture·implementation-plan에 반영)
- RETIRED 검사 시점은 일괄 적용, Registration 삭제(Project·Revision 삭제 포함), 새 버전 발행 직후다. 최신 발행 버전은 0건이어도 RETIRED가 되지 않는다.
- S7 등록 수의 "진행"은 INCOMPLETE + IN_PROGRESS다(System 응답 `registrations: { ongoing, total }`, S8 헤더에도 등록 수).
- S5 [다른 등록과 비교]는 S12 값 비교 탭을 그 등록 1건(기준)으로 연다. 1건이면 "비교할 등록을 추가하세요"와 [+ 비교 대상].
- `V_REG_VALUE`의 `IN_VERSION_YN='N'` 행의 LABEL·SECTION_NAME은 그 Input이 있는 가장 최근 버전의 것이다. `V_REG_SUMMARY.UPDATED_AT`은 값 이력과 이벤트 이력의 가장 늦은 시각이다.
- 일괄 적용은 최신 발행 버전만(아니면 409). 변화 사유는 `DEFAULT_FILLED`·`MISSING_ADDED`·`MISSING_RESOLVED`(`{ kind, sectionKey, inputKey, item, values }`). 응답 `{ applied, retired }`, 이벤트 `VERSION`(`v1` → `v2`).
- 버전 목록에 `registrationCount`, 발행·종료 버전의 `changes`는 바로 앞 버전 대비.
- `GET /systems/{id}/registrations`는 `inputs=` 없이 모든 열 값을 돌려주고 열 선택은 화면이 한다. 고를 수 있는 열은 최신 버전의 공통 Input과 Sub Category Section(Item 목록).
- PIVOT SQL: 행은 `V_REG_SUMMARY`에서(값 없는 등록도 빈 행), 여러 값은 `LISTAGG … ON OVERFLOW TRUNCATE`, 열 이름은 큰따옴표 소문자 Input Key, "지원 중만" = IN_PROGRESS. 응답 `{ versionNo, sectionKey, sections, sql }`.
- `recompute-status` 응답 `{ changed }`, 변경자 `SYSTEM`.

**구현 메모**
- 순수 규칙: `app/engine/compare.py`(행·Item 맞춤, `diff`), `app/engine/pivot_sql.py`. 일괄 적용은 `services/version_apply.py`(registrations 서비스의 `_sync_own`·`_fill_defaults`·`_evaluate`를 쓰고, 미리보기는 같은 단계를 쓰지 않고 실행), S12는 `services/system_view.py`, PIVOT은 `services/pivot_sql.py`. RETIRED는 `repositories/versioning.retire_unused`.
- 새 모델 이름은 `VersionApply*`다(기본 구성의 `ApplyPreviewOut`과 OpenAPI 스키마 이름이 겹치지 않게).
- 담당자 계정: 로컬 `REG_OWNER`는 `db/docker-init/02_owner_account.sql`(새 볼륨에서만)이 만들고, `db/dev/stub/003_owner_grants.sql`이 View 권한을 준다. 기존 볼륨에는 그 스크립트를 SYS로 한 번 실행해야 한다. DB 테스트·E2E는 `ALTER SESSION SET CURRENT_SCHEMA`로 실행한다.
- Frontend: S12 `features/systemView/SystemViewPage`(열 선택 `localStorage` `reg:s12-columns:<sid>`, 비교 대상·기준은 URL), S8 `VersionsTab`(기본 선택 + 사용자 체크), `PivotTab`. 진입 링크 S1·S5·S6.

**남은 일**
- Link 동기화로 바뀐 값을 `:in_*`로 참조하는 기본값 쿼리는 일괄 적용 때도 다시 채우지 않는다(P6과 같음).
- 값 비교의 Link 칸은 "연결"만 표시한다(원본 System 이름은 응답에 없음).
- Playwright MCP로 S12·S8 화면을 시안과 직접 비교하지는 않았다(E2E로만 확인).

**다음 단계 전에 정할 것**: 없음.
