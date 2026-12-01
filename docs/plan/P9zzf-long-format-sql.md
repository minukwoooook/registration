# P9zzf. 담당자용 값 목록 SQL 복사

**목표**: S8 PIVOT SQL 탭에서 가로형(PIVOT) SQL과 함께 **값 목록 SQL**(값 1개당 1행)도 복사할 수 있게 한다(사용자 요청, 2026-12-01. 화면 이름은 "값 목록 SQL", 사용자 결정). 기존 시스템은 Pivot하지 않은 View로 값을 `INPUT_DATA` 열에 여러 행으로 제공했으므로, 담당자가 같은 모양으로 받아 쓸 수 있게 한다. 세로형 View 두 개라는 결정([ADR-0015](../adr/0015-long-format-owner-views.md))은 그대로이고, `V_REG_VALUE`를 거르는 SQL을 만들어 줄 뿐이다.

**결정(사용자 확인 2026-12-01)**
1. 값 열은 생성 SQL에서 `VALUE_TEXT AS INPUT_DATA`로 별칭을 붙인다. View(`R_V_REG_VALUE`)는 바꾸지 않는다(migration 없음).
2. Section을 고르지 않고 System 전체 Section을 한 SQL로 만든다.
3. 다중 값은 `VALUE_SEQ`별로 여러 행으로 둔다(LISTAGG 하지 않음).
4. 빈 행(보이는 값이 없는 Registration)을 포함한다.
5. `IN_VERSION_YN = 'Y'`를 항상 넣는다. 값이 버전에서 빠진 Input에만 남은 Registration은 결과에 나오지 않는다(빈 행도 없음, [erd.md](../erd.md#8-system-담당자-제공-view)). 사용자가 알고 택했다.

**생성 SQL(안)**: `R_V_REG_VALUE` 하나만 읽는다. `REVISION_NAME`은 PR System일 때만. "등록 완료만"이면 `STATUS` 조건을 더한다.

```sql
SELECT v.PROJECT_CODE, v.REVISION_NAME, v.SECTION_KEY, v.ITEM_NAME,
       v.INPUT_KEY, v.VALUE_SEQ, v.VALUE_TEXT AS INPUT_DATA
  FROM R_V_REG_VALUE v
 WHERE v.SYSTEM_CODE = 'DVFS'
   AND v.IN_VERSION_YN = 'Y'
   AND v.STATUS = 'IN_PROGRESS'
 ORDER BY v.PROJECT_CODE, v.REVISION_NAME, v.SECTION_KEY, v.ITEM_NAME, v.INPUT_KEY, v.VALUE_SEQ
```

**범위**
- 백엔드: `app/engine/pivot_sql.py`(세로형 생성 함수), `app/services/pivot_sql.py`, `app/models/systems.py` `PivotOut`에 `longSql` 추가 → `make gen-api`. 엔드포인트·쿼리 파라미터는 그대로(`version`, `section`은 세로형에 영향 없음).
- 프론트: `features/systems/PivotTab.tsx`에 값 목록 SQL과 [복사].
- 문서: `spec.md` → 조회 SQL 복사, `api.md`(응답), `ui/screens.md` S8 조회 SQL 탭, ADR-0015 갱신 한 줄.
- 화면 정리(사용자 결정 2026-12-01, A안): 탭 이름 "PIVOT SQL" → "조회 SQL"(URL `tab=pivot` 유지), "등록 완료만"을 탭 머리 줄 오른쪽으로, 카드 순서 값 목록 SQL → PIVOT SQL, 카드 제목에서 "담당자용" 뺌.
- 바뀌지 않음: migration, View, 권한 템플릿, 가로형 SQL.

**완료 기준**
- 응답에 `longSql`이 있고, 담당자 계정(`REG_OWNER`)으로 실행된다. 열은 `PROJECT_CODE`, (PR이면) `REVISION_NAME`, `SECTION_KEY`, `ITEM_NAME`, `INPUT_KEY`, `VALUE_SEQ`, `INPUT_DATA`.
- 모든 Section의 값이 한 결과에 나오고, Item Section 값은 `ITEM_NAME`이 채워진다.
- 다중 값은 `VALUE_SEQ`마다 1행, `VALUE_SEQ` 순서.
- 값이 없는 Registration은 빈 행 1행(`INPUT_KEY`·`INPUT_DATA` NULL).
- 버전에서 빠진 Input의 값은 나오지 않는다.
- "등록 완료만"이면 IN_PROGRESS만. 다른 System의 행은 나오지 않는다. P System이면 `REVISION_NAME` 열이 없다.
- 기존 가로형 SQL과 그 테스트는 그대로 통과한다. ADMIN 아니면 403(기존).
- 화면: 값 목록 SQL이 보이고 [복사]로 그 SQL이 클립보드에 들어간다. "등록 완료만"을 바꾸면 값 목록 SQL도 바뀐다.

**테스트 (먼저 쓴다)**: `tests/unit/test_pivot_sql.py`(별칭, `IN_VERSION_YN`, 상태 조건, PR/P 열, 따옴표), `tests/db/test_pivot_sql_api.py`(담당자 계정으로 실행한 결과: 전체 Section, 다중 값 행, 빈 행, 등록 완료만, 버전에서 빠진 Input 제외), `PivotTab.test.tsx`(표시·복사). E2E `versions-compare-pivot.spec.ts`에 값 목록 SQL 표시 단언 하나.

**위험·배포**: View·DB 변경이 없어 배포 순서 제약 없음. 프론트와 백엔드를 함께 배포한다(옛 백엔드면 `longSql`이 없음).

**검증**: `verify.py focused`, `tests/db/test_pivot_sql_api.py`, 단계 완료 때 `verify.py full`과 단계 완료 기준의 E2E. 화면 1440 / 1100 / 820 px.
