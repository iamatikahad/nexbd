-- ============================================================================
-- 018_superapp_foundation.sql — Stage 1 foundation schema for the NexBD
-- Super-App modules (Health, Education, Family, Emergency, Community,
-- Rewards, Document Vault, Developer Platform, Daily Services, AI Gateway,
-- Entertainment, Travel, Marketplace 2.0).
-- ADDITIVE ONLY. Plain SQL, Oracle 12c compatible. No existing data touched.
-- ============================================================================

-- ============ B. HEALTHCARE (named healthcare_* to avoid clash with the
--              existing `health` API-probe module) ============
CREATE TABLE doctors (
  id NUMBER PRIMARY KEY,
  user_id NUMBER REFERENCES users(id),
  name NVARCHAR2(200) NOT NULL,
  specialty NVARCHAR2(150) NOT NULL,
  qualifications NCLOB,
  facility_name NVARCHAR2(200),
  district_id NUMBER REFERENCES districts(id),
  upazila_id NUMBER REFERENCES upazilas(id),
  consultation_fee_bdt NUMBER(12,2) DEFAULT 0,
  bio NVARCHAR2(2000),
  is_verified NUMBER(1) DEFAULT 0,
  status NVARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT doctors_status_chk CHECK (status IN ('PENDING','ACTIVE','SUSPENDED','REJECTED'))
);
CREATE SEQUENCE doctors_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_doctors_district ON doctors(district_id, status);
CREATE INDEX idx_doctors_specialty ON doctors(UPPER(specialty));

