-- 020_blood_donation.sql — Blood Donation & Emergency Response module
-- Additive only: extends blood_donors, adds orgs/camps/hospitals/blood-banks/
-- ambulance/certificates/audit tables. Plain SQL, Oracle 12c compatible.

-- ============ EXTEND EXISTING blood_donors ============
-- Old columns kept for backward compatibility: available (0/1) is kept in sync
-- with the new availability status by the application layer.
ALTER TABLE blood_donors ADD (
  full_name NVARCHAR2(150),
  phone NVARCHAR2(30),
  email NVARCHAR2(255),
  division NVARCHAR2(100),
  union_name NVARCHAR2(150),
  area NVARCHAR2(300),
  emergency_contact_name NVARCHAR2(150),
  emergency_contact_phone NVARCHAR2(30),
  org_id NUMBER,
  availability NVARCHAR2(30) DEFAULT 'AVAILABLE' NOT NULL,
  status NVARCHAR2(30) DEFAULT 'PENDING' NOT NULL,
  verified_at TIMESTAMP,
  verified_by NUMBER,
  verification_notes NVARCHAR2(1000),
  consent_given_at TIMESTAMP,
  consent_version NVARCHAR2(20),
  lat NUMBER(10,7),
  lng NUMBER(10,7),
  notes NVARCHAR2(1000),
  deactivated_at TIMESTAMP
);
CREATE INDEX idx_blood_donors_status ON blood_donors(status, availability);
CREATE INDEX idx_blood_donors_group ON blood_donors(blood_group, district_id);

-- ============ DONOR PRIVACY & CONSENT ============
CREATE TABLE blood_donor_privacy (
  donor_id NUMBER PRIMARY KEY REFERENCES blood_donors(id),
  show_profile NUMBER(1) DEFAULT 1 NOT NULL,
  show_phone NUMBER(1) DEFAULT 0 NOT NULL,
  show_email NUMBER(1) DEFAULT 0 NOT NULL,
  show_location NUMBER(1) DEFAULT 1 NOT NULL,
  accept_emergency_alerts NUMBER(1) DEFAULT 1 NOT NULL,
  show_history NUMBER(1) DEFAULT 0 NOT NULL,
  show_org NUMBER(1) DEFAULT 1 NOT NULL,
  updated_at TIMESTAMP
);

CREATE TABLE blood_donor_consents (
  id NUMBER PRIMARY KEY,
  donor_id NUMBER NOT NULL REFERENCES blood_donors(id),
  consent_type NVARCHAR2(60) NOT NULL,
  granted NUMBER(1) DEFAULT 1 NOT NULL,
  granted_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  withdrawn_at TIMESTAMP,
  notes NVARCHAR2(500)
);
CREATE SEQUENCE blood_consents_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_consents_donor ON blood_donor_consents(donor_id, consent_type);

-- ============ BLOOD REQUESTS ============
CREATE TABLE blood_requests (
  id NUMBER PRIMARY KEY,
  requester_id NUMBER NOT NULL REFERENCES users(id),
  patient_name NVARCHAR2(150) NOT NULL,
  blood_group NVARCHAR2(5) NOT NULL,
  units_needed NUMBER DEFAULT 1 NOT NULL,
  component NVARCHAR2(40) DEFAULT 'WHOLE_BLOOD' NOT NULL,
  request_type NVARCHAR2(20) DEFAULT 'NORMAL' NOT NULL,
  hospital_name NVARCHAR2(200),
  hospital_id NUMBER REFERENCES hospitals(id),
  hospital_address NVARCHAR2(500),
  division NVARCHAR2(100),
  district_id NUMBER REFERENCES districts(id),
  upazila_id NUMBER REFERENCES upazilas(id),
  lat NUMBER(10,7),
  lng NUMBER(10,7),
  required_date DATE,
  required_time NVARCHAR2(10),
  contact_person NVARCHAR2(150),
  contact_phone NVARCHAR2(30),
  priority NVARCHAR2(20) DEFAULT 'NORMAL' NOT NULL,
  notes NVARCHAR2(2000),
  requester_relation NVARCHAR2(60),
  status NVARCHAR2(30) DEFAULT 'PENDING' NOT NULL,
  is_emergency NUMBER(1) DEFAULT 0 NOT NULL,
  verified_at TIMESTAMP,
  verified_by NUMBER,
  alert_sent_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);
CREATE SEQUENCE blood_requests_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_req_status ON blood_requests(status, blood_group, district_id);
CREATE INDEX idx_blood_req_requester ON blood_requests(requester_id);
CREATE INDEX idx_blood_req_emergency ON blood_requests(is_emergency, status);

-- Donor responses / assignments on a request
CREATE TABLE blood_request_donors (
  id NUMBER PRIMARY KEY,
  request_id NUMBER NOT NULL REFERENCES blood_requests(id),
  donor_id NUMBER NOT NULL REFERENCES blood_donors(id),
  response NVARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  message NVARCHAR2(1000),
  notified_at TIMESTAMP,
  responded_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT blood_req_donors_uq UNIQUE (request_id, donor_id)
);
CREATE SEQUENCE blood_req_donors_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_req_donors_donor ON blood_request_donors(donor_id, response);

