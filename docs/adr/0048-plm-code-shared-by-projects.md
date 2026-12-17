# 여러 Project가 같은 PLM Project Code를 쓸 수 있고, Project 제목은 Project Code다

**배경**: [ADR-0027](0027-erp-link-by-plm-code-free-project-code.md)은 우리 `PROJECT.PLM_CODE`를 UNIQUE로 두어 전사 행 하나를 한 Project만 등록하게 했다. 실제로는 전사 행 하나(PLM_CODE 하나, 전사에서는 유일)를 Project Code·NickName이 다른 두 Project로 등록해 지원해야 하는 경우가 생겼다(사용자 요청, 2026-12-17). 또 S1·허브 제목과 메일의 Project 이름은 PLM Project Name이라, 같은 PLM 코드의 두 Project가 똑같이 보이고 PLM Project Name이 없는 LOCAL Project는 다른 기준(표시명)으로 보였다.

**결정**:
- 우리 `PROJECT.PLM_CODE`의 UNIQUE를 없앤다. 유일 키는 [ADR-0044](0044-project-code-not-unique.md)의 (Project Code, Project NickName) 그대로다. PLM_CODE를 유일 키에 더하지 않는다(사용자 결정).
- 연결된 전사 행은 지금처럼 PLM_CODE로 찾는다(전사에서 유일). 같은 PLM 코드의 Project는 각자 그 행과 비교·재동기화한다. ERP 여부도 PLM_CODE로 판단한다.
- 전사 검색은 행마다 그 PLM 코드로 등록된 우리 Project 목록(`registeredProjects`)을 준다. S3는 고른 행이 이미 등록되어 있으면 그 Project들(PLM Project Code · Project Code · NickName)과 링크를 안내하되 저장을 막지 않는다. 링크로 이동했다 돌아오면 입력한 값을 복원한다(사용자 결정).
- 외부 조회 API와 팝업 진입에서 `plmCode`로 찾은 Project가 둘 이상이면 409 `AMBIGUOUS`다(`projectCode`만 줄 때와 같다, 사용자 결정).
- S1·허브·Drawer의 Project 제목(큰 글씨)은 Project Code이고 그 아래 작은 글씨가 표시명(또는 NickName)이다. 메일의 Project 이름은 `<Project Code> (<NickName>)`이다(사용자 결정).

ADR-0027의 "우리 `PROJECT.PLM_CODE`는 UNIQUE다"와 "PLM_CODE 중복 허용: 기각"을 이 결정이 대체한다.

## Considered Options

- **유일 키를 (PROJECT_CODE, PROJECT_NAME, PLM_CODE)로**: 기각(사용자 결정). 지금 키로 이미 필요한 경우가 된다. 열을 더하면 Code·NickName이 같고 PLM 코드만 다른 두 Project가 허용되어 화면·메일에서 구분되지 않고, `projectCode`+`projectName` 조회도 하나로 정해지지 않는다.
- **이미 등록된 전사 행은 저장 전에 확인 대화상자**: 기각. 안내에 기존 Project를 보여 주면 충분하고, 같은 Code+NickName은 어차피 409다.
- **링크를 새 탭으로 열어 입력 보존**: 기각. 앱은 포털 iframe 안에 있어 새 탭이 포털 밖 화면을 연다.
- **제목은 PLM Project Name 그대로, NickName만 덧붙이기**: 기각(사용자 결정). LOCAL Project는 PLM Project Name이 없어 기준이 둘이 된다.

## Consequences

- 회사 DB에서 `R_UK_PROJECT_PLM_CODE`를 지운 뒤에는 중복이 생길 수 있어 되돌리기(다시 UNIQUE)가 어렵다.
- `plmCode`로 Project를 부르던 System 페이지·외부 호출은 그 PLM 코드를 쓰는 Project가 둘이 되는 순간 409를 받는다. 그때는 `projectId`나 `projectCode`+`projectName`을 보낸다.
- 담당자 SQL이 `PLM_CODE`로 Project를 맞추면 행이 늘 수 있다. Project는 `PROJECT_ID`로 맞춘다(ADR-0044).
- 메일 제목이 바뀐다(`A-Chip Platform` → `PRJ1 (A-Chip)`). 제목으로 메일을 거르던 사람은 규칙을 고쳐야 한다.
