# Registry UI 구현 가이드

## 1. 목적과 기준 화면

이 문서는 프로젝트 등록 현황과 시스템 현황 샘플의 시각적 스타일을 다른 LLM 및 개발자가 재현하기 위한 구현 명세다. 단순히 “전문적이고 고급스러운 UI”라는 표현으로 새 디자인을 추측하지 말고, 아래 레이아웃·색상·크기·컴포넌트 규칙을 적용한다.

기준 화면:

- 등록 현황: https://registration-ui-minuk-sample.workspace-033102.chatgpt.site/
- 시스템 현황: https://registration-ui-minuk-sample.workspace-033102.chatgpt.site/health.html
- 등록 현황 원본: `samples/registration-ui/dist/index.html`
- 시스템 현황 원본: `samples/registration-ui/dist/health.html`

링크는 소유자 전용 비공개 사이트다. 다른 모델이 링크를 열 수 없으면 원본 HTML 파일을 함께 전달한다. 저장소 접근이 없는 모델에는 이 문서의 CSS 부록도 포함해 전달한다. 시각적 재현의 기준은 샘플 HTML이며, 기존 `frontend/src/app/theme.ts`는 아직 이 샘플 스타일이 적용되지 않은 별도 테마다.

우선순위는 **사용자가 지정한 기능과 데이터 → 샘플 원본 → 이 문서의 구체적인 수치 → 추상적인 디자인 설명**이다. 기존 화면에 적용할 때는 기능, API, 권한, 라우팅, 상태 의미를 유지한다.

## 2. 디자인 방향

밝고 절제된 기업용 업무 도구 스타일을 사용한다. 옅은 회색 페이지 배경 위에 흰색 정보 패널을 배치한다. 제목과 요약 숫자가 시선을 잡고, 필터와 표는 낮은 시각적 강도로 정돈한다.

- 가로형 상단 메뉴와 중앙 정렬 콘텐츠를 사용한다.
- 제목, 설명, 요약, 알림, 필터, 데이터를 서로 구분한다.
- 주요 동작에만 짙은 파란색을 사용한다.
- 상태 색은 채도를 낮춘 녹색·적색·황색·주황·파랑·회색을 사용한다.
- **주황은 PM이 조치할 일에만 쓴다**: 입력 필요(채움)와 추가 필요(테두리)는 같은 주황이다. 파랑·회색은 할 일이 없는 상태, 황색은 주의(미완료 종료, Draft 경고, 체크 경고)다.
- 패널은 얇은 테두리, 10px 모서리, 매우 약한 그림자로 표현한다.
- 카드 수를 늘리기보다 하나의 패널 안에서 구분선과 여백으로 정보를 나눈다.
- 제목과 필터를 한 줄에 모두 몰아넣지 않는다.
- 다크 테마, 그라데이션, 유리 효과, 큰 일러스트, 장식용 차트, 강한 그림자, 알록달록한 카드, 큰 알약 버튼을 추가하지 않는다.
- 실제 수치가 있는 정보만 요약 카드에 넣는다. 샘플의 숫자를 운영 화면에 하드코딩하지 않는다.

## 3. 폰트와 타이포그래피

### 3.1 실제 샘플의 폰트 설정

```css
font-family: Inter, -apple-system, BlinkMacSystemFont,
             "Segoe UI", "Noto Sans KR", sans-serif;
font-synthesis: none;
```

샘플은 Inter나 Noto Sans KR 파일을 내려받거나 번들에 포함하지 않았다. 따라서 실제 표시되는 글꼴은 실행 환경에서 사용 가능한 폰트와 한글 대체 폰트에 따라 달라진다. “Inter를 실제 사용했다”라고 단정하지 않는다.

샘플을 그대로 비교할 때는 같은 OS, 브라우저, 글꼴, 창 크기, 100% 배율을 사용한다. 환경 간 재현성을 높여야 한다면 Inter와 Noto Sans KR을 로컬 파일로 고정하고 동일 버전·웨이트를 제공한다. 이는 원본 샘플의 폰트 로딩 방식에 대한 의도적인 변경이며, 줄바꿈과 글자 폭을 다시 비교해야 한다. 사내망에서는 외부 폰트 CDN을 전제하지 않는다.

본문과 컨트롤은 같은 폰트를 상속한다. 프로젝트 ID만 `monospace`를 사용한다. 기존 IBM Plex Sans KR을 그대로 사용하면 글꼴 인상이 샘플과 달라질 수 있다.

### 3.2 텍스트 크기

| 역할 | 크기 | 굵기 | 자간 / 기타 |
| --- | --- | --- | --- |
| 기본 본문 | 14px | 기본 400 | 브라우저 기본 행간 |
| 브랜드 | 18px | 650 | -0.7px |
| 페이지 제목 | 28px | 650 | -1px, 아래 간격 10px |
| 페이지 설명 | 13px | 400 | 한 줄 중심 |
| 상단 메뉴 | 13px | 기본 / 활성 600 | 하단 2px 표시선 |
| 브레드크럼 | 11px | 400 | 항목 간격 9px |
| 요약 카드 라벨 | 12px | 400 | 숫자와 간격 13px |
| 요약 카드 숫자 | 29px | 600 | -1px |
| 요약 카드 보조 문구 | 11px | 400 | 위 간격 8px |
| 패널 탭 | 13px | 기본 / 활성 600 | 탭 간격 26px |
| 필터 / 검색 / 알림 | 12px | 400 | 읽기 쉬운 짧은 문구 |
| 표 헤더 | 11px | 500 | 본문보다 약한 색 |
| 표 본문 | 12px | 400 | 프로젝트명은 아래 별도 규칙 |
| 프로젝트명 | 13px | 550 | 보조 ID와 간격 5px |
| 프로젝트 ID | 10px | 400 | monospace, 자간 0.4px |
| 상태 배지 / 히트맵 상태 | 10px | 기본 400 | 점 + 상태명 |
| 푸터 | 10px | 400 | 정보 강도 최소화 |
| Drawer 제목 | 23px | 기본 heading 굵기 | 아래 간격 10px |
| Drawer 본문 | 12px | 400 | 행간 1.8 |
| 모달 제목 / 본문 | 20px / 13px | 제목 기본 heading 굵기 | 본문 행간 1.8 |

