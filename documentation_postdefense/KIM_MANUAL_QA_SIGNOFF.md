# Obelisk Manual QA, Data Accuracy & Sign-Off Sheet

- **Reviewer / Sign-Off Owner:** Kim Ian A. Alconera
- **Target Environment:** Production build (`http://localhost:3001` — **NOT** `next dev`)
- **Demo Account Password:** `password123` (100% synthetic demo accounts & student records)
- **Visual Walkthrough Reference:** [OBELISK_ROLE_UI_WALKTHROUGH.md](./OBELISK_ROLE_UI_WALKTHROUGH.md)
- **QA Date:** `______________________`

> ### Strict Pre-Panel Freeze Rules (Do NOT Violate During Testing)
> 1. **Production Target Only:** Execute QA against the production server (`http://localhost:3001`, built cleanly via `bun run build`)—do not evaluate against `next dev` error overlays or dev-only flags.
> 2. **Zero Sidebar `F##` Regression:** Do **not** re-add legacy `F01`–`F41` sidebar tree dumps; preserve the role-scoped intent workflows (`/workflow/course-attainment`, `/workflow/program-setup`, `/workflow/program-cqi`, `/workflow/escalation`, `/forms/periodic/institutional-review`, `/reports/cqi-institutional`).
> 3. **Zero Palette / Layout Drift:** Do **not** alter the JMCFI institutional theme (Slate-50 canvas, White cards, JMCFI Navy `#1e3a8a` primary CTAs, Emerald completed states, Amber attention alerts, single progress rail per kiosk).
> 4. **Zero Environment File Commits:** Never stage or commit `.env`, `.env.local`, `.env.docker`, `.env.prod`, or local `env.*` files.
> 5. **No Rubber-Stamping:** Every `[ ]` item and `NUM-01`–`NUM-08` row requires **live observed screen values** recorded by hand during execution. Leave an explicit discrepancy note in Part 3 for any variance or failure.

---

## End-to-End OBELISK Institutional Process Flow (PDCA & Approval Chain)

