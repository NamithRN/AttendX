import React, { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Camera,
  CheckSquare,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";

export function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [classroomLabel, setClassroomLabel] = useState("Classroom");

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ ai_ready: boolean }>("/api/system/health").catch(() => null),
      apiFetch<{ settings: { demo_mode: boolean; classroom_name: string } }>("/api/settings").catch(
        () => null
      ),
    ]).then(([health, cfg]) => {
      if (!active) return;
      if (health) setAiReady(health.ai_ready);
      if (cfg?.settings) {
        setDemoMode(cfg.settings.demo_mode);
        setClassroomLabel(cfg.settings.classroom_name);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const navItems = [
    { to: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "teacher"] },
    { to: "/attendance/live", label: "Live AI Monitor", icon: Camera, roles: ["admin", "teacher"] },
    { to: "/attendance/manual", label: "Manual & QR", icon: CheckSquare, roles: ["admin", "teacher"] },
    { to: "/students", label: "Students", icon: Users, roles: ["admin", "teacher"] },
    { to: "/reports", label: "Reports", icon: BarChart3, roles: ["admin", "teacher"] },
    { to: "/teachers", label: "Teachers", icon: UserCheck, roles: ["admin"] },
    { to: "/settings", label: "Settings", icon: Settings, roles: ["admin", "teacher"] },
    { to: "/about", label: "About & Credits", icon: Info, roles: ["admin", "teacher"] },
  ].filter((item) => user && item.roles.includes(user.role));

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between py-5 px-3">
      <div>
        <div className="flex items-center justify-between px-3 mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0071e3] text-white flex items-center justify-center font-semibold tracking-tight shadow-sm">
              AX
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                ATTENDX
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[140px]">
                {classroomLabel}
              </div>
            </div>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#0071e3]/10 text-[#0071e3] dark:bg-[#2997ff]/15 dark:text-[#2997ff]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-4 border-t border-[var(--border-hairline)]">
        <div className="px-3 py-2.5 rounded-xl surface-subtle">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Local-First Offline</span>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-relaxed">
            ONNX Engine: {aiReady === null ? "Checking..." : aiReady ? "Ready" : "Models Missing"}
          </p>
        </div>

        <div className="flex items-center justify-between px-3 py-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
              {user?.full_name}
            </p>
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              {user?.role}
            </p>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[var(--bg-surface)] h-full shadow-xl z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)] backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            {demoMode && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/12 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                Demo Mode (Synthetic Data)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                aiReady
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  aiReady ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {aiReady ? "Local ONNX AI Ready" : "ONNX Models Setup Needed"}
            </span>

            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              aria-label="Toggle color theme"
              title={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
            >
              {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto animate-enter">
          <Outlet />
        </main>

        <footer className="px-6 py-4 border-t border-[var(--border-hairline)] text-center text-xs text-[var(--text-muted)]">
          ATTENDX &copy; 2026 | Built with passion by{" "}
          <NavLink to="/about" className="font-medium text-[var(--text-primary)] hover:underline">
            Namith RN
          </NavLink>
        </footer>
      </div>
    </div>
  );
}
