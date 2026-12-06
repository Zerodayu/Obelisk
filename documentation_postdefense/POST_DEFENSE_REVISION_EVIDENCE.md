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

---

# Post-Defense Revision Evidence — Step 4: Governance Isolation, Metric Alignment & Linear Guided Workflows (2026-12-05)

## 1. Webapp Governance, Metric Alignment & Dynamic Workbook Expansion

Following end-to-end validation across Python ETL, Elysia/Prisma backend, and Next.js frontend:

1. **Per-Run `effectiveCloPloMapping` Snapshotting & Chair-Gated `CloToPloMap` Promotion (`apps/backend`):**
   - Upload persistence (`apps/backend/src/v1/ingest/service.ts`) stores the validated `effectiveCloPloMapping` snapshot inside `ComputationRun.etlSnapshotJson` scoped to `(classSectionId, termId, facultyId)` **without** mutating canonical `CloToPloMap` rows on unapproved faculty uploads.
   - Canonical `CloToPloMap` updates (including transactional deletion of removed pairs via `syncApprovedCourseF01`) promote **only** upon Program Chair approval (`clo_raw_data` approval effect or `POST /ingest/runs/:computationRunId/approve-f01`).
   - Program PLO rollups (`apps/backend/src/v1/rollup/service.ts`, `compute.ts`) resolve CLO-to-PLO mappings from each `ComputationRun.etlSnapshotJson` first so concurrent instructors and cross-term sections remain isolated.
2. **Dr. Murcia's CLO Attainment Rate & At-Risk Cardinality Alignment (`apps/python-server`, `apps/backend`, `apps/frontend`):**
   - Clarified `clo_attainment_rate_pct` consistently as **% of Assessed Students Meeting CLO Target (Default >=70%; equals Enrolled at 100% completeness)** across analytics summaries, dashboard KPIs, upload preview, and PDF mini-reports.
   - Replaced `"New CLOs"` in `ClassRecordUpload` with `CLO Attainment Rate`, replaced the duplicate right-hand CLO bar chart with **CLO Attainment Rate per CLO (%)**, and distinguished **unique at-risk students** vs. **total student-CLO flags** (e.g., `8 unique at-risk students (11 below-70% CLO flags)`) across UI views and `CourseAttainmentMiniReport`.
3. **Dynamic 6–10 CLO Template Expansion (`apps/python-server/app/etl/template_generator.py`):**
   - Dynamically expands `Direct CLO`, `Indirect CLO`, `F12`, and `Dashboard` sheets when courses define `6–10 CLOs` instead of hardcoding 5 CLOs, verified via 6-CLO round-trip tests in `test_step3_template_generator.py`.

---

## 2. Intent-Driven Linear Guided Workflows & Role-Based Sidebar (`apps/frontend`)

To eliminate form overload and raw schema slugs while keeping all 49 canonical/supporting `FormType` routes, approval chains, Jotai stores, and PDF exports unchanged:

1. **Supporting Code Title Normalization & Zero Raw Slugs:** Added explicit human-readable titles (`Target Setting Matrix`, `Assessment Budget`, `Resource Monitoring`, `Peer Observation Record`, `Portfolio Exhibition Feedback`, `Action-Taken Record (At-Risk Students)`) via `titleForCode` in `apps/frontend/lib/forms/layouts/index.ts` and `config/navigation.ts`, and removed raw `snake_case` slugs from `SubmissionInbox`.
2. **Role-Specific Sidebar Navigation (`config/navigation.ts`, `components/layout/nav-workspace.tsx`):** Replaced the 49-item multi-group form dump with clean role-tailored navigation:
   - **Faculty:** `Dashboard`, `Course Attainment & Reporting`, `CLO Management`, `My Submissions`
   - **Program Chair:** `Dashboard`, `Pending Approvals`, `Program Outcomes & Setup`, `Program PLO & CQI Cycle`, `Submissions`
   - **Dean:** `Dashboard`, `Pending Approvals`, `College Validation & Escalation`, `Submissions`
   - **AQAU:** `Dashboard`, `Pending Approvals`, `CQI Institutional Report`, `Institutional Review (F41)`, `Closing-the-Loop (F30)`, `Archives`, `Submissions`
   - **VPAA:** `Dashboard`, `Pending Approvals`, `CQI Institutional Report`, `Archives`, `Audit Logs`, `Submissions`
