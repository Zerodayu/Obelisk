from __future__ import annotations

import io
import os
import shutil
import subprocess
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

REPO_PYTHON_ROOT = Path(__file__).resolve().parents[1]
MIXED_1_TEMPLATE_PATH = (
    REPO_PYTHON_ROOT
    / "classrecord_templates"
    / "JMCFI_Class_Record_Template_AUN-OBE(mixed)(1).xlsx"
)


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

    # Dynamic formula links remain intact (including F12!D76:H76 Direct CLO cohort refs)
    assert wb["Dashboard"]["A14"].value == '=IF(SETUP!A9="","",SETUP!A9)'
    assert wb["Direct CLO"]["C3"].value == '=IF(SETUP!A9="","",SETUP!A9)'
    assert wb["Indirect CLO"]["C4"].value == '=IF(SETUP!A9="","",SETUP!A9&" Rating (1-5)")'
    assert wb["F12"]["D4"].value == '=IF(SETUP!A9="","",SETUP!A9&" rating (1-5)")'
    assert wb["F12"]["D76"].value == "=IFERROR(ROUND('Direct CLO'!I72,2),\"\")"
    assert wb["F12"]["E76"].value == "=IFERROR(ROUND('Direct CLO'!P72,2),\"\")"
    assert wb["F12"]["F76"].value == "=IFERROR(ROUND('Direct CLO'!W72,2),\"\")"
    assert wb["F12"]["G76"].value == "=IFERROR(ROUND('Direct CLO'!AD72,2),\"\")"
    assert wb["F12"]["H76"].value == "=IFERROR(ROUND('Direct CLO'!AK72,2),\"\")"
    for col_idx in range(4, 9):
        cell_val = wb["F12"].cell(row=76, column=col_idx).value
        assert isinstance(cell_val, str) and "#REF!" not in cell_val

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


def _populate_synthetic_roster_for_scaling(
    wb_path: Path, num_students: int, clo_codes: list[str]
) -> None:
    wb = openpyxl.load_workbook(wb_path, data_only=False)
    ws_d = wb[etl_const.SheetNames.DIRECT_CLO]
    ws_i = wb[etl_const.SheetNames.INDIRECT_CLO]

    for idx, clo_code in enumerate(clo_codes):
        d_col = (
            etl_const.DirectCloSheet.FIRST_BLOCK_START_COL
            + idx * etl_const.DirectCloSheet.BLOCK_WIDTH
        )
        ws_d.cell(row=etl_const.DirectCloSheet.CLO_LABEL_ROW, column=d_col, value=clo_code)

        i_col = (
            etl_const.IndirectCloSheet.FIRST_BLOCK_START_COL
            + idx * etl_const.IndirectCloSheet.BLOCK_WIDTH
        )
        ws_i.cell(
            row=etl_const.IndirectCloSheet.HEADER_ROW,
            column=i_col,
            value=f"{clo_code} Rating (1-5)",
        )

    for s_idx in range(num_students):
        d_row = etl_const.DirectCloSheet.DATA_START_ROW + s_idx
        i_row = etl_const.IndirectCloSheet.DATA_START_ROW + s_idx
        sid = f"2026-{s_idx + 1:04d}"
        sname = f"Student {s_idx + 1:02d}"
        ws_d.cell(row=d_row, column=1, value=sid)
        ws_d.cell(row=d_row, column=2, value=sname)
        ws_i.cell(row=i_row, column=1, value=sid)
        ws_i.cell(row=i_row, column=2, value=sname)

        for idx in range(len(clo_codes)):
            d_col = (
                etl_const.DirectCloSheet.FIRST_BLOCK_START_COL
                + idx * etl_const.DirectCloSheet.BLOCK_WIDTH
            )
            ws_d.cell(row=d_row, column=d_col + 0, value=20.0)
            ws_d.cell(row=d_row, column=d_col + 1, value=25.0)
            ws_d.cell(row=d_row, column=d_col + 2, value=40.0)
            ws_d.cell(row=d_row, column=d_col + 3, value=50.0)
            ws_d.cell(row=d_row, column=d_col + 4, value=20.0)
            ws_d.cell(row=d_row, column=d_col + 5, value=25.0)

            i_col = (
                etl_const.IndirectCloSheet.FIRST_BLOCK_START_COL
                + idx * etl_const.IndirectCloSheet.BLOCK_WIDTH
            )
            ws_i.cell(row=i_row, column=i_col, value=4.0)

    wb.save(wb_path)
    wb.close()


