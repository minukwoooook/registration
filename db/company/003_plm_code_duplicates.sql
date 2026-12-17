-- Company DB only. Lists the Projects that share a PLM code.
-- Since V033 (P9zzt, ADR-0048) several Projects may share one PLM code, so rows here are
-- normal. Run it before undoing V033 (re-adding R_UK_PROJECT_PLM_CODE): no rows means the
-- constraint can come back; otherwise fix or clear the extra codes first.
-- Before V017 (P9m, ADR-0027) it checked the same thing before that constraint was first added.

SELECT p.PLM_CODE, p.PROJECT_ID, p.PROJECT_CODE, p.PROJECT_NAME, p.SOURCE
  FROM R_PROJECT p
 WHERE p.PLM_CODE IN (SELECT PLM_CODE FROM R_PROJECT
                       WHERE PLM_CODE IS NOT NULL
                       GROUP BY PLM_CODE HAVING COUNT(*) > 1)
 ORDER BY p.PLM_CODE, p.PROJECT_ID;
