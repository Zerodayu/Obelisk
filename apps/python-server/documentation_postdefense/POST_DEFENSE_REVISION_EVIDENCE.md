# Post-Defense Revision Evidence — Step 1: Additive Zero-Typing Excel Automation

> **Folder Note:** Located in `apps/python-server/documentation_postdefense/` to stay cleanly separated from pre-defense documentation under `apps/python-server/documentations/` and `system-docs/`.
>
> **Companion Documents:**
> - **Python ETL Integration Contract:** [INTEGRATION.md](../documentations/INTEGRATION.md)
> - **Post-Defense Step 1 Changelog:** [CHANGELOG_POST_DEFENSE.md](CHANGELOG_POST_DEFENSE.md)
> - **Frontend Teammate Handoff & Mini-Report Spec:** [FRONTEND_TEAMMATE_HANDOFF.md](FRONTEND_TEAMMATE_HANDOFF.md)

---

## 1. Revision Objective & Panel Alignment

During the defense, the panel highlighted manual re-encoding friction when faculty and program chairs upload AUN-OBE class records: course metadata, section codes, CLO definitions, Bloom\x27s taxonomy levels, target attainment thresholds, and CLO-to-PLO mappings already exist inside the workbook\x27s `SETUP` sheet, yet previously had to be manually re-entered or managed out-of-band.

**Step 1** resolves this via **Additive Zero-Typing Excel Automation**:

1. **Zero-Typing `SETUP` Extraction (`apps/python-server`):**
   - Preserves all existing `Direct CLO` and `Indirect CLO` validation and **70% Direct / 30% Indirect composite math** (`Formula 1A`, 4-tier CLO levels, `Rule 1` completeness).
   - Additionally extracts from the workbook\x27s `SETUP` sheet:
     - **Header metadata:** `Course Title`, `Course Code`, `Section`, `Term / AY`, `Faculty Name`, `Program`.
     - **`CLO MASTER LIST` table:** `CLO Code`, `CLO Statement`, `Bloom\x27s Level`, `Mapped PLO(s)`, and `Target Attainment %`. Comma-separated PLO entries (e.g., `"PLO2, PLO3"`) are automatically split into structured `clo_plo_mapping` objects:
       ```json
       {
         "clo_code": "CLO2",
         "plo_code": "PLO2",
         "correlation_strength": 1.0,
         "blooms_level": "Analyze",
         "clo_statement": "Analyze the time and space complexity of algorithms",
         "target_pct": 70.0
       }
       ```
     - **`setup_automation_summary` block:** `{ detected_course_code, detected_section, detected_program, clo_count, auto_mapped_plo_pairs_count }` for immediate UI and panel verification.
2. **100% Backward Compatibility & Fallback Safety:**
   - Existing `POST /upload`, `/etl/extract`, `/etl/transform`, `/etl/load`, `/etl/pipeline`, and `ExcelExtractor.extract()` remain **completely untouched**.
   - Webapp `POST /ingest/upload` and default upload UX remain intact as a zero-regression backup.
3. **Stateless Compute Engine Boundary Preserved:**
   - `apps/python-server` performs zero database reads or writes; async job tracking uses Redis only, synchronous preview uses an ephemeral `tempfile.TemporaryDirectory()`, and `pytest` runs completely offline without external `.env` API keys.

---

## 2. Technical Implementation Summary

### 2.1 Files Added & Modified

#### `apps/python-server`
| File | Change Type | Purpose |
|---|---|---|
| `app/etl/etl_const.py` | Modified | Added `SetupSheet` constants (`CLO_MASTER_LIST_TITLE`, column indices, stop prefixes, ignored PLO tokens, `DEFAULT_CORRELATION_STRENGTH = 1.0`). |
| `app/schemas/class_record.py` | Modified | Added strict Pydantic v2 (`ConfigDict(extra="forbid")`) schemas: `SetupCloMappingEntry`, `SetupCloDefinition`, `SetupAutomationSummary`; added private attributes on `ClassRecordHeader` for setup automation transport. |
| `app/etl/extract/extractor.py` | Modified | Extended `ExtractionResult` (keeping 3-tuple compatibility); added `ExcelExtractor.extract_with_setup_mappings()`, `_extract_setup_clo_master_list()`, `_parse_percentage_float()`, and module helper `extract_workbook_with_setup_mappings()`. Preserved `ExcelExtractor.extract()` untouched. |
| `app/etl/abstracts.py` | Modified | Preserved `run_full_pipeline()`; added `run_auto_pipeline()`. |
| `app/etl/load/loader.py` | Modified | Updated `DummyLoader.load()` to attach `setup_automation_summary` and `setup_clos` only when populated by the auto pipeline. |
| `app/workers/worker.py` | Modified | Routed `job["type"] == "etl_auto"` to `run_auto_pipeline()` while keeping default `"etl"` jobs on `run_full_pipeline()`. |
| `app/api/routes/upload.py` | Modified | Preserved `POST /upload` untouched; added `POST /upload/auto` (`202 Accepted`, enqueues `"etl_auto"`). |
| `app/api/routes/etl.py` | Modified | Preserved existing `/etl/*` routes untouched; added synchronous `POST /etl/auto-preview` (no Redis or `UPLOAD_FOLDER` persistence). |
| `pyproject.toml` | Modified | Configured `[tool.pytest.ini_options] testpaths = ["testing_modules_post_defense"]`. |
| `testing_modules_post_defense/test_setup_automation.py` | Added | Unit & integration suite covering `extract_workbook_with_setup_mappings`, `POST /etl/auto-preview`, `POST /upload/auto` -> `GET /jobs/{job_id}`, fallback behavior when `SETUP` / `Mapped PLO(s)` are omitted, and legacy `POST /upload` parity. |
| `documentations/INTEGRATION.md` | Modified | Updated Template Rule #3 and Endpoint 1 with `POST /upload/auto`, `POST /etl/auto-preview`, and SETUP mapping/summary schema tables while keeping legacy fallback contracts intact. |

