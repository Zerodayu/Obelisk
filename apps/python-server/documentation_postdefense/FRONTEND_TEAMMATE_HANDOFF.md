# Frontend Teammate Handoff Specification — Post-Defense Revisions

> **Scope:** Authoritative frontend integration guide for (1) consuming Step 1 `SETUP` auto-detection endpoints, (2) building compact 1–2 page Faculty & Program Chair PDF Mini-Reports, and (3) completing the Corporate UI/UX Polish Checklist.

---

## 1. Consuming the New `SETUP` Auto-Detection Endpoints

The Bun/Elysia gateway (`apps/backend`, `/api/v1/ingest`) exposes two new additive routes backed by `apps/python-server`, while preserving `POST /api/v1/ingest/upload` intact as a fallback.

Already typed in `apps/frontend/lib/store/atoms/ingest.ts` (`AutoPreviewResponse`, `SetupCloDefinition`, `SetupCloMappingEntry`, `SetupAutomationSummary`) and wired as a baseline in `components/forms/class-record-upload.tsx` and `components/dashboard/add-class-section-dialog.tsx`.

### 1.1 `POST /api/v1/ingest/auto-preview` (Synchronous Inspection & Auto-Fill)

Use this immediately after a user selects a `.xlsx` file—even **before** a `classSectionId` is selected in the global dashboard context picker.

- **Roles Allowed:** `faculty`, `program_chair`, `system_admin` (`403` otherwise)
- **Request (`multipart/form-data`):**
  - `file`: `.xlsx` / `.xls` workbook (`api.upload<AutoPreviewResponse>("/ingest/auto-preview", file, {})`)
- **Success Response (`200 OK`):**
  ```json
  {
    "status": "ok",
    "received_records": 150,
    "students": 30,
    "rows": 150,
    "atRisk": 42,
    "header": {
      "course_code": "IT 101",
      "course_title": "Introduction to Computing",
      "section": "BSIT - 1A",
      "semester_year": "1st Sem, AY 2026-2027",
      "instructor_name": "Sample: Prof. Juan Dela Cruz",
      "no_of_students": 30,
      "threshold": 0.7
    },
    "section": {
      "code": "1A",
      "program": "BSIT",
      "year_level": 1,
      "section_letter": "A",
      "raw": "BSIT - 1A"
    },
    "section_extraction": "ok",
    "setup": {
      "course_code": "IT 101",
      "course_title": "Introduction to Computing",
      "term": "1st Sem, AY 2026-2027",
      "faculty_name": "Sample: Prof. Juan Dela Cruz",
      "program": "BSIT"
    },
    "setup_clos": [
      {
        "clo_code": "CLO2",
        "clo_statement": "Analyze the time and space complexity of algorithms",
        "blooms_level": "Analyze",
        "mapped_plos": ["PLO2", "PLO3"],
        "target_pct": 70.0
      }
    ],
    "clo_plo_mapping": [
      {
        "clo_code": "CLO2",
        "plo_code": "PLO2",
        "correlation_strength": 1.0,
        "blooms_level": "Analyze",
        "clo_statement": "Analyze the time and space complexity of algorithms",
        "target_pct": 70.0
      }
    ],
    "setup_automation_summary": {
      "detected_course_code": "IT 101",
      "detected_section": "BSIT - 1A",
      "detected_program": "BSIT",
      "clo_count": 5,
      "auto_mapped_plo_pairs_count": 8
    },
    "matchedSection": {
      "id": "section-uuid",
      "sectionCode": "1A",
      "course": {
        "id": "course-uuid",
        "code": "IT 101",
        "title": "Introduction to Computing",
        "programId": "prog-uuid"
      },
      "term": {
        "id": "term-uuid",
        "schoolYear": "2026-2027",
        "semester": "1st Sem"
      }
    }
  }
  ```
- **Error Response (`400 Bad Request`):**
  ```json
  {
    "error": "Missing required worksheet: \x27Direct CLO\x27.",
    "error_type": "MissingWorksheet",
    "details": { "expected_sheet_name": "Direct CLO", "available_sheets": ["Sheet1"] }
  }
  ```
