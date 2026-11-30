# PM 화면은 영어, ADMIN 화면은 한국어

**배경**: PM 화면(S1, S3, S4, S5, S5-E, S12, S6)과 PM이 받는 메일을 영어로 써야 한다(사용자, 2026-11-27). ADMIN 화면은 부서원만 써서 한국어로 충분하다.

**결정**:
- PM 화면, PM 화면에 나오는 서버 메시지, 알람 메일, 등록 완료 메일은 영어다. ADMIN 화면(S7~S11)과 System Owner만 받는 메일(상태 체크 오류, Sync 멈춤)은 한국어다.
- 영어 문구를 코드에 바로 쓴다. i18n 라이브러리와 언어 전환은 두지 않는다.
- 두 쪽이 같이 쓰는 컴포넌트(상태 배지, 입력 폼, 값 출처 배지)는 영어다. S8 미리보기가 PM이 보는 모습과 같아야 하기 때문이다. antd locale은 앱 전체 `en_US`다.
- Registration Status 표시명은 Needs input(INCOMPLETE), Registered(IN_PROGRESS), Support ended(DONE), Deactivated(DEACTIVATED)다. Registration이 없는 곳은 Not added, 추천은 Needs adding이다. 상태 코드, API, DB는 바꾸지 않는다. [ADR-0032](0032-pm-wording-add-and-registered.md)의 흐름(추가 → 입력 필요 → 등록 완료)은 그대로이고 PM 화면의 표시 언어만 바뀐다.
- 문서 설명은 한국어로 두고, 인용한 화면 문구만 영어로 쓴다.

## Considered Options
- **react-i18next로 두 언어 지원**: 기각. 언어를 바꿀 요구가 없고, 모든 문구를 키로 옮기는 비용과 의존성이 늘어난다. 나중에 두 언어가 필요하면 이 결정을 다시 연다.
- **공용 컴포넌트를 언어 인자로 나누기**: 기각. S8 미리보기가 PM 화면과 달라지고, 같은 컴포넌트에 문구가 두 벌 생긴다.
- **ADMIN 화면까지 영어**: 이번 요청 범위 밖이다.
- **문서도 영어로**: 기각. 문서 규칙(한국어 + 영어 도메인 용어)과 기존 문서 전체를 바꾸게 된다.

## Consequences
- ADMIN 화면 안에 공용 컴포넌트와 antd 기본 문구만 영어로 섞인다.
- 조사 처리(`josa()`)는 PM 화면에서 없앴고, ADMIN 화면도 쓰지 않아 P9zze 5단계 뒤에 지웠다.
- 메일 제목이 바뀌어 받는 사람의 메일 필터를 다시 맞춰야 할 수 있다.
- 과거 단계 기록과 ADR의 한국어 문구는 고치지 않는다.