#### `apps/backend`
| File | Change Type | Purpose |
|---|---|---|
| `lib/ingest/ingest-client.ts` | Modified | Kept `upload()` untouched; added `SetupCloMappingEntry`, `SetupCloDefinition`, `SetupAutomationSummary`, `AutoPreviewResponse` types and `uploadAuto()` + `autoPreview()` methods; exported `IngestClient` for unit testing. |
| `src/v1/ingest/model.ts` | Modified | Added `AutoPreviewSchema` (`{ file: t.File(...) }`). |
| `src/v1/ingest/service.ts` | Modified | Extended `TypedEtlLoadedData` / `UploadPreview` with optional SETUP automation fields; added `IngestService.startUploadAuto()` and `IngestService.autoPreview()` (read-only unit-scoped `ClassSection` auto-matching). |
| `src/v1/ingest/controller.ts` | Modified | Kept `POST /ingest/upload` untouched; added `POST /ingest/upload-auto` and `POST /ingest/auto-preview` with auth, capture-role, and unit-scope enforcement. |
| `test/unit/ingest.test.ts` | Modified | Added unit tests verifying `IngestClient.uploadAuto` (`/upload/auto`) and `IngestClient.autoPreview` (`/etl/auto-preview`). |

#### `apps/frontend`
| File | Change Type | Purpose |
|---|---|---|
| `lib/store/atoms/ingest.ts` | Modified | Added `SetupCloMappingEntry`, `SetupCloDefinition`, `SetupAutomationSummary`, `AutoPreviewResponse` interfaces and optional SETUP fields on `UploadPreview`. |
| `components/forms/class-record-upload.tsx` | Modified | Kept default **"Upload & Process"** (`POST /ingest/upload`) intact; added **"Auto-Detect from SETUP Sheet"** (`POST /ingest/auto-preview`), detected `CLO MASTER LIST` table, 1-click **"Apply Matched Section"**, and additive **"Upload via SETUP Auto-Map"** (`POST /ingest/upload-auto`). |
| `components/dashboard/add-class-section-dialog.tsx` | Modified | Added **"Auto-Detect from SETUP Sheet"** `.xlsx` picker calling `POST /ingest/auto-preview` to pre-fill `Program`, `Section code`, `Course code`, `Course title`, and `CLOs` (with Bloom\x27s levels, mapped PLOs, and target % indicators). |

---

### 2.2 New Endpoint Contracts

#### A. Python Service (`apps/python-server`)

1. **`POST /upload/auto`**
   - **Auth:** Optional `X-Webapp-Secret` header when `OBELISK_WEBAPP_SHARED_SECRET` is configured.
   - **Request:** `multipart/form-data` with `.xlsx` / `.xls` / `.csv` `file`.
   - **Response (`202 Accepted`):**
     ```json
     { "job_id": "<uuid>", "status": "queued" }
     ```
   - **Behavior:** Saves upload to `UPLOAD_FOLDER` and enqueues a Redis job with `type: "etl_auto"`. Worker executes `run_auto_pipeline`, populating `result.loaded.clo_plo_mapping`, `result.loaded.setup_clos`, and `result.loaded.setup_automation_summary`, retrieved via the existing `GET /jobs/{job_id}` endpoint.

2. **`POST /etl/auto-preview`**
   - **Auth:** None on `/etl/*` debug/preview routes (consistent with `/etl/extract`–`/etl/pipeline`).
   - **Request:** `multipart/form-data` with `.xlsx` `file`.
   - **Response (`200 OK`):**
     ```json
     {
       "status": "ok",
       "received_records": 150,
       "header": { ... },
       "section": { "code": "1A", "program": "BSIT", "year_level": 1, "section_letter": "A", "raw": "BSIT - 1A" },
       "section_extraction": "ok",
       "setup": { "course_code": "...", "course_title": "...", "term": "...", "faculty_name": "...", "program": "..." },
       "setup_clos": [ ... ],
       "clo_plo_mapping": [ ... ],
       "setup_automation_summary": {
         "detected_course_code": "IT 101",
         "detected_section": "BSIT - 1A",
         "detected_program": "BSIT",
         "clo_count": 5,
         "auto_mapped_plo_pairs_count": 8
       },
       "attainments": [ ... ]
     }
     ```
   - **Error (`400 Bad Request`):** Returns structured `OBELISKError` payload (e.g., `MissingWorksheet`) if workbook is invalid.