3. **Four Progressive Stage-Gated Workflows (`apps/frontend/app/(app)/workflow/*`, `components/kiosk/*`):**
   - **Course Attainment & Reporting (`/workflow/course-attainment`):** Step 1 Verify CLOs & PLO Map $\rightarrow$ Step 2 Upload Class Record (`F08`, Step 1 default) $\rightarrow$ Step 3 Section Attainment & CAR (`F18` + `F23`, gated until `ComputationRun` exists, with 1-click mini-report PDF export) $\rightarrow$ Step 4 At-Risk Remediation (`action_taken`, surfacing active student/CLO flag counts) + collapsed *Specialized Course Evidence* drawer.
   - **Program Outcomes & Setup (`/workflow/program-setup`):** Step 1 Outcomes & Curriculum Map (`PLO Management` + `F03`, optional `F01`/`F02` drawer) $\rightarrow$ Step 2 Targets & Rubrics (`Target Setting Matrix` `>=70%` + `F06`, optional `F04`) $\rightarrow$ Step 3 Calendar & Budget (`F05` + `Assessment Budget`).
   - **Program PLO & CQI Cycle (`/workflow/program-cqi`):** 5-step linear sequence with `Program` + `Term` context only and CSS-preserved visited panels: Step 1 Program PLO Attainment Summary (plus Student Breakdown modal) $\rightarrow$ Step 2 Year-Level Cohort Tracking $\rightarrow$ Step 3 PLO Gap Analysis $\rightarrow$ Step 4 CQI Action Plan & AI Recommendations $\rightarrow$ Step 5 Closing-the-Loop & Annual Program Report (displaying live Cohort Tracking approval prerequisite status) + collapsed *Stakeholder Surveys & Periodic Reports* drawer.
   - **College Validation & Escalation (`/workflow/escalation`):** Step 1 College PAC Validation (`F38`) $\rightarrow$ Step 2 Systemic Gap Escalation (`F39`, displaying live 3-cycle `F26` approval readiness) $\rightarrow$ Step 3 CAPA Plan (`F40`, gated until `F39` is approved).

---

## 3. Verified QA Acceptance Cases (`system-docs/post_defense_website_frontend_backend_checklist.md`)

- **TC1 (Template Generation & Download):** Verified pre-filled `.xlsx` generation on `IT 102 - Section 1B`.
- **TC2 (Synthetic Roster Round-Trip Upload):** Verified 15 synthetic students recalculating cleanly and persisting 75 CLO attainment rows via `SETUP Auto-Map` with per-run `effectiveCloPloMapping` snapshotting.
- **TC3 (`identity_warnings` & Faculty Mini-Report PDF):** Verified non-blocking amber warning banner on `2026-0005` alongside 1–2 page Faculty Course Attainment Mini-Report PDF export (`summary.atRiskStudentsCount` vs. `summary.atRiskFlagsCount`).
- **TC4 (Program Chair BSIT Rollup & Program Mini-Report PDF):** Verified scoped BSIT rollups, invalid PLO rejection / soft variance flagging, and Program Attainment Mini-Report PDF export.
- **TC5 (VPAA Institutional CQI Report Visual Check):** Noted as final pre-meeting visual walkthrough for `vpaa@jmcfi.edu.ph`.

---

# Post-Defense Revision Evidence — Step 5: JMCFI IAP (`FINAL_v5`) Role Realignment, Plain-English Form Modernization & Upstream Consolidation (2026-12-05)

