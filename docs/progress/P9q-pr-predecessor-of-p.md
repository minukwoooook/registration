# P9q. PR 선행 → P 후행 등록 안내 · 선행 배지 개선

계획: [plan/P9q-pr-predecessor-of-p.md](../plan/P9q-pr-predecessor-of-p.md)

## 한 일
- 단계 등록과 문서 반영(2026-10-21): 계획 파일, `implementation-plan.md`, `progress.md` 행, CONTEXT, spec(선후행 관계, 남은 일 패널, 순차 등록, 새 절 「PR 선행 → P 후행」, 추천 규칙 3·4), api, erd, screens(S3·S4·S5·S8), [ADR-0029](../adr/0029-pr-predecessor-of-p-guidance-only.md).

- 백엔드(TDD, 2026-10-21): PR→P 선행 지정 허용(`services/predecessors.put`); Draft `LINK_PR_TO_P`(`DraftContext.pr_predecessor_codes`); Scope 변경은 PR→P Input 연결만 409(`check_scope`, `detail` = 연결 원본); registration-plans 노드를 (System, Revision)으로, `noRevision`; form·new-form·system-candidates 선행에 `description`·`scope`·`available`·`unavailableReason`·`revisions`(`unavailable_reason()` 공유); 추천 3번 PR→P(어느 Revision에든), 4번 `PREDECESSOR_OF_REGISTERED`(`successors`, S1 dueSoon엔 안 셈); 알람 메일의 PR→P 선행 Revision별 줄과 S4 링크. Default System 경고는 Scope와 무관해 변경 없음. 새 테스트 파일 `tests/db/test_pr_predecessor_api.py`. unit 398, db 527 통과, `make lint` 통과, `make gen-api` 반영.
- 이 세션에서 테스트 파일을 Bash heredoc으로 한 번 고쳤다가 되돌리고 Edit로 다시 썼다(규칙 위반, 결과물은 Edit로만 작성됨).

- 프론트(TDD, 2026-10-21): `PredecessorBadges`(`선행 시스템:` 라벨, 이름 툴팁 = 설명, 미등록 `+ 추가` → S4, S4 입력 단계 `addable={false}`는 `추가 전`, 등록할 수 없음, PR→P 집계 `n/N 등록 ▾` + Revision별 팝오버); S4 `plan`을 `systemId:revisionId` 단계로(옛 형식은 URL Revision으로 해석), 단계별 [이 System 제외], 단계 ✓는 hub 기준(`registeredIn`, 생성 때 hub 무효화), 선행 확인 Revision별 체크박스와 `noRevision` 안내, 추천 카드 접기(기본 접힘, `reg-fold`), 카드의 PR→P 선행 `n/N 등록`; S5 미등록 Revision 안내 줄(DONE·DEACTIVATED·등록 불가면 없음); 허브 남은 일 추가 필요에 선행 줄(`daysLeft: null`, `data-due="predecessor"`, 주황 일반 글씨, 제목 문구 변경); `reasonText`의 `PREDECESSOR_OF_REGISTERED`; PropertyPanel은 P System에서 PR 선행을 후보에서 빼고 안내; DepsTab "등록 안내 전용 · 연결 불가", 각주에서 PR→P 금지 문구 삭제; `LINK_PR_TO_P` 라벨. 테스트 픽스처에 `successors`·선행 새 필드(`PRED`, `test/projectFixtures.ts`). Vitest 556 통과, `make lint` 통과.

- 조사(사용자 결정, 2026-10-21): `components/josa.ts`(한글 끝소리, 영문 약어·단어·숫자 추정)로 S5 안내 줄·툴팁과 S4 Revision 없음 안내의 이/가·은/는을 이름에 맞춘다.
- 브라우저 확인(2026-10-21, 사용자 승인): 임시 System `TMP_POM`(PR)·`TMP_PORTAL`(P)과 Project `TMPQ`로 S5(배지·팝오버·안내 줄·바로 가기), S4(선행 확인 Revision별, 추천 접힘), 허브 남은 일, ADMIN 선후행 탭을 1440/1100/820에서 확인(가로 넘침 없음, 콘솔 오류 없음). 사용자가 같은 임시 System으로 Project 2에 만든 Registration 58·59까지 사용자 지시로 함께 삭제했다.
- e2e(2026-10-21, 사용자 승인): `make db-snapshot` 후 실행, 끝나고 `make db-load-snapshot`으로 복원, 추적되는 `snapshot.sql`은 커밋된 내용으로 되돌림. 새 `e2e/p9q/pr-predecessor.spec.ts` 2개 통과. 전체 75개 중 2개 실패: p9b(추천 카드 기본 접힘 때문, 테스트에서 펼치도록 수정 후 통과), p7 `milestone-alarm`(P9p 입력 완료 메일까지 세어 4통, P9q와 무관).

- p7 e2e 수정(사용자 결정, 2026-10-21): `mails()`가 `[등록 알림]` 제목만 센다. 스냅샷 → p7 5개 통과 → 복원.

- 단계 완료(사용자 확인, 2026-10-21): progress 상태 `완료`, 커밋, `p9q-done` 태그.

## 남은 일
- 없음.
