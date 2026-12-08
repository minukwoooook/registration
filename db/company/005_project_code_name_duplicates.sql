-- Company DB only, before migrations/V029 (P9zzm, ADR-0044): V029 makes the Project Code +
-- NickName pair unique, both ignoring case and surrounding spaces. List the Projects that
-- would collide; rename one of each group by hand (the hub edit dialog), then apply V029.
-- No rows means ready.

SELECT p.PROJECT_ID, p.PROJECT_CODE, p.PROJECT_NAME, p.SOURCE
  FROM R_PROJECT p
 WHERE (UPPER(TRIM(p.PROJECT_CODE)), UPPER(TRIM(p.PROJECT_NAME))) IN (
       SELECT UPPER(TRIM(PROJECT_CODE)), UPPER(TRIM(PROJECT_NAME))
         FROM R_PROJECT
        GROUP BY UPPER(TRIM(PROJECT_CODE)), UPPER(TRIM(PROJECT_NAME))
       HAVING COUNT(*) > 1)
 ORDER BY UPPER(TRIM(p.PROJECT_CODE)), UPPER(TRIM(p.PROJECT_NAME)), p.PROJECT_ID;