#### B. Webapp Backend Proxy (`apps/backend`, `/api/v1`)

1. **`POST /api/v1/ingest/auto-preview`**
   - **Auth & Gate:** Authenticated session + `assertCanCaptureClassRecords(role)` + read-only unit-scoped `prisma.classSection` lookup.
   - **Request:** `multipart/form-data` with `file`.
   - **Response (`200 OK`):** Forwards Python `/etl/auto-preview` summary + `students`, `rows`, `atRisk`, and optional `matchedSection` (`id`, `sectionCode`, `course`, `term`) so the UI can select the matching section in one click or pre-fill `AddClassSectionDialog`.

2. **`POST /api/v1/ingest/upload-auto`**
   - **Auth & Gate:** Authenticated session + `assertCanCaptureClassRecords(role)` + `assertClassSectionInScope(unit, classSectionId)`.
   - **Request:** `multipart/form-data` (`file`, `classSectionId`).
   - **Response (`200 OK`):** `{ "jobId": "<uuid>" }` — creates an `UploadRecord`, forwards to Python `POST /upload/auto`, and reuses existing `GET /ingest/upload/:jobId/status` + `POST /ingest/upload/:jobId/save` review-before-save flow.

---

### 2.3 Data Flow Architecture

```mermaid
flowchart LR
    UI["Frontend UI (ClassRecordUpload & AddClassSectionDialog)"]
    BE_PREVIEW["POST /api/v1/ingest/auto-preview"]
    BE_AUTO["POST /api/v1/ingest/upload-auto"]
    BE_LEGACY["POST /api/v1/ingest/upload (Untouched Fallback)"]

    PY_PREVIEW["Python POST /etl/auto-preview (Sync Temp Dir)"]
    PY_AUTO["Python POST /upload/auto (Redis job: etl_auto)"]
    PY_LEGACY["Python POST /upload (Redis job: etl)"]

    EXT_AUTO["extract_workbook_with_setup_mappings() + SimpleTransformer"]
    EXT_LEG["ExcelExtractor.extract() + SimpleTransformer"]
    DB[("Webapp PostgreSQL (Prisma)")]

    UI -- "Auto-Detect from SETUP Sheet" --> BE_PREVIEW --> PY_PREVIEW --> EXT_AUTO
    EXT_AUTO -- "header, setup_clos, clo_plo_mapping, summary, attainments" --> BE_PREVIEW
    BE_PREVIEW -- "+ matchedSection (read-only unit lookup)" --> UI

    UI -- "Upload via SETUP Auto-Map" --> BE_AUTO --> PY_AUTO --> EXT_AUTO
    EXT_AUTO -- "GET /jobs/{id} -> Review & Save" --> DB

    UI -- "Upload & Process (Legacy Backup)" --> BE_LEGACY --> PY_LEGACY --> EXT_LEG
    EXT_LEG -- "GET /jobs/{id} -> Review & Save" --> DB
```

---

## 3. Verification & Automated Evidence

### 3.1 Test Execution Summary

| Component | Command | Result |
|---|---|---|
| **Python Server (New Offline `pytest` Suite)** | `env -u GEMINI_API_KEY -u GOOGLE_API_KEY -u OBELISK_WEBAPP_SHARED_SECRET .venv/bin/python -m pytest -v` | **5 passed, 0 failed** (5/5 in `testing_modules_post_defense/test_setup_automation.py`, verified without external `.env` API keys or Redis). |
| **Python Server (Legacy Offline Verification)** | `.venv/bin/python -B testing_modules/old_test/run_all.py` | **50 unittests passed** (0 failures, 0 errors, 0 skipped) + `test_validate` **PASS** (exit 0) + `test_ai_module` **PASS** (exit 0). |
| **Webapp Backend (Unit Suite)** | `env -C apps/backend bun run test:unit` | **256 pass, 0 fail** (1,983 `expect()` calls across 26 files, including new `IngestClient SETUP automation methods` tests). |
| **Webapp Backend (Lint & Typecheck)** | `env -C apps/backend bun run lint` & `bun run typecheck` | `lint`: **0 errors** (clean). `typecheck`: **0 errors** in all ingest/application files (only 2 pre-existing errors in root `probe.ts`). |
| **Webapp Frontend (Lint & Typecheck)** | `env -C apps/frontend bunx oxlint lib/store/atoms/ingest.ts components/forms/class-record-upload.tsx components/dashboard/add-class-section-dialog.tsx` & `bunx tsc --noEmit` | `oxlint` on modified files: **0 warnings, 0 errors**. `tsc --noEmit`: **0 errors** in modified files (4 pre-existing errors in `components/ui/{dialog,progress,toast}.tsx`). |