- **UI Usage Tips:**
  - If `matchedSection` is non-null, call `setClassSectionContextAtom` (`{ ...matchedSection, faculty: null }`) for 1-click section binding.
  - Inside `AddClassSectionDialog`, pre-fill `Program` (case-insensitive match on `programsAtom[].code`), `sectionCode`, `courseCode`, `courseTitle`, and `clos[]`.
  - Expect `clo_plo_mapping: []` and `auto_mapped_plo_pairs_count: 0` gracefully for older templates without `Mapped PLO(s)`.

### 1.2 `POST /api/v1/ingest/upload-auto` (Additive Auto-Mapped Upload Job)

Reuses the exact polling + explicit review-before-save lifecycle as `POST /api/v1/ingest/upload`.

- **Request (`multipart/form-data`):**
  - `file`: workbook `.xlsx` / `.xls`
  - `classSectionId`: selected section ID (`api.upload<{ jobId: string }>("/ingest/upload-auto", file, { classSectionId })`)
- **Response (`200 OK`):** `{ "jobId": "uuid-string" }`
- **Polling & Save (Unchanged):**
  1. Poll `GET /api/v1/ingest/upload/:jobId/status?classSectionId=...` until `status === "ready"`.
  2. `res.preview` (`UploadPreview`) optionally includes `setup_automation_summary`, `setup_clos`, and `clo_plo_mapping` alongside `students`, `rows`, `atRisk`, `unmatchedClos`, and `verification`.
  3. Confirm via `POST /api/v1/ingest/upload/:jobId/save` (`{ classSectionId }`) or discard via `POST /api/v1/ingest/upload/:jobId/discard`.
- **Fallback:** Keep **Upload & Process** (`POST /api/v1/ingest/upload`) visible as a backup if an instructor wants manual/legacy extraction.

---

## 2. Audit of Existing Reporting vs. Missing Mini-Reports

Read-only audit of `apps/backend/src/v1/{car,rollup,cqi,reports}` and `apps/frontend/components/dashboard/export-pdf-menu.tsx`:

| Capability | Current Status | Notes |
|---|---|---|
| **Institutional CQI Report (`GET /reports/cqi-institutional`) & `CqiInstitutionalPdf`** | Implemented | Gated to **`aqau` / `vpaa` / `system_admin` only** (`assertCanViewAiInsights`). Returns `403` for `faculty` and `program_chair`. |
| **Dashboard `ExportPdfMenu` (`components/dashboard/export-pdf-menu.tsx`)** | Implemented (Generic) | Lists `mySubmissionsDataAtom`, fetches `GET /forms/:id`, and renders `SubmissionPdf` (generic recursive key/value/table dump + institutional `Signatures` footer). |
| **Faculty 1–2 Page Course Attainment Mini-Report PDF** | **Missing (Frontend PDF)** | Backend data already exists in `/api/v1/rollup/clo-attainment-summary` and `/api/v1/car`. Needs a dedicated compact React-PDF layout + export trigger. |
| **Program Chair 1–2 Page Program Attainment Mini-Report PDF** | **Missing (Frontend PDF)** | Backend data already exists in `/api/v1/rollup/plo-attainment-summary`, `/api/v1/rollup/cohort-tracking`, and `/api/v1/cqi/*`. Needs a dedicated compact React-PDF layout + export trigger. |

> [!IMPORTANT]
> **Do NOT call `/api/v1/ai/recommendation/generate` or `/api/v1/reports/cqi-institutional` from Faculty or Program Chair flows.** All aggregations below use deterministic backend routes (and backend `/rollup/plo-attainment-summary/generate` calls Python `POST /analytics/summary`, which executes Formulas 2A/7A/7C & Rule 3 deterministically with zero LLM calls).

---

## 3. Faculty & Program Chair Mini-Report Spec (1–2 Page PDFs)

Reuse `@react-pdf/renderer` (lazy-loaded on click just like `export-pdf-menu.tsx`) and mirror the institution header (`Jose Maria College Foundation, Inc.`) + `Signatures` footer from `components/pdf/submission-pdf.tsx`.

### 3.1 Faculty Course Attainment Mini-Report (1–2 Pages)

