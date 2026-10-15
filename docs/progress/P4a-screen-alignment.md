# P4a. 화면 시안 정렬

**결과**: 빈 볼륨에서 `make up`, `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 185 · DB 통합 185 · Frontend 159), `make e2e`(P0 5 + P1 4 + P2 5 + P3 4 + P4 6)가 통과했다. S3·S4·S5·S7·S8·S11을 Playwright로 캡처해 캔버스 보드(F3·F4·F5·A1·A3·A4·A12)와 비교했다.

**문서와 달라진 점**
- 구현 계획에 "각 단계의 화면은 캔버스 시안 보드를 기준으로 구현한다"는 규칙과 P4a 단계를 더했다(implementation-plan.md).
- `system-candidates` 응답에 설명(`description`)과 담당자 이름(`ownerNames`)을 더했다(api.md). S4 표의 설명·담당 열에 쓴다.

**구현 메모**
- 색·글꼴·크기는 `frontend/src/app/theme.ts` 한 곳에 있다(`C` 토큰 + Ant Design 테마). 글꼴은 `@fontsource/ibm-plex-sans-kr`·`@fontsource/ibm-plex-mono`로 번들한다.
- 상태 배지는 둥근 알약, 허브 칩은 모양 기호(●/◐)와 System 이름을 함께 쓴다(`StatusBadge chip`). 값 출처 배지는 `SourceBadge`, 필수 누락 칸은 주황 테두리와 "필수 입력" 안내다.
- S3 Revision 열 머리(이름·MTO·Milestone·메뉴)는 System × Revision 표의 머리 행이다. MTO·Milestone 날짜는 시안처럼 `26-07-22`로 줄여 보여준다.
- S4는 표에서 라디오로 고르고 오른쪽 등록 계획 패널의 [다음]으로 입력 단계에 간다. 허브 칸에서 오면 Revision이 미리 골라져 있다.
- Project 정보 카드의 [코드 변경] [종료로 전환] [Project 삭제]는 ⋯ 메뉴로 옮기고, 관련 팀·팀별 과제명은 [관리] 링크로 연다.
- ADMIN 화면은 제목 줄("System 관리" + 전환 버튼 + 화면별 동작)을 함께 쓴다. 화면의 검색·버튼은 `AdminToolbar`로 제목 줄에 넣는다. S8 안에서는 전환 버튼 대신 [← System 목록]과 System 헤더를 보여준다.
- 문구는 문서 용어를 따랐다: 시안의 "게시"는 "발행", "누락 N"은 "입력 필요 N".

**남은 일**
- 시안의 뒤 단계 요소: S3 추천 행·기본 System 칩(P7), S4 추천 카드·선행 확인(P6·P7), S5 선행 배지·[다른 등록에서 불러오기]·[변경 이력](P5·P6), S7 등록 수·기본 적용·상태 체크 열(P7·P8·P9).
- S8 입력 정의 미리보기는 시안의 2열 격자가 아니라 한 열이다. 기능은 같아서 그대로 두었다.

**다음 단계 전에 정할 것**: 없음.
