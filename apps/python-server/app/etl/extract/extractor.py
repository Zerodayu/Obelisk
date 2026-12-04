import asyncio
import math
import re
import warnings
from pathlib import Path
from typing import Any, List, Dict, Tuple
from openpyxl import load_workbook
from openpyxl.worksheet.worksheet import Worksheet
from openpyxl.utils.cell import column_index_from_string

from app.core.exceptions import (
    InvalidTemplate,
    InvalidWorkbook,
    MissingWorksheet,
    UnsupportedCourseType,
    WorkbookValidationError,
)
from app.core.logging import logger
from app.etl.abstracts import Extractor
from app.schemas.class_record import (
    ClassRecordHeader,
    RawScoreRecord,
    ExtractedSection,
    IdentityWarning,
    SetupAutomationSummary,
    SetupCloDefinition,
    SetupCloMappingEntry,
    SetupMetadata,
    SectionExtractionStatus,
)
from app.schemas.extracted import StudentRawCloData

from .. import etl_const

SECTION_REGEX = re.compile(r"^\s*([A-Za-z]+)[\s-]*(\d+)\s*([A-Za-z])\s*$")


class ExtractionResult(tuple):
    """
    Backwards-compatible 3-tuple (header, records, clo_plo_mapping) with
    attached section, section_extraction, setup, and optional SETUP automation properties.
    """

    def __new__(
        cls,
        header: ClassRecordHeader,
        records: list[Any],
        clo_plo_mapping: list[dict[str, Any]],
        section: ExtractedSection | None = None,
        section_extraction: SectionExtractionStatus = "missing_sheet",
        setup: SetupMetadata | None = None,
        setup_automation_summary: SetupAutomationSummary | None = None,
        setup_clos: list[SetupCloDefinition] | None = None,
        identity_warnings: list[IdentityWarning] | None = None,
    ):
        return super().__new__(cls, (header, records, clo_plo_mapping))

    def __init__(
        self,
        header: ClassRecordHeader,
        records: list[Any],
        clo_plo_mapping: list[dict[str, Any]],
        section: ExtractedSection | None = None,
        section_extraction: SectionExtractionStatus = "missing_sheet",
        setup: SetupMetadata | None = None,
        setup_automation_summary: SetupAutomationSummary | None = None,
        setup_clos: list[SetupCloDefinition] | None = None,
        identity_warnings: list[IdentityWarning] | None = None,
    ):
        self.header = header
        self.records = records
        self.clo_plo_mapping = clo_plo_mapping
        self.section = section
        self.section_extraction = section_extraction
        self.setup = setup
        self.setup_automation_summary = setup_automation_summary
        self.setup_clos = setup_clos
        self.identity_warnings = identity_warnings


