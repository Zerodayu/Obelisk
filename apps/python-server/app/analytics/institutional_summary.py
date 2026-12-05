from collections import defaultdict
from typing import Callable, List, Dict, Any, Optional, cast

from app.analytics.cqi_recommender import (
    alignment_block,
    alignment_lines,
    anonymize_students,
    call_llm_api,
    sanitize_prompt_data,
    normalize_llm_response,
)
from app.etl import etl_const
from app.schemas.class_record import StudentCLOAttainment
from app.schemas.institutional_summary import (
    InstitutionalSummaryPayload,
    CourseSubmission,
)


def _clean_optional_str(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned if cleaned else None


def _effective_course_code(sub: CourseSubmission) -> Optional[str]:
    return _clean_optional_str(sub.course_code) or _clean_optional_str(sub.header.course_code)


def _effective_instructor_name(sub: CourseSubmission) -> Optional[str]:
    return _clean_optional_str(sub.instructor_name) or _clean_optional_str(sub.header.instructor_name)


def _effective_section(sub: CourseSubmission) -> Optional[str]:
    return _clean_optional_str(sub.section) or _clean_optional_str(sub.header.section)


def _is_eligible_attainment(attainment: StudentCLOAttainment) -> bool:
    return attainment.excluded_reason is None and (
        attainment.composite_clo_attainment_pct is not None
        or attainment.direct_clo_attainment_pct is not None
    )


def _build_submission_clo_targets(sub: CourseSubmission) -> Dict[str, float]:
    """Build uppercased CLO -> target attainment % map (defaulting to 70.0 when absent)."""
    targets: Dict[str, float] = {}
    for entry in sub.clo_plo_mapping:
        code = _clean_optional_str(
            str(entry.get("clo_code")) if entry.get("clo_code") is not None else None
        )
        raw_target = entry.get("target_pct")
        if code and isinstance(raw_target, (int, float)):
            targets[code.upper()] = float(raw_target)
    if sub.clo_targets:
        for raw_code, raw_target in sub.clo_targets.items():
            code = _clean_optional_str(raw_code)
            if code and isinstance(raw_target, (int, float)):
                targets[code.upper()] = float(raw_target)
    return targets


def _is_attaining_record(
    attainment: StudentCLOAttainment | Dict[str, Any],
    target_pct: Optional[float] = None,
) -> bool:
    if isinstance(attainment, dict):
        met = attainment.get("met_threshold")
        comp = attainment.get("composite_clo_attainment_pct")
        direct = attainment.get("direct_clo_attainment_pct")
    else:
        met = attainment.met_threshold
        comp = attainment.composite_clo_attainment_pct
        direct = attainment.direct_clo_attainment_pct

    threshold_pct = (
        float(target_pct)
        if target_pct is not None
        else etl_const.Transformation.INSTITUTIONAL_THRESHOLD * 100.0
    )
    if comp is not None:
        return float(comp) >= threshold_pct
    if direct is not None:
        return (float(direct) * 100.0) >= threshold_pct
    if met is not None:
        return bool(met)
    return False


def _compute_clo_attainment_rate_pct(submissions: List[CourseSubmission]) -> float:
    """
    Computes Dr. Murcia's Percentage of Assessed Students Attaining CLOs:
    CLO Attainment Rate (%) = (1 / k) * sum_{i=1..k} ((students_attaining_clo_i / total_assessed_students_i) * 100)
    Compares each assessed student's composite score against the CLO's F01 target
    (defaulting to 70.0 when unset), grouped per distinct (course_code, clo_code).
    """
    clo_buckets: Dict[tuple[Optional[str], str], List[tuple[StudentCLOAttainment, Optional[float]]]] = defaultdict(list)
    for sub in submissions:
        course_code = _effective_course_code(sub)
        targets = _build_submission_clo_targets(sub)
        for att in sub.attainments:
            if not _is_eligible_attainment(att):
                continue
            target_pct = targets.get(att.clo_code.strip().upper())
            clo_buckets[(course_code, att.clo_code)].append((att, target_pct))

    if not clo_buckets:
        return 0.0

    per_clo_rates = [
        (sum(1 for r, tgt in records if _is_attaining_record(r, target_pct=tgt)) / len(records)) * 100.0
        for records in clo_buckets.values()
    ]
    return round(sum(per_clo_rates) / len(per_clo_rates), 2)


def _compute_at_risk_counts(submissions: List[CourseSubmission]) -> tuple[int, int]:
    """Returns (at_risk_records_count, at_risk_students_count) across submissions."""
    at_risk_records = 0
    at_risk_students: set[tuple[int, str]] = set()
    for sub_idx, sub in enumerate(submissions):
        for att in sub.attainments:
            if _is_eligible_attainment(att) and not _is_attaining_record(att):
                at_risk_records += 1
                at_risk_students.add((sub_idx, att.student_name))
    return at_risk_records, len(at_risk_students)


def _filter_submissions(
    submissions: List[CourseSubmission],
    program_code: Optional[str] = None,
    course_code: Optional[str] = None,
    instructor_name: Optional[str] = None,
) -> List[CourseSubmission]:
    """Filters submissions by optional case-insensitive trimmed scope parameters."""
    prog_filter = _clean_optional_str(program_code)
    course_filter = _clean_optional_str(course_code)
    instructor_filter = _clean_optional_str(instructor_name)

    if not (prog_filter or course_filter or instructor_filter):
        return submissions

    prog_norm = prog_filter.upper() if prog_filter else None
    course_norm = course_filter.upper() if course_filter else None
    instructor_norm = instructor_filter.upper() if instructor_filter else None

    filtered: List[CourseSubmission] = []
    for sub in submissions:
        if prog_norm is not None:
            sub_prog = _clean_optional_str(sub.program)
            if not sub_prog or sub_prog.upper() != prog_norm:
                continue
        if course_norm is not None:
            sub_course = _effective_course_code(sub)
            if not sub_course or sub_course.upper() != course_norm:
                continue
        if instructor_norm is not None:
            sub_inst = _effective_instructor_name(sub)
            if not sub_inst or sub_inst.upper() != instructor_norm:
                continue
        filtered.append(sub)
    return filtered


def _calculate_mean_attainment_pct(attainments: List[Dict[str, Any]]) -> float:
    """
    Calculates the average of individual attainment values for a given group of records.
    Implements Formula 2A: prefers composite_clo_attainment_pct (scaled to 0-1 fraction),
    falling back to direct_clo_attainment_pct if composite is absent.
    """
    valid_values = []
    for a in attainments:
        composite = a.get("composite_clo_attainment_pct")
        if composite is not None:
            # composite is on 0-100 scale; convert to 0-1 fraction for internal aggregation consistency
            valid_values.append(composite / 100.0)
        elif a.get("direct_clo_attainment_pct") is not None:
            valid_values.append(a.get("direct_clo_attainment_pct"))

    if not valid_values:
        return 0.0

    return sum(valid_values) / len(valid_values)


def compute_plo_attainment(
    clo_summary: Dict[str, Any], clo_plo_map: List[Dict[str, Any]]
) -> Dict[str, Any]:
    """
    Computes per-PLO attainment by averaging mapped CLO attainments (Formula 7A)
    and checks for data completeness (Rule 3).
    """
    map_lookup = defaultdict(list)
    for item in clo_plo_map:
        map_lookup[item["clo_code"]].append(
            {"plo": item["plo_code"], "strength": item["correlation_strength"]}
        )

    plo_data = defaultdict(list)
    for clo_code, clo_stats in clo_summary.items():
        mappings = map_lookup.get(clo_code, [])
        for mapping in mappings:
            plo_data[mapping["plo"]].append(
                {
                    "clo_code": clo_code,
                    "mean_attainment_pct": clo_stats["mean_attainment_pct"],
                    "correlation_strength": mapping["strength"],
                    "rule1_met": clo_stats.get("rule1_met", False),
                }
            )

    plo_attainment = {}
    for plo_code, mapped_clos in plo_data.items():
        if not mapped_clos:
            continue

        avg_attainment = sum(c["mean_attainment_pct"] for c in mapped_clos) / len(
            mapped_clos
        )

        complete_clo_count = sum(1 for c in mapped_clos if c["rule1_met"])
        plo_completeness_pct = (
            complete_clo_count / len(mapped_clos) if mapped_clos else 0.0
        )

        plo_attainment[plo_code] = {
            "plo_attainment_direct_only": avg_attainment,
            "plo_completeness_pct": plo_completeness_pct,
            "plo_rule3_met": plo_completeness_pct
            >= etl_const.Transformation.COMPLETENESS_THRESHOLD,
            "mapped_clos": mapped_clos,
        }
    return plo_attainment


def _generic_aggregator(
    submissions: List[CourseSubmission],
    group_by_key: Optional[str] = None,
    is_program_level: bool = False,
    key_fn: Optional[Callable[[CourseSubmission], Optional[str]]] = None,
) -> Dict[str, Any]:
    """
    Rolls up attainment data by a given key (e.g., 'department', 'program') or key_fn,
    calculating CLO means, clo_attainment_rate_pct, PLO rollups, and program-level averages.
    """
    summary = defaultdict(lambda: {"submissions": [], "clo_data": defaultdict(list)})
    for sub in submissions:
        group_name = key_fn(sub) if key_fn is not None else getattr(sub, group_by_key or "")
        if group_name is None:
            continue
        targets = _build_submission_clo_targets(sub)
        summary[group_name]["submissions"].append(sub)
        for attainment in sub.attainments:
            if not _is_eligible_attainment(attainment):
                continue
            dumped = attainment.model_dump()
            dumped["_target_pct"] = targets.get(attainment.clo_code.strip().upper())
            summary[group_name]["clo_data"][attainment.clo_code].append(dumped)

    results = {}
    for name, data in summary.items():
        consolidated_mapping = {
            f"{m['clo_code']}_{m['plo_code']}": m
            for sub in data["submissions"]
            for m in sub.clo_plo_mapping
        }.values()

        clo_summary = {}
        for clo, attainments in data["clo_data"].items():
            rule1_met_status = (
                attainments[0].get("rule1_met", False) if attainments else False
            )
            attaining_count = sum(
                1
                for a in attainments
                if _is_attaining_record(a, target_pct=a.get("_target_pct"))
            )
            assessed_count = len(attainments)
            clo_rate_pct = (
                round((attaining_count / assessed_count) * 100.0, 2)
                if assessed_count > 0
                else 0.0
            )
            clo_summary[clo] = {
                "mean_attainment_pct": _calculate_mean_attainment_pct(attainments),
                "record_count": assessed_count,
                "rule1_met": rule1_met_status,
                "attaining_students_count": attaining_count,
                "assessed_students_count": assessed_count,
                "clo_attainment_rate_pct": clo_rate_pct,
            }

        plos = compute_plo_attainment(clo_summary, list(consolidated_mapping))

        result_payload: Dict[str, Any] = {
            "total_attainment_records": sum(
                len(attainments) for attainments in data["clo_data"].values()
            ),
            "clos": clo_summary,
            "plos": plos,
            "clo_attainment_rate_pct": _compute_clo_attainment_rate_pct(
                data["submissions"]
            ),
        }

        if is_program_level and plos:
            all_plo_attainments = [
                p["plo_attainment_direct_only"] for p in plos.values()
            ]
            if all_plo_attainments:
                result_payload["program_plo_average"] = cast(
                    Any, sum(all_plo_attainments) / len(all_plo_attainments)
                )

        results[name] = result_payload

    return results


def aggregate_by_department(submissions: List[CourseSubmission]) -> Dict[str, Any]:
    """Aggregates attainment data for all submissions, grouped by department."""
    return _generic_aggregator(submissions, "department", is_program_level=False)


def aggregate_by_program(submissions: List[CourseSubmission]) -> Dict[str, Any]:
    """Aggregates attainment data for all submissions, grouped by program."""
    return _generic_aggregator(submissions, "program", is_program_level=True)


def aggregate_by_avp_group(submissions: List[CourseSubmission]) -> Dict[str, Any]:
    """Aggregates attainment data for all submissions, grouped by AVP group."""
    return _generic_aggregator(submissions, "avp_group", is_program_level=False)


def aggregate_by_course(submissions: List[CourseSubmission]) -> Dict[str, Any]:
    """Aggregates attainment data grouped by course_code across sections and instructors."""
    base = _generic_aggregator(submissions, key_fn=_effective_course_code)
    grouped_subs: Dict[str, List[CourseSubmission]] = defaultdict(list)
    for sub in submissions:
        course_code = _effective_course_code(sub)
        if course_code is not None:
            grouped_subs[course_code].append(sub)

    for course_code, entry in base.items():
        subs = grouped_subs[course_code]
        titles = [t for s in subs if (t := _clean_optional_str(s.header.course_title))]
        sections = sorted({sec for s in subs if (sec := _effective_section(s))})
        instructors = sorted({inst for s in subs if (inst := _effective_instructor_name(s))})
        at_risk_records, at_risk_students = _compute_at_risk_counts(subs)

        entry["course_title"] = titles[0] if titles else None
        entry["sections"] = sections
        entry["instructors"] = instructors
        entry["section_count"] = len(subs)
        entry["at_risk_records_count"] = at_risk_records
        entry["at_risk_students_count"] = at_risk_students
    return base


def aggregate_by_instructor(submissions: List[CourseSubmission]) -> Dict[str, Any]:
    """Aggregates attainment data grouped by instructor_name with CLO attainment and at-risk counts."""
    base = _generic_aggregator(submissions, key_fn=_effective_instructor_name)
    grouped_subs: Dict[str, List[CourseSubmission]] = defaultdict(list)
    for sub in submissions:
        instructor = _effective_instructor_name(sub)
        if instructor is not None:
            grouped_subs[instructor].append(sub)

    for instructor, entry in base.items():
        subs = grouped_subs[instructor]
        all_eligible = [
            att.model_dump()
            for s in subs
            for att in s.attainments
            if _is_eligible_attainment(att)
        ]
        courses = sorted({c for s in subs if (c := _effective_course_code(s))})
        sections = sorted({sec for s in subs if (sec := _effective_section(s))})
        at_risk_records, at_risk_students = _compute_at_risk_counts(subs)

        entry["mean_attainment_pct"] = _calculate_mean_attainment_pct(all_eligible)
        entry["courses"] = courses
        entry["sections"] = sections
        entry["course_count"] = len(courses)
        entry["section_count"] = len(subs)
        entry["at_risk_records_count"] = at_risk_records
        entry["at_risk_students_count"] = at_risk_students
    return base


def find_worst_performers(
    agg_data: Dict[str, Any], group_name: str, top_n: int = 3
) -> List[Dict[str, Any]]:
    """Identifies the CLOs with the lowest mean attainment across a given aggregation level."""
    all_clos = []
    for key, data in agg_data.items():
        for clo_code, clo_data in data.get("clos", {}).items():
            all_clos.append(
                {
                    "group_name": group_name,
                    "key": key,
                    "clo_code": clo_code,
                    "mean_attainment_pct": clo_data["mean_attainment_pct"],
                    "record_count": clo_data["record_count"],
                }
            )
    return sorted(
        all_clos, key=lambda x: (x["mean_attainment_pct"], -x["record_count"])
    )[:top_n]


def _alignment_rows(payload: InstitutionalSummaryPayload) -> List[Dict[str, Any]]:
    """
    Per-CLO pedagogical rows (Bloom's / I-P-D / assessment types) that the
    webapp backend folded into `clo_plo_mapping`.

    Entries carrying none of the alignment keys are skipped: the rollups merge
    CLOs by bare code across every course in a group, so only the explicit
    per-course context can be quoted safely.
    """
    alignment_keys = ("blooms_level", "ipd_stage", "assessment_types")
    rows: List[Dict[str, Any]] = []
    submissions = _filter_submissions(
        payload.submissions,
        program_code=payload.program_code,
        course_code=payload.course_code,
        instructor_name=payload.instructor_name,
    )
    for submission in submissions:
        for entry in submission.clo_plo_mapping or []:
            if not isinstance(entry, dict) or not any(
                k in entry for k in alignment_keys
            ):
                continue
            rows.append(
                {
                    "course_code": submission.course_code,
                    "section": submission.section,
                    "clo_code": entry.get("clo_code"),
                    "blooms_level": entry.get("blooms_level"),
                    "ipd_stage": entry.get("ipd_stage"),
                    "assessment_types": entry.get("assessment_types"),
                }
            )
    return rows


def build_institutional_prompt(
    payload: InstitutionalSummaryPayload, summary: Dict[str, Any]
) -> str:
    """Builds a text prompt for an LLM to generate an institution-wide CQI summary."""
    period_label = payload.period.label
    worst_performers = summary.get("worst_performing_clos", [])
    data_lines = [
        f"Institution-Wide Performance Summary for {period_label}",
        f"The institutional attainment threshold is {etl_const.Transformation.INSTITUTIONAL_THRESHOLD * 100:.0f}%.",
        "\nAnalysis of performance gaps has identified the following areas as the most critical challenges across all levels of the institution:",
    ]
    if not worst_performers:
        data_lines.append(
            "\nNo significant performance gaps were identified across the institution. Overall attainment is strong."
        )
    else:
        for item in worst_performers:
            rate = item["mean_attainment_pct"] * 100
            data_lines.append(
                f"- Level: {item['group_name']}, Name: {item['key']}, CLO: {item['clo_code']}. "
                f"Mean Attainment: {rate:.1f}% ({item['record_count']} student records)."
            )
    # NOTE: pedagogical alignment so the VPAA-facing summary can say *why* a
    # CLO is struggling (level, stage, evidence), not only the number.
    alignment = alignment_lines(_alignment_rows(payload))
    if alignment:
        data_lines.append(
            "\nPedagogical alignment for the courses behind these gaps "
            "(Bloom's Taxonomy, I-P-D stage, assessment evidence):"
        )
        data_lines.extend(f"- {line}" for line in alignment_block(alignment))
    instructions = [
        "Based on this institution-wide data, provide a high-level strategic summary for the Vice President for Academic Affairs (VPAA).",
        "1. Identify 1-2 cross-cutting themes or patterns suggested by these performance gaps.",
        "2. Suggest 2-3 strategic, actionable interventions that could be implemented at the institutional, AVP, or departmental level.",
        "3. Frame the recommendations in a way that is suitable for executive review and strategic planning.",
        "4. Where a recommendation touches a CLO, cite its Bloom's level and I-P-D stage so a reviewer can verify the pedagogical alignment.",
    ]
    return (
        "\n".join(instructions)
        + "\n\n<DATA>\n"
        + sanitize_prompt_data("\n".join(data_lines))
        + "\n</DATA>"
    )


def compute_summary_only(payload: InstitutionalSummaryPayload) -> Dict[str, Any]:
    """
    Performs all data aggregation and analysis for an institutional summary
    without making any external AI/LLM calls.
    """
    for submission in payload.submissions:
        submission.attainments = anonymize_students(submission.attainments)

    filtered_submissions = _filter_submissions(
        payload.submissions,
        program_code=payload.program_code,
        course_code=payload.course_code,
        instructor_name=payload.instructor_name,
    )

    department_summary = aggregate_by_department(filtered_submissions)
    program_summary = aggregate_by_program(filtered_submissions)
    avp_group_summary = aggregate_by_avp_group(filtered_submissions)
    by_course = aggregate_by_course(filtered_submissions)
    by_instructor = aggregate_by_instructor(filtered_submissions)

    worst_depts = find_worst_performers(department_summary, "Department")
    worst_progs = find_worst_performers(program_summary, "Program")
    worst_avps = find_worst_performers(avp_group_summary, "AVP Group")

    all_worst = sorted(
        worst_depts + worst_progs + worst_avps,
        key=lambda x: (x["mean_attainment_pct"], -x["record_count"]),
    )

    summary: Dict[str, Any] = {
        "period": payload.period.model_dump(),
        "clo_attainment_rate_pct": _compute_clo_attainment_rate_pct(
            filtered_submissions
        ),
        "department_summary": department_summary,
        "program_summary": program_summary,
        "avp_group_summary": avp_group_summary,
        "by_course": by_course,
        "by_instructor": by_instructor,
        "worst_performing_clos": all_worst[:5],
    }

    active_filters = {
        k: v
        for k, v in (
            ("program_code", _clean_optional_str(payload.program_code)),
            ("course_code", _clean_optional_str(payload.course_code)),
            ("instructor_name", _clean_optional_str(payload.instructor_name)),
        )
        if v is not None
    }
    if active_filters:
        summary["filters"] = active_filters

    return summary


async def generate_institutional_summary(
    payload: InstitutionalSummaryPayload,
) -> Dict[str, Any]:
    """
    Generates a full institutional summary, including data aggregation and
    an AI-powered recommendation.
    """
    summary = compute_summary_only(payload)
    prompt = build_institutional_prompt(payload, summary)
    llm_response = normalize_llm_response(await call_llm_api(prompt))

    is_error = isinstance(llm_response, str) and llm_response.startswith(
        "[LLM API ERROR"
    )
    result = {
        "status": "error" if is_error else "ok",
        "summary": summary,
        "prompt_used": prompt,
        "recommendation": llm_response,
    }
    if is_error:
        result["error"] = llm_response

    return result
