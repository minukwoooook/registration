# 부서 시스템용 외부 조회 API는 읽기 전용이고, 공유 키 하나로 보호한다

> **일부 대체됨**: "공유 키 1개" 인증과 "호출 시스템별 키: 기각"은 [ADR-0050](0050-ext-api-client-tokens.md)에서 바뀌었다. 호출하는 쪽마다 API Token을 발행하고 호출을 기록한다. 공유 키는 전환 기간에만 `LEGACY` 클라이언트로 받는다. 읽기 전용과 조회 범위(모든 System)는 그대로다.

**배경**: ADMIN(부서원)이 만든 다른 시스템이 "이 System이 지원하는 Project·Revision과 입력 값"을 HTTP로 조회하려 한다(사용자 요청, 2026-12-01). 지금 담당자가 정보를 받는 방법은 DB View([ADR-0015](0015-long-format-owner-views.md))와 Sync Query([ADR-0033](0033-sync-query-writes-to-system-db.md))다. 호출하는 쪽은 사람이 아닌 시스템이라 포털 사용자 ID(`X-User-Id`, [ADR-0022](0022-portal-integration-contract.md))로는 인증할 수 없다.

**결정**:
- `/api/v1/ext/*`에 **읽기 전용** API 3개를 둔다: System별 Registration 목록, 단건 확인, Input 정의.
  - 추가(P9zzk, 2026-12-07): Project 목록(`/ext/projects`). 담당자 View에 대응하는 것이 없어 `R_PROJECT`를 직접 읽는다. 키와 검사는 같다.
  - 추가(P9zzl, 2026-12-07): System 목록(`/ext/systems`). 사용 중지된 System도 넣고 `inUse`로 표시한다.
  - 추가(P9zzo, 2026-12-09): Project에 등록된 System 목록(`/ext/projects/systems`). Project는 단건 확인과 같은 키로 가리키고, 입력 값은 넣지 않는다.
- 인증은 **공유 키 1개**다. `Authorization: Bearer <EXTERNAL_API_TOKEN>`이 맞지 않으면 401이다. 키가 설정되지 않았으면 모두 거부한다. 이 키는 `INTERNAL_API_TOKEN`과 다르고, 서로의 경로에는 쓸 수 없다.
- 키 하나로 모든 System을 조회할 수 있다. 호출하는 쪽이 부서 시스템뿐이라 System별로 제한하지 않는다(사용자 결정).
- 조회는 담당자 View(`R_V_REG_SUMMARY`, `R_V_REG_VALUE`)를 읽어, View와 API가 같은 정의를 쓰게 한다.

## Considered Options

- **인증 없음**: 기각. 사내망에서 주소를 아는 사람은 누구나 모든 System의 값을 가져갈 수 있다. 공유 키는 비용이 거의 없다.
- **`INTERNAL_API_TOKEN`을 같이 쓰기**: 기각. 조회 키를 가진 쪽이 배치 작업(상태 재계산, Sync 재시도)도 실행할 수 있게 되고, 키를 바꿀 때 Airflow도 함께 바꿔야 한다.
- **호출 시스템별 키와 System 제한(테이블)**: 기각(사용자 결정). 부서 안에서만 쓰므로 키 관리 화면과 migration을 둘 만큼의 이득이 없다. 필요해지면 키 검사 한 곳만 바꾸면 된다.
- **외부에서 쓰는 API도 함께**: 기각. 상태 엔진, Link 동기화, 권한을 거치는 두 번째 쓰기 경로가 생긴다. 쓰기는 지금처럼 화면(S5, embed 팝업)으로 한다.
- **Backend가 테이블을 직접 조합**: 기각. "지원 중"이나 보이는 값의 기준이 View와 어긋날 수 있다.

## Consequences

- 누가 호출했는지 구분할 수 없다. 키가 새면 모든 System의 값이 보이고, 키를 바꾸면 모든 호출 시스템을 함께 고쳐야 한다(사용자 수용).
- 호출하는 쪽은 키를 서버 설정에만 두어야 한다(브라우저 코드나 git에 넣지 않는다). 브라우저 호출은 [ADR-0043](0043-ext-api-browser-cors.md)으로 허용했다(키 노출을 수용).
- Project Code와 Revision 이름이 바뀌면 호출하는 쪽의 매핑이 깨진다(embed와 같다, [ADR-0037](0037-system-page-popup-embed.md)).
- `updatedSince` 증분 조회로는 삭제된 Registration을 알 수 없다.
- View 정의가 바뀌면 API 응답도 함께 바뀐다. View를 바꾸는 단계는 이 API 테스트도 함께 돌린다.
