from __future__ import annotations

import json
from pathlib import Path
from typing import Any
from unittest.mock import patch

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.etl import etl_const
from app.etl.abstracts import run_auto_pipeline, run_full_pipeline
from app.etl.extract.extractor import ExcelExtractor, extract_workbook_with_setup_mappings
from app.etl.load.loader import DummyLoader
from app.etl.transform.transformer import SimpleTransformer
from app.main import app
from app.utils.types import JobStatus

REPO_PYTHON_ROOT = Path(__file__).resolve().parents[1]
MIXED_TEMPLATE_PATH = (
    REPO_PYTHON_ROOT
    / "classrecord_templates"
    / "JMCFI_Class_Record_Template_AUN-OBE(mixed).xlsx"
)


def _create_fallback_workbook(dest: Path, include_setup: bool, include_clo_table: bool) -> Path:
    """Create a valid minimal AUN-OBE workbook with optional SETUP sheet / mappings."""
    wb = openpyxl.Workbook()

    ws_d = wb.active
    ws_d.title = etl_const.SheetNames.DIRECT_CLO
    ws_d[etl_const.TemplateValidation.DIRECT_CLO_MARKER_CELL] = (
        etl_const.TemplateValidation.DIRECT_CLO_MARKER_VALUE
    )
    ws_d.cell(row=4, column=1, value="Student ID")
    ws_d.cell(row=4, column=2, value="Student Name")

    clos = ["CLO1", "CLO2"]
    for idx, clo in enumerate(clos):
        col = etl_const.DirectCloSheet.FIRST_BLOCK_START_COL + idx * etl_const.DirectCloSheet.BLOCK_WIDTH
        ws_d.cell(row=3, column=col, value=clo)
        ws_d.cell(row=4, column=col + 0, value="Prelim Score")
        ws_d.cell(row=4, column=col + 1, value="Prelim Max")
        ws_d.cell(row=4, column=col + 2, value="Midterm Score")
        ws_d.cell(row=4, column=col + 3, value="Midterm Max")
        ws_d.cell(row=4, column=col + 4, value="Final Score")
        ws_d.cell(row=4, column=col + 5, value="Final Max")
        ws_d.cell(row=4, column=col + 6, value=f"{clo} Attainment %")

    ws_i = wb.create_sheet(etl_const.SheetNames.INDIRECT_CLO)
    ws_i[etl_const.TemplateValidation.INDIRECT_CLO_MARKER_CELL] = (
        etl_const.TemplateValidation.INDIRECT_CLO_MARKER_VALUE
    )
    ws_i.cell(row=4, column=1, value="Student ID")
    ws_i.cell(row=4, column=2, value="Student Name")
    for idx, clo in enumerate(clos):
        col = etl_const.IndirectCloSheet.FIRST_BLOCK_START_COL + idx * etl_const.IndirectCloSheet.BLOCK_WIDTH
        ws_i.cell(row=4, column=col, value=f"{clo} Rating (1-5)")
        ws_i.cell(row=4, column=col + 1, value=f"{clo} Attainment %")

    students = [("2026-0001", "Dela Cruz, Juan"), ("2026-0002", "Reyes, Maria")]
    for s_idx, (sid, sname) in enumerate(students):
        row = 5 + s_idx
        ws_d.cell(row=row, column=1, value=sid)
        ws_d.cell(row=row, column=2, value=sname)
        ws_i.cell(row=row, column=1, value=sid)
        ws_i.cell(row=row, column=2, value=sname)

        for idx in range(len(clos)):
            d_col = etl_const.DirectCloSheet.FIRST_BLOCK_START_COL + idx * etl_const.DirectCloSheet.BLOCK_WIDTH
            ws_d.cell(row=row, column=d_col + 0, value=20.0)
            ws_d.cell(row=row, column=d_col + 1, value=25.0)
            ws_d.cell(row=row, column=d_col + 2, value=40.0)
            ws_d.cell(row=row, column=d_col + 3, value=50.0)
            ws_d.cell(row=row, column=d_col + 4, value=20.0)
            ws_d.cell(row=row, column=d_col + 5, value=25.0)
            ws_d.cell(row=row, column=d_col + 6, value=80.0)

            i_col = etl_const.IndirectCloSheet.FIRST_BLOCK_START_COL + idx * etl_const.IndirectCloSheet.BLOCK_WIDTH
            ws_i.cell(row=row, column=i_col, value=4.0)
            ws_i.cell(row=row, column=i_col + 1, value=80.0)

    if include_setup:
        ws_s = wb.create_sheet(etl_const.SheetNames.SETUP)
        ws_s["A1"] = "SETUP — COURSE, CLO, AND ASSESSMENT MASTER DATA"
        ws_s["A3"] = "Course Title:"
        ws_s["B3"] = "Software Engineering"
        ws_s["C3"] = "Course Code:"
        ws_s["D3"] = "CS 301"
        ws_s["A4"] = "Section:"
        ws_s["B4"] = "BSCS - 3A"
        ws_s["C4"] = "Term / AY:"
        ws_s["D4"] = "1st Sem, AY 2026-2027"
        ws_s["A5"] = "Faculty Name:"
        ws_s["B5"] = "Prof. Ada Lovelace"
        ws_s["C5"] = "Program:"
        ws_s["D5"] = "BSCS"

        if include_clo_table:
            ws_s["A7"] = "CLO MASTER LIST"
            ws_s["A8"] = "CLO Code"
            ws_s["B8"] = "CLO Statement"
            ws_s["C8"] = "Bloom's Level"
            ws_s["D8"] = "Mapped PLO(s)"
            ws_s["E8"] = "Target Attainment %"
            ws_s["A9"] = "CLO1"
            ws_s["B9"] = "Apply software engineering principles"
            ws_s["C9"] = "Apply"
            ws_s["D9"] = None  # Explicitly omitted Mapped PLO(s)
            ws_s["E9"] = 70
            ws_s["A10"] = "CLO2"
            ws_s["B10"] = "Design modular software architectures"
            ws_s["C10"] = "Create"
            ws_s["D10"] = ""  # Blank Mapped PLO(s)
            ws_s["E10"] = 70

    wb.save(dest)
    return dest


