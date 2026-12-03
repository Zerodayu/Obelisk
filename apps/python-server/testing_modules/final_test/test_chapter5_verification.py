"""
Chapter 5 (Section 5.4: Accuracy and Verification Assessment) Verification Script.

Verifies the OBELISK v2 AUN-OBE computation pipeline end-to-end against
hand-computed reference values derived from documentations/FORMULAS.md:
  1. Synthetic v2 workbook creation (Direct CLO + Indirect CLO + SETUP tabs)
  2. ExcelExtractor -> SimpleTransformer (Formula 1A, 70/30 composite, 4-tier CLO level, Rule 1)
  3. compute_summary_only (anonymization, Formula 2A, Formula 7A, Rule 3)

Run directly:
    python testing_modules/final_test/test_chapter5_verification.py
Or via unittest:
    python -m unittest testing_modules/final_test/test_chapter5_verification.py -v
"""

from __future__ import annotations

import asyncio
import math
import sys
import tempfile
import unittest
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from openpyxl import Workbook

SERVER_ROOT = Path(__file__).resolve().parents[2]
if str(SERVER_ROOT) not in sys.path:
    sys.path.insert(0, str(SERVER_ROOT))

from app.analytics.institutional_summary import (
    _calculate_mean_attainment_pct,
    aggregate_by_program,
    compute_plo_attainment,
    compute_summary_only,
)
from app.etl import etl_const
from app.etl.composite_attainment import compute_clo_level
from app.etl.extract.extractor import ExcelExtractor
from app.etl.transform.transformer import SimpleTransformer
from app.schemas.class_record import StudentCLOAttainment
from app.schemas.institutional_summary import (
    CourseSubmission,
    InstitutionalSummaryPayload,
    Period,
)

# Exact 10-student raw inputs for Course IT-311 (CLO1 & CLO2 mapped to PLO2)
RAW_STUDENT_DATASET: list[dict[str, Any]] = [
    {
        "student_id": "S01",
        "student_name": "Student 01",
        "CLO1": ((26, 30), (27, 30), (35, 40), 5),
        "CLO2": ((25, 30), (25, 30), (34, 40), 4),
    },
    {
        "student_id": "S02",
        "student_name": "Student 02",
        "CLO1": ((23, 30), (22, 30), (31, 40), 4),
        "CLO2": ((21, 30), (22, 30), (29, 40), 4),
    },
    {
        "student_id": "S03",
        "student_name": "Student 03",
        "CLO1": ((28, 30), (27, 30), (37, 40), 5),
        "CLO2": ((27, 30), (27, 30), (36, 40), 5),
    },
    {
        "student_id": "S04",
        "student_name": "Student 04",
        "CLO1": ((19, 30), (20, 30), (26, 40), 3),
        "CLO2": ((20, 30), (20, 30), (28, 40), 3),
    },
    {
        "student_id": "S05",
        "student_name": "Student 05",
        "CLO1": ((24, 30), (25, 30), (32, 40), 4),
        "CLO2": ((24, 30), (23, 30), (32, 40), 4),
    },
    {
        "student_id": "S06",
        "student_name": "Student 06",
        "CLO1": ((22, 30), (22, 30), (30, 40), 4),
        "CLO2": ((19, 30), (20, 30), (27, 40), 3),
    },
    {
        "student_id": "S07",
        "student_name": "Student 07",
        "CLO1": ((25, 30), (26, 30), (34, 40), 5),
        "CLO2": ((26, 30), (26, 30), (36, 40), 5),
    },
    {
        "student_id": "S08",
        "student_name": "Student 08",
        "CLO1": ((21, 30), (21, 30), (28, 40), 4),
        "CLO2": ((22, 30), (23, 30), (30, 40), 4),
    },
    {
        "student_id": "S09",
        "student_name": "Student 09",
        "CLO1": ((27, 30), (27, 30), (36, 40), 5),
        "CLO2": ((26, 30), (25, 30), (35, 40), 4),
    },
    {
        "student_id": "S10",
        "student_name": "Student 10",
        "CLO1": ((18, 30), (19, 30), (25, 40), 3),
        "CLO2": ((21, 30), (21, 30), (29, 40), 4),
    },
]