#### Data Sources (Existing Backend Routes)
1. **CLO Summary (F14):** `POST /api/v1/rollup/clo-attainment-summary/generate` `{ classSectionId, computationRunId? }` (or `GET /api/v1/rollup/clo-attainment-summary?classSectionId=...` + `GET /api/v1/rollup/clo-attainment-summary/:id`) -> `CloSummaryPayload`
2. **CAR Details (Parts 1, 4, 5, 6, 7):** `POST /api/v1/car/generate` `{ classSectionId, computationRunId? }` (or `GET /api/v1/car/:id`) -> `CarPayload`
3. **Approval Signatures:** `GET /api/v1/forms/:id` (using `formSubmissionId`) -> `submittedBy` + `approvalSteps[]`

#### Required Layout & Fields
- **Page 1 Header & KPI Strip:**
  - Institution title, document title (**Course Attainment Mini-Report**), Course (`course.code` — `course.title`), Section (`sectionCode`), Program (`program.code` — `program.name`), Academic Term (`term.schoolYear`, `term.semester`), Faculty Name (`part1.facultyName`), Enrolled / Completed (`part1.noEnrolled` / `part1.noCompleted`).
  - KPI Cards: Section Average % (`summary.averagePct`), 4-Tier Level (`summary.level`), CLOs Below 70% (`summary.belowCount / summary.totalCount`), At-Risk Student Count (`part4.count`).
- **CLO Attainment Breakdown Table (`CloSummaryPayload.rows[]` + `part1.cloPloMapping[]`):**
  - Columns: `CLO`, `Statement / Description`, `Mapped PLO`, `Direct Assessment Breakdown (Exam / AT / TLA / Output)` (when populated), `Composite Avg %` (`weightedAvgPct`), `Level` (`Exceptional | Proficient | Basic | Below Basic`), `Status` (`MET | NOT MET` against the >= 70% floor).
- **Page 2 (if needed) Exceptions & Action Summary:**
  - **At-Risk Students Count & Summary (`part4`):** Note privacy rules — omit full student roster or mask IDs if shared outside faculty/chair scope; show count (`part4.count`), date reported (`part4.dateReportedToProgramChair`), and affected CLO codes.
  - **Course-Level CQI Entries (`part5[]`):** For any `NOT MET` CLO, display `cloCode`, `rootCauseCategory`, `intervention`, `owner`, `timelineAndKpi`.
  - **Faculty Reflection (`part6.facultyReflection`):** Compact summary box.
- **Signature Block (Bottom of Final Page, `wrap={false}`):**
  - `Prepared by:` Faculty name + timestamp (`submittedBy` / `part1.facultyName`)
  - `Reviewed / Noted by:` Program Chair (`approvalSteps` step 1 + `part7.programChairDisposition.accepted` / decision date)

---

### 3.2 Program Chair Program Attainment Mini-Report (1–2 Pages)

#### Data Sources (Existing Backend Routes)
1. **PLO Summary (Formula 7A/7C & Rule 3 — backed by Python `POST /analytics/summary`):**
   - `POST /api/v1/rollup/plo-attainment-summary/generate` `{ programId, termId }` (or `GET /api/v1/rollup/plo-attainment-summary?programId=...` + `GET /api/v1/rollup/plo-attainment-summary/:id`) -> `PloSummaryPayload`
2. **Cohort Longitudinal Trend (Optional Compact Chart/Table):**
   - `POST /api/v1/rollup/cohort-tracking/generate` `{ programId, termId? }` (or `GET /api/v1/rollup/cohort-tracking/:id`) -> `CohortPayload`
3. **Program CQI / Gap Status:**
   - `GET /api/v1/cqi/plo-gap-analysis?programId=...` + `/:id` (F22)
   - `GET /api/v1/cqi/closing-the-loop?programId=...` + `/:id` (F25)
4. **Approval Signatures:** `GET /api/v1/forms/:id` (using `PloSummaryPayload.formSubmissionId`) -> `submittedBy` + `approvalSteps[]`

#### Required Layout & Fields
- **Page 1 Header & Program KPI Strip:**
  - Institution title, document title (**Program Attainment Mini-Report**), Program (`program.code` — `program.name`), Academic Term (`term.schoolYear`, `term.semester`), Date Generated (`generatedAt`).
  - KPI Cards: Program Average PLO Attainment % (`summary.averagePct` — Formula 7C), PLOs Below Target (`summary.belowCount` of `plos.length`), Section Feed Coverage (`feed.fed / feed.sections` sections reporting).
