-- Listed Sub Category types for local screens: Block and Label read the db/dev stub lists.
-- (User Defined comes from V006.) In the company environment ADMIN registers these in S11
-- once the real source tables are known (docs/README.md → 미결 사항).

DECLARE
  q NUMBER;
BEGIN
  INSERT INTO R_ADMIN_QUERY (PURPOSE, SQL_TEXT, CREATED_BY, UPDATED_BY)
  VALUES ('SUBCAT_LIST',
          'SELECT BLOCK_NAME VALUE FROM DEV_BLOCK'
          || ' WHERE PROJECT_CODE = :project_code AND REVISION = :revision ORDER BY BLOCK_NAME',
          'SEED', 'SEED')
  RETURNING QUERY_ID INTO q;
  INSERT INTO R_SUBCAT_TYPE (TYPE_CODE, TYPE_NAME, LIST_QUERY_ID, NEED_REVISION_YN,
                           CREATED_BY, UPDATED_BY)
  VALUES ('BLOCK', 'Block', q, 'Y', 'SEED', 'SEED');

  INSERT INTO R_ADMIN_QUERY (PURPOSE, SQL_TEXT, CREATED_BY, UPDATED_BY)
  VALUES ('SUBCAT_LIST',
          'SELECT LABEL_NAME VALUE FROM DEV_LABEL'
          || ' WHERE PROJECT_CODE = :project_code AND REVISION = :revision ORDER BY LABEL_NAME',
          'SEED', 'SEED')
  RETURNING QUERY_ID INTO q;
  INSERT INTO R_SUBCAT_TYPE (TYPE_CODE, TYPE_NAME, LIST_QUERY_ID, NEED_REVISION_YN,
                           CREATED_BY, UPDATED_BY)
  VALUES ('LABEL', 'Label', q, 'Y', 'SEED', 'SEED');
END;
/
