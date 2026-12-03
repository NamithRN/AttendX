# ATTENDX — Intelligent Classroom Attendance System

**Local-first, privacy-preserving AI face-recognition & QR/manual classroom attendance system.**  
Runs 100% offline on a classroom laptop with zero paid cloud APIs, and scales cleanly to dedicated ₹7,000+ edge hardware (Mini-PC, Raspberry Pi 5, or RTSP IP camera).

> **Designed & Developed by Namith RN**  
> Portfolio: https://namithrn.vercel.app  
> GitHub: https://github.com/NamithRN  
> Instagram: https://instagram.com/namith_rn

---

## Key Capabilities

- **Authentication & Role-Based Access Control (RBAC):**
  - Secure Admin & Teacher logins with `bcrypt` password hashing and revocable JWT sessions.
  - Admin management of Teacher accounts (create, edit, reset passwords, activate/deactivate).
- **Consent-Gated Student & Biometric Management:**
  - Student profiles with admission number, class/division, guardian contacts, search & filtering, and per-student attendance history.
  - Mandatory **school authorization & guardian consent** before enrolling minors.
  - Encrypted 128-D face templates (Fernet AES) stored in SQLite — **zero raw face photographs are saved** and biometric vectors are never exposed in API responses or logs.
- **Ethical AI Attendance Monitor:**
  - Live webcam preview with real-time bounding boxes, student name, confidence percentage, and `Unknown Person` handling.
  - **Never marks attendance solely from face detection** and **never automatically penalizes** students when recognition fails.
  - Duplicate attendance prevention (`UNIQUE(student_id, session_id, attendance_date)`), configurable sessions (Morning, Afternoon, Period), and teacher review before finalizing.
  - Non-biometric **Manual** and **QR Pass** attendance alternatives always available.
- **Reports, Privacy & Operations:**
  - Daily, weekly, monthly, and custom date-range reports with Recharts analytics and downloadable **CSV & PDF** exports.
  - Configurable cosine similarity threshold, camera selection/probing, data retention purge, SQLite backup & verified restore, audit log viewer, and synthetic **Demo Mode**.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide Icons
- **Backend:** Python 3.13, FastAPI, Uvicorn, Pydantic v2, ReportLab, `qrcode`
- **AI / Computer Vision:** OpenCV + ONNX Runtime (`CPUExecutionProvider`)
  - Face Detection: **YuNet** (`face_detection_yunet_2023mar.onnx` — MIT License)
  - Face Recognition: **SFace** (`face_recognition_sface_2021dec.onnx` — Apache-2.0 License)
- **Database & Security:** SQLite (WAL mode), `bcrypt`, `PyJWT`, `cryptography` (Fernet)

---

## Project Structure

```text
attendx/
├── backend/
│   ├── app/
│   │   ├── ai/            # Modular CameraProvider (WebRTC/OpenCV/RTSP) & ONNX Face Engine
│   │   ├── core/          # Settings, bcrypt/JWT/Fernet security, RBAC dependencies
│   │   ├── db/            # SQLite schema.sql, connection/backup manager, seeding & Demo Mode
│   │   ├── routers/       # FastAPI REST endpoints (auth, users, students, enrollment, attendance, reports, settings, system)
│   │   ├── services/      # Business logic, CSV/PDF reports, audit logs
│   │   └── main.py        # FastAPI entrypoint + static SPA serving
│   ├── models/            # Local ONNX models, download_models.py, MODEL_LICENSES.md
│   ├── tests/             # Pytest integration suite
│   ├── init_db.py         # Standalone SQLite initialization script
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/           # Typed API client & protected file downloader
│   │   ├── components/    # Layout, WebcamPreview, QrCodeModal
│   │   ├── context/       # Auth, Theme (Light/Dark), Toast notifications
│   │   ├── pages/         # Dashboard, Live AI, Manual/QR, Students, Profile, Reports, Teachers, Settings, About
│   │   └── types/
│   └── package.json
├── .env.example
├── setup_windows.ps1      # One-step Windows setup
├── setup_windows.bat
├── start_attendx.ps1      # One-click launcher (Production or -Dev)
└── start_attendx.bat
```

---

## Quick Start on Windows

