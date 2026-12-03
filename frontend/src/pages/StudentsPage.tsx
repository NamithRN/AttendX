import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Camera,
  Edit3,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { apiFetch } from "../api/client";
import { QrCodeModal } from "../components/QrCodeModal";
import { useToast } from "../context/ToastContext";
import type { Student } from "../types";

interface StudentFormState {
  admission_number: string;
  full_name: string;
  class_name: string;
  division: string;
  guardian_name: string;
  guardian_contact: string;
  consent_authorized: boolean;
  consent_reference: string;
  consent_authorized_by: string;
}

const emptyForm: StudentFormState = {
  admission_number: "",
  full_name: "",
  class_name: "10",
  division: "A",
  guardian_name: "",
  guardian_contact: "",
  consent_authorized: false,
  consent_reference: "",
  consent_authorized_by: "",
};

export function StudentsPage() {
  const { showToast } = useToast();
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("active");
  const [biometricFilter, setBiometricFilter] = useState<"all" | "enrolled" | "unenrolled">("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentFormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [qrStudent, setQrStudent] = useState<Student | null>(null);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter === "active") params.set("active_only", "true");
      if (statusFilter === "inactive") params.set("active_only", "false");
      if (biometricFilter === "enrolled") params.set("enrolled_only", "true");
      if (biometricFilter === "unenrolled") params.set("enrolled_only", "false");

      const res = await apiFetch<{ students: Student[] }>(`/api/students?${params.toString()}`);
      setStudents(res.students);
    } catch (err: any) {
      showToast("error", "Failed to load students", err.message);
    } finally {
      setLoading(false);
    }
  }, [biometricFilter, search, showToast, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => loadStudents(), 200);
    return () => clearTimeout(t);
  }, [loadStudents]);

  const openCreate = () => {
    setEditingStudent(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (s: Student) => {
    setEditingStudent(s);
    setForm({
      admission_number: s.admission_number,
      full_name: s.full_name,
      class_name: s.class_name,
      division: s.division,
      guardian_name: s.guardian_name || "",
      guardian_contact: s.guardian_contact || "",
      consent_authorized: s.consent_authorized,
      consent_reference: s.consent_reference || "",
      consent_authorized_by: s.consent_authorized_by || "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingStudent) {
        await apiFetch(`/api/students/${editingStudent.id}`, {
          method: "PATCH",
          body: JSON.stringify(form),
        });
        showToast("success", "Student updated", form.full_name);
      } else {
        await apiFetch("/api/students", {
          method: "POST",
          body: JSON.stringify(form),
        });
        showToast("success", "Student registered", form.full_name);
      }
      setModalOpen(false);
      loadStudents();
    } catch (err: any) {
      showToast("error", "Save failed", err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (s: Student) => {
    try {
      await apiFetch(`/api/students/${s.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !s.is_active }),
      });
      showToast("info", s.is_active ? "Student deactivated" : "Student reactivated", s.full_name);
      loadStudents();
    } catch (err: any) {
      showToast("error", "Update failed", err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Students</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Register students, record parental/school consent, manage QR badges &amp; face templates
          </p>
        </div>
        <button
          onClick={openCreate}
          className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs self-start"
        >
          <Plus className="w-4 h-4" />
          Register Student
        </button>
      </div>

      {/* Filters */}
      <div className="surface-card p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name or admission number..."
            className="input-field w-full pl-9 text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="input-field text-xs"
          >
            <option value="active">Active Students</option>
            <option value="inactive">Deactivated</option>
            <option value="all">All Statuses</option>
          </select>
          <select
            value={biometricFilter}
            onChange={(e) => setBiometricFilter(e.target.value as any)}
            className="input-field text-xs"
          >
            <option value="all">All Biometric States</option>
            <option value="enrolled">Face Enrolled</option>
            <option value="unenrolled">Not Enrolled</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)] bg-[var(--bg-subtle)]/40">
                <th className="py-3 px-4 font-medium">Student</th>
                <th className="py-3 px-4 font-medium">Admission No</th>
                <th className="py-3 px-4 font-medium">Class</th>
                <th className="py-3 px-4 font-medium">Consent</th>
                <th className="py-3 px-4 font-medium">Biometric Template</th>
                <th className="py-3 px-4 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-xs text-[var(--text-muted)]">
                    Loading students...
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-xs text-[var(--text-muted)]">
                    No students match your search criteria. Register a student or enable Demo Mode in
                    Settings.
                  </td>
                </tr>
              ) : (
                students.map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--bg-subtle)]/40 transition-colors">
                    <td className="py-3 px-4">
                      <Link
                        to={`/students/${s.id}`}
                        className="font-medium text-[var(--text-primary)] hover:text-[#0071e3]"
                      >
                        {s.full_name}
                      </Link>
                      {!s.is_active && (
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] bg-slate-500/15 text-slate-500">
                          Inactive
                        </span>
                      )}
                      {s.is_demo && (
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] bg-amber-500/15 text-amber-600 dark:text-amber-400">
                          Demo
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-[var(--text-secondary)]">
                      {s.admission_number}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {s.class_name}-{s.division}
                    </td>
                    <td className="py-3 px-4">
                      {s.consent_authorized ? (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Authorized
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                          <ShieldOff className="w-3.5 h-3.5" />
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {s.has_face_template ? (
                        <span className="px-2.5 py-0.5 rounded-full text-xs bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                          Encrypted ({s.template_sample_count} samples)
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--text-muted)]">Not enrolled</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          to={`/students/${s.id}`}
                          title="Open Profile & Enroll Face"
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[#0071e3]"
                        >
                          <Camera className="w-4 h-4" />
                        </Link>
                        <button
                          onClick={() => setQrStudent(s)}
                          title="View QR Pass"
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEdit(s)}
                          title="Edit Student"
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => toggleActive(s)}
                          title={s.is_active ? "Deactivate Student" : "Reactivate Student"}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                        >
                          {s.is_active ? (
                            <UserX className="w-4 h-4 text-rose-500" />
                          ) : (
                            <UserCheck className="w-4 h-4 text-emerald-500" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="surface-card max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto animate-enter">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold">
                {editingStudent ? "Edit Student Profile" : "Register New Student"}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Admission Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.admission_number}
                    onChange={(e) => setForm({ ...form, admission_number: e.target.value })}
                    placeholder="ADM-2026-001"
                    className="input-field w-full text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    placeholder="Student Full Name"
                    className="input-field w-full text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Class / Grade *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.class_name}
                    onChange={(e) => setForm({ ...form, class_name: e.target.value })}
                    className="input-field w-full text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Division *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.division}
                    onChange={(e) => setForm({ ...form, division: e.target.value })}
                    className="input-field w-full text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Guardian Name
                  </label>
                  <input
                    type="text"
                    value={form.guardian_name}
                    onChange={(e) => setForm({ ...form, guardian_name: e.target.value })}
                    className="input-field w-full text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Guardian Contact
                  </label>
                  <input
                    type="text"
                    value={form.guardian_contact}
                    onChange={(e) => setForm({ ...form, guardian_contact: e.target.value })}
                    className="input-field w-full text-xs"
                  />
                </div>
              </div>

              {/* Biometric Consent Gate */}
              <div className="surface-subtle p-4 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.consent_authorized}
                    onChange={(e) => setForm({ ...form, consent_authorized: e.target.checked })}
                    className="mt-0.5"
                  />
                  <div>
                    <span className="text-xs font-semibold block">
                      School Authorization &amp; Guardian Biometric Consent Recorded
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Required before enrolling face templates for minors. Unchecking revokes and
                      deletes any stored face template.
                    </span>
                  </div>
                </label>

                {form.consent_authorized && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Consent Form Reference
                      </label>
                      <input
                        type="text"
                        value={form.consent_reference}
                        onChange={(e) => setForm({ ...form, consent_reference: e.target.value })}
                        placeholder="FORM-2026-10A-01"
                        className="input-field w-full text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Authorized By (Parent/Principal)
                      </label>
                      <input
                        type="text"
                        value={form.consent_authorized_by}
                        onChange={(e) =>
                          setForm({ ...form, consent_authorized_by: e.target.value })
                        }
                        placeholder="Guardian Name"
                        className="input-field w-full text-xs"
                      />
                    </div>
                  </div>
                )}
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
                  {saving ? "Saving..." : editingStudent ? "Save Changes" : "Register Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <QrCodeModal student={qrStudent} onClose={() => setQrStudent(null)} />
    </div>
  );
}