## 1. Role-Scoped Linear Workflows & JMCFI IAP `FINAL_v5` Realignment (`apps/frontend`)

Building on Step 4's guided workflows, the role dashboards and multi-step flows were audited and realigned with the JMCFI Institutional OBE Assessment Plan (`FINAL_v5`):

1. **Hide Unused Class-Section Selector on Program/College Dashboards:** [`RoleDashboard`](../../frontend/app/(app)/dashboard/role-dashboard.tsx) passes `hideSectionSelector={true}` to `AcademicContextPicker` for `program_chair` and `dean` users, isolating them to `Program` and `Academic Term` scope without an unused section selector.
2. **4-Step Linear Program Setup (`ProgramSetupKiosk` — `/workflow/program-setup`):**
   - Converted into four single-purpose sequential steps with zero competing inner tabs and horizontal `"Continue to …"` progression:
     1. **Program Outcomes (PLOs)** (`PloManagementPanel`)
     2. **Curriculum Map & Alignment** (`CurriculumMapForm`, promoting interactive `CLO–PLO Connections` while keeping optional VMG–PLO / PLO–PEO institutional alignment matrices collapsed)
     3. **Target Setting (≥70%) & Rubric Standards** (`TargetSettingMatrixForm` with clarified `Y1 Target % (≥70%)`–`Y4 Target % (≥70%)` headers + quick links to `Rubric & Test Bank Registry` and `Portfolio Roadmap`)
     4. **Assessment Calendar** (`AssessmentCalendarForm`)
3. **Budget & Resource Monitoring Moved to Dean Workflow (`EscalationKiosk` — `/workflow/escalation`, IAP §4.1.1 Step 10):**
   - Removed `AssessmentBudgetForm` from Program Chair's setup workflow (eliminating role 403 errors) and added **Step 4 — Assessment Budget** (`AssessmentBudgetForm`) and **Step 5 — Resource Monitoring** (`ResourceMonitoringForm`) directly into the Dean's `College Validation & Escalation` workflow (`Dean → VPAA`), alongside Steps 1–3 (`College PAC Validation`, `Systemic Gap Escalation`, `CAPA Plan`).
4. **6-Step Sequential Program CQI Cycle & Auto-Attached Cohort Tracking (`ProgramCqiKiosk` — `/workflow/program-cqi`):**
   - Split Closing-the-Loop and APAR into discrete linear steps across all 6 stages:
     1. **Program PLO Attainment Summary** (`PloSummaryForm` + inline `View Student Breakdown` modal)
     2. **Year-Level Cohort Tracking** (`CohortTrackingForm`)
     3. **PLO Gap Analysis** (`PloGapAnalysisForm`)
     4. **CQI Action Plan & AI Recommendations** (`CqiActionPlanForm` + `AiRecommendationsForm`)
     5. **Closing-the-Loop (CTL) Review** (`CtlForm`)
     6. **Annual Program Report (APAR)** (`AparForm`)
   - Updated backend [`AnnualProgramReportService.generate`](../../backend/src/v1/cqi/service.ts) and frontend [`AparForm`](../../frontend/components/forms/apar-form.tsx) to automatically detect an approved `cohort_tracking` submission (`approvedCohortTrackingId`) and mark `attachments.cohort_tracking = true` without requiring manual checkbox toggles.
   - Added `hideWizardStepper` to [`FormLayoutEditor`](../../frontend/components/forms/form-layout-editor.tsx) so forms embedded inside a linear workflow step render without redundant nested wizard navigation bars.
5. **Supporting Non-`F##` Title Coverage:** Preserved human-readable titles (`target_setting_matrix`, `assessment_budget`, `resource_monitoring`, `peer_observation`, `exhibition_feedback`, `action_taken`, `plo_management`) via `SUPPORTING_FORM_TITLES` (`lib/forms/layouts/index.ts`) and `titleForCode`.

---

