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
from copy import copy
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

from app.core.exceptions import MissingWorksheet
from app.etl import etl_const
from app.schemas.class_record import GenerateTemplatePayload

SERVICE_ROOT = Path(__file__).resolve().parents[2]
_MASTER_CLO_SLOTS = 5
_STUDENT_ROW_START = 5
_STUDENT_ROW_END = 70


def _copy_cell_style(src, dst) -> None:
    """Copy font, fill, border, alignment, and number format when present."""
    if src.has_style:
        dst.font = copy(src.font)
        dst.fill = copy(src.fill)
        dst.border = copy(src.border)
        dst.alignment = copy(src.alignment)
        dst.number_format = src.number_format


def _expand_direct_clo_sheet(ws_direct: Worksheet, clo_count: int) -> None:
    """Append 7-column Direct CLO blocks for CLO6..CLO{N} matching CLO1..CLO5."""
    template_start_col = (
        etl_const.DirectCloSheet.FIRST_BLOCK_START_COL
        + (_MASTER_CLO_SLOTS - 1) * etl_const.DirectCloSheet.BLOCK_WIDTH
    )
    summary_row = _STUDENT_ROW_END + 2

    for i in range(_MASTER_CLO_SLOTS + 1, clo_count + 1):
        setup_row = 8 + i
        start_col = (
            etl_const.DirectCloSheet.FIRST_BLOCK_START_COL
            + (i - 1) * etl_const.DirectCloSheet.BLOCK_WIDTH
        )
        end_col = start_col + etl_const.DirectCloSheet.BLOCK_WIDTH - 1
        letters = [get_column_letter(start_col + offset) for offset in range(7)]

        for offset in range(etl_const.DirectCloSheet.BLOCK_WIDTH):
            src_letter = get_column_letter(template_start_col + offset)
            dst_letter = letters[offset]
            width = ws_direct.column_dimensions[src_letter].width
            if width is not None:
                ws_direct.column_dimensions[dst_letter].width = width
            for row_idx in range(3, summary_row + 1):
                _copy_cell_style(
                    ws_direct.cell(row=row_idx, column=template_start_col + offset),
                    ws_direct.cell(row=row_idx, column=start_col + offset),
                )

        ws_direct.merge_cells(
            start_row=3, start_column=start_col, end_row=3, end_column=end_col
        )
        ws_direct.cell(
            row=3,
            column=start_col,
            value=f'=IF(SETUP!A{setup_row}="","",SETUP!A{setup_row})',
        )

        headers = (
            "Prelim Score",
            "Prelim Max",
            "Midterm Score",
            "Midterm Max",
            "Final Score",
            "Final Max",
            f'=IF(SETUP!A{setup_row}="","",SETUP!A{setup_row}&" Attainment %")',
        )
        for offset, text in enumerate(headers):
            ws_direct.cell(row=4, column=start_col + offset, value=text)

        l_p, l_pm, l_m, l_mm, l_f, l_fm, l_pct = letters
        for row_idx in range(_STUDENT_ROW_START, _STUDENT_ROW_END + 1):
            rec_row = row_idx + 9
            setup_ref = f"SETUP!$A${setup_row}"
            formulas = (
                f'=IF(B{row_idx}<>"",SUMIFS(RECORD!E{rec_row}:EP{rec_row},RECORD!E$12:EP$12,{setup_ref},RECORD!E$11:EP$11,"Prelim"),"")',
                f'=IF(B{row_idx}<>"",SUMIFS(RECORD!E$13:EP$13,RECORD!E$12:EP$12,{setup_ref},RECORD!E$11:EP$11,"Prelim"),"")',
                f'=IF(B{row_idx}<>"",SUMIFS(RECORD!E{rec_row}:EP{rec_row},RECORD!E$12:EP$12,{setup_ref},RECORD!E$11:EP$11,"Midterm"),"")',
                f'=IF(B{row_idx}<>"",SUMIFS(RECORD!E$13:EP$13,RECORD!E$12:EP$12,{setup_ref},RECORD!E$11:EP$11,"Midterm"),"")',
                f'=IF(B{row_idx}<>"",SUMIFS(RECORD!E{rec_row}:EP{rec_row},RECORD!E$12:EP$12,{setup_ref},RECORD!E$11:EP$11,"Final"),"")',
                f'=IF(B{row_idx}<>"",SUMIFS(RECORD!E$13:EP$13,RECORD!E$12:EP$12,{setup_ref},RECORD!E$11:EP$11,"Final"),"")',
                f'=IF(B{row_idx}<>"",IFERROR(({l_p}{row_idx}+{l_m}{row_idx}+{l_f}{row_idx})/({l_pm}{row_idx}+{l_mm}{row_idx}+{l_fm}{row_idx})*100,0),"")',
            )
            for offset, formula in enumerate(formulas):
                ws_direct.cell(row=row_idx, column=start_col + offset, value=formula)

        ws_direct.cell(
            row=summary_row,
            column=start_col + 6,
            value=f"=IFERROR(AVERAGE({l_pct}{_STUDENT_ROW_START}:{l_pct}{_STUDENT_ROW_END}),0)",
        )


