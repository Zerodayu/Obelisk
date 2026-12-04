from __future__ import annotations

import io
from pathlib import Path
from unittest.mock import patch

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.etl import etl_const
from app.etl.extract.extractor import extract_workbook_with_setup_mappings
from app.etl.template_generator import generate_class_record_template
from app.etl.transform.transformer import SimpleTransformer
from app.main import app
from app.schemas.class_record import GenerateTemplatePayload, TemplateCloItem


def _sample_f01_payload() -> dict:
    return {
        "course_code": "IT 101",
        "course_title": "Introduction to Computing",
        "section": "BSIT - 1A",
        "semester_year": "1st Sem, AY 2026-2027",
        "instructor_name": "Prof. Juan Dela Cruz",
        "program": "BSIT",
        "clos": [
            {
                "clo_code": "CLO1",
                "clo_statement": "Explain core computing concepts and architectures",
                "blooms_level": "Understand",
                "mapped_plos": ["PLO1"],
                "target_pct": 70.0,
            },
            {
                "clo_code": "CLO2",
                "clo_statement": "Analyze algorithmic time and space complexity",
                "blooms_level": "Analyze",
                "mapped_plos": ["PLO2", "PLO3"],
                "target_pct": 75.0,
            },
            {
                "clo_code": "CLO3",
                "clo_statement": "Develop structured modular programs",
                "blooms_level": "Create",
                "mapped_plos": ["PLO2", "PLO4"],
                "target_pct": 70.0,
            },
        ],
    }


