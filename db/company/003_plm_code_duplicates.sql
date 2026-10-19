-- Company DB only, before migrations/V017 (P9m, ADR-0027): V017 makes R_PROJECT.PLM_CODE
-- unique. List the Projects that share a PLM code; fix or clear the extra ones by hand
-- (PATCH /projects/{id} or the hub edit dialog), then apply V017. No rows means ready.

SELECT p.PLM_CODE, p.PROJECT_ID, p.PROJECT_CODE, p.PROJECT_NAME, p.SOURCE
  FROM R_PROJECT p
 WHERE p.PLM_CODE IN (SELECT PLM_CODE FROM R_PROJECT
                       WHERE PLM_CODE IS NOT NULL
                       GROUP BY PLM_CODE HAVING COUNT(*) > 1)
 ORDER BY p.PLM_CODE, p.PROJECT_ID;
