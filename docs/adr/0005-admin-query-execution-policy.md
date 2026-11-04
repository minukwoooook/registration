# ADMIN Query는 서비스 계정으로 실행하되 실행기에서 제한

**배경**: 부서원 누구나 ADMIN 페이지에서 쿼리를 입력할 수 있다. 대상 DB는 부서 DB 하나이고, 부서원들이 계정 정보를 모두 공유하고 있다.

**결정**: 조회 전용 계정이나 별도 접속 정보를 두지 않고 **서비스 계정으로 실행**한다. 대신 모든 ADMIN Query는 **단일 query executor**만 거치게 하고, 거기서 다음을 강제한다.
- SELECT/WITH 문만 허용
- 바인드 변수 화이트리스트(`:project_code`, `:revision`, `:item_name`, `:user_id`, `:in_<key>`)
- 타임아웃 5초, 최대 1000행
- 용도별 결과 컬럼 규약

## Consequences

- 보안 경계가 DB 권한이 아니라 실행기의 검증이다. 따라서 실행기를 우회하는 코드 경로를 만들면 안 된다.
- SELECT만 허용하는 규칙의 예외는 Sync Query(SYNC 용도) 하나다. 같은 실행기를 거친다. [ADR-0033](0033-sync-query-writes-to-system-db.md)