650·550은 원본 선언값이다. 정적 폰트가 해당 웨이트를 지원하지 않으면 가장 가까운 실제 웨이트가 선택될 수 있다.

## 4. 색상 토큰

색상은 의미에 맞는 토큰으로 중앙 관리한다. 색을 비슷한 다른 값으로 임의 교체하지 않는다. 컴포넌트별 작은 차이는 CSS 부록을 기준으로 한다.

### 4.1 공통 색상

| 용도 | 값 |
| --- | --- |
| 페이지 배경 | `#f7f8fa` |
| 헤더 / 패널 배경 | `#ffffff` |
| 기본 텍스트 | `#242a35` |
| 프로젝트명 | `#303948` |
| 설명 텍스트 | `#7a8291` |
| 브레드크럼 | `#8a93a2` |
| 약한 보조 텍스트 | `#9299a5` |
| 푸터 | `#9ba3af` |
| Primary 배경 / 테두리 | `#315baf` |
| Primary hover | `#244a95` |
| Primary 텍스트 | `#ffffff` |
| 로고 배경 | `#263b69` |
| 활성 메뉴 글자 / 표시선 | `#284f9e` / `#365faa` |
| 활성 탭 글자 / 표시선 | `#303b4e` / `#415f98` |
| 일반 버튼 테두리 / 글자 | `#e1e4ea` / `#535c6c` |
| 입력 테두리 / 글자 | `#e1e5ec` / `#3f4858` |
| Placeholder | `#969eaa` |
| 요약 패널 테두리 | `#e4e7ed` |
| 데이터 패널 테두리 | `#e3e7ed` |
| 내부 구분선 | `#edf0f4` |
| 표 헤더 배경 / 글자 | `#fafbfc` / `#8b93a1` |
| 표 hover 배경 | `#fafbfd` |
| 진행률 트랙 / 채움 | `#edf0f5` / `#7896c8` |
| 키보드 포커스 | `#94b7ff` |
| 선택된 상태 요약 배경 | `#f1f5fc` |

### 4.2 등록 현황 상태

| 상태 | 배경 | 글자 / 점 |
| --- | --- | --- |
| 진행 중 | `#edf3fd` | `#577bb8` |
| 등록 완료 | `#eef5f0` | `#5f8a70` |
| 미완료 | `#fcf3e5` | `#b28a45` |
| 마감 임박 날짜 | 기본 표 배경 | `#b18949` |
| 마감 임박 요약 숫자 | 흰색 | `#b98129` |

우리 화면에서는 샘플의 미완료·마감 임박 대신 PM 조치 주황을 쓴다(아래 표). 샘플의 황색은 미완료 종료와 경고에만 남는다.

| 용도 | 배경 | 글자 / 점 / 테두리 |
| --- | --- | --- |
| 입력 필요 배지·칩·개수 | `#fdf0e8` | `#a85524` |
| 추가 필요 `D-N` 칩·개수 | 흰색 | `#a85524` (테두리) |
| 진행 막대 입력 필요 / 추가 필요 | `#e0a27a` / `#f0cdb5` | ─ |
| 요약 패널 입력 필요·추가 필요 | 흰색 | 0보다 크면 라벨·숫자 `#a85524` |

### 4.3 시스템 현황 상태

| 상태 | 셀 배경 | 셀 글자 / 점 | 요약·범례 글자 |
| --- | --- | --- | --- |
| 정상 | `#eef5f0` | `#608672` | `#56836d` |
| 오류 | `#fbeff0` | `#b2676b` | `#b75b60` |
| 경고 | `#fff5e5` | `#ae8b4a` | `#b28a45` |
| 입력 필요 | `#fdf0e8` | `#a85524` | `#a85524` |
| 지원 종료 | `#f0f2f5` | `#939baa` | 기본 범례색 |
| 비활성 | `#f8f9fb` | `#b5bbc5` | 기본 범례색 |
| 추가 전 | `#f8f9fb` | `#b5bbc5` | 기본 범례색 |

비활성과 추가 전(Registration 없음)은 같은 색을 사용하되 반드시 다른 상태명을 표시한다. 시스템 현황 샘플의 정상 요약 숫자는 기본 텍스트 색이며, 정상 라벨은 녹색이다.

### 4.4 알림과 그림자

| 용도 | 설정 |
| --- | --- |
| 마감 안내 배경 / 테두리 / 글자 | `#fffaf1` / `#eee2cb` / `#876635` |
| 오류 안내 배경 / 테두리 / 글자 | `#fff8f7` / `#f0deda` / `#a26c64` |
| Primary 그림자 | `0 2px 3px #203d7010` |
| 요약 패널 그림자 | `0 2px 4px #182e4e03` |
| 데이터 패널 그림자 | `0 3px 6px #162c4f03` |
| Drawer 그림자 | `-10px 0 50px #24334d15` |
| Drawer backdrop | `#24344c25` |
| 모달 그림자 | `0 20px 80px #202e4820` |
| 모달 backdrop | `#15223940` |

8자리 HEX의 끝 두 자리는 알파값이다. 그림자를 불투명한 동일 색으로 바꾸지 않는다.

## 5. 공통 레이아웃

데스크톱 기본 구조:

