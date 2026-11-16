# P9zz. System 페이지 팝업 진입 URL (embed)

**목표**: 사내 포털의 각 System 페이지가 [Config] 팝업 안에 우리 정보 입력 화면을 띄울 수 있게, Project Code·System Code(PR이면 Revision)만으로 여는 URL을 둔다(사용자 결정, 2026-11-16). 결정 기록: [ADR-0037](../adr/0037-system-page-popup-embed.md).

**URL** (팝업 iframe src, 각 System 페이지가 직접 연다)
```
https://<앱 호스트>/embed/registration?projectCode=<PROJECT.PROJECT_CODE>&systemCode=<SYSTEM_CODE>[&revisionName=<Revision>]&userId=<SSO 사용자 ID>
```

## 결정 (사용자, 2026-11-16)

1. 팝업은 포털 주소가 아니라 **앱 주소를 직접** iframe으로 연다(포털 `App.vue`가 사이드바를 전역으로 깔아 지우기 어렵다). `userId`는 각 System 페이지가 붙인다.
2. `projectCode`는 우리 `PROJECT.PROJECT_CODE`의 **현재 값**만 쓴다(PLM_CODE·코드 이력 조회 없음). 없으면 "찾을 수 없습니다"로 끝낸다.
3. 추가 전이면 선행 모달을 묻지 않고 **이 System만** 추가한다.
4. embed 화면에서 S4 System 선택·S3·S1로 가는 링크는 숨긴다.
5. 부모 창 알림(`postMessage` 저장 완료 등)은 범위 밖.
6. 파라미터 이름은 `projectCode`·`systemCode`·`revisionName`(S4의 `system=`·`revision=`은 ID라 겹치지 않게).
7. PR System인데 `revisionName`이 이 Project에 없으면, 여는 것만으로는 아무것도 만들지 않고 **[저장하고 추가]를 누를 때** 한 트랜잭션에서 Revision 추가 → PR Default System 자동 등록 → 대상 System 저장을 한다. 대상이 그 Default System이면 자동 등록된 건에 입력값을 저장한다. 전사 Revision 후보로 이름을 확인하지 않는다(후보는 가정 View `R_V_ERP_MILESTONE`에서 나온다).
8. 팝업 폭은 `min(뷰포트 92%, 1400px)`, 뷰포트 1000px 미만이면 100%다(각 System 페이지 기준). 화면 확인 폭은 1400 / 1100 / 920 / 820 px로 한다.

## 범위

**API** ([api.md](../api.md) → 화면 단위 조회, Registration)
- `GET /embed/registration?projectCode=&systemCode=&revisionName=` (조회만, `api/registrations.py`)
  - 200 `{ projectId, systemId, scope, revisionId, revisionName, registrationId, available, unavailableReason }`.
  - `registrationId`: 이 Project(PR이면 그 Revision)의 Registration, 없으면 null. DEACTIVATED도 등록된 것으로 돌려준다.
  - `revisionName`은 저장 규칙과 같이 대문자·공백 제거로 정규화해 찾고 응답에도 정규화한 값을 준다. `revisionId`는 PR이고 그 Revision이 있으면 ID, **없으면 null**(저장할 때 추가된다). P System이면 `revisionName`을 무시하고 둘 다 null.
  - `available`·`unavailableReason`: S4 선행 판정(발행된 버전 없음·사용 중지)을 **그대로 재사용**한다. 등록된 건이 있으면 판정과 무관하게 S5로 간다.
  - 오류: 없는 Project·System은 404 `NOT_FOUND`(`fields: [{ field: "projectCode" | "systemCode", reason: "NOT_FOUND" }]`). PR System인데 `revisionName`이 없거나 정규화 후 비면 400 `VALIDATION_FAILED`(`{ field: "revisionName", reason: "REQUIRED" }`). `projectCode`·`systemCode` 누락은 400.
