-- P9zzx: the Host header each external API call came in on, so calls to the company instance
-- and the closed-network EXT_ONLY instance can be told apart (erd.md 7). Older rows stay NULL.
-- Undo (after going back to the older Backend, which does not write it):
--   ALTER TABLE R_EXT_CALL_LOG DROP COLUMN REQUEST_HOST;

ALTER TABLE R_EXT_CALL_LOG ADD (REQUEST_HOST VARCHAR2(255));
