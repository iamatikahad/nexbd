-- 002_social_chat.sql — Friends, contacts, chat, social feed, groups
-- Plain SQL only. Oracle 12c compatible.

-- ============ FRIENDS & CONTACTS ============
CREATE TABLE friendships (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  friend_id NUMBER NOT NULL REFERENCES users(id),
  status VARCHAR2(20) DEFAULT 'ACCEPTED' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  deleted_at TIMESTAMP,
  CONSTRAINT friendships_uq UNIQUE (user_id, friend_id),
  CONSTRAINT friendships_chk CHECK (user_id != friend_id)
);

CREATE SEQUENCE friendships_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_friends_user ON friendships(user_id, status);
CREATE INDEX idx_friends_friend ON friendships(friend_id, status);

CREATE TABLE friend_requests (
  id NUMBER PRIMARY KEY,
  sender_id NUMBER NOT NULL REFERENCES users(id),
  receiver_id NUMBER NOT NULL REFERENCES users(id),
  message VARCHAR2(500),
  status VARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  responded_at TIMESTAMP,
  CONSTRAINT friend_requests_uq UNIQUE (sender_id, receiver_id),
  CONSTRAINT friend_requests_chk CHECK (sender_id != receiver_id),
  CONSTRAINT friend_requests_status_chk CHECK (status IN ('PENDING','ACCEPTED','DECLINED','CANCELLED','BLOCKED'))
);

CREATE SEQUENCE friend_requests_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_friendreq_receiver ON friend_requests(receiver_id, status);
CREATE INDEX idx_friendreq_sender ON friend_requests(sender_id, status);

CREATE TABLE blocked_users (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  blocked_user_id NUMBER NOT NULL REFERENCES users(id),
  reason VARCHAR2(500),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT blocked_users_uq UNIQUE (user_id, blocked_user_id),
  CONSTRAINT blocked_chk CHECK (user_id != blocked_user_id)
);

CREATE SEQUENCE blocked_users_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE contact_groups (
  id NUMBER PRIMARY KEY,
  owner_id NUMBER NOT NULL REFERENCES users(id),
  name VARCHAR2(100) NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  deleted_at TIMESTAMP
);