```text
+--------------------------------------------------------------------------------------+
| [1. Program Setup (Program Chair)] — PLAN                                            |
| Route: /workflow/program-setup (program_chair@jmcfi.edu.ph)                          |
| Context Gate: Program + Term required (hasProgramTerm)                               |
| Steps: 1. PLOs (>=70% floor) -> 2. Curriculum Map -> 3. Targets/Rubrics -> 4. Cal.   |
| Approval Gate: PLO structural edits gated to Dean; Curriculum Map approved by Chair. |
+--------------------------------------------------------------------------------------+
                                           |
                                           v
+--------------------------------------------------------------------------------------+
| [2. Course Execution (Faculty)] — DO / CHECK / ACT                                   |
| Route: /workflow/course-attainment (faculty1@... / faculty@...)                      |
| Slow-Unravel Gate: Select Assigned Class Section Card (strict per-faculty isolation) |
| Steps: 1. Verify CLOs & PLO Map                                                      |
|        2. Download .xlsx Template -> Upload Workbook (rejects PLO99 HTTP 400;        |
|           snapshots effectiveCloPloMapping per ComputationRun, flags F01 variances)  |
|   [LOCK: Steps 3 & 4 locked until ComputationRun exists]                             |
|        3. Attainment & CAR (Assessed Students formula; Faculty sign-off -> Chair)    |
|        4. At-Risk Remediation (named students; flags clear ONLY when fully approved)  |
+--------------------------------------------------------------------------------------+
                                           |
                                           v
+--------------------------------------------------------------------------------------+
| [3. Program PLO & CQI Cycle (Program Chair)] — CHECK / ACT                           |
| Route: /workflow/program-cqi (program_chair@jmcfi.edu.ph)                            |
| Run Gate: Step 1 locked ("No course runs yet") until >=1 ComputationRun uploaded     |
| Steps: 1. Program PLO Summary (0.70*Direct + 0.30*Indirect + Student Breakdown)      |
|        2. Year-Level Cohort Tracking (Y1-Y4)  <--- APPROVAL PREREQUISITE             |
|        3. PLO Gap Analysis   4. CQI Action Plan & AI   5. CTL Review                 |
|   [GATE: Step 6 APAR shows "Needs Cohort Approval" until Step 2 is Approved]         |
|        6. Annual Program Assessment Report (APAR) (Chair -> Dean -> VPAA)            |
+--------------------------------------------------------------------------------------+
                                           |
                                           v
+--------------------------------------------------------------------------------------+
| [4. College Escalation (Dean)] — ACT                                                 |
| Route: /workflow/escalation (dean@jmcfi.edu.ph)                                      |
| Steps: 1. College PAC PEO Validation ("Pull Upstream Data" + Dean Digital Sign-Off)  |
|        2. Systemic Gap Escalation (3/3 approved cohort cycles trigger)               |
|   [GATE: Step 3 CAPA Plan locked until Step 2 Systemic Gap Escalation is Approved]   |
|        3. CAPA Plan   4. Assessment Budget   5. Resource Monitoring                  |
+--------------------------------------------------------------------------------------+
                                           |
                                           v
+--------------------------------------------------------------------------------------+
| [5. Institutional Assurance (AQAU)] — AUDIT & QMR REVIEW                             |
| Route: /forms/periodic/institutional-review (aqau@jmcfi.edu.ph)                      |
| Pull Gate: "Pull Program Reviews" aggregates APAR, CTL & CAPA (read-only upstream)   |
| UI: 4-Card Exception KPI Strip + 3 Tabs (Needs Attention Only sorting)               |
| Approval Gate: AQAU Digital Sign-Off -> VPAA Final Approval                          |
+--------------------------------------------------------------------------------------+
                                           |
                                           v
+--------------------------------------------------------------------------------------+
| [6. Executive Governance (VPAA)] — EXECUTIVE REPORTING                               |
| Route: /reports/cqi-institutional (vpaa@jmcfi.edu.ph)                                |
| UI: Unified 4-Select Filter Bar (Term / Program / Subject / Instructor)              |
|     + 4-Card KPI Strip + 0-100% Grouped CLO/PLO Charts (70% floor) + Cycle Deltas    |
| Governance Lock: Deterministic stats always DB-backed; AI Narrative = VPAA-ONLY        |
| Output: Board / Accreditation Export PDF                                             |
+--------------------------------------------------------------------------------------+
```

---

## Part 1 — Sequential Flow, Multi-Faculty Isolation & Clarity Checklist

### Stage 1: Program Outcomes & Setup (`program_chair@jmcfi.edu.ph`)
- [ ] Sign in as `program_chair@jmcfi.edu.ph` (`password123`) and verify redirect to `/dashboard` produces **zero `500` network errors** (`LiveExecutiveKpiStrip` degrades gracefully if no summary exists).
- [ ] Open **Program Outcomes & Setup** (`/workflow/program-setup`) and confirm selecting `Program` (`BSIT`) + `Academic Term` (`2025-2026 — 1st Semester`) inside `Academic Context` unlocks Steps 2–4 cleanly while preserving context across all tabs.
- [ ] Confirm `Active PLOs` lists `PLO1`–`PLO13` with canonical `70%` attainment targets (`>=70%` institutional floor).
- [ ] Step sequentially through all 4 steps (`1. Program Outcomes (PLOs)` -> `2. Curriculum Map & Alignment` -> `3. Target Setting (>=70%) & Rubrics` -> `4. Assessment Calendar`) using the single primary Navy CTA (`Continue to ...`) and confirm **zero `403` Forbidden responses** and zero broken route transitions.