@pytest.mark.anyio
async def test_generate_template_edge_cases_clo_and_roster_scaling(tmp_path: Path):
    """
    Verifies edge-case CLO counts (1 CLO, 5 CLOs, 10 CLOs max) and roster
    scaling (1 student vs 30 students) across generation and round-trip extraction.
    """
    with patch("app.main.start_worker"):
        client = TestClient(app)

        for clo_count in (1, 5, 10):
            payload = _sample_f01_payload()
            payload["clos"] = [
                {
                    "clo_code": f"CLO{i}",
                    "clo_statement": f"Outcome statement {i}",
                    "blooms_level": "Apply",
                    "mapped_plos": ["PLO1", "PLO2"] if i % 2 == 0 else ["PLO1"],
                    "target_pct": 70.0,
                }
                for i in range(1, clo_count + 1)
            ]
            resp = client.post("/etl/generate-template", json=payload)
            assert resp.status_code == 200, resp.text

            out_path = tmp_path / f"edge_{clo_count}_clos.xlsx"
            out_path.write_bytes(resp.content)

            wb = openpyxl.load_workbook(out_path, data_only=False)
            ws_setup = wb["SETUP"]
            for slot in range(10):
                row_vals = [ws_setup.cell(row=9 + slot, column=c).value for c in range(1, 6)]
                if slot < clo_count:
                    assert row_vals[0] == f"CLO{slot + 1}"
                else:
                    assert row_vals == [None, None, None, None, None]
            wb.close()

            rt_res = await extract_workbook_with_setup_mappings(out_path)
            assert rt_res.setup_automation_summary is not None
            assert rt_res.setup_automation_summary.clo_count == clo_count
            assert len(rt_res.setup_clos or []) == clo_count

        # Roster scaling: 1 student (with 3 CLOs) and 30 students (with 5 CLOs)
        for student_count, clo_count in ((1, 3), (30, 5)):
            payload = _sample_f01_payload()
            clo_codes = [f"CLO{i}" for i in range(1, clo_count + 1)]
            payload["clos"] = [
                {
                    "clo_code": code,
                    "clo_statement": f"Statement for {code}",
                    "blooms_level": "Analyze",
                    "mapped_plos": ["PLO2"],
                    "target_pct": 70.0,
                }
                for code in clo_codes
            ]
            resp = client.post("/etl/generate-template", json=payload)
            assert resp.status_code == 200
            scaled_path = tmp_path / f"scaled_{student_count}s_{clo_count}c.xlsx"
            scaled_path.write_bytes(resp.content)
            _populate_synthetic_roster_for_scaling(scaled_path, student_count, clo_codes)

            ext_res = await extract_workbook_with_setup_mappings(scaled_path)
            assert ext_res.header.no_of_students == student_count
            att = await SimpleTransformer().transform(ext_res)
            assert len(att) == student_count * clo_count
            assert all(a.composite_clo_attainment_pct == 80.0 and a.met_threshold is True for a in att)