```text
흰색 헤더: 로고 / 등록 현황 / 시스템 현황 / 사용자

브레드크럼
페이지 제목 + 설명                         주요 동작

[ 요약 1     | 요약 2     | 요약 3     | 요약 4 ]

낮은 높이의 안내 배너                         바로가기

┌ 데이터 패널 ───────────────────────────────────────┐
│ 탭                                      보조 정보 │
│ 검색                 팀       시스템       상태   │
│ (시스템 현황만) 상태 범례                          │
│ 표 또는 프로젝트 × 시스템 히트맵                  │
│ 결과 수                                 페이지/안내│
└───────────────────────────────────────────────────┘

제품명                                      샘플 안내
```

- 전역 `box-sizing: border-box`, `body margin: 0`.
- 헤더 높이 70px, 좌우 padding 40px, 브랜드와 메뉴 사이 gap 46px.
- 브랜드 아이콘은 30×30px, radius 8px. 메뉴 간격 32px.
- 사용자 정보는 오른쪽 정렬. 아바타는 30×30px 원형.
- 헤더 하단은 `1px solid #e6e8ed`.
- `main`: `max-width: 1360px; margin: auto; padding: 38px 48px 30px`.
- max-width에는 padding이 포함된다. 일반 데스크톱 내부 콘텐츠 최대 폭은 1264px.
- 브레드크럼 아래 여백 23px.
- 제목 영역: 좌우 `space-between`, gap 20px, 중앙 수직 정렬.
- 요약 영역: 위 29px / 아래 24px 여백, radius 10px, 세로 padding 22px.
- 안내 배너 아래 여백 28px.
- 패널 내부 좌우 여백은 23px를 기본으로 사용한다.
- 푸터 위 여백 22px.
- 페이지 자체의 가로 스크롤은 만들지 않는다. 넓은 표는 내부에서 스크롤한다.

## 6. 공통 컴포넌트

### 6.1 버튼과 입력

- 일반 버튼: 흰 배경, 1px 테두리, radius 7px, padding `9px 14px`.
- 주요 버튼: Primary 색과 흰 글자. 페이지 헤더 우측에 배치한다.
- 원본은 고정 control height 대신 폰트와 padding으로 높이를 결정한다. 라이브러리 사용 시 샘플 실측 크기에 맞춘다.
- 검색 input: 글자 12px, radius 6px, padding `9px 12px 9px 34px`.
- 검색 컨테이너: `flex: 1; max-width: 320px`.
- 검색 아이콘: 왼쪽 12px / 위 10px.
- select: 글자 12px, radius 6px, padding `8px 26px 8px 12px`.
- 필터 행: padding `18px 23px`, gap 9px.
- 샘플의 초기화 버튼은 두지 않는다. 필터 기본값(전체 팀·진행 중)에서 바꿀 항목이 적어 필요하지 않다.
- `focus-visible`: outline `3px solid #94b7ff`, outline-offset 3px.
- 실행 중인 동작은 중복 실행을 막고 상태 문구를 표시한다.

### 6.2 요약 카드

독립된 네 개의 둥근 카드를 띄우지 않는다. 하나의 흰색 가로 패널 안을 4등분하고, 칸 사이를 얇은 세로선으로 나눈다.

각 칸은 좌우 padding 26px. 라벨 → 숫자 → 보조 문구 순으로 배치한다. 보조 문구는 시스템 현황 요약에만 두고 등록 현황 요약에는 두지 않는다. 시스템 현황 요약은 클릭 가능한 버튼이며 선택 시 배경 `#f1f5fc`와 `aria-pressed`를 적용한다. 같은 상태를 다시 누르면 필터를 해제한다.

### 6.3 패널과 탭

패널은 흰 배경, 1px 테두리, radius 10px, `overflow: hidden`이다. 탭 헤더는 높이 61px이며 하단 구분선을 둔다. 탭 사이 간격 26px, 활성 표시선 높이 2px. 큰 채움형 Segmented 대신 가벼운 밑줄 탭을 사용한다.

보조 정보는 헤더 우측에 11px로 배치한다. 상태 점은 5px 녹색이다.

### 6.4 알림 배너

padding `12px 16px`, radius 7px, 내부 gap 10px, 글자 12px. 왼쪽에 작은 아이콘, 가운데에 짧은 상태 문장, 오른쪽에 텍스트 바로가기를 배치한다. 화면 폭이 줄면 문장이 자연스럽게 줄바꿈되어야 한다.

### 6.5 아이콘

원본은 `▥`, `◇`, `⌕`, `↻`, `↗`, `◷` 등 텍스트 기호를 사용한다. 정확한 샘플 재현은 해당 기호를 유지한다. 운영 UI에서는 기존 `@ant-design/icons`의 단일 계열 outline 아이콘으로 교체할 수 있으며, 이것은 의도적인 시각 변경이다. 서로 다른 아이콘 스타일이나 컬러 이모지를 혼용하지 않는다.

프로젝트 아이콘 컨테이너는 34×34px, radius 8px, 배경 `#f6f8fc`, 테두리 `#e4e8ef`, 글자 `#7383a0`이다.

## 7. 등록 현황 화면

### 7.1 콘텐츠

- 제목: `등록 현황`.
- 설명: `프로젝트의 시스템 등록 상태와 진행 상황을 한눈에 확인하세요.`
- 주요 동작: `＋ Project 추가`.
- 요약: 전체 프로젝트 / 진행 중 / 등록 미완료 / 마감 임박.
- 패널 탭: Project 기준 / System 기준.
- 필터: 프로젝트 검색 / 전체 팀 / 시스템 전체 / 모든 상태 / 초기화. 우리 화면에는 초기화를 두지 않는다(필터 행 규칙).
- Project 표: 프로젝트 / 등록 상태 / 등록률 / 담당 팀 / 마감일 / 상세 동작.

### 7.2 표 규칙