@pytest.mark.anyio
async def test_extract_workbook_with_setup_mappings_mixed_template():
    assert MIXED_TEMPLATE_PATH.is_file(), f"Missing template: {MIXED_TEMPLATE_PATH}"

    # Legacy extract() remains untouched and returns empty clo_plo_mapping
    legacy_extractor = ExcelExtractor()
    legacy_res = await legacy_extractor.extract(MIXED_TEMPLATE_PATH)
    assert legacy_res.clo_plo_mapping == []
    assert legacy_res.setup_automation_summary is None

    # Additive helper extracts SETUP metadata + CLO MASTER LIST mappings
    auto_res = await extract_workbook_with_setup_mappings(MIXED_TEMPLATE_PATH)
    header, records, clo_plo_mapping = auto_res

    assert header.course_code == "IT 101"
    assert header.course_title == "Introduction to Computing"
    assert header.section == "BSIT - 1A"
    assert header.semester_year == "1st Sem, AY 2026-2027"
    assert header.instructor_name == "Sample: Prof. Juan Dela Cruz"
    assert header.no_of_students == 30
    assert auto_res.setup is not None
    assert auto_res.setup.program == "BSIT"

    assert auto_res.setup_automation_summary is not None
    summary = auto_res.setup_automation_summary.model_dump()
    assert summary == {
        "detected_course_code": "IT 101",
        "detected_course_title": "Introduction to Computing",
        "detected_section": "BSIT - 1A",
        "detected_program": "BSIT",
        "detected_instructor_name": "Sample: Prof. Juan Dela Cruz",
        "clo_count": 5,
        "auto_mapped_plo_pairs_count": 8,
    }

    # Verify comma-separated Mapped PLO(s) splitting (e.g., CLO2 -> "PLO2, PLO3")
    assert len(clo_plo_mapping) == 8
    clo2_entries = [m for m in clo_plo_mapping if m["clo_code"] == "CLO2"]
    assert [m["plo_code"] for m in clo2_entries] == ["PLO2", "PLO3"]
    for entry in clo2_entries:
        assert entry["correlation_strength"] == 1.0
        assert entry["blooms_level"] == "Analyze"
        assert entry["clo_statement"] == "Analyze the time and space complexity of algorithms"
        assert entry["target_pct"] == 70.0

    # Verify identical Direct + Indirect 70/30 attainment math vs legacy path
    transformer = SimpleTransformer()
    legacy_att = await transformer.transform((legacy_res.header, legacy_res.records, legacy_res.clo_plo_mapping))
    auto_att = await transformer.transform((header, records, clo_plo_mapping))
    assert len(auto_att) == 150
    assert [a.model_dump() for a in auto_att] == [a.model_dump() for a in legacy_att]