@pytest.mark.anyio
async def test_generate_template_150_row_behavioral_diff_vs_mixed_template(tmp_path: Path):
    """
    Same-score behavioral diff test:
    Generates an IT 101 workbook from JMCFI_Class_Record_Template_AUN-OBE(mixed)(1).xlsx's
    F01 metadata + 5 CLOs, copies mixed(1).xlsx's exact 30 students' RECORD scores
    and F12 survey ratings, recalculates via LibreOffice, verifies F12!D76:H78 has
    no errors, and asserts all 150 StudentCLOAttainment rows match 100% identically.
    """
    assert MIXED_1_TEMPLATE_PATH.is_file(), f"Missing fixture: {MIXED_1_TEMPLATE_PATH}"
    soffice_bin = shutil.which("soffice")
    assert soffice_bin is not None, "LibreOffice soffice is required for formula recalculation verification"

    mixed_res = await extract_workbook_with_setup_mappings(MIXED_1_TEMPLATE_PATH)
    mixed_att = await SimpleTransformer().transform(mixed_res)
    assert len(mixed_att) == 150

    payload = {
        "course_code": mixed_res.setup.course_code,
        "course_title": mixed_res.setup.course_title,
        "section": mixed_res.section.raw,
        "semester_year": mixed_res.setup.term,
        "instructor_name": mixed_res.setup.faculty_name,
        "program": mixed_res.setup.program,
        "clos": [c.model_dump() for c in (mixed_res.setup_clos or [])],
    }

    with patch("app.main.start_worker"):
        resp = TestClient(app).post("/etl/generate-template", json=payload)
    assert resp.status_code == 200, resp.text

    gen_path = tmp_path / "generated_it101.xlsx"
    gen_path.write_bytes(resp.content)

    wb_m = openpyxl.load_workbook(MIXED_1_TEMPLATE_PATH, data_only=False)
    wb_g = openpyxl.load_workbook(gen_path, data_only=False)

    # Copy exact 30 students' RECORD roster + assessments (A14:D43 and E7:Q43)
    ws_rm, ws_rg = wb_m["RECORD"], wb_g["RECORD"]
    for r in range(7, 44):
        for c in range(1, 18):
            if r < 14 and c < 5:
                continue
            ws_rg.cell(row=r, column=c).value = ws_rm.cell(row=r, column=c).value

    # Copy exact 30 students' F12 Likert ratings (D5:H34)
    ws_fm, ws_fg = wb_m["F12"], wb_g["F12"]
    for r in range(5, 35):
        for c in range(4, 9):
            ws_fg.cell(row=r, column=c).value = ws_fm.cell(row=r, column=c).value

    wb_g.save(gen_path)
    wb_m.close()
    wb_g.close()

    recalc_dir = tmp_path / "recalc"
    recalc_dir.mkdir()
    subprocess.run(
        [
            soffice_bin,
            "--headless",
            f"-env:UserInstallation=file://{tmp_path}/lo_profile",
            "--convert-to",
            "xlsx",
            "--outdir",
            str(recalc_dir),
            str(gen_path),
        ],
        env={"HOME": str(tmp_path), "PATH": os.environ.get("PATH", "/usr/bin:/bin")},
        check=True,
    )
    recalc_path = recalc_dir / gen_path.name

    # Verify F12!D76:H78 evaluated without #REF!, #DIV/0!, or #VALUE! errors
    wb_val = openpyxl.load_workbook(recalc_path, data_only=True)
    ws_fv = wb_val["F12"]
    for col_idx in range(4, 9):
        for row_idx in (76, 77, 78):
            val = ws_fv.cell(row=row_idx, column=col_idx).value
            assert val is not None
            if isinstance(val, str):
                assert not any(err in val for err in ("#REF!", "#DIV/0!", "#VALUE!", "#NAME?"))
    wb_val.close()

    gen_res = await extract_workbook_with_setup_mappings(recalc_path)
    gen_att = await SimpleTransformer().transform(gen_res)
    assert len(gen_att) == 150

    compared_fields = (
        "student_id",
        "student_name",
        "clo_code",
        "direct_clo_attainment_pct",
        "indirect_clo_attainment_pct",
        "composite_clo_attainment_pct",
        "met_threshold",
        "clo_level",
    )
    diffs = [
        (m.student_id, m.clo_code, f, getattr(m, f), getattr(g, f))
        for m, g in zip(mixed_att, gen_att)
        for f in compared_fields
        if getattr(m, f) != getattr(g, f)
    ]
    assert diffs == []


