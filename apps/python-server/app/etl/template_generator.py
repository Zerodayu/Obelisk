"""
Stateless F01-to-Excel class record template generator.
Loads the master blank AUN-OBE workbook, injects SETUP metadata and up to 10
F01 CLO/PLO definitions in-memory via io.BytesIO(), and preserves all sheets
and dynamic workbook formulas intact.
"""

from __future__ import annotations

import io
import re
import warnings
from pathlib import Path

from openpyxl import load_workbook

from app.core.exceptions import MissingWorksheet
from app.etl import etl_const
from app.schemas.class_record import GenerateTemplatePayload

SERVICE_ROOT = Path(__file__).resolve().parents[2]


def resolve_blank_template_path() -> Path:
    """Locate the master blank AUN-OBE workbook or raise FileNotFoundError."""
    candidates = [SERVICE_ROOT / rel for rel in etl_const.SetupSheet.BLANK_TEMPLATE_CANDIDATE_PATHS]
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    searched = ", ".join(str(p) for p in candidates)
    raise FileNotFoundError(f"Master blank class record template not found. Searched: {searched}")


def build_safe_template_filename(course_code: str, section: str) -> str:
    """Build a sanitized attachment filename such as 'IT_101_BSIT-1A_ClassRecord.xlsx'."""

    def _sanitize_token(raw: str, collapse_dashes: bool) -> str:
        text = raw.strip()
        if collapse_dashes:
            text = re.sub(r"\s*-\s*", "-", text)
        text = re.sub(r"\s+", "_", text)
        text = re.sub(r"[^A-Za-z0-9_-]", "", text)
        text = re.sub(r"_+", "_", text).strip("_-")
        return text or "NA"

    course_part = _sanitize_token(course_code, collapse_dashes=False)
    section_part = _sanitize_token(section, collapse_dashes=True)
    return f"{course_part}_{section_part}_ClassRecord.xlsx"


def generate_class_record_template(
    payload: GenerateTemplatePayload,
    template_path: Path | None = None,
) -> tuple[io.BytesIO, str]:
    """
    Populate the master blank AUN-OBE workbook's SETUP sheet in-memory from
    F01 metadata and CLO-to-PLO mappings, returning (BytesIO, safe_filename).
    """
    resolved_path = template_path if template_path is not None else resolve_blank_template_path()
    if not resolved_path.is_file():
        raise FileNotFoundError(f"Master blank class record template not found at: {resolved_path}")

    with warnings.catch_warnings():
        warnings.filterwarnings("ignore", category=UserWarning, module="openpyxl")
        workbook = load_workbook(resolved_path, data_only=False)

    try:
        setup_sheet_name = etl_const.SetupSheet.SHEET_NAME
        if setup_sheet_name not in workbook.sheetnames:
            raise MissingWorksheet(
                expected_sheet_name=setup_sheet_name,
                available_sheets=list(workbook.sheetnames),
            )

        ws_setup = workbook[setup_sheet_name]

        # 1. Populate SETUP header metadata cells (B3:D5)
        ws_setup[etl_const.SetupSheet.HEADER_COURSE_TITLE_CELL] = payload.course_title.strip()
        ws_setup[etl_const.SetupSheet.HEADER_COURSE_CODE_CELL] = payload.course_code.strip()
        ws_setup[etl_const.SetupSheet.HEADER_SECTION_CELL] = payload.section.strip()
        ws_setup[etl_const.SetupSheet.HEADER_TERM_CELL] = payload.semester_year.strip()
        ws_setup[etl_const.SetupSheet.HEADER_FACULTY_CELL] = payload.instructor_name.strip()
        ws_setup[etl_const.SetupSheet.HEADER_PROGRAM_CELL] = payload.program.strip()

        # 2. Clear rows 9..18 (A9:E18) first so unused slots stay blank
        start_row = etl_const.SetupSheet.CLO_MASTER_LIST_DEFAULT_DATA_START_ROW
        end_row = etl_const.SetupSheet.CLO_MASTER_LIST_END_ROW
        cols = etl_const.SetupSheet.CloMasterListColumns
        clo_columns = (
            cols.CLO_CODE,
            cols.CLO_STATEMENT,
            cols.BLOOMS_LEVEL,
            cols.MAPPED_PLOS,
            cols.TARGET_ATTAINMENT,
        )
        for row_idx in range(start_row, end_row + 1):
            for col_idx in clo_columns:
                ws_setup.cell(row=row_idx, column=col_idx).value = None

        # 3. Write F01 CLOs into rows 9..(9 + len(clos) - 1)
        for offset, clo in enumerate(payload.clos):
            row_idx = start_row + offset
            blooms = clo.blooms_level.strip() if clo.blooms_level and clo.blooms_level.strip() else None
            mapped_str = ", ".join(p.strip() for p in clo.mapped_plos if p.strip()) or None

            ws_setup.cell(row=row_idx, column=cols.CLO_CODE).value = clo.clo_code.strip()
            ws_setup.cell(row=row_idx, column=cols.CLO_STATEMENT).value = clo.clo_statement.strip()
            ws_setup.cell(row=row_idx, column=cols.BLOOMS_LEVEL).value = blooms
            ws_setup.cell(row=row_idx, column=cols.MAPPED_PLOS).value = mapped_str
            ws_setup.cell(row=row_idx, column=cols.TARGET_ATTAINMENT).value = clo.target_pct

        output = io.BytesIO()
        workbook.save(output)
        output.seek(0)
    finally:
        workbook.close()

    safe_filename = build_safe_template_filename(payload.course_code, payload.section)
    return output, safe_filename
