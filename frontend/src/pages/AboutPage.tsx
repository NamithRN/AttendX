import React from "react";
import { Cpu, ExternalLink, Github, Globe, Instagram, Lock, ShieldCheck } from "lucide-react";

export function AboutPage() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">About ATTENDX</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Local-first, privacy-preserving classroom attendance engineered for reliability and future
          dedicated hardware expansion
        </p>
      </div>

      {/* Developer Card */}
      <div className="surface-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-[#0071e3]/10 text-[#0071e3] dark:text-[#2997ff]">
            Project Owner &amp; Lead Developer
          </div>
          <h2 className="text-xl font-semibold tracking-tight">
            Designed &amp; Developed by Namith RN
          </h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-xl leading-relaxed">
            ATTENDX is crafted to bring effortless, ethical, offline-capable classroom attendance to
            schools starting with a single laptop—with zero paid cloud dependencies and clean
            scalability to dedicated edge hardware.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 shrink-0 min-w-[210px]">
          <a
            href="https://namithrn.vercel.app"
            target="_blank"
            rel="noreferrer"
            className="btn-primary inline-flex items-center justify-between px-4 py-2.5 text-xs"
          >
            <span className="inline-flex items-center gap-2">
              <Globe className="w-4 h-4" />
              Portfolio
            </span>
            <ExternalLink className="w-3.5 h-3.5 opacity-80" />
          </a>

          <a
            href="https://github.com/NamithRN"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
          >
            <span className="inline-flex items-center gap-2">
              <Github className="w-4 h-4" />
              GitHub (@NamithRN)
            </span>
            <ExternalLink className="w-3.5 h-3.5 opacity-60" />
          </a>

          <a
            href="https://instagram.com/namith_rn"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-medium border border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
          >
            <span className="inline-flex items-center gap-2">
              <Instagram className="w-4 h-4" />
              Instagram (@namith_rn)
            </span>
            <ExternalLink className="w-3.5 h-3.5 opacity-60" />
          </a>
        </div>
      </div>

      {/* Architecture & Safeguards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="surface-card p-5 space-y-2">
          <ShieldCheck className="w-5 h-5 text-emerald-500" />
          <h3 className="text-sm font-semibold">Ethical Biometrics</h3>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            School authorization and guardian consent are mandatory before enrolling minors. Failed
            recognitions never penalize students, and Manual / QR alternatives are always present.
          </p>
        </div>

        <div className="surface-card p-5 space-y-2">
          <Lock className="w-5 h-5 text-[#0071e3]" />
          <h3 className="text-sm font-semibold">Encrypted Local Storage</h3>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            No raw face photos are persisted. Only Fernet-encrypted 128-D ONNX feature templates
            reside in local SQLite, never exposed in API responses or logs.
          </p>
        </div>

        <div className="surface-card p-5 space-y-2">
          <Cpu className="w-5 h-5 text-indigo-500" />
          <h3 className="text-sm font-semibold">Open-Source ONNX AI</h3>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Powered locally by OpenCV Zoo YuNet (MIT License) for 5-point landmark face detection
            and SFace (Apache-2.0 License) via ONNX Runtime.
          </p>
        </div>
      </div>
    </div>
  );
}