- **PLO Attainment & Completeness Table (`PloSummaryPayload.plos[]`):**
  - Columns: `PLO`, `Outcome Description`, `Target %` (`targetAttainmentPct`), `Attained %` (`attainedPct`), `Status` (`ACHIEVED | NOT ACHIEVED`), `Rule 3 Completeness` (`completenessPct%`, `rule3Met ? "MET" : "NOT MET"`), `Students Below Target` (`studentsBelowTargetCount`), `Contributing CLOs` (`mappedClos[]` showing `cloCode: meanAttainmentPct%`).
- **Page 2 (if needed) Cohort Trend & CQI Loop Status:**
  - **Cohort Snapshot (`CohortPayload.lines[]`):** Latest term average & trend direction per year level (`cqiTriggered` flag highlighted).
  - **Open CQI Gaps & Loop Summary (`plo-gap-analysis` & `closing-the-loop`):** Group open items cleanly by outcome (`ploCode`), root cause category, owner role, and humanized loop status pill (`Closed`, `Open — Re-assess`, `Open — Not Implemented`).
- **Signature Block (Bottom of Final Page, `wrap={false}`):**
  - `Prepared by:` Program Chair name + timestamp (`submittedBy`)
  - `Reviewed / Endorsed by:` College Dean (`approvalSteps` for `dean` + decision/timestamp)
  - `Acknowledged by:` AQAU / VPAA (only when present in `approvalSteps[]`)

---

## 4. Corporate UI/UX Polish Checklist

Target these exact patterns uncovered during the frontend audit:

- [ ] **1. Map Raw Status & Loop Enum Strings to Human-Readable Status Pills Everywhere**
  - Currently broken / raw:
    - `components/reports/cqi-institutional-report.tsx` line `52`: `statusBadge()` falls through to `status.replaceAll("_", " ")` -> renders `"pending review"` in plain outline text instead of a styled pill.
    - `components/reports/cqi-institutional-report.tsx` line `1111` & `components/pdf/cqi-institutional-pdf.tsx` line `784`: `entry.loopStatus?.replaceAll("_", " ")` -> renders lowercase `"open not implemented"` and `"open reassess"`.
  - Required mapping (create one shared formatter in `lib/constants/obe.ts` or `lib/store/atoms/cqi.ts` and reuse in UI + PDF):
    | Raw Enum | Display Label | Badge Variant |
    |---|---|---|
    | `pending_review` | `Pending Review` | `info-light` |
    | `acknowledged` | `Approved` / `Acknowledged` | `success-light` |
    | `actioned` | `Actioned` | `success-light` |
    | `dismissed` | `Dismissed` | `secondary` / `destructive-light` |
    | `closed` | `Closed` | `success-light` |
    | `open_reassess` | `Open — Re-assess` | `warning-light` |
    | `open_not_implemented` | `Open — Not Implemented` | `destructive-light` |

- [ ] **2. Collapse Raw `ComputationRun` UUIDs into an Expandable Audit Accordion**
  - Currently exposed inline:
    - `components/reports/cqi-institutional-report.tsx` lines `1231–1241` prints every full `run.id` UUID in a `<p>` block under Section 10.
    - `components/submissions/submission-evidence.tsx` lines `161–171` renders `capture.computationRunId.slice(0, 8)` inline.
  - Required change: Show concise summary text inline (e.g., `"Computed from 4 verified section runs · Latest run May 14, 2026"`), and tuck the raw UUID list (`run.id`, `run.scope`, `run.runAt`) inside a collapsed-by-default **Audit & Computation Traceability** accordion (`<Button aria-expanded={...}>` + toggle state, matching `submission-evidence.tsx` line `181`).

- [ ] **3. Co-locate Pending AI Proposals Directly Beneath Each `NOT MET` Outcome**
  - Currently detached: `components/reports/cqi-institutional-report.tsx` separates `6. Identified Weaknesses` / `10. NOT MET Outcomes` from `7. AI Recommendations`.
  - Required change: Group or cross-link `narrative.recommendations` directly underneath their matching `NOT MET` outcome card/row (matching `evidence_fact_ids` / `problem` course & outcome code) with the **`Proposed, pending faculty review`** pill (`info-light`), keeping **`Existing intervention assessment`** and **`Proposed additions`** (`proposed_additions`) visually distinct and retaining human Approve/Dismiss controls.

