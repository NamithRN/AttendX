"""End-to-end backend test suite for ATTENDX."""
from __future__ import annotations

import os
import sys
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    db_file = tmp_path / "test_attendx.db"
    backup_dir = tmp_path / "backups"
    monkeypatch.setenv("DATABASE_PATH", str(db_file))
    monkeypatch.setenv("BACKUP_DIR", str(backup_dir))
    monkeypatch.setenv("SEED_DEFAULT_ADMIN", "true")
    monkeypatch.setenv("SEED_DEMO_DATA", "false")
    monkeypatch.setenv("JWT_SECRET_KEY", "test-jwt-secret-key-at-least-32-chars")
    monkeypatch.setenv("BIOMETRIC_ENCRYPTION_KEY", "test-biometric-passphrase-for-fernet")

    from app.core.config import get_settings
    get_settings.cache_clear()

    from app.main import create_app
    app = create_app()
    with TestClient(app) as tc:
        yield tc


def _login(client: TestClient, username: str, password: str) -> str:
    resp = client.post("/api/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def test_health_and_onnx_models_loaded(client: TestClient) -> None:
    resp = client.get("/api/system/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["offline_capable"] is True
    assert data["ai_ready"] is True


def test_auth_rbac_and_teacher_management(client: TestClient) -> None:
    admin_token = _login(client, "admin", "AttendX@Admin2026")
    teacher_token = _login(client, "teacher1", "AttendX@Teacher2026")

    # Teacher cannot list/create users
    r_forbidden = client.get("/api/users", headers={"Authorization": f"Bearer {teacher_token}"})
    assert r_forbidden.status_code == 403

    # Admin creates new teacher
    r_create = client.post(
        "/api/users",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "username": "teacher2",
            "full_name": "Arjun Mehta",
            "email": "arjun@attendx.local",
            "password": "StrongPassword123",
            "role": "teacher",
        },
    )
    assert r_create.status_code == 200
    created_id = r_create.json()["user"]["id"]

    # New teacher can log in
    new_teacher_token = _login(client, "teacher2", "StrongPassword123")
    assert new_teacher_token

    # Logout revokes session
    r_logout = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {new_teacher_token}"})
    assert r_logout.status_code == 200
    r_after = client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_teacher_token}"})
    assert r_after.status_code == 401

    # Admin deactivates teacher2
    r_deact = client.patch(
        f"/api/users/{created_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"is_active": False},
    )
    assert r_deact.status_code == 200
    assert r_deact.json()["user"]["is_active"] is False


def test_biometric_encryption_and_consent_gate(client: TestClient) -> None:
    from app.core.security import decrypt_embedding, encrypt_embedding

    vec = np.random.randn(128).astype(np.float32)
    vec /= np.linalg.norm(vec)
    blob = encrypt_embedding(vec)
    assert isinstance(blob, bytes)
    assert vec.tobytes() not in blob  # Encrypted, not plaintext
    decoded = decrypt_embedding(blob)
    assert np.allclose(vec, decoded, atol=1e-6)

    teacher_token = _login(client, "teacher1", "AttendX@Teacher2026")
    headers = {"Authorization": f"Bearer {teacher_token}"}

    # Create student WITHOUT consent
    r_stu = client.post(
        "/api/students",
        headers=headers,
        json={
            "admission_number": "ADM-TEST-101",
            "full_name": "Kiran Rao",
            "class_name": "10",
            "division": "A",
            "consent_authorized": False,
        },
    )
    assert r_stu.status_code == 200
    stu = r_stu.json()["student"]
    assert "encrypted_embedding" not in stu

    # Enrollment MUST be blocked without authorization & parental consent
    dummy_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
    r_block = client.post(
        f"/api/enrollment/students/{stu['id']}/face-template",
        headers=headers,
        files={"frames": ("frame.png", dummy_png, "image/png")},
    )
    assert r_block.status_code == 403


def test_attendance_manual_qr_duplicate_prevention_and_reports(client: TestClient) -> None:
    admin_token = _login(client, "admin", "AttendX@Admin2026")
    teacher_token = _login(client, "teacher1", "AttendX@Teacher2026")
    t_headers = {"Authorization": f"Bearer {teacher_token}"}
    a_headers = {"Authorization": f"Bearer {admin_token}"}

    # Create two students
    s1 = client.post(
        "/api/students",
        headers=t_headers,
        json={"admission_number": "ADM-901", "full_name": "Student One", "class_name": "10", "division": "A"},
    ).json()["student"]
    s2 = client.post(
        "/api/students",
        headers=t_headers,
        json={"admission_number": "ADM-902", "full_name": "Student Two", "class_name": "10", "division": "A"},
    ).json()["student"]

    sessions = client.get("/api/attendance/sessions", headers=t_headers).json()["sessions"]
    sess_id = sessions[0]["id"]

    # QR attendance for s1
    r_qr1 = client.post(
        "/api/attendance/qr",
        headers=t_headers,
        json={"qr_token": s1["qr_token"], "session_id": sess_id},
    )
    assert r_qr1.status_code == 200
    assert r_qr1.json()["already_marked"] is False

    # Duplicate QR attendance prevented
    r_qr2 = client.post(
        "/api/attendance/qr",
        headers=t_headers,
        json={"qr_token": s1["qr_token"], "session_id": sess_id},
    )
    assert r_qr2.status_code == 200
    assert r_qr2.json()["already_marked"] is True

    # Manual attendance for s2
    r_man = client.post(
        "/api/attendance/manual",
        headers=t_headers,
        json={"student_id": s2["id"], "session_id": sess_id, "status": "late", "notes": "Bus delay"},
    )
    assert r_man.status_code == 200
    assert r_man.json()["record"]["status"] == "late"

    # CSV and PDF report exports
    r_csv = client.get("/api/reports/export/csv?period=daily", headers=t_headers)
    assert r_csv.status_code == 200
    assert "Student One" in r_csv.text

    r_pdf = client.get("/api/reports/export/pdf?period=daily", headers=t_headers)
    assert r_pdf.status_code == 200
    assert r_pdf.content.startswith(b"%PDF")

    # Demo mode toggle & database backup
    r_demo = client.post("/api/settings/demo-mode", headers=a_headers, json={"enabled": True})
    assert r_demo.status_code == 200
    assert r_demo.json()["students_created"] == 12

    r_backup = client.post("/api/settings/backup/download", headers=a_headers)
    assert r_backup.status_code == 200
    assert len(r_backup.content) > 4096

    # Disable demo mode cleans up synthetic records
    r_demo_off = client.post("/api/settings/demo-mode", headers=a_headers, json={"enabled": False})
    assert r_demo_off.status_code == 200
    assert r_demo_off.json()["students_removed"] == 12


def test_spa_static_and_openapi_docs(client: TestClient) -> None:
    r_docs = client.get("/docs")
    assert r_docs.status_code == 200
    r_root = client.get("/")
    assert r_root.status_code == 200
    assert "ATTENDX" in r_root.text
    r_nested = client.get("/students")
    assert r_nested.status_code == 200
    assert "ATTENDX" in r_nested.text