- `width: 100%; border-collapse: collapse; white-space: nowrap`.
- 헤더 padding `13px 18px`, 본문 padding 18px.
- 첫 열 폭 39%, 왼쪽 padding 24px.
- 모든 셀을 네모 격자로 감싸지 않고 행 사이의 얇은 선으로 구분한다.
- 프로젝트명과 ID는 두 줄로 배치하고, 아이콘과 텍스트 사이 gap 12px.
- 상태 배지: padding `4px 8px`, radius 5px, gap 6px, 점 5px.
- 진행률: 트랙 85×4px, 숫자와 gap 10px. 채움은 채도 낮은 파란색.
- 담당 팀: 22px 원형 약한 회색 아이콘, gap 7px.
- 상세 동작: 작은 테두리 없는 아이콘 버튼.
- 패널 하단 padding `16px 23px`, 11px 결과 수와 페이지 표시.
- 페이지 번호는 27×27px, radius 5px. 실제 페이지가 여러 개일 때만 필요한 페이지 이동을 구현한다.
- 빈 결과는 패널 내부에서 가운데 정렬하고 padding 50px.

Project 추가 모달은 폭 `min(440px, 90vw)`, padding 28px, radius 12px이다. 확인/취소 버튼은 우측 정렬한다. 등록 데이터 저장 방식은 실제 앱 요구사항을 따른다.

## 8. 시스템 현황 화면

### 8.1 콘텐츠

- 제목: `시스템 현황`.
- 설명: `프로젝트별 시스템 상태를 비교하고, 확인이 필요한 항목을 빠르게 찾아보세요.`
- 주요 동작: `지금 체크`. 바로 아래에 마지막 체크 시각을 10px로 표시한다.
- 요약: 정상 / 오류 / 경고 / 입력 필요.
- 오류·경고 건수 안내 배너와 `확인 필요 항목` 바로가기.
- 패널 탭: Project 단위 / Revision 단위.
- 필터: 프로젝트 검색 / 전체 팀 / 시스템 전체 / 모든 상태 / 초기화. 우리 화면에는 초기화를 두지 않는다(필터 행 규칙).
- 범례: 정상 / 오류 / 경고 / 입력 필요 / 지원 종료 / 비활성 / 추가 전.

### 8.2 히트맵

단순 시스템 목록이 아니라 **행은 프로젝트, 열은 시스템인 표**를 기본으로 한다.

- 표 최소 폭 880px, 가로 스크롤은 `.table-wrap` 내부에 둔다.
- 첫 열 폭 32%, 왼쪽 padding 24px, `position: sticky; left: 0; z-index: 1`.
- 첫 열 배경은 흰색, 헤더 첫 열은 `#fafbfc`. 경계에는 `1px 0 0 #edf0f4` 그림자.
- 일반 히트맵 셀 padding `14px 10px`, 중앙 정렬.
- 헤더를 2단으로 구성한다. 위쪽은 Project 공통 / Revision별 그룹, 아래쪽은 시스템명과 P / PR 설명.
- 그룹 헤더 배경 `#f7f9fc`, padding 10px, 글자 10px.
- 범례 padding `0 23px 17px`, gap 18px, 글자 11px, 점 6px.
- 상태 버튼 최소 폭 65px, padding `6px 8px`, radius 5px, gap 5px, 글자 10px.
- 셀에는 점과 짧은 상태명을 함께 표시한다. 색상만으로 상태를 전달하지 않는다.
- hover 시 `filter: brightness(.96)`와 `border-color: currentColor`를 적용한다.
- Revision 태그는 padding `3px 6px`, radius 4px, 배경 `#f2f4f8`, 글자 `#8c96a7`.
- Project 공통 값은 Revision 행마다 반복하지 않고 후속 행에 `공통`을 표시하거나 실제 앱의 병합 규칙을 적용한다.
- 상태 필터는 해당 상태를 포함한 프로젝트 행을 남기며 그 행의 다른 상태도 함께 보여준다. 선택한 시스템 열 범위 내에서 판정한다.
- 요약 건수는 원본 샘플에서 전체 데이터 기준이다. 필터 적용 후 결과 수는 패널 하단에 따로 표시한다.

샘플의 Rev. 01 / Rev. 02는 화면 확인용이며 같은 상태 데이터가 반복된다. 운영 화면은 실제 Revision별 데이터와 집계 규칙을 사용한다.

### 8.3 상세 Drawer

- 오른쪽에서 열리는 흰색 패널.
- `position: fixed; right: 0; top: 0; height: 100vh`.
- 폭 `min(410px, 100vw)`, padding 30px, z-index 5.
- 왼쪽 1px 테두리, 약한 그림자, 내부 세로 스크롤.
- backdrop z-index 4.
- 상단 닫기 버튼 → 작은 SYSTEM HEALTH 라벨 → 시스템명 → 프로젝트/Revision → 상태 배지 순서.
- 아래에 프로젝트 ID / 담당 팀 / 적용 범위 / 마지막 체크를 표시한다.
- 메타데이터는 100px 라벨 열과 나머지 값 열로 나누고 gap 20px.
- 안내 박스는 배경 `#f8f9fc`, 테두리 `#e9edf3`, radius 8px, padding 18px, 위 간격 30px.
- Escape와 backdrop 클릭으로 닫고, 닫힌 후 원래 실행 버튼으로 포커스를 복원한다.
- 열려 있는 동안 배경 스크롤 및 배경 요소 조작을 막는다.

## 9. 반응형 규칙

| 화면 폭 | 적용 |
| --- | --- |
| 1500px 이상 | main 위 padding 50px, 요약 위 margin 35px, 일반 표 셀 세로 padding 22px |
| 851~1499px | 기본 데스크톱 레이아웃 |
| 850px 이하 | 헤더 좌우 padding 20px, main padding `28px 20px`, 요약 2열, gap 22px |
| 850px 이하 | 검색창을 필터 첫 줄의 전체 폭으로 배치, 나머지 필터는 줄바꿈 |
| 850px 이하 | 제목 24px, 제목 영역 상단 정렬, 패널 보조 정보와 사용자 이름 숨김 |
| 850px 이하 | 안내문 행간 1.6, 시스템 범례 gap 12px, 히트맵 첫 열 최소 폭 240px |
| 520px 이하 | 브랜드 14px, 헤더 gap 15px, 메뉴 gap 14px, 사용자 정보 전체 숨김 |
| 520px 이하 | 주요 버튼 11px, padding 9px, 페이지 설명 11px, 요약 칸 좌우 padding 18px |
| 520px 이하 | 푸터를 세로 배치, 표는 내부 가로 스크롤 유지 |