---

### 3.2 Sample Output Captured from `POST /etl/auto-preview`

Executed directly against `apps/python-server/classrecord_templates/JMCFI_Class_Record_Template_AUN-OBE(mixed).xlsx` (30 students × 5 CLOs = 150 attainment records; `attainments` truncated to first 2 rows below):

```json
{
  "status": "ok",
  "received_records": 150,
  "header": {
    "course_code": "IT 101",
    "course_title": "Introduction to Computing",
    "course_type": "LECTURE",
    "section": "BSIT - 1A",
    "semester_year": "1st Sem, AY 2026-2027",
    "instructor_name": "Sample: Prof. Juan Dela Cruz",
    "no_of_students": 30,
    "threshold": 0.7,
    "grading_system": null,
    "workbook_configured_weights_unused": null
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
  "setup_automation_summary": {
    "detected_course_code": "IT 101",
    "detected_section": "BSIT - 1A",
    "detected_program": "BSIT",
    "clo_count": 5,
    "auto_mapped_plo_pairs_count": 8
  },
  "setup_clos": [
    {
      "clo_code": "CLO1",
      "clo_statement": "Design and implement basic data structures (arrays, linked lists, stacks, queues)",
      "blooms_level": "Apply",
      "mapped_plos": ["PLO2"],
      "target_pct": 70.0
    },
    {
      "clo_code": "CLO2",
      "clo_statement": "Analyze the time and space complexity of algorithms",
      "blooms_level": "Analyze",
      "mapped_plos": ["PLO2", "PLO3"],
      "target_pct": 70.0
    },
    {
      "clo_code": "CLO3",
      "clo_statement": "Implement sorting and searching algorithms correctly and efficiently",
      "blooms_level": "Apply",
      "mapped_plos": ["PLO2"],
      "target_pct": 70.0
    },
    {
      "clo_code": "CLO4",
      "clo_statement": "Design and implement tree and graph-based data structures",
      "blooms_level": "Create",
      "mapped_plos": ["PLO2", "PLO3"],
      "target_pct": 70.0
    },
    {
      "clo_code": "CLO5",
      "clo_statement": "Develop a working program that integrates multiple data structures to solve a real problem",
      "blooms_level": "Create",
      "mapped_plos": ["PLO2", "PLO4"],
      "target_pct": 70.0
    }
  ],
  "clo_plo_mapping": [
    {
      "clo_code": "CLO1",
      "plo_code": "PLO2",
      "correlation_strength": 1.0,
      "blooms_level": "Apply",
      "clo_statement": "Design and implement basic data structures (arrays, linked lists, stacks, queues)",
      "target_pct": 70.0
    },
    {
      "clo_code": "CLO2",
      "plo_code": "PLO2",
      "correlation_strength": 1.0,
      "blooms_level": "Analyze",
      "clo_statement": "Analyze the time and space complexity of algorithms",
      "target_pct": 70.0
    },
    {
      "clo_code": "CLO2",
      "plo_code": "PLO3",
      "correlation_strength": 1.0,
      "blooms_level": "Analyze",
      "clo_statement": "Analyze the time and space complexity of algorithms",
      "target_pct": 70.0
    },
    {
      "clo_code": "CLO3",
      "plo_code": "PLO2",
      "correlation_strength": 1.0,
      "blooms_level": "Apply",
      "clo_statement": "Implement sorting and searching algorithms correctly and efficiently",
      "target_pct": 70.0
    },
    {
      "clo_code": "CLO4",
      "plo_code": "PLO2",
      "correlation_strength": 1.0,
      "blooms_level": "Create",
      "clo_statement": "Design and implement tree and graph-based data structures",
      "target_pct": 70.0
    },
    {
      "clo_code": "CLO4",
      "plo_code": "PLO3",
      "correlation_strength": 1.0,
      "blooms_level": "Create",
      "clo_statement": "Design and implement tree and graph-based data structures",
      "target_pct": 70.0
    },
    {
      "clo_code": "CLO5",
      "plo_code": "PLO2",
      "correlation_strength": 1.0,
      "blooms_level": "Create",
      "clo_statement": "Develop a working program that integrates multiple data structures to solve a real problem",
      "target_pct": 70.0
    },
    {
      "clo_code": "CLO5",
      "plo_code": "PLO4",
      "correlation_strength": 1.0,
      "blooms_level": "Create",
      "clo_statement": "Develop a working program that integrates multiple data structures to solve a real problem",
      "target_pct": 70.0
    }
  ],
  "attainments": [
    {
      "student_id": "2024-00123",
      "student_name": "Cruz, Andrea A.",
      "clo_code": "CLO1",
      "tla_pct": null,
      "at_pct": null,
      "exam_pct": null,
      "output_pct": null,
      "direct_clo_attainment_pct": 0.44761904761904764,
      "indirect_clo_attainment_pct": 60.0,
      "composite_clo_attainment_pct": 49.33,
      "met_threshold": false,
      "clo_level": "Below Basic",
      "formula_version": "70_30_v1",
      "is_record_complete": true,
      "section_completeness_pct": 1.0,
      "rule1_met": true,
      "excluded_reason": null
    },
    {
      "student_id": "2024-00123",
      "student_name": "Cruz, Andrea A.",
      "clo_code": "CLO2",
      "tla_pct": null,
      "at_pct": null,
      "exam_pct": null,
      "output_pct": null,
      "direct_clo_attainment_pct": 0.4666666666666667,
      "indirect_clo_attainment_pct": 60.0,
      "composite_clo_attainment_pct": 50.67,
      "met_threshold": false,
      "clo_level": "Below Basic",
      "formula_version": "70_30_v1",
      "is_record_complete": true,
      "section_completeness_pct": 1.0,
      "rule1_met": true,
      "excluded_reason": null
    }
  ]
}
```