### Prerequisites
- **Python 3.13** (recommended — prebuilt `onnxruntime` and `opencv-python` wheels are verified for Python 3.13)
- **Node.js 20+** and **npm**
- Internet connection **only once** during setup to install dependencies and download the two open-source ONNX models (~39 MB total). After setup, ATTENDX runs **100% offline**.

### Option 1: Automated Setup & Launch

1. Open PowerShell in `d:\attendx` and run:
   ```powershell
   .\setup_windows.ps1
   ```
   *(Or double-click `setup_windows.bat`)*

2. Start ATTENDX (serves both API and built React UI at `http://127.0.0.1:8000`):
   ```powershell
   .\start_attendx.ps1
   ```
   For development mode with Vite hot-reload (`http://127.0.0.1:5173`):
   ```powershell
   .\start_attendx.ps1 -Dev
   ```

### Option 2: Manual Commands (Windows)

```powershell
# 1. Backend virtual environment & dependencies
py -3.13 -m venv d:\attendx\backend\.venv
d:\attendx\backend\.venv\Scripts\python.exe -m pip install -r d:\attendx\backend\requirements.txt

# 2. Download local ONNX models (YuNet + SFace)
d:\attendx\backend\.venv\Scripts\python.exe d:\attendx\backend\models\download_models.py

# 3. Configure environment & initialize SQLite database
Copy-Item d:\attendx\.env.example d:\attendx\backend\.env
d:\attendx\backend\.venv\Scripts\python.exe d:\attendx\backend\init_db.py

# 4. Build frontend
Set-Location d:\attendx\frontend
npm install
npm run build

# 5. Run backend server (serves API + SPA on http://127.0.0.1:8000)
Set-Location d:\attendx\backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### Default First-Run Credentials
- **Admin:** `admin` / `AttendX@Admin2026`
- **Teacher:** `teacher1` / `AttendX@Teacher2026`

> **Important:** Change default passwords immediately in **Teachers** after first sign-in, or configure custom initial credentials in `backend/.env` before running `init_db.py`.

---

## Model Setup & Licensing

See [backend/models/MODEL_LICENSES.md](backend/models/MODEL_LICENSES.md) for full details:
- `face_detection_yunet_2023mar.onnx` — **MIT License** (OpenCV Zoo)
- `face_recognition_sface_2021dec.onnx` — **Apache-2.0 License** (OpenCV Zoo)

---

## Future ₹7,000+ Hardware Upgrade Architecture

ATTENDX abstracts camera input via `CameraProvider` (`backend/app/ai/camera.py`):
- **Phase 1 (Current — ₹0 extra):** Laptop built-in or USB webcam via Browser WebRTC or local OpenCV (`camera_backend=browser_or_opencv`).
- **Phase 2 (₹7,000+ Classroom Edge Node):** Deploy ATTENDX on a wall-mounted **Raspberry Pi 5 (4GB/8GB)** or **Intel N100 Mini-PC** + wide-angle USB/RTSP camera (`camera_backend=rtsp`, `camera_source=rtsp://...`). Teachers access the exact same web dashboard from any tablet or laptop on the school LAN without rewriting application code.

---

## REST API Documentation

Once the backend is running, interactive OpenAPI / Swagger documentation is available locally at:
- **Swagger UI:** `http://127.0.0.1:8000/docs`
- **ReDoc:** `http://127.0.0.1:8000/redoc`

Key endpoint groups:
- `/api/auth/*` — Login, logout (session revocation), current user
- `/api/users/*` — Admin teacher & staff account management
- `/api/students/*` — Student registration, search/filter, profile, QR badge PNG, biometric deletion
- `/api/enrollment/*` — Consent-gated webcam face template enrollment
- `/api/attendance/*` — Sessions, live AI frame recognition, hardware camera capture, manual & QR check-in, teacher finalization, dashboard analytics
- `/api/reports/*` — Daily/weekly/monthly reports, CSV & PDF exports
- `/api/settings/*` — Classroom settings, threshold & retention config, Demo Mode, SQLite backup/restore, audit logs
- `/api/system/*` — Health, ONNX status, USB camera probe & test

---

## Running Tests

```powershell
d:\attendx\backend\.venv\Scripts\pytest.exe d:\attendx\backend\tests\test_attendx.py -v
```

---

ATTENDX © 2026 | Built with passion by **Namith RN**
