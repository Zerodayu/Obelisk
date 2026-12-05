# Required for Post-Defense in Website (Frontend & Backend)

> **Implementation status (2026-12-05):** Sections **1–3 are implemented** in `apps/backend` + `apps/frontend` (no `apps/python-server` changes — it was already complete). Post-defense UI/UX polish, Corporate Wizard flows, metric alignment fixes, and `IT 202` (`2A`) seed alignment are committed on `postdefense-update-harold` (`98fd477`). In Section **4.2**, **TC1–TC4 are verified `[x]`**; **TC5** (`vpaa@jmcfi.edu.ph` Institutional CQI Report visual check) remains as the final 2-minute check before the adviser meeting. PDF-export hardening shipped too: `SubmissionPdf` merges `formData.__manual` + drops `field.source` `-> F0x`, renders `CloToPloMap`/CAR Part 1; humanized status pills; audit accordion. 100% synthetic seeding.

> **Owner:** Kim (`apps/backend` & `apps/frontend`)  
> **Reference Specs:** `apps/python-server/documentations/INTEGRATION.md` & `apps/python-server/documentation_postdefense/FRONTEND_TEAMMATE_HANDOFF.md`  
> **Privacy & Scope Guardrail:** All seeded accounts, courses, and class records must use **100% synthetic/dummy data** (strictly zero real student/faculty PII and zero live Registrar/SIS/GEO database connections per REC clearance, RA 10173, and the October 8 Scope Agreement).

---

## 1. Synchronization of New Python Post-Defense Features (`apps/backend` + `apps/frontend`)

- [x] **Two-Way F01 Class Record Template Download (`POST /etl/generate-template`)**
  - [x] **Backend (`apps/backend`):** Create a unit-scoped route (`GET /api/v1/sections/:id/class-record-template`) that queries Prisma for the section's `Course`, `Term`, `Program`, assigned `Faculty`, and Program Chair-approved F01 `Clo[]` + `CloToPloMap[]`, sends that payload to Python `POST /etl/generate-template` (no student PII), and streams the `.xlsx` file back to the browser.
  - [x] **Frontend (`apps/frontend`):** Add a **"Download Class Record (.xlsx)"** button on the Faculty upload/section view (`class-record-upload.tsx`) so teachers can download their pre-configured workbook, paste their roster/scores into `RECORD`, and upload it back.
- [x] **F01 Variance Flagging on Upload (`POST /ingest/auto-preview` & `POST /ingest/upload-auto`)**
  - [x] **Backend (`apps/backend`):** During upload review/save, compare the uploaded `setup_clos` and `clo_plo_mapping` against Prisma's stored F01 baseline; reject invalid PLO codes not registered under the section's program and flag any mapping variances for Program Chair review/approval.
  - [x] **Backend (`apps/backend`):** Snapshot the validated `effectiveCloPloMapping` per `ComputationRun.etlSnapshotJson` (scoped to `classSectionId` + `termId` + `facultyId`) during upload save—without mutating canonical `CloToPloMap` rows on unapproved faculty upload—and promote approved mappings into `CloToPloMap` (deleting stale pairs inside a transaction) **only on Program Chair approval** (`clo_raw_data` approval effect / `POST /ingest/runs/:computationRunId/approve-f01`). Rollups resolve from each run's snapshot first so concurrent instructors and cross-term runs never overwrite each other.

  > NOTE: `InvalidPloCodeError` (400, lists valid program PLOs); variances are **non-blocking** + stored on `ComputationRun.etlSnapshotJson.f01Variances`; unapproved uploads never mutate `CloToPloMap`; Program-Chair approval cleanly syncs `CloToPloMap` (deleting removed pairs + upserting approved ones). Scope is F01 `etl_auto` (`setup_clos` present).
- [x] **Enriched Upload Preview & Non-Blocking Student ID Name-Variation Warnings**
  - [x] **Backend + Frontend:** Forward and display `detected_course_title` and `detected_instructor_name` in the `SETUP` auto-detect preview card.
  - [x] **Frontend (`apps/frontend`):** When `identity_warnings.length > 0`, show a **non-blocking amber warning banner** listing `student_id`, `direct_name`, and `indirect_name` so faculty see minor spelling/middle-initial mismatches without blocking their upload save.
