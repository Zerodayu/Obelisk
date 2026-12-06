# Obelisk User Interface & Role Workflow Walkthrough Guide

**Purpose:** Dual-use **QA Visual Verification Checklist** and **Live Panel Demo Script** covering the complete JMCFI Outcomes-Based Education (OBE) assessment lifecycle—from instructor class-record upload up to VPAA institutional reporting.

**Capture Context:** Verified against the running Obelisk application (`http://localhost:3001`) at `1440x900` desktop viewport (`08` captured at `1440x2250` to include both the step rail and cohort gap matrix) using synthetic demo accounts (`password123`).

---

## Section 1 — Visual Architecture & Design Principles

Obelisk's interface applies seven core UX & governance patterns across every role workspace so instructors, chairs, deans, and executive reviewers only see the controls relevant to their current decision:

1. **Three-Tier Executive Hierarchy (`Faculty -> Chair / Dean -> AQAU / VPAA`)**
   - **Operational Execution Tier (Faculty):** Centered on assigned class sections (`/workflow/course-attainment`), walking one course and one section at a time through outcomes verification, Excel workbook ingestion, CAR review, and student-level remediation.
   - **Program & College Governance Tier (Program Chair & Dean):** Centered on shared Academic Context (`Program` + `Academic Term`) so PLOs, cohort tracking, gap analysis, CAPA escalations, and PAC validations stay aligned across every downstream form (`/workflow/program-setup`, `/workflow/program-cqi`, `/workflow/escalation`).
   - **Institutional Assurance Tier (AQAU & VPAA):** Exception-first executive dashboards and canonical multi-tab reviews (`/forms/periodic/institutional-review`, `/reports/cqi-institutional`) pulling directly from upstream program submissions with zero duplicate manual re-entry.

2. **Progressive "Slow Unravel" Class-First Entry**
   - Faculty do not start on an empty wall of blank forms. `/workflow/course-attainment` opens on a **Select a Class Section** card grid (`IT 102`, `IT 101`, etc.) with semantic readiness pills (`Needs Upload`, `At-Risk Action Needed`).
   - Selecting a class card dynamically unravels the single active context strip, linear step rail, and active step panel—keeping mid-cycle, perception survey, OJT, and capstone forms tucked inside a secondary bottom accordion (`Need to file Mid-Cycle, Perception Survey, OJT, or Capstone forms?`).

3. **Single Unified Progress Track & Single-CTA Rule**
   - Multi-step kiosks render **one unified progress rail** (completed steps marked in emerald, active step in JMCFI Navy `#1e3a8a`, prerequisite-locked steps grayed with lock icons, and remediation alerts surfaced in amber) instead of stacked double steppers.
   - Each step exposes **one primary Navy CTA button** (`Continue to Download & Upload Record >`, `Continue to Curriculum Map & Alignment ->`, `Continue to CQI Action Plan & AI >`) paired only with subordinate outline navigation (`< Previous: ...`) so users never face competing "Next" actions.

