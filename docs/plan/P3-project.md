# P3. Project · Revision · 허브

**목표**: PM이 Project와 Revision을 만들고 관리한다. 허브는 Registration 없이 뼈대만 보여준다.

**DB** (`V004`)
- `PROJECT`, `PROJECT_ATTR`, `PROJECT_REVISION`, `PROJECT_TEAM`, `PROJECT_ALIAS`, `PROJECT_CODE_HIST`, `REVISION_NAME_HIST`.
- `db/dev`: 전사 Project·Milestone stub 데이터(Product Type마다 다른 Milestone 체계).

**Backend**
- `/erp/projects` 검색·조회·Revision 후보.
- `POST /projects`(Related Team은 넣지 않음. 2026-10 변경: 처음에는 생성자 팀을 넣었다), `PATCH`, `resync`(필드 선택), `PATCH /code`(다른 Project가 쓰면 409 + ID, 이력), teams, aliases, `/admin/aliases` 일괄.
- Revision 추가·수정(이름 정규화 `'evt 1'→'EVT1'`, 이름 이력, MTO)·삭제. 전사 Milestone 매칭 시 전사 이름도 정규화.
- 표시명 계산(조회자 팀 Alias → 공통명)을 screen queries 공통 함수로 둔다.
- `GET /projects/{id}/hub`: Project 정보, `erpDiff`, Revision(MTO, Milestone). System 영역은 빈 배열.
- Project·Revision 삭제(이 단계에는 Registration이 없으므로 규칙은 P4에서 완성).

**Frontend**
- 단계 표시 컴포넌트 `①Project → ②Revision → ③System`.
- S3 신규 모드(전사 검색·자동 채움, LOCAL 직접 입력) → 저장하면 상세 모드.
- S3 상세 모드: 정보 카드, "전사 값과 다름" 배지와 비교·재동기화 대화상자, 관련 팀·팀별 과제명 관리, Revision 열 머리 메뉴([이름 변경] [MTO 수정] [삭제]), [+ Revision 추가](전사 후보 먼저), 종료 전환.
- S11 팀별 과제명·관련 팀 일괄 관리 탭.

**통합 테스트**
- 전사 Project를 골라 만들고 값을 고친다. stub의 전사 값을 바꾸면 "전사 값과 다름"이 뜨고, 고른 필드만 재동기화된다.
- LOCAL Project의 코드를 이미 쓰이는 전사 코드로 바꾸면 409와 그 Project 링크가 보인다. 다른 코드로 바꾸면 `PROJECT_CODE_HIST`에 남는다.
- Revision `evt 1`을 추가하면 `EVT1`로 저장되고 전사 Milestone이 열 머리에 보인다.
- 팀 B의 Alias를 넣으면 팀 B 사용자에게 Alias로 보이고, 검색은 공통명과 Alias 모두로 된다.

---