주의: 원본의 `nav a`와 `nav button`은 모바일 CSS 적용 범위가 일부 다르다. 모바일 메뉴 크기를 통일할 때 두 요소에 같은 규칙을 적용한다. 히트맵의 고정 첫 열이 작은 화면을 과도하게 차지하면 실제 기기에서 확인해 조정하고 변경 사항을 명시한다.

## 10. 상호작용과 접근성

- 링크는 탐색에, 버튼은 동작에 사용한다.
- 검색과 필터, 탭, 상세 보기 등 보이는 컨트롤은 실제로 동작해야 한다.
- 검색 결과 없음, 로딩, 오류, 실행 중, 성공 상태를 구분한다.
- 필터는 결과에 반영되고 선택 상태가 UI에 표시되어야 한다.
- Drawer/모달은 접근 가능한 이름, 포커스 이동, 포커스 가둠, Escape 종료, 포커스 복원을 제공한다.
- 탭은 `aria-selected`, 선택형 요약은 `aria-pressed`, 현재 메뉴는 `aria-current`로 상태를 전달한다. 완전한 탭 패턴을 사용하면 방향키 탐색과 tabpanel 연결도 구현한다.
- 아이콘만 있는 버튼과 검색/필터 입력에는 접근 가능한 이름을 제공한다.
- 샘플의 작은 보조 글자와 옅은 색은 시각 재현값이다. 운영용 접근성 기준을 자동 충족한다고 간주하지 않는다. 필요한 대비·글자 크기·터치 영역 개선은 별도 검증하고 의도적인 변경으로 기록한다.
- 샘플의 `지금 체크`는 실제 서버 체크 없이 실행 흐름과 시간 갱신만 보여준다. 운영 기능으로 적용할 때 실제 API와 진행 상태를 연결한다.
- 샘플 안내 및 UI CONCEPT 문구는 디자인 샘플에만 표시한다.

## 11. 기존 React + Ant Design 프로젝트에 적용할 때

현재 프로젝트는 React와 Ant Design을 사용한다. 이 스타일을 적용하기 위해 라이브러리를 교체하지 않는다.

1. 색상과 폰트 토큰을 `frontend/src/app/theme.ts` 등 기존 중앙 테마에 반영한다.
2. 페이지 기본 배경, 헤더, 콘텐츠 폭, 페이지 제목을 공통 레이아웃에 적용한다.
3. 요약 패널·필터 바·테이블·상태 배지·Drawer를 공통 컴포넌트로 정리한다.
4. Ant Design 기본 token뿐 아니라 Menu / Tabs / Table / Tag / Input / Select / Button / Drawer의 세부 스타일을 조정한다.
5. 기본 테마 설정만으로 완료했다고 판단하지 말고 탭 표시선, 표 행 간격, 배지 크기와 상태 색을 비교한다.
6. 기존 API, 검색/정렬/URL 상태, 스크롤 복원, 권한, 데이터 집계, 등록 로직을 유지한다.
7. 실제 디자인 적용 대상에서는 기존 지원 기능을 샘플의 단순화된 기능으로 대체하지 않는다.

특히 전역 14px 설정만으로 세부 요소까지 동일해지지 않는다. 실제 샘플은 대부분의 보조 UI에 10~13px를 개별 적용한다. 다른 영역에 영향을 주지 않도록 페이지 또는 컴포넌트 단위로 CSS 범위를 제한한다.

## 12. 다른 LLM에게 전달할 실행 프롬프트

아래 프롬프트와 이 문서, 가능하면 두 원본 HTML을 함께 전달한다.

```text
첨부된 ui-guide.md를 디자인 명세로 사용하여 [대상 화면]에 Registry 샘플 스타일을 적용해줘.

목표는 첨부된 등록 현황 및 시스템 현황 HTML의 시각적 스타일을 재현하는 것이다.
색상, 폰트 스택, 글자 크기, 여백, 패널 크기, 상태 배지, 표 구성, 반응형 기준을
문서의 구체적인 값에 맞춰 구현하고, 임의로 다른 디자인으로 해석하지 마.

상단 가로 메뉴 → 브레드크럼 → 제목/설명/주요 동작 → 4칸 요약 패널 →
안내 배너 → 탭/필터/데이터 패널 → 푸터 순서를 유지해줘.
시스템 현황은 프로젝트 × 시스템 히트맵과 오른쪽 상세 Drawer를 사용해줘.

기존 프레임워크와 UI 라이브러리를 유지하고 기존 기능, API, 권한, URL 상태,
데이터 의미와 집계 규칙을 보존해줘. 샘플 숫자 및 Revision 데이터를 운영 데이터로
하드코딩하지 마. 실서비스에 샘플 안내 문구를 넣지 마.

폰트가 실제로 로딩되는지 확인하고, 원본 샘플의 폰트 fallback과 차이가 생기면 알려줘.
문서에서 명시한 시각적 수치를 기본으로 적용하되 접근성이나 기존 기능 때문에
수정이 필요하면 이유와 변경 값을 기록해줘.

가능한 환경에서 1440×1000 / 820×1000 / 390×844, 브라우저 배율 100%로 확인해줘.
스크린샷 비교가 가능하면 동일 환경에서 두 샘플과 비교해줘.
검색, 필터, 탭, 상세 패널, 닫기, 빈 결과가 실제 동작하는지 확인해줘.
최종 답변에는 수정 파일, 검증 결과, 원본과의 의도적인 차이를 요약해줘.
```

## 13. 완료 확인 기준