def _expand_f12_sheet(ws_f12: Worksheet, clo_count: int) -> None:
    """Append CLO6..CLO{N} columns to F12 so Indirect CLO links remain live."""
    template_col = 3 + _MASTER_CLO_SLOTS
    template_letter = get_column_letter(template_col)
    for i in range(_MASTER_CLO_SLOTS + 1, clo_count + 1):
        setup_row = 8 + i
        col_idx = 3 + i
        col_letter = get_column_letter(col_idx)
        d_pct_col = get_column_letter(
            etl_const.DirectCloSheet.FIRST_BLOCK_START_COL
            + (i - 1) * etl_const.DirectCloSheet.BLOCK_WIDTH
            + 6
        )
        width = ws_f12.column_dimensions[template_letter].width
        if width is not None:
            ws_f12.column_dimensions[col_letter].width = width
        for row_idx in range(4, 79):
            _copy_cell_style(
                ws_f12.cell(row=row_idx, column=template_col),
                ws_f12.cell(row=row_idx, column=col_idx),
            )
        ws_f12.cell(
            row=4,
            column=col_idx,
            value=f'=IF(SETUP!A{setup_row}="","",SETUP!A{setup_row}&" rating (1-5)")',
        )
        for row_idx in range(_STUDENT_ROW_START, _STUDENT_ROW_END + 1):
            ws_f12.cell(row=row_idx, column=col_idx, value=None)
        ws_f12.cell(
            row=74,
            column=col_idx,
            value=f'=IFERROR(ROUND(AVERAGE({col_letter}5:{col_letter}70),2),"")',
        )
        ws_f12.cell(
            row=75,
            column=col_idx,
            value=f'=IFERROR(ROUND(COUNTIF({col_letter}5:{col_letter}70,">=4")/COUNT({col_letter}5:{col_letter}70)*100,1),"")',
        )
        ws_f12.cell(
            row=76,
            column=col_idx,
            value=f"=IFERROR(ROUND('Direct CLO'!{d_pct_col}72,2),\"\")",
        )
        ws_f12.cell(
            row=77,
            column=col_idx,
            value=f'=IFERROR(ROUND(ABS({col_letter}76-{col_letter}75),1),"")',
        )
        ws_f12.cell(
            row=78,
            column=col_idx,
            value=f'=IF({col_letter}77="","",IF({col_letter}77>=20,"REVIEW","OK"))',
        )


