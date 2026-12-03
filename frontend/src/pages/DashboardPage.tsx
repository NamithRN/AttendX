import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  QrCode,
  ShieldCheck,
  UserCheck,
  UserMinus,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch, downloadProtectedFile } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import type { AttendanceSession, DashboardAnalytics } from "../types";

export function DashboardPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<number | "">("");
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async (sessId?: number) => {
    setLoading(true);
    try {
      const [sessRes, analyticsRes] = await Promise.all([
        apiFetch<{ sessions: AttendanceSession[] }>("/api/attendance/sessions?active_only=true"),
        apiFetch<DashboardAnalytics>(
          sessId ? `/api/attendance/analytics?session_id=${sessId}` : "/api/attendance/analytics"
        ),
      ]);
      setSessions(sessRes.sessions);
      setData(analyticsRes);
      if (!sessId && analyticsRes.active_session_id) {
        setSelectedSessionId(analyticsRes.active_session_id);
      }
    } catch (err: any) {
      showToast("error", "Failed to load dashboard", err.message);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleSessionChange = (val: string) => {
    const id = val ? Number(val) : undefined;
    setSelectedSessionId(id || "");
    loadDashboard(id);
  };

  const handleExportToday = async () => {
    try {
      await downloadProtectedFile("/api/reports/export/csv?period=daily", "attendx_today.csv");
      showToast("success", "Daily CSV exported");
    } catch (err: any) {
      showToast("error", "Export failed", err.message);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 rounded-lg bg-[var(--bg-subtle)] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="surface-card h-28 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const kpis = data?.kpis;
  const methodChartData = [
    { name: "AI Face", count: data?.method_breakdown.ai_face || 0 },
    { name: "Manual", count: data?.method_breakdown.manual || 0 },
    { name: "QR Pass", count: data?.method_breakdown.qr || 0 },
  ];

  const kpiCards = [
    {
      label: "Active Students",
      value: kpis?.active_students ?? 0,
      sub: `${kpis?.enrolled_biometrics ?? 0} face templates enrolled`,
      icon: Users,
      accent: "text-[#0071e3]",
    },
    ...(user?.role === "admin"
      ? [
          {
            label: "Active Teachers",
            value: kpis?.total_teachers ?? 0,
            sub: "Authorized classroom staff",
            icon: UserCheck,
            accent: "text-indigo-500",
          },
        ]
      : []),
    {
      label: "Present Today",
      value: (kpis?.present_today ?? 0) + (kpis?.late_today ?? 0),
      sub: `${kpis?.late_today ?? 0} marked late`,
      icon: CheckCircle2,
      accent: "text-emerald-500",
    },
    {
      label: "Absent Today",
      value: kpis?.absent_today ?? 0,
      sub: `${kpis?.unmarked_today ?? 0} unmarked in session`,
      icon: UserMinus,
      accent: "text-rose-500",
    },
    {
      label: "Attendance Rate",
      value: `${kpis?.attendance_percentage ?? 0}%`,
      sub: `${kpis?.pending_review_today ?? 0} pending teacher review`,
      icon: Activity,
      accent: "text-amber-500",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {user?.role === "admin" ? "Admin Overview" : "Teacher Classroom Dashboard"}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            {data?.classroom?.school_name} &bull; {data?.classroom?.classroom_name} &bull; {data?.date}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedSessionId}
            onChange={(e) => handleSessionChange(e.target.value)}
            className="input-field text-xs"
            aria-label="Select attendance session"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.start_time}–{s.end_time})
              </option>
            ))}
          </select>

          <Link
            to="/attendance/live"
            className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
          >
            <Camera className="w-3.5 h-3.5" />
            Live AI Monitor
          </Link>

          <button
            onClick={handleExportToday}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]"
          >
            <Download className="w-3.5 h-3.5" />
            Export Today
          </button>
        </div>
      </div>

      {/* Pending review notice */}
      {(kpis?.pending_review_today ?? 0) > 0 && (
        <div className="surface-card p-4 border-amber-500/30 bg-amber-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-amber-500 shrink-0" />
            <div>
              <p className="text-sm font-medium">
                {kpis?.pending_review_today} AI recognition detections awaiting teacher review
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Review and finalize today&apos;s attendance before closing the session.
              </p>
            </div>
          </div>
          <Link
            to="/attendance/live"
            className="px-3.5 py-1.5 rounded-xl text-xs font-medium bg-amber-500 text-white hover:bg-amber-600 self-start sm:self-center"
          >
            Review Now
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          user?.role === "admin" ? "lg:grid-cols-5" : "lg:grid-cols-4"
        } gap-4`}
      >
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="surface-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">{card.label}</span>
                <Icon className={`w-4 h-4 ${card.accent}`} />
              </div>
              <div className="mt-2.5 text-2xl font-semibold tracking-tight">{card.value}</div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="surface-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold">14-Day Daily Attendance Trend</h2>
              <p className="text-xs text-[var(--text-muted)]">Present &amp; late attendance rate (%)</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.daily_trend || []}>
                <defs>
                  <linearGradient id="attendxGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0071e3" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0071e3" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(v) => v.slice(5)}
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-strong)",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="percentage"
                  name="Attendance %"
                  stroke="#0071e3"
                  strokeWidth={2.2}
                  fill="url(#attendxGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold">Attendance Method Mix</h2>
            <p className="text-xs text-[var(--text-muted)]">Last 14 days by check-in mode</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={methodChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--text-muted)" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-strong)",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" name="Records" fill="#0071e3" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Attendance */}
        <div className="surface-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Recent Attendance Events</h2>
            <Link to="/attendance/manual" className="text-xs text-[#0071e3] hover:underline">
              Open Roster &rarr;
            </Link>
          </div>
          {!data?.recent_attendance?.length ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              No attendance recorded yet. Launch Live AI Monitor or Manual &amp; QR Check-In to start.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)]">
              {data.recent_attendance.slice(0, 6).map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{item.student_name}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {item.admission_number} &bull; {item.attendance_date} &bull;{" "}
                      <span className="uppercase">{item.recognition_method}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.confidence_score !== null && (
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {Math.round(item.confidence_score * 100)}%
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-medium capitalize ${
                        item.status === "present"
                          ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                          : item.status === "late"
                          ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                          : item.status === "excused"
                          ? "bg-blue-500/12 text-blue-600 dark:text-blue-400"
                          : "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Audit / System Activity & Quick Actions */}
        <div className="surface-card p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold">Recent System Activity</h2>
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
            </div>
            {!data?.recent_activity?.length ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">No activity logged yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.recent_activity.slice(0, 6).map((act) => (
                  <div
                    key={act.id}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-[var(--border-hairline)] last:border-none"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-[var(--text-primary)]">{act.action}</span>
                      <span className="text-[var(--text-muted)]"> by {act.actor_username}</span>
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)] shrink-0 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(act.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <Link
              to="/attendance/manual"
              className="surface-subtle p-3 flex items-center gap-2.5 hover:border-[var(--accent)] transition-colors"
            >
              <QrCode className="w-4 h-4 text-[#0071e3]" />
              <span className="text-xs font-medium">QR &amp; Manual Entry</span>
            </Link>
            <Link
              to="/students"
              className="surface-subtle p-3 flex items-center gap-2.5 hover:border-[var(--accent)] transition-colors"
            >
              <Users className="w-4 h-4 text-[#0071e3]" />
              <span className="text-xs font-medium">Enroll Students</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
