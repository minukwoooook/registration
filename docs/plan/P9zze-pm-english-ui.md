# P9zze. PM 화면 영어 전환

**목표**: PM이 쓰는 화면(S1, S3, S4, S5, S5-E, S12, S6과 상단 메뉴), PM 화면에 나오는 서버 메시지, PM이 받는 메일(알람 `[등록 알림]`, 등록 완료 `[등록 완료]`)의 문구를 영어로 바꾼다(사용자 요청, 2026-11-27). ADMIN 화면(S7~S11)과 System Owner만 받는 메일(상태 체크 오류, Sync 멈춤)은 한국어로 둔다. 결정은 [ADR-0040](../adr/0040-pm-screens-in-english.md).

**결정(사용자 확인 2026-11-27)**
1. i18n 라이브러리를 들이지 않고 영어 문구를 코드에 바로 쓴다. 언어 전환 기능은 없다.
2. PM 화면과 ADMIN 화면이 같이 쓰는 컴포넌트(상태 배지, 입력 폼, 값 출처 배지)는 영어로 통일한다. S8 미리보기는 PM 화면과 같게 보인다. antd locale은 앱 전체 `en_US`다.
3. 포함: S5-E 팝업 진입, 알람 메일, 등록 완료 메일. 제외: ADMIN이 S8에서 정의한 데이터(System 이름, Input 라벨, 도움말, Action 이름)는 데이터라 바꾸지 않는다.
4. 문서 설명은 한국어로 두고, 인용한 화면 문구만 영어로 바꾼다.
5. 문구는 검토 목록 440건(사용자 확인 2026-11-27)을 따른다. 핵심 용어는 [CONTEXT.md](../../CONTEXT.md)의 화면 표시명(영어)에 둔다. 사용자가 고친 것: Project 공통 → `Per Project`, 기한 → `D-{n}` / `D+{n}` / `D-day`, 더 보기 → `Show more`.

**범위**
- 문서: `CONTEXT.md`(화면 표시명), `docs/ui/screens.md`(S1·S3·S4·S5·S5-E·S6·S12의 인용 문구), `docs/spec.md`(추천 사유 문구, 빈 칸 문구, 알람·등록 완료 메일 본문), `docs/ui/style.md`(상태 표시 문구), `docs/api.md`(바뀌는 오류 메시지 예시), ADR-0040(ADR-0032의 한국어 표시명 결정은 PM 화면에서 대체).
- 프론트엔드: `app/`(PM 메뉴, 레이아웃 오류, 떠나기 확인), `components/`의 PM 사용 파일, `features/{overview,projects,registrations,embed,systemView,health}`, `main.tsx` locale. PM 화면에서 `josa()` 사용을 없앤다(ADMIN 화면도 쓰지 않아 5단계 뒤에 파일을 지웠다).
- 백엔드: PM 화면 API의 오류 `message`, Checkbox Action·Health 결과 메시지, `services/alarms.py`, `engine/ready_mail.py`, `services/ready_mail.py`.
- 제외: ADMIN 전용 파일(`QueryEditor`, `SampleProjectPicker`, `queryRejection`, `bindPreview`, `features/systems`, `features/settings`, `features/defaults`, `features/graph`, `AdminLayout`), ADMIN API 메시지, Owner 메일. 상태 코드·API 모양·DB는 바뀌지 않는다.

**진행 순서**(화면마다 문서 → 코드 → 테스트 → 확인 한 묶음)
1. 공통: CONTEXT.md 표시명, `statusText`·`heatText`·`recommendText`·`StatusBadge`·`HealthBadge`·`SourceBadge`·`PredecessorBadges`·`InputRenderer`, 메뉴·레이아웃, locale.
2. S1 → 3. S3 → 4. S4·S5 → 5. S5-E → 6. S12 → 7. S6.
8. 백엔드 메시지와 메일 2종.
9. E2E 문구 selector 정리, 전체 확인.

**완료 기준**
- PM 화면을 렌더링하면 한국어 글자가 보이지 않는다. 화면마다 테스트 하나가 렌더링한 `document.body.textContent`와 접근 가능한 이름에 한글이 없음을 단언한다(데이터로 받은 한글 System 이름은 테스트 데이터에서 영어로 둔다).
- ADMIN 화면 문구는 그대로다(ADMIN 화면 테스트가 기대 문구를 바꾸지 않고 통과. 공용 컴포넌트에서 온 문구만 예외).
- 바뀐 문구는 검토 목록과 같다. 상태 표시명은 Needs input / Registered / Support ended / Deactivated / Ended incomplete / Not added / Needs adding.
- 기한 표시는 `D-{n}`(남음), `D+{n}`(지남), `D-day`(오늘).
- 알람 메일과 등록 완료 메일의 제목·본문이 영어다(링크·수신자·발송 횟수는 그대로).
- 서버 오류 메시지가 PM 화면에 영어로 나온다(`code`·`fields`·HTTP 상태는 그대로).
- 기존 동작 테스트는 기대 문구만 바뀌고 모두 통과한다. 테스트를 빼거나 약하게 만들지 않는다.
- 1440 / 1100 / 820px에서 버튼·배지·열 머리가 넘치거나 세로로 쪼개지지 않는다.

**테스트**
- 문구만 바뀌는 곳은 presentation-only 규칙: 새 테스트 없이 기존 기대 문구를 고친다.
- 새로 넣는 것: 화면별 한글 없음 단언(위), `recommendText`·`overviewTasks`의 `D-{n}`/`D+{n}`/`D-day` 경계(0, 1, -1일), 조사 제거로 바뀐 문장 조립(PredecessorDialog, SystemAddPage 선행 안내, EmbedEntryPage, RegistrationPage 삭제 확인), 메일 제목·본문(`tests/db`의 알람·등록 완료 메일 테스트 기대값).

**위험**
- 영어가 한국어보다 길어 820px에서 버튼·Segmented·열 머리가 넘칠 수 있다. 화면마다 3폭에서 확인한다.
- 공용 컴포넌트를 통해 S8 미리보기와 ADMIN 화면 일부가 영어로 섞인다(결정 2).
- E2E 39개 파일이 한국어 문구로 요소를 찾는다. 화면 순서대로 함께 고친다.
- 메일 제목이 바뀌면 받는 쪽의 메일 필터가 맞지 않을 수 있다. 회사 적용 전에 공지한다.
- 배포 순서 제약 없음. 되돌리기는 커밋 되돌리기다(DB 변경 없음).

**검증**: 화면마다 `verify.py focused`, 백엔드는 관련 `tests/db`(알람, 등록 완료 메일, registrations, embed), Playwright MCP 3폭 확인. 단계 완료 때 `verify.py full`과 `make e2e`.