## 2. Plain-English Form Modernization, Live Calculations & Upstream Consolidation (`apps/backend` + `apps/frontend`)

1. **Plain-English Labels, Header Tooltips & Canonical PDF Preservation:**
   - Added `tooltip?: string` to `Field` and `Column` (`lib/forms/layouts/types.ts`), rendered interactive header tooltips (`HelpCircleIcon`) inside `EditorTableBody`, and humanized cryptic shorthand (`R n₄+n₅`, `R N`, `R %`, `A n₄+n₅`, `A N`, `A %`, `% A+SA`, `SA (5)..SD (1)`, `GA1–GA6`, `P/V/M/G/CV`, `pp`, `I-P-D Stage`) across `manual/batch-{1,3,4,5,6}.ts` while preserving canonical `filedColumns` for PDF exports and cross-reference layout parity (`form-layouts-sync.test.ts`).
   - Replaced the raw JSON input field in [`ExhibitionFeedbackForm`](../../frontend/components/forms/exhibition-feedback-form.tsx) with per-PLO `0–10` numeric inputs populated dynamically from `listPlos(programId)`.
   - Converted empty manual editable tables to render `+ Add row` immediately (`EditorTable`) and set `addable: true` / `removable: true` on editable manual tables (`manual/batch-{3,4,5,6}.ts`).
2. **Live Client-Side Row Calculations (`recomputeRowMetrics`):**
   - Editing Likert count or Relevance/Attainment count cells in [`FormLayoutEditor`](../../frontend/components/forms/form-layout-editor.tsx) dynamically recomputes `Valid Ratings (N)`, `% Agree`, `% Disagree`, `Weighted Mean`, `Relevance %`, and `Attainment %` on every input change.
3. **Completed-by Role, Approval, Frequency & Source Context Banners:**
   - Created [`RoleFrequencyBanner`](../../frontend/components/forms/role-frequency-banner.tsx) and embedded it inside [`FormDocument`](../../frontend/components/forms/form-document.tsx) to surface **Completed by**, **Approval chain**, **Frequency**, and **Upstream Source** on every form screen.
4. **Backend Upstream Pull Aggregators (`POST .../pull-upstream`):**
   - Created pure aggregation logic in [`upstream-pull-compute.ts`](../../backend/src/v1/forms/upstream-pull-compute.ts) and database pull orchestration in [`upstream-pull.ts`](../../backend/src/v1/forms/upstream-pull.ts) (`POST /api/v1/forms/:id/pull-upstream`) supporting cross-program College PAC PEO consolidation (`college_pac_peo_summary` ← `pac_validation_record`), OJT batch consolidation (`ojt_satisfactory_summary` ← `ojt_supervisor_evaluation`), multi-section CLO consolidation (`multi_section_clo_consolidation` ← CAR / `clo_perception_survey` / `CloAttainment`), and exit interview tabulation (`exit_interview_tabulation` ← `student_exit_interview`).
   - Added `/pull-upstream` endpoints and matching Next.js server actions (`server/actions/{forms,check,periodic}.ts`) for `clo_perception_survey` (`clo_achievement_survey` + direct `CloAttainment`), `student_exit_survey` (`student_exit_questionnaire`), `alumni_tracer` (`alumni_attainment_survey`), `employer_satisfaction_survey` (`employer_validation_survey`), and institution-wide `institutional_review` (updating `InstitutionalReviewInitSchema` to allow optional `programId` and consolidating `annual_program_report`, `closing_the_loop`, `systemic_gap_report`, `capa_plan`, and `CqiInstitutionalReportService` across programs).

---

## 3. Automated Verification Results (2026-12-05)