def _expand_indirect_clo_sheet(
    ws_indirect: Worksheet, clo_count: int, has_f12: bool
) -> None:
    """Append 2-column Indirect CLO blocks for CLO6..CLO{N} matching CLO1..CLO5."""
    template_start_col = (
        etl_const.IndirectCloSheet.FIRST_BLOCK_START_COL
        + (_MASTER_CLO_SLOTS - 1) * etl_const.IndirectCloSheet.BLOCK_WIDTH
    )
    mean_row = _STUDENT_ROW_END + 2
    attainment_row = _STUDENT_ROW_END + 3

    for i in range(_MASTER_CLO_SLOTS + 1, clo_count + 1):
        setup_row = 8 + i
        start_col = (
            etl_const.IndirectCloSheet.FIRST_BLOCK_START_COL
            + (i - 1) * etl_const.IndirectCloSheet.BLOCK_WIDTH
        )
        rating_letter = get_column_letter(start_col)
        pct_letter = get_column_letter(start_col + 1)
        f12_letter = get_column_letter(3 + i)

        for offset in range(etl_const.IndirectCloSheet.BLOCK_WIDTH):
            src_letter = get_column_letter(template_start_col + offset)
            dst_letter = get_column_letter(start_col + offset)
            width = ws_indirect.column_dimensions[src_letter].width
            if width is not None:
                ws_indirect.column_dimensions[dst_letter].width = width
            for row_idx in range(4, attainment_row + 1):
                _copy_cell_style(
                    ws_indirect.cell(row=row_idx, column=template_start_col + offset),
                    ws_indirect.cell(row=row_idx, column=start_col + offset),
                )

        ws_indirect.cell(
            row=4,
            column=start_col,
            value=f'=IF(SETUP!A{setup_row}="","",SETUP!A{setup_row}&" Rating (1-5)")',
        )
        ws_indirect.cell(
            row=4,
            column=start_col + 1,
            value=f'=IF(SETUP!A{setup_row}="","",SETUP!A{setup_row}&" Attainment %")',
        )

        for row_idx in range(_STUDENT_ROW_START, _STUDENT_ROW_END + 1):
            ws_indirect.cell(
                row=row_idx,
                column=start_col,
                value=(
                    f"=IF('F12'!{f12_letter}{row_idx}<>\"\",'F12'!{f12_letter}{row_idx},\"\")"
                    if has_f12
                    else None
                ),
            )
            ws_indirect.cell(
                row=row_idx,
                column=start_col + 1,
                value=f'=IF({rating_letter}{row_idx}="","",{rating_letter}{row_idx}*20)',
            )

        ws_indirect.cell(
            row=mean_row,
            column=start_col,
            value=f"=IFERROR(AVERAGE({rating_letter}{_STUDENT_ROW_START}:{rating_letter}{_STUDENT_ROW_END}),0)",
        )
        ws_indirect.cell(
            row=attainment_row,
            column=start_col,
            value=f"=IFERROR(({rating_letter}{mean_row}/5)*100,0)",
        )
        # Keep the unused percentage cell style consistent without leaving stale formulas
        ws_indirect.cell(row=mean_row, column=start_col + 1, value=None)
        ws_indirect.cell(row=attainment_row, column=start_col + 1, value=None)


