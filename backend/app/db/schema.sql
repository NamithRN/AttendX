PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    email TEXT,
    role TEXT NOT NULL CHECK (role IN ('admin', 'teacher')),
    password_hash TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token_jti TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    revoked INTEGER NOT NULL DEFAULT 0,
    user_agent TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS classroom_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    school_name TEXT NOT NULL DEFAULT 'Greenwood Model School',
    classroom_name TEXT NOT NULL DEFAULT 'Smart Classroom 10-A',
    class_grade TEXT NOT NULL DEFAULT '10',
    division TEXT NOT NULL DEFAULT 'A',
    academic_year TEXT NOT NULL DEFAULT '2026-2027',
    camera_backend TEXT NOT NULL DEFAULT 'browser_or_opencv',
    camera_source TEXT NOT NULL DEFAULT '0',
    recognition_threshold REAL NOT NULL DEFAULT 0.45,
    require_teacher_review INTEGER NOT NULL DEFAULT 1,
    retention_days INTEGER NOT NULL DEFAULT 365,
    demo_mode INTEGER NOT NULL DEFAULT 0,
    privacy_notice TEXT NOT NULL DEFAULT 'Biometric templates are encrypted locally and never shared externally. Non-biometric Manual and QR alternatives are always available.',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS attendance_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    session_type TEXT NOT NULL CHECK (session_type IN ('morning', 'afternoon', 'period', 'custom')),
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    grace_minutes INTEGER NOT NULL DEFAULT 15,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admission_number TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    division TEXT NOT NULL,
    guardian_name TEXT,
    guardian_contact TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    consent_authorized INTEGER NOT NULL DEFAULT 0,
    consent_reference TEXT,
    consent_date TEXT,
    consent_authorized_by TEXT,
    qr_token TEXT NOT NULL UNIQUE,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS face_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL UNIQUE,
    encrypted_embedding BLOB NOT NULL,
    model_name TEXT NOT NULL,
    quality_score REAL NOT NULL DEFAULT 0.0,
    sample_count INTEGER NOT NULL DEFAULT 1,
    enrolled_by INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (enrolled_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS attendance_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    session_id INTEGER NOT NULL,
    attendance_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'late', 'excused')),
    recognition_method TEXT NOT NULL CHECK (recognition_method IN ('ai_face', 'manual', 'qr')),
    confidence_score REAL,
    review_status TEXT NOT NULL DEFAULT 'finalized' CHECK (review_status IN ('pending_review', 'finalized')),
    marked_by INTEGER,
    finalized_by INTEGER,
    finalized_at TEXT,
    notes TEXT,
    detected_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (session_id) REFERENCES attendance_sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (marked_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (finalized_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE(student_id, session_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id INTEGER,
    actor_username TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    details_json TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_students_class_div ON students(class_name, division, is_active);
CREATE INDEX IF NOT EXISTS idx_attendance_date_session ON attendance_records(attendance_date, session_id);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance_records(student_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