@pytest.mark.anyio
async def test_extract_workbook_with_setup_mappings_fallback_when_mappings_omitted(tmp_path: Path):
    # Case 1: SETUP exists with CLO definitions, but Mapped PLO(s) omitted
    wb_no_plos = _create_fallback_workbook(
        tmp_path / "setup_without_plo_mappings.xlsx",
        include_setup=True,
        include_clo_table=True,
    )
    res_no_plos = await extract_workbook_with_setup_mappings(wb_no_plos)
    assert res_no_plos.clo_plo_mapping == []
    assert res_no_plos.setup_automation_summary is not None
    assert res_no_plos.setup_automation_summary.model_dump() == {
        "detected_course_code": "CS 301",
        "detected_course_title": "Software Engineering",
        "detected_section": "BSCS - 3A",
        "detected_program": "BSCS",
        "detected_instructor_name": "Prof. Ada Lovelace",
        "clo_count": 2,
        "auto_mapped_plo_pairs_count": 0,
    }
    assert len(res_no_plos.records) == 4

    # Case 2: SETUP sheet omitted completely (Direct CLO + Indirect CLO only)
    wb_no_setup = _create_fallback_workbook(
        tmp_path / "no_setup_sheet.xlsx",
        include_setup=False,
        include_clo_table=False,
    )
    res_no_setup = await extract_workbook_with_setup_mappings(wb_no_setup)
    assert res_no_setup.clo_plo_mapping == []
    assert res_no_setup.section_extraction == "missing_sheet"
    assert res_no_setup.setup_automation_summary is not None
    assert res_no_setup.setup_automation_summary.model_dump() == {
        "detected_course_code": None,
        "detected_course_title": None,
        "detected_section": None,
        "detected_program": None,
        "detected_instructor_name": None,
        "clo_count": 0,
        "auto_mapped_plo_pairs_count": 0,
    }
    att = await SimpleTransformer().transform((res_no_setup.header, res_no_setup.records, res_no_setup.clo_plo_mapping))
    assert len(att) == 4
    assert all(a.composite_clo_attainment_pct == 80.0 and a.met_threshold is True for a in att)


