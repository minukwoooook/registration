# P4a. 화면 시안 정렬

**목표**: P1~P4에서 만든 화면을 캔버스 시안(screens.md)에 맞춘다. 업무 규칙과 API 규칙은 바꾸지 않는다. 이후 단계는 처음부터 시안 기준으로 만든다.

**공통**
- 디자인 토큰 한 곳(`frontend/src/app/theme.ts`)을 Ant Design `ConfigProvider` 테마로 쓴다: 글꼴 IBM Plex Sans KR · IBM Plex Mono(코드 값), 포인트 `#1d4fa3`, 바탕 `#f4f5f7`, 카드·표 선 `#dde1e6`, 글자 `#1d232b`, 기본 13px, 입력·버튼 모서리 6px, 카드 8px. 글꼴은 npm 패키지로 번들한다(사내망에서 Google Fonts를 못 쓸 수 있음).
- 상단 메뉴: 높이 52px, 선택 메뉴는 파랑 글자 + 밑줄, 오른쪽에 "이름 · 팀".
- Registration Status 배지(둥근 알약): 지원 중 파랑 채움, 입력 필요 연주황 + 주황 테두리, 완료 회색, 비활성 점선 취소선. System 칩은 모양 기호(●/◐)와 이름을 함께 쓴다.
- 값 출처 배지: 기본값(보라), Link(파랑). 필수 누락 칸은 주황 테두리와 "필수 입력" 안내.
- 단계 표시: 원형 번호(완료 ✓ 채움, 현재 테두리, 남은 단계 회색)와 연결선, Revision·System 개수.
- 문구는 CONTEXT.md·screens.md의 용어를 따른다(시안의 "게시"는 "발행").

**화면**
- S3: Project 정보 카드(이름·코드·Product Type·진행 상태 한 줄, 메타 한 줄), 공통 System 칩, Revision별 System 표(열 머리 = Revision 이름·MTO·Milestone과 메뉴, 마지막 열 [+ Revision 추가], [System 찾기], 빈 칸 `+ 추가`).
- S4: 제목 "System 추가"와 Project/Revision, 이름 검색, [전체 | 내가 담당] 전환과 Scope 선택, 전체 System 표(선택 라디오 · System · 설명 · 담당 · 이 Revision 상태, 등록된 행은 흐리게), 오른쪽 등록 계획 패널(선택한 System → Project/Revision, PR System이면 Revision 선택, [다음]). 추천 카드와 선행 확인은 P6·P7. 이를 위해 `system-candidates`에 설명과 담당자 이름을 더한다.
- S5: 헤더 한 줄(System · Project/Revision · 상태 · 버전), 지원 기간 한 줄("비우면 MTO …"), 공통 Section은 3열 격자 카드, Sub Category Section 카드(제목 · 타입 · 최소 개수 · Item 수)와 Item 행(▶ 이름 · 상태 배지 · 값 요약, 펼치면 3열 격자), 하단 오른쪽 [저장].
- S7: 제목 "System 관리" + ADMIN 전환 버튼 + 이름 검색 + [+ System], 시안의 표 열.
- S8: [← System 목록], 헤더(이름 · Code · Scope · 담당 · 등록 수 · 발행 버전), Draft 줄(연주황 바탕), 탭 모양, 기본 정보 2열 폼.
- S11: 제목과 전환 버튼, 탭 모양.

**통합 테스트**: 컴포넌트 테스트는 바뀐 문구·동작에 맞춰 먼저 고친다. P0~P4 E2E가 모두 다시 통과한다(S4 선택 방식이 바뀌므로 P4 시나리오는 새 흐름으로 고친다). Playwright로 각 화면을 캡처해 시안과 비교한다.

---
