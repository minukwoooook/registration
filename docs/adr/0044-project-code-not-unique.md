# 우리 Project는 PROJECT_CODE + NickName 조합으로 유일하고, 전사·운영 데이터는 지금처럼 PROJECT_CODE로 찾는다

**배경**: [ADR-0025](0025-erp-row-by-plm-code.md)·[ADR-0027](0027-erp-link-by-plm-code-free-project-code.md)은 우리 `PROJECT.PROJECT_CODE`를 UNIQUE로 두고, 같은 코드의 변형은 다른 코드로 등록하게 했다. 실제로는 대부분 코드가 유일하지만, 몇몇 과제는 PROJECT_CODE가 같고 이름이 다른 별개 제품이다(사용자 확인, 2026-12-08). 이들은 같은 코드로 등록되어야 한다. PLM_CODE는 유일하지만 LOCAL Project는 PLM에 아직 없어 비어 있을 수 있으므로 유일 키로 쓸 수 없다. 전사 Milestone과 운영 데이터(Health Check 상태 테이블, Sync 대상 테이블 등)는 PROJECT_CODE만으로 관리되고, 같은 코드의 제품을 구분하는 방안은 전사·운영 쪽에 아직 없다.

**결정**:
- 우리 Project의 유일성은 `(PROJECT_CODE, PROJECT_NAME)`이다. 둘 다 대소문자와 앞뒤 공백을 무시한다(유일 인덱스 `(UPPER(TRIM(PROJECT_CODE)), UPPER(TRIM(PROJECT_NAME)))`, 사용자 결정). 공백뿐인 값은 Oracle에서 NULL이 되어 검사를 빠져나가므로 받지 않는다. 외부 진입의 `projectCode`·`projectName`도 같은 방식으로 찾는다. 전사·운영 데이터와 맞추는 조회(Milestone, 바인드)는 저장된 값 그대로 쓴다.
- 내부 키는 지금처럼 PROJECT_ID다. 외부에서 Project를 가리킬 때는 `projectId`, `plmCode`, `projectCode`(+선택 `projectName`) 중 정확히 하나를 쓴다. `projectCode`만으로 여러 Project가 찾아지면 409 `RULE_VIOLATION`(reason `AMBIGUOUS`)이다. Project 정보를 돌려주는 외부 응답에는 `projectId`와 `plmCode`를 함께 넣는다.
- 담당자용 View는 `PROJECT_ID`·`PLM_CODE`(·`PROJECT_NAME`)를 함께 보여 주고, 우리가 만드는 SQL은 Registration을 `PROJECT_ID`로 맞춘다.
- **임시 결정**: 전사 Milestone·Revision 후보·알람, Block/Label 목록, ADMIN Query 바인드 `:project_code`(옵션·Action·Health Check·Sync)는 지금처럼 PROJECT_CODE로 찾는다. 같은 코드의 Project는 이 데이터를 공유하며, 그런 과제는 담당자가 수동으로 처리한다. 전사·운영 데이터에 구분 방안이 생기면 이 부분을 다시 정한다([README.md](../README.md#미결-사항)).

ADR-0025의 "`PROJECT.PROJECT_CODE` UK"와 ADR-0027의 "우리 PROJECT_CODE는 UNIQUE이므로 둘째부터는 다른 코드를 쓴다"를 이 결정이 대체한다. 전사 행 연결과 등록 여부를 PLM_CODE로 판단하는 것은 그대로다.

## Considered Options

- **PLM_CODE를 유일 키로**: 기각. LOCAL Project는 PLM_CODE가 비어 있을 수 있다.
- **같은 코드의 제품은 다른 코드로 등록(지금 방식)**: 기각(사용자 결정). 사용자가 아는 코드와 달라지고, 그 Project에는 전사 Milestone이 없다.
- **외부 진입에서 키 여러 개를 우선순위로 처리**: 기각(사용자 결정). 서로 다른 Project를 가리켜도 오류가 나지 않는다.
- **`:project_name`·`:plm_code` 바인드 추가**: 보류. 대상 테이블에 그 열이 없어 지금은 쓸 곳이 없다.

## Consequences

- 같은 코드의 Project가 생기면, 코드만 보내던 System 페이지 팝업과 외부 조회 단건은 409를 받는다. 호출하는 쪽은 `projectId`·`plmCode`·`projectName`을 보내야 한다.
- 같은 코드의 Project는 Sync 대상 행을 서로 덮어쓰거나 지울 수 있고, Health Check·옵션 목록·Milestone이 같다.
- NickName을 바꾸면 `projectCode`+`projectName`으로 저장해 둔 외부 참조가 끊긴다. 바뀌지 않는 참조가 필요하면 `projectId`를 쓴다.
