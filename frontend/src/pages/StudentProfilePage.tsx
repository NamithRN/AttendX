import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { QrCodeModal } from "../components/QrCodeModal";
import { WebcamPreview, type WebcamHandle } from "../components/WebcamPreview";
import { useToast } from "../context/ToastContext";
import type { AttendanceRecord, Student } from "../types";

interface ProfileResponse {
  student: Student;
  stats: {
    total_records: number;
    present_count: number;
    late_count: number;
    absent_count: number;
    excused_count: number;
    attendance_percentage: number;
  };
  recent_attendance: AttendanceRecord[];
}

export function StudentProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const webcamRef = useRef<WebcamHandle | null>(null);

  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await apiFetch<ProfileResponse>(`/api/students/${id}`);
      setProfile(res);
    } catch (err: any) {
      showToast("error", "Failed to load student profile", err.message);
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleEnrollFrames = async () => {
    if (!webcamRef.current || !profile) return;
    setCapturing(true);
    try {
      const form = new FormData();
      let captured = 0;
      for (let i = 0; i < 3; i++) {
        const blob = await webcamRef.current.captureBlob();
        if (blob) {
          form.append("frames", blob, `enroll_${i}.jpg`);
          captured++;
        }
        await new Promise((r) => setTimeout(r, 260));
      }
      if (captured === 0) {
        showToast("error", "Camera capture failed", "Ensure webcam stream is active.");
        return;
      }

      const res = await apiFetch<{ sample_count: number; quality_score: number }>(
        `/api/enrollment/students/${profile.student.id}/face-template`,
        {
          method: "POST",
          body: form,
        }
      );
      showToast(
        "success",
        "Encrypted Face Template Saved",
        `${res.sample_count} samples fused (quality ${Math.round(res.quality_score * 100)}%). Raw frames discarded.`
      );
      setEnrollOpen(false);
      loadProfile();
    } catch (err: any) {
      showToast("error", "Enrollment Failed", err.message);
    } finally {
      setCapturing(false);
    }
  };

  const handleDeleteBiometrics = async () => {
    if (!profile) return;
    try {
      await apiFetch(`/api/students/${profile.student.id}/biometrics`, { method: "DELETE" });
      showToast("info", "Biometric template permanently deleted");
      loadProfile();
    } catch (err: any) {
      showToast("error", "Delete failed", err.message);
    }
  };

  if (loading || !profile) {
    return (
      <div className="space-y-4">
        <div className="h-6 w-32 bg-[var(--bg-subtle)] rounded animate-pulse" />
        <div className="surface-card h-48 animate-pulse" />
      </div>
    );
  }

  const { student, stats, recent_attendance } = profile;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/students"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Students
        </Link>

        <button
          onClick={() => setShowQr(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]"
        >
          <QrCode className="w-3.5 h-3.5" />
          View / Print QR Pass
        </button>
      </div>

      {/* Header Card */}
      <div className="surface-card p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">{student.full_name}</h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                student.is_active
                  ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                  : "bg-slate-500/15 text-slate-500"
              }`}
            >
              {student.is_active ? "Active" : "Inactive"}
            </span>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            {student.admission_number} &bull; Class {student.class_name}-{student.division}
          </p>
          {student.guardian_name && (
            <p className="text-xs text-[var(--text-muted)]">
              Guardian: {student.guardian_name}{" "}
              {student.guardian_contact ? `(${student.guardian_contact})` : ""}
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="surface-subtle px-4 py-3">
            <div className="text-xl font-semibold text-[#0071e3]">{stats.attendance_percentage}%</div>
            <div className="text-[11px] text-[var(--text-muted)]">Attendance</div>
          </div>
          <div className="surface-subtle px-4 py-3">
            <div className="text-xl font-semibold text-emerald-500">{stats.present_count}</div>
            <div className="text-[11px] text-[var(--text-muted)]">Present</div>
          </div>
          <div className="surface-subtle px-4 py-3">
            <div className="text-xl font-semibold text-rose-500">{stats.absent_count}</div>
            <div className="text-[11px] text-[var(--text-muted)]">Absent</div>
          </div>
        </div>
      </div>

      {/* Biometric Consent & Enrollment Card */}
      <div className="surface-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-2">
              {student.consent_authorized ? (
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-amber-500" />
              )}
              Biometric Template &amp; Privacy Controls
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Raw face photos are never stored. Only an AES-encrypted 128-D ONNX feature template is
              saved after school &amp; guardian authorization.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {student.has_face_template && (
              <button
                onClick={handleDeleteBiometrics}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 border border-rose-500/30 hover:bg-rose-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Template
              </button>
            )}

            <button
              disabled={!student.consent_authorized || !student.is_active}
              onClick={() => setEnrollOpen((v) => !v)}
              className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
            >
              <Camera className="w-3.5 h-3.5" />
              {student.has_face_template ? "Re-Enroll via Webcam" : "Enroll Face via Webcam"}
            </button>
          </div>
        </div>

        {!student.consent_authorized && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300">
            Biometric enrollment is locked until School Authorization &amp; Guardian Consent is
            recorded in the student&apos;s Edit dialog. Non-biometric QR &amp; Manual attendance remain
            available.
          </div>
        )}

        {student.has_face_template && (
          <div className="surface-subtle p-4 flex flex-wrap items-center gap-6 text-xs">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              Encrypted Template Active
            </div>
            <div>
              Model: <strong>{student.template_model}</strong>
            </div>
            <div>
              Quality Score:{" "}
              <strong>{Math.round((student.template_quality || 0) * 100)}%</strong>
            </div>
            <div>
              Samples Fused: <strong>{student.template_sample_count}</strong>
            </div>
          </div>
        )}

        {enrollOpen && student.consent_authorized && (
          <div className="pt-4 border-t border-[var(--border-hairline)] space-y-4">
            <WebcamPreview
              ref={webcamRef}
              active={enrollOpen}
              onStatusChange={(ok) => setCameraReady(ok)}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[var(--text-secondary)]">
                Ensure only <strong>{student.full_name}</strong> is visible in good front lighting,
                then click Capture &amp; Enroll.
              </p>
              <button
                type="button"
                disabled={!cameraReady || capturing}
                onClick={handleEnrollFrames}
                className="btn-primary px-5 py-2 text-xs"
              >
                {capturing ? "Capturing & Encrypting..." : "Capture 3 Frames & Enroll"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Attendance History */}
      <div className="surface-card p-6">
        <h2 className="text-sm font-semibold mb-4">Attendance History</h2>
        {recent_attendance.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-8 text-center">
            No attendance records yet for this student.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
                  <th className="py-2 px-3 font-medium">Date</th>
                  <th className="py-2 px-3 font-medium">Session</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 px-3 font-medium">Method</th>
                  <th className="py-2 px-3 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {recent_attendance.map((rec) => (
                  <tr key={rec.id}>
                    <td className="py-2.5 px-3 text-xs">{rec.attendance_date}</td>
                    <td className="py-2.5 px-3 text-xs">{rec.session_name}</td>
                    <td className="py-2.5 px-3 text-xs capitalize font-medium">{rec.status}</td>
                    <td className="py-2.5 px-3 text-xs uppercase text-[var(--text-muted)]">
                      {rec.recognition_method}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[var(--text-secondary)]">
                      {rec.notes || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <QrCodeModal student={showQr ? student : null} onClose={() => setShowQr(false)} />
    </div>
  );
}
