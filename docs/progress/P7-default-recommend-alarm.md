# P7. Default System · 추천 · 알람 · 등록 현황

**결과**: 빈 DB에서 `make db-reset`(두 번), `make lint`, `make test`(Backend 단위 288 · DB 통합 345 · Frontend 304), `make e2e`(P0~P6 40 + P7 5 = 45)가 통과했다. S1을 Playwright로 열어 캔버스 F1과 배치를 비교했다.

**문서와 달라진 점** (사용자 결정, spec·api·erd·screens·architecture에 반영)
- P System 알람의 기준은 **이 Project에 추가된 Revision** 중 그 Milestone 날짜가 가장 이른 것이다. Revision이 없으면 알람도 없다.
- 추천 사유는 객체 `{ kind, milestone, daysLeft, predecessors }`다. 허브의 `recommendedOnly`는 `revisionMatrix`와 같은 모양(Revision별 칸)이고, 행에 `predecessors`·`defaultSystem`, 카드에 `closeSuggested`를 더했다.
- S1 추천 수는 추천 칸 수(알람 추천 포함)이고, 곧 등록 필요는 그중 알람이 도래한(기한 지남 포함) 칸이다.
- API 추가: `GET /admin/systems/{id}/default-ptypes`(`missingPredecessors` 포함), `GET /admin/default-ptypes`, `GET /admin/product-types/{code}/milestones`, apply-existing의 `{ systemIds? }`, 알람 규칙의 `nextSend`, `/lookups`의 `systems`(S1 System 필터), `/overview?view=system`의 `systemRows`. 내부 작업은 토큰이 틀리면 401, `milestone-alarm` 응답은 `{ sent }`.
- `ALARM_RULE`에 UK(System, Product Type, Milestone). 메일 링크 앞부분은 `MAIL_LINK_BASE` 설정(로컬은 dev-shell).

**구현 메모**
- 추천·알람 단계·다음 발송·종료 제안은 `app/engine/recommend.py`(순수 함수), 사실 모으기는 `app/services/recommendations.py`(허브·S4·S1·알람 작업이 함께 씀)다. 기본 구성은 `services/defaults.py`, 알람 규칙과 작업은 `services/alarms.py`, 메일 adapter는 `app/mail.py`(INSERT 한 곳), S1은 `services/overview.py`다.
- 자동 등록은 `registrations.create`를 거치므로 Link·Prefill·기본값·상태가 일반 등록과 같다. 자동 등록의 `:user_id`·생성자는 Project·Revision을 만든 사람, 기존 Project 적용은 적용한 ADMIN이다.
- S10 "기본값 없는 필수 Input"은 공통 Section에서 기본값과 Link/Prefill이 모두 없는 필수 Input 수다.
- Frontend: S1 `features/overview`(필터·정렬·스크롤은 URL, `app/overviewReturn`이 sessionStorage로 허브의 [← 등록 현황] 주소를 기억), 추천 칩 `RecommendChip`, S8 `DefaultsTab`, S10 `features/defaults`, 공용 `ApplyExistingDialog`. 스크롤 컨테이너는 `AppLayout`의 `data-scroll-root`다.
- E2E는 테스트마다 Product Type을 stub에 새로 만들어 기본 구성이 다른 테스트에 영향을 주지 않게 한다.
- backend 컨테이너를 다시 만들면 frontend(vite 프록시)도 재시작해야 API가 404가 되지 않는다.

**남은 일**
- 매일 상태 재계산 `recompute-status`는 P9. S1의 [값 비교 →]·System 이름 링크(S12)는 P9라 비활성이다.
- `db/tools/**/__pycache__/*.pyc`가 git에 추적되어 있어 테스트를 돌리면 바뀐다(커밋에서 제외, 정리 여부는 미정).

**다음 단계 전에 정할 것**: D6(전체 Health Check 진행률 저장, 추천 `JOB_RUN` 테이블)은 P8 전에 정해야 한다.
