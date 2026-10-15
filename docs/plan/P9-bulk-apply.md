# P9. 버전 일괄 적용 · System 기준 화면 · 담당자 View

**목표**: 버전 전환, 여러 Registration 비교, System 담당자에게 주는 SQL 인터페이스를 완성한다.

**DB** (`V011`)
- `V_REG_SUMMARY`, `V_REG_VALUE`(`SUPPORT_END_EFF`, `IN_VERSION_YN`, 삭제 Item 제외, `UPDATED_AT` 규칙).
- 담당자 계정 권한 부여 SQL 템플릿(로컬에서는 테스트용 계정 하나로 확인).

**Backend**
- `apply-preview`·`apply`: 버전 포인터 변경, 새 Input 기본값 채움, link sync, 재계산(`VERSION_APPLY`), Checkbox 유지. 따르는 Registration이 0건이 된 옛 버전은 RETIRED(적용·Registration 삭제·발행 직후 검사).
- `GET /systems/{id}/registrations`, `GET /systems/{id}/compare`(Input Key 맞춤, 최신 라벨, "해당 버전에 없음", Item 이름 매칭, `diff`).
- `GET /admin/systems/{id}/pivot-sql`.
- **`recompute-status` 작업**(모든 Registration, `DATE`).
- S7 등록 수(진행/전체) 열.

**Frontend**
- S8 버전·일괄 적용 탭(현재 → 적용 후, 사유, 대상 선택, 적용 후 INCOMPLETE 건수), 발행 직후 이 탭으로 이동. PIVOT SQL 탭([복사]).
- S12 등록 목록(Input 열 선택을 브라우저에 기억, 체크 후 [선택 비교])과 값 비교(기준 열 전환, 차이 강조, [차이만 보기]).
- S1 System 필터의 [값 비교], S5 [다른 등록과 비교], S6 열 머리에서 S12로 이동 연결.

**통합 테스트**
- v2에서 필수 Input 하나(기본값 있음)를 추가하고 하나를 빼서 발행한다. 미리보기가 현재 → 적용 후 상태를 보여주고, 적용하면 버전이 바뀐다. 빠진 Input의 값은 `V_REG_VALUE`에 `IN_VERSION_YN='N'`으로 남는다. v1을 따르는 건이 없으면 RETIRED다.
- 세 Project의 Registration을 비교하면 기준과 다른 칸이 강조되고, 한쪽에만 있는 Item은 "Item 없음"이다.
- 복사한 PIVOT SQL을 담당자 계정으로 실행하면 가로형 결과가 나온다.
- 오늘을 이동시켜 `recompute-status`를 실행하면 기간이 끝난 건이 DONE이 되고 이벤트 이력(`DATE`)이 남는다.

---
