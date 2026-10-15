# P3. Project · Revision · 허브

**결과**: 빈 볼륨에서 `make up`, `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 153 · DB 통합 150 · Frontend 122), `make e2e`(P0 5 + P1 4 + P2 5 + P3 4)가 통과했다.

**문서와 달라진 점**
- API 추가: `GET /projects?q=`(우리 Project 검색, 공통명·모든 Alias·코드, 최대 20건, 이름은 조회자 팀 표시명)(api.md).
- `GET /lookups`에 팀 목록(`V_HR_USER`의 팀)을 더했다. 관련 팀·팀별 과제명 저장 때 없는 팀 코드는 400이다(api.md).
- Project Code를 전사 코드로 바꾸면 SOURCE가 ERP, 전사에 없는 코드면 LOCAL이 되고, 우리 값은 덮어쓰지 않는다. 비교·재동기화 필드는 Project 이름·PLM 코드·PLM 이름·Product Type·BOI 코드다(spec.md, api.md).

**구현 메모**
- Revision 이름 정규화·표시명·전사 차이 계산은 `app/engine/project_rules.py`(순수 함수), 허브 조합은 `app/services/hub.py`다. 전사 Milestone은 전사 Revision 이름을 같은 방식으로 정규화해 맞춘다(`Evt 1` → `EVT1`).
- `erpDiff`는 SOURCE가 ERP인 Project만 계산한다.
- 쿼리 테스트 실행은 샘플 Project·Revision을 고르면 `:project_code`·`:revision`을 바인딩한다(P1에서 미룬 것). `:item_name`·`:in_*`는 P5의 샘플 Registration에서 채운다.
- 팀별 과제명 입력 칸은 모든 팀이 아니라 관련 팀, 이미 과제명이 있는 팀, [다른 팀 과제명 추가]로 고른 팀만 보여준다(팀 수가 많을 수 있음).
- seed에 화면 확인용 A칩(PRJ1, EVT0·EVT1, 관련 팀 SoC개발팀·검증팀, 검증팀 Alias "A칩")과 Product Type별 Milestone 체계가 다른 전사 Project 4건(PRJ1~PRJ4)을 넣었다.
- E2E는 전사 stub 값을 바꿀 때만 DB에 직접 쓴다(`e2e/helpers/db.ts`의 `execute`, stub 테이블 전용).
- 값이 있는 Project 확장 속성 정의는 삭제할 수 없다(409, 사용 중지를 안내). P1에서 미룬 규칙이다.

**남은 일**
- Project·Revision 삭제 규칙(요청자가 지울 수 있는 Registration만 있을 때, `dryRun`)과 Revision 추가·삭제·MTO 변경 시 상태 재계산은 P4에서 만든다. 지금은 조건 없이 지운다.
- "종료 제안" 배지는 P7, Revision 추가 시 PR Default System 자동 등록도 P7이다.
- 허브의 공통 System 칩·Revision 매트릭스 칸은 P4(등록 건), P7(추천)에서 채운다.

**다음 단계 전에 정할 것**: D7(테스트용 날짜 고정, 추천 `POST /internal/dev/clock`)은 P4 전에 정해야 한다.