- [ ] 배경은 `#f7f8fa`, 주요 패널은 흰색이다.
- [ ] 헤더와 콘텐츠 폭, 제목 크기, 패널 여백이 명세와 맞는다.
- [ ] 요약 4칸은 하나의 패널 안에 배치된다.
- [ ] 제목과 필터 행이 분리되어 있다.
- [ ] 파란색 주요 버튼, 밑줄 탭, 얇은 표 구분선이 적용되어 있다.
- [ ] 표의 프로젝트명과 ID가 계층을 이룬다.
- [ ] 등록 배지와 시스템 상태 색상이 의미별로 일관된다.
- [ ] 시스템 현황의 범례·고정 첫 열·2단 헤더·Drawer가 구현되어 있다.
- [ ] 모바일에서 검색창과 요약이 재배치되고 표는 내부 스크롤한다.
- [ ] 검색·필터·상세 보기·탭·키보드 닫기가 동작한다.
- [ ] 기존 기능과 데이터 의미를 보존했다.
- [ ] 원본과 다른 폰트, 아이콘, 접근성 개선, 표시 규칙을 명시했다.

문서만으로 서로 다른 모델과 렌더링 환경에서 픽셀 단위 동일성을 보장할 수는 없다. 정확한 재현이 필요하면 원본 HTML/CSS를 직접 재사용하고, 동일한 글꼴과 브라우저에서 비교한다.

## 부록 A. 원본 공통 CSS

아래는 등록 현황 샘플에서 추출한 실제 CSS다. 간결한 토큰 테이블에서 생략된 색상·세부 수치까지 포함한다. 시스템 현황은 이 CSS 뒤에 부록 B를 적용한다. 기존 앱에 옮길 때는 `header`, `main`, `table` 같은 전역 선택자를 컴포넌트 범위로 제한한다.

