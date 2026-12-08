# 우리 Project는 PROJECT_CODE 단위, 연결된 전사 행은 PLM_CODE로 찾는다

> **일부 대체됨**: "`PROJECT.PROJECT_CODE` UK"는 [ADR-0044](0044-project-code-not-unique.md)에서 (PROJECT_CODE, NickName) 조합의 유일로 바뀌었다.

**배경**: 실제 전사 Project Table에서 PROJECT_CODE는 유일하지 않다. 같은 Project의 변형(이름 등이 다른 행)이 같은 PROJECT_CODE로 여러 행 있고, 유일한 값은 PLM_CODE다. 앱은 "PROJECT_CODE 하나 = 전사 행 하나"를 전제로 했기 때문에 두 가지가 깨졌다. 전사 검색 목록이 PROJECT_CODE를 항목 key로 써서 key가 겹치면 검색 결과와 다른 항목이 보였고, Hub 비교·재동기화는 같은 코드의 행 중 아무 행과 비교했다.

**결정**:
- 우리 Project의 단위는 그대로 PROJECT_CODE다(`PROJECT.PROJECT_CODE` UK, 전사 Milestone 연결, 사용자가 익숙한 값). 같은 코드의 변형은 한 Project다.
- 우리 Project와 연결된 전사 행은 우리 `PROJECT.PLM_CODE`와 같은 PLM_CODE의 행이다. Hub 비교와 재동기화는 그 행과만 한다. 그 행이 없으면(PLM 코드를 비웠거나 고쳤을 때) 비교하지 않고 "전사에서 PLM 코드를 찾을 수 없음"을 안내한다.
- PLM 코드는 연결 키이므로 비교·재동기화 필드에서 뺀다.
- 전사 검색은 행마다 한 항목이다. 같은 코드의 행은 나란히 보이고, PLM 코드로 구분한다. 고른 행의 값으로 등록 폼을 채운다.
- "전사에 있는 코드인가"(ERP 등록 검사, 코드 변경 시 SOURCE)는 PROJECT_CODE로 판단한다.
- 코드로 전사 행 하나를 돌려주던 `GET /erp/projects/{code}`는 없앤다(화면에서 쓰지 않고, 어느 행을 줄지 정할 수 없다).

## Considered Options

- **우리 Project 단위를 PLM_CODE로 바꾸기**: 기각. 변형은 같은 Project이고 System 등록도 코드 단위다. Registration, Milestone, 알람, 추천을 모두 다시 설계해야 한다.
- **연결용 컬럼(`ERP_PLM_CODE`)을 따로 두기**: 기각. 기존 데이터 채우기와 코드 변경 시 행 선택이 필요하다. 연 5~10건 규모에서는 PLM 코드 자체를 키로 쓰는 것으로 충분하다.
- **View에서 코드당 한 행만 남기기**: 기각. 변형마다 값이 달라 대표 행을 정할 기준이 없다.

## Consequences

- PM이 ERP Project의 PLM 코드를 고치면 전사 행과의 연결이 끊긴다. Hub가 이를 안내한다.
- 이미 등록된 Project도 저장된 PLM 코드로 바로 연결되므로 migration이 필요 없다.
