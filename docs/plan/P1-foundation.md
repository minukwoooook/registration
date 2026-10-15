# P1. 기반: 권한 · 기준 데이터 · ADMIN Query 실행기

**목표**: 이후 모든 단계가 기대는 권한 경계와 **쿼리 실행기(보안 경계, ADR-0005)**를 먼저 완성한다.

**DB** (`V002`)
- `CODE` 전체 그룹 seed(`SYSTEM_YN='Y'`: SCOPE, INPUT_TYPE, REG_STATUS, REG_ORIGIN, VALUE_SOURCE, REUSE_MODE, ACTION_TYPE, EVENT_TYPE, QUERY_PURPOSE 등).
- `ADMIN_QUERY`, `SUBCAT_TYPE`, `INPUT_TYPE_ATTR_DEF`(+ 4개 타입의 속성 정의 seed), `PROJECT_ATTR_DEF`.
- `db/dev`: Block·Label 목록 stub 테이블.

**Backend**
- `/admin/*` 권한 검사(403 `FORBIDDEN`), `GET /lookups`.
- **query executor**: SELECT/WITH 한 문장만 허용, 바인드 변수 화이트리스트, 타임아웃 5초(`call_timeout`), 최대 1000행(`truncated`), 용도별 결과 컬럼 검사, 위반은 422 `QUERY_REJECTED`. System 문맥이 필요한 검사(P System의 `:revision`, `:in_*` 대상)는 검사 함수의 자리만 두고 P2에서 채운다.
- `/admin/queries` CRUD + `POST /admin/queries/test`, 참조 중 삭제 409(P1에서는 Sub Category 타입의 목록 쿼리 참조, Input 참조는 P2부터). 테스트 실행의 샘플 Project 선택은 P3에서 연결한다.
- `/admin/subcat-types`, `/admin/project-attr-defs`, `/admin/codes`(`SYSTEM_YN='Y'`는 409).

**Frontend**
- ADMIN 라우트 가드와 권한 없음 화면, `ADMIN ▾` 메뉴, ADMIN 전환 버튼 줄.
- **쿼리 편집기 컴포넌트**(SQL 입력, [테스트 실행], 결과 표·오류 표시). 이후 옵션·기본값·Action·Health Check에서 재사용한다.
- S11 기준 정보: Sub Category 타입, Project 확장 속성, 코드 탭(팀별 과제명 탭은 P3).

**테스트 중점**: 실행기 단위 테스트를 가장 촘촘히 한다. DML·DDL·PL/SQL 블록, 여러 문장, 주석·문자열 안의 키워드, 화이트리스트 밖 바인드, 타임아웃, 1000행 초과, 결과 컬럼 누락.

**통합 테스트**
- ADMIN이 Block 타입을 만들고 목록 쿼리를 [테스트 실행]하면 stub의 Block 목록이 보인다.
- `DELETE FROM …`이나 `:foo` 바인드는 422와 사유를 보여준다.
- PM이 `/admin/settings`에 들어가면 권한 없음 화면이 보이고, API를 직접 부르면 403이다.
- `SYSTEM_YN='Y'` 코드는 화면에서 읽기 전용이고, API로 바꾸려 하면 409다.

---
