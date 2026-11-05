# P9zq. User Defined Item 입력 안내: 진행 기록

계획: [plan/P9zq-user-defined-item-guidance.md](../plan/P9zq-user-defined-item-guidance.md)

## 한 일
- 2026-11-05: 사용자 초안과 UI 시안을 검토하고 계획 확정(버전 기준, 구역 머리 기존 규칙 유지, 시안의 툴바 `설정` 버튼·저장 상태 문구·저장 결과 띠는 범위 밖, 부족 문구는 주황 글자, 사유 코드 `ITEM_GUIDE_TOO_LONG`·`ITEM_GUIDE_NOT_ALLOWED`, 조사 없는 문구). 단계 등록, 설계 문서 반영.

- 2026-11-05: 만드는 순서 1 완료. `SectionDef`에 `item_label`·`item_description`·`item_placeholder`(앞뒤 공백 제거, 빈 값 `None`), `draft_validator.item_guide_violations`(User Defined 판정은 `listed_subcats`에 없는 Sub Category, 바이트 한도 `ITEM_GUIDE_BYTES`). `/display`에서도 같은 함수를 쓴다.

- 2026-11-05: 만드는 순서 2~5 완료.
  - 2: `V022__section_item_guidance.sql`, `repositories/versioning.py`의 `load_definition`·`replace_definition`이 세 컬럼을 읽고 씀. 발행·다음 Draft 복사·버전 조회·입력 폼(`FormSection`이 `SectionDef`를 상속)은 그대로 따라옴. 응답 Section에 세 키가 늘 있으므로(`null`) 정확 일치 비교하던 테스트 2개의 기대값을 고침. DB 전체 683 통과.
  - 3: `DisplaySection`에 세 속성과 `item_guide_set()`(보낸 속성만), 서비스가 이름 검사 뒤 `item_guide_violations`로 검사(User Defined 판정은 `subcat_types`의 `user_defined`), 저장소는 `CASE WHEN :set_x = 1`로 보낸 것만 바꿈. Draft에 Section이 없으면 UPDATE 0행이라 자연히 건너뜀.
  - 4: `version_diff`가 Section의 안내 변경을 `DISPLAY_CHANGED`로 셈. 안내만 바뀐 버전의 일괄 적용(값·Item·상태 유지) 테스트.
  - 5: `make gen-api`.

- 2026-11-05: 만드는 순서 6~8 완료.
  - 6: `InputForm`의 `ItemAdder`(라벨·안내·이름칸·[+ 명칭 추가]·같은 이름 오류, Enter 추가·한글 조합 제외)와 `ItemSection`(개수 줄, 빈 상태 점선 상자, 부족 문구 주황 `need`, 새 카드 펼침·첫 Input 포커스). 이름칸의 접근 이름이 `<Section 이름> Item 이름`에서 보이는 라벨 `<명칭> 이름`으로 바뀌어 기존 테스트 2개를 고침. 추가하면 카드가 펼쳐지므로 펼치려고 누르던 기존 테스트 1개도 고침.
  - 7: `definitionModel.itemGuideOf`(값 있는 것만 Draft에), `PropertyPanel`의 "Item 입력 안내" 칸 3개(User Defined만, 바이트 초과는 칸 아래 오류, 값은 그대로 넣고 저장은 서버 400이 막음), `InputsTab` [표시 정보 저장]이 바뀐 안내만 보냄(비우면 `null`), 오류 목록 문구 `ITEM_GUIDE_*`.
  - 8: `FormCanvas`의 User Defined 구역 위에 비활성 `ItemAdder`(`userDefinedTypes`).
  - Frontend 90파일 820 통과, `make lint` 통과.

- 2026-11-05: 통합 확인.
  - `make db-snapshot` 후 로컬 REG에 `migrate.py apply`로 `V022` 적용. API로 확인용 System(Jira Dashboard)을 만들어 Playwright MCP로 S5·S8을 1440/1100/820px에서 확인(빈 상태·Enter 추가·같은 이름 오류·한글 명칭 문구·S8 설정 칸·편집 영역 즉시 반영·[표시 정보 저장]·820px 설정 Drawer). 콘솔 오류는 Draft 없는 System의 `GET …/draft` 404뿐(기존 동작).
  - E2E `p9zq/item-guidance.spec.ts` 작성. 첫 실행에서 S8 미리보기가 샘플 Project 전에는 별도 `StaticPreview`를 그려 Item을 추가할 수 없음을 발견(만드는 순서 6의 "샘플 없이도 됨" 확인은 `InputForm`만 봤음). `PreviewPane`이 샘플 전에도 `InputForm`(runtime 없음)을 쓰고 `toForm`이 안내를 넘기게 고침. 그대로면 쿼리 옵션 칸이 빈 목록이 되므로, `InputRenderer`는 불러올 함수가 없으면 편집 중에도 "미리보기에서는 실행하지 않음" 모양을 씀(S4·S5는 항상 있음). E2E 2개 통과.

  - 회귀 E2E 1차(84 통과, 3 실패): p0 "an ADMIN sees the ADMIN menu"는 열린 항목의 알려진 flake. p4 MIN_ITEMS 시나리오는 바뀐 문구·라벨·자동 펼침에 맞게 고침(다시 불러온 카드는 접혀 있어 마지막에는 펼쳐 확인). p9zi는 위 미리보기 변경 때문에 샘플 전 Block 구역 Input이 사라진 회귀.
  - 미리보기 다시 정함(사용자 결정 2026-11-05 "섞어서 그리기"): 샘플 전에는 기존 `StaticPreview`를 유지하고 User Defined 구역만 `ItemSection`(InputForm에서 export)으로 그려 추가해 볼 수 있음. `InputRenderer` 변경은 필요 없어져 되돌림. screens.md S8 미리보기에 한 문장 추가. p9zi·p9zq 통과.

- 2026-11-05: 전체 재실행 통과. E2E 87, Frontend 90파일 822, DB 691, unit 570, `make lint`. `make db-load-snapshot`으로 로컬 데이터 복원(System 96개, 확인용 JIRADASH 없음).

- 2026-11-05: 사용자 결정 반영. 발행 버전 보기의 안내 문구를 "라벨·설명·이름·Item 입력 안내는 바로 고칠 수 있고…"로 바꿈(`DraftBar`). `make db-snapshot`이 덮어쓴 `db/dev/snapshot/snapshot.sql`은 되돌려 커밋하지 않음. 사용자 확인으로 단계 완료.

## 남은 일
- 회사 DB에 `V022` 적용(progress.md 열린 항목).