CREATE TABLE hospitals (
  id NUMBER PRIMARY KEY,
  name NVARCHAR2(200) NOT NULL,
  hospital_type NVARCHAR2(50),
  address NVARCHAR2(500),
  district_id NUMBER REFERENCES districts(id),
  upazila_id NUMBER REFERENCES upazilas(id),
  phone NVARCHAR2(30),
  lat NUMBER(10,7),
  lng NUMBER(10,7),
  has_emergency NUMBER(1) DEFAULT 0,
  is_verified NUMBER(1) DEFAULT 0,
  status NVARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE hospitals_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_hospitals_district ON hospitals(district_id, status);

CREATE TABLE diagnostic_centers (
  id NUMBER PRIMARY KEY,
  name NVARCHAR2(200) NOT NULL,
  address NVARCHAR2(500),
  district_id NUMBER REFERENCES districts(id),
  upazila_id NUMBER REFERENCES upazilas(id),
  phone NVARCHAR2(30),
  services NCLOB,
  is_verified NUMBER(1) DEFAULT 0,
  status NVARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE diagnostic_centers_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_diag_district ON diagnostic_centers(district_id, status);

CREATE TABLE health_appointments (
  id NUMBER PRIMARY KEY,
  patient_id NUMBER NOT NULL REFERENCES users(id),
  doctor_id NUMBER REFERENCES doctors(id),
  hospital_id NUMBER REFERENCES hospitals(id),
  diagnostic_id NUMBER REFERENCES diagnostic_centers(id),
  appt_type NVARCHAR2(20) DEFAULT 'IN_PERSON' NOT NULL,
  scheduled_at TIMESTAMP NOT NULL,
  reason NVARCHAR2(1000),
  status NVARCHAR2(20) DEFAULT 'REQUESTED' NOT NULL,
  fee_bdt NUMBER(12,2) DEFAULT 0,
  meeting_ref NVARCHAR2(200),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  CONSTRAINT health_appt_type_chk CHECK (appt_type IN ('IN_PERSON','VIDEO')),
  CONSTRAINT health_appt_status_chk CHECK (status IN ('REQUESTED','CONFIRMED','COMPLETED','CANCELLED','NO_SHOW'))
);
CREATE SEQUENCE health_appointments_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_health_appt_patient ON health_appointments(patient_id, status);
CREATE INDEX idx_health_appt_doctor ON health_appointments(doctor_id, scheduled_at);

CREATE TABLE health_records (
  id NUMBER PRIMARY KEY,
  patient_id NUMBER NOT NULL REFERENCES users(id),
  record_type NVARCHAR2(50) NOT NULL,
  title NVARCHAR2(300) NOT NULL,
  description NVARCHAR2(2000),
  media_id NUMBER REFERENCES media_files(id),
  visibility NVARCHAR2(20) DEFAULT 'PRIVATE' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT health_rec_vis_chk CHECK (visibility IN ('PRIVATE','CARE_TEAM'))
);
CREATE SEQUENCE health_records_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_health_records_patient ON health_records(patient_id, deleted_at);

CREATE TABLE prescriptions (
  id NUMBER PRIMARY KEY,
  appointment_id NUMBER REFERENCES health_appointments(id),
  patient_id NUMBER NOT NULL REFERENCES users(id),
  doctor_id NUMBER REFERENCES doctors(id),
  items NCLOB NOT NULL,
  notes NVARCHAR2(2000),
  status NVARCHAR2(20) DEFAULT 'ISSUED' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE prescriptions_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_prescriptions_patient ON prescriptions(patient_id);

CREATE TABLE health_consents (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  scope NVARCHAR2(50) NOT NULL,
  granted NUMBER(1) NOT NULL,
  granted_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  revoked_at TIMESTAMP,
  CONSTRAINT health_consents_uq UNIQUE (user_id, scope)
);
CREATE SEQUENCE health_consents_seq START WITH 1 INCREMENT BY 1 NOCACHE;

-- ============ C. EDUCATION ============
CREATE TABLE courses (
  id NUMBER PRIMARY KEY,
  instructor_id NUMBER NOT NULL REFERENCES users(id),
  title NVARCHAR2(300) NOT NULL,
  description NCLOB,
  category NVARCHAR2(100),
  difficulty NVARCHAR2(30) DEFAULT 'BEGINNER' NOT NULL,
  price_bdt NUMBER(12,2) DEFAULT 0,
  cover_media_id NUMBER REFERENCES media_files(id),
  status NVARCHAR2(20) DEFAULT 'DRAFT' NOT NULL,
  rating_avg NUMBER(3,2) DEFAULT 0,
  rating_count NUMBER DEFAULT 0,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT courses_status_chk CHECK (status IN ('DRAFT','PUBLISHED','ARCHIVED'))
);
CREATE SEQUENCE courses_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_courses_instructor ON courses(instructor_id, status);
CREATE INDEX idx_courses_category ON courses(category, status);

CREATE TABLE course_lessons (
  id NUMBER PRIMARY KEY,
  course_id NUMBER NOT NULL REFERENCES courses(id),
  title NVARCHAR2(300) NOT NULL,
  content NCLOB,
  media_id NUMBER REFERENCES media_files(id),
  sort_order NUMBER DEFAULT 0,
  duration_min NUMBER DEFAULT 0,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE course_lessons_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_lessons_course ON course_lessons(course_id, sort_order);

CREATE TABLE enrollments (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  course_id NUMBER NOT NULL REFERENCES courses(id),
  progress_pct NUMBER(5,2) DEFAULT 0,
  status NVARCHAR2(20) DEFAULT 'ENROLLED' NOT NULL,
  enrolled_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  completed_at TIMESTAMP,
  CONSTRAINT enrollments_uq UNIQUE (user_id, course_id),
  CONSTRAINT enroll_status_chk CHECK (status IN ('ENROLLED','COMPLETED','DROPPED'))
);
CREATE SEQUENCE enrollments_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_enroll_user ON enrollments(user_id, status);

CREATE TABLE quizzes (
  id NUMBER PRIMARY KEY,
  course_id NUMBER REFERENCES courses(id),
  title NVARCHAR2(300) NOT NULL,
  description NVARCHAR2(1000),
  pass_score NUMBER(5,2) DEFAULT 60,
  time_limit_min NUMBER,
  status NVARCHAR2(20) DEFAULT 'PUBLISHED' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE quizzes_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_quizzes_course ON quizzes(course_id);

CREATE TABLE quiz_questions (
  id NUMBER PRIMARY KEY,
  quiz_id NUMBER NOT NULL REFERENCES quizzes(id),
  question_text NCLOB NOT NULL,
  options NCLOB NOT NULL,
  correct_index NUMBER NOT NULL,
  marks NUMBER(6,2) DEFAULT 1
);
CREATE SEQUENCE quiz_questions_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_quiz_q ON quiz_questions(quiz_id);

CREATE TABLE quiz_attempts (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  quiz_id NUMBER NOT NULL REFERENCES quizzes(id),
  score NUMBER(6,2),
  total NUMBER(6,2),
  passed NUMBER(1),
  answers NCLOB,
  started_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  submitted_at TIMESTAMP
);
CREATE SEQUENCE quiz_attempts_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_quiz_att_user ON quiz_attempts(user_id, quiz_id);

CREATE TABLE certificates (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  course_id NUMBER REFERENCES courses(id),
  code NVARCHAR2(50) NOT NULL UNIQUE,
  title NVARCHAR2(300) NOT NULL,
  issued_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE certificates_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_certs_user ON certificates(user_id);

-- ============ L. FAMILY ============
CREATE TABLE families (
  id NUMBER PRIMARY KEY,
  name NVARCHAR2(200) NOT NULL,
  created_by NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE families_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE family_members (
  id NUMBER PRIMARY KEY,
  family_id NUMBER NOT NULL REFERENCES families(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  role NVARCHAR2(20) DEFAULT 'MEMBER' NOT NULL,
  status NVARCHAR2(20) DEFAULT 'INVITED' NOT NULL,
  invited_by NUMBER REFERENCES users(id),
  joined_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT family_members_uq UNIQUE (family_id, user_id),
  CONSTRAINT fam_mem_role_chk CHECK (role IN ('ADMIN','MEMBER')),
  CONSTRAINT fam_mem_status_chk CHECK (status IN ('INVITED','ACTIVE','LEFT'))
);
CREATE SEQUENCE family_members_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_fam_mem_user ON family_members(user_id, status);
CREATE INDEX idx_fam_mem_family ON family_members(family_id, status);

CREATE TABLE family_events (
  id NUMBER PRIMARY KEY,
  family_id NUMBER NOT NULL REFERENCES families(id),
  title NVARCHAR2(300) NOT NULL,
  event_at TIMESTAMP NOT NULL,
  location NVARCHAR2(300),
  created_by NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE family_events_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_fam_events ON family_events(family_id, event_at);

CREATE TABLE family_items (
  id NUMBER PRIMARY KEY,
  family_id NUMBER NOT NULL REFERENCES families(id),
  title NVARCHAR2(300) NOT NULL,
  done NUMBER(1) DEFAULT 0 NOT NULL,
  created_by NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE family_items_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_fam_items ON family_items(family_id, done);

-- ============ M. EMERGENCY ============
CREATE TABLE emergency_contacts (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  name NVARCHAR2(200) NOT NULL,
  phone NVARCHAR2(30) NOT NULL,
  relation NVARCHAR2(50),
  is_primary NUMBER(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE emergency_contacts_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_emerg_contacts_user ON emergency_contacts(user_id);

CREATE TABLE blood_donors (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id) UNIQUE,
  blood_group NVARCHAR2(5) NOT NULL,
  district_id NUMBER REFERENCES districts(id),
  upazila_id NUMBER REFERENCES upazilas(id),
  last_donated_at TIMESTAMP,
  available NUMBER(1) DEFAULT 1 NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);
CREATE SEQUENCE blood_donors_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_district ON blood_donors(district_id, available);

-- ============ I. COMMUNITY ============
CREATE TABLE communities (
  id NUMBER PRIMARY KEY,
  name NVARCHAR2(200) NOT NULL,
  community_type NVARCHAR2(20) NOT NULL,
  district_id NUMBER REFERENCES districts(id),
  upazila_id NUMBER REFERENCES upazilas(id),
  description NVARCHAR2(2000),
  avatar_media_id NUMBER REFERENCES media_files(id),
  created_by NUMBER NOT NULL REFERENCES users(id),
  members_count NUMBER DEFAULT 0,
  status NVARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE communities_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_communities_geo ON communities(community_type, district_id, upazila_id);

CREATE TABLE community_members (
  id NUMBER PRIMARY KEY,
  community_id NUMBER NOT NULL REFERENCES communities(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  role NVARCHAR2(20) DEFAULT 'MEMBER' NOT NULL,
  status NVARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL,
  joined_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT community_members_uq UNIQUE (community_id, user_id),
  CONSTRAINT comm_mem_role_chk CHECK (role IN ('ADMIN','MODERATOR','MEMBER')),
  CONSTRAINT comm_mem_status_chk CHECK (status IN ('ACTIVE','REQUESTED','BANNED'))
);
CREATE SEQUENCE community_members_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_comm_mem_user ON community_members(user_id, status);
CREATE INDEX idx_comm_mem_comm ON community_members(community_id, status);

CREATE TABLE community_announcements (
  id NUMBER PRIMARY KEY,
  community_id NUMBER NOT NULL REFERENCES communities(id),
  author_id NUMBER NOT NULL REFERENCES users(id),
  title NVARCHAR2(300) NOT NULL,
  body NCLOB,
  is_pinned NUMBER(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE community_announcements_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_comm_ann ON community_announcements(community_id, is_pinned, created_at);

CREATE TABLE community_listings (
  id NUMBER PRIMARY KEY,
  community_id NUMBER NOT NULL REFERENCES communities(id),
  author_id NUMBER NOT NULL REFERENCES users(id),
  listing_type NVARCHAR2(30) NOT NULL,
  title NVARCHAR2(300) NOT NULL,
  description NVARCHAR2(2000),
  status NVARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  CONSTRAINT comm_list_type_chk CHECK (listing_type IN ('LOST_FOUND','VOLUNTEER','INITIATIVE','JOB','OTHER')),
  CONSTRAINT comm_list_status_chk CHECK (status IN ('ACTIVE','CLOSED'))
);
CREATE SEQUENCE community_listings_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_comm_list ON community_listings(community_id, listing_type, status);

-- ============ O. REWARDS (auditable ledger — never fabricated balances) ============
CREATE TABLE reward_entries (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  points NUMBER NOT NULL,
  entry_type NVARCHAR2(20) NOT NULL,
  ref_type NVARCHAR2(50),
  ref_id NUMBER,
  balance_after NUMBER NOT NULL,
  note NVARCHAR2(500),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT reward_type_chk CHECK (entry_type IN ('EARN','REDEEM','EXPIRE','ADJUST'))
);
CREATE SEQUENCE reward_entries_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_reward_user ON reward_entries(user_id, created_at);

CREATE TABLE reward_campaigns (
  id NUMBER PRIMARY KEY,
  name NVARCHAR2(200) NOT NULL,
  description NVARCHAR2(1000),
  campaign_type NVARCHAR2(30) DEFAULT 'PROMOTION' NOT NULL,
  rules NCLOB,
  starts_at TIMESTAMP,
  ends_at TIMESTAMP,
  budget_points NUMBER,
  status NVARCHAR2(20) DEFAULT 'DRAFT' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT reward_camp_status_chk CHECK (status IN ('DRAFT','ACTIVE','PAUSED','ENDED'))
);
CREATE SEQUENCE reward_campaigns_seq START WITH 1 INCREMENT BY 1 NOCACHE;

-- ============ J. DIGITAL IDENTITY — secure document vault ============
CREATE TABLE user_documents (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  title NVARCHAR2(300) NOT NULL,
  doc_type NVARCHAR2(50) NOT NULL,
  media_id NUMBER NOT NULL REFERENCES media_files(id),
  pinned NUMBER(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP
);
CREATE SEQUENCE user_documents_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_user_docs ON user_documents(user_id, deleted_at);

-- ============ N. DEVELOPER PLATFORM ============
CREATE TABLE api_apps (
  id NUMBER PRIMARY KEY,
  owner_id NUMBER NOT NULL REFERENCES users(id),
  name NVARCHAR2(200) NOT NULL,
  description NVARCHAR2(1000),
  status NVARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT api_apps_status_chk CHECK (status IN ('ACTIVE','SUSPENDED'))
);
CREATE SEQUENCE api_apps_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_api_apps_owner ON api_apps(owner_id);

CREATE TABLE api_keys (
  id NUMBER PRIMARY KEY,
  app_id NUMBER NOT NULL REFERENCES api_apps(id),
  name NVARCHAR2(200) NOT NULL,
  key_prefix NVARCHAR2(20) NOT NULL,
  key_hash NVARCHAR2(128) NOT NULL UNIQUE,
  scopes NCLOB,
  status NVARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL,
  last_used_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT api_keys_status_chk CHECK (status IN ('ACTIVE','REVOKED'))
);
CREATE SEQUENCE api_keys_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_api_keys_app ON api_keys(app_id, status);

CREATE TABLE webhooks (
  id NUMBER PRIMARY KEY,
  app_id NUMBER NOT NULL REFERENCES api_apps(id),
  url NVARCHAR2(500) NOT NULL,
  events NCLOB,
  secret_hash NVARCHAR2(128),
  status NVARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT webhooks_status_chk CHECK (status IN ('ACTIVE','DISABLED'))
);
CREATE SEQUENCE webhooks_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_webhooks_app ON webhooks(app_id, status);

CREATE TABLE webhook_deliveries (
  id NUMBER PRIMARY KEY,
  webhook_id NUMBER NOT NULL REFERENCES webhooks(id),
  event_type NVARCHAR2(100) NOT NULL,
  payload NCLOB,
  status NVARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  attempts NUMBER DEFAULT 0,
  last_attempt_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT wh_deliv_status_chk CHECK (status IN ('PENDING','DELIVERED','FAILED'))
);
CREATE SEQUENCE webhook_deliveries_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_wh_deliv ON webhook_deliveries(webhook_id, status);

CREATE TABLE api_usage_daily (
  id NUMBER PRIMARY KEY,
  api_key_id NUMBER NOT NULL REFERENCES api_keys(id),
  usage_date DATE NOT NULL,
  endpoint NVARCHAR2(300) NOT NULL,
  request_count NUMBER DEFAULT 0,
  CONSTRAINT api_usage_uq UNIQUE (api_key_id, usage_date, endpoint)
);
CREATE SEQUENCE api_usage_daily_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_api_usage_key ON api_usage_daily(api_key_id, usage_date);

-- ============ E. DAILY SERVICES ============
CREATE TABLE service_categories (
  id NUMBER PRIMARY KEY,
  name_en NVARCHAR2(150) NOT NULL,
  name_bn NVARCHAR2(150),
  slug NVARCHAR2(150) NOT NULL UNIQUE,
  icon NVARCHAR2(100),
  is_active NUMBER(1) DEFAULT 1 NOT NULL
);
CREATE SEQUENCE service_categories_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE service_providers (
  id NUMBER PRIMARY KEY,
  user_id NUMBER REFERENCES users(id),
  business_id NUMBER,
  name NVARCHAR2(200) NOT NULL,
  category_id NUMBER REFERENCES service_categories(id),
  description NVARCHAR2(2000),
  district_id NUMBER REFERENCES districts(id),
  upazila_id NUMBER REFERENCES upazilas(id),
  phone NVARCHAR2(30),
  rating_avg NUMBER(3,2) DEFAULT 0,
  rating_count NUMBER DEFAULT 0,
  status NVARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  CONSTRAINT svc_prov_status_chk CHECK (status IN ('PENDING','ACTIVE','SUSPENDED'))
);
CREATE SEQUENCE service_providers_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_svc_prov_cat ON service_providers(category_id, status);
CREATE INDEX idx_svc_prov_geo ON service_providers(district_id, status);

CREATE TABLE service_bookings (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  provider_id NUMBER NOT NULL REFERENCES service_providers(id),
  service_title NVARCHAR2(300) NOT NULL,
  scheduled_at TIMESTAMP,
  address NVARCHAR2(500),
  price_bdt NUMBER(12,2) DEFAULT 0,
  status NVARCHAR2(20) DEFAULT 'REQUESTED' NOT NULL,
  notes NVARCHAR2(1000),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  CONSTRAINT svc_book_status_chk CHECK (status IN ('REQUESTED','CONFIRMED','COMPLETED','CANCELLED'))
);
CREATE SEQUENCE service_bookings_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_svc_book_user ON service_bookings(user_id, status);
CREATE INDEX idx_svc_book_prov ON service_bookings(provider_id, status);

CREATE TABLE utility_bills (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  biller NVARCHAR2(50) NOT NULL,
  account_no NVARCHAR2(100) NOT NULL,
  bill_amount_bdt NUMBER(12,2) NOT NULL,
  due_date TIMESTAMP,
  status NVARCHAR2(20) DEFAULT 'UNPAID' NOT NULL,
  payment_id NUMBER,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  CONSTRAINT util_bill_biller_chk CHECK (biller IN ('ELECTRICITY','GAS','WATER','INTERNET','MOBILE')),
  CONSTRAINT util_bill_status_chk CHECK (status IN ('UNPAID','PENDING','PAID','FAILED'))
);
CREATE SEQUENCE utility_bills_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_util_bill_user ON utility_bills(user_id, status);

-- ============ F. AI GATEWAY (provider-independent) ============
CREATE TABLE ai_conversations (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  title NVARCHAR2(300),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);
CREATE SEQUENCE ai_conversations_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_ai_conv_user ON ai_conversations(user_id, updated_at);

CREATE TABLE ai_messages (
  id NUMBER PRIMARY KEY,
  conversation_id NUMBER NOT NULL REFERENCES ai_conversations(id),
  role NVARCHAR2(20) NOT NULL,
  content NCLOB NOT NULL,
  provider NVARCHAR2(50),
  model NVARCHAR2(100),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT ai_msg_role_chk CHECK (role IN ('USER','ASSISTANT','SYSTEM'))
);
CREATE SEQUENCE ai_messages_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_ai_msg_conv ON ai_messages(conversation_id, id);

CREATE TABLE ai_usage (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  feature NVARCHAR2(50) NOT NULL,
  prompt_tokens NUMBER DEFAULT 0,
  completion_tokens NUMBER DEFAULT 0,
  cost_usd NUMBER(12,6) DEFAULT 0,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE ai_usage_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_ai_usage_user ON ai_usage(user_id, created_at);

-- ============ G. ENTERTAINMENT ============
CREATE TABLE videos (
  id NUMBER PRIMARY KEY,
  uploader_id NUMBER NOT NULL REFERENCES users(id),
  title NVARCHAR2(300) NOT NULL,
  description NVARCHAR2(2000),
  media_id NUMBER REFERENCES media_files(id),
  thumbnail_media_id NUMBER REFERENCES media_files(id),
  duration_sec NUMBER,
  visibility NVARCHAR2(20) DEFAULT 'PUBLIC' NOT NULL,
  status NVARCHAR2(20) DEFAULT 'PROCESSING' NOT NULL,
  views NUMBER DEFAULT 0,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  deleted_at TIMESTAMP,
  CONSTRAINT videos_vis_chk CHECK (visibility IN ('PUBLIC','FOLLOWERS','PRIVATE')),
  CONSTRAINT videos_status_chk CHECK (status IN ('PROCESSING','READY','REJECTED'))
);
CREATE SEQUENCE videos_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_videos_feed ON videos(status, visibility, created_at);
CREATE INDEX idx_videos_uploader ON videos(uploader_id);

CREATE TABLE podcasts (
  id NUMBER PRIMARY KEY,
  creator_id NUMBER NOT NULL REFERENCES users(id),
  title NVARCHAR2(300) NOT NULL,
  description NVARCHAR2(2000),
  cover_media_id NUMBER REFERENCES media_files(id),
  category NVARCHAR2(100),
  status NVARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE podcasts_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE podcast_episodes (
  id NUMBER PRIMARY KEY,
  podcast_id NUMBER NOT NULL REFERENCES podcasts(id),
  title NVARCHAR2(300) NOT NULL,
  description NVARCHAR2(2000),
  media_id NUMBER REFERENCES media_files(id),
  duration_sec NUMBER,
  episode_no NUMBER DEFAULT 1,
  published_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE podcast_episodes_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_pod_ep ON podcast_episodes(podcast_id, episode_no);

CREATE TABLE live_streams (
  id NUMBER PRIMARY KEY,
  broadcaster_id NUMBER NOT NULL REFERENCES users(id),
  title NVARCHAR2(300) NOT NULL,
  status NVARCHAR2(20) DEFAULT 'SCHEDULED' NOT NULL,
  provider NVARCHAR2(50),
  stream_key_hash NVARCHAR2(128),
  viewer_count NUMBER DEFAULT 0,
  started_at TIMESTAMP,
  ended_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT live_status_chk CHECK (status IN ('SCHEDULED','LIVE','ENDED','CANCELLED'))
);
CREATE SEQUENCE live_streams_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_live_status ON live_streams(status, created_at);

-- ============ D. TRAVEL ============
CREATE TABLE hotels (
  id NUMBER PRIMARY KEY,
  name NVARCHAR2(200) NOT NULL,
  address NVARCHAR2(500),
  district_id NUMBER REFERENCES districts(id),
  upazila_id NUMBER REFERENCES upazilas(id),
  star_rating NUMBER(2,1),
  price_per_night_bdt NUMBER(12,2),
  phone NVARCHAR2(30),
  amenities NCLOB,
  is_verified NUMBER(1) DEFAULT 0,
  status NVARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE hotels_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_hotels_geo ON hotels(district_id, status);

CREATE TABLE travel_bookings (
  id NUMBER PRIMARY KEY,
  user_id NUMBER NOT NULL REFERENCES users(id),
  booking_type NVARCHAR2(20) NOT NULL,
  provider_name NVARCHAR2(200),
  reference_no NVARCHAR2(100),
  departure_at TIMESTAMP,
  details NCLOB,
  amount_bdt NUMBER(14,2) DEFAULT 0,
  status NVARCHAR2(20) DEFAULT 'REQUESTED' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  CONSTRAINT travel_type_chk CHECK (booking_type IN ('BUS','TRAIN','FLIGHT','HOTEL','TOUR','PARCEL')),
  CONSTRAINT travel_status_chk CHECK (status IN ('REQUESTED','CONFIRMED','CANCELLED','COMPLETED'))
);
CREATE SEQUENCE travel_bookings_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_travel_user ON travel_bookings(user_id, booking_type, status);

-- ============ A. MARKETPLACE 2.0 ============
CREATE TABLE storefronts (
  id NUMBER PRIMARY KEY,
  seller_id NUMBER NOT NULL REFERENCES sellers(id) UNIQUE,
  slug NVARCHAR2(150) NOT NULL UNIQUE,
  name NVARCHAR2(200) NOT NULL,
  description NVARCHAR2(2000),
  theme NCLOB,
  is_published NUMBER(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);
CREATE SEQUENCE storefronts_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE auctions (
  id NUMBER PRIMARY KEY,
  product_id NUMBER NOT NULL REFERENCES products(id),
  seller_id NUMBER NOT NULL REFERENCES sellers(id),
  title NVARCHAR2(300) NOT NULL,
  description NVARCHAR2(2000),
  starting_price_bdt NUMBER(14,2) NOT NULL,
  current_price_bdt NUMBER(14,2),
  buy_now_price_bdt NUMBER(14,2),
  starts_at TIMESTAMP NOT NULL,
  ends_at TIMESTAMP NOT NULL,
  status NVARCHAR2(20) DEFAULT 'SCHEDULED' NOT NULL,
  winner_id NUMBER REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  CONSTRAINT auctions_status_chk CHECK (status IN ('SCHEDULED','ACTIVE','ENDED','SETTLED','CANCELLED'))
);
CREATE SEQUENCE auctions_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_auctions_status ON auctions(status, ends_at);
CREATE INDEX idx_auctions_seller ON auctions(seller_id, status);

CREATE TABLE auction_bids (
  id NUMBER PRIMARY KEY,
  auction_id NUMBER NOT NULL REFERENCES auctions(id),
  bidder_id NUMBER NOT NULL REFERENCES users(id),
  amount_bdt NUMBER(14,2) NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE auction_bids_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_auction_bids ON auction_bids(auction_id, amount_bdt DESC);

CREATE TABLE flash_sales (
  id NUMBER PRIMARY KEY,
  product_id NUMBER NOT NULL REFERENCES products(id),
  sale_price_bdt NUMBER(14,2) NOT NULL,
  starts_at TIMESTAMP NOT NULL,
  ends_at TIMESTAMP NOT NULL,
  status NVARCHAR2(20) DEFAULT 'SCHEDULED' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT flash_status_chk CHECK (status IN ('SCHEDULED','ACTIVE','ENDED'))
);
CREATE SEQUENCE flash_sales_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_flash ON flash_sales(product_id, status, starts_at);

CREATE TABLE disputes (
  id NUMBER PRIMARY KEY,
  order_id NUMBER NOT NULL REFERENCES orders(id),
  opener_id NUMBER NOT NULL REFERENCES users(id),
  respondent_id NUMBER REFERENCES users(id),
  reason NVARCHAR2(100) NOT NULL,
  details NCLOB,
  status NVARCHAR2(20) DEFAULT 'OPEN' NOT NULL,
  resolution NVARCHAR2(2000),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  CONSTRAINT disputes_status_chk CHECK (status IN ('OPEN','UNDER_REVIEW','RESOLVED','REJECTED'))
);
CREATE SEQUENCE disputes_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_disputes_order ON disputes(order_id, status);
CREATE INDEX idx_disputes_user ON disputes(opener_id, respondent_id, status);
