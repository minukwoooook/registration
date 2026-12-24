# 외부 조회 API 사용 안내

Registry의 등록 정보를 다른 부서 시스템에서 읽어 갈 때 쓰는 API입니다. 이 문서는 호출하는 시스템을 만드는 분께 전달하는 안내서입니다. API의 기준 문서는 [api.md → 외부 조회](api.md#외부-조회)이고, 그 내용이 바뀌면 이 문서도 함께 고칩니다.

## 한눈에 보기

- **읽기 전용**입니다. 이 API로는 아무것도 바꿀 수 없습니다.
- **System 단위**로 조회합니다. 호출할 때 System Code를 넘기면, 그 System이 지원하는 Project 목록과 입력된 값을 돌려줍니다. PR System이면 Revision 단위로 돌려줍니다.
- **API 토큰**으로 인증합니다. 호출하는 시스템(또는 개인)마다 Registry 담당자가 토큰을 발급해 드립니다. 토큰이 있으면 모든 System을 조회할 수 있고, 호출은 토큰별로 기록됩니다. 예전 공유 키는 전환 기간 동안만 받습니다.

| 하고 싶은 일 | 호출 |
|---|---|
| 이 System이 지원 중인 Project(·Revision)와 값 전체 받기 | `GET /ext/systems/{systemCode}/registrations` |
| 특정 Project(·Revision)가 등록되어 있는지 확인하기 | `GET /ext/systems/{systemCode}/registrations/{projectCode}?revision=` |
| 값의 키(Input Key)가 무엇을 뜻하는지 알기 | `GET /ext/systems/{systemCode}/inputs` |

## 호출 방법

- 주소: `https://<Registry 서버>/api/v1` 뒤에 위 경로를 붙입니다. 서버 주소는 Registry 담당자에게 확인하세요.
- 헤더: `Authorization: Bearer <API 토큰>`. `Bearer`는 대소문자까지 이 표기 그대로 씁니다.
- 응답은 UTF-8 JSON이고, 필드 이름은 camelCase입니다.

```bash
curl -H "Authorization: Bearer $REG_API_KEY" \
  "https://<Registry 서버>/api/v1/ext/systems/BUSCFG/registrations"
```

```python
import requests

BASE = "https://<Registry 서버>/api/v1"
HEADERS = {"Authorization": f"Bearer {REG_API_KEY}"}

r = requests.get(f"{BASE}/ext/systems/BUSCFG/registrations",
                 params={"status": ["IN_PROGRESS", "DONE"]},  # 여러 상태는 status를 반복
                 headers=HEADERS, timeout=30)
r.raise_for_status()
for reg in r.json()["registrations"]:
    print(reg["projectCode"], reg["revision"], reg["values"].get("jira_key"))
```

API 토큰은 코드나 저장소에 직접 적지 말고 환경 변수나 비밀 저장소에 두세요. 토큰을 잃어버렸으면 Registry 담당자에게 다시 받을 수 있습니다. 토큰이 새었으면 알려 주세요. 그 토큰만 폐기하고 새로 발급합니다.

## 1. 목록 조회

`GET /ext/systems/{systemCode}/registrations?status=&updatedSince=`

| 파라미터 | 설명 |
|---|---|
| `status` | 돌려받을 상태. 여러 번 줄 수 있습니다(`?status=IN_PROGRESS&status=DONE`). 주지 않으면 `IN_PROGRESS`만 돌려줍니다. |
| `updatedSince` | 이 시각 이후(같은 시각 포함)에 값·상태·지원 기간이 바뀐 건만 돌려줍니다. 형식은 `2026-11-30T09:12:44.512301`처럼 **시간대 없이** 줍니다. 아래 [증분 조회](#증분-조회)를 보세요. |

상태의 뜻:

| 값 | 뜻 |
|---|---|
| `INCOMPLETE` | 필수 입력이 아직 채워지지 않음 |
| `IN_PROGRESS` | 지원 중(등록 완료) |
| `DONE` | 지원 기간이 끝남 |
| `DEACTIVATED` | 담당자가 비활성으로 바꿈 |

응답 예:

```json
{ "system": { "systemCode": "BUSCFG", "systemName": "Bus Config", "scope": "PR", "systemGroup": "Verification" },
  "registrations": [
    { "projectCode": "ALPHA", "projectName": "Alpha", "revision": "EVT0",
      "status": "IN_PROGRESS", "missingCount": 0,
      "supportStart": "2026-10-01", "supportEnd": "2027-03-31",
      "versionNo": 3, "updatedAt": "2026-11-30T09:12:44.512301",
      "values": { "jira_key": ["ALPHA"], "regions": ["KR", "US"] },
      "items": [
        { "section": "blocks", "subcatType": "BLOCK", "name": "CPU",
          "values": { "owner_mail": ["a@samsung.com"] } } ] } ] }
```

| 필드 | 설명 |
|---|---|
| `system.scope` | `P`면 Project 단위, `PR`이면 Project·Revision 단위입니다. |
| `revision` | PR System이면 Revision 이름(예: `EVT0`), P System이면 `null`입니다. |
| `missingCount` | 아직 채워지지 않은 필수 입력 수입니다. |
| `supportStart`, `supportEnd` | 지원 기간(`YYYY-MM-DD`). 종료일을 따로 정하지 않았으면 Project의 PRA Date가 들어가고, 정보가 없으면 `null`입니다. |
| `versionNo` | 이 등록 건이 따르는 System 정의 버전입니다. |
| `updatedAt` | 값·상태·지원 기간이 마지막으로 바뀐 시각입니다(시간대 없음). |
| `values` | 공통 입력값. 키는 Input Key, 값은 **항상 문자열 배열**입니다. |
| `items` | Item(예: Block)별로 받는 입력. Item마다 `section`, `subcatType`, `name`, `values`가 있습니다. |

정렬은 Project Code, Revision 순이고, `items`는 Section, Item 이름 순입니다.

## 2. 단건 확인

`GET /ext/systems/{systemCode}/registrations/{projectCode}?revision=`

- 목록의 한 건과 같은 모양에 `system`이 더해져 옵니다. **상태와 관계없이** 돌려주므로, 지원 중인지는 `status`로 판단하세요.
- 등록되어 있지 않으면 404입니다.
- PR System이면 `revision`이 필요하고, P System이면 `revision`을 주면 안 됩니다(둘 다 400).
- Project Code는 대소문자를 구분합니다. Revision은 공백과 대소문자를 정리해 찾습니다(`evt 1` → `EVT1`).

## 3. 입력 정의 조회

`GET /ext/systems/{systemCode}/inputs`

`values`의 키가 무엇인지, 단일 값인지 다중 값인지 알려 줍니다. System의 최신 발행 버전 기준입니다. 발행된 적이 없으면 `versionNo: null`, `sections: []`입니다.

```json
{ "system": { "systemCode": "BUSCFG", "systemName": "Bus Config", "scope": "PR", "systemGroup": "Verification" },
  "versionNo": 3,
  "sections": [
    { "key": "common", "name": "Common", "subcatType": null,
      "inputs": [ { "key": "jira_key", "label": "Jira Project Key", "type": "TEXT", "required": true, "multi": false } ] },
    { "key": "blocks", "name": "Blocks", "subcatType": "BLOCK",
      "inputs": [ { "key": "owner_mail", "label": "Owner", "type": "TEXT", "required": false, "multi": false } ] } ] }
```

`subcatType`이 `null`인 Section의 값은 `values`에, 아닌 Section의 값은 `items`에 들어갑니다.

## 값을 다룰 때 주의할 점

- **값은 항상 배열입니다.** 단일 값 Input도 `["ALPHA"]`처럼 옵니다. 다중 값은 화면의 옵션 순서대로 옵니다.
- **값이 없는 Input은 키 자체가 없습니다.** `values["jira_key"]`처럼 바로 꺼내지 말고 없을 때를 처리하세요.
- System 정의에서 빠진 Input과 삭제된 Item의 값은 오지 않습니다.
- 다른 System에서 연결해 온 값(Link)도 포함됩니다.
- 목록과 값은 같은 시점에 읽은 것이라 서로 어긋나지 않습니다.
- Project Code나 Revision 이름이 바뀌면 이전 이름으로는 찾을 수 없습니다. 오래 보관한 코드로 단건 조회가 404가 나면 목록을 다시 받아 확인하세요.

## 증분 조회

매번 전체를 받기 부담스러우면 바뀐 것만 받을 수 있습니다.

1. 처음에는 `updatedSince` 없이 **모든 상태**(`status`를 4개 모두)로 전체를 받습니다.
2. 받은 응답의 `updatedAt` 중 가장 큰 값을 저장합니다.
3. 다음 호출에서 그 값을 **그대로** `updatedSince`로 넘깁니다. 같은 시각도 포함되므로 마지막 건이 다시 올 수 있습니다. `projectCode`(+`revision`)로 덮어쓰면 됩니다.

주의:

- 시각은 Registry DB 서버의 시각이고 시간대가 없습니다. 내 시스템의 현재 시각을 넘기지 말고, **응답에서 받은 `updatedAt`을 넘기세요.** `+09:00`이나 `Z`처럼 시간대를 붙이면 400입니다.
- `status=IN_PROGRESS`만 요청하면 DONE이나 DEACTIVATED로 바뀐 건이 빠져서, 지원이 끝난 건을 알 수 없습니다. 증분에서는 모든 상태를 요청하세요.
- 삭제된 등록 건은 증분으로 알 수 없습니다. 하루 한 번처럼 가끔은 전체를 다시 받아 맞추세요.

## 오류

오류 응답은 모두 같은 모양입니다.

```json
{ "code": "VALIDATION_FAILED", "message": "Give updatedSince without a time zone",
  "fields": [ { "field": "updatedSince", "reason": "HAS_TIME_ZONE" } ] }
```

| HTTP | `code` | 경우 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | 알 수 없는 `status`, 잘못된 시각 형식, 시간대가 붙은 `updatedSince`, PR System에 `revision` 없음, P System에 `revision` 있음 |
| 401 | `UNAUTHENTICATED` | 토큰이 없거나 틀림, 폐기되었거나 만료됨 |
| 404 | `NOT_FOUND` | 없는 System Code, 등록되지 않은 Project·Revision |

401이 나면 토큰과 `Bearer ` 표기를 먼저 확인하고, 그래도 나면 Registry 담당자에게 토큰이 유효한지 물어보세요. 사용 중지된 System도 조회할 수 있으므로, 404는 System Code가 틀렸거나 등록 건이 없다는 뜻입니다.

## 문의

토큰 발급, 서버 주소, 새로 필요한 조회는 Registry 담당자에게 문의하세요.
