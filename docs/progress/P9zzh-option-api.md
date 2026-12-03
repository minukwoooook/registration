# P9zzh. 옵션 출처 API

계획: [plan/P9zzh-option-api.md](../plan/P9zzh-option-api.md)

## 한 일
- 2026-12-03: 계획 작성과 단계 등록.
  - 사용자와 정한 것: 사전 정의 방식, 화면 이름 "API로 가져오기", Jira 연결은 Backend 설정, Jira 선택은 Input마다 고정 또는 Jira 목록 Input 참조, 여러 Jira는 User Defined Item별 Input Group, 상한 없음, 포함 일치 필터, 저장 때 재확인, Jira DC 10.3 이상과 `/rest/api/2/project/{key}`의 `issueTypes`.
  - 리뷰 두 번을 반영했다.
    - 입력 폼(`InputForm.tsx`)과 S8 미리보기 경로
    - 저장 재확인 조건
    - 후보 목록 갱신 규칙
    - 저장 안에서 결과 재사용과 연결별 실패 기억
    - 목록 조회 중 DB 연결 놓기
    - 되돌리기 절차

- 2026-12-03: 설계 문서 수정(사용자 확인).
  - [spec.md](../spec.md): Input 타입 표, 입력 폼 → 목록에서 고르는 칸, 기본값 출처, 새 절 [옵션 API](../spec.md#옵션-api), 저장 재확인.
  - [erd.md](../erd.md): `option_source`에 `API`, `option_api_key`, `option_api_param.<name>`.
  - [api.md](../api.md): `GET /admin/option-apis`, `POST /admin/option-apis/test`, `/runtime/options`, 502 `OPTION_API_FAILED`, Draft 오류(`JIRA_REF_NOT_LIST` 등), 저장 오류 설명.
  - [screens.md](../ui/screens.md): S8 선택지 설정의 API 출처, 기본값 출처, 설정 요약, 미리보기, S5 목록 칸과 Dropdown 필터.
  - [architecture.md](../architecture.md): option APIs 모듈, Jira 옵션 API 연결 환경 변수.
  - `CONTEXT.md`: 옵션 API 용어. [ADR-0042](../adr/0042-predefined-option-apis.md)와 ADR 목록.
  - [progress.md](../progress.md) 열린 항목: `V027` 적용 순서, Jira 연결 환경 변수.

## 확인
- `verify.py quick` PASS(3/3, 문서만 바뀜).
- 회사 Jira 응답 모양(사용자 확인 2026-12-03): `/rest/api/2/project` 항목에 `key`·`name`·`archived`, `/rest/api/2/project/{key}`의 `issueTypes[]`에 `name`·`subtask`가 있다.

## 남은 일
- 테스트 먼저(Draft 검증, 저장 재확인), 그다음 구현.

## 다음 할 일
- 테스트 먼저: Draft 검증(`tests/unit`)과 저장 재확인(`tests/db`)의 Red를 확인한 뒤 구현한다.
