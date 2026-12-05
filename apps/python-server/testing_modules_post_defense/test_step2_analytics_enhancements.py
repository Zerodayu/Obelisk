from __future__ import annotations

from pathlib import Path
from typing import Any
from unittest.mock import patch

import openpyxl
import pytest
from fastapi.testclient import TestClient

import app.analytics.cqi_narrative as narrative_mod
from app.core.config import settings
from app.etl import etl_const
from app.etl.abstracts import run_auto_pipeline
from app.etl.extract.extractor import ExcelExtractor, extract_workbook_with_setup_mappings
from app.etl.load.loader import DummyLoader
from app.etl.transform.transformer import SimpleTransformer
from app.main import app
from app.utils.types import JobStatus


def _build_student_attainment(
    student_id: str,
    student_name: str,
    clo_code: str,
    composite_pct: float,
    met_threshold: bool,
) -> dict[str, Any]:
    return {
        "student_id": student_id,
        "student_name": student_name,
        "clo_code": clo_code,
        "tla_pct": None,
        "at_pct": None,
        "exam_pct": None,
        "output_pct": None,
        "direct_clo_attainment_pct": round(composite_pct / 100.0, 4),
        "indirect_clo_attainment_pct": composite_pct,
        "composite_clo_attainment_pct": composite_pct,
        "met_threshold": met_threshold,
        "clo_level": "Proficient" if met_threshold else "Basic",
        "formula_version": "70_30_v1",
        "is_record_complete": True,
        "section_completeness_pct": 1.0,
        "rule1_met": True,
        "excluded_reason": None,
    }