CREATE SEQUENCE contact_groups_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE contact_group_members (
  id NUMBER PRIMARY KEY,
  group_id NUMBER NOT NULL REFERENCES contact_groups(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT cgm_uq UNIQUE (group_id, user_id)
);

CREATE SEQUENCE contact_group_members_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE contacts (
  id NUMBER PRIMARY KEY,
  owner_id NUMBER NOT NULL REFERENCES users(id),
  phone VARCHAR2(20),
  display_name VARCHAR2(150),
  user_id NUMBER REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  CONSTRAINT contacts_owner_phone_uq UNIQUE (owner_id, phone)
);

CREATE SEQUENCE contacts_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_contacts_owner ON contacts(owner_id);

-- ============ CHAT ============
CREATE TABLE conversations (
  id NUMBER PRIMARY KEY,
  type VARCHAR2(20) DEFAULT 'DIRECT' NOT NULL,
  title VARCHAR2(200),
  avatar_url VARCHAR2(500),
  description VARCHAR2(1000),
  created_by NUMBER REFERENCES users(id),
  is_group_admin_only_post NUMBER(1) DEFAULT 0 NOT NULL,
  disappearing_seconds NUMBER,
  last_message_id NUMBER,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT conversations_type_chk CHECK (type IN ('DIRECT','GROUP','COMMUNITY','BROADCAST'))
);

CREATE SEQUENCE conversations_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_conversations_type ON conversations(type);

CREATE TABLE conversation_members (
  id NUMBER PRIMARY KEY,
  conversation_id NUMBER NOT NULL REFERENCES conversations(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  role VARCHAR2(20) DEFAULT 'MEMBER' NOT NULL,
  last_read_message_id NUMBER,
  joined_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  left_at TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT conv_members_uq UNIQUE (conversation_id, user_id),
  CONSTRAINT conv_members_role_chk CHECK (role IN ('OWNER','ADMIN','MEMBER'))
);

CREATE SEQUENCE conversation_members_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_conv_members_user ON conversation_members(user_id, conversation_id);
CREATE INDEX idx_conv_members_conv ON conversation_members(conversation_id);

CREATE TABLE messages (
  id NUMBER PRIMARY KEY,
  conversation_id NUMBER NOT NULL REFERENCES conversations(id),
  sender_id NUMBER REFERENCES users(id),
  msg_type VARCHAR2(20) DEFAULT 'TEXT' NOT NULL,
  content CLOB,
  media_id NUMBER REFERENCES media_files(id),
  reply_to_id NUMBER REFERENCES messages(id),
  forwarded_from_id NUMBER REFERENCES messages(id),
  location_lat NUMBER,
  location_lng NUMBER,
  location_name VARCHAR2(300),
  is_edited NUMBER(1) DEFAULT 0 NOT NULL,
  is_deleted NUMBER(1) DEFAULT 0 NOT NULL,
  deleted_for_everyone NUMBER(1) DEFAULT 0 NOT NULL,
  pinned NUMBER(1) DEFAULT 0 NOT NULL,
  pinned_at TIMESTAMP,
  pinned_by NUMBER REFERENCES users(id),
  expires_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  edited_at TIMESTAMP,
  CONSTRAINT messages_type_chk CHECK (msg_type IN ('TEXT','IMAGE','VIDEO','VOICE','FILE','AUDIO','LOCATION','CONTACT','SYSTEM','STICKER'))
);

CREATE SEQUENCE messages_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_messages_conv ON messages(conversation_id, id);
CREATE INDEX idx_messages_sender ON messages(sender_id);

CREATE TABLE message_reactions (
  id NUMBER PRIMARY KEY,
  message_id NUMBER NOT NULL REFERENCES messages(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  emoji VARCHAR2(20) NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT msg_reactions_uq UNIQUE (message_id, user_id, emoji)
);

CREATE SEQUENCE message_reactions_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_msg_reactions_msg ON message_reactions(message_id);

CREATE TABLE favorite_messages (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  message_id NUMBER NOT NULL REFERENCES messages(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT fav_msg_uq UNIQUE (user_id, message_id)
);

CREATE SEQUENCE favorite_messages_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE message_deletions (
  id NUMBER PRIMARY KEY,
  message_id NUMBER NOT NULL REFERENCES messages(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT msg_del_uq UNIQUE (message_id, user_id)
);

CREATE SEQUENCE message_deletions_seq START WITH 1 INCREMENT BY 1 NOCACHE;

-- ============ SOCIAL / MOMENTS ============
CREATE TABLE posts (
  id NUMBER PRIMARY KEY,
  author_id NUMBER NOT NULL REFERENCES users(id),
  text_content CLOB,
  post_type VARCHAR2(20) DEFAULT 'TEXT' NOT NULL,
  visibility VARCHAR2(20) DEFAULT 'PUBLIC' NOT NULL,
  like_count NUMBER DEFAULT 0 NOT NULL,
  comment_count NUMBER DEFAULT 0 NOT NULL,
  share_count NUMBER DEFAULT 0 NOT NULL,
  is_deleted NUMBER(1) DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT posts_type_chk CHECK (post_type IN ('TEXT','PHOTO','VIDEO','MIXED','REPOST')),
  CONSTRAINT posts_vis_chk CHECK (visibility IN ('PUBLIC','FRIENDS','PRIVATE'))
);

CREATE SEQUENCE posts_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_posts_author ON posts(author_id, created_at);

CREATE TABLE post_media (
  id NUMBER PRIMARY KEY,
  post_id NUMBER NOT NULL REFERENCES posts(id),
  media_id NUMBER NOT NULL REFERENCES media_files(id),
  position NUMBER DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE post_media_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_post_media_post ON post_media(post_id);

CREATE TABLE post_likes (
  id NUMBER PRIMARY KEY,
  post_id NUMBER NOT NULL REFERENCES posts(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT post_likes_uq UNIQUE (post_id, user_id)
);

CREATE SEQUENCE post_likes_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE post_comments (
  id NUMBER PRIMARY KEY,
  post_id NUMBER NOT NULL REFERENCES posts(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  parent_id NUMBER REFERENCES post_comments(id),
  text_content VARCHAR2(2000) NOT NULL,
  is_deleted NUMBER(1) DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  deleted_at TIMESTAMP
);

CREATE SEQUENCE post_comments_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_post_comments_post ON post_comments(post_id, created_at);

CREATE TABLE post_shares (
  id NUMBER PRIMARY KEY,
  post_id NUMBER NOT NULL REFERENCES posts(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE post_shares_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE follows (
  id NUMBER PRIMARY KEY,
  follower_id NUMBER NOT NULL REFERENCES users(id),
  followee_id NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT follows_uq UNIQUE (follower_id, followee_id),
  CONSTRAINT follows_chk CHECK (follower_id != followee_id)
);

CREATE SEQUENCE follows_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_follows_follower ON follows(follower_id);
CREATE INDEX idx_follows_followee ON follows(followee_id);

CREATE TABLE saved_posts (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  post_id NUMBER NOT NULL REFERENCES posts(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT saved_posts_uq UNIQUE (user_id, post_id)
);

CREATE SEQUENCE saved_posts_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE stories (
  id NUMBER PRIMARY KEY,
  author_id NUMBER NOT NULL REFERENCES users(id),
  media_id NUMBER REFERENCES media_files(id),
  caption VARCHAR2(500),
  visibility VARCHAR2(20) DEFAULT 'EVERYONE' NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  deleted_at TIMESTAMP
);

CREATE SEQUENCE stories_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_stories_author ON stories(author_id, expires_at);

CREATE TABLE story_views (
  id NUMBER PRIMARY KEY,
  story_id NUMBER NOT NULL REFERENCES stories(id),
  viewer_id NUMBER NOT NULL REFERENCES users(id),
  viewed_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT story_views_uq UNIQUE (story_id, viewer_id)
);

CREATE SEQUENCE story_views_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE hashtags (
  id NUMBER PRIMARY KEY,
  tag VARCHAR2(100) NOT NULL UNIQUE,
  usage_count NUMBER DEFAULT 0 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE hashtags_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE post_hashtags (
  id NUMBER PRIMARY KEY,
  post_id NUMBER NOT NULL REFERENCES posts(id),
  hashtag_id NUMBER NOT NULL REFERENCES hashtags(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT post_hashtags_uq UNIQUE (post_id, hashtag_id)
);

CREATE SEQUENCE post_hashtags_seq START WITH 1 INCREMENT BY 1 NOCACHE;

-- ============ REPORTS / SAFETY ============
CREATE TABLE user_reports (
  id NUMBER PRIMARY KEY,
  reporter_id NUMBER NOT NULL REFERENCES users(id),
  target_type VARCHAR2(30) NOT NULL,
  target_id NUMBER NOT NULL,
  reason VARCHAR2(50) NOT NULL,
  details VARCHAR2(2000),
  status VARCHAR2(20) DEFAULT 'OPEN' NOT NULL,
  resolved_by NUMBER REFERENCES users(id),
  resolved_at TIMESTAMP,
  resolution_note VARCHAR2(1000),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE user_reports_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_reports_status ON user_reports(status, created_at);

CREATE TABLE content_moderation (
  id NUMBER PRIMARY KEY,
  content_type VARCHAR2(30) NOT NULL,
  content_id NUMBER NOT NULL,
  flagged_reason VARCHAR2(100),
  status VARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  reviewed_by NUMBER REFERENCES users(id),
  reviewed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE SEQUENCE content_moderation_seq START WITH 1 INCREMENT BY 1 NOCACHE;
