import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, ShieldCheck, Sparkles, User as UserIcon } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";

export function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(username, password);
      showToast("success", `Welcome back, ${user.full_name}`, `Signed in as ${user.role}`);
      navigate("/");
    } catch (err: any) {
      setError(err.message || "Invalid credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[var(--bg-app)] p-4 sm:p-6">
      <div className="flex justify-end">
        <button
          onClick={toggleTheme}
          className="px-3 py-1.5 rounded-xl text-xs font-medium border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          {theme === "light" ? "Dark Mode" : "Light Mode"}
        </button>
      </div>

      <div className="max-w-md w-full mx-auto my-auto animate-enter">
        <div className="text-center mb-7">
          <div className="w-14 h-14 rounded-2xl bg-[#0071e3] text-white flex items-center justify-center text-xl font-bold tracking-tight mx-auto shadow-md">
            AX
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            ATTENDX
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Intelligent Classroom Attendance System
          </p>
        </div>

        <div className="surface-card p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Staff Username
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin or teacher1"
                  className="input-field w-full pl-9"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="input-field w-full pl-9"
                />
              </div>
            </div>

            {error && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-600 dark:text-rose-400">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-2.5 text-sm font-medium"
            >
              {submitting ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[var(--border-hairline)] space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>100% Local-First & Encrypted Biometrics</span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Runs completely offline on your classroom laptop using local ONNX models and SQLite.
            </p>
            <div className="surface-subtle p-3 text-[11px] text-[var(--text-secondary)] space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                <Sparkles className="w-3.5 h-3.5 text-[#0071e3]" />
                <span>Default First-Run Credentials (Change after setup)</span>
              </div>
              <div>
                Admin: <code>admin</code> / <code>AttendX@Admin2026</code>
              </div>
              <div>
                Teacher: <code>teacher1</code> / <code>AttendX@Teacher2026</code>
              </div>
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-[var(--text-muted)] mt-6">
          Designed &amp; Developed by <span className="font-medium text-[var(--text-primary)]">Namith RN</span>
        </p>
      </div>

      <footer className="text-center text-xs text-[var(--text-muted)]">
        ATTENDX &copy; 2026 | Built with passion by Namith RN
      </footer>
    </div>
  );
}