- `GET /systems/{id}/new-form?projectId=&revisionId=|revisionName=`: 아직 없는 Revision이면 `revisionName`으로 미리보기한다(기본값 쿼리의 `:revision`에 그 이름). 그 Revision의 선행 Registration은 없는 것으로 본다. `revisionId`와 함께 오면 400.
- `POST /runtime/options`·`/runtime/action`·`/runtime/subcat-candidates`도 같은 방식으로 `revisionName`을 받는다(입력 단계의 쿼리 옵션·Action·Block/Label 후보, 2026-11-16 구현 중 추가).
- `POST /embed/registrations`: 본문은 `POST /registrations`와 같고 `revisionId` 대신 `revisionName`(필수, PR System만). 한 트랜잭션에서
  1. 허브의 Revision 추가와 같은 함수로 Revision을 추가한다(정규화, UK). 이미 있으면(그 사이 다른 사용자가 추가) 그 Revision을 쓴다.
  2. Revision을 새로 추가했으면 `defaults.register_for_revision`으로 PR Default System을 자동 등록한다.
  3. 대상 System의 Registration이 있으면(방금 Default로 생긴 건) `registrations.save_values`로 입력값을 저장하고, 없으면 `registrations.create`(ORIGIN `MANUAL`)로 만든다. 1에서 이미 있던 Revision에 대상 Registration도 이미 있었으면 409 `RULE_VIOLATION`(`detail`: 그 Registration ID)이다.
  4. 커밋 뒤 응답 `{ id, status, missingCount, warnings, invalidated, linkedUpdated }`(`POST /registrations`와 같은 모양). 어느 단계든 실패하면 Revision·Default 건·메일 행까지 모두 롤백된다.
  - 새 판정이나 저장 로직은 없다. 기존 서비스 함수를 순서대로 부르는 것뿐이다(status engine·Link sync·Default System 등록 우회 없음).
  - Revision이 이미 있으면 화면은 기존 `POST /registrations`를 쓴다.

**Frontend**
- 새 라우트 `/embed/registration`(AppLayout 안). 처음 뜰 때 경로가 `/embed/`로 시작하면 `session.ts`가 **embed 모드**를 메모리에 켜고(`userId`처럼 페이지가 떠 있는 동안 유지) 진입 주소를 기억한다.
- **진입 화면** (`EmbedEntryPage`):
  1. lookup을 부른다. 아무것도 만들지 않는다.
  2. `registrationId`가 있으면 그 S5로 `replace` 이동한다.
  3. 없고 `available`이면 **진입 화면 안에서** S4 입력 단계 컴포넌트(`InputStep`, `SystemAddPage`에서 export)를 그린다. 단계는 그 System 하나이고 선행 모달·[← System 선택]·[이 System 제외]·[나중에 입력]은 없으며 버튼은 [저장하고 추가]뿐이다. 저장하면 그 S5로 `replace` 이동해 기존 저장 결과 배너를 보인다(자동 등록 안내는 보이지 않는다). S4 라우트와 S4 코드의 분기는 바꾸지 않는다.
     - Revision이 없으면(`revisionId` null) 폼 위에 "<Revision>은 이 Project에 아직 없습니다. 저장하면 Revision과 그 Revision의 기본 System이 함께 추가됩니다"를 보이고, 미리보기는 `revisionName`으로, 저장은 `POST /embed/registrations`로 한다.
     - 저장이 409(다른 사용자가 먼저 추가)이면 "다른 사용자가 먼저 추가했습니다"를 보이고 그 S5로 이동한다. 입력한 값은 저장되지 않는다.
  4. 오류·`available=false`이면 안내만 보인다(다른 화면 링크 없음): "Project <code>를 찾을 수 없습니다", "System <code>를 찾을 수 없습니다", "Revision별 System이라 Revision이 필요합니다", "<System>은 추가할 수 없습니다(<사유>)".
- **embed 모드에서 열 수 있는 화면**: AppLayout이 `/embed/*`, S5 `/registrations/:regId`, S12 `/systems/:sid`만 열고, 그 밖의 경로는 "팝업에서는 열 수 없는 화면입니다" + [← 돌아가기](history back)를 보인다. 아래 링크 숨김은 편의이고, 이 목록이 경계다.
- embed 모드의 화면 차이:
  - AppLayout: 상단 메뉴·사용자 표시 없음. `reg:route` 경로 알림을 보내지 않는다(부모가 포털이 아님).
  - S5: `← <Project>` 링크 없음, 헤더의 Project 이름은 링크 없는 글자, 저장 배너의 [Project로 돌아가기] 없음, S4로 가는 바로 가기(선행 배지 `+ 추가`·PR 집계 팝오버 [+ 추가]·미등록 Revision 안내 [추가하러 가기 →]·막힌 Link [<선행> 등록 →]) 없음. [다른 Project와 비교]·[다른 Project에서 불러오기]·[변경 이력]·선행 S5 링크·[<선행>에서 입력 →]·더보기 메뉴는 그대로. 삭제하면 S3 대신 진입 주소로 돌아간다(추가 전 상태가 다시 보인다).
  - S12: `← Project System 현황` 대신 `← 돌아가기`(history back). S1 복원 주소(`overviewReturn`)를 읽지 않는다.