- [ ] **4. Add Export Entry Points for the New Mini-Reports**
  - Wire **"Course Attainment Mini-Report (PDF)"** and **"Program Attainment Mini-Report (PDF)"** into `components/dashboard/export-pdf-menu.tsx` (gated cleanly by role / selected dashboard context) and/or as dedicated **"Export Mini-Report PDF"** buttons inside `clo-summary-form.tsx` and `plo-summary-form.tsx`.


---

## 5. Step 2 Integration Guide — Identity Warnings, Attainment Rate & Scoped Reports

> **Scope:** Frontend/backend consumer updates for Step 2 additive fields emitted by `apps/python-server`. All changes are backward-compatible and optional.

### 5.1 Rendering `detected_course_title` & `detected_instructor_name` in Upload Previews

`setup_automation_summary` in `POST /etl/auto-preview` and `POST /upload/auto` (`GET /jobs/{job_id}`) now includes two additional optional fields:
- `detected_course_title`: `string | null` (e.g., `"Introduction to Computing"`)
- `detected_instructor_name`: `string | null` (e.g., `"Sample: Prof. Juan Dela Cruz"`)

**UI Guidance:**
- Display `detected_course_code` + `detected_course_title` together (e.g., **`IT 101 — Introduction to Computing`**) and show **`Instructor: {detected_instructor_name}`** inside the `Auto-Detect from SETUP Sheet` preview card in `ClassRecordUpload` so faculty can visually confirm both subject and teacher before saving.

### 5.2 Rendering Non-Blocking `identity_warnings` During Workbook Upload

`POST /etl/auto-preview` and `GET /jobs/{job_id}` (for `etl_auto` jobs) now return `identity_warnings: IdentityWarning[]`:

```json
[
  {
    "student_id": "2026-0101",
    "direct_name": "John Vianne V.",
    "indirect_name": "john vianne",
    "direct_row": 5,
    "indirect_row": 5,
    "warning_type": "name_variation",
    "message": "Student ID '2026-0101' matched across Direct CLO ('John Vianne V.') and Indirect CLO ('john vianne') with name variation."
  }
]
```

**UI Guidance:**
- **Non-blocking warning only:** Do **not** prevent the instructor from saving the upload. `student_id` has already been used as the authoritative join key, so all Direct + Indirect scores are intact.
- When `identity_warnings.length > 0`, render a dismissible/collapsible **amber warning banner** (`warning-light`) above the preview table: *"Matched {n} student(s) by Student ID with minor name spelling/initial differences between Direct CLO and Indirect CLO."* Expand to list `student_id`, `direct_name` (row), and `indirect_name` (row) so faculty can clean up the Excel sheet in future cycles if desired.

### 5.3 Displaying `clo_attainment_rate_pct` ("Percentage of Students Attaining CLOs")

`POST /analytics/summary` now returns `clo_attainment_rate_pct` alongside existing mean attainment (`mean_attainment_pct` / `program_plo_average`):
- **Top-level:** `summary.clo_attainment_rate_pct` (e.g., `75.0` for 75.00%)
- **Per-group:** `program_summary[prog].clo_attainment_rate_pct`, `department_summary[dept].clo_attainment_rate_pct`, `by_course[course].clo_attainment_rate_pct`, `by_instructor[teacher].clo_attainment_rate_pct`
- **Per-CLO inside each group:** `clos[cloCode].clo_attainment_rate_pct`, `clos[cloCode].attaining_students_count`, `clos[cloCode].assessed_students_count`

**UI Guidance:**
- Label this metric clearly in dashboards and PDF mini-reports as **"CLO Attainment Rate (% of Students Meeting >=70% Target)"** alongside the existing **"Mean Composite Attainment (%)"** so administrators see both the cohort pass-breadth and average score depth.

### 5.4 Per-Teacher, Per-Subject & Per-Program Report Filter Options

`POST /analytics/summary` exposes two new grouped rollup maps:
- **`by_course[courseCode]`**: Consolidates multiple sections/instructors of the same course (`course_title`, `section_count`, `sections[]`, `instructors[]`, `clos`, `plos`, `clo_attainment_rate_pct`, `at_risk_records_count`, `at_risk_students_count`).
- **`by_instructor[instructorName]`**: Reports per-teacher CLO attainment (`clos`, `mean_attainment_pct`, `clo_attainment_rate_pct`, `courses[]`, `sections[]`, `course_count`, `section_count`, `at_risk_records_count`, `at_risk_students_count`).