CLO_PLO_MAPPING: list[dict[str, Any]] = [
    {"clo_code": "CLO1", "plo_code": "PLO2", "correlation_strength": 3},
    {"clo_code": "CLO2", "plo_code": "PLO2", "correlation_strength": 3},
]

SAMPLE_STUDENT_EXPECTED: dict[str, dict[str, Any]] = {
    "S01": {
        "label": "S01 CLO1",
        "direct": 0.8800,
        "indirect": 100.00,
        "composite": 91.60,
        "met_threshold": True,
        "clo_level": "Exceptional",
        "is_record_complete": True,
    },
    "S04": {
        "label": "S04 CLO1",
        "direct": 0.6500,
        "indirect": 60.00,
        "composite": 63.50,
        "met_threshold": False,
        "clo_level": "Basic",
        "is_record_complete": True,
    },
    "S08": {
        "label": "S08 CLO1 (Boundary)",
        "direct": 0.7000,
        "indirect": 80.00,
        "composite": 73.00,
        "met_threshold": True,
        "clo_level": "Proficient",
        "is_record_complete": True,
    },
    "S10": {
        "label": "S10 CLO1",
        "direct": 0.6200,
        "indirect": 60.00,
        "composite": 61.40,
        "met_threshold": False,
        "clo_level": "Basic",
        "is_record_complete": True,
    },
}

ROLLUP_EXPECTED = {
    "section_completeness": 1.00,
    "rule1_met": True,
    "clo1_mean": 0.8001,
    "clo2_mean": 0.7853,
    "plo2_attainment": 0.7927,
    "plo2_rule3_met": True,
}


@dataclass
class VerificationRow:
    metric: str
    reference: str
    actual: str
    variance: str
    passed: bool


