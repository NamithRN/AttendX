import React, { useCallback, useEffect, useState } from "react";
import { Edit3, KeyRound, Plus, UserCheck, UserX, X } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import type { User } from "../types";

export function TeachersPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);

  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"teacher" | "admin">("teacher");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ users: User[] }>("/api/users");
      setUsers(res.users);
    } catch (err: any) {
      showToast("error", "Failed to load accounts", err.message);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openCreate = () => {
    setEditing(null);
    setUsername("");
    setFullName("");
    setEmail("");
    setRole("teacher");
    setPassword("");
    setModalOpen(true);
  };

  const openEdit = (u: User) => {
    setEditing(u);
    setUsername(u.username);
    setFullName(u.full_name);
    setEmail(u.email || "");
    setRole(u.role);
    setPassword("");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/users/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            full_name: fullName,
            email: email || null,
            ...(password ? { new_password: password } : {}),
          }),
        });
        showToast("success", "Account updated", fullName);
      } else {
        await apiFetch("/api/users", {
          method: "POST",
          body: JSON.stringify({
            username,
            full_name: fullName,
            email: email || null,
            password,
            role,
          }),
        });
        showToast("success", "Account created", username);
      }
      setModalOpen(false);
      loadUsers();
    } catch (err: any) {
      showToast("error", "Save failed", err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (u: User) => {
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      showToast("info", u.is_active ? "Account deactivated" : "Account activated", u.full_name);
      loadUsers();
    } catch (err: any) {
      showToast("error", "Action failed", err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Teachers &amp; Staff Accounts</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Create and manage role-based classroom staff accounts
          </p>
        </div>
        <button
          onClick={openCreate}
          className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs self-start"
        >
          <Plus className="w-4 h-4" />
          Add Teacher Account
        </button>
      </div>

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)] bg-[var(--bg-subtle)]/40">
                <th className="py-3 px-4 font-medium">Name</th>
                <th className="py-3 px-4 font-medium">Username</th>
                <th className="py-3 px-4 font-medium">Role</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Last Login</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[var(--text-muted)]">
                    Loading staff accounts...
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="py-3 px-4">
                      <div className="font-medium">{u.full_name}</div>
                      {u.email && <div className="text-xs text-[var(--text-muted)]">{u.email}</div>}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono">{u.username}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                          u.role === "admin"
                            ? "bg-purple-500/12 text-purple-600 dark:text-purple-400"
                            : "bg-blue-500/12 text-blue-600 dark:text-blue-400"
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-medium ${
                          u.is_active ? "text-emerald-500" : "text-[var(--text-muted)]"
                        }`}
                      >
                        {u.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-[var(--text-muted)]">
                      {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : "Never"}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => openEdit(u)}
                          title="Edit / Reset Password"
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {u.id !== currentUser?.id && (
                          <button
                            onClick={() => toggleActive(u)}
                            title={u.is_active ? "Deactivate" : "Activate"}
                            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                          >
                            {u.is_active ? (
                              <UserX className="w-4 h-4 text-rose-500" />
                            ) : (
                              <UserCheck className="w-4 h-4 text-emerald-500" />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="surface-card max-w-md w-full p-6 animate-enter">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold">
                {editing ? "Edit Staff Account" : "Create Staff Account"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              {!editing && (
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Username *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g., teacher_riya"
                    className="input-field w-full text-xs"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="input-field w-full text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field w-full text-xs"
                />
              </div>

              {!editing && (
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as any)}
                    className="input-field w-full text-xs"
                  >
                    <option value="teacher">Teacher</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  {editing ? "New Password (leave blank to keep current)" : "Password * (min 8 chars)"}
                </label>
                <input
                  type="password"
                  required={!editing}
                  minLength={password ? 8 : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input-field w-full text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)]"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary px-5 py-2 text-xs">
                  {saving ? "Saving..." : editing ? "Update Account" : "Create Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