class ExcelExtractor(Extractor):
    """
    Extracts data from the AUN-OBE JMCFI class-record Excel workbook (v2 layout).
    Reads 'Direct CLO' and 'Indirect CLO' sheets.
    The default `extract()` path preserves legacy behavior (empty clo_plo_mapping).
    The additive `extract_with_setup_mappings()` path additionally extracts the
    SETUP sheet's CLO MASTER LIST and CLO-to-PLO mappings for zero-typing automation.
    """

    async def extract(self, source: Any) -> ExtractionResult:
        """
        Main entrypoint to extract all data from a given workbook source.
        """
        file_path = self._resolve_file_path(source)
        return await asyncio.to_thread(self._extract_sync, file_path, False)

    async def extract_with_setup_mappings(self, source: Any) -> ExtractionResult:
        """
        Additive extractor entrypoint that preserves all Direct/Indirect CLO
        extraction and additionally populates SETUP CLO-PLO mappings, CLO definitions,
        and `setup_automation_summary`.
        """
        file_path = self._resolve_file_path(source)
        return await asyncio.to_thread(self._extract_sync, file_path, True)

    def _extract_sync(self, file_path: str, include_setup_mappings: bool = False) -> ExtractionResult:
        """Synchronous wrapper for all extraction operations."""
        try:
            with warnings.catch_warnings():
                # Suppress openpyxl's UserWarning regarding unsupported Data Validation extension
                warnings.filterwarnings(
                    "ignore", category=UserWarning, module="openpyxl"
                )
                workbook = load_workbook(file_path, data_only=True)
        except Exception as exc:
            raise InvalidWorkbook(file_path=file_path, underlying_error=str(exc))

        # 1. Template Validation BEFORE any extraction
        # Must contain REQUIRED_SHEETS: 'Direct CLO' and 'Indirect CLO'
        for req_sheet in etl_const.TemplateValidation.REQUIRED_SHEETS:
            if req_sheet not in workbook.sheetnames:
                raise MissingWorksheet(
                    expected_sheet_name=req_sheet,
                    available_sheets=list(workbook.sheetnames),
                )

        direct_sheet = workbook[etl_const.SheetNames.DIRECT_CLO]
        indirect_sheet = workbook[etl_const.SheetNames.INDIRECT_CLO]

        # Validate marker cells
        self._validate_sheet_marker(
            sheet=direct_sheet,
            cell=etl_const.TemplateValidation.DIRECT_CLO_MARKER_CELL,
            expected=etl_const.TemplateValidation.DIRECT_CLO_MARKER_VALUE,
        )
        self._validate_sheet_marker(
            sheet=indirect_sheet,
            cell=etl_const.TemplateValidation.INDIRECT_CLO_MARKER_CELL,
            expected=etl_const.TemplateValidation.INDIRECT_CLO_MARKER_VALUE,
        )

        # 2. Dynamic CLO block discovery
        direct_clos = self._discover_direct_clos(direct_sheet)
        indirect_clos = self._discover_indirect_clos(indirect_sheet)

        logger.info(
            "dynamic_clos_discovered",
            direct_clos=[c[1] for c in direct_clos],
            indirect_clos=[c[1] for c in indirect_clos],
        )

        # 3. Dynamic Student Roster discovery from Direct CLO sheet
        students = self._read_direct_roster(
            direct_sheet, start_row=etl_const.DirectCloSheet.DATA_START_ROW
        )
        indirect_students = self._read_indirect_roster(
            indirect_sheet, start_row=etl_const.IndirectCloSheet.DATA_START_ROW
        )
        self._validate_roster_ids(
            direct_sheet, students, etl_const.DirectCloSheet.STUDENT_ID_COL
        )
        self._validate_roster_ids(
            indirect_sheet, indirect_students, etl_const.IndirectCloSheet.STUDENT_ID_COL
        )
        indirect_students_by_id = {
            s["student_id"]: s for s in indirect_students if s["student_id"]
        }
        indirect_students_by_name: dict[str, list[dict[str, Any]]] = {}
        direct_students_by_name: dict[str, list[dict[str, Any]]] = {}
        for roster, lookup in (
            (students, direct_students_by_name),
            (indirect_students, indirect_students_by_name),
        ):
            for student in roster:
                name = self._normalize_name(student["student_name"])
                if name:
                    lookup.setdefault(name, []).append(student)
        matched_rows = {}
        identity_warnings: list[IdentityWarning] = []
        for student in students:
            name = self._normalize_name(student["student_name"])
            matched = indirect_students_by_id.get(student["student_id"])
            if matched is not None and include_setup_mappings and student["student_id"]:
                direct_norm = student["student_name"].strip().upper()
                indirect_norm = matched["student_name"].strip().upper()
                if direct_norm != indirect_norm:
                    identity_warnings.append(
                        IdentityWarning(
                            student_id=student["student_id"],
                            direct_name=student["student_name"],
                            indirect_name=matched["student_name"],
                            direct_row=student["row"],
                            indirect_row=matched["row"],
                            message=(
                                f"Student ID '{student['student_id']}' matched across Direct CLO "
                                f"('{student['student_name']}') and Indirect CLO ('{matched['student_name']}') "
                                "with name variation."
                            ),
                        )
                    )
            if matched is None:
                candidates = indirect_students_by_name.get(name, [])
                if len(candidates) > 1 or (
                    len(direct_students_by_name.get(name, [])) > 1
                    and (candidates or student["student_id"] is None)
                ):
                    raise WorkbookValidationError(
                        direct_sheet.title,
                        f"{etl_const.DirectCloSheet.STUDENT_NAME_COL}{student['row']}",
                        "student_name",
                        "Ambiguous name-based identity matching.",
                    )
                matched = candidates[0] if candidates else None
            matched_rows[student["row"]] = matched

        # 4. Extract raw Direct CLO scores per student per CLO
        # Key: (student_id, student_name, clo_code)
        extracted_map: dict[tuple[str | None, str, str], StudentRawCloData] = {}

        for student in students:
            s_row = student["row"]
            s_id = student["student_id"]
            s_name = student["student_name"]

            for col_idx, clo_code in direct_clos:
                p_score = self._read_numeric_cell(
                    direct_sheet,
                    s_row,
                    col_idx + etl_const.DirectCloSheet.BlockOffsets.PRELIM_SCORE,
                    "prelim_score",
                )
                p_max = self._as_optional_float(
                    direct_sheet.cell(
                        row=s_row,
                        column=col_idx
                        + etl_const.DirectCloSheet.BlockOffsets.PRELIM_MAX,
                    ).value
                )
                m_score = self._read_numeric_cell(
                    direct_sheet,
                    s_row,
                    col_idx + etl_const.DirectCloSheet.BlockOffsets.MIDTERM_SCORE,
                    "midterm_score",
                )
                m_max = self._as_optional_float(
                    direct_sheet.cell(
                        row=s_row,
                        column=col_idx
                        + etl_const.DirectCloSheet.BlockOffsets.MIDTERM_MAX,
                    ).value
                )
                f_score = self._read_numeric_cell(
                    direct_sheet,
                    s_row,
                    col_idx + etl_const.DirectCloSheet.BlockOffsets.FINAL_SCORE,
                    "final_score",
                )
                f_max = self._as_optional_float(
                    direct_sheet.cell(
                        row=s_row,
                        column=col_idx
                        + etl_const.DirectCloSheet.BlockOffsets.FINAL_MAX,
                    ).value
                )

                extracted_map[(s_id, s_name, clo_code)] = StudentRawCloData(
                    student_id=s_id,
                    student_name=s_name,
                    clo_code=clo_code,
                    prelim_score=p_score,
                    prelim_max=p_max,
                    midterm_score=m_score,
                    midterm_max=m_max,
                    final_score=f_score,
                    final_max=f_max,
                    indirect_rating=None,
                )

        # 5. Extract raw Indirect CLO ratings per student per CLO
        for col_idx, clo_code in indirect_clos:
            for student in students:
                s_id = student["student_id"]
                s_name = student["student_name"]

                matched = matched_rows[student["row"]]
                if matched:
                    rating = self._read_numeric_cell(
                        indirect_sheet,
                        matched["row"],
                        col_idx + etl_const.IndirectCloSheet.BlockOffsets.RATING,
                        "indirect_rating",
                    )
                else:
                    rating = None

                key = (s_id, s_name, clo_code)
                if key in extracted_map:
                    extracted_map[key].indirect_rating = rating
                else:
                    extracted_map[key] = StudentRawCloData(
                        student_id=s_id,
                        student_name=s_name,
                        clo_code=clo_code,
                        indirect_rating=rating,
                    )

        records = list(extracted_map.values())

        # 6. Extract SETUP metadata and Section
        ws_setup = self._find_setup_sheet(workbook)
        section_info, section_extraction = self._extract_section(ws_setup)
        setup_metadata = self._extract_setup_metadata(ws_setup)

        header = self._build_header(
            workbook=workbook,
            num_students=len(students),
            ws_setup=ws_setup,
            section_info=section_info,
            section_extraction=section_extraction,
            setup_metadata=setup_metadata,
        )

        clo_plo_mapping: list[dict[str, Any]] = []
        setup_automation_summary: SetupAutomationSummary | None = None
        setup_clos: list[SetupCloDefinition] | None = None
        final_identity_warnings: list[IdentityWarning] | None = None

        if include_setup_mappings:
            clo_plo_mapping, setup_clos = self._extract_setup_clo_master_list(ws_setup)
            setup_automation_summary = SetupAutomationSummary(
                detected_course_code=setup_metadata.course_code or header.course_code,
                detected_course_title=setup_metadata.course_title or header.course_title,
                detected_section=section_info.raw or header.section,
                detected_program=setup_metadata.program or (section_info.program if section_info else None),
                detected_instructor_name=setup_metadata.faculty_name or header.instructor_name,
                clo_count=len(setup_clos),
                auto_mapped_plo_pairs_count=len(clo_plo_mapping),
            )
            header._setup_automation_summary = setup_automation_summary
            header._setup_clos = setup_clos
            header._identity_warnings = identity_warnings
            final_identity_warnings = identity_warnings
            logger.info(
                "setup_automation_extracted",
                detected_course_code=setup_automation_summary.detected_course_code,
                detected_course_title=setup_automation_summary.detected_course_title,
                detected_section=setup_automation_summary.detected_section,
                detected_program=setup_automation_summary.detected_program,
                detected_instructor_name=setup_automation_summary.detected_instructor_name,
                clo_count=setup_automation_summary.clo_count,
                auto_mapped_plo_pairs_count=setup_automation_summary.auto_mapped_plo_pairs_count,
                identity_warnings_count=len(identity_warnings),
            )

        return ExtractionResult(
            header=header,
            records=records,
            clo_plo_mapping=clo_plo_mapping,
            section=section_info,
            section_extraction=section_extraction,
            setup=setup_metadata,
            setup_automation_summary=setup_automation_summary,
            setup_clos=setup_clos,
            identity_warnings=final_identity_warnings,
        )

    def _extract_setup_clo_master_list(
        self, ws_setup: Worksheet | None
    ) -> tuple[list[dict[str, Any]], list[SetupCloDefinition]]:
        """
        Extracts the CLO MASTER LIST table from the SETUP worksheet and splits
        comma-separated `Mapped PLO(s)` cells into structured `clo_plo_mapping`
        entries plus per-CLO definitions.
        Returns ([], []) when SETUP or CLO MASTER LIST is absent.
        """
        if ws_setup is None:
            return [], []

        header_row: int | None = None
        col_map: dict[str, int] = {
            "clo_code": etl_const.SetupSheet.CloMasterListColumns.CLO_CODE,
            "clo_statement": etl_const.SetupSheet.CloMasterListColumns.CLO_STATEMENT,
            "blooms_level": etl_const.SetupSheet.CloMasterListColumns.BLOOMS_LEVEL,
            "mapped_plos": etl_const.SetupSheet.CloMasterListColumns.MAPPED_PLOS,
            "target_pct": etl_const.SetupSheet.CloMasterListColumns.TARGET_ATTAINMENT,
        }

        max_scan_row = min(etl_const.SetupSheet.CLO_MASTER_LIST_HEADER_SCAN_MAX_ROW, ws_setup.max_row)
        max_scan_col = min(etl_const.SetupSheet.CLO_MASTER_LIST_HEADER_SCAN_MAX_COL, ws_setup.max_column)

        for r in range(1, max_scan_row + 1):
            for c in range(1, max_scan_col + 1):
                norm = self._normalize_text(ws_setup.cell(row=r, column=c).value)
                if norm == "CLO CODE":
                    header_row = r
                    col_map["clo_code"] = c
                    break
            if header_row is not None:
                break

        if header_row is None:
            return [], []

        # Map column positions dynamically from header row labels
        for c in range(1, max_scan_col + 1):
            norm = self._normalize_text(ws_setup.cell(row=header_row, column=c).value)
            if not norm:
                continue
            if norm == "CLO CODE":
                col_map["clo_code"] = c
            elif norm in ("CLO STATEMENT", "STATEMENT", "DESCRIPTION"):
                col_map["clo_statement"] = c
            elif "BLOOM" in norm:
                col_map["blooms_level"] = c
            elif "MAPPED PLO" in norm or norm == "PLO" or norm == "PLOS":
                col_map["mapped_plos"] = c
            elif "TARGET" in norm:
                col_map["target_pct"] = c

        clo_plo_mapping: list[dict[str, Any]] = []
        setup_clos: list[SetupCloDefinition] = []
        stop_prefixes = tuple(p.upper() for p in etl_const.SetupSheet.CLO_MASTER_LIST_STOP_PREFIXES)
        ignored_plo_tokens = set(etl_const.SetupSheet.CLO_MASTER_LIST_IGNORED_PLO_TOKENS)

        for r in range(header_row + 1, ws_setup.max_row + 1):
            raw_code = self._as_optional_string(ws_setup.cell(row=r, column=col_map["clo_code"]).value)
            if raw_code and raw_code.upper().startswith(stop_prefixes):
                break

            raw_statement = self._as_optional_string(ws_setup.cell(row=r, column=col_map["clo_statement"]).value)
            raw_blooms = self._as_optional_string(ws_setup.cell(row=r, column=col_map["blooms_level"]).value)
            raw_mapped = self._as_optional_string(ws_setup.cell(row=r, column=col_map["mapped_plos"]).value)
            raw_target = ws_setup.cell(row=r, column=col_map["target_pct"]).value

            if raw_code is None:
                if raw_statement is None and raw_blooms is None and raw_mapped is None and raw_target is None:
                    break
                continue

            target_pct = self._parse_percentage_float(raw_target)

            # Skip blank placeholder rows in the template (e.g., CLO6..CLO10 with no metadata/mappings)
            if raw_statement is None and raw_blooms is None and raw_mapped is None and target_pct is None:
                continue

            plo_codes: list[str] = []
            if raw_mapped:
                for token in re.split(r"[,;]+", raw_mapped):
                    cleaned_plo = " ".join(token.strip().split())
                    if not cleaned_plo or cleaned_plo.upper() in ignored_plo_tokens:
                        continue
                    if cleaned_plo not in plo_codes:
                        plo_codes.append(cleaned_plo)

            setup_clos.append(
                SetupCloDefinition(
                    clo_code=raw_code,
                    clo_statement=raw_statement,
                    blooms_level=raw_blooms,
                    mapped_plos=plo_codes,
                    target_pct=target_pct,
                )
            )

            for plo_code in plo_codes:
                entry = SetupCloMappingEntry(
                    clo_code=raw_code,
                    plo_code=plo_code,
                    correlation_strength=etl_const.SetupSheet.DEFAULT_CORRELATION_STRENGTH,
                    blooms_level=raw_blooms,
                    clo_statement=raw_statement,
                    target_pct=target_pct,
                )
                clo_plo_mapping.append(entry.model_dump())

        return clo_plo_mapping, setup_clos

    @staticmethod
    def _parse_percentage_float(value: Any) -> float | None:
        if value is None or isinstance(value, bool):
            return None
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return None
            if stripped.endswith("%"):
                stripped = stripped[:-1].strip()
            value = stripped
        try:
            num = float(value)
        except (TypeError, ValueError):
            return None
        return num if math.isfinite(num) else None

    def _discover_direct_clos(self, sheet: Worksheet) -> list[tuple[int, str]]:
        """
        Discovers CLO blocks from the Direct CLO sheet dynamically.
        Scans row CLO_LABEL_ROW starting at FIRST_BLOCK_START_COL stepping by BLOCK_WIDTH
        until a blank cell is encountered.
        """
        col = etl_const.DirectCloSheet.FIRST_BLOCK_START_COL
        clos: list[tuple[int, str]] = []
        while col <= sheet.max_column:
            val = sheet.cell(
                row=etl_const.DirectCloSheet.CLO_LABEL_ROW, column=col
            ).value
            if val is None or str(val).strip() == "":
                break
            clo_name = str(val).strip()
            clos.append((col, clo_name))
            col += etl_const.DirectCloSheet.BLOCK_WIDTH
        self._validate_clo_codes(sheet, clos, etl_const.DirectCloSheet.CLO_LABEL_ROW)
        return clos

    def _discover_indirect_clos(self, sheet: Worksheet) -> list[tuple[int, str]]:
        """
        Discovers CLO blocks from the Indirect CLO sheet dynamically.
        Scans row HEADER_ROW starting at FIRST_BLOCK_START_COL stepping by BLOCK_WIDTH
        until a blank cell is encountered. Extracts CLO code from header (e.g. 'CLO1 Rating (1-5)' -> 'CLO1').
        """
        col = etl_const.IndirectCloSheet.FIRST_BLOCK_START_COL
        clos: list[tuple[int, str]] = []
        while col <= sheet.max_column:
            val = sheet.cell(
                row=etl_const.IndirectCloSheet.HEADER_ROW, column=col
            ).value
            if val is None or str(val).strip() == "":
                break
            raw_text = str(val).strip()
            clo_code = (
                raw_text.split()[0].strip() if raw_text else f"CLO{len(clos) + 1}"
            )
            clos.append((col, clo_code))
            col += etl_const.IndirectCloSheet.BLOCK_WIDTH
        self._validate_clo_codes(sheet, clos, etl_const.IndirectCloSheet.HEADER_ROW)
        return clos

    @staticmethod
    def _validate_clo_codes(
        sheet: Worksheet, clos: list[tuple[int, str]], row: int
    ) -> None:
        seen = {}
        for column, code in clos:
            cell = sheet.cell(row=row, column=column).coordinate
            if code in seen:
                raise WorkbookValidationError(
                    sheet.title,
                    cell,
                    "clo_code",
                    "Duplicate CLO code within worksheet.",
                    seen[code],
                )
            seen[code] = cell

    @staticmethod
    def _validate_roster_ids(
        sheet: Worksheet, students: list[dict[str, Any]], id_column: str
    ) -> None:
        seen = {}
        for student in students:
            student_id = student["student_id"]
            if student_id is None:
                continue
            cell = f"{id_column}{student['row']}"
            if student_id in seen:
                raise WorkbookValidationError(
                    sheet.title,
                    cell,
                    "student_id",
                    "Duplicate student ID within worksheet.",
                    seen[student_id],
                )
            seen[student_id] = cell

    @staticmethod
    def _read_numeric_cell(
        sheet: Worksheet, row: int, column: int, field: str
    ) -> float | None:
        cell = sheet.cell(row=row, column=column)
        value = cell.value
        if cell.data_type != "e" and (
            value is None or isinstance(value, str) and not value.strip()
        ):
            return None
        if (
            cell.data_type == "e"
            or isinstance(value, bool)
            or not isinstance(value, (int, float, str))
        ):
            raise WorkbookValidationError(
                sheet.title,
                cell.coordinate,
                field,
                "Expected a finite numeric value or a blank cell.",
            )
        try:
            number = float(value)
        except (ValueError, TypeError, OverflowError):
            raise WorkbookValidationError(
                sheet.title,
                cell.coordinate,
                field,
                "Expected a finite numeric value or a blank cell.",
            ) from None
        if not math.isfinite(number):
            raise WorkbookValidationError(
                sheet.title,
                cell.coordinate,
                field,
                "Expected a finite numeric value or a blank cell.",
            )
        return number

    def _read_direct_roster(
        self, sheet: Worksheet, start_row: int
    ) -> list[dict[str, Any]]:
        """
        Reads student roster from Direct CLO sheet until a blank row or summary row label.
        """
        students: list[dict[str, Any]] = []
        id_col_idx = column_index_from_string(etl_const.DirectCloSheet.STUDENT_ID_COL)
        name_col_idx = column_index_from_string(
            etl_const.DirectCloSheet.STUDENT_NAME_COL
        )
        summary_col_idx = column_index_from_string(
            etl_const.DirectCloSheet.SUMMARY_ROW_LABEL_COL
        )
        prefix = etl_const.DirectCloSheet.SUMMARY_ROW_LABEL_PREFIX.upper()

        row = start_row
        while row <= sheet.max_row:
            id_val = sheet.cell(row=row, column=id_col_idx).value
            name_val = sheet.cell(row=row, column=name_col_idx).value
            summary_val = sheet.cell(row=row, column=summary_col_idx).value

            id_str = self._as_optional_string(id_val)
            name_str = self._as_optional_string(name_val)
            summary_str = self._as_optional_string(summary_val)

            # Check stop condition: blank row
            if not id_str and not name_str:
                break

            # Check stop condition: summary label
            if (
                (summary_str and summary_str.upper().startswith(prefix))
                or (name_str and name_str.upper().startswith(prefix))
                or (id_str and id_str.upper().startswith(prefix))
            ):
                break

            students.append(
                {
                    "student_id": id_str,
                    "student_name": name_str or "",
                    "row": row,
                }
            )
            row += 1

        return students

    def _read_indirect_roster(
        self, sheet: Worksheet, start_row: int
    ) -> list[dict[str, Any]]:
        """
        Reads student roster from Indirect CLO sheet until a blank row or summary row label.
        """
        students: list[dict[str, Any]] = []
        id_col_idx = column_index_from_string(etl_const.IndirectCloSheet.STUDENT_ID_COL)
        name_col_idx = column_index_from_string(
            etl_const.IndirectCloSheet.STUDENT_NAME_COL
        )
        summary_col_idx = column_index_from_string(
            etl_const.IndirectCloSheet.SUMMARY_ROW_LABEL_COL
        )
        summary_labels = [
            s.upper() for s in etl_const.IndirectCloSheet.SUMMARY_ROW_LABELS
        ]

        row = start_row
        while row <= sheet.max_row:
            id_val = sheet.cell(row=row, column=id_col_idx).value
            name_val = sheet.cell(row=row, column=name_col_idx).value
            summary_val = sheet.cell(row=row, column=summary_col_idx).value

            id_str = self._as_optional_string(id_val)
            name_str = self._as_optional_string(name_val)
            summary_str = self._as_optional_string(summary_val)

            # Check stop condition: blank row
            if not id_str and not name_str:
                break

            # Check stop condition: summary label
            if any(lbl in (summary_str or "").upper() for lbl in summary_labels) or any(
                lbl in (id_str or "").upper() for lbl in summary_labels
            ):
                break

            students.append(
                {
                    "student_id": id_str,
                    "student_name": name_str or "",
                    "row": row,
                }
            )
            row += 1

        return students

    def _validate_sheet_marker(
        self, sheet: Worksheet, cell: str, expected: str
    ) -> None:
        """Validates that a sheet contains the expected marker value at cell."""
        raw_val = sheet[cell].value
        norm_val = self._normalize_text(raw_val)
        norm_exp = self._normalize_text(expected)
        if not norm_val.startswith(norm_exp):
            raise InvalidTemplate(
                sheet_name=sheet.title,
                cell=cell,
                expected=expected,
                found=str(raw_val),
            )

    @staticmethod
    def _find_setup_sheet(workbook: Any) -> Worksheet | None:
        """Locates the SETUP worksheet by trimmed, case-insensitive name."""
        for name in workbook.sheetnames:
            if str(name).strip().upper() == etl_const.SetupSheet.SHEET_NAME.upper():
                return workbook[name]
        return None

    def _extract_section(
        self, ws_setup: Worksheet | None
    ) -> tuple[ExtractedSection, SectionExtractionStatus]:
        """
        Locates the section label on SETUP sheet and parses the program & section code.
        - Check A4 first; if not 'Section' (case-insensitive, trimmed, ignoring a trailing colon),
          scan column A for that label.
        - Read value from the cell immediately to its right (column B, same row).
        - Format: <PROGRAM>[dash/space]<YEAR><LETTER> (e.g. "BSIT-1A", "BSIT 1A", "BSIT1A").
        - If missing sheet: section_extraction="missing_sheet", section fields null.
        - If missing label or value: section_extraction="missing_field", section fields null.
        - If value present but doesn't match format: section_extraction="unparseable", keep raw, section fields null.
        - If valid: section_extraction="ok", extract code, program, year_level, section_letter, raw.
        """
        if ws_setup is None:
            return (
                ExtractedSection(
                    code=None,
                    program=None,
                    year_level=None,
                    section_letter=None,
                    raw=None,
                ),
                "missing_sheet",
            )

        def _is_section_label(val: Any) -> bool:
            if val is None:
                return False
            cleaned = str(val).strip()
            if cleaned.endswith(":"):
                cleaned = cleaned[:-1].rstrip()
            return cleaned.upper() in etl_const.SetupSheet.HEADER_SECTION_LABELS

        section_row: int | None = None
        # Check A4 first
        if _is_section_label(ws_setup["A4"].value):
            section_row = 4
        else:
            # Scan column A
            for r in range(1, ws_setup.max_row + 1):
                if _is_section_label(ws_setup.cell(row=r, column=1).value):
                    section_row = r
                    break

        if section_row is None:
            return (
                ExtractedSection(
                    code=None,
                    program=None,
                    year_level=None,
                    section_letter=None,
                    raw=None,
                ),
                "missing_field",
            )

        raw_val = ws_setup.cell(row=section_row, column=2).value
        if raw_val is None or str(raw_val).strip() == "":
            return (
                ExtractedSection(
                    code=None,
                    program=None,
                    year_level=None,
                    section_letter=None,
                    raw=None,
                ),
                "missing_field",
            )

        raw_str = str(raw_val).strip()
        match = SECTION_REGEX.match(raw_str)
        if not match:
            return (
                ExtractedSection(
                    code=None,
                    program=None,
                    year_level=None,
                    section_letter=None,
                    raw=raw_str,
                ),
                "unparseable",
            )

        program_part = match.group(1).upper()
        year_part = int(match.group(2))
        letter_part = match.group(3).upper()
        code_part = f"{year_part}{letter_part}"

        return (
            ExtractedSection(
                code=code_part,
                program=program_part,
                year_level=year_part,
                section_letter=letter_part,
                raw=raw_str,
            ),
            "ok",
        )

    def _extract_setup_metadata(self, ws_setup: Worksheet | None) -> SetupMetadata:
        """
        Best-effort extraction of SETUP sheet fields: course_code, course_title, term, faculty_name, program.
        Returns null for anything missing and never lets a missing extra field fail the ETL.
        """
        if ws_setup is None:
            return SetupMetadata()

        def _clean_label(val: Any) -> str:
            if val is None:
                return ""
            text = str(val).strip()
            if text.endswith(":"):
                text = text[:-1].rstrip()
            return text.upper()

        def _find_field_value(default_label_coord: str, default_val_coord: str, target_labels: tuple[str, ...]) -> str | None:
            try:
                # 1. Check default coordinate first
                if _clean_label(ws_setup[default_label_coord].value) in target_labels:
                    v = ws_setup[default_val_coord].value
                    if v is not None and str(v).strip():
                        return str(v).strip()

                # 2. Fallback scan across common header area
                max_r = min(30, ws_setup.max_row)
                max_c = min(10, ws_setup.max_column)
                for r in range(1, max_r + 1):
                    for c in range(1, max_c + 1):
                        if (
                            _clean_label(ws_setup.cell(row=r, column=c).value)
                            in target_labels
                        ):
                            v = ws_setup.cell(row=r, column=c + 1).value
                            if v is not None and str(v).strip():
                                return str(v).strip()
            except Exception:
                pass
            return None

        course_title = _find_field_value("A3", "B3", etl_const.SetupSheet.HEADER_COURSE_TITLE_LABELS)
        course_code = _find_field_value("C3", "D3", etl_const.SetupSheet.HEADER_COURSE_CODE_LABELS)
        term = _find_field_value("C4", "D4", etl_const.SetupSheet.HEADER_TERM_LABELS)
        faculty_name = _find_field_value("A5", "B5", etl_const.SetupSheet.HEADER_FACULTY_LABELS)
        program = _find_field_value("C5", "D5", etl_const.SetupSheet.HEADER_PROGRAM_LABELS)

        return SetupMetadata(
            course_code=course_code,
            course_title=course_title,
            term=term,
            faculty_name=faculty_name,
            program=program,
        )

    def _build_header(
        self,
        workbook: Any,
        num_students: int,
        ws_setup: Worksheet | None = None,
        section_info: ExtractedSection | None = None,
        section_extraction: SectionExtractionStatus = "missing_sheet",
        setup_metadata: SetupMetadata | None = None,
    ) -> ClassRecordHeader:
        """
        Builds ClassRecordHeader from SETUP sheet if present, or defaults gracefully.
        Enforces course_type='LECTURE'.
        """
        if ws_setup is None:
            ws_setup = self._find_setup_sheet(workbook)

        course_code = None
        course_title = None
        course_type = "LECTURE"
        section = None
        semester_year = "Unknown"
        instructor_name = None
        threshold = etl_const.Transformation.INSTITUTIONAL_THRESHOLD
        grading_system = None

        if ws_setup is not None:
            course_title = (
                setup_metadata.course_title if setup_metadata else None
            ) or self._as_optional_string(ws_setup["B3"].value)
            course_code = (
                setup_metadata.course_code if setup_metadata else None
            ) or self._as_optional_string(ws_setup["D3"].value)
            section = (
                section_info.raw if section_info else None
            ) or self._as_optional_string(ws_setup["B4"].value)
            sem = (
                setup_metadata.term if setup_metadata else None
            ) or self._as_optional_string(ws_setup["D4"].value)
            if sem:
                semester_year = sem
            instructor_name = (
                setup_metadata.faculty_name if setup_metadata else None
            ) or self._as_optional_string(ws_setup["B5"].value)

            # Check course type if specified in SETUP (e.g. B6)
            c_type = self._as_optional_string(ws_setup["B6"].value)
            if c_type:
                course_type = c_type.strip().upper()
                if course_type != "LECTURE":
                    raise UnsupportedCourseType(
                        course_type=c_type, supported_types=["LECTURE"]
                    )

            thresh_val = self._as_optional_float(
                ws_setup["H9"].value
            ) or self._as_optional_float(ws_setup["E9"].value)
            if thresh_val is not None:
                threshold = thresh_val / 100.0 if thresh_val > 1.0 else thresh_val

        header = ClassRecordHeader(
            course_code=course_code,
            course_title=course_title,
            course_type=course_type,
            section=section,
            semester_year=semester_year,
            instructor_name=instructor_name,
            no_of_students=num_students,
            threshold=threshold,
            grading_system=grading_system,
            workbook_configured_weights_unused=None,
        )
        header._section_data = section_info
        header._section_extraction = section_extraction
        header._setup_data = setup_metadata
        return header

    @staticmethod
    def _resolve_file_path(source: Any) -> str:
        """Finds a valid file path from various possible source types."""
        if isinstance(source, dict):
            path = source.get("file_path") or source.get("path")
            if path:
                return str(path)
        if hasattr(source, "file_path"):
            path = getattr(source, "file_path")
            if path:
                return str(path)
        if isinstance(source, (str, Path)):
            return str(source)
        raise InvalidWorkbook(
            file_path=str(source), underlying_error="Invalid source type"
        )

    @staticmethod
    def _normalize_name(name: str) -> str:
        return " ".join(name.strip().lower().split())

    @staticmethod
    def _normalize_text(value: Any) -> str:
        if value is None:
            return ""
        return " ".join(str(value).strip().upper().split())

    @staticmethod
    def _as_optional_string(value: Any) -> str | None:
        if value is None:
            return None
        text = str(value).strip()
        return text if text else None

    @staticmethod
    def _as_optional_float(value: Any) -> float | None:
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return None
            value = stripped
        try:
            return float(value)
        except (TypeError, ValueError):
            return None


async def extract_workbook_with_setup_mappings(source: Any) -> ExtractionResult:
    """
    Additive extractor helper that preserves all Direct/Indirect CLO extraction
    and additionally parses SETUP header metadata, CLO MASTER LIST definitions,
    structured CLO-to-PLO mappings, and `setup_automation_summary`.
    """
    extractor = ExcelExtractor()
    return await extractor.extract_with_setup_mappings(source)