```css
:root {
  font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans KR",sans-serif;
  color:#242a35;
  background:#f7f8fa;
  font-synthesis:none
}
* {
  box-sizing:border-box
}
body {
  margin:0;
  font-size:14px
}
button,input,select {
  font:inherit
}
button,select {
  cursor:pointer
}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible {
  outline:3px solid #94b7ff;
  outline-offset:3px
}
button {
  border:1px solid #e1e4ea;
  background:white;
  border-radius:7px;
  padding:9px 14px;
  color:#535c6c
}
header {
  height:70px;
  border-bottom:1px solid #e6e8ed;
  background:#fff;
  display:flex;
  align-items:center;
  padding:0 40px;
  gap:46px
}
.brand {
  display:flex;
  align-items:center;
  gap:10px;
  font-size:18px;
  font-weight:650;
  letter-spacing:-.7px
}
.logo {
  display:grid;
  place-items:center;
  width:30px;
  height:30px;
  background:#263b69;
  color:white;
  border-radius:8px;
  font-size:19px
}
nav {
  height:100%;
  display:flex;
  gap:32px
}
nav button {
  padding:0;
  border:0;
  background:transparent;
  border-radius:0;
  font-size:13px;
  position:relative
}
nav button.active {
  color:#284f9e;
  font-weight:600
}
nav button.active:after {
  content:"";
  height:2px;
  background:#365faa;
  position:absolute;
  bottom:0;
  left:0;
  right:0
}
.user {
  margin-left:auto;
  display:flex;
  align-items:center;
  gap:10px;
  font-size:12px;
  color:#667083
}
.avatar {
  width:30px;
  height:30px;
  border-radius:50%;
  background:#ecf0f6;
  display:grid;
  place-items:center;
  color:#4a5b7b;
  font-size:11px;
  font-weight:600
}
main {
  max-width:1360px;
  margin:auto;
  padding:38px 48px 30px
}
.breadcrumb {
  font-size:11px;
  color:#8a93a2;
  display:flex;
  gap:9px;
  margin-bottom:23px
}
.heading {
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:20px
}
h1 {
  font-size:28px;
  font-weight:650;
  letter-spacing:-1px;
  margin:0 0 10px
}
.subtitle {
  color:#7a8291;
  font-size:13px;
  margin:0
}
.primary {
  background:#315baf;
  color:white;
  border-color:#315baf;
  box-shadow:0 2px 3px #203d7010
}
.primary:hover {
  background:#244a95
}
.stats {
  display:grid;
  grid-template-columns:repeat(4,1fr);
  border:1px solid #e4e7ed;
  background:white;
  border-radius:10px;
  margin:29px 0 24px;
  padding:22px 0;
  box-shadow:0 2px 4px #182e4e03
}
.stat {
  padding:0 26px;
  border-right:1px solid #edf0f4
}
.stat:last-child {
  border:0
}
.stat-label {
  color:#778090;
  font-size:12px;
  margin-bottom:13px
}
.stat-num {
  font-size:29px;
  letter-spacing:-1px;
  font-weight:600
}
.stat-foot {
  color:#9299a5;
  font-size:11px;
  margin-top:8px
}
.stat-foot b {
  color:#4b866d;
  font-weight:500
}
.warning {
  color:#b98129
}
.notice {
  display:flex;
  align-items:center;
  gap:10px;
  padding:12px 16px;
  border:1px solid #eee2cb;
  background:#fffaf1;
  border-radius:7px;
  font-size:12px;
  color:#876635;
  margin-bottom:28px
}
.notice button {
  margin-left:auto;
  border:0;
  background:transparent;
  color:#8d6f41;
  font-size:12px;
  padding:2px
}
.panel {
  background:white;
  border:1px solid #e3e7ed;
  border-radius:10px;
  overflow:hidden;
  box-shadow:0 3px 6px #162c4f03
}
.panel-top {
  display:flex;
  align-items:center;
  justify-content:space-between;
  padding:0 23px;
  height:61px;
  border-bottom:1px solid #e9ecf1
}
.tabs {
  display:flex;
  gap:26px;
  height:100%
}
.tabs button {
  padding:0;
  border:0;
  border-radius:0;
  font-size:13px;
  color:#8a92a0;
  position:relative
}
.tabs .active {
  color:#303b4e;
  font-weight:600
}
.tabs .active:after {
  content:"";
  position:absolute;
  bottom:-1px;
  height:2px;
  left:0;
  right:0;
  background:#415f98
}
.panel-meta {
  font-size:11px;
  color:#949ca9;
  display:flex;
  align-items:center;
  gap:7px
}
.dot {
  width:5px;
  height:5px;
  border-radius:50%;
  background:#679a80
}
.filters {
  display:flex;
  gap:9px;
  padding:18px 23px;
  align-items:center
}
.search {
  position:relative;
  max-width:320px;
  flex:1
}
.search span {
  position:absolute;
  left:12px;
  top:10px;
  color:#8b94a4
}
.search input {
  width:100%;
  padding:9px 12px 9px 34px;
  border:1px solid #e1e5ec;
  border-radius:6px;
  background:#fff;
  font-size:12px;
  color:#3f4858
}
.search input::placeholder {
  color:#969eaa
}
select {
  padding:8px 26px 8px 12px;
  border:1px solid #e1e5ec;
  border-radius:6px;
  color:#657083;
  background:white;
  font-size:12px
}
.reset {
  border:0;
  margin-left:auto;
  font-size:12px;
  background:transparent;
  color:#8a93a3;
  padding:8px
}
.table-wrap {
  overflow:auto
}
table {
  border-collapse:collapse;
  width:100%;
  text-align:left;
  white-space:nowrap
}
th {
  background:#fafbfc;
  border-top:1px solid #eff1f5;
  border-bottom:1px solid #e8ebf0;
  font-weight:500;
  color:#8b93a1;
  font-size:11px;
  padding:13px 18px
}
td {
  padding:18px;
  border-bottom:1px solid #edf0f4;
  font-size:12px
}
th:first-child,td:first-child {
  padding-left:24px;
  width:39%
}
.project-cell {
  display:flex;
  gap:12px;
  align-items:center
}
.project-icon {
  width:34px;
  height:34px;
  border:1px solid #e4e8ef;
  border-radius:8px;
  display:grid;
  place-items:center;
  background:#f6f8fc;
  color:#7383a0;
  font-size:15px
}
.project-title {
  color:#303948;
  font-size:13px;
  font-weight:550
}
.project-id {
  font-size:10px;
  color:#99a1af;
  margin-top:5px;
  letter-spacing:.4px;
  font-family:monospace
}
.badge {
  display:inline-flex;
  align-items:center;
  gap:6px;
  padding:4px 8px;
  border-radius:5px;
  font-size:10px;
  background:#edf3fd;
  color:#577bb8
}
.badge:before {
  content:"";
  width:5px;
  height:5px;
  border-radius:50%;
  background:currentColor
}
.badge.completed {
  background:#eef5f0;
  color:#5f8a70
}
.badge.incomplete {
  background:#fcf3e5;
  color:#b28a45
}
.progress {
  display:flex;
  align-items:center;
  gap:10px;
  font-size:11px;
  color:#8891a0
}
.track {
  width:85px;
  height:4px;
  background:#edf0f5;
  border-radius:9px;
  overflow:hidden
}
.fill {
  height:100%;
  background:#7896c8;
  border-radius:9px
}
.team {
  display:flex;
  align-items:center;
  gap:7px;
  color:#778191
}
.team-icon {
  width:22px;
  height:22px;
  background:#eff1f5;
  color:#8a94a3;
  border-radius:50%;
  display:grid;
  place-items:center;
  font-size:9px
}
.due {
  color:#8690a1;
  font-size:11px
}
.due.urgent {
  color:#b18949
}
.row-action {
  padding:3px 7px;
  border:0;
  background:transparent;
  color:#929bab
}
tbody tr:hover {
  background:#fafbfd
}
tfoot td {
  border:0
}
.panel-bottom {
  display:flex;
  justify-content:space-between;
  align-items:center;
  padding:16px 23px;
  color:#929aa8;
  font-size:11px
}
.page-label {
  display:flex;
  align-items:center;
  gap:7px
}
.page-label span {
  width:27px;
  height:27px;
  display:grid;
  place-items:center;
  border:1px solid #dce3ee;
  border-radius:5px;
  background:#f4f7fc;
  color:#526d9c
}
footer {
  display:flex;
  justify-content:space-between;
  margin-top:22px;
  font-size:10px;
  color:#9ba3af
}
.sample-tag {
  display:inline-flex;
  gap:6px;
  align-items:center
}
dialog {
  border:1px solid #e0e5ed;
  border-radius:12px;
  padding:28px;
  width:min(440px,90vw);
  color:#364154;
  box-shadow:0 20px 80px #202e4820
}
dialog::backdrop {
  background:#15223940
}
dialog h2 {
  font-size:20px;
  margin-top:0
}
dialog p {
  line-height:1.8;
  color:#798394;
  font-size:13px
}
dialog input {
  padding:10px;
  border:1px solid #dfe4ec;
  border-radius:6px;
  width:100%;
  margin:12px 0 20px
}
.dialog-actions {
  display:flex;
  justify-content:flex-end;
  gap:8px
}
.empty {
  text-align:center;
  padding:50px;
  color:#929baa
}
@media(min-width:1500px) {
  main {
  padding-top:50px
}
.stats {
  margin-top:35px
}
td {
  padding-top:22px;
  padding-bottom:22px
}

}
@media(max-width:850px) {
  header {
  padding:0 20px;
  gap:25px
}
nav {
  gap:18px
}
.user .user-name {
  display:none
}
main {
  padding:28px 20px
}
.filters {
  flex-wrap:wrap
}
.search {
  min-width:100%;
  max-width:none
}
.stats {
  grid-template-columns:repeat(2,1fr);
  gap:22px
}
.stat:nth-child(2) {
  border:0
}
.heading {
  align-items:flex-start
}
h1 {
  font-size:24px
}
.notice {
  align-items:flex-start;
  line-height:1.6
}
.panel-meta {
  display:none
}
footer {
  gap:15px
}

}
@media(max-width:520px) {
  header {
  gap:15px
}
.brand {
  font-size:14px
}
nav {
  gap:14px
}
nav button {
  font-size:11px
}
.user {
  display:none
}
.heading .primary {
  font-size:11px;
  padding:9px
}
.subtitle {
  font-size:11px
}
.stat {
  padding:0 18px
}
.notice button {
  white-space:nowrap
}
footer {
  flex-direction:column
}

}
```

