"""Attendance reporting and CSV/PDF export endpoints."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response

from app.core.dependencies import require_teacher_or_admin
from app.services.report_service import build_report_csv, build_report_pdf, generate_report_data

router = APIRouter(prefix="/api/reports", tags=["Reports"])


@router.get("")
def get_reports(
    period: str = Query(default="daily", pattern="^(daily|weekly|monthly|custom)$"),
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    session_id: int | None = Query(default=None),
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> dict[str, Any]:
    return generate_report_data(
        period=period,
        start_date=start_date,
        end_date=end_date,
        session_id=session_id,
    )


@router.get("/export/csv")
def export_csv(
    period: str = Query(default="daily", pattern="^(daily|weekly|monthly|custom)$"),
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    session_id: int | None = Query(default=None),
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> Response:
    report = generate_report_data(
        period=period,
        start_date=start_date,
        end_date=end_date,
        session_id=session_id,
    )
    csv_bytes = build_report_csv(report)
    filename = f"attendx_report_{report['start_date']}_to_{report['end_date']}.csv"
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/export/pdf")
def export_pdf(
    period: str = Query(default="daily", pattern="^(daily|weekly|monthly|custom)$"),
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    session_id: int | None = Query(default=None),
    staff: dict[str, Any] = Depends(require_teacher_or_admin),
) -> Response:
    report = generate_report_data(
        period=period,
        start_date=start_date,
        end_date=end_date,
        session_id=session_id,
    )
    pdf_bytes = build_report_pdf(report)
    filename = f"attendx_report_{report['start_date']}_to_{report['end_date']}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
