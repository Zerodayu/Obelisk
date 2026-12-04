from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, PrivateAttr, field_validator

SectionExtractionStatus = Literal["ok", "missing_sheet", "missing_field", "unparseable"]


class ExtractedSection(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str | None = None
    program: str | None = None
    year_level: int | None = None
    section_letter: str | None = None
    raw: str | None = None


class SetupMetadata(BaseModel):
    model_config = ConfigDict(extra="forbid")

    course_code: str | None = None
    course_title: str | None = None
    term: str | None = None
    faculty_name: str | None = None
    program: str | None = None


class SetupCloMappingEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clo_code: str
    plo_code: str
    correlation_strength: float = 1.0
    blooms_level: str | None = None
    clo_statement: str | None = None
    target_pct: float | None = None


class SetupCloDefinition(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clo_code: str
    clo_statement: str | None = None
    blooms_level: str | None = None
    mapped_plos: list[str] = Field(default_factory=list)
    target_pct: float | None = None


class SetupAutomationSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    detected_course_code: str | None = None
    detected_course_title: str | None = None
    detected_section: str | None = None
    detected_program: str | None = None
    detected_instructor_name: str | None = None
    clo_count: int = 0
    auto_mapped_plo_pairs_count: int = 0


class IdentityWarning(BaseModel):
    model_config = ConfigDict(extra="forbid")

    student_id: str
    direct_name: str
    indirect_name: str
    direct_row: int
    indirect_row: int
    warning_type: Literal["name_variation"] = "name_variation"
    message: str


class ClassRecordHeader(BaseModel):
    model_config = ConfigDict(extra="forbid")

    course_code: str | None
    course_title: str | None
    course_type: str
    section: str | None
    semester_year: str
    instructor_name: str | None
    no_of_students: int
    threshold: float  # The course-specific threshold from the workbook
    grading_system: str | None
    # This field is no longer used in calculations but is kept for diagnostic purposes
    # to show what was in the original file.
    workbook_configured_weights_unused: Optional[dict[str, float]] = None

    # Internal metadata attached during extraction
    _section_data: Optional[ExtractedSection] = PrivateAttr(default=None)
    _section_extraction: SectionExtractionStatus = PrivateAttr(default="missing_sheet")
    _setup_data: Optional[SetupMetadata] = PrivateAttr(default=None)
    _setup_automation_summary: Optional[SetupAutomationSummary] = PrivateAttr(default=None)
    _setup_clos: Optional[list[SetupCloDefinition]] = PrivateAttr(default=None)
    _identity_warnings: Optional[list[IdentityWarning]] = PrivateAttr(default=None)


class RawScoreRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    student_id: str | None
    student_name: str
    grading_period: Literal["PRELIM", "MIDTERM", "FINAL"]
    assessment_category: Literal["TLA", "AT", "EXAM", "OUTPUT"]
    assessment_no: int
    clo_code: str
    activity_name: str | None
    max_score: float
    raw_score: float | None


class StudentCLOAttainment(BaseModel):
    model_config = ConfigDict(extra="forbid")

    student_id: str | None
    student_name: str
    clo_code: str
    
    # Informational breakdown fields; not used in the main calculation.
    tla_pct: float | None = None
    at_pct: float | None = None
    exam_pct: float | None = None
    output_pct: float | None = None
    
    # The primary output based on the institutional formula (Formula 1A).
    direct_clo_attainment_pct: float | None

    # Indirect CLO attainment independently computed from raw rating: (rating / 5) * 100
    indirect_clo_attainment_pct: float | None = None
    composite_clo_attainment_pct: float | None = None

    # Based on the fixed institutional threshold of 70%.
    met_threshold: bool | None

    # The 4-tier descriptive level.
    clo_level: Literal["Exceptional", "Proficient", "Basic", "Below Basic"] | None

    formula_version: str = "70_30_v1"

    # Data completeness fields (Section 3.6)
    is_record_complete: bool | None
    section_completeness_pct: float | None
    rule1_met: bool | None

    # Present when the CLO was intentionally excluded from attainment computation.
    excluded_reason: str | None = None


def _require_non_blank(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Field must be a non-empty string.")
    return cleaned


class TemplateCloItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    clo_code: str = Field(..., min_length=1)
    clo_statement: str = Field(..., min_length=1)
    blooms_level: str | None = None
    mapped_plos: list[str] = Field(default_factory=list)
    target_pct: float = Field(default=70.0, ge=0.0, le=100.0)

    @field_validator("clo_code", "clo_statement")
    @classmethod
    def validate_non_blank_text(cls, v: str) -> str:
        return _require_non_blank(v)


class GenerateTemplatePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    course_code: str = Field(..., min_length=1)
    course_title: str = Field(..., min_length=1)
    section: str = Field(..., min_length=1)
    semester_year: str = Field(..., min_length=1)
    instructor_name: str = Field(..., min_length=1)
    program: str = Field(..., min_length=1)
    clos: list[TemplateCloItem] = Field(default_factory=list, max_length=10)

    @field_validator(
        "course_code",
        "course_title",
        "section",
        "semester_year",
        "instructor_name",
        "program",
    )
    @classmethod
    def validate_required_header_fields(cls, v: str) -> str:
        return _require_non_blank(v)