---

# Post-Defense Revision Evidence — Step 2: Analytics Enhancements, Identity Variation Warnings & Scoped Reporting

## 1. Defense Minutes Mapping (Dr. Murcia & Sir Efrhain)

| Panel Member / Feedback | Step 2 Implementation | Code Location |
|---|---|---|
| **Dr. Murcia:** Report *"Percentage of Students Attaining CLOs"* using $\frac{1}{k}\sum_{i=1}^{k}\left(\frac{\text{students\_attaining\_clo}_i}{\text{total\_assessed\_students}_i} \times 100\right)$ alongside existing composite averages. | Implemented `_compute_clo_attainment_rate_pct()` (rounded to 2 decimal places) and exposed `clo_attainment_rate_pct` at overall, per-program, per-department, per-AVP, per-course, per-instructor, and per-CLO levels in `POST /analytics/summary`. | `app/analytics/institutional_summary.py` |
| **Sir Efrhain:** Keep `student_id` authoritative across `Direct CLO` and `Indirect CLO`, and surface non-blocking warnings when the same `student_id` has name variations (e.g., middle initial or spelling difference) without rejecting or duplicating student rows. | Added `.strip().upper()` comparison in `ExcelExtractor._extract_sync()` when `include_setup_mappings=True`, emitting structured `IdentityWarning` entries under `identity_warnings` on `extract_with_setup_mappings()`, `POST /etl/auto-preview`, and `POST /upload/auto` (`GET /jobs/{job_id}`). | `app/schemas/class_record.py`, `app/etl/extract/extractor.py`, `app/etl/load/loader.py`, `app/api/routes/etl.py` |
| **Panel (Program Chair / Dean / AQAU):** Support Per-Subject (`course_code`) and Per-Teacher (`instructor_name`) rollups and allow scoping reports & AI pedagogy insights by program, subject, or instructor. | Added `by_course` (`aggregate_by_course()`) and `by_instructor` (`aggregate_by_instructor()`) rollups to `POST /analytics/summary`, plus optional `program_code`, `course_code`, and `instructor_name` filters on both `POST /analytics/summary` and `POST /analytics/cqi-narrative` (preserving `extra="forbid"` and anonymizing `instructor_name` before `<FACTS>`). | `app/schemas/institutional_summary.py`, `app/analytics/institutional_summary.py`, `app/schemas/cqi_narrative.py`, `app/analytics/cqi_narrative.py` |
| **Panel (Upload Usability):** Show full course title and instructor name immediately during `SETUP` auto-detection previews. | Added `detected_course_title` and `detected_instructor_name` to `SetupAutomationSummary`, populated directly from the `SETUP` sheet with header fallback. | `app/schemas/class_record.py`, `app/etl/extract/extractor.py` |

---

## 2. Explicit Scope & Architectural Boundaries

1. **Zero Registrar / SIS / GEO Live Database Connection:** `apps/python-server` remains a 100% stateless pure-compute microservice. It does not connect to JMCFI's Registrar, Student Information System (SIS), GEO, or any PostgreSQL/SQL database. All student rosters, grades, and survey ratings arrive strictly via uploaded `.xlsx` class-record workbooks or HTTP JSON payloads from the webapp backend.
2. **Dual-Purpose Class Record Workbook Design:** The AUN-OBE Excel workbook (`SETUP`, `Direct CLO`, `Indirect CLO`) continues to serve simultaneously as the instructor's class record and OBELISK's single-upload automation source, with zero duplicate re-encoding required in the webapp UI.
3. **Privacy-Preserving Scoped Narratives:** Even when `instructor_name` is supplied as a scope filter on `POST /analytics/cqi-narrative`, personal faculty names are never injected into `<FACTS>` or LLM prompts (only non-PII `fact_scope_instructor` is emitted), and `FORBIDDEN_STUDENT_KEYS` + `extra="forbid"` remain enforced with HTTP 422.
4. **100% Backward Compatibility:** `POST /upload`, `ExcelExtractor.extract()`, `run_full_pipeline()`, and all legacy `/etl/*` and `/analytics/*` payloads continue to behave identically without modification.

