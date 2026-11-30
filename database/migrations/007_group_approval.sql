-- 007: group join approval flag (additive)
ALTER TABLE conversations ADD require_approval NUMBER(1) DEFAULT 0 NOT NULL;