- embed가 아닌 진입은 지금과 같다.

**범위 밖**: 부모 창 알림, 포털 경유 진입, Project Code·Revision 이름 이력 조회, 전사 Revision 후보 확인, frame-ancestors 제한(지금도 없음), embed 전용 디자인.

## 문서 변경 (사용자 확인 2026-11-16, 코드 전에 반영)

- [ui/screens.md](../ui/screens.md): 라우트 표, 화면 간 이동 그림, "S5-E System 페이지 팝업 진입" 절.
- [spec.md](../spec.md): 4장 "System 페이지 팝업 진입" 항목(선행 모달 없음, 저장 때 Revision 추가), 선행 System 순차 등록 1번의 예외 한 줄, `ORIGIN` 표의 DEFAULT_SYS 경로.
- [api.md](../api.md): lookup·`POST /embed/registrations` 행, new-form의 `revisionName`.
- [architecture.md](../architecture.md): Frontend 포털 연동에 embed 진입.
- [ADR-0037](../adr/0037-system-page-popup-embed.md)와 [adr/README.md](../adr/README.md) 목록.

## 수용 기준

1. 등록된 System: URL로 열면 그 Registration의 S5가 메뉴 없이 보이고 `← Project`·[Project로 돌아가기]·S4 바로 가기가 없다. [다른 Project와 비교]로 S12에 갔다가 `← 돌아가기`로 S5에 돌아오고, 그동안 메뉴가 보이지 않는다.
2. 추가 전 System: 선행이 있어도 모달 없이 그 System의 입력 단계가 보이고, [저장하고 추가]를 누르기 전에는 Registration이 생기지 않는다. 저장하면 Registration이 생기고 embed S5로 바뀐다.
3. PR System은 `revisionName`(대소문자·공백 무관)으로 그 Revision의 Registration을 찾는다. `revisionName`이 없으면 400 안내.
4. 없는 Revision: 열기만 하면 Revision·Registration이 생기지 않는다. [저장하고 추가]를 누르면 한 트랜잭션에서 Revision(정규화한 이름)이 생기고 PR Default System이 등록되고 대상 System에 입력값이 저장된다.
   - 대상이 Default System이면 Registration은 1건(ORIGIN `DEFAULT_SYS`)이고 입력값이 저장되어 있다. 기본값만으로 등록 완료가 되는 경우와 저장으로 등록 완료가 되는 경우 모두 등록 완료 메일 행은 1개이고, Sync를 쓰는 System이면 Sync 요청은 마지막 값 기준이다.
   - 대상이 Default System이 아니면 대상은 ORIGIN `MANUAL`로 1건, Default System들은 `DEFAULT_SYS`로 생긴다.
   - 저장이 검증에서 실패하면 Revision·Default 건·메일 행이 남지 않는다.
   - 그 사이 다른 사용자가 같은 Revision을 추가했으면 그 Revision을 쓰고 Revision은 하나다. 대상까지 이미 있으면 409이고 화면은 그 S5로 간다.
5. 없는 Project·System, 사용 중지·미발행 System(추가 전)은 안내만 보이고 다른 화면 링크가 없다.
6. 비활성 Registration은 embed S5의 비활성 표시와 [비활성 해제]가 보인다.
7. embed 모드에서 S1·S3·S4·S6·ADMIN 경로는 "팝업에서는 열 수 없는 화면입니다"가 보인다.
8. embed가 아닌 S4·S5·S12와 `POST /registrations`·new-form(`revisionId`)은 지금과 같다(기존 테스트 그대로 통과).
9. `userId` 없이 열면 기존 401 화면, API는 401.

## 테스트 (먼저 쓴다)

- `backend/tests/db/test_embed_api.py` (test-first: Registration 생성·Default System 등록·상태·메일·Sync를 한 트랜잭션으로 묶는 cross-module 변경)
  - lookup: 등록됨(P·PR·DEACTIVATED), 추가 전(available·사용 중지·미발행), Revision 정규화, 없는 Revision이면 `revisionId` null이고 아무것도 생기지 않음, P에 revisionName 무시, 404 두 종류(field 확인), PR에 revisionName 없음 400, 파라미터 누락 400, `X-User-Id` 없음 401.
  - new-form `revisionName`: 기본값 쿼리의 `:revision` 바인드, `revisionId`와 함께 오면 400.
  - `POST /embed/registrations`: 수용 기준 4의 모든 경우(대상 Default·비Default, 메일 행 수, Sync 요청, 검증 실패 롤백, 이미 있던 Revision, 대상까지 있으면 409), P System이나 `revisionName` 누락은 400.