### Stage 2: Single-Faculty Course Attainment & Remediation (`faculty1@jmcfi.edu.ph` & `faculty@jmcfi.edu.ph`)
- [ ] Sign in as `faculty1@jmcfi.edu.ph` (`Prof. Alan Turing`), navigate to **Course Attainment & Reporting** (`/workflow/course-attainment`), and confirm landing shows **Select a Class Section** cards (`IT 102 · Section 1B · Needs Upload`) rather than an immediate blank form wall.
- [ ] Open `IT 102` and add `CLO6` inside **Verify CLOs & Map**, then download the pre-filled `.xlsx` template (`Download Template (.xlsx)`). Open the downloaded `.xlsx` and confirm `SETUP`, `Direct CLO`, `Indirect CLO`, and `Dashboard` dynamically expand to include `CLO6` with zero `#REF!` / `#DIV/0!` errors.
- [ ] Test invalid mapping defense: edit a `Mapped PLO(s)` cell in a test workbook to `PLO99` and trigger preview/upload via `SETUP Auto-Map`; confirm OBELISK cleanly rejects `PLO99` with **`HTTP 400`** naming valid BSIT PLOs (`InvalidPloCodeError`).
- [ ] Upload a valid workbook containing a deliberate non-breaking `CLO–PLO` variance vs. baseline; verify OBELISK accepts the run, snapshots `effectiveCloPloMapping` inside `ComputationRun.etlSnapshotJson`, displays a non-blocking **F01 variance flag**, and does **not** mutate canonical `CloToPloMap` until Program Chair approval.
- [ ] Sign in as `faculty@jmcfi.edu.ph` (`Prof. Juan Dela Cruz`), open `IT 101 · Y1 · 2025-2026 1st Semester` (`At-Risk Action Needed`), open **Step 3 (`Attainment & CAR`)**, and confirm:
  - Dr. Murcia's metric renders verbatim as **`CLO Attainment Rate — % of Assessed Students Meeting CLO Target (Default >=70%; equals Enrolled at 100% completeness)`**.
  - `At-Risk Students` (`10`) displays distinctly from total CLO flags (`39 flags`) shown on Step 4.
- [ ] Open **Step 4 (`At-Risk Remediation`)**, verify students appear by **human-readable full name and student code** (`Bautista, Noel DEMO-104`, `Cruz, Liza DEMO-103`, etc.—**zero raw database UUIDs**), enter an intervention, submit, and confirm the amber at-risk badge remains active (`Their at-risk flag is cleared only once the form is fully approved`) until final approval completes.

### Stage 3: Multi-Faculty Isolation & Program Chair Cross-Section Visibility (`faculty@jmcfi.edu.ph` vs. `faculty1@jmcfi.edu.ph` vs. `program_chair@jmcfi.edu.ph`)
- [ ] Verify **`faculty@jmcfi.edu.ph` (`Prof. Juan Dela Cruz`, `IT 101`)** and **`faculty1@jmcfi.edu.ph` (`Prof. Alan Turing`, `IT 102`)** see **strictly their own assigned class sections** on `/workflow/course-attainment` and `My Submissions`—neither instructor can view, edit, or overwrite the other's class records, `ComputationRun` snapshots, CAR drafts, or remediation records.
- [ ] Confirm that when both instructors upload class sections (even with different custom `SETUP` PLO mappings across sections/terms), each section's `ComputationRun` stays strictly isolated to its `(classSectionId, termId, facultyId)` without overwriting the other instructor's run or canonical `CloToPloMap`.
- [ ] Sign in as **`program_chair@jmcfi.edu.ph`** and confirm the Program Chair sees **all uploaded sections across both instructors** inside `Pending Approvals`, `Program PLO Summary`, `Year-Level Cohort Tracking`, and `PLO Gap Analysis`, with explicit **instructor and section attribution** on every row (never merged anonymously).