def _expand_dashboard_sheet(ws_dash: Worksheet, clo_count: int) -> None:
    """Insert CLO6..CLO{N} rows above COURSE AVERAGE and shift lower tables cleanly."""
    extra = clo_count - _MASTER_CLO_SLOTS
    insert_at = 19

    # Snapshot merged ranges and row heights at/below COURSE AVERAGE before row shift.
    shifted_merges: list[tuple[int, int, int, int]] = []
    for merged in list(ws_dash.merged_cells.ranges):
        if merged.min_row >= insert_at:
            shifted_merges.append(
                (
                    merged.min_col,
                    merged.min_row + extra,
                    merged.max_col,
                    merged.max_row + extra,
                )
            )
            ws_dash.unmerge_cells(str(merged))

    old_max_row = ws_dash.max_row
    saved_heights = {
        r: ws_dash.row_dimensions[r].height
        for r in range(insert_at, old_max_row + 1)
    }

    ws_dash.insert_rows(insert_at, amount=extra)

    for r_old, height in saved_heights.items():
        if height is not None:
            ws_dash.row_dimensions[r_old + extra].height = height
    template_row_height = ws_dash.row_dimensions[18].height

    for min_col, min_row, max_col, max_row in shifted_merges:
        ws_dash.merge_cells(
            start_row=min_row,
            start_column=min_col,
            end_row=max_row,
            end_column=max_col,
        )

    # Translate same-sheet row references inside the shifted per-student table.
    per_student_start = 26 + extra
    per_student_end = 91 + extra
    for r_new in range(per_student_start, per_student_end + 1):
        r_old = r_new - extra
        pattern = re.compile(rf"(?<![!A-Z0-9_$])([A-Z]{{1,3}}){r_old}(?![0-9])")
        for col_idx in range(1, ws_dash.max_column + 1):
            cell = ws_dash.cell(row=r_new, column=col_idx)
            if isinstance(cell.value, str) and cell.value.startswith("="):
                cell.value = pattern.sub(rf"\g<1>{r_new}", cell.value)

    # Populate inserted CLO6..CLO{N} summary rows above COURSE AVERAGE.
    for i in range(_MASTER_CLO_SLOTS + 1, clo_count + 1):
        row_idx = 13 + i
        setup_row = 8 + i
        if template_row_height is not None:
            ws_dash.row_dimensions[row_idx].height = template_row_height
        for col_idx in range(1, 7):
            _copy_cell_style(
                ws_dash.cell(row=18, column=col_idx),
                ws_dash.cell(row=row_idx, column=col_idx),
            )

        d_pct_col = get_column_letter(
            etl_const.DirectCloSheet.FIRST_BLOCK_START_COL
            + (i - 1) * etl_const.DirectCloSheet.BLOCK_WIDTH
            + 6
        )
        i_rat_col = get_column_letter(
            etl_const.IndirectCloSheet.FIRST_BLOCK_START_COL
            + (i - 1) * etl_const.IndirectCloSheet.BLOCK_WIDTH
        )
        ws_dash.cell(
            row=row_idx,
            column=1,
            value=f'=IF(SETUP!A{setup_row}="","",SETUP!A{setup_row})',
        )
        ws_dash.cell(
            row=row_idx,
            column=2,
            value=f"=IF('Direct CLO'!{d_pct_col}72=0,\"\",'Direct CLO'!{d_pct_col}72)",
        )
        ws_dash.cell(
            row=row_idx,
            column=3,
            value=f"='Indirect CLO'!{i_rat_col}73",
        )
        ws_dash.cell(
            row=row_idx,
            column=4,
            value=f'=IFERROR((B{row_idx}*0.7)+(C{row_idx}*0.3),"")',
        )
        ws_dash.cell(
            row=row_idx,
            column=5,
            value=f'=IF(D{row_idx}<>"",IF(D{row_idx}>=$B$10*100,"MET","NOT MET"),"")',
        )
        ws_dash.cell(
            row=row_idx,
            column=6,
            value=(
                f'=IF(E{row_idx}<>"",IF(D{row_idx}>=85,"Exceptional",'
                f'IF(D{row_idx}>=70,"Proficient",IF(D{row_idx}>=60,"Basic","Below Basic"))),"")'
            ),
        )

    # Update COURSE AVERAGE row formulas across all N CLOs.
    avg_row = 19 + extra
    last_clo_row = 13 + clo_count
    ws_dash.cell(row=avg_row, column=2, value=f'=IFERROR(AVERAGE(B14:B{last_clo_row}),"")')
    ws_dash.cell(row=avg_row, column=3, value=f'=IFERROR(AVERAGE(C14:C{last_clo_row}),"")')
    ws_dash.cell(row=avg_row, column=4, value=f'=IFERROR(AVERAGE(D14:D{last_clo_row}),"")')

    # Append per-student CLO6..CLO{N} columns to the lower Dashboard table.
    hdr_row = 24 + extra
    subhdr_row = 25 + extra
    template_ps_col = 3 + (_MASTER_CLO_SLOTS - 1) * 4
    for i in range(_MASTER_CLO_SLOTS + 1, clo_count + 1):
        setup_row = 8 + i
        start_col = 3 + (i - 1) * 4
        end_col = start_col + 3
        d_pct_col = get_column_letter(
            etl_const.DirectCloSheet.FIRST_BLOCK_START_COL
            + (i - 1) * etl_const.DirectCloSheet.BLOCK_WIDTH
            + 6
        )
        i_pct_col = get_column_letter(
            etl_const.IndirectCloSheet.FIRST_BLOCK_START_COL
            + (i - 1) * etl_const.IndirectCloSheet.BLOCK_WIDTH
            + 1
        )
        letters = [get_column_letter(start_col + offset) for offset in range(4)]

        for offset in range(4):
            src_letter = get_column_letter(template_ps_col + offset)
            width = ws_dash.column_dimensions[src_letter].width
            if width is not None:
                ws_dash.column_dimensions[letters[offset]].width = width
            for row_idx in range(hdr_row, per_student_end + 1):
                _copy_cell_style(
                    ws_dash.cell(row=row_idx, column=template_ps_col + offset),
                    ws_dash.cell(row=row_idx, column=start_col + offset),
                )

        ws_dash.merge_cells(
            start_row=hdr_row, start_column=start_col, end_row=hdr_row, end_column=end_col
        )
        ws_dash.cell(
            row=hdr_row,
            column=start_col,
            value=f'=IF(SETUP!A{setup_row}="","",SETUP!A{setup_row})',
        )
        for offset, text in enumerate(("Direct %", "Indirect %", "Composite %", "At-Risk?")):
            ws_dash.cell(row=subhdr_row, column=start_col + offset, value=text)

        l_dir, l_ind, l_comp, _l_risk = letters
        for row_idx in range(per_student_start, per_student_end + 1):
            src_row = _STUDENT_ROW_START + (row_idx - per_student_start)
            ws_dash.cell(
                row=row_idx, column=start_col, value=f"='Direct CLO'!{d_pct_col}{src_row}"
            )
            ws_dash.cell(
                row=row_idx,
                column=start_col + 1,
                value=f"='Indirect CLO'!{i_pct_col}{src_row}",
            )
            ws_dash.cell(
                row=row_idx,
                column=start_col + 2,
                value=f'=IFERROR(({l_dir}{row_idx}*0.7)+({l_ind}{row_idx}*0.3),"")',
            )
            ws_dash.cell(
                row=row_idx,
                column=start_col + 3,
                value=f'=IF(A{row_idx}<>"",IF({l_comp}{row_idx}<70,"AT-RISK","OK"),"")',
            )


