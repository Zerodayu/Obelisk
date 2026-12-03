# Post-Defense Changelog — Step 1

**Revision Scope:** Additive Zero-Typing `SETUP` Excel Automation, Integration Contract Update & Non-Destructive Full-Stack Wiring  
**Boundary Rules Preserved:**
- `POST /upload`, `/etl/extract|transform|load|pipeline`, and `POST /ingest/upload` remain 100% untouched as backward-compatible fallbacks.
- `apps/python-server` remains strictly stateless (no database access; Redis-only async job tracking; offline `pytest` without external `.env` API keys).

---

## 1. File-by-File Diff Summary

### 1.1 `apps/python-server` (ETL & Compute Service)

| File | Status | Changes Implemented |
|---|---|---|
| `app/etl/etl_const.py` | Modified | Added `SetupSheet` constants class (`CLO_MASTER_LIST_TITLE`, `CloMasterListColumns`, `DEFAULT_CORRELATION_STRENGTH = 1.0`, `CLO_TABLE_STOP_PREFIXES`, `IGNORED_PLO_TOKENS`) keeping all legacy sheet/cell/threshold constants unchanged. |
| `app/schemas/class_record.py` | Modified | Added strict Pydantic v2 (`ConfigDict(extra="forbid")`) schemas: `SetupCloMappingEntry`, `SetupCloDefinition`, and `SetupAutomationSummary`; added private transport attributes `_setup_automation_summary` and `_setup_clos` on `ClassRecordHeader`. |
| `app/etl/extract/extractor.py` | Modified | Extended `ExtractionResult` (preserving 3-tuple unpacking compatibility); kept `ExcelExtractor.extract()` untouched (`include_setup_mappings=False`); added `ExcelExtractor.extract_with_setup_mappings()`, `_extract_setup_clo_master_list()`, `_parse_percentage_float()`, and module helper `extract_workbook_with_setup_mappings()`. Parses `SETUP` header metadata + `CLO MASTER LIST` table, splitting comma-separated `Mapped PLO(s)` (e.g., `"PLO2, PLO3"`) into structured `SetupCloMappingEntry` dicts while omitting empty template placeholder rows (`CLO6`–`CLO10`). |
| `app/etl/abstracts.py` | Modified | Kept `run_full_pipeline()` intact; added `run_auto_pipeline()` calling `extractor.extract_with_setup_mappings(source)` before `SimpleTransformer` and `DummyLoader`. |
| `app/etl/load/loader.py` | Modified | Updated `DummyLoader.load()` to include `setup_automation_summary` and `setup_clos` on `loaded` only when present on `header` (omitted in legacy runs). |
| `app/workers/worker.py` | Modified | Updated job dispatch to route `job.get("type") == "etl_auto"` to `run_auto_pipeline()`, leaving `"etl"` jobs on `run_full_pipeline()`. |
| `app/api/routes/upload.py` | Modified | Preserved `POST /upload` verbatim; added `POST /upload/auto` (`202 Accepted`, optional `X-Webapp-Secret` check, enqueues `"etl_auto"` job with cleanup on `QueueOverloadedError` / `ConnectionError`). |
| `app/api/routes/etl.py` | Modified | Preserved `/etl/{extract,transform,load,pipeline}` intact; added synchronous `POST /etl/auto-preview` using `tempfile.TemporaryDirectory()` (never writes to `UPLOAD_FOLDER` or Redis; returns `header`, `section`, `section_extraction`, `setup`, `setup_clos`, `clo_plo_mapping`, `setup_automation_summary`, and `attainments`). |
| `pyproject.toml` | Modified | Added `[tool.pytest.ini_options] testpaths = ["tests"]`. |
| `tests/test_setup_automation.py` | Added | Offline `pytest` unit & integration tests (5 test functions covering `mixed.xlsx` extraction parity, omitted `Mapped PLO(s)` / omitted `SETUP` fallback, `POST /etl/auto-preview`, `MissingWorksheet` 400 error handling, and `POST /upload/auto` -> `GET /jobs/{job_id}` vs legacy `POST /upload` using in-memory store). |
| `documentations/INTEGRATION.md` | Modified | Non-destructively updated Template Rule #3 and Endpoint 1 with `POST /upload/auto`, `POST /etl/auto-preview`, `SetupCloMappingEntry`, `SetupCloDefinition`, and `SetupAutomationSummary` contracts while keeping `POST /upload` fallback documentation intact. |

### 1.2 `apps/backend` (Elysia API Gateway & Persistence)