---

## 3. Step 2 Verification & Captured JSON Outputs

### 3.1 Offline Test Execution Summary

| Component | Command | Result |
|---|---|---|
| **Python Server (Offline `pytest` Suite)** | `env -u GEMINI_API_KEY -u GOOGLE_API_KEY -u OBELISK_WEBAPP_SHARED_SECRET .venv/bin/python -m pytest -v` | **9 passed, 0 failed** (5 in `testing_modules_post_defense/test_setup_automation.py`, 4 in `testing_modules_post_defense/test_step2_analytics_enhancements.py`) |
| **Python Server (Legacy Offline Verification)** | `.venv/bin/python -B testing_modules/old_test/run_all.py` | **50 unittests passed** (0 failures, 0 errors, 0 skipped) + `test_validate` **PASS** (exit 0) + `test_ai_module` **PASS** (exit 0) |

### 3.2 Captured Output — `POST /etl/auto-preview` (`identity_warnings` & Enriched `SetupAutomationSummary`)

```json
{
  "status": "ok",
  "received_records": 2,
  "setup_automation_summary": {
    "detected_course_code": "IT 202",
    "detected_course_title": "Data Structures and Algorithms",
    "detected_section": "BSIT - 2A",
    "detected_program": "BSIT",
    "detected_instructor_name": "Prof. Alan Turing",
    "clo_count": 1,
    "auto_mapped_plo_pairs_count": 1
  },
  "identity_warnings": [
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
}
```

### 3.3 Captured Output — `POST /analytics/summary` (`clo_attainment_rate_pct`, `by_course`, `by_instructor`)

Verified with 4 CLOs having `8/10`, `7/10`, `9/10`, `6/10` attaining students (`(80 + 70 + 90 + 60) / 4 = 75.0`):

```json
{
  "period": {
    "type": "semester",
    "label": "1st Sem, AY 2026-2027"
  },
  "clo_attainment_rate_pct": 75.0,
  "program_summary_rate": 75.0,
  "by_course": {
    "IT 101": {
      "course_title": "Introduction to Computing",
      "section_count": 1,
      "sections": [
        "BSIT - 1A"
      ],
      "instructors": [
        "Prof. Juan Dela Cruz"
      ],
      "clo_attainment_rate_pct": 75.0,
      "at_risk_records_count": 10
    }
  },
  "by_instructor": {
    "Prof. Juan Dela Cruz": {
      "courses": [
        "IT 101"
      ],
      "clo_attainment_rate_pct": 75.0,
      "mean_attainment_pct": 0.7550000000000001,
      "at_risk_records_count": 10,
      "at_risk_students_count": 4
    }
  }
}
```

### 3.4 Captured Output — Scoped `POST /analytics/cqi-narrative` (With PII-Safe `instructor_name` Filter)

```json
{
  "status": "ok",
  "summary": "Analysis of current term attainment reveals performance gaps in IT 101/CLO1 relative to target.",
  "missing_sections": [
    "cqi_entries"
  ],
  "fact_ids": [
    "fact_scope_program_code",
    "fact_scope_course_code",
    "fact_scope_instructor",
    "fact_meta_program_code",
    "fact_meta_program_name",
    "fact_meta_term_label",
    "fact_meta_academic_year",
    "fact_count_enrolled",
    "fact_count_assessed",
    "fact_clo_IT_101_CLO1_course",
    "fact_clo_IT_101_CLO1_target",
    "fact_clo_IT_101_CLO1_direct",
    "fact_clo_IT_101_CLO1_indirect",
    "fact_clo_IT_101_CLO1_composite",
    "fact_clo_IT_101_CLO1_complete",
    "fact_clo_IT_101_CLO1_status",
    "fact_cqi_entries_summary"
  ],
  "scope_facts": [
    {
      "fact_id": "fact_scope_program_code",
      "label": "Report Scope Program Code",
      "value": "BSIT",
      "unit": null,
      "scope": "metadata",
      "source_field": "program_code"
    },
    {
      "fact_id": "fact_scope_course_code",
      "label": "Report Scope Course Code",
      "value": "IT 101",
      "unit": null,
      "scope": "metadata",
      "source_field": "course_code"
    },
    {
      "fact_id": "fact_scope_instructor",
      "label": "Report Scope Level",
      "value": "Single-instructor scoped pedagogy review (identity anonymized)",
      "unit": null,
      "scope": "metadata",
      "source_field": "instructor_name"
    }
  ]
}
```


---

# Post-Defense Revision Evidence — Step 3: Two-Way F01-Synchronized Class Record Template Generator