- [x] **Dr. Murcia's CLO Attainment Rate (`clo_attainment_rate_pct`) & Scoped Rollups**
  - [x] **Backend + Frontend:** Forward and display `clo_attainment_rate_pct` (**"CLO Attainment Rate — % of Assessed Students Meeting CLO Target (Default >=70%; equals Enrolled at 100% completeness)"**) comparing composite scores against each CLO's F01 `targetAttainmentPct` (defaulting to `70.0`) consistently across Python `/analytics/summary`, Backend `PloSummaryService`, and upload `buildPreview`.
  - [x] **Backend + Frontend:** Expose Python's `by_course` (**Per-Subject**) and `by_instructor` (**Per-Teacher**) rollups and wire a 3-control **Report Scope Filter Bar** (**Program**, **Subject / Course**, **Instructor**) for deterministic scoped rollups (`POST /analytics/summary`) for Program Chairs and Deans, while **AI institutional narrative generation (`POST /analytics/cqi-narrative`) remains strictly VPAA-only**.

  > NOTE: Deterministic scoped rollups reach Python `POST /analytics/summary` via `/api/v1/rollup/plo-attainment-summary/generate` + `/api/v1/rollup/analytics-summary`; AI institutional narrative generation (`POST /analytics/cqi-narrative` / `/api/v1/reports/cqi-institutional/narrative`) remains **strictly VPAA-only** per the manuscript, questionnaire, and REC/client agreement; **frontend calls backend only**, scope intersected with server `unitScope`. `clo_attainment_rate_pct` forwarded unscaled.

---

## 2. Portal UI/UX Polish & 1–2 Page PDF Mini-Reports (`apps/frontend`)

- [x] **Corporate Academic Portal Aesthetics & Soft Buttons**
  - [x] Update dashboard/action controls to clean, modern portal styling with soft rounded buttons, clear hierarchy, and institutional JMCFI branding.
  - [x] **Humanize Raw Enum Strings:** Replace raw lowercase strings (`pending_review`, `open_reassess`, `open_not_implemented`) across all UI tables and PDFs with styled status pills (**Pending Review**, **Approved**, **Open — Re-assess**, **Open — Not Implemented**).
  - [x] **Collapse Raw UUIDs:** Hide raw `ComputationRun` UUID lists inside a collapsed-by-default **Audit & Computation Traceability** accordion, showing only clean summary text inline.
  - [x] **Co-locate Pending AI Proposals:** Render AI recommendations directly underneath their matching `NOT MET` outcome card with a **`Proposed, pending faculty review`** pill, keeping `Existing intervention assessment` and `Proposed additions` in separate sections alongside human Approve/Dismiss buttons.
- [x] **PDF export correctness (`SubmissionPdf`):** merge `formData.__manual`, render values, drop `field.source` `-> F0x`; `CloToPloMap` + CAR Part 1 no longer blank.
- [x] **1–2 Page Faculty & Program Chair PDF Mini-Reports (`@react-pdf/renderer`)**
  - [x] **Faculty Course Attainment Mini-Report (1–2 Pages):** Build compact PDF layout (Course/Section header, KPI strip, CLO attainment table with mapped PLOs, at-risk count, CQI entries, faculty reflection, and Faculty + Program Chair signature block) and add export trigger on `clo-summary-form.tsx` / `export-pdf-menu.tsx`.
  - [x] **Program Chair Program Attainment Mini-Report (1–2 Pages):** Build compact PDF layout (Program/Term KPI strip, PLO attainment & Rule 3 completeness table, cohort trend snapshot, open CQI loop status, and Program Chair + Dean signature block) and add export trigger on `plo-summary-form.tsx` / `export-pdf-menu.tsx`.

---

## 3. Complete BSIT Demo Database Seeding (`apps/backend/prisma/seed*`)