4. **Plain-English Table Headers & Live Row Calculations**
   - Cryptic manual column shorthand is replaced with plain-English column labels (`Exam/Quiz (%)`, `Rubric Project (%)`, `Performance Task (%)`, `Portfolio (%)`, `Program Average`, `Cohorts Not Met`, `Relevance Ratings (n)`, `Relevance %`) paired with hover info tooltips and auto-computed summary metrics (e.g., Dr. Murcia's canonical `CLO Attainment Rate — % of Assessed Students Meeting CLO Target (Default >=70%; equals Enrolled at 100% completeness)`).

5. **Collapsible Manual Guides & Printable Document Previews**
   - Reference rubrics, WIN-OBE formulas, and printable full-form previews sit inside collapsed accordions (`View Manual Guide & Formulas (1)`, `Preview Official Form Document`) rather than cluttering active data-entry screens above the fold.

6. **Red Field-Level Validation Highlights**
   - Required inputs, missing endorsements, and out-of-range attainment entries highlight directly at field level using destructive red styling (`ERROR_INPUT_CLASS` / red border & accent KPI callouts on overdue or incomplete compliance cards) before submission is permitted.

7. **Role-Authenticated Digital Signature Checkboxes**
   - Every certifiable form renders structured **Certification** cards bound to the signed-in role (`Prepared by (Faculty)`, `Reviewed by (Program Chair)`, `Prepared by (College Dean)`, `Endorsed by (Concerned AVP and VPAA)`, `Approved by (School President)`). Only the matching role's sign-off checkbox activates for the current user (`Check to confirm preparer digital sign-off (auto-stamped on submit)`), while downstream approver checkboxes remain locked (`Awaiting ... review & digital sign-off`) until routed.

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

## Section 2 — Step-by-Step Walkthrough by Role (`Faculty -> Program Chair -> Dean -> AQAU -> VPAA`)

### Step 01 — Authentication & Role Entry

- **Screen & Route:** Login Portal — `http://localhost:3001/login`
- **Screenshot:**

![Step 01 — Login Portal and Quick Demo Sign-In](./ui-walkthrough-assets/01-login-and-role-entry.png)

- **What the User Sees (Visual Layout & Cues):**
  - Clean centered authentication card (`Login to Obelisk`) on a soft Slate canvas with institutional JMCFI Navy primary buttons (`Continue with Google` and `Continue with Email`).
  - Email and Password fields with inline validation support.
  - Below the main CTA sits the development/demo helper box: `Quick Demo Sign-In (Dev Only · password: password123)` with six one-click role buttons (`Faculty`, `Faculty 2`, `Program Chair`, `Dean`, `AQAU`, `VPAA`).
- **Exact Action to Perform:**
  - Click a **Quick Demo Sign-In** role button (e.g., `Faculty 2` / `faculty1@jmcfi.edu.ph` for a fresh un-uploaded section, or `Faculty` / `faculty@jmcfi.edu.ph` for pre-computed attainment), or enter institutional credentials manually and click `Continue with Email`.
- **System Automation & Governance Behind the Scenes:**
  - Clicking a Quick Demo button invokes `signInWithEmail` with the mapped institutional demo email and `DEV_ACCOUNT_PASSWORD` (`password123`), establishes the BetterAuth session cookie, populates role claims in `userAtom`, and redirects to the user's landing workspace while loading role-scoped sidebar navigation (`config/navigation.ts`).

---

### Step 02 — Faculty: Class-First Section Selector

- **Screen & Route:** Faculty Workspace — **Course Attainment & Reporting** (`/workflow/course-attainment`) · Account shown: `faculty1@jmcfi.edu.ph` (`Prof. Alan Turing`)
- **Screenshot:**

![Step 02 — Faculty Class-First Section Cards](./ui-walkthrough-assets/02-faculty-class-selector.png)

- **What the User Sees (Visual Layout & Cues):**
  - Minimal 3-item faculty sidebar (`Dashboard`, `Course Attainment & Reporting`, `CLO Management`, `My Submissions`) and clean header bar (`No context selected`).
  - A **Select a Class Section** white surface panel containing individual class section cards (`IT 102 · Computer Programming 1 · Section 1B · 2026-2027 1st Semester`) displaying course badge, readiness pill (`Needs Upload` for un-uploaded sections; `At-Risk Action Needed (N)` when flagged students exist), status hint (`Pending workbook`), `Open ->` cue, and `+ Add Class Section` action.
- **Exact Action to Perform:**
  - Click the `IT 102 — Computer Programming 1` section card (or click `+ Add Class Section` if teaching a new section not yet listed).
- **System Automation & Governance Behind the Scenes:**
  - Hydrates section metadata (`programId`, `termId`, `courseId`, `sectionId`) into global context atoms (`InsideKioskContext`), checks whether any `ComputationRun` or `AtRisk` flags exist for each assigned class section, and opens the 4-step workflow strictly scoped to that chosen section—preventing cross-section upload errors.

---

### Step 03 — Faculty Step 1: Verify CLOs & PLO Mapping

- **Screen & Route:** Faculty Workspace — `/workflow/course-attainment` (Step 1 active for `IT 102 · Section 1B`)
- **Screenshot:**

![Step 03 — Faculty Step 1: Verify CLOs & PLO Mapping](./ui-walkthrough-assets/03-faculty-step1-outcomes.png)

- **What the User Sees (Visual Layout & Cues):**
  - Top active class context pill (`IT 102 · Computer Programming 1 · Section 1B · 2026-2027 1st Semester · Prof. Alan Turing`) with `Refresh` and `<- Switch Class`.
  - Unified 4-step rail: **Step 1 (`Verify CLOs & Map`)** active in Navy, **Step 2 (`Download & Upload Record`)** clickable, and **Steps 3–4 (`Attainment & CAR`, `At-Risk Remediation`)** locked until a class record upload succeeds.
  - Sub-tabs `Course CLOs (5)` (`CLO1`–`CLO5` statements with `Edit` / `Delete` and `+ Add CLO`) and `CLO–PLO Connections (8)`, plus a `Full Page` escape link, **one primary Navy CTA** (`Continue to Download & Upload Record >`), and a bottom collapsed drawer (`Need to file Mid-Cycle, Perception Survey, OJT, or Capstone forms?`).
- **Exact Action to Perform:**
  - Review the syllabus-aligned `CLO1`–`CLO5` statements, toggle `CLO–PLO Connections (8)` if mapping weights need confirmation, then click **`Continue to Download & Upload Record >`**.
- **System Automation & Governance Behind the Scenes:**
  - Ensures every CLO uploaded in Step 2 maps cleanly to canonical Program Learning Outcomes (`PLO` IDs) defined by the Program Chair so upstream `ComputationRun` rollups propagate accurately without orphan outcomes.

---

### Step 04 — Faculty Step 2: Download Pre-Filled Template & Upload Class Record

- **Screen & Route:** Faculty Workspace — `/workflow/course-attainment` (Step 2 active for `IT 102 · Section 1B`)
- **Screenshot:**

![Step 04 — Faculty Step 2: Download Pre-Filled .xlsx Template & Upload Class Record](./ui-walkthrough-assets/04-faculty-step2-upload.png)

- **What the User Sees (Visual Layout & Cues):**
  - Step 1 (`Verify CLOs & Map`) turns emerald with a checkmark; Step 2 (`Download & Upload Record`) becomes the active Navy pill.
  - Inside the Step 2 panel sits a structured **3-step checklist accordion**:
    1. `1 Download Pre-Filled Template (.xlsx)` with a one-click `Download Template (.xlsx)` button.
    2. `2 Upload Filled Workbook` (`Active` badge) featuring a drag-and-drop / `Browse` zone accepting `.xlsx`, `.xls`, `.csv`, or `.tsv` workbooks, paired with `Upload via SETUP Auto-Map` and `Upload & Process >`.
    3. `3 Confirm & Save Attainment Records` (auto-expands once workbook parsing completes).
  - Subordinate `< Previous: Verify CLOs & Map` outline button below.
- **Exact Action to Perform:**
  - Click `Download Template (.xlsx)` if starting a fresh gradebook, or drop the completed JMCFI class record file into the upload box and click **`Upload & Process >`** (or `Upload via SETUP Auto-Map` to parse spreadsheet `SETUP` sheets automatically), then review parsed totals in checklist item 3 to commit.
- **System Automation & Governance Behind the Scenes:**
  - Server-side workbook ingestion parses raw assessment scores against `>=70%` attainment floors (`70/30` direct/indirect thresholds where applicable), verifies section/term match, writes an immutable **`ComputationRun` snapshot** and per-student CLO attainment records, and immediately unlocks Steps 3 and 4.

---

### Step 05 — Faculty Step 3: Section Attainment Summary & CAR

- **Screen & Route:** Faculty Workspace — `/workflow/course-attainment` (Step 3 active · Account shown: `faculty@jmcfi.edu.ph` · `IT 101 — Introduction to Computing · Section Y1 · 2025-2026 1st Semester`) *(Shown on `IT 101` with an active `ComputationRun`)*
- **Screenshot:**

![Step 05 — Faculty Step 3: Section Attainment Summary & CAR](./ui-walkthrough-assets/05-faculty-step3-attainment-car.png)

- **What the User Sees (Visual Layout & Cues):**
  - Active class banner displays an amber status pill **`At-Risk Action Needed (10)`**; Steps 1–2 show emerald completion pills, Step 3 (`Attainment & CAR`) is highlighted in Navy with a `Computation Run Active` pill, and Step 4 highlights amber (`At-Risk Remediation · 10 students · 39 flags`).
  - Toggle pills switch between **`CLO Attainment Summary`** and **`Course Assessment Report`**, alongside an `Export Mini-Report PDF` button and `Draft · Step 1 of 1` / `Submit for approval` workflow header.
  - Top KPI summary displays:
    - `Mean Composite Attainment (%)`: `65.1%`
    - **`CLO Attainment Rate — % of Assessed Students Meeting CLO Target (Default >=70%; equals Enrolled at 100% completeness)`**: `22%`
    - `At-Risk Students`: `10` (unique affected students, distinct from `39 CLO flags` on Step 4)
  - Plain-English **Attainment Table** (`CLO1`–`CLO5` across `Exam/Quiz (%)`, `Rubric Project (%)`, `Performance Task (%)`, `Portfolio (%)`), `Cohort Average (65.1%)`, `CLOs Below Benchmark (4)`, `CLOs Assessed (5)`, and **`2. Attainment Level Summary`** rubric (`Exceptional`, `Proficient · MET`, `Basic`, `Below Basic · NOT MET`).
  - Bottom **`Certification`** cards (`Prepared by (Faculty)` editable sign-off checkbox vs. locked `Reviewed by (Program Chair)`), `Review & Submit` panel (`CHECK · 5 years retention · 4 weeks post-term`), collapsed `Preview Official Form Document`, and `Next: At-Risk Remediation >`.
- **Exact Action to Perform:**
  - Inspect computed CLO attainment metrics and rubric tiers, check the `Prepared by (Faculty)` digital sign-off checkbox, click **`Submit for approval`** (or switch to `Course Assessment Report` to record narrative observations first), then advance via **`Next: At-Risk Remediation >`**.
- **System Automation & Governance Behind the Scenes:**
  - Enforces **Dr. Murcia's `Assessed Students` denominator formula** so absent/ungraded gaps cannot artificially inflate pass rates, reconciles unique at-risk student counts (`10`) separately from total CLO-flag occurrences (`39`), locks all form fields cleanly behind the persisted `ComputationRun` snapshot, and initializes a `Program Chair` approval chain on submission.

---

### Step 06 — Faculty Step 4: At-Risk Student Remediation (Action-Taken Record)

- **Screen & Route:** Faculty Workspace — `/workflow/course-attainment` (Step 4 active · `IT 101 · Y1 · 2025-2026 1st Semester`)
- **Screenshot:**

![Step 06 — Faculty Step 4: At-Risk Student Remediation](./ui-walkthrough-assets/06-faculty-step4-remediation.png)

- **What the User Sees (Visual Layout & Cues):**
  - Steps 1–3 appear completed in emerald; Step 4 shows the amber warning icon **`At-Risk Remediation · 10 students · 39 flags`**.
  - Header shows `Draft · Step 1 of 4`, `Approval details v`, `Submit for approval`, and `Open Dedicated Screen`.
  - **`At-Risk Students Covered`** checklist lists every flagged student by **human-readable full name and student code** (`Bautista, Noel DEMO-104`, `Cruz, Liza DEMO-103`, `Dela Cruz, Jomar DEMO-108`, ..., `Santos, Ana DEMO-101`) with each student's exact failing CLOs inline (e.g., `CLO5, CLO4, CLO3, CLO2, CLO1 — Below 70% on CLO5; ...`).
  - Below lies the **`Action Taken`** card containing the `Intervention` narrative field (`Re-generate`, `Save Changes`) and `< Previous: Attainment & CAR`.
- **Exact Action to Perform:**
  - Check each student included in the coaching/re-assessment intervention, enter concrete remediation dates and supplemental activities in **`Intervention`**, click **`Save Changes`**, and click **`Submit for approval`**.
- **System Automation & Governance Behind the Scenes:**
  - Prevents anonymous or count-only remediation claims by tying interventions directly to individual student IDs from the `ComputationRun`. **Important governance lock:** `Their at-risk flag is cleared only once the form is fully approved` across the multi-step approval chain (`Step 1 of 4`), ensuring verified closure rather than premature flag dismissal.

---

### Step 07 — Program Chair: Program Outcomes & Setup

- **Screen & Route:** Program Chair Workspace — **Program Outcomes & Setup** (`/workflow/program-setup`) · Account: `program_chair@jmcfi.edu.ph` (`Program Chair User`)
- **Screenshot:**

![Step 07 — Program Chair: Program Outcomes & Setup](./ui-walkthrough-assets/07-chair-outcomes-setup.png)

- **What the User Sees (Visual Layout & Cues):**
  - Unified **`Academic Context`** card (`Shared by every form — pick once and all forms inherit it`): `BSIT` + `2025-2026 — 1st Semester`.
  - Linear 4-step rail: **`1 Program Outcomes (PLOs)`** active in Navy, with completed emerald pills for steps 2–4 (`Curriculum Map & Alignment`, `Target Setting (>=70%) & Rubrics`, `Assessment Calendar`).
  - **`Active PLOs`** table displaying canonical `PLO1`–`PLO13` statements (`Target: 70%`), a **`PLO Proposals`** section with `+ Propose PLO`, and **one primary Navy CTA** (`Continue to Curriculum Map & Alignment ->`).
- **Exact Action to Perform:**
  - Verify `BSIT` and target term in `Academic Context`, review `Active PLOs` (or click `+ Propose PLO` to submit a new outcome proposal to the Dean), and click **`Continue to Curriculum Map & Alignment ->`** to step sequentially through curriculum alignment, target rubrics, and assessment scheduling.
- **System Automation & Governance Behind the Scenes:**
  - Propagates `selectedProgramIdAtom` and `selectedTermIdAtom` across all 4 setup sub-forms automatically; enforces the institutional `>=70%` attainment floor rule; and gates any structural PLO modification behind Dean endorsement rather than allowing silent inline edits to historical outcomes.

---

### Step 08 — Program Chair: Program PLO & CQI Cycle

- **Screen & Route:** Program Chair Workspace — **Program PLO & CQI Cycle** (`/workflow/program-cqi`) · Context: `BSIT · 2025-2026 — 1st Semester`
- **Screenshot:**

![Step 08 — Program Chair: Program PLO & CQI Cycle](./ui-walkthrough-assets/08-chair-cqi-cycle.png)

- **What the User Sees (Visual Layout & Cues):**
  - Shared `Academic Context` (`BSIT`, `2025-2026 — 1st Semester`) plus a `Refresh Status` control.
  - 6-step CQI progress rail showing:
    - Steps 1–5 (`1 Program PLO Summary`, `2 Year-Level Cohort Tracking`, `3 PLO Gap Analysis` active, `4 CQI Action Plan & AI`, `5 Closing-the-Loop (CTL) Review`)
    - Step 6 highlighted with an **amber prerequisite warning pill**: **`Annual Program Report (APAR) · Needs Cohort Approval`**.
  - Inside the active form panel (`Step 3 — PLO Gap Analysis`): `Draft · Step 1 of 2`, `Submit for approval`, collapsed **`View Manual Guide & Formulas (1)`**, inherited `1. Program and Report Information`, cohort filters (`Y1`–`Graduating`, `F25`–`F24`), and **`3. Gap Analysis Matrix (one per cohort)`** listing every `PLO` (`PLO1`..`PLO13`) alongside cohort year levels (`1`–`4`), weighted `Program Average` (e.g., `PLO1: 69.2%`, `PLO10: 73.45%`, `PLO11: 69.7%`), semantic `Status` pill (`PARTIAL`), and `Cohorts Not Met` count.
  - Below the main panel sits the collapsed `Stakeholder Surveys & Periodic Reports` drawer for optional exit, alumni, employer, and PAC periodic forms.
- **Exact Action to Perform:**
  - Review each PLO's cross-cohort breakdown in Steps 1–3, confirm cohort tracking approval in Step 2 so the **`APAR` prerequisite lock** clears, author/adopt CQI interventions in Step 4, document CTL verification in Step 5, and submit the locked Annual Program Assessment Report in Step 6.
- **System Automation & Governance Behind the Scenes:**
  - Enforces two critical institutional gates: (1) Step 1 (`Program PLO Summary`) locks automatically (`No course runs yet`) until at least one faculty `ComputationRun` exists in the selected program and term; and (2) Step 6 (`APAR`) prevents final annual report filing until Step 2 (`Year-Level Cohort Tracking`) receives approval (`Needs Cohort Approval`). Aggregated CLO-to-PLO weighting computes `Program Average` dynamically across cohorts `1`–`4` (`>=70%` target).

---

### Step 09 — Dean: College Validation & Escalation

- **Screen & Route:** Dean Workspace — **College Validation & Escalation** (`/workflow/escalation`) · Account: `dean@jmcfi.edu.ph` (`Dean User`) · Context: `BSIT · 2025-2026 — 1st Semester`
- **Screenshot:**

![Step 09 — Dean: College Validation & Escalation](./ui-walkthrough-assets/09-dean-college-validation.png)

- **What the User Sees (Visual Layout & Cues):**
  - 5-step college governance track: **`1 College PAC Validation`** active (`2 Systemic Gap Escalation`, `3 CAPA Plan`, `4 Assessment Budget`, `5 Resource Monitoring`).
  - Inside **`Step 1 — College PAC PEO Validation Summary`**: `Draft · Step 1 of 1`, `Submit for approval`, collapsed **`View Manual Guide & Formulas (1)`**, and clean **plain-English matrix headers** across `Section 1` (`Program`, `Title`, `PAC Meeting Date`, `Members Present`, `Quorum`, `Received by Dean?`, `Date Received by Dean`), `Section 3: PEO-by-PEO Consolidation` (`PEO1`–`PEO4` showing `Relevance 4-5 Count`, `Relevance Ratings (n)`, `Relevance %` with `(i)` help tooltips), `Section 4: College Summary` (`4.1 Relevance & Attainment`, `4.2 Recommendations`, `4.3 New PEOs` with required `*` validation highlights), and `Section 5: College-Level Endorsement and Approval`.
  - Bottom **4-card role-authenticated digital signature grid** (`Prepared by (College Dean)` with active sign-off checkbox; `Endorsed by (College Curriculum Committee Chair)`, `Endorsed by (Concerned AVP and VPAA)`, and `Approved by (School President)` locked to their respective roles), **`Pull Upstream Data`**, **`Save draft`**, and single primary Navy CTA **`Continue to Next Step >`**.
- **Exact Action to Perform:**
  - Click **`Pull Upstream Data`** to sync filed Program Chair PAC records, expand `View Manual Guide & Formulas (1)` only if formula guidance is needed, complete any required College Decision dropdowns (`4.3 New PEOs` / `Section 5`), check the **`Prepared by (College Dean)`** sign-off checkbox, click **`Submit for approval`**, and advance to Systemic Gap Escalation / CAPA monitoring via **`Continue to Next Step >`**.
- **System Automation & Governance Behind the Scenes:**
  - Consolidates program-level PAC validations into college-wide PEO decisions (`Retain`, `Revise`, `Replace`) so individual programs cannot unilaterally mutate institutional PEOs; enforces red field-level validation highlights on required college decisions; and triggers Dean escalation workflows (`3 / 3` cohort cycles) / CAPA gating where `Step 3 (CAPA Plan)` requires `Systemic Gap Escalation` approval first.

---

### Step 10 — AQAU: Institutional Management Review (F41)

- **Screen & Route:** AQAU Workspace — **Institutional Review (F41)** (`/forms/periodic/institutional-review`) · Account: `aqau@jmcfi.edu.ph` (`AQAU User`) · Term: `2025-2026 · 1st Semester`
- **Screenshot:**

![Step 10 — AQAU: Institutional Management Review (F41)](./ui-walkthrough-assets/10-aqau-institutional-review.png)

- **What the User Sees (Visual Layout & Cues):**
  - Governance header pill (`Completed by: AQAU | Approval: VPAA | Frequency: Annual (QMR Review) | Source: Program APARs, CTL Reviews, Systemic Gap Reports & CQI Action Plans`) and context summary (`ACADEMIC YEAR: 2025-2026 · 1st Semester`, `PREPARED BY: AQAU User`).
  - Unclipped **4-card Executive KPI Exception Strip** with semantic red/amber left accents highlighting risks immediately:
    1. `SUBMISSION COMPLIANCE`: `0 / 5 Programs Filed` (`5 programs missing APAR/CTL` — red alert border)
    2. `ATTAINMENT BENCHMARK STATUS`: `—` (`No program attainment percentages yet` — navy info border)
    3. `CQI LOOP STATUS`: `5 Closed / 10 Open` (`33% completion rate (target >=70%)`)
    4. `ESCALATION & CAPA ALERTS`: `1 Active` (`1 active systemic gap / CAPA alert` — red alert border)
  - Clean **3-tab executive layout**:
    - **`Program Compliance & Attainment`** (`5 flagged` pill — active) with `All (5)` / `Needs Attention Only (5)` exception toggle sorting `Program 1`–`Program 4` and `BSIT` (`SYSTEMIC GAP: Yes · Flagged`, `NOTES: Active CAPA plan on file`) at the top.
    - **`CQI Loops & CAPA Monitoring`** (`1 CAPA` pill).
    - **`Executive Decisions & Sign-Off`**.
  - Collapsed **`Meeting Details, Attendance & Statements / Quality Dashboard (Sections A, C-1, C2)`** drawer and bottom action bar (`Pull Program Reviews`, `Re-generate`, `Save`) paired with top `Submit for approval`.
- **Exact Action to Perform:**
  - Click **`Pull Program Reviews`** to synchronize the latest submitted APAR, CTL, and CAPA records from all programs, toggle `Needs Attention Only` to review flagged/missing programs first, inspect `CQI Loops & CAPA Monitoring`, complete QMR sign-off under `Executive Decisions & Sign-Off`, and click **`Submit for approval`** to route F41 to the VPAA.
- **System Automation & Governance Behind the Scenes:**
  - Program compliance metrics, CQI loop closure rates, and active CAPA alerts are **read-only rollups pulled directly from upstream submissions** (`never entered here`), ensuring AQAU audits live database truth across the whole institution before Presidential management review.

---

### Step 11 — VPAA: CQI Institutional Report

- **Screen & Route:** Executive Workspace — **CQI Institutional Report** (`/reports/cqi-institutional`) · Account: `vpaa@jmcfi.edu.ph` (`VPAA User`)
- **Screenshot:**

![Step 11 — VPAA: CQI Institutional Report](./ui-walkthrough-assets/11-vpaa-cqi-report.png)

- **What the User Sees (Visual Layout & Cues):**
  - Top executive action strip with `Refresh`, **VPAA-only Navy CTA `Generate AI narrative`**, and **`Export PDF`**, directly above a **single unified 4-select filter bar** (`Academic Term: 2025-2026 — 1st Semester`, `Program: All programs`, `Subject / Course: All subjects`, `Instructor: All instructors`) and generated scope banner (`Term: 2025-2026 1st Semester · Programs: BSIT · Sections: 4`).
  - Unclipped **4-card Executive KPI Strip** (`1 / 1 Programs Filed · 4 sections consolidated (100% ETL)`, `72.6% · 1/1 programs meeting >=70% floor` in emerald, `5 Closed / 10 Open · 50% completion rate (target >=70%)` in amber, `0 Active`).
  - Identical **3-tab executive structure** (`Program Compliance & Attainment [All clear]`, `CQI Loops & CAPA Monitoring [0 Active]`, `Executive Decisions & Sign-Off`) with:
    - **`1. Executive Summary`**: `Enrolled students: 40`, `Assessed students: 40`, `Mean composite: 72.60%`, `Median composite: 72.00%`, priority weaknesses (`5 of 23`), and advisory notice confirming report metrics always come from stored attainment (`No AI narrative has been generated for this term. The report still prints from computed data.`).
    - Collapsed **`2 & 3. Detailed Scope, Methodology & OBE Alignment Matrices`**.
    - **`4. Statistical and Student Performance`**: `Meeting expectations (at least 70%): 27 of 40`, `Below expectations: 13 of 40`, `At-risk (any mapped CLO below 70%): 25 of 40 (62.50%)`, level distribution bar chart, and **donut CQI status breakdown** (`15 Total forms`: `5 CLOSED`, `5 OPEN — Re-assess`, `5 OPEN — Not Implemented`).
    - **`5. Visualizations`**: grouped **0–100% CLO Attainment bar chart** (`Direct`, `Indirect`, `Composite` across `CAP 102`, `IT 101`, `IT 201`, `IT 301` with red dashed **`70% floor`** threshold line) alongside grouped **0–100% PLO Attainment bar chart** (`Attained` vs. `Target` across `BSIT/PLO1`–`BSIT/PLO13`) and **`Historical performance trend`** cycle-over-cycle deltas (`2024-2025` -> `2025-2026`).
- **Exact Action to Perform:**
  - Slice institutional performance interactively via the unified filter bar (`Academic Term` -> `Program` -> `Subject / Course` -> `Instructor`), click **`Generate AI narrative`** (VPAA privilege) to draft an executive narrative grounded strictly in computed statistics, inspect `0–100%` CLO/PLO floor visualizations and historical deltas, and click **`Export PDF`** to archive or print the formal board/accreditation packet.
- **System Automation & Governance Behind the Scenes:**
  - Enforces strict separation between deterministic OBE calculations and advisory AI: all attainment percentages, student numerators/denominators (`27 of 40`, `25 of 40`), CQI closure ratios (`5 Closed / 10 Open`), and cycle deltas compute solely from persisted database `ComputationRun` and approval states, while `Generate AI narrative` stays restricted to `VPAA` (never fabricating or modifying underlying attainment figures).

---

## Appendix — Quick Demo Credentials Summary (`password123`)

| Role | Demo Email | Primary Walkthrough Route | Key Governance Milestone |
| :--- | :--- | :--- | :--- |
| **Faculty (Fresh Section)** | `faculty1@jmcfi.edu.ph` | `/workflow/course-attainment` | Class selection, CLO verification, `.xlsx` template download & upload |
| **Faculty (Active Run)** | `faculty@jmcfi.edu.ph` | `/workflow/course-attainment` | Step 3 CAR (`Assessed Students` formula) & Step 4 named student remediation |
| **Program Chair** | `program_chair@jmcfi.edu.ph` | `/workflow/program-setup`, `/workflow/program-cqi` | `PLO1`–`PLO13` setup, `APAR` cohort approval gate, cohort gap matrix |
| **Dean** | `dean@jmcfi.edu.ph` | `/workflow/escalation` | College PAC PEO validation (`Pull Upstream Data`), CAPA & digital signatures |
| **AQAU** | `aqau@jmcfi.edu.ph` | `/forms/periodic/institutional-review` | Institutional Management Review (`F41`), exception triage, `Pull Program Reviews` |
| **VPAA** | `vpaa@jmcfi.edu.ph` | `/reports/cqi-institutional` | Unified 4-select institutional filters, `0–100%` charts, AI narrative, `Export PDF` |
