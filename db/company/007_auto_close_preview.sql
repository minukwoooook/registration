-- Company DB only, after migrations/V034 and before the first close-projects run (P9zzu,
-- ADR-0049). Lists the Projects that run would close: ongoing, AUTO_CLOSE_YN = 'Y', a PRA
-- Date at least 30 days back, and no Registration other than DONE or DEACTIVATED.
-- Nothing records which Projects a person reopened before V034, so check the list and keep
-- open any that must stay ongoing:
--   UPDATE R_PROJECT SET AUTO_CLOSE_YN = 'N' WHERE PROJECT_ID IN (...);  -- then COMMIT
-- TRUNC(SYSDATE) is KST on the company DB, the batch's date too. It reads the
-- stored Registration Status, as the batch does: run it after that day's recompute-status.

SELECT p.PROJECT_ID, p.PROJECT_CODE, p.PROJECT_NAME, p.SOURCE, p.PRA_DATE,
       (SELECT COUNT(*) FROM R_REGISTRATION r WHERE r.PROJECT_ID = p.PROJECT_ID) AS REGISTRATIONS
  FROM R_PROJECT p
 WHERE p.STATUS = 'ONGOING'
   AND p.AUTO_CLOSE_YN = 'Y'
   AND p.PRA_DATE IS NOT NULL
   AND p.PRA_DATE + 30 <= TRUNC(SYSDATE)
   AND NOT EXISTS (SELECT 1 FROM R_REGISTRATION r
                    WHERE r.PROJECT_ID = p.PROJECT_ID
                      AND r.STATUS NOT IN ('DONE', 'DEACTIVATED'))
 ORDER BY p.PRA_DATE, p.PROJECT_CODE;