def build_synthetic_v2_workbook(path: Path) -> None:
    """Create a v2 AUN-OBE class record workbook matching etl_const."""
    wb = Workbook()

    # 1. Direct CLO sheet
    ws_direct = wb.active
    ws_direct.title = etl_const.SheetNames.DIRECT_CLO
    ws_direct[etl_const.TemplateValidation.DIRECT_CLO_MARKER_CELL] = (
        etl_const.TemplateValidation.DIRECT_CLO_MARKER_VALUE
    )

    ws_direct.cell(row=etl_const.DirectCloSheet.SUBFIELD_HEADER_ROW, column=1, value="Student ID")
    ws_direct.cell(row=etl_const.DirectCloSheet.SUBFIELD_HEADER_ROW, column=2, value="Student Name")

    clos = ("CLO1", "CLO2")
    for idx, clo_code in enumerate(clos):
        start_col = (
            etl_const.DirectCloSheet.FIRST_BLOCK_START_COL
            + idx * etl_const.DirectCloSheet.BLOCK_WIDTH
        )
        ws_direct.cell(
            row=etl_const.DirectCloSheet.CLO_LABEL_ROW,
            column=start_col,
            value=clo_code,
        )
        sub_headers = [
            "Prelim Score",
            "Prelim Max",
            "Midterm Score",
            "Midterm Max",
            "Final Score",
            "Final Max",
            f"{clo_code} Attainment %",
        ]
        for offset, title in enumerate(sub_headers):
            ws_direct.cell(
                row=etl_const.DirectCloSheet.SUBFIELD_HEADER_ROW,
                column=start_col + offset,
                value=title,
            )

    for s_idx, student in enumerate(RAW_STUDENT_DATASET):
        row = etl_const.DirectCloSheet.DATA_START_ROW + s_idx
        ws_direct.cell(row=row, column=1, value=student["student_id"])
        ws_direct.cell(row=row, column=2, value=student["student_name"])

        for c_idx, clo_code in enumerate(clos):
            start_col = (
                etl_const.DirectCloSheet.FIRST_BLOCK_START_COL
                + c_idx * etl_const.DirectCloSheet.BLOCK_WIDTH
            )
            (p_s, p_m), (m_s, m_m), (f_s, f_m), _rating = student[clo_code]
            offsets = etl_const.DirectCloSheet.BlockOffsets
            ws_direct.cell(row=row, column=start_col + offsets.PRELIM_SCORE, value=p_s)
            ws_direct.cell(row=row, column=start_col + offsets.PRELIM_MAX, value=p_m)
            ws_direct.cell(row=row, column=start_col + offsets.MIDTERM_SCORE, value=m_s)
            ws_direct.cell(row=row, column=start_col + offsets.MIDTERM_MAX, value=m_m)
            ws_direct.cell(row=row, column=start_col + offsets.FINAL_SCORE, value=f_s)
            ws_direct.cell(row=row, column=start_col + offsets.FINAL_MAX, value=f_m)
            # Leave Attainment % blank so OBELISK independently computes from raw cells

    summary_row_direct = etl_const.DirectCloSheet.DATA_START_ROW + len(RAW_STUDENT_DATASET)
    ws_direct.cell(
        row=summary_row_direct,
        column=2,
        value=etl_const.DirectCloSheet.SUMMARY_ROW_LABEL_PREFIX,
    )

    # 2. Indirect CLO sheet
    ws_indirect = wb.create_sheet(title=etl_const.SheetNames.INDIRECT_CLO)
    ws_indirect[etl_const.TemplateValidation.INDIRECT_CLO_MARKER_CELL] = (
        etl_const.TemplateValidation.INDIRECT_CLO_MARKER_VALUE
    )
    ws_indirect.cell(row=etl_const.IndirectCloSheet.HEADER_ROW, column=1, value="Student ID")
    ws_indirect.cell(row=etl_const.IndirectCloSheet.HEADER_ROW, column=2, value="Student Name")

    for idx, clo_code in enumerate(clos):
        start_col = (
            etl_const.IndirectCloSheet.FIRST_BLOCK_START_COL
            + idx * etl_const.IndirectCloSheet.BLOCK_WIDTH
        )
        ws_indirect.cell(
            row=etl_const.IndirectCloSheet.HEADER_ROW,
            column=start_col + etl_const.IndirectCloSheet.BlockOffsets.RATING,
            value=f"{clo_code} Rating (1-5)",
        )
        ws_indirect.cell(
            row=etl_const.IndirectCloSheet.HEADER_ROW,
            column=start_col + etl_const.IndirectCloSheet.BlockOffsets.ATTAINMENT_PCT,
            value=f"{clo_code} Attainment %",
        )

    for s_idx, student in enumerate(RAW_STUDENT_DATASET):
        row = etl_const.IndirectCloSheet.DATA_START_ROW + s_idx
        ws_indirect.cell(row=row, column=1, value=student["student_id"])
        ws_indirect.cell(row=row, column=2, value=student["student_name"])

        for c_idx, clo_code in enumerate(clos):
            start_col = (
                etl_const.IndirectCloSheet.FIRST_BLOCK_START_COL
                + c_idx * etl_const.IndirectCloSheet.BLOCK_WIDTH
            )
            _p, _m, _f, rating = student[clo_code]
            ws_indirect.cell(
                row=row,
                column=start_col + etl_const.IndirectCloSheet.BlockOffsets.RATING,
                value=rating,
            )

    summary_row_ind = etl_const.IndirectCloSheet.DATA_START_ROW + len(RAW_STUDENT_DATASET)
    for offset, label in enumerate(etl_const.IndirectCloSheet.SUMMARY_ROW_LABELS):
        ws_indirect.cell(row=summary_row_ind + offset, column=1, value=label)

    # 3. SETUP metadata sheet
    ws_setup = wb.create_sheet(title=etl_const.SheetNames.SETUP)
    ws_setup["A3"] = "Course Title"
    ws_setup["B3"] = "IT Verification Course"
    ws_setup["C3"] = "Course Code"
    ws_setup["D3"] = "IT-311"
    ws_setup["A4"] = "Section"
    ws_setup["B4"] = "BSIT-3A"
    ws_setup["C4"] = "Term / AY"
    ws_setup["D4"] = "1st Sem 2025-2026"
    ws_setup["A5"] = "Faculty Name"
    ws_setup["B5"] = "Verification Instructor"
    ws_setup["C5"] = "Program"
    ws_setup["D5"] = "BSIT"
    ws_setup["A6"] = "Course Type"
    ws_setup["B6"] = "LECTURE"
    ws_setup["H9"] = 0.70

    wb.save(path)


