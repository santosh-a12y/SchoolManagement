-- ==============================================================================
-- Student Management System — Neon PostgreSQL Schema
-- Normalized relational schema with UUIDs, constraints, and indexes.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. Academic Sessions
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS academic_sessions (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 2. Classes & Sections
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  level TEXT NOT NULL DEFAULT 'Primary',
  sections TEXT[] NOT NULL DEFAULT ARRAY['A', 'B'],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 3. Subjects
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_name TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  subject_code TEXT DEFAULT '',
  max_marks NUMERIC(6, 2) NOT NULL DEFAULT 100,
  pass_marks NUMERIC(6, 2) NOT NULL DEFAULT 33,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_name, subject_name)
);

CREATE INDEX IF NOT EXISTS idx_subjects_class_name ON subjects (class_name);

-- ------------------------------------------------------------------------------
-- 4. Students
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admission_number TEXT UNIQUE NOT NULL,
  student_name TEXT NOT NULL,
  first_name TEXT DEFAULT '',
  middle_name TEXT DEFAULT '',
  last_name TEXT DEFAULT '',
  date_of_birth TEXT NOT NULL,
  gender TEXT NOT NULL,
  blood_group TEXT DEFAULT '',
  student_photo TEXT DEFAULT '',
  contact_number TEXT DEFAULT '',
  email TEXT DEFAULT '',
  residential_address TEXT NOT NULL,
  city TEXT DEFAULT '',
  state TEXT DEFAULT '',
  postal_code TEXT DEFAULT '',
  academic_session TEXT NOT NULL,
  class_name TEXT NOT NULL,
  section TEXT NOT NULL,
  roll_number TEXT NOT NULL,
  admission_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',
  father_name TEXT NOT NULL,
  father_photo TEXT DEFAULT '',
  father_occupation TEXT DEFAULT '',
  father_phone TEXT DEFAULT '',
  mother_name TEXT NOT NULL,
  mother_photo TEXT DEFAULT '',
  mother_occupation TEXT DEFAULT '',
  mother_phone TEXT DEFAULT '',
  guardian_name TEXT DEFAULT '',
  guardian_phone TEXT DEFAULT '',
  guardian_relation TEXT DEFAULT '',
  parent_contact TEXT NOT NULL,
  parent_email TEXT DEFAULT '',
  emergency_contact TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_students_admission_number ON students (admission_number);
CREATE INDEX IF NOT EXISTS idx_students_session_class ON students (academic_session, class_name, section);
CREATE INDEX IF NOT EXISTS idx_students_status ON students (status);
CREATE INDEX IF NOT EXISTS idx_students_name ON students (LOWER(student_name));

-- ------------------------------------------------------------------------------
-- 5. Historical Student Enrollments (Preserves session-by-session history)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS student_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admission_number TEXT NOT NULL REFERENCES students(admission_number) ON UPDATE CASCADE ON DELETE RESTRICT,
  academic_session TEXT NOT NULL,
  class_name TEXT NOT NULL,
  section TEXT NOT NULL,
  roll_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (admission_number, academic_session)
);

CREATE INDEX IF NOT EXISTS idx_enrollments_session_class ON student_enrollments (academic_session, class_name);

-- ------------------------------------------------------------------------------
-- 6. Examinations & Schedules
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS examinations (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  term TEXT NOT NULL DEFAULT 'Term 1',
  weightage INTEGER NOT NULL DEFAULT 100,
  status TEXT NOT NULL DEFAULT 'Scheduled',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS examination_schedule (
  id TEXT PRIMARY KEY,
  examination_name TEXT NOT NULL,
  academic_session TEXT NOT NULL,
  class_name TEXT NOT NULL,
  subject TEXT NOT NULL,
  exam_date TEXT NOT NULL,
  start_time TEXT DEFAULT '09:00 AM',
  end_time TEXT DEFAULT '12:00 PM',
  room_number TEXT DEFAULT '',
  max_marks NUMERIC(6, 2) NOT NULL DEFAULT 100,
  pass_marks NUMERIC(6, 2) NOT NULL DEFAULT 33,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exam_sched_lookup ON examination_schedule (examination_name, academic_session, class_name);

-- ------------------------------------------------------------------------------
-- 7. Marks
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS marks (
  id TEXT PRIMARY KEY,
  admission_number TEXT NOT NULL REFERENCES students(admission_number) ON UPDATE CASCADE ON DELETE RESTRICT,
  academic_session TEXT NOT NULL,
  examination_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  section TEXT NOT NULL,
  subject TEXT NOT NULL,
  max_marks NUMERIC(6, 2) NOT NULL DEFAULT 100,
  pass_marks NUMERIC(6, 2) NOT NULL DEFAULT 33,
  marks_obtained NUMERIC(6, 2) NOT NULL DEFAULT 0,
  grace_marks NUMERIC(6, 2) NOT NULL DEFAULT 0,
  is_grace BOOLEAN NOT NULL DEFAULT FALSE,
  is_absent BOOLEAN NOT NULL DEFAULT FALSE,
  grade TEXT DEFAULT '',
  remarks TEXT DEFAULT '',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (admission_number, academic_session, examination_name, subject)
);

CREATE INDEX IF NOT EXISTS idx_marks_student ON marks (admission_number, academic_session);
CREATE INDEX IF NOT EXISTS idx_marks_exam_class ON marks (examination_name, class_name);

-- ------------------------------------------------------------------------------
-- 8. Fee Structures & Immutable Fee Payments
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS fee_structures (
  id TEXT PRIMARY KEY,
  academic_session TEXT NOT NULL,
  class_name TEXT NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'Annual',
  due_date TEXT DEFAULT '',
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (academic_session, class_name, category)
);

CREATE INDEX IF NOT EXISTS idx_fee_structures_lookup ON fee_structures (academic_session, class_name);

CREATE TABLE IF NOT EXISTS fee_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number TEXT UNIQUE NOT NULL,
  admission_number TEXT NOT NULL REFERENCES students(admission_number) ON UPDATE CASCADE ON DELETE RESTRICT,
  student_name TEXT NOT NULL,
  academic_session TEXT NOT NULL,
  class_name TEXT NOT NULL,
  fee_category TEXT NOT NULL,
  amount_paid NUMERIC(12, 2) NOT NULL CHECK (amount_paid > 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  discount_reason TEXT DEFAULT '',
  payment_mode TEXT NOT NULL,
  payment_date TEXT NOT NULL,
  transaction_ref TEXT DEFAULT '',
  received_by TEXT NOT NULL,
  remarks TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fee_payments_student ON fee_payments (admission_number, academic_session);
CREATE INDEX IF NOT EXISTS idx_fee_payments_date ON fee_payments (payment_date DESC);

-- ------------------------------------------------------------------------------
-- 9. Users & RBAC Roles
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Staff',
  permissions TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 10. School Settings & Audit Log
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS school_settings (
  id TEXT PRIMARY KEY DEFAULT 'school_config',
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details TEXT DEFAULT '',
  performed_by TEXT NOT NULL DEFAULT 'Staff',
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_timestamp ON audit_log (timestamp DESC);
