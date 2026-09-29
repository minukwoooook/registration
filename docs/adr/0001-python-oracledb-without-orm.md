# ORM 없이 python-oracledb로 직접 SQL 작성

**문제**: 이 시스템에는 ADMIN이 입력하는 동적 쿼리, 피벗 조회, Oracle 전용 문법이 많다. 팀에 SQLAlchemy 경험도 없다.

**결정**: `python-oracledb`(thin 모드, 동기 연결 풀)와 직접 작성한 Repository 함수를 쓰고, 조회 결과는 Pydantic 모델로 변환한다. 스키마 변경은 번호 SQL 파일과 `SCHEMA_VERSION` 테이블로 관리한다.

**근거**: SQLAlchemy도 `text()`로 모든 쿼리를 실행할 수 있다. 하지만 이 프로젝트에서 ORM 매핑과 Alembic이 주는 이점은 새로 배워야 하는 비용보다 작다고 판단했다.

## Considered Options

- **SQLAlchemy ORM + `text()`**: 기각. 학습 비용이 들고, 동적 쿼리가 많아 ORM의 이점이 제한적이다.
- **SQLAlchemy Core**: 기각. 같은 이유다.