## 부록 B. 시스템 현황 추가 CSS

```css
nav a {
  display:flex;
  align-items:center;
  text-decoration:none;
  color:#727b89;
  font-size:13px;
  position:relative
}
nav a.active {
  color:#284f9e;
  font-weight:600
}
nav a.active:after {
  content:"";
  height:2px;
  background:#365faa;
  position:absolute;
  bottom:0;
  left:0;
  right:0
}
.health-stats {
  grid-template-columns:repeat(4,1fr)
}
.health-stats .stat {
  background:none;
  border-width:0 1px 0 0;
  border-color:#edf0f4;
  border-radius:0;
  text-align:left;
  cursor:pointer
}
.health-stats .stat[aria-pressed=true] {
  background:#f1f5fc
}
.health-stats .stat-label {
  display:flex;
  gap:7px;
  align-items:center
}
.state-dot {
  width:6px;
  height:6px;
  border-radius:50%;
  background:currentColor
}
.good {
  color:#56836d
}
.error {
  color:#b75b60
}
.warn {
  color:#b28a45
}
.need {
  color:#7382a1
}
.legend {
  display:flex;
  flex-wrap:wrap;
  gap:18px;
  padding:0 23px 17px;
  color:#8b94a3;
  font-size:11px
}
.legend span {
  display:flex;
  gap:6px;
  align-items:center
}
.heat-table {
  min-width:880px
}
.heat-table th,.heat-table td {
  text-align:center;
  padding:14px 10px
}
.heat-table th:first-child,.heat-table td:first-child {
  text-align:left;
  width:32%;
  padding-left:24px;
  position:sticky;
  left:0;
  background:white;
  z-index:1;
  box-shadow:1px 0 0 #edf0f4
}
.heat-table thead th:first-child {
  background:#fafbfc
}
.heat-table .scope {
  font-size:10px;
  color:#a0a8b4;
  font-weight:400;
  margin-top:5px
}
.heat-table .scope-header th {
  padding:10px;
  background:#f7f9fc;
  font-size:10px;
  letter-spacing:.2px
}
.cell {
  font-size:10px;
  border-radius:5px;
  min-width:65px;
  padding:6px 8px;
  border:1px solid transparent;
  display:inline-flex;
  justify-content:center;
  align-items:center;
  gap:5px;
  background:#eef5f0;
  color:#608672
}
.cell:hover {
  filter:brightness(.96);
  border-color:currentColor
}
.cell.error {
  background:#fbeff0;
  color:#b2676b
}
.cell.warn {
  background:#fff5e5;
  color:#ae8b4a
}
.cell.need {
  background:#eef1f8;
  color:#7d8ba7
}
.cell.done {
  background:#f0f2f5;
  color:#939baa
}
.cell.off,.cell.none {
  background:#f8f9fb;
  color:#b5bbc5
}
.revision {
  font-size:10px;
  padding:3px 6px;
  background:#f2f4f8;
  color:#8c96a7;
  border-radius:4px;
  margin-left:8px
}
.health-actions {
  display:flex;
  flex-direction:column;
  gap:9px;
  align-items:flex-end
}
.health-actions small {
  font-size:10px;
  color:#99a2af
}
.notice.error-notice {
  background:#fff8f7;
  border-color:#f0deda;
  color:#a26c64
}
.notice.error-notice button {
  color:#a26c64
}
aside.drawer {
  position:fixed;
  right:0;
  top:0;
  height:100vh;
  width:min(410px,100vw);
  z-index:5;
  background:#fff;
  padding:30px;
  box-shadow:-10px 0 50px #24334d15;
  border-left:1px solid #e3e7ed;
  overflow:auto
}
aside[hidden] {
  display:none
}
.drawer-close {
  float:right;
  border:0;
  padding:0;
  font-size:20px
}
.drawer-kicker {
  font-size:10px;
  color:#929caa;
  letter-spacing:1px;
  margin:40px 0 15px
}
.drawer h2 {
  font-size:23px;
  margin:0 0 10px
}
.drawer p {
  color:#8490a0;
  font-size:12px;
  line-height:1.8
}
.drawer dl {
  margin-top:28px;
  display:grid;
  grid-template-columns:100px 1fr;
  gap:20px;
  font-size:12px
}
.drawer dt {
  color:#969eaa
}
.drawer dd {
  margin:0;
  color:#455166
}
.drawer-message {
  background:#f8f9fc;
  border:1px solid #e9edf3;
  border-radius:8px;
  padding:18px;
  margin-top:30px
}
.drawer-message strong {
  font-size:12px
}
.drawer-message p {
  margin-bottom:0
}
.backdrop {
  position:fixed;
  inset:0;
  background:#24344c25;
  z-index:4
}
.backdrop[hidden] {
  display:none
}
.recheck-note {
  font-size:10px;
  color:#8b95a5;
  margin-top:14px
}
@media(max-width:850px) {
  .health-stats {
  grid-template-columns:repeat(2,1fr)
}
.health-actions small {
  display:none
}
.heat-table th:first-child,.heat-table td:first-child {
  min-width:240px
}
.legend {
  gap:12px
}
.health-stats .stat {
  border:0
}

}
```
