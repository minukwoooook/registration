# System 페이지 팝업은 앱 주소를 직접 iframe으로 열고, 없는 Revision은 저장할 때 추가한다

**배경**: 사내 포털의 각 System 페이지가 [Config] 버튼으로 팝업을 띄우고, 그 안에 우리 정보 입력 화면을 보여 주려 한다(사용자 요청, 2026-11-16). System 담당자는 Project Code·System Code(PR이면 Revision)만 안다. [ADR-0022](0022-portal-integration-contract.md)의 진입은 포털 `/common/v3/reg/*`를 거치는데, 포털의 `App.vue`가 사이드바를 전역으로 깔아 팝업 안에서 지울 수 없다.

**결정**:
- **진입 주소**: 팝업은 앱 주소 `https://<앱 호스트>/embed/registration?projectCode=&systemCode=&revisionName=&userId=`를 iframe으로 직접 연다. `userId`는 각 System 페이지가 SSO 사용자 ID로 붙인다. 앱은 ADR-0022와 같이 `userId`를 메모리에 두고 주소에서 지운다.
- **찾는 키**: `projectCode`는 우리 `PROJECT.PROJECT_CODE`의 현재 값, `systemCode`는 `SYS_SYSTEM.SYSTEM_CODE`, `revisionName`은 저장 규칙대로 정규화한 `PROJECT_REVISION.REVISION_NAME`이다. 이력(`PROJECT_CODE_HIST`, `REVISION_NAME_HIST`)은 보지 않는다.
- **embed 모드**: `/embed/`로 처음 뜬 페이지는 떠 있는 동안 embed 모드다. 상단 메뉴가 없고, `reg:route` 경로 알림을 보내지 않으며(부모가 포털이 아님), S5·S12·`/embed/*`만 연다. 그 밖의 경로는 "팝업에서는 열 수 없는 화면"이다.
- **추가 전**: 선행 모달 없이 그 System만 추가한다. 여는 것만으로는 아무것도 쓰지 않는다.
- **없는 Revision**: PR System의 Revision이 이 Project에 없으면 [저장하고 추가]를 누를 때 `POST /embed/registrations`가 한 트랜잭션에서 Revision 추가 → PR Default System 자동 등록 → 대상 저장(대상이 방금 자동 등록된 Default System이면 그 건에 값 저장)을 한다. 기존 서비스 함수를 순서대로 부를 뿐 새 판정이나 저장 경로는 없다.

## Considered Options

- **포털 경유**(`/common/v3/reg/embed/...`): 기각. 포털 사이드바가 팝업 안에도 깔린다. 포털이 `userId`를 덮어쓰는 보호는 잃는다.
- **S4 라우트로 이동해 입력 단계 열기**: 기각. embed가 S4의 URL 규칙(`plan`, `step`)에 묶이고, 조건이 어긋나면 팝업에서 숨기려던 System 선택 표로 떨어진다. 입력 단계 컴포넌트를 진입 화면에서 직접 그린다.
- **링크만 숨기고 열 수 있는 화면 목록 없음**: 기각. 링크가 늘면 빠뜨리기 쉽다. 목록이 경계이고 숨김은 편의다.
- **없는 Revision을 열 때 바로 추가**: 기각(사용자 결정). 팝업을 여는 것만으로 Revision과 PR Default Registration이 생긴다.
- **화면이 Revision 추가 → Registration 추가를 차례로 호출**: 기각. 두 커밋이라 두 번째가 실패하면 Revision과 Default 건이 남고, 대상이 Default System이면 두 번째 호출이 "이미 추가된 System"으로 막힌다.
- **전사 Revision 후보로 이름 확인**: 기각. 후보는 아직 가정 View인 `R_V_ERP_MILESTONE`에서 나오고 LOCAL Project에는 없다.
- **Project Code·Revision 이름 이력으로도 찾기**: 기각(사용자 결정). 현재 값만 쓴다.
- **부모 창에 저장 완료 알림(`postMessage`)**: 이번 범위 밖. 받는 origin을 정하는 일이 따로 필요하다.

## Consequences

- ADR-0022의 위조 위험(쿼리의 `userId`)이 그대로 있고, `userId`를 넣는 쪽이 포털 하나에서 System 페이지 여럿으로 늘어난다(사용자 수용). 앱은 쿠키를 쓰지 않으므로 다른 사이트가 iframe으로 띄워도 위조 이상으로 얻는 것은 없다. 포털이 서명된 토큰을 주게 되면 이 경로도 함께 바꿔야 한다.
- 앱은 frame-ancestors를 걸지 않는다. 회사 웹 서버가 `X-Frame-Options`를 넣으면 팝업이 막힌다.
- 우리 Project Code가 바뀌면 System 페이지의 URL이 "찾을 수 없습니다"가 된다. 각 System 담당자에게 URL 형식, `userId` 규칙, 우리 Project Code를 전달해야 한다.
- 저장 때 함께 생기는 Default System이 대상의 선행이면 미리보기와 저장 결과의 Link·Prefill 값이 다를 수 있다.
- 부모가 팝업을 닫으면 저장 전 입력이 경고 없이 사라질 수 있다.
- (2026-12-08) 운영의 `<앱 호스트>`는 `https://atf.company.net/registration`이다([ADR-0045](0045-serve-under-base-path.md)). 진입 주소는 `https://atf.company.net/registration/embed/registration?…`이고, embed 판정은 base를 뗀 앱 경로로 한다.