@pytest.mark.anyio
async def test_generate_6_clo_template_expands_all_sheets_and_round_trips(tmp_path: Path):
    """
    When len(clos) > 5 (e.g., 6 CLOs), POST /etl/generate-template must dynamically
    expand Direct CLO, Indirect CLO, F12, and Dashboard past the 5 template slots
    while preserving extractor round-trip parsing for all 6 CLOs.
    """
    payload = {
        "course_code": "IT 202",
        "course_title": "Quantitative Methods",
        "section": "BSIT - 2A",
        "semester_year": "1st Semester, AY 2026-2027",
        "instructor_name": "Prof. Alan Turing",
        "program": "BSIT",
        "clos": [
            {
                "clo_code": f"CLO{i}",
                "clo_statement": f"Outcome statement {i}",
                "blooms_level": "Apply",
                "mapped_plos": [f"PLO{((i - 1) % 5) + 1}"],
                "target_pct": 70.0,
            }
            for i in range(1, 7)
        ],
    }

    with patch("app.main.start_worker"):
        client = TestClient(app)
        resp = client.post("/etl/generate-template", json=payload)

    assert resp.status_code == 200
    xlsx_path = tmp_path / "six_clos.xlsx"
    xlsx_path.write_bytes(resp.content)

    wb = openpyxl.load_workbook(xlsx_path, data_only=False)

    # 1. SETUP rows 9..14 populated
    ws_setup = wb[etl_const.SheetNames.SETUP]
    assert [ws_setup.cell(row=8 + i, column=1).value for i in range(1, 7)] == [
        f"CLO{i}" for i in range(1, 7)
    ]

    # 2. Direct CLO has CLO6 block at AL..AR (cols 38..44)
    ws_direct = wb[etl_const.SheetNames.DIRECT_CLO]
    assert ws_direct["AL3"].value == '=IF(SETUP!A14="","",SETUP!A14)'
    assert ws_direct["AL4"].value == "Prelim Score"
    assert ws_direct["AR4"].value == '=IF(SETUP!A14="","",SETUP!A14&" Attainment %")'
    assert "SETUP!$A$14" in ws_direct["AL5"].value
    assert ws_direct["AR5"].value == '=IF(B5<>"",IFERROR((AL5+AN5+AP5)/(AM5+AO5+AQ5)*100,0),"")'
    assert ws_direct["AR72"].value == "=IFERROR(AVERAGE(AR5:AR70),0)"
    assert "AL3:AR3" in {str(r) for r in ws_direct.merged_cells.ranges}

    # 3. Indirect CLO has CLO6 block at M..N (cols 13..14)
    ws_indirect = wb[etl_const.SheetNames.INDIRECT_CLO]
    assert ws_indirect["M4"].value == '=IF(SETUP!A14="","",SETUP!A14&" Rating (1-5)")'
    assert ws_indirect["N4"].value == '=IF(SETUP!A14="","",SETUP!A14&" Attainment %")'
    assert ws_indirect["M5"].value == "=IF('F12'!I5<>\"\",'F12'!I5,\"\")"
    assert ws_indirect["N5"].value == '=IF(M5="","",M5*20)'
    assert ws_indirect["M72"].value == "=IFERROR(AVERAGE(M5:M70),0)"
    assert ws_indirect["M73"].value == "=IFERROR((M72/5)*100,0)"

    # 4. Dashboard inserted CLO6 row at 19 and shifted COURSE AVERAGE + per-student table
    ws_dash = wb["Dashboard"]
    assert ws_dash["A19"].value == '=IF(SETUP!A14="","",SETUP!A14)'
    assert ws_dash["B19"].value == "=IF('Direct CLO'!AR72=0,\"\",'Direct CLO'!AR72)"
    assert ws_dash["C19"].value == "='Indirect CLO'!M73"
    assert ws_dash["D19"].value == '=IFERROR((B19*0.7)+(C19*0.3),"")'
    assert ws_dash["A20"].value == "COURSE AVERAGE"
    assert ws_dash["B20"].value == '=IFERROR(AVERAGE(B14:B19),"")'
    assert ws_dash["C20"].value == '=IFERROR(AVERAGE(C14:C19),"")'
    assert ws_dash["D20"].value == '=IFERROR(AVERAGE(D14:D19),"")'
    assert ws_dash["W25"].value == '=IF(SETUP!A14="","",SETUP!A14)'
    assert ws_dash["E27"].value == '=IFERROR((C27*0.7)+(D27*0.3),"")'
    assert ws_dash["Y27"].value == '=IFERROR((W27*0.7)+(X27*0.3),"")'
    assert "W25:Z25" in {str(r) for r in ws_dash.merged_cells.ranges}

    # Populate evaluated CLO labels + 1 student's scores across all 6 CLOs for ETL parsing check
    ws_direct.cell(row=5, column=1, value="2026-0001")
    ws_direct.cell(row=5, column=2, value="Student, Synthetic")
    ws_indirect.cell(row=5, column=1, value="2026-0001")
    ws_indirect.cell(row=5, column=2, value="Student, Synthetic")

    for idx, clo in enumerate(payload["clos"]):
        d_col = (
            etl_const.DirectCloSheet.FIRST_BLOCK_START_COL
            + idx * etl_const.DirectCloSheet.BLOCK_WIDTH
        )
        ws_direct.cell(row=etl_const.DirectCloSheet.CLO_LABEL_ROW, column=d_col, value=clo["clo_code"])
        ws_direct.cell(row=5, column=d_col + 0, value=20.0)
        ws_direct.cell(row=5, column=d_col + 1, value=25.0)
        ws_direct.cell(row=5, column=d_col + 2, value=40.0)
        ws_direct.cell(row=5, column=d_col + 3, value=50.0)
        ws_direct.cell(row=5, column=d_col + 4, value=20.0)
        ws_direct.cell(row=5, column=d_col + 5, value=25.0)

        i_col = (
            etl_const.IndirectCloSheet.FIRST_BLOCK_START_COL
            + idx * etl_const.IndirectCloSheet.BLOCK_WIDTH
        )
        ws_indirect.cell(
            row=etl_const.IndirectCloSheet.HEADER_ROW,
            column=i_col,
            value=f"{clo['clo_code']} Rating (1-5)",
        )
        ws_indirect.cell(row=5, column=i_col, value=4.0)

    filled_6_path = tmp_path / "six_clos_filled.xlsx"
    wb.save(filled_6_path)
    wb.close()

    extracted = await extract_workbook_with_setup_mappings(filled_6_path)
    assert extracted.setup_automation_summary is not None
    assert extracted.setup_automation_summary.clo_count == 6
    attainments = await SimpleTransformer().transform(extracted)
    assert len(attainments) == 6
    assert [a.clo_code for a in attainments] == [f"CLO{i}" for i in range(1, 7)]
    assert all(a.composite_clo_attainment_pct == 80.0 and a.met_threshold is True for a in attainments)