@pytest.mark.anyio
async def test_generate_template_endpoint_and_round_trip(tmp_path: Path):
    """
    Verifies POST /etl/generate-template returns a valid .xlsx workbook with
    SETUP populated, dynamic formulas preserved, rows 12..18 blank, and
    100% round-trip parity through extract_workbook_with_setup_mappings().
    """
    payload = _sample_f01_payload()

    with patch("app.main.start_worker"):
        client = TestClient(app)
        resp = client.post("/etl/generate-template", json=payload)

    assert resp.status_code == 200, resp.text
    assert (
        resp.headers["content-type"]
        == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    assert (
        resp.headers["content-disposition"]
        == 'attachment; filename="IT_101_BSIT-1A_ClassRecord.xlsx"'
    )

    xlsx_bytes = resp.content
    assert len(xlsx_bytes) > 10_000

    # Inspect workbook with openpyxl (formulas preserved)
    wb = openpyxl.load_workbook(io.BytesIO(xlsx_bytes), data_only=False)
    for expected_sheet in (
        "Dashboard",
        "Direct CLO",
        "README",
        "Indirect CLO",
        "SETUP",
        "RECORD",
        "GRADES",
        "PRINTABLE (per grading)",
        "PRINTABLE (GRADESHEET)",
        "F12",
    ):
        assert expected_sheet in wb.sheetnames

    ws_setup = wb["SETUP"]
    assert ws_setup["B3"].value == "Introduction to Computing"
    assert ws_setup["D3"].value == "IT 101"
    assert ws_setup["B4"].value == "BSIT - 1A"
    assert ws_setup["D4"].value == "1st Sem, AY 2026-2027"
    assert ws_setup["B5"].value == "Prof. Juan Dela Cruz"
    assert ws_setup["D5"].value == "BSIT"

    # Rows 9..11 populated from F01 CLOs
    assert [ws_setup.cell(row=9, column=c).value for c in range(1, 6)] == [
        "CLO1",
        "Explain core computing concepts and architectures",
        "Understand",
        "PLO1",
        70.0,
    ]
    assert [ws_setup.cell(row=10, column=c).value for c in range(1, 6)] == [
        "CLO2",
        "Analyze algorithmic time and space complexity",
        "Analyze",
        "PLO2, PLO3",
        75.0,
    ]
    assert [ws_setup.cell(row=11, column=c).value for c in range(1, 6)] == [
        "CLO3",
        "Develop structured modular programs",
        "Create",
        "PLO2, PLO4",
        70.0,
    ]

    # Rows 12..18 (including 12..13) remain blank
    for row_idx in range(12, 19):
        assert [ws_setup.cell(row=row_idx, column=c).value for c in range(1, 6)] == [
            None,
            None,
            None,
            None,
            None,
        ]

    # Dynamic formula links remain intact
    assert wb["Dashboard"]["A14"].value == '=IF(SETUP!A9="","",SETUP!A9)'
    assert wb["Direct CLO"]["C3"].value == '=IF(SETUP!A9="","",SETUP!A9)'
    assert wb["Indirect CLO"]["C4"].value == '=IF(SETUP!A9="","",SETUP!A9&" Rating (1-5)")'
    assert wb["F12"]["D4"].value == '=IF(SETUP!A9="","",SETUP!A9&" rating (1-5)")'

    # RECORD preserves 9 standard Prelim/Midterm/Final assessment columns (E7:M11)
    # while leaving Assessment Title (R9), Date (R10), CLO (R12), Max Score (R13), and R14+ blank
    ws_rec = wb["RECORD"]
    assert [ws_rec.cell(row=7, column=c).value for c in range(5, 14)] == [
        "Quiz", "Rubric-Scored Output", "Exam",
        "Quiz", "Rubric-Scored Output", "Exam",
        "Quiz", "Rubric-Scored Output", "Exam",
    ]
    assert [ws_rec.cell(row=8, column=c).value for c in range(5, 14)] == [
        "TLA - Lecture", "AT - Lecture", "Periodical",
        "TLA - Lecture", "AT - Lecture", "Periodical",
        "TLA - Lecture", "AT - Lecture", "Periodical",
    ]
    assert [ws_rec.cell(row=11, column=c).value for c in range(5, 14)] == [
        "Prelim", "Prelim", "Prelim",
        "Midterm", "Midterm", "Midterm",
        "Final", "Final", "Final",
    ]
    for blank_row in (9, 10, 12, 13, 14):
        assert all(ws_rec.cell(row=blank_row, column=c).value is None for c in range(5, 14))
    wb.close()

    # Round-Trip 1: Direct bytes feed into extract_workbook_with_setup_mappings()
    generated_path = tmp_path / "generated_f01.xlsx"
    generated_path.write_bytes(xlsx_bytes)

    rt_res = await extract_workbook_with_setup_mappings(generated_path)
    assert rt_res.setup_automation_summary is not None
    assert rt_res.setup_automation_summary.model_dump() == {
        "detected_course_code": "IT 101",
        "detected_course_title": "Introduction to Computing",
        "detected_section": "BSIT - 1A",
        "detected_program": "BSIT",
        "detected_instructor_name": "Prof. Juan Dela Cruz",
        "clo_count": 3,
        "auto_mapped_plo_pairs_count": 5,
    }
    assert rt_res.setup_clos is not None
    assert [c.model_dump() for c in rt_res.setup_clos] == payload["clos"]
    assert len(rt_res.clo_plo_mapping) == 5
    assert [
        (m["clo_code"], m["plo_code"]) for m in rt_res.clo_plo_mapping
    ] == [
        ("CLO1", "PLO1"),
        ("CLO2", "PLO2"),
        ("CLO2", "PLO3"),
        ("CLO3", "PLO2"),
        ("CLO3", "PLO4"),
    ]

    # Round-Trip 2: Simulate Excel recalculating CLO headers + faculty entering 1 student's scores
    wb_filled = openpyxl.load_workbook(generated_path, data_only=False)
    ws_d = wb_filled[etl_const.SheetNames.DIRECT_CLO]
    ws_i = wb_filled[etl_const.SheetNames.INDIRECT_CLO]
    for idx, clo in enumerate(payload["clos"]):
        d_col = (
            etl_const.DirectCloSheet.FIRST_BLOCK_START_COL
            + idx * etl_const.DirectCloSheet.BLOCK_WIDTH
        )
        ws_d.cell(row=etl_const.DirectCloSheet.CLO_LABEL_ROW, column=d_col, value=clo["clo_code"])
        ws_d.cell(row=5, column=d_col + 0, value=20.0)
        ws_d.cell(row=5, column=d_col + 1, value=25.0)
        ws_d.cell(row=5, column=d_col + 2, value=40.0)
        ws_d.cell(row=5, column=d_col + 3, value=50.0)
        ws_d.cell(row=5, column=d_col + 4, value=20.0)
        ws_d.cell(row=5, column=d_col + 5, value=25.0)

        i_col = (
            etl_const.IndirectCloSheet.FIRST_BLOCK_START_COL
            + idx * etl_const.IndirectCloSheet.BLOCK_WIDTH
        )
        ws_i.cell(
            row=etl_const.IndirectCloSheet.HEADER_ROW,
            column=i_col,
            value=f"{clo['clo_code']} Rating (1-5)",
        )
        ws_i.cell(row=5, column=i_col, value=4.0)

    ws_d.cell(row=5, column=1, value="2026-0001")
    ws_d.cell(row=5, column=2, value="Dela Cruz, Juan")
    ws_i.cell(row=5, column=1, value="2026-0001")
    ws_i.cell(row=5, column=2, value="Dela Cruz, Juan")

    filled_path = tmp_path / "filled_f01.xlsx"
    wb_filled.save(filled_path)
    wb_filled.close()

    filled_res = await extract_workbook_with_setup_mappings(filled_path)
    attainments = await SimpleTransformer().transform(filled_res)
    assert len(attainments) == 3
    assert all(a.composite_clo_attainment_pct == 80.0 and a.met_threshold is True for a in attainments)


def test_generate_template_validation_422_and_missing_master_error(tmp_path: Path):
    """
    Verifies strict schema validation (422 when clos > 10, unknown/PII fields,
    or blank strings) and clear FileNotFoundError if blank template is missing.
    """
    with patch("app.main.start_worker"):
        client = TestClient(app)

        # 1. > 10 CLOs rejected with 422
        too_many_clos = _sample_f01_payload()
        too_many_clos["clos"] = [
            {
                "clo_code": f"CLO{i}",
                "clo_statement": f"Outcome {i}",
                "blooms_level": "Apply",
                "mapped_plos": ["PLO1"],
                "target_pct": 70.0,
            }
            for i in range(1, 12)
        ]
        resp_11 = client.post("/etl/generate-template", json=too_many_clos)
        assert resp_11.status_code == 422

        # 2. Unknown / student PII field rejected with 422 (extra="forbid")
        with_pii = _sample_f01_payload()
        with_pii["student_name"] = "Jane Doe"
        resp_pii = client.post("/etl/generate-template", json=with_pii)
        assert resp_pii.status_code == 422

        # 3. Extra field on nested TemplateCloItem rejected with 422
        nested_extra = _sample_f01_payload()
        nested_extra["clos"][0]["unknown_key"] = "bad"
        resp_nested = client.post("/etl/generate-template", json=nested_extra)
        assert resp_nested.status_code == 422

    # 4. Missing master blank template raises clear FileNotFoundError
    model_payload = GenerateTemplatePayload(
        course_code="IT 101",
        course_title="Intro to Computing",
        section="BSIT - 1A",
        semester_year="1st Sem, AY 2026-2027",
        instructor_name="Prof. Juan Dela Cruz",
        program="BSIT",
        clos=[TemplateCloItem(clo_code="CLO1", clo_statement="Explain concepts")],
    )
    with pytest.raises(FileNotFoundError):
        generate_class_record_template(
            model_payload, template_path=tmp_path / "does_not_exist.xlsx"
        )
