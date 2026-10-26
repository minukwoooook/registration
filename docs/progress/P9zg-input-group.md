# P9zg. Input Group

계획: [plan/P9zg-input-group.md](../plan/P9zg-input-group.md)

## 한 일

- 2026-10-26: 동료 ADMIN 요청("A System의 Input을 Regression / Common / Environment로 나눠 받기")으로 논의했다. Sub Category가 아니라 공통 Section Input의 표시 속성 Input Group으로 하기로 정했다(ADR-0031). 사용자 결정: 화면 묶음 전용, 이름은 Input Group(Sub Category Section 화면 이름은 Item별 Input Group), 공통 Section만, 구역(아이콘·꼬리표 대신 같은 모양의 구역), `Common` 맨 위 고정, 같은 Input Group의 Input은 연속, Draft→발행, 추가 대화상자는 이름만 + 저장 때 빈 Input Group 확인, 미리보기에서 Input Group 위치 조정, 같은 Input Group 안의 순서는 트리 Input ↑↓(구역 안에서만).
- 2026-10-26: 설계 문서를 고쳤다. CONTEXT.md(Input Group, Item별 Input Group), spec.md(Input Group, 버전 관리, 입력 폼), erd.md(`SYS_INPUT_VER.INPUT_GROUP`), api.md(`inputGroup`, 400/409 사유, `INPUT_GROUP_CHANGED`, display PATCH), screens.md(S5 구역, S8 트리·대화상자·저장 확인·속성·미리보기), style.md(입력 구역), ADR-0031. 계획 파일과 이 기록을 썼다.

## 남은 일

계획의 "구현 순서" 번호를 따른다. 끝내면 [x]로 바꾸고 위 "한 일"에 한 줄 적는다.

- [ ] 1. DB `V019__input_group.sql`
- [ ] 2. Backend 모델·저장·조회·입력 폼 응답
- [ ] 3. Backend 검사(형식, 겹침, Item Section, 순서, display PATCH 이름)
- [ ] 4. Backend 변경 요약·일괄 적용, `make gen-api`
- [ ] 5. Frontend 구역 계산 함수
- [ ] 6. Frontend 편집 모델
- [ ] 7. Frontend S8 트리·속성·대화상자·저장 확인(기존 버튼 이름 변경 포함)
- [ ] 8. Frontend 미리보기·S5 구역과 남은 수
- [ ] 9. E2E(p2·p4b 이름 변경, p9zg 새 시나리오). 실행 전 사용자에게 묻는다
- [ ] 통합 확인, 결과 보고, 사용자 확인 후 커밋·`p9zg-done` 태그·progress.md `완료`

## 문서와 달라진 점

없음.