### Stage 4: Data Clarity & Non-Confusing UX Checks (Zero Ambiguity Audit)
- [ ] Inspect tables across Faculty, Chair, and Dean screens and confirm **every column uses plain-English headers with hover tooltips** (`Exam/Quiz (%)`, `Rubric Project (%)`, `Performance Task (%)`, `Portfolio (%)`, `Relevance 4-5 Count`, `Relevance Ratings (n)`, `Relevance %`, `Program Average`, `Cohorts Not Met`)—with zero raw manual shorthand (`R n₄+n₅`, `% A+SA`) or exposed database UUIDs.
- [ ] Verify **unique at-risk student headcount** vs. **total below-70% CLO flags** (`10 students · 39 flags`) are explicitly distinguished wherever both numbers appear so reviewers never confuse headcount with flag count.
- [ ] Confirm **`View Manual Guide & Formulas (1)`** and **`Preview Official Form Document`** start collapsed by default so static WIN-OBE instructions never intermix with editable table rows.
- [ ] Attempt to submit/save an incomplete required form field (e.g., blank required `College Action` / decision dropdown on `F38`); confirm red field-level highlight styling, inline guidance message, and automatic scroll to the offending input.

### Stage 5: Program PLO & CQI Cycle (`program_chair@jmcfi.edu.ph`)
- [ ] On `/workflow/program-cqi`, select a term with **0 uploaded course runs** (`2026-2027 — 1st Semester`); confirm Step 1 (`Program PLO Summary`) locks cleanly (`Program PLO Summary is locked — No course runs yet`) rather than crashing.
- [ ] Switch to `BSIT · 2025-2026 — 1st Semester` and confirm Steps 1–5 unlock cleanly while Step 6 displays the amber **`Annual Program Report (APAR) [Needs Cohort Approval]`** prerequisite gate whenever Step 2 (`Year-Level Cohort Tracking`) is not yet approved.
- [ ] Open `Program Attainment Mini-Report (PDF)` export from `Program PLO Summary` and verify layout cleanliness (1–2 pages, humanized pills, Program Chair + Dean signature blocks) matching on-screen values.

### Stage 6: College Validation & Escalation (`dean@jmcfi.edu.ph`)
- [ ] Sign in as `dean@jmcfi.edu.ph`, open **College Validation & Escalation** (`/workflow/escalation`), select `BSIT · 2025-2026 — 1st Semester`, click **`Pull Upstream Data`** on `F38` (`College PAC PEO Validation Summary`), and confirm upstream PAC entries populate cleanly under `PEO1`–`PEO4`.
- [ ] Confirm `Step 3 — CAPA Plan` (`F40`) enforces the **`Systemic Gap Escalation -> CAPA`** prerequisite lock until `Step 2 — Systemic Gap Escalation` (`F39`) is approved.
- [ ] Confirm `Certification` / `Approval & Signatures` displays 4 role-bound signature cards where **only `Prepared by (College Dean)`** allows checkbox sign-off for `dean@jmcfi.edu.ph`, while `Committee Chair`, `VPAA`, and `School President` checkboxes stay locked until routed.

### Stage 7: Institutional Review (`aqau@jmcfi.edu.ph`) & Executive CQI Report (`vpaa@jmcfi.edu.ph`)
- [ ] Sign in as `aqau@jmcfi.edu.ph` and verify `/dashboard` and **Institutional Review (F41)** (`/forms/periodic/institutional-review`) load with zero `500` errors, showing the unclipped **4-card Executive KPI Exception Strip** and **3-tab oversight layout**.
- [ ] Confirm `Program Compliance & Attainment` sorts flagged/missing programs first (`Program 1`–`Program 4` + `BSIT Active CAPA plan on file`), respects **`Needs Attention Only`** filtering, and updates cleanly via **`Pull Program Reviews`** without manual program data entry.
- [ ] Verify `Generate AI narrative` is **hidden / unavailable** for non-VPAA roles (`Faculty`, `Program Chair`, `Dean`, `AQAU`).
- [ ] Sign in as `vpaa@jmcfi.edu.ph`, open **CQI Institutional Report** (`/reports/cqi-institutional`), test the single unified 4-select filter bar (`Academic Term`, `Program`, `Subject / Course`, `Instructor`), confirm grouped `0–100%` CLO & PLO charts display with the red dashed **`70% floor`** line, confirm **`Generate AI narrative`** is enabled exclusively for VPAA, and verify **`Export PDF`** succeeds cleanly.

---

## Part 2 — Numerical & Formula Audit Table

> Fill in every **Observed Value on Screen** verbatim from the live production UI before checking `[ ] Confirmed`.

