"""Attendance reporting (Daily, Weekly, Monthly, Student-wise) with CSV and PDF export."""
from __future__ import annotations

import csv
import io
from datetime import date, timedelta
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.db.database import db_session


def resolve_date_range(
    period: str,
    start_date: str | None,
    end_date: str | None,
) -> tuple[str, str]:
    today = date.today()
    if start_date and end_date:
        return start_date, end_date
    if period == "daily":
        d = start_date or today.isoformat()
        return d, d
    if period == "weekly":
        end_d = date.fromisoformat(end_date) if end_date else today
        start_d = end_d - timedelta(days=6)
        return start_d.isoformat(), end_d.isoformat()
    if period == "monthly":
        end_d = date.fromisoformat(end_date) if end_date else today
        start_d = end_d.replace(day=1)
        return start_d.isoformat(), end_d.isoformat()
    # custom fallback
    return (start_date or (today - timedelta(days=29)).isoformat()), (end_date or today.isoformat())


def generate_report_data(
    *,
    period: str = "daily",
    start_date: str | None = None,
    end_date: str | None = None,
    session_id: int | None = None,
) -> dict[str, Any]:
    s_date, e_date = resolve_date_range(period, start_date, end_date)

    with db_session() as conn:
        classroom = conn.execute("SELECT * FROM classroom_settings WHERE id = 1").fetchone()
        students = conn.execute(
            """
            SELECT
                s.id, s.admission_number, s.full_name, s.class_name, s.division,
                s.is_active, s.consent_authorized,
                CASE WHEN ft.id IS NOT NULL THEN 1 ELSE 0 END AS has_face_template
            FROM students s
            LEFT JOIN face_templates ft ON ft.student_id = s.id
            WHERE s.is_active = 1
            ORDER BY s.full_name ASC
            """
        ).fetchall()

        records = conn.execute(
            """
            SELECT
                ar.*,
                s.admission_number, s.full_name, s.class_name, s.division,
                ases.name AS session_name
            FROM attendance_records ar
            JOIN students s ON s.id = ar.student_id
            JOIN attendance_sessions ases ON ases.id = ar.session_id
            WHERE ar.attendance_date BETWEEN ? AND ?
              AND (? IS NULL OR ar.session_id = ?)
            ORDER BY ar.attendance_date DESC, s.full_name ASC
            """,
            (s_date, e_date, session_id, session_id),
        ).fetchall()

        # Student-wise aggregation
        student_stats: dict[int, dict[str, Any]] = {}
        for st in students:
            student_stats[st["id"]] = {
                "student_id": st["id"],
                "admission_number": st["admission_number"],
                "full_name": st["full_name"],
                "class_name": st["class_name"],
                "division": st["division"],
                "consent_authorized": bool(st["consent_authorized"]),
                "has_face_template": bool(st["has_face_template"]),
                "present": 0,
                "late": 0,
                "absent": 0,
                "excused": 0,
                "total_marked": 0,
                "attendance_percentage": 0.0,
            }

        daily_buckets: dict[str, dict[str, Any]] = {}
        for r in records:
            sid = r["student_id"]
            if sid in student_stats:
                student_stats[sid][r["status"]] += 1
                student_stats[sid]["total_marked"] += 1

            d = r["attendance_date"]
            if d not in daily_buckets:
                daily_buckets[d] = {
                    "date": d,
                    "present": 0,
                    "late": 0,
                    "absent": 0,
                    "excused": 0,
                    "total": 0,
                }
            daily_buckets[d][r["status"]] += 1
            daily_buckets[d]["total"] += 1

        student_rows = list(student_stats.values())
        for row in student_rows:
            denom = row["total_marked"]
            attended = row["present"] + row["late"]
            row["attendance_percentage"] = round((attended / denom) * 100, 1) if denom > 0 else 0.0

        daily_series = sorted(daily_buckets.values(), key=lambda x: x["date"])
        for d_item in daily_series:
            att = d_item["present"] + d_item["late"]
            d_item["percentage"] = round((att / d_item["total"]) * 100, 1) if d_item["total"] > 0 else 0.0

        total_present = sum(r["present"] for r in student_rows)
        total_late = sum(r["late"] for r in student_rows)
        total_absent = sum(r["absent"] for r in student_rows)
        total_excused = sum(r["excused"] for r in student_rows)
        total_all = total_present + total_late + total_absent + total_excused
        overall_pct = round(((total_present + total_late) / total_all) * 100, 1) if total_all > 0 else 0.0

        return {
            "period": period,
            "start_date": s_date,
            "end_date": e_date,
            "session_id": session_id,
            "classroom": dict(classroom) if classroom else {},
            "summary": {
                "active_students": len(student_rows),
                "total_records": total_all,
                "present": total_present,
                "late": total_late,
                "absent": total_absent,
                "excused": total_excused,
                "overall_percentage": overall_pct,
            },
            "student_summary": student_rows,
            "daily_series": daily_series,
            "records": [dict(r) for r in records],
        }


