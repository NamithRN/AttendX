"""ATTENDX FastAPI Application Entrypoint."""
from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.ai.camera import camera_manager
from app.ai.face_engine import face_engine
from app.core.config import get_settings
from app.db.database import init_db
from app.db.seed import seed_initial_data
from app.routers import attendance, auth, enrollment, reports, settings as settings_router, students, system, users


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    seed_initial_data()
    face_engine.load_models()
    yield
    camera_manager.release()


def create_app() -> FastAPI:
    cfg = get_settings()
    app = FastAPI(
        title="ATTENDX — Intelligent Classroom Attendance System",
        description=(
            "Local-first AI-assisted face-recognition and QR/manual classroom attendance API. "
            "Designed & Developed by Namith RN."
        ),
        version=cfg.APP_VERSION,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(system.router)
    app.include_router(auth.router)
    app.include_router(users.router)
    app.include_router(students.router)
    app.include_router(enrollment.router)
    app.include_router(attendance.router)
    app.include_router(reports.router)
    app.include_router(settings_router.router)

    # Serve built frontend automatically when running in production/single-server mode
    frontend_dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
    if frontend_dist.exists():
        assets_dir = frontend_dist / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="spa_assets")

        index_html = frontend_dist / "index.html"

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="API route not found")
            candidate = (frontend_dist / full_path).resolve()
            if full_path and candidate.is_file() and candidate.is_relative_to(frontend_dist.resolve()):
                return FileResponse(str(candidate))
            return FileResponse(str(index_html))

    return app


app = create_app()