async def run_obelisk_pipeline() -> dict[str, Any]:
    """Execute ExcelExtractor -> SimpleTransformer -> compute_summary_only."""
    with tempfile.TemporaryDirectory(prefix="obelisk_ch5_verify_") as tmp_dir:
        workbook_path = Path(tmp_dir) / "IT-311_chapter5_verification.xlsx"
        build_synthetic_v2_workbook(workbook_path)

        extracted = await ExcelExtractor().extract(workbook_path)
        header, _raw_records, _ = extracted

        transformer = SimpleTransformer()
        attainments: list[StudentCLOAttainment] = await transformer.transform(extracted)

    payload = InstitutionalSummaryPayload(
        period=Period(type="semester", label="1st Sem 2025-2026"),
        submissions=[
            CourseSubmission(
                department="CITE",
                program="BSIT",
                avp_group="Computing & Engineering",
                course_code=header.course_code or "IT-311",
                section=header.section or "BSIT-3A",
                header=header,
                attainments=[a.model_copy(deep=True) for a in attainments],
                clo_plo_mapping=CLO_PLO_MAPPING,
            )
        ],
    )

    summary = compute_summary_only(payload)
    # Direct helper cross-check using production functions
    prog_summary = aggregate_by_program(payload.submissions)
    clo1_records = [a.model_dump() for a in attainments if a.clo_code == "CLO1"]
    clo2_records = [a.model_dump() for a in attainments if a.clo_code == "CLO2"]
    clo1_mean_direct_call = _calculate_mean_attainment_pct(clo1_records)
    clo2_mean_direct_call = _calculate_mean_attainment_pct(clo2_records)
    plo_direct_call = compute_plo_attainment(
        prog_summary["BSIT"]["clos"], CLO_PLO_MAPPING
    )

    return {
        "extracted": extracted,
        "header": header,
        "attainments": attainments,
        "summary": summary,
        "clo1_mean_direct_call": clo1_mean_direct_call,
        "clo2_mean_direct_call": clo2_mean_direct_call,
        "plo_direct_call": plo_direct_call,
    }


def _check_float(
    metric: str, ref: float, actual: float, fmt: str = ".4f", tol: float = 1e-9
) -> VerificationRow:
    diff = actual - ref
    passed = math.isclose(actual, ref, rel_tol=0.0, abs_tol=tol)
    return VerificationRow(
        metric=metric,
        reference=format(ref, fmt),
        actual=format(actual, fmt),
        variance=f"{diff:+.6f}" if abs(diff) >= 1e-9 else "0.000000",
        passed=passed,
    )


def _check_pct(
    metric: str, ref_pct: float, actual_pct: float, tol: float = 1e-9
) -> VerificationRow:
    diff = actual_pct - ref_pct
    passed = math.isclose(actual_pct, ref_pct, rel_tol=0.0, abs_tol=tol)
    return VerificationRow(
        metric=metric,
        reference=f"{ref_pct:.2f}%",
        actual=f"{actual_pct:.2f}%",
        variance=f"{diff:+.6f}%" if abs(diff) >= 1e-9 else "0.00%",
        passed=passed,
    )


def _check_exact(metric: str, ref: Any, actual: Any) -> VerificationRow:
    passed = ref == actual
    return VerificationRow(
        metric=metric,
        reference=str(ref),
        actual=str(actual),
        variance="None" if passed else f"Expected {ref!r}, got {actual!r}",
        passed=passed,
    )