- Vitest: `EmbedEntryPage.test.tsx`(S5 이동, 입력 단계와 버튼, 없는 Revision 안내와 `POST /embed/registrations`, 409 처리, 오류 안내마다 링크 없음), `session.test.ts`(embed 판정·진입 주소), `AppLayout.test.tsx`(embed면 메뉴 없음, 허용 밖 경로 안내), `RegistrationPage.test.tsx`(embed 숨김 목록, 삭제 후 진입 주소), `SystemViewPage` 돌아가기, `useRouteNotifier.test.tsx`(embed면 보내지 않음).
- E2E `e2e/p9zz-embed.spec.ts`(iframe 없이 embed URL을 바로 연다): 수용 기준 1·2·4(DB에 Registration·Revision 생성 확인).

## 통합 확인

- `python3 scripts/verify.py focused`, `tests/db/test_embed_api.py`·`test_revision*`·`test_default*`·`test_registration*`, `make gen-api`, 단계 완료 기준(`verify.py full`, `make e2e-stage`).
- Playwright MCP: 임의 HTML에서 iframe으로 `/embed/registration?...&userId=`를 띄워 1400 / 1100 / 920 / 820 px, 콘솔 오류 없음.
- `verify.py`가 `REVIEW REQUIRED`를 내면 독립 리뷰([harness/prompts/test-reviewer.md](../../harness/prompts/test-reviewer.md))를 제안한다.

## 위험

- **auth**: 인증 방식은 바꾸지 않는다(`X-User-Id` 그대로). `userId`를 넣는 쪽이 포털 하나에서 System 페이지 여럿으로 늘어 ADR-0022의 위조 위험 범위가 넓어진다(사용자 수용). 쿠키를 쓰지 않으므로 다른 사이트의 iframe 삽입(clickjacking)으로 얻는 것은 위조 이상이 아니다.
- **저장 때 Revision 추가**: System 페이지가 잘못된 Revision 이름을 넘기고 사용자가 저장하면 그 이름의 Revision과 PR Default Registration이 생긴다(되돌리려면 허브에서 Revision 삭제). 폼 위 안내로 알린다.
- **미리보기와 저장 결과 차이**: 저장 때 함께 생기는 Default System이 대상의 선행이면, 미리보기에서는 그 Link·Prefill 칸이 비어 보이지만 저장 뒤에는 선행 값이 들어간다. 사용자가 입력한 칸은 입력값이 이긴다(바꾼 칸만 저장, ADR-0017).
- **메일 수신자**: 대상이 Default System이면 등록 완료 메일은 Project를 추가한 사람과 System Owner에게 간다(Default System 규칙). 팝업에서 입력한 사람은 받지 않는다(지금 자동 등록된 S5를 저장할 때와 같음).
- **Project Code 변경**: 우리 Project Code는 고칠 수 있어, 바뀌면 System 페이지의 URL이 "찾을 수 없습니다"가 된다(사용자 결정: 이력 조회 없음). 담당자에게 우리 Project Code를 쓰라고 전달한다.
- **팝업 닫기**: 부모가 팝업을 닫으면 iframe이 사라져 `beforeunload` 이탈 경고가 뜨지 않을 수 있고, 저장 전 입력이 사라진다. 부모 창 알림을 넣을 때 다시 본다.
- **새 탭**: 팝업 안 링크를 새 탭으로 열면 `userId`가 없어 401 화면이다(포털 안에서도 같음).
- **framing**: 앱은 frame-ancestors를 걸지 않는다. 회사 웹 서버가 `X-Frame-Options`를 넣으면 팝업이 막힌다(이관 때 확인). System 페이지가 회사 도메인 밖이면 브라우저가 iframe 저장소를 막을 수 있다(S12 열 선택은 try/catch로 이미 처리).
- **배포**: 백엔드·프론트 함께. 마이그레이션 없음. 각 System 담당자에게 URL 형식·`userId` 규칙·우리 Project Code를 전달한다([progress.md](../progress.md) → 외부 전달).