def build_report_csv(report: dict[str, Any]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    classroom = report.get("classroom", {})
    writer.writerow(["ATTENDX - Classroom Attendance Report"])
    writer.writerow([
        "School", classroom.get("school_name", "School"),
        "Classroom", classroom.get("classroom_name", "Classroom"),
        "Period", f"{report['start_date']} to {report['end_date']}",
    ])
    writer.writerow([])
    writer.writerow([
        "Admission No",
        "Student Name",
        "Class",
        "Division",
        "Present",
        "Late",
        "Absent",
        "Excused",
        "Total Sessions",
        "Attendance %",
    ])
    for row in report["student_summary"]:
        writer.writerow([
            row["admission_number"],
            row["full_name"],
            row["class_name"],
            row["division"],
            row["present"],
            row["late"],
            row["absent"],
            row["excused"],
            row["total_marked"],
            f"{row['attendance_percentage']:.1f}%",
        ])

    writer.writerow([])
    writer.writerow(["Detailed Attendance Log"])
    writer.writerow(["Date", "Session", "Admission No", "Student Name", "Status", "Method", "Confidence", "Review Status"])
    for rec in report["records"]:
        conf = f"{round(rec['confidence_score'] * 100, 1)}%" if rec.get("confidence_score") is not None else "-"
        writer.writerow([
            rec["attendance_date"],
            rec["session_name"],
            rec["admission_number"],
            rec["full_name"],
            rec["status"].upper(),
            rec["recognition_method"],
            conf,
            rec["review_status"],
        ])

    return buf.getvalue().encode("utf-8-sig")


def build_report_pdf(report: dict[str, Any]) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
    )
    styles = getSampleStyleSheet()
    elements: list[Any] = []

    classroom = report.get("classroom", {})
    school_name = classroom.get("school_name", "School")
    class_label = classroom.get("classroom_name", "Classroom")

    elements.append(Paragraph(f"<b>ATTENDX — Attendance Report</b>", styles["Title"]))
    elements.append(
        Paragraph(
            f"{school_name} &bull; {class_label} &bull; Period: <b>{report['start_date']}</b> to <b>{report['end_date']}</b>",
            styles["Normal"],
        )
    )
    elements.append(Spacer(1, 6 * mm))

    s = report["summary"]
    kpi_data = [
        ["Active Students", "Present", "Late", "Absent", "Excused", "Overall Attendance %"],
        [
            str(s["active_students"]),
            str(s["present"]),
            str(s["late"]),
            str(s["absent"]),
            str(s["excused"]),
            f"{s['overall_percentage']:.1f}%",
        ],
    ]
    kpi_table = Table(kpi_data, colWidths=[42 * mm] * 6)
    kpi_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111827")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D1D5DB")),
                ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#F9FAFB")),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(kpi_table)
    elements.append(Spacer(1, 6 * mm))

    elements.append(Paragraph("<b>Student-wise Attendance Summary</b>", styles["Heading3"]))
    table_data = [
        ["Adm No", "Student Name", "Class", "Present", "Late", "Absent", "Excused", "Total", "Attendance %"]
    ]
    for row in report["student_summary"]:
        table_data.append(
            [
                row["admission_number"],
                row["full_name"],
                f"{row['class_name']}-{row['division']}",
                str(row["present"]),
                str(row["late"]),
                str(row["absent"]),
                str(row["excused"]),
                str(row["total_marked"]),
                f"{row['attendance_percentage']:.1f}%",
            ]
        )

    student_table = Table(
        table_data,
        colWidths=[34 * mm, 64 * mm, 24 * mm, 22 * mm, 20 * mm, 22 * mm, 22 * mm, 22 * mm, 32 * mm],
        repeatRows=1,
    )
    student_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1F2937")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("ALIGN", (3, 0), (-1, -1), "CENTER"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F3F4F6")]),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#E5E7EB")),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(student_table)
    elements.append(Spacer(1, 8 * mm))
    elements.append(
        Paragraph(
            "<font size='8' color='#6B7280'>ATTENDX © 2026 | Designed &amp; Developed by Namith RN — Local-First Classroom Attendance System</font>",
            styles["Normal"],
        )
    )

    doc.build(elements)
    return buf.getvalue()