Both `POST /analytics/summary` and `POST /analytics/cqi-narrative` accept optional scope filters:
- `program_code?: string` (Per-Program filter, e.g., `"BSIT"`)
- `course_code?: string` (Per-Subject filter, e.g., `"IT 101"`)
- `instructor_name?: string` (Per-Teacher filter; anonymized internally before entering CQI Narrative `<FACTS>` so no personal name is echoed in AI outputs)

**UI Guidance:**
- Add a 3-control **Report Scope Filter Bar** (**Program**, **Subject / Course**, **Instructor**) on the analytics & CQI report generation screens, plus dedicated **By Subject (`by_course`)** and **By Teacher (`by_instructor`)** tabs/tables in Program Chair, Dean, and AQAU/VPAA dashboards.


---

## 6. Step 3 Integration Guide — Two-Way F01-Synchronized Class Record Template Download (Kim / Rixyne)

> **Scope & Handoff Status:** Step 3's Python endpoint (`POST /etl/generate-template`) is **complete and verified** in `apps/python-server`. Below are the two remaining webapp tasks for **Kim (`apps/backend`)** and **Rixyne (`apps/frontend`)**.
>
> **WIN-OBE Governance & Privacy Boundary:** Program Chairs govern program-level PLOs and approve the F01 Curriculum Map in the webapp; faculty enter/tailor section CLOs and CLO-to-PLO mappings (either via F01 template pre-fill or directly in `SETUP`), and the Program Chair reviews/approves any variances. Python's `POST /etl/generate-template` strictly rejects student names and student IDs (`extra="forbid"`, HTTP 422) to preserve privacy and statelessness—faculty paste their own class roster into `RECORD`, while OBELISK's `Student ID` primary-key matching + `identity_warnings` handles spelling/middle-initial variations upon upload.

### 6.1 Remaining Task 1 — Webapp Backend Proxy Route (`apps/backend`, Kim)

Expose a unit-scoped route (`GET /api/v1/sections/:id/class-record-template` or `POST /api/v1/ingest/generate-template`) that reads `ClassSection`, `Course`, `Clo`, and `CloToPloMap` from Prisma and streams Python's `.xlsx` response:

1. **Auth & Scope Gate:** Require authenticated session + `assertCanCaptureClassRecords(user.role)` + `assertClassSectionInScope(unitScopeOf(user), sectionId)`.
2. **Read-Only Prisma Query:** Fetch the `ClassSection` with its `Course`, `Term`, `Program`, assigned `Faculty` (`instructorName`), and governed F01 `Clo[]` + `CloToPloMap[]` (ordered by `cloCode` ascending, max 10 CLOs):
   - Map into Python's `GenerateTemplatePayload`:
     ```ts
     const payload = {
       course_code: section.course.code,
       course_title: section.course.title,
       section: `${section.course.program.code} - ${section.sectionCode}`,
       semester_year: `${section.term.semester}, AY ${section.term.schoolYear}`,
       instructor_name: section.faculty?.name ?? user.name,
       program: section.course.program.code,
       clos: section.course.clos.slice(0, 10).map((clo) => ({
         clo_code: clo.code,
         clo_statement: clo.statement,
         blooms_level: clo.bloomsLevel ?? null,
         mapped_plos: clo.cloToPloMaps.map((m) => m.plo.code),
         target_pct: clo.targetAttainmentPct ?? 70.0,
       })),
     };
     ```
3. **Call Python & Stream Back to Browser:**
   - `POST ${PYTHON_ETL_URL}/etl/generate-template` with `Content-Type: application/json` (and `X-Webapp-Secret` if configured; `/etl/*` routes remain open internally).
   - Forward the binary `ArrayBuffer` / stream with `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` and the `Content-Disposition` header returned by Python (e.g., `attachment; filename="IT_101_BSIT-1A_ClassRecord.xlsx"`).
   - Never attach student names/IDs (`extra="forbid"` rejects them with HTTP 422).

### 6.2 Remaining Task 2 — Faculty Upload / Section View Download Button (`apps/frontend`, Rixyne)