## 1. Two-Way F01-to-Excel Synchronization Workflow

Steps 1 and 3 together establish a zero-re-encoding two-way workflow aligned with WIN-OBE governance:

```mermaid
flowchart LR
    PC["Program Chair Governs Program PLOs & Approves F01 Curriculum Map in Webapp"]
    BE["Webapp Backend Reads F01 from Prisma"]
    PY_GEN["Python POST /etl/generate-template (In-Memory BytesIO + BLANK.xlsx)"]
    FAC["Faculty Downloads IT_101_BSIT-1A_ClassRecord.xlsx, Pastes Roster/Scores, Tailors CLOs if Needed & Uploads"]
    PY_AUTO["Python POST /etl/auto-preview & POST /upload/auto -> Backend Variance Review"]

    PC --> BE --> PY_GEN --> FAC --> PY_AUTO
```

1. **Governance & Authorship Model (WIN-OBE):** Program Chairs govern program-level PLOs and approve the F01 Curriculum Map in the webapp; faculty enter/tailor section CLOs and CLO-to-PLO mappings (either via F01 template pre-fill or directly in `SETUP`), and the Program Chair reviews/approves any variances.
2. **Pre-Filled Blank Workbook Generation (`POST /etl/generate-template`):** Python loads the master blank workbook (`classrecord_templates/JMCFI_Class_Record_Template_AUN-OBE_BLANK.xlsx`), preserves every sheet (`Dashboard`, `Direct CLO`, `README`, `Indirect CLO`, `SETUP`, `RECORD`, `GRADES`, `PRINTABLE (per grading)`, `PRINTABLE (GRADESHEET)`, `F12`) and dynamic formula intact—retaining `RECORD`'s 9 standard Prelim/Midterm/Final assessment columns (`E7:M11`) while leaving titles (Row 9), dates (Row 10), CLO tags (Row 12), max scores (Row 13), and student rows (`Row 14+`) blank—injects F01 metadata into `SETUP!B3:D5`, clears `SETUP!A9:E18`, writes up to 10 F01 CLOs/PLOs into rows `9..18`, and streams the `.xlsx` directly from `io.BytesIO()`.
3. **Roster & Privacy Boundary:** `POST /etl/generate-template` rejects student names and student IDs (`extra="forbid"`, HTTP 422) to preserve privacy and statelessness—so **faculty paste their own class roster into `RECORD`**, while OBELISK's `Student ID` primary-key matching + `identity_warnings` handles spelling/middle-initial variations upon upload.
4. **Stateless Round-Trip & Backend Variance Flagging:** Because `Direct CLO!C3`, `Indirect CLO!C4`, `Dashboard!A14`, and `F12!D4` reference `SETUP!A9..A18` dynamically via Excel formulas, the faculty member pastes student scores/ratings and uploads the file once. Python's round-trip verification confirms **the generated `.xlsx` parses back identically to the F01 payload sent to `POST /etl/generate-template`**, while **database-level F01 comparison and variance flagging** (`setup_clos` and `clo_plo_mapping` vs. stored Prisma F01 records) is performed by the **webapp backend (`apps/backend`)** during upload review/save.

---

## 2. Explicit Scope & Architectural Boundaries Preserved

- **100% Stateless Execution:** Zero database reads/writes, zero Redis state, zero disk writes (`io.BytesIO()` only), and zero Registrar/SIS/GEO live connections.
- **Strict Input Validation (`extra="forbid"`):** `GenerateTemplatePayload` and `TemplateCloItem` reject unknown fields, student PII fields (`student_name`, `student_id`), blank required fields, and `len(clos) > 10` with HTTP 422.
- **Zero Regression:** `POST /upload`, `POST /upload/auto`, `POST /etl/auto-preview`, and all existing `/etl/*` and `/analytics/*` routes remain untouched.

---

## 3. Step 3 Verification & Round-Trip Evidence

### 3.1 Test Execution Summary

| Component | Command | Result |
|---|---|---|
| **Python Server (Offline `pytest` Suite)** | `env -u GEMINI_API_KEY -u GOOGLE_API_KEY -u OBELISK_WEBAPP_SHARED_SECRET .venv/bin/python -m pytest -v` | **13 passed, 0 failed** (5 in `testing_modules_post_defense/test_setup_automation.py`, 4 in `testing_modules_post_defense/test_step2_analytics_enhancements.py`, 4 in `testing_modules_post_defense/test_step3_template_generator.py`) |
| **Python Server (Legacy Offline Verification)** | `.venv/bin/python -B testing_modules/old_test/run_all.py` | **50 unittests passed** (0 failures, 0 errors, 0 skipped) + `test_validate` **PASS** (exit 0) + `test_ai_module` **PASS** (exit 0) |

### 3.2 Verified Round-Trip, Edge-Case & Same-Score Parity Assertions (`testing_modules_post_defense/test_step3_template_generator.py`)

