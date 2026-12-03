import React, { useCallback, useEffect, useState } from "react";
import { CheckCheck, QrCode, Search, Trash2 } from "lucide-react";
import { apiFetch } from "../api/client";
import { useToast } from "../context/ToastContext";
import type { AttendanceSession, AttendanceStatus, RosterItem } from "../types";

export function ManualQrAttendancePage() {
  const { showToast } = useToast();
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [sessionId, setSessionId] = useState<number>(0);
  const [attendanceDate, setAttendanceDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [roster, setRoster] = useState<RosterItem[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [search, setSearch] = useState("");
  const [qrToken, setQrToken] = useState("");
  const [markUnmarkedAbsent, setMarkUnmarkedAbsent] = useState(false);

  const loadRoster = useCallback(async () => {
    if (!sessionId) return;
    try {
      const res = await apiFetch<{ summary: any; roster: RosterItem[] }>(
        `/api/attendance/roster?session_id=${sessionId}&attendance_date=${attendanceDate}`
      );
      setSummary(res.summary);
      setRoster(res.roster);
    } catch (err: any) {
      showToast("error", "Failed to load roster", err.message);
    }
  }, [attendanceDate, sessionId, showToast]);

  useEffect(() => {
    apiFetch<{ sessions: AttendanceSession[] }>("/api/attendance/sessions?active_only=true")
      .then((res) => {
        setSessions(res.sessions);
        if (res.sessions[0]) setSessionId(res.sessions[0].id);
      })
      .catch((err) => showToast("error", "Failed to load sessions", err.message));
  }, [showToast]);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  const markStatus = async (studentId: number, status: AttendanceStatus) => {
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
      showToast("success", "Updated", `Marked ${status}`);
      loadRoster();
    } catch (err: any) {
      showToast("error", "Failed to update", err.message);
    }
  };

  const clearRecord = async (recordId: number) => {
    try {
      await apiFetch(`/api/attendance/records/${recordId}`, { method: "DELETE" });
      showToast("info", "Record cleared");
      loadRoster();
    } catch (err: any) {
      showToast("error", "Failed to clear record", err.message);
    }
  };

  const submitQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrToken.trim() || !sessionId) return;
    try {
      const res = await apiFetch<{ already_marked: boolean; student: { full_name: string } }>(
        "/api/attendance/qr",
        {
          method: "POST",
          body: JSON.stringify({
            qr_token: qrToken.trim(),
            session_id: sessionId,
            attendance_date: attendanceDate,
          }),
        }
      );
      setQrToken("");
      showToast(
        res.already_marked ? "info" : "success",
        res.already_marked ? "Already Checked In" : "QR Attendance Recorded",
        res.student.full_name
      );
      loadRoster();
    } catch (err: any) {
      showToast("error", "QR Check-In Failed", err.message);
    }
  };

  const finalize = async () => {
    try {
      const res = await apiFetch<{ finalized_pending: number; marked_unmarked_absent: number }>(
        "/api/attendance/finalize",
        {
          method: "POST",
          body: JSON.stringify({
            session_id: sessionId,
            attendance_date: attendanceDate,
            mark_unmarked_absent: markUnmarkedAbsent,
          }),
        }
      );
      showToast(
        "success",
        "Session Finalized",
        `Approved ${res.finalized_pending} pending, marked ${res.marked_unmarked_absent} absent.`
      );
      loadRoster();
    } catch (err: any) {
      showToast("error", "Finalization failed", err.message);
    }
  };

  const filtered = roster.filter(
    (r) =>
      r.full_name.toLowerCase().includes(search.toLowerCase()) ||
      r.admission_number.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Manual &amp; QR Attendance</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Non-biometric attendance entry, teacher corrections, and QR pass check-in
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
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

      {/* QR Bar */}
      <div className="surface-card p-5">
        <div className="flex items-center gap-2 mb-3">
          <QrCode className="w-4 h-4 text-[#0071e3]" />
          <h2 className="text-sm font-semibold">QR Pass Scanner / Token Entry</h2>
        </div>
        <form onSubmit={submitQr} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={qrToken}
            onChange={(e) => setQrToken(e.target.value)}
            placeholder="Focus USB QR scanner or enter student token (ATX-...)"
            className="input-field flex-1 text-sm"
          />
          <button type="submit" className="btn-primary px-5 py-2 text-xs">
            Verify &amp; Mark Present
          </button>
        </form>
      </div>

      {/* Roster Table */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student or admission no..."
              className="input-field w-full pl-9 text-xs"
            />
          </div>

          {summary && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
              <span>Present: <strong className="text-emerald-500">{summary.present}</strong></span>
              <span>Late: <strong className="text-amber-500">{summary.late}</strong></span>
              <span>Absent: <strong className="text-rose-500">{summary.absent}</strong></span>
              <span>Unmarked: <strong>{summary.unmarked}</strong></span>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
                <th className="py-2.5 px-3 font-medium">Student</th>
                <th className="py-2.5 px-3 font-medium">Admission No</th>
                <th className="py-2.5 px-3 font-medium">Current Status</th>
                <th className="py-2.5 px-3 font-medium">Method</th>
                <th className="py-2.5 px-3 font-medium text-right">Mark / Correct</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-[var(--text-muted)]">
                    No matching active students found.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const st = row.record?.status;
                  return (
                    <tr key={row.student_id} className="hover:bg-[var(--bg-subtle)]/50">
                      <td className="py-3 px-3 font-medium">{row.full_name}</td>
                      <td className="py-3 px-3 text-xs text-[var(--text-secondary)]">
                        {row.admission_number}
                      </td>
                      <td className="py-3 px-3">
                        {row.record ? (
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                              st === "present"
                                ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                                : st === "late"
                                ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                                : st === "excused"
                                ? "bg-blue-500/12 text-blue-600 dark:text-blue-400"
                                : "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {st}
                            {row.record.review_status === "pending_review" ? " (Pending)" : ""}
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">Unmarked</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs uppercase text-[var(--text-muted)]">
                        {row.record?.recognition_method || "-"}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {(["present", "late", "absent", "excused"] as AttendanceStatus[]).map(
                            (opt) => (
                              <button
                                key={opt}
                                onClick={() => markStatus(row.student_id, opt)}
                                className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize border transition-colors ${
                                  st === opt
                                    ? "bg-[#0071e3] text-white border-[#0071e3]"
                                    : "border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
                                }`}
                              >
                                {opt}
                              </button>
                            )
                          )}
                          {row.record && (
                            <button
                              onClick={() => clearRecord(row.record!.id)}
                              title="Clear entry"
                              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="pt-3 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={markUnmarkedAbsent}
              onChange={(e) => setMarkUnmarkedAbsent(e.target.checked)}
            />
            <span>Mark all remaining unmarked students as Absent upon finalization</span>
          </label>
          <button
            onClick={finalize}
            className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <CheckCheck className="w-4 h-4" />
            Finalize Session
          </button>
        </div>
      </div>
    </div>
  );
}