def test_etl_auto_preview_endpoint_mixed_and_fallback(tmp_path: Path):
    # Ensure startup/shutdown doesn't require live Redis
    with patch("app.main.start_worker"):
        client = TestClient(app)

        with open(MIXED_TEMPLATE_PATH, "rb") as f:
            resp = client.post(
                "/etl/auto-preview",
                files={"file": ("mixed.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            )

        assert resp.status_code == 200, resp.text
        data = resp.json()
        assert data["status"] == "ok"
        assert data["received_records"] == 150
        assert data["header"]["course_code"] == "IT 101"
        assert data["header"]["section"] == "BSIT - 1A"
        assert data["setup"]["program"] == "BSIT"
        assert data["setup_automation_summary"] == {
            "detected_course_code": "IT 101",
            "detected_course_title": "Introduction to Computing",
            "detected_section": "BSIT - 1A",
            "detected_program": "BSIT",
            "detected_instructor_name": "Sample: Prof. Juan Dela Cruz",
            "clo_count": 5,
            "auto_mapped_plo_pairs_count": 8,
        }
        assert data["identity_warnings"] == []
        assert len(data["setup_clos"]) == 5
        assert len(data["clo_plo_mapping"]) == 8
        assert len(data["attainments"]) == 150

        # Fallback: workbook without SETUP sheet
        fallback_path = _create_fallback_workbook(
            tmp_path / "fallback_no_setup.xlsx",
            include_setup=False,
            include_clo_table=False,
        )
        with open(fallback_path, "rb") as f:
            fb_resp = client.post(
                "/etl/auto-preview",
                files={"file": ("fallback.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            )
        assert fb_resp.status_code == 200, fb_resp.text
        fb_data = fb_resp.json()
        assert fb_data["clo_plo_mapping"] == []
        assert fb_data["setup_automation_summary"]["auto_mapped_plo_pairs_count"] == 0
        assert fb_data["received_records"] == 4


def test_etl_auto_preview_rejects_invalid_workbook(tmp_path: Path):
    bad_wb = openpyxl.Workbook()
    bad_wb.active.title = "RandomSheet"
    bad_path = tmp_path / "invalid.xlsx"
    bad_wb.save(bad_path)

    with patch("app.main.start_worker"):
        client = TestClient(app)
        with open(bad_path, "rb") as f:
            resp = client.post(
                "/etl/auto-preview",
                files={"file": ("invalid.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            )

    assert resp.status_code == 400
    detail = resp.json()["detail"]
    assert detail["error_type"] == "MissingWorksheet"


@pytest.mark.anyio
async def test_upload_auto_and_legacy_upload_job_flows(tmp_path: Path):
    """
    Tests POST /upload/auto -> GET /jobs/{job_id} using an in-memory job store
    (no Redis or .env keys required), and confirms POST /upload remains untouched.
    """
    jobs_store: dict[str, dict[str, Any]] = {}
    counter = {"n": 0}

    async def fake_enqueue(job_type: str = "etl", payload: dict[str, Any] | None = None) -> str:
        counter["n"] += 1
        jid = f"test-job-{counter['n']}"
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

        # 1. Automated upload endpoint (POST /upload/auto)
        with open(MIXED_TEMPLATE_PATH, "rb") as f:
            auto_resp = client.post(
                "/upload/auto",
                files={"file": ("mixed.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            )
        assert auto_resp.status_code == 202, auto_resp.text
        auto_body = auto_resp.json()
        auto_job_id = auto_body["job_id"]
        assert auto_body["status"] == "queued"
        assert jobs_store[auto_job_id]["type"] == "etl_auto"

        # Simulate worker execution of the queued etl_auto job
        auto_result = await run_auto_pipeline(
            ExcelExtractor(),
            SimpleTransformer(),
            DummyLoader(),
            jobs_store[auto_job_id]["payload"],
        )
        jobs_store[auto_job_id]["status"] = JobStatus.COMPLETED.value
        jobs_store[auto_job_id]["result"] = auto_result

        # Poll existing GET /jobs/{job_id}
        poll_resp = client.get(f"/jobs/{auto_job_id}")
        assert poll_resp.status_code == 200
        job_data = poll_resp.json()
        assert job_data["status"] == "completed"
        loaded = job_data["result"]["loaded"]
        assert loaded["setup_automation_summary"] == {
            "detected_course_code": "IT 101",
            "detected_course_title": "Introduction to Computing",
            "detected_section": "BSIT - 1A",
            "detected_program": "BSIT",
            "detected_instructor_name": "Sample: Prof. Juan Dela Cruz",
            "clo_count": 5,
            "auto_mapped_plo_pairs_count": 8,
        }
        assert loaded["identity_warnings"] == []
        assert len(loaded["clo_plo_mapping"]) == 8
        assert len(loaded["attainments"]) == 150

        # 2. Legacy upload endpoint (POST /upload) remains 100% intact
        with open(MIXED_TEMPLATE_PATH, "rb") as f:
            legacy_resp = client.post(
                "/upload",
                files={"file": ("mixed.xlsx", f, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            )
        assert legacy_resp.status_code == 202, legacy_resp.text
        legacy_job_id = legacy_resp.json()["job_id"]
        assert jobs_store[legacy_job_id]["type"] == "etl"

        legacy_result = await run_full_pipeline(
            ExcelExtractor(),
            SimpleTransformer(),
            DummyLoader(),
            jobs_store[legacy_job_id]["payload"],
        )
        jobs_store[legacy_job_id]["status"] = JobStatus.COMPLETED.value
        jobs_store[legacy_job_id]["result"] = legacy_result

        legacy_poll = client.get(f"/jobs/{legacy_job_id}")
        assert legacy_poll.status_code == 200
        legacy_loaded = legacy_poll.json()["result"]["loaded"]
        assert legacy_loaded["clo_plo_mapping"] == []
        assert "setup_automation_summary" not in legacy_loaded
        assert "identity_warnings" not in legacy_loaded
        assert len(legacy_loaded["attainments"]) == 150