| Audit ID | Role & Screen | Target Metric / Formula Check | Reference Baseline / Formula | Observed Value on Screen | Variance / Notes | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`NUM-01`** | Faculty Step 3 (`IT 101 Y1 · 2025-2026 1st Sem`) | `CLO Attainment Rate` (`Assessed Students` denominator) | `22%` | `________________` | `____________________` | `[ ] Confirmed` |
| **`NUM-02`** | Faculty Step 3 (`IT 101 Y1 · 2025-2026 1st Sem`) | `Mean Composite Attainment (%)` & `CLOs Below Benchmark` | `65.1%` / `4` of `5` CLOs | `________________` | `____________________` | `[ ] Confirmed` |
| **`NUM-03`** | Faculty Steps 3 & 4 (`IT 101 Y1 · 2025-2026 1st Sem`) | `Unique At-Risk Students` vs. `Total Below-70% CLO Flags` | `10` students vs. `39` CLO flags | `________________` | `____________________` | `[ ] Confirmed` |
| **`NUM-04`** | Program Chair (`Program PLO Summary` + Mini-Report PDF) | Hand-verified `PLO3` weighted composite (`0.70 * Direct + 0.30 * Indirect`) | UI % == PDF % == Hand Calc (`2 dp`) | UI: `______` / PDF: `______` / Calc: `______` | `____________________` | `[ ] Confirmed` |
| **`NUM-05`** | Program Chair (`Step 3 — PLO Gap Analysis` · `BSIT 2025-2026`) | Cross-cohort `Program Average` values | `PLO1: 69.2%`, `PLO10: 73.45%` | `________________` | `____________________` | `[ ] Confirmed` |
| **`NUM-06`** | Program Chair Rollup (`BSIT` across uploaded sections) | Multi-instructor sum reconciliation (sections & student counts without double-counting) | Chair Section Count == Sum of Uploaded Faculty Sections; Student Sum Exact | Sections: `____` / Students: `____` | `____________________` | `[ ] Confirmed` |
| **`NUM-07`** | AQAU (`Institutional Review F41` · `2025-2026 1st Sem`) | `CQI Loop Status` & `Escalation & CAPA Alerts` | `5 Closed / 10 Open (33%)` · `1 Active` | `________________` | `____________________` | `[ ] Confirmed` |
| **`NUM-08`** | VPAA (`CQI Institutional Report` · `2025-2026 1st Sem`) | Population, Composite, Floor Compliance, At-Risk & Chart Axes | `40` Enrolled / `40` Assessed · `72.60%` Mean · `27 of 40` >=70% · `25 of 40 (62.50%)` At-Risk · Charts bounded `0–100%` w/ `70% floor` | Pop: `____` / Mean: `____` / Floor: `____` / At-Risk: `____` / Axis: `0-100%` | `____________________` | `[ ] Confirmed` |

---

## Part 3 — Final Tester Sign-Off & Discrepancy Log

### Final Verdict
- `[ ] APPROVED FOR PANEL CHECK-IN` — All 7 stages, multi-faculty isolation checks, non-ambiguous UI checks, and `NUM-01`–`NUM-08` reconciliations passed on production build (`http://localhost:3001`).
- `[ ] NEEDS FIXES BEFORE PANEL` — One or more behavioral or numerical discrepancies recorded below must be resolved first.

### Discrepancy Log *(Leave blank if "Approved for Panel Check-In")*
1. `Stage / ID: ________ | Description: ______________________________________________________________`
2. `Stage / ID: ________ | Description: ______________________________________________________________`
3. `Stage / ID: ________ | Description: ______________________________________________________________`

### Sign-Off Attestation

| Field | Entry |
| :--- | :--- |
| **Tester Full Name** | **Kim Ian A. Alconera** |
| **Signature** | `________________________________________` |
| **Initials** | `____________` |
| **Date & Time Completed** | `________________________________________` |
| **Production Build Checked** | `http://localhost:3001` (`[ ] Confirmed Not Dev Server`) |
