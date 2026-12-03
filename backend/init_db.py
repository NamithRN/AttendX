"""Standalone SQLite initialization script for ATTENDX."""
from __future__ import annotations

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings
from app.db.database import init_db
from app.db.seed import seed_initial_data


def main() -> None:
    cfg = get_settings()
    init_db()
    seed_initial_data()
    print(f"[OK] ATTENDX SQLite database initialized at: {cfg.db_path}")


if __name__ == "__main__":
    main()
