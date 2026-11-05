# P9zq. User Defined Item 입력 안내

**진행 순서**: [P9zo](P9zo-sync-query.md) 다음, P10 앞에 진행한다.

**이 단계 세션의 작업 순서**
1. 설계 문서를 고친다: [spec.md](../spec.md) → Section 정의·입력 폼, [api.md](../api.md), [erd.md](../erd.md), [screens.md](../ui/screens.md) → S5·S8, [style.md](../ui/style.md) → 입력 구역.
2. 아래 "만드는 순서"를 TDD로 진행한다. 끝낸 항목은 진행 기록에 바로 적는다.
3. 전체 테스트(`make test`, `make lint`, E2E) → 결과 보고 → 사용자 확인 → 커밋, `p9zq-done` 태그, progress.md `완료`.

진행 기록: [progress/P9zq-user-defined-item-guidance.md](../progress/P9zq-user-defined-item-guidance.md)

**목표**: ADMIN이 User Defined Section(Item별 Input Group)마다 Item 명칭·입력 안내·이름 입력 예시를 정해, PM이 무엇을 Item으로 추가해야 하는지 알게 한다. 예: Jira Dashboard System의 `Dashboards` 구역에 명칭 `Dashboard`, 안내 "같은 Jira Project라도 JQL별로 Dashboard를 추가하세요.", 예시 `예: ABC 버그 현황`.

**근거** (사용자 결정 2026-11-05):
- 지금 User Defined 추가 영역은 `Item 이름` · `Item 추가`뿐이라 무엇을 몇 개 추가해야 하는지 알 수 없다.
- 안내는 라벨·설명처럼 System Version에 속한다(버전 기준). 옛 버전을 따르는 Registration은 일괄 적용 전까지 그 버전의 안내를 본다. 지금 User Defined Section을 쓰는 System이 없어 기존 Registration에 영향이 없다.

## 범위

**정의와 저장**
- Section 정의에 선택 속성 3개: `itemLabel`(Item 명칭, UTF-8 100바이트), `itemDescription`(입력 안내, 1,000바이트, 여러 줄), `itemPlaceholder`(이름 입력 예시, 200바이트). User Defined Section에만 둔다.
- 앞뒤 공백은 잘라 내고 빈 값은 `null`이다. 바이트를 넘으면 400 `ITEM_GUIDE_TOO_LONG`, User Defined가 아닌 Section에 값이 있으면 400 `ITEM_GUIDE_NOT_ALLOWED`.
- 발행 버전은 [표시 정보 저장](`PATCH /admin/versions/{vid}/display`)으로 고치며 최신 발행 버전과 Draft에 함께 반영한다. 생략은 유지, `null`은 해제. 변경 요약은 `DISPLAY_CHANGED`이고 그 버전도 일괄 적용할 수 있다(값·상태 변화 없음).

**PM 입력 폼**(S4 입력 단계 · S5 · S8 미리보기, 같은 `InputForm`)
- User Defined 추가 영역: 라벨 `<명칭> 이름` → 안내(있으면 항상 보임) → 이름칸(placeholder는 예시, 없으면 `<명칭> 이름`)과 [`<명칭>` 추가] → 칸 아래 오류 → 개수 줄 `최소 N개 · <명칭> N개` → 카드 목록. 명칭이 없으면 `Item`.
- 문구는 조사 없이 쓴다(명칭이 받침 있는 한글이어도 맞게): 빈 상태 `추가한 <명칭> 없음 · 위에서 이름을 입력해 추가하세요`, 부족 `<명칭> N개 이상 필요`(주황 `need` 글자, 기존 황색 Alert 대체, `minItems` 0이면 없음).
- Enter로도 추가한다(한글 조합 중 Enter 제외). 공백뿐인 이름은 [추가] 비활성, 같은 구역에 같은 이름이 있으면 "이미 추가한 이름입니다. 다른 이름을 입력하세요." 새 카드는 펼치고 첫 Input에 포커스한다.
- 구역 머리는 기존 규칙(이름 + 필수 N개 남음/✓) 그대로다.

**S8**
- Item별 Input Group 설정에 "Item 입력 안내" 묶음(User Defined만): Item 명칭 · 입력 안내 · 이름 입력 예시, 각 칸 도움말과 바이트 오류. Draft 편집([저장])과 발행 버전 보기([표시 정보 저장]) 모두에서 고칠 수 있다.
- 폼 편집 영역의 User Defined 구역 위에 비활성 추가 영역 모양(편집 중인 안내 반영).

**범위 밖**: 목록형(Block·Label) 안내, S8 툴바·Drawer 동작, S5 머리·저장 결과 배너.

## 만드는 순서 (각 줄이 테스트 → 구현)

1. 검증(unit): 공백 제거·빈 값 `null`, 바이트 초과 `ITEM_GUIDE_TOO_LONG`(`detail`은 속성 이름), User Defined 아닌 Section의 값 `ITEM_GUIDE_NOT_ALLOWED`.
2. 마이그레이션 `V022`와 저장·전달(db): Draft 저장·조회 → 발행 → 다음 Draft 복사 → 버전 조회 → 입력 폼 응답.
3. 표시 정보(db): `PATCH …/display`에서 생략=유지, `null`=해제, 최신 발행 버전·Draft만 바뀜(옛 버전 그대로), Draft에 없는 Section은 건너뜀, 같은 검증.
4. 변경 요약(db): 안내만 바뀐 버전의 `DISPLAY_CHANGED`와 일괄 적용 미리보기·적용.
5. `make gen-api`.
6. 입력 폼(Vitest): 명칭 문구와 기본값, 안내 표시, placeholder, Enter·한글 조합, 빈 이름·같은 이름, 새 카드 펼침·포커스, 부족 문구(`minItems` 0이면 없음), 샘플 Project 없는 미리보기에서도 추가됨.
7. S8 설정(Vitest): User Defined만 칸 표시, 바이트 오류, Draft 저장과 [표시 정보 저장]에 포함(비우면 `null`).
8. 폼 편집 영역(Vitest): 비활성 추가 영역에 편집 중인 안내 반영.

## 통합 확인

- E2E: S8에서 안내 설정 → 미리보기에서 추가 → 발행 → S5에서 Item 추가·값 입력·저장 → 다시 조회. 발행 버전에서 [표시 정보 저장] → S5에 반영. 안내를 정하지 않은 Section은 지금과 같은 문구.
- 앞 단계 E2E 회귀, `make test`, `make lint`, Playwright MCP로 1440 / 1100 / 820px. E2E는 로컬 DB를 초기화하므로 미리 알리고 snapshot을 받은 뒤 실행하고 복원한다.
