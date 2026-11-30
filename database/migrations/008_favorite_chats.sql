-- 008: favorite chats flag (additive)
ALTER TABLE conversation_members ADD is_favorite NUMBER(1) DEFAULT 0 NOT NULL;