| Verification Check | Scope | Result |
|---|---|---|
| `apps/backend`: `bun run test:unit` | All 34 unit test files including `upstream-pull.test.ts`, `signature-sync.test.ts`, & `form-layouts-sync.test.ts` (41 manual layouts) | **308 passed, 0 failed** (up from `305/305` baseline; 7,258 assertions) |
| `apps/backend`: `bunx tsc --noEmit` | All backend TypeScript modules (excluding untracked root `probe.ts`) | **0 errors** |
| `apps/frontend`: `bun test` | 15 frontend test suites (`coverage`, `form-layout-view`, `source-hydration`, `submission-pdf`, `navigation-kiosk`, `form-validation-signature`, `executive-oversight`, etc.) | **47 passed, 0 failed** (up from `36/36` baseline; 215 assertions) |
| `apps/frontend`: `bunx oxlint` & `bunx oxfmt --check` | All modified/added frontend components, actions, helpers, and layout registries | **0 errors, 0 warnings** |
| `apps/frontend`: `bunx tsc --noEmit` | All modified/added frontend files (excluding 4 pre-existing `components/ui/*` Ark-UI prop types) | **0 errors** |
| `apps/frontend`: `bun run build` (`next build`) | Full Next.js 16 Turbopack production build | **Compiled cleanly (54/54 routes)** |
| `apps/python-server`: `pytest -v` (post-defense suite + offline legacy verification) | `test_setup_automation.py`, `test_step2_analytics_enhancements.py`, `test_step3_template_generator.py` + `old_test/run_all.py` | **13 passed (post-defense), 50 passed (legacy)** |

---

# Post-Defense Revision Evidence — Step 6: Executive Oversight Hierarchy, Field Validation, Digital Signatures & CTL/Select Hardening (2026-12-05)

## 1. Executive Oversight Layout (`AQAU`, `Dean`, & `VPAA`) & 3-Tier Visual Hierarchy (`apps/frontend`)

1. **4-Card Executive KPI & Exception Strip ([`ExecutiveKpiStrip`](../../frontend/components/dashboard/executive-kpi-strip.tsx), [`executive-kpis.ts`](../../frontend/lib/dashboard/executive-kpis.ts)):**
   - Added a unified 4-card exception-first bar (**Submission Compliance**, **Attainment Benchmark Status**, **CQI Loop Status**, and **Escalation & CAPA Alerts**) to [`AqauDashboard`](../../frontend/app/(app)/dashboard/aqau-dashboard.tsx), [`DeanDashboard`](../../frontend/app/(app)/dashboard/dean-dashboard.tsx), [`VpaaDashboard`](../../frontend/app/(app)/dashboard/vpaa-dashboard.tsx), [`InstitutionalReviewForm`](../../frontend/components/forms/institutional-review-form.tsx) (`F41`), [`CqiInstitutionalReportView`](../../frontend/components/reports/cqi-institutional-report.tsx), and [`CtlForm`](../../frontend/components/forms/ctl-form.tsx) (`F30`).
   - Replaced clipped card heights with responsive `min-h-28` flex cards so attainment ratios and active CAPA alert counts always render cleanly.
2. **Attached 3-Tab Oversight Workspace & Exception Screening ([`ExecutiveTabNav`](../../frontend/components/dashboard/executive-tab-nav.tsx), [`table-cell-helpers.tsx`](../../frontend/components/forms/table-cell-helpers.tsx)):**
   - Reorganized stacked tables in `InstitutionalReviewForm` (`F41`) and `CqiInstitutionalReportView` into **3 CSS-kept-mounted segmented tabs** attached directly to the active workspace panel (**Program Compliance & Attainment**, **CQI Loops & CAPA Monitoring**, **Executive Decisions & Sign-Off**).
   - Sorted non-compliant/flagged programs first in Tab 1 with an **`All` | `Needs Attention Only`** filter toggle, hid empty CAPA tables behind a clean `"No active systemic CAPA plans"` state in Tab 2, added compact status pills (`MET`, `NOT MET`, `OPEN`, `CLOSED`, `Yes`/`No`) across [`DataTable`](../../frontend/components/forms/form-layout.tsx) and [`EditorTableBody`](../../frontend/components/forms/form-layout-editor.tsx), and added slide-over `Sheet` drawers ([`TruncatedCellText`](../../frontend/components/forms/table-cell-helpers.tsx)) for long narrative cells.
