# 포털 연동 계약: 경로 전달, 사용자 ID, 경로 알림

**배경**: [ADR-0002](0002-iframe-and-separate-backend.md)에서 사용자 ID 전달 방식과 딥링크(포털이 우리 경로를 iframe src로 넘길 수 있는지)를 미결로 두었다. 포털 쪽 구조가 확인되었다.
- 포털은 Vue SPA이고 베이스 경로는 `/common/v3`다. SSO 인증은 포털이 한다.
- 포털은 자식 앱을 iframe으로 넣고, 데이터는 iframe src의 쿼리 스트링으로 넘긴다. 사용자 ID도 이렇게 넘긴다.
- iframe 높이는 100%로 고정되어 있다. 지금은 iframe 안에서 이동해도 포털에 알려지지 않아서, 포털 주소가 진입할 때의 주소에 머문다.
- 우리 앱은 포털과 다른 호스트에서 서빙한다.

**결정**:
- **경로**: 포털 주소 `https://<portal>/common/v3/reg/<앱 경로>?<쿼리>`를 iframe src `https://<앱 호스트>/<앱 경로>?<쿼리>&userId=<SSO 사용자 ID>`로 넘긴다. `/reg`는 포털에서 자식 앱을 고르는 네임스페이스다. 앱 경로는 [screens.md](../screens.md)의 라우트 그대로이고, 앱은 포털의 접두 경로(`/common/v3/reg`)를 모른다.
- **포털이 지킬 것**:
  - `/common/v3/reg/*` 와일드카드 라우트 하나로 받는다. 앱 라우트를 하나씩 등록하지 않는다.
  - 받은 쿼리에 `userId`가 있으면 지우고, SSO 결과로 넣는다. 지우지 않으면 `?userId=<남의 ID>`가 든 링크로 남의 이름으로 들어갈 수 있다.
  - `reg:route` 메시지를 받으면 접두 경로를 붙여 `history.replaceState`로 주소창만 맞춘다. `pushState`는 쓰지 않는다. iframe 안의 이동은 이미 브라우저 history에 쌓이므로, 뒤로 가기는 그쪽이 처리한다.
  - 포털 자체의 쿼리 파라미터 이름이 앱의 쿼리 이름과 겹치지 않게 한다.
  - iframe 높이는 100%로 고정한다. 스크롤은 앱 안에서 한다.
- **앱이 지킬 것**:
  - 처음 뜰 때 `userId`를 읽어 메모리에 두고, 곧바로 iframe 주소에서 지운다.
  - 라우트가 바뀔 때마다 부모 창에 `{ type: "reg:route", path }`를 보낸다. `path`는 앱 경로와 쿼리이고 `userId`는 넣지 않는다. 받는 쪽은 `VITE_PORTAL_ORIGIN`(빌드 시점 환경 변수)으로 정한 포털 origin으로 한정한다.
  - 부모 창 → iframe 메시지는 지금은 없다.
- **메일 딥링크**: `MAIL_LINK_BASE`(회사: `https://<portal>/common/v3/reg`) 뒤에 앱 경로를 인코딩하지 않고 그대로 붙인다.
- **위조 위험 수용**: 쿼리 스트링이나 `X-User-Id` 헤더를 고치면 다른 사용자로 들어갈 수 있다. 사내망이고 포털을 거쳐서만 진입하므로 지금은 받아들인다. 포털이 서명된 토큰을 넘길 수 있게 되면 auth adapter만 바꾼다.

## Considered Options

- **앱도 `/reg` 접두어 사용**(React Router `basename`, Vite `base`): 기각. 포털 네임스페이스가 바뀌면 앱 빌드도 바뀐다. 앱이 별도 호스트라 서빙용 base도 필요 없다.
- **포털 주소에 `?path=`로 앱 경로를 인코딩해서 붙임**: 기각. 포털 주소가 앱 경로와 모양이 달라 읽기 어렵고, 경로를 붙이고 떼는 일이 양쪽에 생긴다.
- **포털도 `pushState`**: 기각. iframe history와 겹쳐 뒤로 가기가 두 번 필요하거나 화면과 주소가 어긋난다.

## Consequences

- 포털 팀에 위 "포털이 지킬 것"을 요구사항으로 전달해야 한다. 특히 `userId` 덮어쓰기는 포털에서만 막을 수 있다.
- 로컬 dev-shell은 포털과 같은 방식으로 동작한다: `/dev-shell/reg/<앱 경로>`를 받아 iframe으로 넘긴다.
- 서빙 위치를 앱 호스트의 하위 경로로 옮기게 되면 서빙용 base를 별도 환경 변수로 추가한다. 포털 네임스페이스와는 묶지 않는다.
- (2026-12-08) 운영은 `https://atf.company.net/registration`에서 서빙한다([ADR-0045](0045-serve-under-base-path.md)). 위 "앱 호스트"는 이제 이 base까지 포함한 주소다. iframe src는 `https://atf.company.net/registration/<앱 경로>?…&userId=`이고, `reg:route`의 `path`와 메일 링크는 지금처럼 base 없는 앱 경로다.
