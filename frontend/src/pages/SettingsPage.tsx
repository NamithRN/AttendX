import React, { useCallback, useEffect, useState } from "react";
import {
  Camera,
  Cpu,
  Database,
  Download,
  History,
  Plus,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { apiFetch, downloadProtectedFile, getStoredToken } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import type { AttendanceSession, ClassroomSettings } from "../types";

export function SettingsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === "admin";

  const [settings, setSettings] = useState<ClassroomSettings | null>(null);
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [cameras, setCameras] = useState<Array<{ source: string; label: string }>>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [systemStatus, setSystemStatus] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  // New session state
  const [newSessionName, setNewSessionName] = useState("");
  const [newSessionType, setNewSessionType] = useState("period");
  const [newStartTime, setNewStartTime] = useState("10:00");
  const [newEndTime, setNewEndTime] = useState("10:45");

  const loadAll = useCallback(async () => {
    try {
      const [cfgRes, sessRes, sysRes] = await Promise.all([
        apiFetch<{ settings: ClassroomSettings }>("/api/settings"),
        apiFetch<{ sessions: AttendanceSession[] }>("/api/attendance/sessions"),
        apiFetch<any>("/api/system/status"),
      ]);
      setSettings(cfgRes.settings);
      setSessions(sessRes.sessions);
      setSystemStatus(sysRes);

      if (isAdmin) {
        const logRes = await apiFetch<{ logs: any[] }>("/api/settings/audit-logs?limit=40");
        setAuditLogs(logRes.logs);
      }
    } catch (err: any) {
      showToast("error", "Failed to load settings", err.message);
    }
  }, [isAdmin, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const probeCameras = async () => {
    try {
      const res = await apiFetch<{ cameras: Array<{ source: string; label: string }> }>(
        "/api/system/cameras"
      );
      setCameras(res.cameras);
      showToast(
        "info",
        `Found ${res.cameras.length} OpenCV camera(s)`,
        res.cameras.length === 0 ? "Browser WebRTC mode remains available." : undefined
      );
    } catch (err: any) {
      showToast("error", "Camera probe failed", err.message);
    }
  };

  const testCamera = async () => {
    if (!settings) return;
    try {
      const res = await apiFetch<{ available: boolean; message: string }>(
        `/api/system/cameras/test?backend=${encodeURIComponent(
          settings.camera_backend
        )}&source=${encodeURIComponent(settings.camera_source)}`,
        { method: "POST" }
      );
      showToast(res.available ? "success" : "error", "Camera Connection Test", res.message);
    } catch (err: any) {
      showToast("error", "Camera test failed", err.message);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings || !isAdmin) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ settings: ClassroomSettings }>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          school_name: settings.school_name,
          classroom_name: settings.classroom_name,
          class_grade: settings.class_grade,
          division: settings.division,
          academic_year: settings.academic_year,
          camera_backend: settings.camera_backend,
          camera_source: settings.camera_source,
          recognition_threshold: settings.recognition_threshold,
          require_teacher_review: settings.require_teacher_review,
          retention_days: settings.retention_days,
          privacy_notice: settings.privacy_notice,
        }),
      });
      setSettings(res.settings);
      showToast("success", "Settings saved");
    } catch (err: any) {
      showToast("error", "Failed to save settings", err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDemo = async () => {
    if (!settings || !isAdmin) return;
    const next = !settings.demo_mode;
    try {
      const res = await apiFetch<any>("/api/settings/demo-mode", {
        method: "POST",
        body: JSON.stringify({ enabled: next }),
      });
      showToast(
        "success",
        next ? "Demo Mode Enabled" : "Demo Mode Disabled",
        next
          ? `Added ${res.students_created} synthetic students & ${res.records_created} records.`
          : `Removed ${res.students_removed} synthetic demo students.`
      );
      loadAll();
    } catch (err: any) {
      showToast("error", "Demo Mode toggle failed", err.message);
    }
  };

  const handlePurge = async () => {
    if (!settings || !isAdmin) return;
    try {
      const res = await apiFetch<{ records_purged: number; cutoff_date: string }>(
        "/api/settings/retention/purge",
        {
          method: "POST",
          body: JSON.stringify({ retention_days: settings.retention_days }),
        }
      );
      showToast(
        "info",
        "Retention Purge Complete",
        `Removed ${res.records_purged} records older than ${res.cutoff_date}.`
      );
      loadAll();
    } catch (err: any) {
      showToast("error", "Purge failed", err.message);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      await downloadProtectedFile("/api/settings/backup/download", "attendx_backup.db", "POST");
      showToast("success", "SQLite Database Backup Downloaded");
      loadAll();
    } catch (err: any) {
      showToast("error", "Backup failed", err.message);
    }
  };

  const handleRestoreUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    try {
      const token = getStoredToken();
      const resp = await fetch("/api/settings/backup/restore", {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData.detail || "Restore failed");
      }
      const data = await resp.json();
      showToast("success", "Database Restored", `Safety backup saved: ${data.safety_backup}`);
      loadAll();
    } catch (err: any) {
      showToast("error", "Restore failed", err.message);
    } finally {
      e.target.value = "";
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSessionName.trim()) return;
    try {
      await apiFetch("/api/attendance/sessions", {
        method: "POST",
        body: JSON.stringify({
          name: newSessionName.trim(),
          session_type: newSessionType,
          start_time: newStartTime,
          end_time: newEndTime,
          grace_minutes: 15,
        }),
      });
      setNewSessionName("");
      showToast("success", "Attendance session created");
      loadAll();
    } catch (err: any) {
      showToast("error", "Failed to create session", err.message);
    }
  };

  const toggleSessionActive = async (sess: AttendanceSession) => {
    try {
      await apiFetch(`/api/attendance/sessions/${sess.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !sess.is_active }),
      });
      loadAll();
    } catch (err: any) {
      showToast("error", "Failed to update session", err.message);
    }
  };

  if (!settings) {
    return <div className="surface-card h-64 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">System Settings &amp; Privacy</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Classroom profile, ONNX recognition tuning, hardware camera backend, backups &amp; audit log
        </p>
      </div>

      {!isAdmin && (
        <div className="surface-subtle p-4 text-xs text-[var(--text-secondary)]">
          You are signed in as a <strong>Teacher</strong>. Settings are shown in read-only mode;
          contact an Administrator to modify system-wide configuration or backups.
        </div>
      )}

      <form onSubmit={saveSettings} className="space-y-6">
        {/* School & Classroom Info */}
        <div className="surface-card p-6 space-y-4">
          <h2 className="text-sm font-semibold">School &amp; Classroom Information</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">School Name</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={settings.school_name}
                onChange={(e) => setSettings({ ...settings, school_name: e.target.value })}
                className="input-field w-full text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Classroom Name
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={settings.classroom_name}
                onChange={(e) => setSettings({ ...settings, classroom_name: e.target.value })}
                className="input-field w-full text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Academic Year
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={settings.academic_year}
                onChange={(e) => setSettings({ ...settings, academic_year: e.target.value })}
                className="input-field w-full text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Class / Grade</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={settings.class_grade}
                onChange={(e) => setSettings({ ...settings, class_grade: e.target.value })}
                className="input-field w-full text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">Division</label>
              <input
                type="text"
                disabled={!isAdmin}
                value={settings.division}
                onChange={(e) => setSettings({ ...settings, division: e.target.value })}
                className="input-field w-full text-xs"
              />
            </div>
          </div>
        </div>

        {/* Camera & AI Recognition */}
        <div className="surface-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#0071e3]" />
              Camera &amp; ONNX Recognition Threshold
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={probeCameras}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Probe USB Cameras
              </button>
              <button
                type="button"
                onClick={testCamera}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
              >
                Test Connection
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Camera Backend Architecture
              </label>
              <select
                disabled={!isAdmin}
                value={settings.camera_backend}
                onChange={(e) => setSettings({ ...settings, camera_backend: e.target.value })}
                className="input-field w-full text-xs"
              >
                <option value="browser_or_opencv">Browser Webcam (Laptop Default)</option>
                <option value="opencv">Direct Local USB Camera (OpenCV)</option>
                <option value="rtsp">Dedicated RTSP IP / Edge Node (₹7,000+ Upgrade)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Camera Source (Device Index or RTSP URL)
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={settings.camera_source}
                onChange={(e) => setSettings({ ...settings, camera_source: e.target.value })}
                placeholder="0 or rtsp://192.168.1.50:554/stream1"
                className="input-field w-full text-xs"
              />
              {cameras.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {cameras.map((c) => (
                    <button
                      type="button"
                      key={c.source}
                      onClick={() => isAdmin && setSettings({ ...settings, camera_source: c.source })}
                      className="px-2 py-1 rounded-md text-[11px] bg-[var(--bg-subtle)] hover:border-[var(--accent)] border border-[var(--border-hairline)]"
                    >
                      Use {c.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-[var(--text-secondary)]">
                  Cosine Similarity Match Threshold
                </span>
                <span className="font-semibold text-[#0071e3]">
                  {settings.recognition_threshold.toFixed(2)} (
                  {Math.round(settings.recognition_threshold * 100)}%)
                </span>
              </div>
              <input
                type="range"
                min={0.30}
                max={0.75}
                step={0.01}
                disabled={!isAdmin}
                value={settings.recognition_threshold}
                onChange={(e) =>
                  setSettings({ ...settings, recognition_threshold: parseFloat(e.target.value) })
                }
                className="w-full accent-[#0071e3]"
              />
              <p className="text-[11px] text-[var(--text-muted)] mt-1">
                Higher values reduce false positives; 0.42–0.50 is recommended for SFace ONNX.
              </p>
            </div>

            <div className="flex items-center">
              <label className="flex items-start gap-2.5 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={settings.require_teacher_review}
                  onChange={(e) =>
                    setSettings({ ...settings, require_teacher_review: e.target.checked })
                  }
                  className="mt-0.5"
                />
                <span>
                  <strong>Require Teacher Review Before Finalizing</strong>
                  <span className="block text-[11px] text-[var(--text-muted)] mt-0.5">
                    AI matches stay in Pending Review until confirmed by a teacher.
                  </span>
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Data Retention & Privacy Controls */}
        <div className="surface-card p-6 space-y-4">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-500" />
            Privacy &amp; Data Retention Controls
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Attendance Retention Window (Days)
              </label>
              <input
                type="number"
                min={7}
                max={3650}
                disabled={!isAdmin}
                value={settings.retention_days}
                onChange={(e) =>
                  setSettings({ ...settings, retention_days: parseInt(e.target.value || "365", 10) })
                }
                className="input-field w-full text-xs"
              />
            </div>

            {isAdmin && (
              <div>
                <button
                  type="button"
                  onClick={handlePurge}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-rose-600 border border-rose-500/30 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Purge Records Older Than {settings.retention_days} Days
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs text-[var(--text-secondary)] mb-1">
              School Privacy Notice
            </label>
            <textarea
              rows={2}
              disabled={!isAdmin}
              value={settings.privacy_notice}
              onChange={(e) => setSettings({ ...settings, privacy_notice: e.target.value })}
              className="input-field w-full text-xs"
            />
          </div>

          {isAdmin && (
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="btn-primary inline-flex items-center gap-1.5 px-5 py-2 text-xs"
              >
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : "Save System Settings"}
              </button>
            </div>
          )}
        </div>
      </form>

      {/* Attendance Sessions Manager */}
      <div className="surface-card p-6 space-y-4">
        <h2 className="text-sm font-semibold">Configurable Attendance Sessions</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="surface-subtle p-3.5 flex items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs font-semibold">{s.name}</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {s.session_type.toUpperCase()} &bull; {s.start_time}–{s.end_time}
                </p>
              </div>
              {isAdmin && (
                <button
                  onClick={() => toggleSessionActive(s)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                    s.is_active
                      ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                      : "bg-slate-500/15 text-slate-500"
                  }`}
                >
                  {s.is_active ? "Active" : "Disabled"}
                </button>
              )}
            </div>
          ))}
        </div>

        {isAdmin && (
          <form onSubmit={handleCreateSession} className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2">
            <input
              type="text"
              required
              value={newSessionName}
              onChange={(e) => setNewSessionName(e.target.value)}
              placeholder="New Session Name (e.g., Period 1)"
              className="input-field text-xs sm:col-span-2"
            />
            <select
              value={newSessionType}
              onChange={(e) => setNewSessionType(e.target.value)}
              className="input-field text-xs"
            >
              <option value="morning">Morning</option>
              <option value="afternoon">Afternoon</option>
              <option value="period">Period</option>
              <option value="custom">Custom</option>
            </select>
            <div className="flex gap-1">
              <input
                type="time"
                value={newStartTime}
                onChange={(e) => setNewStartTime(e.target.value)}
                className="input-field text-xs w-full"
              />
              <input
                type="time"
                value={newEndTime}
                onChange={(e) => setNewEndTime(e.target.value)}
                className="input-field text-xs w-full"
              />
            </div>
            <button
              type="submit"
              className="btn-primary inline-flex items-center justify-center gap-1 px-3 py-2 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Session
            </button>
          </form>
        )}
      </div>

      {/* Demo Mode & Database Backup/Restore */}
      {isAdmin && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="surface-card p-6 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              Realistic Demo Mode (Synthetic Records)
            </h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Populates 12 synthetic classroom students and 14 days of realistic historical
              attendance without creating fake biometric templates or faking AI matches.
            </p>
            <button
              onClick={handleToggleDemo}
              className={`px-4 py-2 rounded-xl text-xs font-medium border transition-colors ${
                settings.demo_mode
                  ? "border-rose-500/30 text-rose-600 hover:bg-rose-500/10"
                  : "btn-primary border-transparent"
              }`}
            >
              {settings.demo_mode ? "Disable & Remove Synthetic Demo Data" : "Enable Demo Mode"}
            </button>
          </div>

          <div className="surface-card p-6 space-y-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Database className="w-4 h-4 text-[#0071e3]" />
              SQLite Database Backup &amp; Restore
            </h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Create a consistent local `.db` snapshot or restore from a previous ATTENDX backup
              (automatically verified before swap).
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleDownloadBackup}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                Download Backup (.db)
              </button>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Restore Backup
                <input
                  type="file"
                  accept=".db,.sqlite"
                  onChange={handleRestoreUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Hardware Upgrade Architecture Card */}
      {systemStatus && (
        <div className="surface-card p-6 space-y-2">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Cpu className="w-4 h-4 text-indigo-500" />
            Hardware Scalability (Laptop &rarr; Dedicated ₹7,000+ Node)
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {systemStatus.hardware_architecture.future_upgrade_path}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            ONNX Runtime: {systemStatus.ai_engine.model_name} &bull;{" "}
            {systemStatus.ai_engine.runtime}
          </p>
        </div>
      )}

      {/* Audit Log Viewer */}
      {isAdmin && (
        <div className="surface-card p-6 space-y-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <History className="w-4 h-4 text-[var(--text-secondary)]" />
            Security &amp; Privacy Audit Log
          </h2>
          <div className="max-h-72 overflow-y-auto overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                  <th className="py-2 px-2">Time</th>
                  <th className="py-2 px-2">Actor</th>
                  <th className="py-2 px-2">Action</th>
                  <th className="py-2 px-2">Resource</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 px-2 text-[var(--text-muted)]">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-2 px-2 font-medium">
                      {log.actor_username} ({log.actor_role})
                    </td>
                    <td className="py-2 px-2 font-mono">{log.action}</td>
                    <td className="py-2 px-2 text-[var(--text-secondary)]">
                      {log.resource_type} #{log.resource_id}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