def build_verification_rows(results: dict[str, Any]) -> list[VerificationRow]:
    """Compare OBELISK production outputs against hand-computed Chapter 5 references."""
    header = results["header"]
    attainments: list[StudentCLOAttainment] = results["attainments"]
    summary = results["summary"]

    by_student_clo: dict[tuple[str | None, str], StudentCLOAttainment] = {
        (a.student_id, a.clo_code): a for a in attainments
    }
    rows: list[VerificationRow] = []

    # Configuration & Metadata checks
    rows.append(_check_exact("Course Code (SETUP)", "IT-311", header.course_code))
    rows.append(
        _check_exact(
            "Formula Version",
            "70_30_v1",
            attainments[0].formula_version,
        )
    )
    rows.append(
        _check_float(
            "Institutional Threshold",
            0.70,
            etl_const.Transformation.INSTITUTIONAL_THRESHOLD,
            fmt=".2f",
        )
    )
    rows.append(
        _check_float(
            "Rule 1 Completeness Threshold",
            0.60,
            etl_const.Transformation.COMPLETENESS_THRESHOLD,
            fmt=".2f",
        )
    )

    # 1. Per-Student Tier (Sample Check)
    for sid, expected in SAMPLE_STUDENT_EXPECTED.items():
        rec = by_student_clo[(sid, "CLO1")]
        label = expected["label"]
        assert rec.direct_clo_attainment_pct is not None
        assert rec.indirect_clo_attainment_pct is not None
        assert rec.composite_clo_attainment_pct is not None

        rows.append(
            _check_float(
                f"{label} Direct Attainment",
                expected["direct"],
                rec.direct_clo_attainment_pct,
            )
        )
        rows.append(
            _check_pct(
                f"{label} Indirect Attainment",
                expected["indirect"],
                rec.indirect_clo_attainment_pct,
            )
        )
        rows.append(
            _check_pct(
                f"{label} Composite Attainment",
                expected["composite"],
                rec.composite_clo_attainment_pct,
            )
        )
        rows.append(
            _check_exact(
                f"{label} Met Threshold (>=70%)",
                expected["met_threshold"],
                rec.met_threshold,
            )
        )
        rows.append(
            _check_exact(
                f"{label} CLO Level",
                expected["clo_level"],
                compute_clo_level(rec.composite_clo_attainment_pct),
            )
        )
        rows.append(
            _check_exact(
                f"{label} Record Complete",
                expected["is_record_complete"],
                rec.is_record_complete,
            )
        )

    # 2. Section & Institutional Rollups (Formulas 2A & 7A, Rules 1 & 3)
    prog_bsit = summary["program_summary"]["BSIT"]
    clo1_summary = prog_bsit["clos"]["CLO1"]
    clo2_summary = prog_bsit["clos"]["CLO2"]
    plo2_summary = prog_bsit["plos"]["PLO2"]

    clo1_sample = by_student_clo[("S01", "CLO1")]
    clo2_sample = by_student_clo[("S01", "CLO2")]
    assert clo1_sample.section_completeness_pct is not None
    assert clo2_sample.section_completeness_pct is not None

    rows.append(
        _check_float(
            "CLO1 Section Completeness (Rule 1)",
            ROLLUP_EXPECTED["section_completeness"],
            clo1_sample.section_completeness_pct,
            fmt=".2f",
        )
    )
    rows.append(
        _check_exact(
            "CLO1 Rule 1 Met",
            ROLLUP_EXPECTED["rule1_met"],
            clo1_summary["rule1_met"],
        )
    )
    rows.append(
        _check_float(
            "CLO2 Section Completeness (Rule 1)",
            ROLLUP_EXPECTED["section_completeness"],
            clo2_sample.section_completeness_pct,
            fmt=".2f",
        )
    )
    rows.append(
        _check_exact(
            "CLO2 Rule 1 Met",
            ROLLUP_EXPECTED["rule1_met"],
            clo2_summary["rule1_met"],
        )
    )
    rows.append(
        _check_float(
            "CLO1 Section Mean (Formula 2A)",
            ROLLUP_EXPECTED["clo1_mean"],
            clo1_summary["mean_attainment_pct"],
        )
    )
    rows.append(
        _check_float(
            "CLO2 Section Mean (Formula 2A)",
            ROLLUP_EXPECTED["clo2_mean"],
            clo2_summary["mean_attainment_pct"],
        )
    )
    rows.append(
        _check_float(
            "PLO2 Unweighted Rollup (Formula 7A)",
            ROLLUP_EXPECTED["plo2_attainment"],
            plo2_summary["plo_attainment_direct_only"],
        )
    )
    rows.append(
        _check_exact(
            "PLO2 Rule 3 Met (>=60% CLOs)",
            ROLLUP_EXPECTED["plo2_rule3_met"],
            plo2_summary["plo_rule3_met"],
        )
    )

    return rows