-- ============ DONATION RECORDS ============
CREATE TABLE blood_donation_records (
  id NUMBER PRIMARY KEY,
  donor_id NUMBER NOT NULL REFERENCES blood_donors(id),
  request_id NUMBER REFERENCES blood_requests(id),
  blood_group NVARCHAR2(5) NOT NULL,
  donated_at TIMESTAMP,
  hospital_name NVARCHAR2(200),
  donation_center NVARCHAR2(200),
  component NVARCHAR2(40) DEFAULT 'WHOLE_BLOOD' NOT NULL,
  status NVARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  verified_by NUMBER,
  verified_at TIMESTAMP,
  verification_notes NVARCHAR2(1000),
  notes NVARCHAR2(1000),
  created_by NUMBER REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE blood_donations_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_donations_donor ON blood_donation_records(donor_id, status);

-- ============ VOLUNTEER ORGANIZATIONS ============
CREATE TABLE blood_organizations (
  id NUMBER PRIMARY KEY,
  name NVARCHAR2(200) NOT NULL,
  description NVARCHAR2(2000),
  logo_media_id NUMBER,
  cover_media_id NUMBER,
  phone NVARCHAR2(30),
  email NVARCHAR2(255),
  address NVARCHAR2(500),
  division NVARCHAR2(100),
  district_id NUMBER REFERENCES districts(id),
  upazila_id NUMBER REFERENCES upazilas(id),
  contact_person NVARCHAR2(150),
  website NVARCHAR2(300),
  status NVARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  verified_by NUMBER,
  verified_at TIMESTAMP,
  verification_notes NVARCHAR2(1000),
  created_by NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);
CREATE SEQUENCE blood_orgs_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_orgs_status ON blood_organizations(status, district_id);

CREATE TABLE blood_org_members (
  id NUMBER PRIMARY KEY,
  org_id NUMBER NOT NULL REFERENCES blood_organizations(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  role NVARCHAR2(20) DEFAULT 'MEMBER' NOT NULL,
  status NVARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  approved_by NUMBER,
  approved_at TIMESTAMP,
  joined_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT blood_org_members_uq UNIQUE (org_id, user_id)
);
CREATE SEQUENCE blood_org_members_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_org_members_user ON blood_org_members(user_id, status);

-- ============ DONATION CAMPS ============
CREATE TABLE blood_camps (
  id NUMBER PRIMARY KEY,
  org_id NUMBER REFERENCES blood_organizations(id),
  title NVARCHAR2(200) NOT NULL,
  description NVARCHAR2(2000),
  camp_date DATE NOT NULL,
  start_time NVARCHAR2(10),
  end_time NVARCHAR2(10),
  venue NVARCHAR2(300),
  address NVARCHAR2(500),
  district_id NUMBER REFERENCES districts(id),
  upazila_id NUMBER REFERENCES upazilas(id),
  lat NUMBER(10,7),
  lng NUMBER(10,7),
  contact_name NVARCHAR2(150),
  contact_phone NVARCHAR2(30),
  capacity NUMBER,
  status NVARCHAR2(20) DEFAULT 'DRAFT' NOT NULL,
  created_by NUMBER NOT NULL REFERENCES users(id),
  verified_by NUMBER,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);
CREATE SEQUENCE blood_camps_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_camps_status ON blood_camps(status, camp_date);

CREATE TABLE blood_camp_registrations (
  id NUMBER PRIMARY KEY,
  camp_id NUMBER NOT NULL REFERENCES blood_camps(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  status NVARCHAR2(20) DEFAULT 'REGISTERED' NOT NULL,
  registered_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  checked_in_at TIMESTAMP,
  CONSTRAINT blood_camp_reg_uq UNIQUE (camp_id, user_id)
);
CREATE SEQUENCE blood_camp_regs_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_camp_regs_camp ON blood_camp_registrations(camp_id, status);

-- ============ HOSPITAL STAFF (portal scoping) ============
CREATE TABLE blood_hospital_staff (
  id NUMBER PRIMARY KEY,
  hospital_id NUMBER NOT NULL REFERENCES hospitals(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  role NVARCHAR2(20) DEFAULT 'STAFF' NOT NULL,
  status NVARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  approved_by NUMBER,
  approved_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT blood_hosp_staff_uq UNIQUE (hospital_id, user_id)
);
CREATE SEQUENCE blood_hosp_staff_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_hosp_staff_user ON blood_hospital_staff(user_id, status);

-- ============ BLOOD BANKS & INVENTORY ============
CREATE TABLE blood_banks (
  id NUMBER PRIMARY KEY,
  name NVARCHAR2(200) NOT NULL,
  hospital_id NUMBER REFERENCES hospitals(id),
  org_id NUMBER REFERENCES blood_organizations(id),
  address NVARCHAR2(500),
  district_id NUMBER REFERENCES districts(id),
  upazila_id NUMBER REFERENCES upazilas(id),
  phone NVARCHAR2(30),
  lat NUMBER(10,7),
  lng NUMBER(10,7),
  status NVARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  verified_by NUMBER,
  verified_at TIMESTAMP,
  created_by NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP
);
CREATE SEQUENCE blood_banks_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_banks_status ON blood_banks(status, district_id);

CREATE TABLE blood_bank_staff (
  id NUMBER PRIMARY KEY,
  bank_id NUMBER NOT NULL REFERENCES blood_banks(id),
  user_id NUMBER NOT NULL REFERENCES users(id),
  role NVARCHAR2(20) DEFAULT 'STAFF' NOT NULL,
  status NVARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  approved_by NUMBER,
  approved_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT blood_bank_staff_uq UNIQUE (bank_id, user_id)
);
CREATE SEQUENCE blood_bank_staff_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_bank_staff_user ON blood_bank_staff(user_id, status);

CREATE TABLE blood_units (
  id NUMBER PRIMARY KEY,
  bank_id NUMBER NOT NULL REFERENCES blood_banks(id),
  unit_code NVARCHAR2(60) NOT NULL,
  blood_group NVARCHAR2(5) NOT NULL,
  component NVARCHAR2(40) DEFAULT 'WHOLE_BLOOD' NOT NULL,
  collected_at DATE,
  expiry_at DATE,
  screening_status NVARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  storage_location NVARCHAR2(200),
  status NVARCHAR2(20) DEFAULT 'AVAILABLE' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT blood_units_code_uq UNIQUE (bank_id, unit_code)
);
CREATE SEQUENCE blood_units_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_units_bank ON blood_units(bank_id, status, blood_group);
CREATE INDEX idx_blood_units_expiry ON blood_units(expiry_at, status);

CREATE TABLE blood_inventory_txns (
  id NUMBER PRIMARY KEY,
  bank_id NUMBER NOT NULL REFERENCES blood_banks(id),
  unit_id NUMBER REFERENCES blood_units(id),
  txn_type NVARCHAR2(20) NOT NULL,
  qty NUMBER DEFAULT 1 NOT NULL,
  notes NVARCHAR2(500),
  actor_id NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE blood_inv_txns_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_inv_txns_bank ON blood_inventory_txns(bank_id, created_at);

-- ============ AMBULANCE ============
CREATE TABLE ambulance_profiles (
  id NUMBER PRIMARY KEY,
  owner_id NUMBER NOT NULL REFERENCES users(id),
  name NVARCHAR2(200) NOT NULL,
  plate_number NVARCHAR2(30) NOT NULL,
  vehicle_type NVARCHAR2(50),
  driver_name NVARCHAR2(150),
  driver_phone NVARCHAR2(30),
  status NVARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL,
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  updated_at TIMESTAMP,
  CONSTRAINT ambulance_plate_uq UNIQUE (plate_number)
);
CREATE SEQUENCE ambulances_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE ambulance_trips (
  id NUMBER PRIMARY KEY,
  ambulance_id NUMBER NOT NULL REFERENCES ambulance_profiles(id),
  request_id NUMBER REFERENCES blood_requests(id),
  pickup_address NVARCHAR2(500) NOT NULL,
  dest_address NVARCHAR2(500) NOT NULL,
  patient_note NVARCHAR2(500),
  status NVARCHAR2(20) DEFAULT 'REQUESTED' NOT NULL,
  assigned_driver NVARCHAR2(150),
  notes NVARCHAR2(1000),
  created_by NUMBER NOT NULL REFERENCES users(id),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  completed_at TIMESTAMP
);
CREATE SEQUENCE ambulance_trips_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_ambulance_trips ON ambulance_trips(ambulance_id, status);

-- ============ CERTIFICATES ============
CREATE TABLE blood_certificates (
  id NUMBER PRIMARY KEY,
  certificate_code NVARCHAR2(40) NOT NULL,
  user_id NUMBER NOT NULL REFERENCES users(id),
  cert_type NVARCHAR2(30) NOT NULL,
  title NVARCHAR2(200) NOT NULL,
  reference_id NUMBER,
  issued_by NUMBER REFERENCES users(id),
  issued_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  revoked_at TIMESTAMP,
  CONSTRAINT blood_certs_code_uq UNIQUE (certificate_code)
);
CREATE SEQUENCE blood_certs_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_certs_user ON blood_certificates(user_id, cert_type);

-- ============ AUDIT ============
CREATE TABLE blood_audit_logs (
  id NUMBER PRIMARY KEY,
  actor_id NUMBER REFERENCES users(id),
  action NVARCHAR2(60) NOT NULL,
  entity NVARCHAR2(60) NOT NULL,
  entity_id NUMBER,
  details NVARCHAR2(2000),
  created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE blood_audit_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE INDEX idx_blood_audit_entity ON blood_audit_logs(entity, entity_id);
CREATE INDEX idx_blood_audit_actor ON blood_audit_logs(actor_id, created_at);
