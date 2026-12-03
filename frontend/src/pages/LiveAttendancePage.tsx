import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCheck,
  Pause,
  Play,
  QrCode,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  UserX,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { WebcamPreview, type WebcamHandle } from "../components/WebcamPreview";
import { useToast } from "../context/ToastContext";
import type { AttendanceSession, FaceDetectionResult, RosterItem } from "../types";

export function LiveAttendancePage() {
  const { showToast } = useToast();
  const webcamRef = useRef<WebcamHandle | null>(null);

  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [sessionId, setSessionId] = useState<number>(0);
  const [attendanceDate, setAttendanceDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [roster, setRoster] = useState<RosterItem[]>([]);
  const [summary, setSummary] = useState<any>(null);

  const [detections, setDetections] = useState<FaceDetectionResult[]>([]);
  const [autoScan, setAutoScan] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraSourceMode, setCameraSourceMode] = useState<"browser" | "hardware">("browser");
  const [hardwarePreviewUrl, setHardwarePreviewUrl] = useState<string | null>(null);
  const [enrolledCount, setEnrolledCount] = useState<number | null>(null);

  const [qrInput, setQrInput] = useState("");
  const [markUnmarkedAbsent, setMarkUnmarkedAbsent] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  const loadRoster = useCallback(
    async (sid: number, dateStr: string) => {
      if (!sid) return;
      try {
        const res = await apiFetch<{ summary: any; roster: RosterItem[] }>(
          `/api/attendance/roster?session_id=${sid}&attendance_date=${dateStr}`
        );
        setSummary(res.summary);
        setRoster(res.roster);
      } catch (err: any) {
        showToast("error", "Failed to load session roster", err.message);
      }
    },
    [showToast]
  );

  useEffect(() => {
    apiFetch<{ sessions: AttendanceSession[] }>("/api/attendance/sessions?active_only=true")
      .then((res) => {
        setSessions(res.sessions);
        if (res.sessions[0]) {
          setSessionId(res.sessions[0].id);
        }
      })
      .catch((err) => showToast("error", "Failed to load sessions", err.message));
  }, [showToast]);

  useEffect(() => {
    if (sessionId) {
      loadRoster(sessionId, attendanceDate);
    }
  }, [sessionId, attendanceDate, loadRoster]);

  const scanSingleFrame = useCallback(async () => {
    if (!sessionId || scanning) return;

    setScanning(true);
    try {
      let res: {
        enrolled_count: number;
        detections: FaceDetectionResult[];
        preview_jpeg_base64?: string;
      };

      if (cameraSourceMode === "hardware") {
        res = await apiFetch(
          `/api/attendance/recognize-camera?session_id=${sessionId}&auto_mark=true&attendance_date=${attendanceDate}`,
          { method: "POST" }
        );
        if (res.preview_jpeg_base64) {
          setHardwarePreviewUrl(`data:image/jpeg;base64,${res.preview_jpeg_base64}`);
        }
      } else {
        if (!webcamRef.current) return;
        const blob = await webcamRef.current.captureBlob();
        if (!blob) return;
        const form = new FormData();
        form.append("frame", blob, "frame.jpg");
        form.append("session_id", String(sessionId));
        form.append("auto_mark", "true");
        form.append("attendance_date", attendanceDate);

        res = await apiFetch("/api/attendance/recognize-frame", {
          method: "POST",
          body: form,
        });
      }

      setEnrolledCount(res.enrolled_count);
      setDetections(res.detections);

      const newlyMarked = res.detections.filter((d) => d.attendance_marked);
      if (newlyMarked.length > 0) {
        for (const item of newlyMarked) {
          showToast(
            "success",
            `Recognized: ${item.full_name}`,
            `Confidence ${Math.round(item.confidence * 100)}% (${item.review_status})`
          );
        }
        loadRoster(sessionId, attendanceDate);
      }
    } catch (err: any) {
      setAutoScan(false);
      showToast("error", "AI Recognition Error", err.message);
    } finally {
      setScanning(false);
    }
  }, [attendanceDate, cameraSourceMode, loadRoster, scanning, sessionId, showToast]);

  useEffect(() => {
    const canRun = cameraSourceMode === "hardware" || cameraReady;
    if (!autoScan || !canRun) return;
    const timer = setInterval(() => {
      scanSingleFrame();
    }, 1800);
    return () => clearInterval(timer);
  }, [autoScan, cameraReady, cameraSourceMode, scanSingleFrame]);

  const handleManualMark = async (studentId: number, status: "present" | "absent" | "late") => {
    try {
      await apiFetch("/api/attendance/manual", {
        method: "POST",
        body: JSON.stringify({
          student_id: studentId,
          session_id: sessionId,
          status,
          attendance_date: attendanceDate,
        }),
      });
      showToast("success", "Attendance updated");
      loadRoster(sessionId, attendanceDate);
    } catch (err: any) {
      showToast("error", "Update failed", err.message);
    }
  };

  const handleQrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrInput.trim() || !sessionId) return;
    try {
      const res = await apiFetch<{ already_marked: boolean; student: { full_name: string } }>(
        "/api/attendance/qr",
        {
          method: "POST",
          body: JSON.stringify({
            qr_token: qrInput.trim(),
            session_id: sessionId,
            attendance_date: attendanceDate,
          }),
        }
      );
      setQrInput("");
      if (res.already_marked) {
        showToast("info", "Already Marked", `${res.student.full_name} is already checked in.`);
      } else {
        showToast("success", "QR Attendance Marked", res.student.full_name);
        loadRoster(sessionId, attendanceDate);
      }
    } catch (err: any) {
      showToast("error", "QR Check-In Failed", err.message);
    }
  };

  const handleFinalize = async () => {
    if (!sessionId) return;
    setFinalizing(true);
    try {
      const res = await apiFetch<{
        finalized_pending: number;
        marked_unmarked_absent: number;
      }>("/api/attendance/finalize", {
        method: "POST",
        body: JSON.stringify({
          session_id: sessionId,
          attendance_date: attendanceDate,
          mark_unmarked_absent: markUnmarkedAbsent,
        }),
      });
      showToast(
        "success",
        "Attendance Finalized",
        `Approved ${res.finalized_pending} pending, marked ${res.marked_unmarked_absent} absent.`
      );
      loadRoster(sessionId, attendanceDate);
    } catch (err: any) {
      showToast("error", "Finalization failed", err.message);
    } finally {
      setFinalizing(false);
    }
  };

  const pendingItems = roster.filter((r) => r.record?.review_status === "pending_review");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Live AI Attendance Monitor</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Local ONNX face detection &amp; matching with teacher review and QR/manual fallback
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={sessionId}
            onChange={(e) => setSessionId(Number(e.target.value))}
            className="input-field text-xs"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={attendanceDate}
            onChange={(e) => setAttendanceDate(e.target.value)}
            className="input-field text-xs"
          />
        </div>
      </div>

      {/* Policy Safeguard Banner */}
      <div className="surface-subtle px-4 py-3 flex items-start gap-3 text-xs text-[var(--text-secondary)]">
        <ShieldAlert className="w-4 h-4 text-[#0071e3] shrink-0 mt-0.5" />
        <span>
          <strong>Safeguard Active:</strong> Attendance is never marked solely from face detection,
          and unrecognized faces never trigger automatic penalties. Teachers review detections before
          finalizing.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Camera & Live Detections */}
        <div className="lg:col-span-7 space-y-4">
          <div className="surface-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-1">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Camera Feed Mode
              </span>
              <div className="inline-flex bg-[var(--bg-subtle)] p-0.5 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setAutoScan(false);
                    setCameraSourceMode("browser");
                  }}
                  className={`px-3 py-1 rounded-lg font-medium ${
                    cameraSourceMode === "browser"
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  Browser Webcam
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAutoScan(false);
                    setCameraSourceMode("hardware");
                  }}
                  className={`px-3 py-1 rounded-lg font-medium ${
                    cameraSourceMode === "hardware"
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  OpenCV / RTSP Node
                </button>
              </div>
            </div>

            {cameraSourceMode === "browser" ? (
              <WebcamPreview
                ref={webcamRef}
                detections={detections}
                onStatusChange={(ok) => setCameraReady(ok)}
              />
            ) : (
              <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-video border border-[var(--border-hairline)] flex items-center justify-center">
                {hardwarePreviewUrl ? (
                  <img
                    src={hardwarePreviewUrl}
                    alt="Hardware Camera Snapshot"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-center text-xs text-slate-400 px-6">
                    Click <strong>Scan Frame</strong> or <strong>Start Auto-Recognition</strong> to
                    pull frames from the configured OpenCV / RTSP classroom camera in Settings.
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={cameraSourceMode === "browser" && !cameraReady}
                  onClick={() => setAutoScan((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium transition-colors ${
                    autoScan
                      ? "bg-rose-500 text-white hover:bg-rose-600"
                      : "btn-primary"
                  }`}
                >
                  {autoScan ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {autoScan ? "Pause Auto-Recognition" : "Start Auto-Recognition"}
                </button>

                <button
                  type="button"
                  disabled={(cameraSourceMode === "browser" && !cameraReady) || scanning}
                  onClick={scanSingleFrame}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {scanning ? "Scanning..." : "Scan Frame"}
                </button>
              </div>

              <div className="text-xs text-[var(--text-muted)]">
                {enrolledCount !== null && `${enrolledCount} consented templates loaded`}
              </div>
            </div>

            {enrolledCount === 0 && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  No consented face templates enrolled yet. Authorize and enroll students in the
                  Students tab, or use QR / Manual check-in on the right.
                </span>
              </div>
            )}

            {/* Live Detection Readout */}
            {detections.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Latest Frame Detections ({detections.length})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {detections.map((d, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                        d.status === "recognized"
                          ? "border-emerald-500/30 bg-emerald-500/8"
                          : "border-amber-500/30 bg-amber-500/8"
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">{d.full_name}</p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {d.status === "recognized"
                            ? `${d.admission_number} • ${d.already_marked ? "Already marked" : "Recorded"}`
                            : "Unknown face — no attendance altered"}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold">{Math.round(d.confidence * 100)}%</div>
                        <div className="text-[10px] text-[var(--text-muted)]">confidence</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Non-Biometric QR Alternative */}
          <div className="surface-card p-5">
            <div className="flex items-center gap-2 mb-3">
              <QrCode className="w-4 h-4 text-[#0071e3]" />
              <h2 className="text-sm font-semibold">Quick Non-Biometric QR Pass Check-In</h2>
            </div>
            <form onSubmit={handleQrSubmit} className="flex gap-2">
              <input
                type="text"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="Scan or paste student QR token (e.g., ATX-...)"
                className="input-field flex-1 text-xs"
              />
              <button type="submit" className="btn-primary px-4 py-2 text-xs">
                Mark Present
              </button>
            </form>
          </div>
        </div>

        {/* Right: Teacher Review & Live Roster */}
        <div className="lg:col-span-5 space-y-4">
          <div className="surface-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Session Roster &amp; Review</h2>
              <button
                onClick={() => loadRoster(sessionId, attendanceDate)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                title="Refresh roster"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {summary && (
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="surface-subtle p-2.5">
                  <div className="text-base font-semibold text-emerald-500">{summary.present}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">Present</div>
                </div>
                <div className="surface-subtle p-2.5">
                  <div className="text-base font-semibold text-amber-500">{summary.pending_review}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">Pending</div>
                </div>
                <div className="surface-subtle p-2.5">
                  <div className="text-base font-semibold text-rose-500">{summary.absent}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">Absent</div>
                </div>
                <div className="surface-subtle p-2.5">
                  <div className="text-base font-semibold">{summary.unmarked}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">Unmarked</div>
                </div>
              </div>
            )}

            {pendingItems.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs">
                <p className="font-medium text-amber-700 dark:text-amber-300">
                  {pendingItems.length} AI match(es) pending teacher approval
                </p>
              </div>
            )}

            <div className="max-h-[360px] overflow-y-auto divide-y divide-[var(--border-hairline)] pr-1">
              {roster.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-8 text-center">
                  No active students in classroom yet.
                </p>
              ) : (
                roster.map((item) => (
                  <div key={item.student_id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{item.full_name}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {item.admission_number}
                        {item.record && (
                          <>
                            {" "}
                            &bull;{" "}
                            <span
                              className={
                                item.record.status === "present"
                                  ? "text-emerald-500 font-medium"
                                  : item.record.status === "absent"
                                  ? "text-rose-500 font-medium"
                                  : "text-amber-500 font-medium"
                              }
                            >
                              {item.record.status.toUpperCase()}
                            </span>
                            {item.record.review_status === "pending_review" && " (Pending)"}
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleManualMark(item.student_id, "present")}
                        title="Mark Present"
                        className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-500/12"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleManualMark(item.student_id, "absent")}
                        title="Mark Absent"
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/12"
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3">
              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={markUnmarkedAbsent}
                  onChange={(e) => setMarkUnmarkedAbsent(e.target.checked)}
                  className="rounded"
                />
                <span>Also mark remaining unmarked students as Absent</span>
              </label>

              <button
                type="button"
                disabled={finalizing || !sessionId}
                onClick={handleFinalize}
                className="btn-primary w-full py-2.5 text-xs inline-flex items-center justify-center gap-1.5"
              >
                <CheckCheck className="w-4 h-4" />
                {finalizing ? "Finalizing..." : "Review & Finalize Session Attendance"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
