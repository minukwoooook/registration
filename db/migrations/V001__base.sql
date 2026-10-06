-- P0: migration history and code table.

CREATE TABLE R_SCHEMA_VERSION (
  VERSION     VARCHAR2(50) NOT NULL,
  APPLIED_AT  TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT R_PK_SCHEMA_VERSION PRIMARY KEY (VERSION)
);

-- Code values live here instead of CHECK constraints (ADR-0006).
-- SYSTEM_YN = 'Y': logic depends on the code; read-only on screen, changed only by migrations.
CREATE TABLE R_CODE (
  CODE_GROUP  VARCHAR2(30)  NOT NULL,
  CODE        VARCHAR2(50)  NOT NULL,
  CODE_NAME   VARCHAR2(200) NOT NULL,
  SORT_ORDER  NUMBER(5)     DEFAULT 0 NOT NULL,
  USE_YN      CHAR(1)       DEFAULT 'Y' NOT NULL,
  SYSTEM_YN   CHAR(1)       DEFAULT 'N' NOT NULL,
  CREATED_BY  VARCHAR2(50),
  CREATED_AT  TIMESTAMP     DEFAULT SYSTIMESTAMP NOT NULL,
  UPDATED_BY  VARCHAR2(50),
  UPDATED_AT  TIMESTAMP     DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT R_PK_CODE PRIMARY KEY (CODE_GROUP, CODE)
);
-- ADMIN_TEAM: our department's team codes (users in these teams are ADMIN).
-- Values differ per environment, so they are loaded by seed locally and by hand in the company DB.