def _expand_sheets_for_extra_clos(workbook: Workbook, clo_count: int) -> None:
    """Dynamically expand Direct CLO, Indirect CLO, F12, and Dashboard past 5 CLOs."""
    if clo_count <= _MASTER_CLO_SLOTS:
        return

    if etl_const.SheetNames.DIRECT_CLO in workbook.sheetnames:
        _expand_direct_clo_sheet(workbook[etl_const.SheetNames.DIRECT_CLO], clo_count)

    has_f12 = "F12" in workbook.sheetnames
    if has_f12:
        _expand_f12_sheet(workbook["F12"], clo_count)

    if etl_const.SheetNames.INDIRECT_CLO in workbook.sheetnames:
        _expand_indirect_clo_sheet(
            workbook[etl_const.SheetNames.INDIRECT_CLO], clo_count, has_f12
        )

    if "Dashboard" in workbook.sheetnames:
        _expand_dashboard_sheet(workbook["Dashboard"], clo_count)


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

        # 4. Expand Direct CLO, Indirect CLO, F12, and Dashboard past the 5 template slots
        _expand_sheets_for_extra_clos(workbook, len(payload.clos))

        output = io.BytesIO()
        workbook.save(output)
        output.seek(0)
    finally:
        workbook.close()

    safe_filename = build_safe_template_filename(payload.course_code, payload.section)
    return output, safe_filename
