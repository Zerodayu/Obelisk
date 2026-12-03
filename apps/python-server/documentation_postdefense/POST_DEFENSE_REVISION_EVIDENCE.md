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
| `pyproject.toml` | Modified | Configured `[tool.pytest.ini_options] testpaths = ["tests"]`. |
| `tests/test_setup_automation.py` | Added | Unit & integration suite covering `extract_workbook_with_setup_mappings`, `POST /etl/auto-preview`, `POST /upload/auto` -> `GET /jobs/{job_id}`, fallback behavior when `SETUP` / `Mapped PLO(s)` are omitted, and legacy `POST /upload` parity. |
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
| **Python Server (New Offline `pytest` Suite)** | `env -u GEMINI_API_KEY -u GOOGLE_API_KEY -u OBELISK_WEBAPP_SHARED_SECRET .venv/bin/python -m pytest -v` | **5 passed, 0 failed** (5/5 in `tests/test_setup_automation.py`, verified without external `.env` API keys or Redis). |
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