3. **Unified Filtering, Hydration Fix & Role Scope Hygiene:**
   - Consolidated duplicate `Term` + `Program` selectors inside [`CqiInstitutionalReportView`](../../frontend/components/reports/cqi-institutional-report.tsx) into a single 4-control bar (`Academic Term`, `Program`, `Subject / Course`, `Instructor`) alongside `Refresh`, VPAA-only `Generate AI narrative`, and `Export PDF`.
   - Hid stale section badges in [`AcademicContextStatus`](../../frontend/components/layout/academic-context-status.tsx) on institution-wide pages/roles (`AQAU`, `VPAA`) and program/college-scoped pages (`Program Chair`, `Dean`).
   - Fixed the React nested-`<button>` hydration error in [`SelectTrigger`](../../frontend/components/ui/select.tsx) by rendering [`SelectClearTrigger`](../../frontend/components/ui/select.tsx) as a sibling inside `<ArkSelect.Control>` rather than nested inside `<ArkSelect.Trigger>`.

---

## 2. Form UX Separation, Field Validation, Digital Signatures & `F38`/`F30` Data Integrity (`apps/backend` + `apps/frontend`)

1. **Reference Guide Separation, Preview Drawer & `F38` PEO Hydration:**
   - Extracted static guide/formula sections (e.g., F38 `Section 2: Computation and Decision Guide`) out of editable wizard steps into a collapsed **View Manual Guide & Formulas** drawer, moved full document previews inside a collapsed **Preview Official Form Document** toggle in `FormLayoutEditor`, and stripped internal keys (`__manual`, `__digitalSignatures`, etc.) from unconsumed field renders.
   - Extended [`CloToPloMapService.listEntities`](../../backend/src/v1/plan/service.ts) (`GET /api/v1/plan/clo-plo-map/entities`) to return `peos`, updated [`source-hydration.ts`](../../frontend/lib/forms/source-hydration.ts) to seed `F38` PEO tables from PEOs (with `PEO1–PEO5` fallback) instead of PLOs, and unlocked editable F38 consolidation/endorsement cells while keeping percentages live-computed.
2. **Red Field-Level Validation, Auto-Scroll & Digital Signature Checkboxes:**
   - Added [`validation.ts`](../../frontend/lib/forms/validation.ts) (`validateFormLayout`, `parseBackendValidationError`) wired through [`GenericManualForm`](../../frontend/components/forms/generic-manual-form.tsx), [`SubmissionStatusCard`](../../frontend/components/forms/submission-status-card.tsx), [`FormWorkflow`](../../frontend/components/forms/form-workflow.tsx), and [`FormLayoutEditor`](../../frontend/components/forms/form-layout-editor.tsx) for red highlights, inline messages, clickable top error summaries, and smooth step/field auto-scroll.
   - Added [`signature-sync.ts`](../../backend/src/v1/forms/signature-sync.ts) and [`digital-signature.ts`](../../frontend/lib/forms/digital-signature.ts) so `SubmissionService.submit` and `decide` automatically stamp or return role-authenticated digital signatures in `formData.__digitalSignatures` & `signatures`, replacing paper `Signature: ________________` lines with digital checkbox cards across [`SignatureEditor`](../../frontend/components/forms/form-layout-editor.tsx), [`SignatureBlock`](../../frontend/components/forms/form-layout.tsx), and [`PdfSignatureBlock`](../../frontend/components/pdf/submission-pdf.tsx).
