<div align="center">

<!-- ══════════════ HERO ══════════════ -->
<img src="docs/assets/hero.svg" alt="ATTENDX — Intelligent Classroom Attendance System" width="100%"/>

<br/>

<!-- Animated typing banner -->
<a href="https://github.com/NamithRN/AttendX">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&size=22&duration=2800&pause=900&color=22D3EE&center=true&vCenter=true&width=900&height=52&lines=Face+Recognition+Attendance;QR+%2B+Manual+Fallback;100%25+Offline+%E2%80%94+Zero+Cloud+APIs;Privacy+First+%E2%80%94+No+Face+Photos+Stored" alt="Face Recognition Attendance · QR + Manual Fallback · 100% Offline · Privacy First"/>
</a>

<br/>

<!-- Badges -->
<a href="#-installation"><img src="https://img.shields.io/badge/Setup-5%20minutes-34D399?style=flat-square" alt="Setup in 5 minutes"/></a>
<a href="#-tech-stack"><img src="https://img.shields.io/badge/Python-3.13-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3.13"/></a>
<a href="#-tech-stack"><img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white" alt="React 19"/></a>
<a href="#-tech-stack"><img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI"/></a>
<a href="#-tech-stack"><img src="https://img.shields.io/badge/OpenCV%20%2B%20ONNX-CPU%20only-5C3D2E?style=flat-square" alt="OpenCV + ONNX"/></a>
<a href="#-privacy--ethics"><img src="https://img.shields.io/badge/Offline-100%25-F472B6?style=flat-square" alt="100% offline"/></a>
<a href="#-privacy--ethics"><img src="https://img.shields.io/badge/Privacy-Encrypted%20biometrics-A78BFA?style=flat-square" alt="Privacy"/></a>

<br/><br/>

**Local-first, privacy-preserving AI attendance for real classrooms.**<br/>
Runs 100% offline on a classroom laptop with zero paid cloud APIs — and scales cleanly to dedicated ₹7,000+ edge hardware (Mini-PC, Raspberry Pi 5, or RTSP IP camera).

<br/>

