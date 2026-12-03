export type UserRole = "admin" | "teacher";

export interface User {
  id: number;
  username: string;
  full_name: string;
  email: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface Student {
  id: number;
  admission_number: string;
  full_name: string;
  class_name: string;
  division: string;
  guardian_name: string | null;
  guardian_contact: string | null;
  is_active: boolean;
  consent_authorized: boolean;
  consent_reference: string | null;
  consent_date: string | null;
  consent_authorized_by: string | null;
  qr_token: string;
  is_demo: boolean;
  has_face_template: boolean;
  template_model: string | null;
  template_quality: number | null;
  template_sample_count: number | null;
  template_updated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceSession {
  id: number;
  name: string;
  session_type: "morning" | "afternoon" | "period" | "custom";
  start_time: string;
  end_time: string;
  grace_minutes: number;
  is_active: boolean;
  created_at: string;
}

export type AttendanceStatus = "present" | "absent" | "late" | "excused";
export type RecognitionMethod = "ai_face" | "manual" | "qr";

export interface AttendanceRecord {
  id: number;
  student_id: number;
  session_id: number;
  attendance_date: string;
  status: AttendanceStatus;
  recognition_method: RecognitionMethod;
  confidence_score: number | null;
  review_status: "pending_review" | "finalized";
  marked_by_name?: string | null;
  finalized_by_name?: string | null;
  notes: string | null;
  detected_at: string;
  updated_at: string;
  admission_number?: string;
  full_name?: string;
  session_name?: string;
}

export interface RosterItem {
  student_id: number;
  admission_number: string;
  full_name: string;
  class_name: string;
  division: string;
  consent_authorized: boolean;
  has_face_template: boolean;
  qr_token: string;
  record: AttendanceRecord | null;
}

export interface FaceDetectionResult {
  status: "recognized" | "unknown";
  bbox: [number, number, number, number];
  det_score: number;
  quality_score: number;
  confidence: number;
  threshold: number;
  student_id: number | null;
  full_name: string;
  admission_number: string | null;
  attendance_marked: boolean;
  already_marked: boolean;
  review_status: string | null;
}

export interface ClassroomSettings {
  id: number;
  school_name: string;
  classroom_name: string;
  class_grade: string;
  division: string;
  academic_year: string;
  camera_backend: string;
  camera_source: string;
  recognition_threshold: number;
  require_teacher_review: boolean;
  retention_days: number;
  demo_mode: boolean;
  privacy_notice: string;
  updated_at: string;
}

export interface DashboardAnalytics {
  date: string;
  active_session_id: number | null;
  kpis: {
    total_students: number;
    active_students: number;
    enrolled_biometrics: number;
    total_teachers: number;
    present_today: number;
    late_today: number;
    absent_today: number;
    excused_today: number;
    pending_review_today: number;
    unmarked_today: number;
    attendance_percentage: number;
  };
  daily_trend: Array<{
    date: string;
    present: number;
    late: number;
    absent: number;
    excused: number;
    percentage: number;
  }>;
  method_breakdown: {
    ai_face: number;
    manual: number;
    qr: number;
  };
  recent_activity: Array<{
    id: number;
    actor_username: string;
    actor_role: string;
    action: string;
    resource_type: string;
    resource_id: string | null;
    created_at: string;
  }>;
  recent_attendance: Array<{
    id: number;
    attendance_date: string;
    status: AttendanceStatus;
    recognition_method: RecognitionMethod;
    confidence_score: number | null;
    review_status: string;
    detected_at: string;
    student_name: string;
    admission_number: string;
  }>;
  classroom: ClassroomSettings;
}

export interface ReportData {
  period: string;
  start_date: string;
  end_date: string;
  session_id: number | null;
  classroom: ClassroomSettings;
  summary: {
    active_students: number;
    total_records: number;
    present: number;
    late: number;
    absent: number;
    excused: number;
    overall_percentage: number;
  };
  student_summary: Array<{
    student_id: number;
    admission_number: string;
    full_name: string;
    class_name: string;
    division: string;
    consent_authorized: boolean;
    has_face_template: boolean;
    present: number;
    late: number;
    absent: number;
    excused: number;
    total_marked: number;
    attendance_percentage: number;
  }>;
  daily_series: Array<{
    date: string;
    present: number;
    late: number;
    absent: number;
    excused: number;
    total: number;
    percentage: number;
  }>;
  records: AttendanceRecord[];
}
