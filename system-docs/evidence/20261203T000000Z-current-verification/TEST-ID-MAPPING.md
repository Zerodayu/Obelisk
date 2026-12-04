# Test-ID mapping / cleanup

## Unit

- `UT001`, `UT005`, `UT006`, `UT010`, `UT011`, `UT012`, `UT014`, `UT015`, `UT007–009` → appendix `TC-UT001`, `TC-UT002`, … `TC-UT015`.
- `UT011` → `TC-UT011`; `UT012` → `TC-UT012`.
- `TC-UT013` / `UT013`: manuscript says not implemented/deferred; current code stores UTC and displays viewer-local time; no Asia/Manila pinning.

## Integration

- `IT-001`–`IT-012` → appendix `TC-IT-001`–`TC-IT-012` where applicable.
- `IT-008`, `IT-010`, `IT-011`, `IT-012`.
- `TC-01`–`TC-11` in §4.10.2 are separate end-to-end cases, not `TC-UT`, `TC-IT`, `TC-ST`, or `TC-AI` IDs.

## System

- `ST-F001`, `ST-F002`, `ST-F004`, `ST-F006`, `ST-F007`, `ST-F008`, `ST-F009`, `ST-F010` → `ST-F-001`, `ST-F-002`, `ST-F-004`, `ST-F-006`, `ST-F-007`, `ST-F-008`, `ST-F-009`, `ST-F-010`; appendix `TC-ST-F*`.
- `ST-NF001`, `002`, `004`, `005`, `006`, `007`, `008`, `009` → `ST-NF-001`, `ST-NF-002`, `ST-NF-004`, `ST-NF-005`, `ST-NF-006`, `ST-NF-007`, `ST-NF-008`, `ST-NF-009`; appendix `TC-ST-NF*`.
- `ST-AI001`–`ST-AI007` → appendix `TC-ST-AI001`–`TC-ST-AI007`; requirement text uses `ST-AI...`; `TC-08` separate.
- `TC-ST-F`, `TC-ST-NF`, `TC-ST-AI` appendix IDs are not same as short matrix IDs.

## F-number corrections

Manuscript-consistent wording is simply stable title/code. If using one F-map, verify against `# FINAL MANU(CLEAN)` and current repo:

- Class record → not `F07` in current repo; stable `clo_raw_data`.
- Curriculum Map → not `F01` in current repo; stable `curriculum_map`.
- CAR → stable `course_assessment_report`.
- PLO summary → stable `plo_attainment_summary`.
- Gap analysis → stable `plo_gap_analysis`.
- CTL → stable `closing_the_loop`.
- Cohort Tracking → stable `cohort_tracking`.

**Forms wording:** `All 37 in-scope WIN-OBE forms are implemented.` Do not add current-repo 41-form wording in this manuscript.