def format_verification_table(rows: list[VerificationRow]) -> str:
    headers = (
        "Verification Metric",
        "Hand-Computed Reference",
        "OBELISK Python Output",
        "Variance",
        "Status",
    )
    table_data = [
        (
            r.metric,
            r.reference,
            r.actual,
            r.variance,
            "PASS" if r.passed else "FAIL",
        )
        for r in rows
    ]
    col_widths = [
        max(len(headers[i]), *(len(row[i]) for row in table_data))
        for i in range(len(headers))
    ]

    def fmt_line(cols: tuple[str, ...]) -> str:
        return " | ".join(cols[i].ljust(col_widths[i]) for i in range(len(cols)))

    sep = "-+-".join("-" * w for w in col_widths)
    lines = [
        "",
        "OBELISK v2 AUN-OBE Chapter 5 (Section 5.4) Verification Table",
        "=" * len(sep),
        fmt_line(headers),
        sep,
        *(fmt_line(row) for row in table_data),
        "=" * len(sep),
        f"Total Checks: {len(rows)} | Passed: {sum(1 for r in rows if r.passed)} | Failed: {sum(1 for r in rows if not r.passed)}",
        "",
    ]
    return "\n".join(lines)


class TestChapter5Verification(unittest.TestCase):
    def test_chapter5_v2_aun_obe_pipeline_matches_reference(self) -> None:
        results = asyncio.run(run_obelisk_pipeline())
        rows = build_verification_rows(results)

        # Cross-verify standalone helper calls match summary rollup outputs
        prog_bsit = results["summary"]["program_summary"]["BSIT"]
        self.assertTrue(
            math.isclose(
                results["clo1_mean_direct_call"],
                prog_bsit["clos"]["CLO1"]["mean_attainment_pct"],
                abs_tol=1e-12,
            )
        )
        self.assertTrue(
            math.isclose(
                results["clo2_mean_direct_call"],
                prog_bsit["clos"]["CLO2"]["mean_attainment_pct"],
                abs_tol=1e-12,
            )
        )
        self.assertTrue(
            math.isclose(
                results["plo_direct_call"]["PLO2"]["plo_attainment_direct_only"],
                prog_bsit["plos"]["PLO2"]["plo_attainment_direct_only"],
                abs_tol=1e-12,
            )
        )

        # Verify all 20 StudentCLOAttainment records (10 students x 2 CLOs)
        self.assertEqual(len(results["attainments"]), 20)
        for rec in results["attainments"]:
            self.assertEqual(rec.formula_version, "70_30_v1")
            self.assertIsNotNone(rec.composite_clo_attainment_pct)
            self.assertEqual(
                rec.clo_level,
                compute_clo_level(rec.composite_clo_attainment_pct),
            )

        failures = [r for r in rows if not r.passed]
        self.assertEqual(
            failures,
            [],
            f"Verification mismatches found: {failures}",
        )


if __name__ == "__main__":
    results = asyncio.run(run_obelisk_pipeline())
    rows = build_verification_rows(results)
    print(format_verification_table(rows))
    if any(not r.passed for r in rows):
        sys.exit(1)
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(TestChapter5Verification)
    runner = unittest.TextTestRunner(verbosity=2)
    test_result = runner.run(suite)
    if not test_result.wasSuccessful():
        sys.exit(1)