3. **`Closing-the-Loop (F30)` Pre-Population & UUID Resolution:**
   - Updated [`ClosingTheLoopService`](../../backend/src/v1/cqi/service.ts) and [`CtlForm`](../../frontend/components/forms/ctl-form.tsx) to pre-populate `gapFindingAndEvidence`, `interventionImplementedText`, `rootCauseCategory`, and `changePp` from `CqiEntry` records and display an actionable empty-state banner + `+ Add Row` manual logging when `0` F28 entries exist; resolved raw student/approver UUIDs to human-readable student numbers and user names across submission detail views.

---

## 3. Stakeholder & Critique-Resilient QA Verification Handoff (`QA-01`–`QA-05`)

Added five behavioral, critique-resilient acceptance scenarios (**QA-01** through **QA-05**) to [`system-docs/post_defense_website_frontend_backend_checklist.md`](../../../system-docs/post_defense_website_frontend_backend_checklist.md) for teammate handoff (`Kim Ian A. Alconera`) and panel critique defense covering: `CLO6+` / extra exam flexibility (`QA-01`), `PLO99` rejection & cross-term `ComputationRun` F01 isolation (`QA-02`), red field validation & digital signature auditability (`QA-03`), `APAR` `Cohort Tracking` gate & `PLO3` weighted hand-check (`QA-04`), and `Dean` / `AQAU` / `VPAA` exception screening with VPAA-only AI generation (`QA-05`), alongside production-build verification (`bun run build && bun run start -p 3010`).

---

# Post-Defense Revision Evidence — Step 7: Playwright Visual QA, Progressive UX Polish & Rollup `500` Hardening (2026-12-06)

## 1. Visual & Progressive UX Refinements (`apps/frontend`)

1. **Unified Kiosk Progress Rail & Single Primary CTA (`kiosk-shell.tsx`, `kiosk-context.ts`, `form-layout-editor.tsx`, `course-attainment-kiosk.tsx`, `program-setup-kiosk.tsx`, `program-cqi-kiosk.tsx`):**
   - Wrapped [`KioskShell`](../../frontend/components/kiosk/kiosk-shell.tsx) step pills (`flex-wrap`) so 4–6-step flows (`Program Outcomes & Setup`, `Program PLO & CQI Cycle`, `College Validation & Escalation`) never clip horizontally on `1440x900` viewports.
   - Added [`InsideKioskContext`](../../frontend/components/kiosk/kiosk-context.ts) so embedded [`FormLayoutEditor`](../../frontend/components/forms/form-layout-editor.tsx) instances automatically suppress nested wizard steppers inside any Kiosk, and added `hideFooterNav` + `Previous` outline buttons in [`ProgramSetupKiosk`](../../frontend/components/kiosk/program-setup-kiosk.tsx) and [`ProgramCqiKiosk`](../../frontend/components/kiosk/program-cqi-kiosk.tsx) so each active step displays a single primary Navy CTA (`#1e3a8a`).
   - Gated [`ProgramSetupKiosk`](../../frontend/components/kiosk/program-setup-kiosk.tsx) steps 2–4 behind `hasProgramTerm` so unselected context never shows false green completion pills, and aligned the `+ Add Class Section` button in [`CourseAttainmentKiosk`](../../frontend/components/kiosk/course-attainment-kiosk.tsx) (`min-w-0 flex-1`).