- [x] **BSIT Program & Outcome Hierarchy (Synthetic Data Only)**
  - [x] Seed the **BSIT** program with its official **PLOs** (`PLO1`–`PLO5`+).
  - [x] Seed realistic **BSIT courses** (e.g., `IT 101`, `IT 202`, plus a shared multi-section course such as `GE 1` / `IT 102` to showcase Per-Subject `by_course` and Per-Teacher `by_instructor` rollups).
  - [x] Seed **F01 Curriculum Map entries** (`Clo` + `CloToPloMap` with Bloom's taxonomy levels and target attainment percentages) linked to those BSIT courses.

  > NOTE: `Clo.bloomsLevel` + `Clo.targetAttainmentPct` added (migration `20261205000000_add_clo_f01_fields`); shared multi-section = `IT 102` (`GE 1` not used); shared `Plo.targetAttainmentPct` 70 floor.
- [x] **Connected Synthetic Faculty & Governance Accounts**
  - [x] Seed **synthetic faculty user accounts** (e.g., `Prof. Juan Dela Cruz`, `Prof. Alan Turing`, etc.) and bind them directly as assigned instructors on specific BSIT `ClassSection` records for the active academic term.
  - [x] Seed corresponding **Program Chair, Dean, AQAU, and VPAA** demo accounts scoped to CITE / BSIT so logging in as any role immediately demonstrates:

  > NOTE: PLO entity mutations stay **dean-only** and F01 `curriculum_map` approval chain unchanged; AQAU/VPAA are institution-wide reads with `programId`/`departmentId` recorded (CITE/BSIT).
    1. Faculty downloading their pre-filled F01 class record `.xlsx` for their assigned BSIT section,
    2. Uploading completed workbooks and viewing `identity_warnings` + CLO mini-reports, and
    3. Program Chair / Dean / AQAU / VPAA filtering attainment and CQI reports by **BSIT**, **Subject**, or **Teacher**.
    
    
---

## 4. End-to-End System Flow & QA Acceptance Checklist ("If You See X, It Passes")

Use this end-to-end test protocol after wiring Sections 1–3 to verify the full **Program Chair $\rightarrow$ Faculty `.xlsx` Download $\rightarrow$ Copy-Paste Synthetic Roster $\rightarrow$ Upload & Attainment $\rightarrow$ Scoped Reporting** loop without real student data.

### 4.1 Expected End-to-End System Process

1. **Governance Setup (Program Chair):** Program Chair logs in, verifies **BSIT** PLOs (`PLO1`–`PLO5`), reviews/approves the **F01 Curriculum Map** (`Clo` + `CloToPloMap` with Bloom's levels & target %) for seeded BSIT courses (`IT 101`, `IT 202`), and assigns a synthetic Faculty user (`Prof. Juan Dela Cruz`) to a section (`BSIT - 1A`).
2. **Pre-Configured Class Record Download (Faculty):** Faculty selects `IT 101 (BSIT - 1A)` and clicks **"Download Class Record (.xlsx)"**. Backend queries Prisma F01 data $\rightarrow$ calls Python `POST /etl/generate-template` $\rightarrow$ downloads `IT_101_BSIT-1A_ClassRecord.xlsx` with `SETUP` already populated and `RECORD` / `F12` ready for roster entry.
3. **Copy-Paste Synthetic Roster & Scores (Excel / LibreOffice):** Faculty generates/pastes 10–30 **100% synthetic/random students** (IDs, names, raw Prelim/Midterm/Final assessment scores in `RECORD`, and 1–5 Likert ratings in `F12`), saves the workbook, and uploads it back to OBELISK.
4. **Auto-Preview, Validation & Variance Check (Upload):** Faculty clicks **Auto-Detect from SETUP Sheet** (`POST /api/v1/ingest/auto-preview`). OBELISK extracts `SETUP` metadata + CLOs/PLOs, validates PLO codes against the BSIT program, checks for `identity_warnings` (Student ID match with name variation), flags any F01 deviations for Program Chair review, and lets Faculty save via **Upload via SETUP Auto-Map** (`POST /api/v1/ingest/upload-auto`).
5. **Deterministic Rollups, Mini-Reports & Scoped CQI:** Faculty exports the **1–2 Page Course Attainment Mini-Report (PDF)**; Program Chair / Dean / AQAU / VPAA view `clo_attainment_rate_pct` and use the 3-control **Report Scope Filter Bar** (**Program / Subject / Instructor**) for deterministic scoped rollups, while AI institutional CQI narrative generation remains **strictly VPAA-only**.

---

### 4.2 Step-by-Step QA Test Cases & Pass Criteria

- [x] **Test Case 1 — F01 Template Generation & Download (`GET /api/v1/sections/:id/class-record-template`)**
  - **Verified (2026-12-05):** Pre-filled F01 template generated and downloaded cleanly on `IT 102 - Section 1B`.
  - **Action:** Log in as synthetic Faculty, select `IT 102 (BSIT - 1B)` (or `IT 101 (BSIT - 1A)`), and click **"Download Pre-Filled Class Record (.xlsx)"**.
  - **Pass Criteria ("If You See X, It Passes"):**
    - Browser downloads the pre-filled `*_ClassRecord.xlsx` (`200 OK`).
    - Opening the file in Excel/LibreOffice shows `SETUP` pre-filled with course metadata, section, instructor, program, and the seeded F01 CLOs + `Mapped PLO(s)`.
    - `Dashboard`, `Direct CLO`, `Indirect CLO`, and `F12` automatically display the exact CLO headers from `SETUP` with **zero `#REF!` or `#DIV/0!` errors**, and `RECORD` has **zero pre-filled student names or IDs**.

- [x] **Test Case 2 — Copy-Paste Synthetic Roster & Clean Round-Trip Upload**
  - **Verified (2026-12-05):** 15 synthetic students recalculated and uploaded via `SETUP Auto-Map`, persisting **75 CLO rows** cleanly (`15 × 5 CLOs`).
  - **Action:** Generate 15–30 synthetic/random student rows (e.g., `2026-0001` to `2026-0015`, synthetic names, random raw scores in `RECORD` rows `14+`, and 1–5 Likert ratings in `F12` rows `5+`), save the `.xlsx` file, and upload it in OBELISK via **Auto-Detect from SETUP Sheet** $\rightarrow$ **Upload via SETUP Auto-Map** $\rightarrow$ **Save**.
  - **Pass Criteria ("If You See X, It Passes"):**
    - `auto-preview` displays `detected_course_code`, `detected_course_title`, `detected_instructor_name`, `cloAttainmentRatePct`, and all `setup_clos` + `clo_plo_mapping` pairs with **zero template or formula errors**.
    - Student count (`students`), attainment row count (`students × CLOs` = 75 rows), and unique at-risk student vs. CLO-flag counts match the pasted synthetic roster.
    - Clicking **Save Attainment Records** persists `ComputationRun` (including the section/term-scoped `effectiveCloPloMapping` snapshot) and `StudentCloAttainment` rows cleanly with **zero HTTP 400/422/500 errors** (and canonical `CloToPloMap` rows promote only on Program Chair approval).

- [x] **Test Case 3 — Student ID Primary-Key Matching, Non-Blocking `identity_warnings` & Faculty Mini-Report PDF**
  - **Verified (2026-12-05):** Non-blocking `identity_warnings` amber banner verified on student `2026-0005` alongside **Faculty Course Attainment Mini-Report (PDF)** export.
  - **Action:** In the same synthetic `.xlsx`, give student `2026-0005` a minor name variation on `Indirect CLO` vs. `Direct CLO`, upload/auto-detect, save, and export the **Faculty Course Attainment Mini-Report (PDF)**.
  - **Pass Criteria ("If You See X, It Passes"):**
    - An **amber non-blocking warning banner** appears listing `2026-0005` and both name spellings without duplicating or rejecting the student—composite 70/30 attainment computes normally and **Save** remains enabled.
    - **Faculty Course Attainment Mini-Report (PDF)** renders cleanly in 1–2 pages with unique at-risk student counts (`summary.atRiskStudentsCount`), humanized status pills, collapsed audit metadata, and signature blocks.

- [x] **Test Case 4 — Program Chair BSIT PLO Rollup, F01 Variance Guardrails & Program Attainment Mini-Report PDF**
  - **Verified (2026-12-05):** Program Chair **BSIT PLO rollup** and **Program Attainment Mini-Report (PDF)** verified end-to-end (and Invalid PLO / F01 variance guardrails verified in unit tests + ingest service).
  - **Action:** Open Program Chair dashboard for **BSIT**, inspect `clo_attainment_rate_pct`, scoped Program/Subject (`by_course`)/Instructor (`by_instructor`) rollups, and export **Program Attainment Mini-Report (PDF)** (plus verify `PLO99` rejection / soft F01 variance flagging).
  - **Pass Criteria ("If You See X, It Passes"):**
    - Both **Mean Composite Attainment (%)** and **CLO Attainment Rate (% of Assessed Students Meeting CLO Target (Default >=70%; equals Enrolled at 100% completeness))** display accurately and update when scoped by Program, Subject, or Instructor.
    - **Program Attainment Mini-Report (PDF)** renders cleanly in **1–2 pages** with humanized status pills (**Pending Review**, **Open — Re-assess**, etc.), collapsed audit UUID accordions, and Program Chair + Dean signature blocks.

- [ ] **Test Case 5 — VPAA Institutional CQI Report Visual Check (`vpaa@jmcfi.edu.ph`)**
  - **Status:** *Final 2-minute visual check pending before the adviser meeting.*
  - **Action:** Log in as `vpaa@jmcfi.edu.ph`, open the Institutional CQI Report view, and visually confirm scoped KPIs, CQI loop status, narrative output, and print/PDF layout.
  - **Pass Criteria ("If You See X, It Passes"):**
    - Institutional CQI report loads cleanly with scoped program/subject/instructor metrics, humanized status pills, and presentation-ready corporate formatting.

---

## 5. Additional Post-Defense UI/UX & Data Alignment Fixes (2026-12-05)

- [x] **Corporate Academic Portal Layout & Multi-Step Wizards (`apps/frontend`)**
  - [x] Applied corporate light-mode JMCFI academic portal theme (`#F8FAFC` page canvas, `#FFFFFF` cards/sidebar, `#E2E8F0` borders, JMCFI Deep Navy/Royal Blue primary `#1E3A8A` / `#1D4ED8`, Academic Gold `#D97706` highlights) across dashboards, charts, inputs (`h-10` / `min-h-[110px]`, `rounded-lg`), and PDF views.
  - [x] Collapsed the `"Additional OBE Forms"` sidebar accordion by default (`open={false}` unless the active route belongs to that group) in `components/layout/nav-workspace.tsx`.
  - [x] Converted manual OBE forms (`FormDocument`, `FormLayoutEditor`, `CloSummaryForm`, `PloSummaryForm`, `GenericManualForm`) into centered (`max-w-5xl`) multi-step linear wizards with clickable step pills, `Previous` / `Next` navigation, compact header approval status pills, Corporate Summary Grids for read-only metadata, and developer slug/source tags hidden from faculty views.
  - [x] Rebuilt `ClassRecordUpload` (`components/forms/class-record-upload.tsx`) into a guided 3-step wizard (**1. Select Section & Template** $\rightarrow$ **2. Upload & Auto-Detect** $\rightarrow$ **3. Review Metrics & Save**) and moved upload history + section charts into a collapsed-by-default accordion (`UploadHistoryCollapsible`).
  - [x] Synced header/context selectors (`AcademicContextPicker`, program/term/section selectors) cleanly across dashboards and forms.
- [x] **Metric & Seed Alignment (`apps/backend` + `apps/frontend`)**
  - [x] Replaced `"New CLOs"` in `ClassRecordUpload` (`auto-preview` and `"Ready to save"` summary cards) with Dr. Murcia's `"CLO Attainment Rate"` (`cloAttainmentRatePct`).
  - [x] Eliminated the duplicate green CLO bar chart in `components/charts/attainment-charts.tsx`, keeping **Composite Mean Attainment per CLO (%)** on the left (with `70%` reference line) and **CLO Attainment Rate per CLO (% of Students Meeting >=70% Target)** on the right.
  - [x] Distinguished **unique at-risk students** (`atRiskStudentsCount`, e.g., `8 unique at-risk students`) from total student-CLO flags (`atRiskFlagsCount`, e.g., `11 below-70% CLO flags`) across ingest preview/history, `ClassRecordUpload`, `CloSummaryService`, and `CourseAttainmentMiniReport`.
  - [x] Aligned `IT 202`'s seeded `sectionCode` to second-year section `2A` in `apps/backend/prisma/seed.ts` (matching its `2xx` course level) and re-seeded the dev PostgreSQL database.
