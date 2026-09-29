# System 담당자 View는 세로형으로 제공하고, PIVOT SQL은 복사 기능으로

**결정**: 담당자에게는 `V_REG_SUMMARY`와 `V_REG_VALUE`(값 1개당 1행) 두 View만 제공한다. 가로형이 필요하면 ADMIN 페이지의 "PIVOT SQL 복사"로 System별 SQL을 받아 쓴다.

## Considered Options

- **System별 가로형 View를 자동 생성(DDL)**: 기각. 운영 중에 DDL을 실행해야 하고, 서비스 계정에 CREATE VIEW 권한이 필요하며, Input이 바뀔 때마다 View를 다시 생성해야 한다.
