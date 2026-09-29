# 조회 API는 화면 단위, 쓰기 API는 자원 단위

**결정**: 등록 현황, 허브, 입력 폼, System 기준 화면, 히트맵은 각각 **화면 단위 조회 API** 하나로 계산을 마친 결과를 받는다. 예: `GET /overview`, `GET /projects/{id}/hub`, `GET /health/heatmap`. 쓰기는 자원 단위 API로 한다. 예: `POST /registrations`, `PATCH /registrations/{id}/values`.

**근거**: Registration Status, 추천, 히트맵 칸 우선순위, Alias 표시명, 지원 기간 기본값 같은 규칙을 **Backend 한 곳에만** 두기 위해서다. 자원 단위 조회를 Frontend가 조합하면 이 규칙들이 Frontend와 Backend에 두 벌로 생긴다. 데이터가 작아서 화면 하나 분량을 한 번에 돌려줘도 부담이 없다.

## Consequences

- 화면이 바뀌면 조회 API도 함께 바뀐다. 조회 API는 해당 화면만 쓰는 것으로 보고, 다른 화면에서 재사용하지 않는다.