def _build_submission(
    *,
    department: str,
    program: str,
    avp_group: str,
    course_code: str,
    course_title: str,
    section: str,
    instructor_name: str,
    clo_pass_counts: dict[str, tuple[int, int]],
    clo_plo_mapping: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    attainments: list[dict[str, Any]] = []
    max_students = max((total for _, total in clo_pass_counts.values()), default=0)

    for clo_code, (passing, total) in clo_pass_counts.items():
        for idx in range(total):
            sid = f"{section}-S{idx + 1:03d}"
            sname = f"Student {idx + 1}"
            is_passing = idx < passing
            score = 80.0 if is_passing else 62.0
            attainments.append(
                _build_student_attainment(
                    student_id=sid,
                    student_name=sname,
                    clo_code=clo_code,
                    composite_pct=score,
                    met_threshold=is_passing,
                )
            )

    return {
        "department": department,
        "program": program,
        "avp_group": avp_group,
        "course_code": course_code,
        "section": section,
        "header": {
            "course_code": course_code,
            "course_title": course_title,
            "course_type": "LECTURE",
            "section": section,
            "semester_year": "1st Sem, AY 2026-2027",
            "instructor_name": instructor_name,
            "no_of_students": max_students,
            "threshold": 0.70,
            "grading_system": None,
            "workbook_configured_weights_unused": None,
        },
        "attainments": attainments,
        "clo_plo_mapping": clo_plo_mapping or [],
    }


def _create_identity_variation_workbook(dest: Path) -> Path:
    """Create a valid AUN-OBE workbook with a student_id match & name variation."""
    wb = openpyxl.Workbook()

    ws_d = wb.active
    ws_d.title = etl_const.SheetNames.DIRECT_CLO
    ws_d[etl_const.TemplateValidation.DIRECT_CLO_MARKER_CELL] = (
        etl_const.TemplateValidation.DIRECT_CLO_MARKER_VALUE
    )
    ws_d.cell(row=4, column=1, value="Student ID")
    ws_d.cell(row=4, column=2, value="Student Name")
    ws_d.cell(row=3, column=3, value="CLO1")
    ws_d.cell(row=4, column=3, value="Prelim Score")
    ws_d.cell(row=4, column=4, value="Prelim Max")
    ws_d.cell(row=4, column=5, value="Midterm Score")
    ws_d.cell(row=4, column=6, value="Midterm Max")
    ws_d.cell(row=4, column=7, value="Final Score")
    ws_d.cell(row=4, column=8, value="Final Max")
    ws_d.cell(row=4, column=9, value="CLO1 Attainment %")

    ws_i = wb.create_sheet(etl_const.SheetNames.INDIRECT_CLO)
    ws_i[etl_const.TemplateValidation.INDIRECT_CLO_MARKER_CELL] = (
        etl_const.TemplateValidation.INDIRECT_CLO_MARKER_VALUE
    )
    ws_i.cell(row=4, column=1, value="Student ID")
    ws_i.cell(row=4, column=2, value="Student Name")
    ws_i.cell(row=4, column=3, value="CLO1 Rating (1-5)")
    ws_i.cell(row=4, column=4, value="CLO1 Attainment %")

    # Student 1: same student_id, middle initial variation -> SHOULD emit identity warning
    # Student 2: same student_id, case & whitespace variation only -> should NOT emit warning
    direct_rows = [
        ("2026-0101", "John Vianne V."),
        ("2026-0102", "  Maria Clara  "),
    ]
    indirect_rows = [
        ("2026-0101", "john vianne"),
        ("2026-0102", "maria clara"),
    ]

    for idx, (sid, sname) in enumerate(direct_rows):
        row = 5 + idx
        ws_d.cell(row=row, column=1, value=sid)
        ws_d.cell(row=row, column=2, value=sname)
        ws_d.cell(row=row, column=3, value=20.0)
        ws_d.cell(row=row, column=4, value=25.0)
        ws_d.cell(row=row, column=5, value=40.0)
        ws_d.cell(row=row, column=6, value=50.0)
        ws_d.cell(row=row, column=7, value=20.0)
        ws_d.cell(row=row, column=8, value=25.0)
        ws_d.cell(row=row, column=9, value=80.0)

    for idx, (sid, sname) in enumerate(indirect_rows):
        row = 5 + idx
        ws_i.cell(row=row, column=1, value=sid)
        ws_i.cell(row=row, column=2, value=sname)
        ws_i.cell(row=row, column=3, value=4.0)
        ws_i.cell(row=row, column=4, value=80.0)

    ws_s = wb.create_sheet(etl_const.SheetNames.SETUP)
    ws_s["A1"] = "SETUP — COURSE, CLO, AND ASSESSMENT MASTER DATA"
    ws_s["A3"] = "Course Title:"
    ws_s["B3"] = "Data Structures and Algorithms"
    ws_s["C3"] = "Course Code:"
    ws_s["D3"] = "IT 202"
    ws_s["A4"] = "Section:"
    ws_s["B4"] = "BSIT - 2A"
    ws_s["C4"] = "Term / AY:"
    ws_s["D4"] = "1st Sem, AY 2026-2027"
    ws_s["A5"] = "Faculty Name:"
    ws_s["B5"] = "Prof. Alan Turing"
    ws_s["C5"] = "Program:"
    ws_s["D5"] = "BSIT"
    ws_s["A7"] = "CLO MASTER LIST"
    ws_s["A8"] = "CLO Code"
    ws_s["B8"] = "CLO Statement"
    ws_s["C8"] = "Bloom's Level"
    ws_s["D8"] = "Mapped PLO(s)"
    ws_s["E8"] = "Target Attainment %"
    ws_s["A9"] = "CLO1"
    ws_s["B9"] = "Apply linear and non-linear structures"
    ws_s["C9"] = "Apply"
    ws_s["D9"] = "PLO1"
    ws_s["E9"] = 70

    wb.save(dest)
    return dest


def test_clo_attainment_rate_pct_exact_formula():
    """
    Verifies Dr. Murcia's exact formula:
    CLO Attainment Rate (%) = (1 / k) * sum_{i=1..k} ((students_attaining_clo_i / total_assessed_students_i) * 100)
    With 4 CLOs having 8/10 (80%), 7/10 (70%), 9/10 (90%), 6/10 (60%) -> 75.0%.
    """
    payload = {
        "period": {"type": "semester", "label": "1st Sem, AY 2026-2027"},
        "submissions": [
            _build_submission(
                department="CITE",
                program="BSIT",
                avp_group="AVP-Tech",
                course_code="IT 101",
                course_title="Introduction to Computing",
                section="BSIT - 1A",
                instructor_name="Prof. Juan Dela Cruz",
                clo_pass_counts={
                    "CLO1": (8, 10),
                    "CLO2": (7, 10),
                    "CLO3": (9, 10),
                    "CLO4": (6, 10),
                },
            )
        ],
    }

    with patch("app.main.start_worker"):
        client = TestClient(app)
        resp = client.post("/analytics/summary", json=payload)

    assert resp.status_code == 200, resp.text
    data = resp.json()

    assert data["clo_attainment_rate_pct"] == 75.0
    assert data["program_summary"]["BSIT"]["clo_attainment_rate_pct"] == 75.0
    assert data["by_course"]["IT 101"]["clo_attainment_rate_pct"] == 75.0
    assert data["by_instructor"]["Prof. Juan Dela Cruz"]["clo_attainment_rate_pct"] == 75.0

    # Per-CLO rate checks inside the rollup
    clos = data["by_course"]["IT 101"]["clos"]
    assert clos["CLO1"]["clo_attainment_rate_pct"] == 80.0
    assert clos["CLO2"]["clo_attainment_rate_pct"] == 70.0
    assert clos["CLO3"]["clo_attainment_rate_pct"] == 90.0
    assert clos["CLO4"]["clo_attainment_rate_pct"] == 60.0


@pytest.mark.anyio
async def test_identity_warnings_and_enriched_setup_summary(tmp_path: Path):
    """
    Verifies:
    - student_id remains authoritative (2 students -> 2 CLO1 records, no rejection or duplication)
    - identity_warnings emitted on 'John Vianne V.' vs 'john vianne'
    - no false warning on whitespace/case-only match ('  Maria Clara  ' vs 'maria clara')
    - SetupAutomationSummary includes detected_course_title & detected_instructor_name
    - Both POST /etl/auto-preview and POST /upload/auto -> GET /jobs/{job_id} expose identity_warnings
    - Legacy ExcelExtractor.extract() remains backward-compatible without identity_warnings
    """
    wb_path = _create_identity_variation_workbook(tmp_path / "identity_variation.xlsx")

    # Legacy extract() untouched
    legacy_res = await ExcelExtractor().extract(wb_path)
    assert legacy_res.identity_warnings is None
    assert len(legacy_res.records) == 2

    # Additive extract_with_setup_mappings()
    auto_res = await extract_workbook_with_setup_mappings(wb_path)
    assert len(auto_res.records) == 2  # No duplication or rejection
    assert auto_res.setup_automation_summary is not None
    assert auto_res.setup_automation_summary.model_dump() == {
        "detected_course_code": "IT 202",
        "detected_course_title": "Data Structures and Algorithms",
        "detected_section": "BSIT - 2A",
        "detected_program": "BSIT",
        "detected_instructor_name": "Prof. Alan Turing",
        "clo_count": 1,
        "auto_mapped_plo_pairs_count": 1,
    }

    assert auto_res.identity_warnings is not None
    assert len(auto_res.identity_warnings) == 1
    warn = auto_res.identity_warnings[0].model_dump()
    assert warn["student_id"] == "2026-0101"
    assert warn["direct_name"] == "John Vianne V."
    assert warn["indirect_name"] == "john vianne"
    assert warn["warning_type"] == "name_variation"

    # Both matched students still receive their indirect ratings
    by_id = {r.student_id: r for r in auto_res.records}
    assert by_id["2026-0101"].indirect_rating == 4.0
    assert by_id["2026-0102"].indirect_rating == 4.0

    # POST /etl/auto-preview & POST /upload/auto -> GET /jobs/{job_id}
    jobs_store: dict[str, dict[str, Any]] = {}

    async def fake_enqueue(job_type: str = "etl", payload: dict[str, Any] | None = None) -> str:
        jid = "step2-auto-job"
        jobs_store[jid] = {
            "job_id": jid,
            "type": job_type,
            "status": JobStatus.QUEUED.value,
            "payload": payload,
            "error": None,
            "result": None,
        }
        return jid

    async def fake_get_job(job_id: str) -> dict[str, Any] | None:
        return jobs_store.get(job_id)

    with (
        patch("app.main.start_worker"),
        patch.object(settings, "UPLOAD_FOLDER", str(tmp_path)),
        patch.object(settings, "WEBAPP_SHARED_SECRET", None),
        patch("app.api.routes.upload.enqueue", side_effect=fake_enqueue),
        patch("app.api.routes.jobs.job_queue.get_job", side_effect=fake_get_job),
    ):
        client = TestClient(app)

        with open(wb_path, "rb") as f:
            preview_resp = client.post(
                "/etl/auto-preview",
                files={"file": ("id_var.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            )
        assert preview_resp.status_code == 200, preview_resp.text
        preview = preview_resp.json()
        assert preview["received_records"] == 2
        assert preview["setup_automation_summary"]["detected_course_title"] == "Data Structures and Algorithms"
        assert preview["setup_automation_summary"]["detected_instructor_name"] == "Prof. Alan Turing"
        assert len(preview["identity_warnings"]) == 1
        assert preview["identity_warnings"][0]["student_id"] == "2026-0101"

        with open(wb_path, "rb") as f:
            upload_resp = client.post(
                "/upload/auto",
                files={"file": ("id_var.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            )
        assert upload_resp.status_code == 202
        jid = upload_resp.json()["job_id"]

        auto_result = await run_auto_pipeline(
            ExcelExtractor(),
            SimpleTransformer(),
            DummyLoader(),
            jobs_store[jid]["payload"],
        )
        jobs_store[jid]["status"] = JobStatus.COMPLETED.value
        jobs_store[jid]["result"] = auto_result

        job_resp = client.get(f"/jobs/{jid}")
        assert job_resp.status_code == 200
        loaded = job_resp.json()["result"]["loaded"]
        assert len(loaded["identity_warnings"]) == 1
        assert loaded["identity_warnings"][0]["direct_name"] == "John Vianne V."
        assert loaded["identity_warnings"][0]["indirect_name"] == "john vianne"


def test_summary_by_course_by_instructor_and_scope_filters():
    """
    Verifies by_course (consolidating sections/teachers), by_instructor (per-teacher
    CLO attainment, clo_attainment_rate_pct, and at-risk counts), and optional filtering
    on POST /analytics/summary.
    """
    payload = {
        "period": {"type": "semester", "label": "1st Sem, AY 2026-2027"},
        "submissions": [
            _build_submission(
                department="CITE",
                program="BSIT",
                avp_group="AVP-Tech",
                course_code="IT 101",
                course_title="Intro to Computing",
                section="BSIT - 1A",
                instructor_name="Prof. Alpha",
                clo_pass_counts={"CLO1": (4, 5), "CLO2": (5, 5)},  # 1 at-risk
            ),
            _build_submission(
                department="CITE",
                program="BSIT",
                avp_group="AVP-Tech",
                course_code="IT 101",
                course_title="Intro to Computing",
                section="BSIT - 1B",
                instructor_name="Prof. Beta",
                clo_pass_counts={"CLO1": (4, 5), "CLO2": (2, 5)},  # 4 at-risk records (3 unique students)
            ),
            _build_submission(
                department="CBA",
                program="BSBA",
                avp_group="AVP-Biz",
                course_code="BA 101",
                course_title="Principles of Management",
                section="BSBA - 1A",
                instructor_name="Prof. Alpha",
                clo_pass_counts={"CLO1": (3, 5)},  # 2 at-risk
            ),
        ],
    }

    with patch("app.main.start_worker"):
        client = TestClient(app)

        # 1. Unfiltered rollups
        resp = client.post("/analytics/summary", json=payload)
        assert resp.status_code == 200, resp.text
        data = resp.json()

        assert "by_course" in data
        assert "by_instructor" in data

        # IT 101 consolidates Section 1A (Prof. Alpha) & Section 1B (Prof. Beta):
        # CLO1: (4+4)/(5+5) = 8/10 = 80%; CLO2: (5+2)/(5+5) = 7/10 = 70% -> rate = 75.0%
        it101 = data["by_course"]["IT 101"]
        assert it101["course_title"] == "Intro to Computing"
        assert it101["section_count"] == 2
        assert it101["sections"] == ["BSIT - 1A", "BSIT - 1B"]
        assert it101["instructors"] == ["Prof. Alpha", "Prof. Beta"]
        assert it101["clo_attainment_rate_pct"] == 75.0
        assert it101["at_risk_records_count"] == 5

        # Prof. Alpha teaches IT 101 (1A: CLO1 4/5=80%, CLO2 5/5=100%) and BA 101 (1A: CLO1 3/5=60%)
        # Rate = (80 + 100 + 60) / 3 = 80.0%
        alpha = data["by_instructor"]["Prof. Alpha"]
        assert alpha["courses"] == ["BA 101", "IT 101"]
        assert alpha["course_count"] == 2
        assert alpha["section_count"] == 2
        assert alpha["clo_attainment_rate_pct"] == 80.0
        assert alpha["at_risk_records_count"] == 3  # 1 in IT 101 + 2 in BA 101
        assert alpha["at_risk_students_count"] == 3
        assert "CLO1" in alpha["clos"] and "CLO2" in alpha["clos"]

        # 2. Filtered by course_code="IT 101"
        filtered_course = client.post(
            "/analytics/summary",
            json={**payload, "course_code": "it 101"},
        )
        assert filtered_course.status_code == 200
        fc_data = filtered_course.json()
        assert list(fc_data["by_course"].keys()) == ["IT 101"]
        assert fc_data["clo_attainment_rate_pct"] == 75.0
        assert fc_data["filters"] == {"course_code": "it 101"}

        # 3. Filtered by program_code + instructor_name
        filtered_combo = client.post(
            "/analytics/summary",
            json={**payload, "program_code": "BSIT", "instructor_name": "Prof. Alpha"},
        )
        assert filtered_combo.status_code == 200
        combo_data = filtered_combo.json()
        assert list(combo_data["by_course"].keys()) == ["IT 101"]
        assert list(combo_data["by_instructor"].keys()) == ["Prof. Alpha"]
        # IT 101 1A only: CLO1 4/5=80%, CLO2 5/5=100% -> 90.0%
        assert combo_data["clo_attainment_rate_pct"] == 90.0


def test_cqi_narrative_scope_filters_and_strict_schema():
    """
    Verifies optional program_code, course_code, and instructor_name filters on
    POST /analytics/cqi-narrative while preserving extra='forbid', personal-name
    privacy protection, and scoped fact flattening.
    """
    with patch("app.main.start_worker"):
        client = TestClient(app)

        # extra="forbid" must still reject unknown fields & student identifiers with 422
        bad_resp = client.post(
            "/analytics/cqi-narrative",
            json={"course_code": "IT 101", "unexpected_extra": "nope"},
        )
        assert bad_resp.status_code == 422

        student_resp = client.post(
            "/analytics/cqi-narrative",
            json={"course_code": "IT 101", "student_id": "2026-001"},
        )
        assert student_resp.status_code == 422

        scoped_payload = {
            "program_code": "BSIT",
            "course_code": "IT 101",
            "instructor_name": "Prof. Juan Dela Cruz",
            "program_term": {
                "program_code": "BSIT",
                "program_name": "BS Information Technology",
                "term_label": "1st Sem, AY 2026-2027",
                "academic_year": "2026-2027",
            },
            "counts": {"enrolled_count": 30, "assessed_count": 30},
            "outcomes": [
                {
                    "outcome_type": "CLO",
                    "program_code": "BSIT",
                    "course_code": "IT 101",
                    "instructor_name": "Prof. Juan Dela Cruz",
                    "outcome_code": "CLO1",
                    "target_pct": 70.0,
                    "direct_pct": 62.0,
                    "indirect_pct": 70.0,
                    "composite_pct": 64.4,
                    "is_complete": True,
                    "status": "NOT MET",
                },
                {
                    "outcome_type": "CLO",
                    "program_code": "BSIT",
                    "course_code": "IT 102",
                    "instructor_name": "Prof. Other Teacher",
                    "outcome_code": "CLO1",
                    "target_pct": 70.0,
                    "direct_pct": 85.0,
                    "indirect_pct": 90.0,
                    "composite_pct": 86.5,
                    "is_complete": True,
                    "status": "MET",
                },
            ],
            "cqi_entries": [
                {
                    "program_code": "BSIT",
                    "course_code": "IT 101",
                    "instructor_name": "Prof. Juan Dela Cruz",
                    "outcome_code": "CLO1",
                    "status": "NOT MET",
                    "loop_status": "OPEN_REASSESS",
                    "intervention": "Provide guided laboratory debugging exercises.",
                    "named_owner": "Faculty",
                    "root_cause_category": "3-Assessment Design",
                },
                {
                    "program_code": "BSIT",
                    "course_code": "IT 102",
                    "instructor_name": "Prof. Other Teacher",
                    "outcome_code": "CLO1",
                    "status": "MET",
                    "loop_status": "CLOSED",
                },
            ],
        }

        with patch.object(narrative_mod, "IS_DEBUG_MODE", True):
            resp = client.post("/analytics/cqi-narrative", json=scoped_payload)

        assert resp.status_code == 200, resp.text
        data = resp.json()
        assert data["status"] == "ok"

        fact_ids = [f["fact_id"] for f in data["facts_used"]]
        assert "fact_scope_program_code" in fact_ids
        assert "fact_scope_course_code" in fact_ids
        assert "fact_scope_instructor" in fact_ids
        assert any("IT_101_CLO1" in fid for fid in fact_ids)
        assert not any("IT_102" in fid for fid in fact_ids)

        # Ensure personal instructor name is NEVER leaked into facts or prompt
        serialized_facts = str(data["facts_used"])
        assert "Juan Dela Cruz" not in serialized_facts
        assert "Juan Dela Cruz" not in (data["prompt_used"] or "")


def test_clo_attainment_rate_respects_f01_target_pct():
    """
    When a CLO specifies a custom F01 targetAttainmentPct (e.g. 85.0),
    clo_attainment_rate_pct must compare composite scores against that CLO target
    rather than the default 70.0 floor.
    """
    sub = _build_submission(
        department="CITE",
        program="BSIT",
        avp_group="CITE",
        course_code="IT 202",
        course_title="Data Structures",
        section="BSIT - 2A",
        instructor_name="Prof. Alan Turing",
        clo_pass_counts={"CLO1": (2, 2)},  # Both score 80.0
        clo_plo_mapping=[
            {"clo_code": "CLO1", "plo_code": "PLO1", "correlation_strength": 1.0}
        ],
    )
    sub["clo_targets"] = {"CLO1": 85.0}

    with patch("app.main.start_worker"):
        resp = TestClient(app).post(
            "/analytics/summary",
            json={
                "period": {"type": "semester", "label": "1st Sem, AY 2026-2027"},
                "submissions": [sub],
            },
        )
    assert resp.status_code == 200, resp.text
    prog = resp.json()["program_summary"]["BSIT"]
    assert prog["clo_attainment_rate_pct"] == 0.0
    assert prog["clos"]["CLO1"]["attaining_students_count"] == 0
    assert prog["clos"]["CLO1"]["assessed_students_count"] == 2