- **HTTP Response Headers:** `200 OK`, `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `Content-Disposition: attachment; filename="IT_101_BSIT-1A_ClassRecord.xlsx"`.
- **Workbook Integrity & Dynamic Formulas:** Confirmed all institutional worksheets preserved, `SETUP!B3:D5` and `SETUP!A9:E11` populated from the F01 payload, `SETUP!A12:E18` cleared to `None`, `F12!D76:H76` referencing `'Direct CLO'!I72/P72/W72/AD72/AK72` without `#REF!`, and dynamic formulas (`Dashboard!A14`, `Direct CLO!C3`, `Indirect CLO!C4`, `F12!D4`) intact.
- **Edge-Case CLO & Roster Scaling:** Verified `1 CLO`, `5 CLOs`, and `10 CLOs` (max capacity) round-trips, `11 CLOs` rejection (`422`), and `1 student` / `30 students` roster extraction scaling (`no_of_students == 1` -> 3 attainment rows; `no_of_students == 30` -> 150 attainment rows).
- **150-Row Same-Score Behavioral Diff (`mixed(1).xlsx` Parity):** Generated an `IT 101` workbook via `POST /etl/generate-template`, injected the exact 30 students' `RECORD` assessments (`A14:D43`, `E7:Q43`) and `F12` ratings (`D5:H34`) from `JMCFI_Class_Record_Template_AUN-OBE(mixed)(1).xlsx`, recalculated via LibreOffice, and verified **0 differences across all 150 `StudentCLOAttainment` rows** (`student_id`, `student_name`, `clo_code`, `direct_clo_attainment_pct`, `indirect_clo_attainment_pct`, `composite_clo_attainment_pct`, `met_threshold`, `clo_level`).

### 3.3 Institutional Grading & Formula Parity Audit (`mixed(1).xlsx` vs. `POST /etl/generate-template`)

Audited the generated `IT 101` workbook (backed by `classrecord_templates/JMCFI_Class_Record_Template_AUN-OBE_BLANK.xlsx` using `IT 101` F01 metadata and 5 CLOs) cell-by-cell against `classrecord_templates/JMCFI_Class_Record_Template_AUN-OBE(mixed)(1).xlsx`:

| Sheet / Area Audited | Audit Result | Details |
|---|---|---|
| **Worksheet Parity (11/11)** | **PASS** | Exact sheet list and order preserved: `Dashboard`, `Direct CLO`, `README`, `Indirect CLO`, `SETUP`, `RECORD`, `GRADES`, `PRINTABLE (per grading)`, `PRINTABLE (GRADESHEET)`, `F12`, `Sheet1`. |
| **`GRADES` (`410×86`)** | **0 diffs** | `0` formula diffs, `0` literal diffs, `0` errors. Preserves `CLASS TYPE` (`LECTURE`), `WEIGHTED DISTRIBUTION` (`40/20/40`), `GRADING SYSTEM` (`60-40`), `TERM` (`FIRST SEMESTER`), row `11` max-score links, and transmutation table `AG:AH`. |
| **`PRINTABLE (per grading)` & `PRINTABLE (GRADESHEET)`** | **0 diffs** | `0` formula diffs, `0` literal diffs, `0` errors vs. `mixed(1).xlsx`. |
| **`RECORD` (`R1:R6`, `EQ:HL`, `E7:M11`)** | **PASS** | `R1:R6` and right-side rollups `EQ:HL` have `0` diffs; `E7:M11` retains the 9 standard Prelim/Midterm/Final Lecture columns (`Quiz`/`TLA - Lecture`, `Rubric-Scored Output`/`AT - Lecture`, `Exam`/`Periodical`), while `R9`, `R10`, `R12`, `R13`, and student rows `R14+` remain blank. |
| **`Dashboard`, `Direct CLO`, `Indirect CLO`, `F12`** | **PASS** | Replaced static `"CLO1".."CLO5"` literals with dynamic `SETUP!$A$9..$A$13` formula references (`=IF(SETUP!A9="","",SETUP!A9)`). Fixed `F12!D76:H76` to `=IFERROR(ROUND('Direct CLO'!I72,2),"")` (and `P72`/`W72`/`AD72`/`AK72`), eliminating `#REF!` and yielding zero `#REF!`, `#DIV/0!`, or `#VALUE!` errors across `F12!D76:H78` in both blank and populated states. |
| **LibreOffice Recalc + OBELISK 150-Row Round-Trip** | **PASS** | Populating 2 synthetic students confirmed `GRADES` Prelim/Midterm/Final/Overall Grades (`PASSED`/`FAILED`) and `SETUP!R22:R30` `ASSESSMENT MASTER LIST`; populating all 30 students and 13 assessments from `mixed(1).xlsx` confirmed `F12!D76:H78` (`74.73`, `72.59`, `72.99`, `74.37`, `73.82` cohort Direct %) and **0 diffs across all 150 `StudentCLOAttainment` records**. |