| File | Status | Changes Implemented |
|---|---|---|
| `lib/ingest/ingest-client.ts` | Modified | Kept `upload()` untouched; added `SetupCloMappingEntry`, `SetupCloDefinition`, `SetupAutomationSummary`, and `AutoPreviewResponse` TypeScript contracts; extended `EtlLoadedData` / `EtlSnapshot`; added `uploadAuto()` -> Python `POST /upload/auto` and `autoPreview()` -> Python `POST /etl/auto-preview` (forwarding `X-Webapp-Secret`); exported `IngestClient`. |
| `src/v1/ingest/model.ts` | Modified | Added `AutoPreviewSchema` (`t.Object({ file: t.File(...) })`). |
| `src/v1/ingest/service.ts` | Modified | Extended `TypedEtlLoadedData` & `UploadPreview` (`buildPreview`) with optional `setup_automation_summary`, `setup_clos`, and `clo_plo_mapping`; added `IngestService.startUploadAuto()` and `IngestService.autoPreview()` (includes read-only unit-scoped `prisma.classSection` lookup returning `matchedSection`). |
| `src/v1/ingest/controller.ts` | Modified | Preserved `POST /ingest/upload` verbatim; added `POST /ingest/upload-auto` (`gateSection` + `startUploadAuto`) and `POST /ingest/auto-preview` (`assertCanCaptureClassRecords` + `unitScopeOf(user)`). |
| `test/unit/ingest.test.ts` | Modified | Added unit tests for `IngestClient.uploadAuto` and `IngestClient.autoPreview` verifying exact URLs, HTTP methods, and parsed response shapes. |

### 1.3 `apps/frontend` (Next.js Webapp)

| File | Status | Changes Implemented |
|---|---|---|
| `lib/store/atoms/ingest.ts` | Modified | Added `SetupCloMappingEntry`, `SetupCloDefinition`, `SetupAutomationSummary`, and `AutoPreviewResponse` interfaces; extended `UploadPreview` with optional setup automation fields. |
| `components/forms/class-record-upload.tsx` | Modified | Preserved **Upload & Process** (`POST /ingest/upload`) intact; added **Auto-Detect from SETUP Sheet** (`POST /ingest/auto-preview`), detected `CLO MASTER LIST` table, 1-click **Apply Matched Section**, and **Upload via SETUP Auto-Map** (`POST /ingest/upload-auto`). |
| `components/dashboard/add-class-section-dialog.tsx` | Modified | Added **Auto-Detect from SETUP Sheet** `.xlsx` picker calling `POST /ingest/auto-preview` to pre-fill `Program`, `Section code`, `Course code`, `Course title`, and `CLOs` with read-only Bloom\x27s level, mapped PLOs, and target % hints. |

---

## 2. Backward Compatibility Guarantees

1. **Legacy Python Pipeline Untouched:** Calling `POST /upload` enqueues `"etl"` -> `run_full_pipeline()` -> `ExcelExtractor.extract()`, returning `clo_plo_mapping: []` and omitting `setup_automation_summary` / `setup_clos` from `result.loaded`.
2. **Legacy Webapp Ingest Untouched:** Clicking **Upload & Process** in the frontend calls `POST /api/v1/ingest/upload`, preserving existing `UploadRecord`, review-before-save, and `persistAttainment` behavior.
3. **Graceful `SETUP` Degradation:** Workbooks missing a `SETUP` sheet or missing `Mapped PLO(s)` values succeed on `POST /upload/auto` and `POST /etl/auto-preview` with `clo_plo_mapping: []` and `auto_mapped_plo_pairs_count: 0`, without breaking Direct/Indirect 70/30 attainment scoring.

---

## 3. Verification Summary

| Suite / Check | Result |
|---|---|
| Python `pytest -v` (offline, `GEMINI_API_KEY` / `GOOGLE_API_KEY` / `OBELISK_WEBAPP_SHARED_SECRET` unset) | **5 passed, 0 failed** (`tests/test_setup_automation.py`) |
| Python legacy verification (`testing_modules/old_test/run_all.py`) | **50 unittests passed** (0 failures, 0 errors, 0 skipped), `test_validate` PASS, `test_ai_module` PASS |
| Backend unit tests (`apps/backend`, `bun run test:unit`) | **256 pass, 0 fail** (1,983 `expect()` calls across 26 files) |
| Backend lint (`apps/backend`, `bun run lint`) | **0 errors** |
| Backend typecheck (`apps/backend`, `bun run typecheck`) | **0 errors** in all ingest/app files (2 pre-existing errors only in root `probe.ts`) |
| Frontend lint (`bunx oxlint` on modified files) | **0 warnings, 0 errors** |
| Frontend typecheck (`bunx tsc --noEmit`) | **0 errors** in modified files (4 pre-existing errors only in `components/ui/{dialog,progress,toast}.tsx`) |
