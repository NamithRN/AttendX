import React, { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch, downloadProtectedFile } from "../api/client";
import { useToast } from "../context/ToastContext";
import type { AttendanceSession, ReportData } from "../types";

export function ReportsPage() {
  const { showToast } = useToast();
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "custom">("weekly");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [sessionId, setSessionId] = useState<string>("");
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ sessions: AttendanceSession[] }>("/api/attendance/sessions")
      .then((res) => setSessions(res.sessions))
      .catch(() => {});
  }, []);

  const buildQueryString = useCallback(() => {
    const p = new URLSearchParams();
    p.set("period", period);
    if (startDate && endDate) {
      p.set("start_date", startDate);
      p.set("end_date", endDate);
    }
    if (sessionId) p.set("session_id", sessionId);
    return p.toString();
  }, [endDate, period, sessionId, startDate]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQueryString();
      const res = await apiFetch<ReportData>(`/api/reports?${qs}`);
      setReport(res);
    } catch (err: any) {
      showToast("error", "Failed to load report", err.message);
    } finally {
      setLoading(false);
    }
  }, [buildQueryString, showToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExport = async (fmt: "csv" | "pdf") => {
    try {
      const qs = buildQueryString();
      await downloadProtectedFile(
        `/api/reports/export/${fmt}?${qs}`,
        `attendx_report.${fmt}`
      );
      showToast("success", `${fmt.toUpperCase()} Report Downloaded`);
    } catch (err: any) {
      showToast("error", "Export failed", err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Reports &amp; Analytics</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Daily, weekly, and monthly attendance insights with CSV &amp; PDF exports
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleExport("csv")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            Export CSV
          </button>
          <button
            onClick={() => handleExport("pdf")}
            className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
          >
            <FileText className="w-4 h-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Filter Controls */}
      <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-[var(--bg-subtle)] p-1 rounded-xl">
          {(["daily", "weekly", "monthly", "custom"] as const).map((p) => (
            <button
              key={p}
              onClick={() => {
                setPeriod(p);
                if (p !== "custom") {
                  setStartDate("");
                  setEndDate("");
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                period === p
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPeriod("custom");
            }}
            className="input-field text-xs"
            aria-label="Start date"
          />
          <span className="text-xs text-[var(--text-muted)]">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPeriod("custom");
            }}
            className="input-field text-xs"
            aria-label="End date"
          />
          <select
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
            className="input-field text-xs"
          >
            <option value="">All Sessions</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary Strip */}
      {report && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="surface-card p-4">
            <div className="text-xs text-[var(--text-muted)]">Date Range</div>
            <div className="text-xs font-semibold mt-1">
              {report.start_date} &rarr; {report.end_date}
            </div>
          </div>
          <div className="surface-card p-4">
            <div className="text-xs text-[var(--text-muted)]">Overall Attendance</div>
            <div className="text-xl font-semibold text-[#0071e3] mt-0.5">
              {report.summary.overall_percentage}%
            </div>
          </div>
          <div className="surface-card p-4">
            <div className="text-xs text-[var(--text-muted)]">Present</div>
            <div className="text-xl font-semibold text-emerald-500 mt-0.5">
              {report.summary.present}
            </div>
          </div>
          <div className="surface-card p-4">
            <div className="text-xs text-[var(--text-muted)]">Late / Excused</div>
            <div className="text-xl font-semibold text-amber-500 mt-0.5">
              {report.summary.late + report.summary.excused}
            </div>
          </div>
          <div className="surface-card p-4">
            <div className="text-xs text-[var(--text-muted)]">Absent</div>
            <div className="text-xl font-semibold text-rose-500 mt-0.5">
              {report.summary.absent}
            </div>
          </div>
        </div>
      )}

      {/* Chart */}
      <div className="surface-card p-5">
        <h2 className="text-sm font-semibold mb-4">Daily Breakdown</h2>
        {!report?.daily_series.length ? (
          <div className="py-12 text-center text-xs text-[var(--text-muted)]">
            No attendance records recorded in the selected date range.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.daily_series}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-strong)",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="present" name="Present" stackId="a" fill="#10b981" />
                <Bar dataKey="late" name="Late" stackId="a" fill="#f59e0b" />
                <Bar dataKey="absent" name="Absent" stackId="a" fill="#ef4444" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Student-wise Table */}
      <div className="surface-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
          <h2 className="text-sm font-semibold">Student-wise Attendance</h2>
          <span className="text-xs text-[var(--text-muted)]">
            {report?.student_summary.length || 0} active students
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)] bg-[var(--bg-subtle)]/40">
                <th className="py-3 px-4 font-medium">Admission No</th>
                <th className="py-3 px-4 font-medium">Student</th>
                <th className="py-3 px-4 font-medium">Present</th>
                <th className="py-3 px-4 font-medium">Late</th>
                <th className="py-3 px-4 font-medium">Absent</th>
                <th className="py-3 px-4 font-medium">Excused</th>
                <th className="py-3 px-4 font-medium">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-[var(--text-muted)]">
                    Generating report...
                  </td>
                </tr>
              ) : !report?.student_summary.length ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-[var(--text-muted)]">
                    No student records found.
                  </td>
                </tr>
              ) : (
                report.student_summary.map((row) => (
                  <tr key={row.student_id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="py-2.5 px-4 text-xs text-[var(--text-secondary)]">
                      {row.admission_number}
                    </td>
                    <td className="py-2.5 px-4 font-medium">{row.full_name}</td>
                    <td className="py-2.5 px-4 text-xs text-emerald-600 dark:text-emerald-400">
                      {row.present}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-amber-600 dark:text-amber-400">
                      {row.late}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-rose-600 dark:text-rose-400">
                      {row.absent}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-blue-600 dark:text-blue-400">
                      {row.excused}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-24 h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                          <div
                            className="h-full bg-[#0071e3] rounded-full"
                            style={{ width: `${row.attendance_percentage}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold">{row.attendance_percentage}%</span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