- On `components/forms/class-record-upload.tsx` (and/or the section view), when a `classSection` is selected in the dashboard context, render a **"Download Class Record (.xlsx)"** button alongside the upload dropzone.
- Clicking it triggers a `fetch` (with credentials) to `GET /api/v1/sections/${classSection.id}/class-record-template`, converts the response to a `Blob`, and triggers an `<a download>` download using the server-provided `Content-Disposition` filename.
- **Upload Review & Variance Flagging:** Faculty paste their student roster and raw scores into `RECORD` (tailoring section CLOs in `SETUP` if needed) and upload back via **Auto-Detect from SETUP Sheet** (`POST /api/v1/ingest/auto-preview`) -> **Upload via SETUP Auto-Map** (`POST /api/v1/ingest/upload-auto`). Python returns `setup_clos`, `clo_plo_mapping`, and `identity_warnings`; `apps/backend` compares those against stored Prisma F01 records and flags any variances for Program Chair review/approval during upload review/save.

---

## 7. Completed Linear Workflows, Plain-English UI & Upstream Pull Integrations (2026-12-05)

1. **Intent-Driven Guided Workflows (`/workflow/*` with `/kiosk/*` redirects):**
   - `/workflow/course-attainment` (`Course Attainment & Reporting`, Faculty): Verify CLOs & PLO Map $\rightarrow$ Upload Class Record (`F08`) $\rightarrow$ Section Attainment & CAR (`F18` + `F23`, gated on `ComputationRun`) $\rightarrow$ At-Risk Remediation (`action_taken`) + collapsed Specialized Evidence drawer.
   - `/workflow/program-setup` (`Program Outcomes & Setup`, Program Chair): 4 single-purpose steps aligned with IAP `FINAL_v5`: `Program Outcomes (PLOs)` $\rightarrow$ `Curriculum Map & Alignment` $\rightarrow$ `Target Setting (≥70%) & Rubrics` $\rightarrow$ `Assessment Calendar` (`AcademicContextPicker` hides unused class-section dropdowns for `program_chair` & `dean`).
   - `/workflow/program-cqi` (`Program PLO & CQI Cycle`, Program Chair): 6 linear steps: `Program PLO Attainment Summary` (+ Student Breakdown modal) $\rightarrow$ `Year-Level Cohort Tracking` $\rightarrow$ `PLO Gap Analysis` $\rightarrow$ `CQI Action Plan & AI Recommendations` $\rightarrow$ `Closing-the-Loop (CTL) Review` $\rightarrow$ `Annual Program Report (APAR)` (auto-attaching approved `cohort_tracking` submissions).
   - `/workflow/escalation` (`College Validation & Escalation`, Dean): 5 linear steps: `College PAC Validation (F38)` $\rightarrow$ `Systemic Gap Escalation (F39)` $\rightarrow$ `CAPA Plan (F40)` $\rightarrow$ `Assessment Budget` $\rightarrow$ `Resource Monitoring` (`Dean → VPAA`, IAP §4.1.1 Step 10).
2. **Upstream Consolidation Endpoints & Server Actions:**
   - `POST /api/v1/forms/:id/pull-upstream` (`pullGenericFormUpstreamAction`) for `college_pac_peo_summary` (cross-program aggregation across `departmentId` `pac_validation_record`s), `ojt_satisfactory_summary`, `multi_section_clo_consolidation`, and `exit_interview_tabulation`.
   - `POST /api/v1/check/{clo-perception-survey,student-exit-survey}/:id/pull-upstream` (`pullCheckUpstream`).
   - `POST /api/v1/periodic/{alumni-tracer,employer-survey,institutional-review}/:id/pull-upstream` (`pullPeriodicUpstream`, with institution-wide `institutional_review` supporting optional `programId`).
3. **Plain-English Layouts & Live Metrics:** `FormLayoutEditor` supports column `tooltip` hints, live row auto-calculations (`recomputeRowMetrics`), `+ Add row` on empty addable tables, `hideWizardStepper`, and `RoleFrequencyBanner` inside `FormDocument`; `ExhibitionFeedbackForm` uses structured per-PLO `0–10` numeric inputs instead of raw JSON.
4. **Verification Snapshot:** Backend `bun run test:unit` **305 passed / 0 failed**; Frontend `bun test` **36 passed / 0 failed**, `bunx oxlint` **0 errors / 0 warnings**, and `bun run build` **54/54 routes built cleanly**.