[🚀 Install in 5 minutes](#-installation) · [✨ Features](#-features) · [🧠 How it works](#-how-it-works) · [🔒 Privacy](#-privacy--ethics) · [📖 API docs](#-rest-api) · [🎬 Live animated guide](docs/preview.html)

<br/>

> **Designed & Developed by Namith RN** · [Portfolio](https://namithrn.vercel.app) · [GitHub](https://github.com/NamithRN) · [Instagram](https://instagram.com/namith_rn)

</div>

---

## 📑 Contents

- [👋 What is ATTENDX? (30-second version)](#-what-is-attendx-30-second-version)
- [⚖️ Why ATTENDX?](#-why-attendx)
- [✨ Features](#-features)
- [🧠 How it works](#-how-it-works)
- [🚀 Installation](#-installation) — *beginner-friendly, step by step*
- [🎉 Your first attendance in 60 seconds](#-your-first-attendance-in-60-seconds)
- [🛠️ Troubleshooting](#-troubleshooting)
- [🧰 Tech stack](#-tech-stack)
- [🗂️ Project structure](#-project-structure)
- [📖 REST API](#-rest-api)
- [🔒 Privacy & ethics](#-privacy--ethics)
- [🖥️ ₹7,000+ hardware upgrade path](#-7000-hardware-upgrade-path)
- [🧪 Tests](#-tests)

---

## 👋 What is ATTENDX? (30-second version)

Imagine taking roll call **without calling names**.

A student walks in front of a webcam → ATTENDX recognizes their face → they're marked **Present** → the teacher reviews the list → done. In seconds, not minutes.

And if the camera can't see someone clearly? No problem — **QR pass** and **manual tick-box** attendance are always one click away. Nobody is ever marked absent just because AI had a bad moment.

> **In one line:** ATTENDX is a classroom attendance app that uses on-device AI face recognition — with human-friendly fallbacks — and stores everything locally on your own laptop.

---

## ⚖️ Why ATTENDX?

| | 📋 Paper register | ☁️ Cloud attendance apps | ✅ **ATTENDX** |
|---|---|---|---|
| Time per class | 5–10 min calling names | ~2 min + login friction | **~30 seconds** |
| Internet needed | No | Yes, always | **No — 100% offline** |
| Monthly cost | ₹0 (but your time) | Per-student fees add up | **₹0 forever** |
| Face photos stored | — | Often yes, on their servers | **Never — only encrypted math vectors** |
| Works if internet dies | Yes | No | **Yes** |
| Reports | Manual counting | Locked behind plans | **CSV + PDF, unlimited** |

---

## ✨ Features

<div align="center">
<img src="docs/assets/face-scan.gif" alt="Animated face scan — student recognized as Present with 98.2% confidence" width="640"/>
<br/><sub><i>Live AI scan: detect → recognize → mark present. (Animated preview)</i></sub>
</div>

| Area | What you get |
|---|---|
| 🔐 **Accounts & roles** | Secure Admin & Teacher logins (`bcrypt` + revocable JWT sessions). Admins create/edit/deactivate teacher accounts and reset passwords. |
| 🎓 **Students** | Admission number, class/division, guardian contacts, search & filters, per-student attendance history, QR badge printing. |
| 🧑‍🤝‍🧑 **Consent-first enrollment** | Mandatory school authorization + guardian consent before enrolling minors. Face templates are **Fernet-AES encrypted** in SQLite — **zero raw face photos are saved**, and biometric vectors never appear in API responses or logs. |
| 👁️ **Live AI monitor** | Real-time webcam preview with bounding boxes, name + confidence %, and graceful `Unknown Person` handling. **Never marks attendance from detection alone; never auto-penalizes** a student when recognition fails. |
| 📝 **Fallbacks always on** | Manual tick-box and QR-pass attendance side-by-side with AI. Duplicate prevention (`UNIQUE(student_id, session_id, date)`), configurable sessions (Morning / Afternoon / Period), teacher review before finalizing. |
| 📊 **Reports** | Daily / weekly / monthly / custom-range analytics (Recharts) with downloadable **CSV & PDF** exports. |
| ⚙️ **Classroom control** | Recognition threshold, camera selection & probing, data-retention purge, SQLite backup & verified restore, audit-log viewer, and a synthetic **Demo Mode** for practice. |

---

## 🧠 How it works

<div align="center">
<img src="docs/assets/how-it-works.svg" alt="How ATTENDX works in 4 steps: Camera, Detect, Recognize, Mark Present" width="100%"/>
</div>

1. **📷 Camera** — Laptop webcam, USB camera, or RTSP IP camera feeds a live preview (browser WebRTC or local OpenCV).
2. **🔍 Detect** — **YuNet** (OpenCV Zoo, MIT) finds faces and 5 facial landmarks to align them.
3. **🧠 Recognize** — **SFace** (Apache-2.0) converts each aligned face into a 128-dimensional vector and compares it against encrypted enrolled templates (cosine similarity, threshold configurable — default `0.45`).
4. **✅ Mark Present** — Matches are staged for **teacher review**, then finalized. No match? The student simply uses QR or manual check-in.

All AI runs **on-device** via ONNX Runtime (CPU). No face ever leaves the classroom laptop.

---

## 🚀 Installation

> 🎬 **Prefer watching?** Open the [live animated install guide](docs/preview.html) in your browser — it simulates the whole setup, step by step.

### ⏱️ The 2-minute checklist

**✅ You need**

- [ ] **Windows 10/11** laptop (any classroom PC works — no GPU needed)
- [ ] **Python 3.13** — from [python.org](https://www.python.org/downloads/) · ⚠️ tick **“Add python.exe to PATH”** during install
- [ ] **Node.js 20+ (LTS)** — from [nodejs.org](https://nodejs.org/)
- [ ] **Git** — from [git-scm.com](https://git-scm.com/) *(or download this repo as a ZIP)*
- [ ] A **webcam** (built-in is fine) and **~5–10 minutes** — mostly waiting while packages download ☕

**🚫 You do NOT need**

- ❌ Any cloud account, API key, or paid subscription
- ❌ Coding experience — the script does everything
- ❌ Internet after setup — ATTENDX runs **100% offline** from then on

### 🎞️ What setup actually does

<div align="center">
<img src="docs/assets/install-animation.gif" alt="Animated terminal: setup_windows.ps1 runs 5 steps and completes" width="760"/>
<br/><sub><i>Simulated run of <code>setup_windows.ps1</code> — your real run looks exactly like this.</i></sub>
</div>

<div align="center">
<img src="docs/assets/install-steps.svg" alt="Setup automatically completes 5 steps: virtual env, packages, AI models, database, frontend" width="100%"/>
</div>

---

### 🟢 Path A — One-click Windows setup *(recommended for beginners)*

**Step 1 — Get the code.** Open PowerShell and clone the repo (or unzip the ZIP anywhere, e.g. `C:\attendx`):

```powershell
git clone https://github.com/NamithRN/AttendX.git
cd AttendX
```

**Step 2 — Run the setup script.** This creates the Python environment, installs packages, downloads the two AI models (~39 MB, one-time), initializes the database, and builds the frontend:

```powershell
.\setup_windows.ps1
```

> 💡 *If PowerShell blocks the script:* double-click **`setup_windows.bat`** instead — it handles the execution policy for you. *(Or run `powershell -ExecutionPolicy Bypass -File .\setup_windows.ps1`.)*

**Step 3 — Launch ATTENDX.** Your browser opens automatically at `http://127.0.0.1:8000`:

```powershell
.\start_attendx.ps1
```

> 🧑‍💻 *Want hot-reload while developing?* Use `.\start_attendx.ps1 -Dev` — frontend at `http://127.0.0.1:5173`, API at `:8000`.

That's it. 🎉 Skip to [First login](#-first-login) below.

---

### 🟡 Path B — Manual Windows setup *(if you like to see every step)*

Each command is explained — copy-paste them one at a time:

```powershell
# ── 1 · Create an isolated Python environment ──────────────────────
#    (keeps ATTENDX's packages separate from your system Python)
py -3.13 -m venv backend\.venv

# ── 2 · Install backend packages (FastAPI, OpenCV, ONNX Runtime…) ──
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt

# ── 3 · Download the two open-source AI models (YuNet + SFace) ─────
backend\.venv\Scripts\python.exe backend\models\download_models.py

# ── 4 · Create config + initialize the SQLite database ─────────────
Copy-Item .env.example backend\.env
backend\.venv\Scripts\python.exe backend\init_db.py

# ── 5 · Install & build the React frontend ──────────────────────────
cd frontend
npm install
npm run build
cd ..

# ── 6 · Start the server (API + website together on port 8000) ──────
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Then open **http://127.0.0.1:8000** in your browser. ✅

---

### 🔵 Path C — macOS / Linux *(manual — no one-click script yet)*

The Windows scripts are the primary path, but the app itself is cross-platform. The manual steps translate directly:

```bash
# 1 · Environment + backend packages
python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt

# 2 · AI models + database
backend/.venv/bin/python backend/models/download_models.py
cp .env.example backend/.env
backend/.venv/bin/python backend/init_db.py

# 3 · Frontend
cd frontend && npm install && npm run build && cd ..

# 4 · Run
cd backend && .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

> ℹ️ ONNX Runtime / OpenCV wheels vary by platform — if a package fails to install, check the [onnxruntime](https://onnxruntime.ai/) / [OpenCV](https://opencv.org/) docs for your OS/architecture. Windows + Python 3.13 is the verified combination.

---

### 🔑 First login

| Role | Username | Password |
|---|---|---|
| 👑 **Admin** | `admin` | `AttendX@Admin2026` |
| 🧑‍🏫 **Teacher** | `teacher1` | `AttendX@Teacher2026` |

> ⚠️ **Change these passwords immediately** after first sign-in (Teachers page) — or set custom ones in `backend/.env` *before* running `init_db.py`.

---

## 🎉 Your first attendance in 60 seconds

1. **Sign in** as `teacher1`.
2. **Students → Add Student** — enter name, admission number, class/division, guardian contact. *(Consent checkbox is mandatory — it's the law and the right thing to do.)*
3. **Enroll face** — open the student, allow camera, capture a clear front-facing photo. ATTENDX stores only an **encrypted vector**, never the photo.
4. **Live AI Attendance → Start session** (e.g. *Morning Roll Call*) → students walk past the camera → watch names pop in as **Present** with confidence %.
5. **Review & Finalize** — anyone missed? Mark them via **Manual** or scan their **QR pass**. Then finalize the session.
6. **Reports** — view daily/weekly charts and download **CSV/PDF** for the school office. 📄

---

## 🛠️ Troubleshooting

<details>
<summary><b>“python is not recognized as a command”</b></summary>

Reinstall Python from [python.org](https://www.python.org/downloads/) and tick **“Add python.exe to PATH”** on the first installer screen. Close and reopen PowerShell, then verify with:

```powershell
py -3.13 --version
```

</details>

<details>
<summary><b>“running scripts is disabled on this system”</b></summary>

Either double-click **`setup_windows.bat`** / **`start_attendx.bat`** (they bypass the policy automatically), or run:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup_windows.ps1
```

</details>

<details>
<summary><b>Port 8000 is already in use</b></summary>

Another ATTENDX instance is already running. Close its PowerShell window (or stop the process listening on port 8000), then start again. You can also pick a different port in `backend/.env` (`PORT=8001`) and update the URL accordingly.

</details>

<details>
<summary><b>Camera shows black screen / no video</b></summary>

- Allow camera permission when the browser asks.
- Close other apps using the camera (Zoom, Teams, other browser tabs).
- Try **Settings → Camera probe** to test USB cameras.
- Still stuck? Use **Manual** or **QR** attendance — they always work, camera or not.

</details>

<details>
<summary><b>Face not recognized / low confidence</b></summary>

- Improve lighting (face the light, avoid backlight) and move closer to the camera.
- Re-enroll the student with a clearer, front-facing capture.
- Admins can fine-tune the threshold in **Settings** (default `0.45` — lower = more lenient).
- Remember: a miss is **never** an automatic absence. Manual/QR check-in is always there.

</details>

<details>
<summary><b>“npm” is not recognized / frontend build fails</b></summary>

Install Node.js 20+ LTS from [nodejs.org](https://nodejs.org/), close and reopen PowerShell, then retry `npm install` inside the `frontend` folder.

</details>

<details>
<summary><b>Models download fails (no internet?)</b></summary>

The two ONNX models (~39 MB total) download **once** during setup from the OpenCV Zoo. You need internet for that one step only — after that, ATTENDX is fully offline. Re-run `backend\models\download_models.py` when you're back online.

</details>

---

## 🧰 Tech stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19 · TypeScript · Vite · Tailwind CSS v4 · Recharts · Lucide Icons |
| **Backend** | Python 3.13 · FastAPI · Uvicorn · Pydantic v2 · ReportLab · `qrcode` |
| **AI / Vision** | OpenCV + ONNX Runtime (`CPUExecutionProvider`) — **YuNet** face detection (MIT) + **SFace** face recognition (Apache-2.0) |
| **Data & security** | SQLite (WAL mode) · `bcrypt` · `PyJWT` · `cryptography` (Fernet AES for face templates) |

---

## 🗂️ Project structure

<details>
<summary><b>Click to expand</b></summary>

```text
attendx/
├── backend/
│   ├── app/
│   │   ├── ai/            # CameraProvider (WebRTC/OpenCV/RTSP) & ONNX face engine
│   │   ├── core/          # Settings, bcrypt/JWT/Fernet security, RBAC
│   │   ├── db/            # SQLite schema, connection/backup, seeding & Demo Mode
│   │   ├── routers/       # REST endpoints: auth, users, students, enrollment,
│   │   │                  #   attendance, reports, settings, system
│   │   ├── services/      # Business logic, CSV/PDF reports, audit logs
│   │   └── main.py        # FastAPI entrypoint + static SPA serving
│   ├── models/            # Local ONNX models, download_models.py, MODEL_LICENSES.md
│   ├── tests/             # Pytest integration suite
│   ├── init_db.py         # Standalone database initialization
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/           # Typed API client & protected file downloader
│   │   ├── components/    # Layout, WebcamPreview, QrCodeModal
│   │   ├── context/       # Auth, Theme (Light/Dark), Toast notifications
│   │   ├── pages/         # Dashboard, Live AI, Manual/QR, Students, Profile,
│   │   │                  #   Reports, Teachers, Settings, About
│   │   └── types/
│   └── package.json
├── docs/
│   ├── assets/            # Animated README visuals (SVG + GIF)
│   └── preview.html       # Live animated install guide (open in browser)
├── .env.example
├── setup_windows.ps1      # One-step Windows setup (+ .bat wrapper)
└── start_attendx.ps1      # One-click launcher, production or -Dev (+ .bat)
```

</details>

---

## 📖 REST API

Once the backend is running, interactive docs are available locally:

- **Swagger UI:** `http://127.0.0.1:8000/docs`
- **ReDoc:** `http://127.0.0.1:8000/redoc`

| Group | Endpoints |
|---|---|
| `/api/auth/*` | Login, logout (session revocation), current user |
| `/api/users/*` | Admin teacher & staff account management |
| `/api/students/*` | Registration, search/filter, profile, QR badge PNG, biometric deletion |
| `/api/enrollment/*` | Consent-gated webcam face-template enrollment |
| `/api/attendance/*` | Sessions, live AI frame recognition, camera capture, manual & QR check-in, finalization, analytics |
| `/api/reports/*` | Daily/weekly/monthly reports, CSV & PDF exports |
| `/api/settings/*` | Classroom settings, threshold & retention, Demo Mode, backup/restore, audit logs |
| `/api/system/*` | Health, ONNX status, USB camera probe & test |

---

## 🔒 Privacy & ethics

ATTENDX was built for **minors in real schools**, so privacy isn't a feature — it's the foundation:

- 🔐 **No face photos, ever.** Only 128-D mathematical vectors are stored, **Fernet-AES encrypted** at rest.
- 🚫 **Biometrics never leak** — templates are excluded from API responses and logs by design.
- 🧑‍🤝‍🧑 **Consent-gated** — school authorization + guardian consent are mandatory before enrolling a minor.
- ⚖️ **AI never punishes.** Recognition failure ≠ absence. Manual & QR alternatives are always available, and a teacher reviews before anything is finalized.
- 🏠 **Local-first** — data lives on the classroom laptop (SQLite), backed up and restorable by the school itself. No third-party server ever sees a student's data.

> Models: `face_detection_yunet_2023mar.onnx` (**MIT**) and `face_recognition_sface_2021dec.onnx` (**Apache-2.0**) from the [OpenCV Zoo](https://github.com/opencv/opencv_zoo) — see [backend/models/MODEL_LICENSES.md](backend/models/MODEL_LICENSES.md). As with any biometric system, calibrate thresholds locally and keep human review in the loop.

---

## 🖥️ ₹7,000+ hardware upgrade path

ATTENDX abstracts camera input via `CameraProvider` (`backend/app/ai/camera.py`), so growth is a hardware swap — **zero code changes**:

- **Phase 1 · Today (₹0 extra):** Classroom laptop + built-in/USB webcam (`camera_backend=browser_or_opencv`).
- **Phase 2 · Classroom edge node (₹7,000+):** Wall-mounted **Raspberry Pi 5** or **Intel N100 Mini-PC** + wide-angle USB/RTSP camera (`camera_backend=rtsp`, `camera_source=rtsp://…`). Teachers use the exact same dashboard from any tablet/laptop on the school LAN.

---

## 🧪 Tests

```powershell
backend\.venv\Scripts\pytest.exe backend\tests\test_attendx.py -v
```

---

<div align="center">

### ⭐ If ATTENDX helps your classroom, give it a star!

<img src="docs/assets/hero.svg" alt="ATTENDX" width="100%"/>

**ATTENDX © 2026 · Built with passion by Namith RN**<br/>
[Portfolio](https://namithrn.vercel.app) · [GitHub](https://github.com/NamithRN) · [Instagram](https://instagram.com/namith_rn)

</div>