2. **Hydration Safety, 0–100% Grouped Attainment Charts & Executive Oversight Clarity (`program-select.tsx`, `term-select.tsx`, `attainment-charts.tsx`, `cqi-charts.tsx`, `cqi-institutional-report.tsx`, `institutional-review-form.tsx`, `digital-signature.ts`):**
   - Added client-mount hydration guards in [`ProgramSelect`](../../frontend/components/ui/program-select.tsx) and [`TermSelect`](../../frontend/components/ui/term-select.tsx) (plus `"Sem "` deduplication in `formatTermOption`) to eliminate SSR/CSR `<SelectHiddenSelect>` option hydration mismatches.
   - Removed unintended `stackType="stacked"` from [`CloAttainmentBars`](../../frontend/components/charts/attainment-charts.tsx), [`PloAttainmentBars`](../../frontend/components/charts/attainment-charts.tsx), [`GapAnalysisBars`](../../frontend/components/charts/cqi-charts.tsx), and [`CqiActionsBars`](../../frontend/components/charts/cqi-charts.tsx) so Direct/Indirect/Composite, Attained/Target, and Planned/Completed series render as side-by-side grouped bars on a clean `0–100%` scale.
   - Updated [`CqiInstitutionalReportView`](../../frontend/components/reports/cqi-institutional-report.tsx) (`bg-slate-50/80` canvas, wider Academic Term filter column `lg:grid-cols-9`, deduplicated `BSIT` program label, concise `Intervention completion` KPI card) and [`InstitutionalReviewForm`](../../frontend/components/forms/institutional-review-form.tsx) (inline `TermSelect` when no term is selected, fallback program labels, `validateFormLayout` + `parseBackendValidationError` field-level validation highlights, and refined `qaDirector` / `School President` sign-off text in [`digital-signature.ts`](../../frontend/lib/forms/digital-signature.ts)).

---

## 2. Dashboard `/rollup/plo-attainment-summary/:id` `500` Fix (`apps/backend` + `apps/frontend`)

1. **Backend Resilient Read Fallback ([`PloSummaryService.generateFromSubmission`](../../backend/src/v1/rollup/service.ts)):**
   - When `this.generate(...)` cannot reach `python-server` (`ECONNREFUSED`) or no class-record snapshots exist yet, `generateFromSubmission` now falls back cleanly to snapshotted `formData.computed.plos`, persisted `PloAttainment` rows in Prisma, or a clean empty `200 OK` `PloSummaryPayload` (`plos: []`, `summary.averagePct: null`) instead of throwing an unhandled `500`.
2. **Frontend Context Guard ([`ExecutiveKpiStrip`](../../frontend/components/dashboard/executive-kpi-strip.tsx) & [`executive-kpis.ts`](../../frontend/lib/dashboard/executive-kpis.ts)):**
   - Isolated `override`-driven executive views (`CqiInstitutionalReportView`, `InstitutionalReviewForm`) from live global atom subscriptions, and guarded `LiveExecutiveKpiStrip` so it only subscribes to `ploAttainmentsStateAtom` when both `programId` and `termId` are selected, degrading gracefully to `"No summary generated yet"` otherwise.

---

## 3. Playwright Visual QA & Automated Verification Results (2026-12-06)

| Check | Scope & Target | Result |
|---|---|---|
| `apps/frontend`: `bun test` | All 18 frontend unit test files | **53 passed, 0 failed** (exceeding `36/36` baseline; 225 assertions) |
| `apps/backend`: `bun run test:unit` | All 34 backend unit test files | **308 passed, 0 failed** (`305/305` baseline + 3 sync/pull additions; 7,258 assertions) |
| `apps/frontend` & `apps/backend`: `oxlint` / `oxfmt` | All modified/added frontend & backend files | **0 errors, 0 warnings** |
| `apps/frontend`: `bun run build` (`next build`) | Full Next.js 16 production bundle | **Compiled cleanly (54/54 routes)**; `next start -p 3010` booted in `232ms` *(note: better-auth `trustedOrigins` enforces `FRONTEND_URL` / `:3000`)* |
| Playwright Headless Chromium (`node -e`, `1440x900`) | All 5 seeded roles (`faculty1`, `program_chair`, `dean`, `aqau`, `vpaa`) across `/dashboard`, `/workflow/*`, `/reports/cqi-institutional`, `/forms/periodic/institutional-review`, plus direct `GET /api/v1/rollup/plo-attainment-summary/:id` | **0 hydration errors, 0 HTTP 500 errors, 0 console errors**; `200 OK` on `plo-attainment-summary/:id`, grouped 0–100% charts, unclipped step rails, and clean `before-*.png` / `after-*.png` verification in `/tmp/obelisk-qa/` |

