# System 담당자 View는 세로형으로 제공하고, PIVOT SQL은 복사 기능으로

**결정**: 담당자에게는 `V_REG_SUMMARY`와 `V_REG_VALUE`(값 1개당 1행) 두 View만 제공한다. 가로형이 필요하면 ADMIN 페이지의 "PIVOT SQL 복사"로 System별 SQL을 받아 쓴다.

**갱신(P9zzd, 2026-11-27)**: `V_REG_VALUE`에 Registration의 `STATUS`, `MISSING_CNT`를 붙이고, 보이는 값이 없는 Registration(Input이 없는 System 포함)은 빈 행 1개로 나오게 한다. 담당자가 System에 상관없이 `V_REG_VALUE` 하나에 같은 조건(`SYSTEM_CODE`, `STATUS`)으로 조회하게 하려는 것이다. 버전의 모든 Input을 행으로 펼치는 격자형은 Item·다중 값·버전에서 빠진 Input까지 맞춰야 해서 무겁고, Input이 없는 System은 그래도 행이 없어 택하지 않았다. 일부만 입력된 Registration의 빈 Input은 여전히 행이 없다.

**갱신(P9zzf, 2026-12-01)**: 기존 시스템처럼 세로형으로도 받을 수 있게, ADMIN 페이지에서 System 전체의 세로형 SQL(`V_REG_VALUE`를 거르고 값 열을 `INPUT_DATA`로 부름)도 복사할 수 있게 한다. View는 바꾸지 않는다.

## Considered Options

- **System별 가로형 View를 자동 생성(DDL)**: 기각. 운영 중에 DDL을 실행해야 하고, 서비스 계정에 CREATE VIEW 권한이 필요하며, Input이 바뀔 때마다 View를 다시 생성해야 한다.
