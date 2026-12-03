import React, { useEffect, useState } from "react";
import { Copy, Printer, X } from "lucide-react";
import { getStoredToken } from "../api/client";
import { useToast } from "../context/ToastContext";
import type { Student } from "../types";

interface QrCodeModalProps {
  student: Student | null;
  onClose: () => void;
}

export function QrCodeModal({ student, onClose }: QrCodeModalProps) {
  const { showToast } = useToast();
  const [imgUrl, setImgUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!student) return;
    let revokedUrl: string | null = null;
    const token = getStoredToken();
    fetch(`/api/students/${student.id}/qr-image`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => res.blob())
      .then((blob) => {
        revokedUrl = URL.createObjectURL(blob);
        setImgUrl(revokedUrl);
      })
      .catch(() => setImgUrl(null));

    return () => {
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [student]);

  if (!student) return null;

  const copyToken = () => {
    navigator.clipboard.writeText(student.qr_token);
    showToast("info", "QR Token Copied", student.qr_token);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="surface-card max-w-sm w-full p-6 animate-enter">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold">Student QR Pass</h3>
            <p className="text-xs text-[var(--text-muted)]">Non-biometric attendance badge</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="surface-subtle p-5 flex flex-col items-center text-center">
          {imgUrl ? (
            <img
              src={imgUrl}
              alt={`QR Pass for ${student.full_name}`}
              className="w-44 h-44 rounded-xl bg-white p-2 border border-slate-200"
            />
          ) : (
            <div className="w-44 h-44 flex items-center justify-center text-xs text-[var(--text-muted)]">
              Loading QR...
            </div>
          )}
          <div className="mt-4">
            <p className="text-sm font-semibold">{student.full_name}</p>
            <p className="text-xs text-[var(--text-secondary)]">
              {student.admission_number} &bull; Class {student.class_name}-{student.division}
            </p>
            <code className="inline-block mt-2 px-2.5 py-1 rounded-md text-[11px] bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
              {student.qr_token}
            </code>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-4">
          <button
            onClick={copyToken}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Token
          </button>
          <button
            onClick={() => window.print()}
            className="btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Badge
          </button>
        </div>
      </div>
    </div>
  );
}
