# P7. Default System · 추천 · 알람 · 등록 현황

**목표**: 자동 등록과 추천, Milestone 알람, 그리고 이것들을 모아 보여주는 S1을 완성한다.

**DB** (`V009`)
- `PTYPE_DEFAULT_SYS`, `ALARM_RULE`, `ALARM_RULE_DAY`, `NOTI_LOG`.

**Backend**
- 기본 구성: `default-ptypes`, `product-types/{code}/defaults`, `apply-existing` 미리보기·적용.
- Project 생성 시 P Default System, Revision 생성 시 PR Default System 자동 등록(ORIGIN `DEFAULT_SYS`, `:user_id`는 생성자). 미발행·사용 중지 System은 건너뜀.
- **추천 엔진**: 기본 System 미등록, 알람 도래, 등록된 System의 후행(Scope 조합 규칙, DEACTIVATED 선행 제외). 종료 Project·사용 중지·미발행 제외, DEACTIVATED 등록은 등록됨으로 봄.
- 알람 규칙 CRUD, 알람 도래 계산(PR은 해당 Revision, P는 가장 이른 Revision의 Milestone), **`milestone-alarm` 작업**(가장 작은 N 하나, `NOTI_LOG` UK, 수신자 규칙, 수신자 팀 Alias, 딥링크).
- 메일 adapter(D8), 내부 API 토큰 검사, `scripts/run-job.sh`.
- `GET /overview`(Project·System 보기, 알림 줄, System 필터 열, 개수 정렬용 값), 허브의 추천 행·`recommendedOnly`, system-candidates의 추천 사유, "종료 제안" 배지.

**Frontend**
- S1 등록 현황: Project 기준·System 기준 보기, 전체(기본)/내 팀, 진행 중/전체, System 필터와 상태 열, 검색, 알림 줄 칩(입력 필요 → S5, 곧 등록 필요 → S4). 필터·정렬·스크롤을 URL에 보관하고 허브의 [← 등록 현황]으로 복원.
- S3 추천 칩(점선 + 사유), S4 추천 카드와 [추천 | 전체 | 내가 담당].
- S8 기본 적용·알람 탭(선행 누락 경고, 기존 Project 적용, Alarm Rule 표와 D-N 칩, 다음 발송 예정), S10 기본 구성.

**통합 테스트**
- SoC 기본 System으로 JIRA(P)와 DVFS(PR)를 지정한다. SoC Project를 만들면 JIRA가, Revision을 추가하면 DVFS가 자동 등록된다.
- 기본 목록에 System을 추가해도 기존 Project에는 자동 반영되지 않는다. [기존 진행 중 Project에 적용] 미리보기 후 적용하면 등록된다.
- 규칙(ML2, 30/14/7)을 만들고 오늘을 ML2 10일 전으로 고정해 작업을 실행하면, 수신자마다 D-14 메일 1건이 들어간다. 다시 실행해도 늘지 않는다. 등록해서 IN_PROGRESS가 되면 멈춘다.
- S1에서 알림 칩과 추천 수가 보이고, 칩을 누르면 올바른 화면으로 간다. 허브에서 [← 등록 현황]을 누르면 필터·정렬·스크롤이 복원된다.
- 종료한 Project는 추천과 알람에서 빠진다.

---
