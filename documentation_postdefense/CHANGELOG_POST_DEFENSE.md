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
| `pyproject.toml` | Modified | Added `[tool.pytest.ini_options] testpaths = ["testing_modules_post_defense"]`. |
| `testing_modules_post_defense/test_setup_automation.py` | Added | Offline `pytest` unit & integration tests (5 test functions covering `mixed.xlsx` extraction parity, omitted `Mapped PLO(s)` / omitted `SETUP` fallback, `POST /etl/auto-preview`, `MissingWorksheet` 400 error handling, and `POST /upload/auto` -> `GET /jobs/{job_id}` vs legacy `POST /upload` using in-memory store). |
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
| Python `pytest -v` (offline, `GEMINI_API_KEY` / `GOOGLE_API_KEY` / `OBELISK_WEBAPP_SHARED_SECRET` unset) | **5 passed, 0 failed** (`testing_modules_post_defense/test_setup_automation.py`) |
| Python legacy verification (`testing_modules/old_test/run_all.py`) | **50 unittests passed** (0 failures, 0 errors, 0 skipped), `test_validate` PASS, `test_ai_module` PASS |
| Backend unit tests (`apps/backend`, `bun run test:unit`) | **256 pass, 0 fail** (1,983 `expect()` calls across 26 files) |
| Backend lint (`apps/backend`, `bun run lint`) | **0 errors** |
| Backend typecheck (`apps/backend`, `bun run typecheck`) | **0 errors** in all ingest/app files (2 pre-existing errors only in root `probe.ts`) |
| Frontend lint (`bunx oxlint` on modified files) | **0 warnings, 0 errors** |
| Frontend typecheck (`bunx tsc --noEmit`) | **0 errors** in modified files (4 pre-existing errors only in `components/ui/{dialog,progress,toast}.tsx`) |


---

# Post-Defense Changelog — Step 2

**Revision Scope:** Stateless Python Analytics Rollups (`clo_attainment_rate_pct`, `by_course`, `by_instructor`, Scope Filtering), Student ID vs. Name Variation Warnings & Enriched `SetupAutomationSummary`  
**Boundary Rules Preserved:**
- `apps/python-server` remains 100% stateless (zero database access, zero Registrar/SIS/GEO connections, zero external `.env` API keys required for offline `pytest`).
- `POST /upload`, `ExcelExtractor.extract()`, `run_full_pipeline()`, and all legacy `/etl/*` and `/analytics/*` request/response shapes remain backward-compatible.

---

## Step 2 — File-by-File Diff Summary (`apps/python-server`)

| File | Status | Changes Implemented |
|---|---|---|
| `app/schemas/class_record.py` | Modified | Enriched `SetupAutomationSummary` with `detected_course_title: str \| None = None` and `detected_instructor_name: str \| None = None`; added strict `IdentityWarning` schema (`ConfigDict(extra="forbid")`); added `_identity_warnings` `PrivateAttr` on `ClassRecordHeader`. |
| `app/etl/extract/extractor.py` | Modified | Resolved merge conflict markers in `_extract_setup_metadata()` in favor of `etl_const.SetupSheet.HEADER_*_LABELS`; extended `ExtractionResult` with optional `identity_warnings`; kept `student_id` authoritative while normalizing names with `.strip().upper()` during `extract_with_setup_mappings()` to emit non-blocking `identity_warnings` on `Direct CLO` vs `Indirect CLO` name variation; populated `detected_course_title` and `detected_instructor_name` in `SetupAutomationSummary`. Legacy `extract()` leaves `identity_warnings=None`. |
| `app/etl/load/loader.py` | Modified | Included `identity_warnings` on `result["loaded"]` when attached by `run_auto_pipeline()`, omitting it on legacy `run_full_pipeline()` / `POST /upload`. |
| `app/api/routes/etl.py` | Modified | Exposed `identity_warnings` in `POST /etl/auto-preview` JSON responses alongside enriched `setup_automation_summary`. |
| `app/schemas/institutional_summary.py` | Modified | Added optional `instructor_name` on `CourseSubmission` and optional `program_code`, `course_code`, `instructor_name` scope filter fields on `InstitutionalSummaryPayload` (`extra="forbid"` preserved). |
| `app/analytics/institutional_summary.py` | Modified | Implemented Dr. Murcia's `clo_attainment_rate_pct` (`(1/k) * sum((attaining_i / assessed_i) * 100)` rounded to 2 decimals) at overall, per-CLO, and per-group (`department_summary`, `program_summary`, `avp_group_summary`, `by_course`, `by_instructor`) levels; added `aggregate_by_course()` (`by_course`) and `aggregate_by_instructor()` (`by_instructor` with CLO attainment, `clo_attainment_rate_pct`, and `at_risk_records_count` / `at_risk_students_count`); added case-insensitive `_filter_submissions()` scoping on `compute_summary_only()` and `_alignment_rows()`. |
| `app/schemas/cqi_narrative.py` | Modified | Added optional `program_code`, `course_code`, `instructor_name` scope filter fields on `CQIReportNarrativePayload` and optional `program_code` / `instructor_name` on `OutcomeAttainment` and `CQIEntry` while preserving `ConfigDict(extra="forbid")` and `FORBIDDEN_STUDENT_KEYS` checks. |
| `app/analytics/cqi_narrative.py` | Modified | Added `_filter_narrative_items()` in `flatten_payload_to_facts()` to scope `outcomes` and `cqi_entries` by `program_code`, `course_code`, and `instructor_name`, emitting `fact_scope_program_code`, `fact_scope_course_code`, and non-PII `fact_scope_instructor` without ever passing personal instructor names into `<FACTS>`. |
| `testing_modules_post_defense/test_setup_automation.py` | Modified | Updated `SetupAutomationSummary` assertions for `detected_course_title` and `detected_instructor_name`, and verified `identity_warnings == []` on `mixed.xlsx` auto flows while confirming legacy `POST /upload` omits `identity_warnings`. |
| `testing_modules_post_defense/test_step2_analytics_enhancements.py` | Added | Added offline unit & FastAPI `TestClient` tests covering `clo_attainment_rate_pct` (`8/10, 7/10, 9/10, 6/10 -> 75.0`), `identity_warnings` (`"John Vianne V."` vs `"john vianne"`), `by_course` and `by_instructor` rollups, scoped filtering on `/analytics/summary` and `/analytics/cqi-narrative`, and enriched `SetupAutomationSummary`. |
| `documentations/INTEGRATION.md` | Modified | Documented additive `POST /upload/auto`, `POST /etl/auto-preview`, `SetupAutomationSummary`, `identity_warnings`, `clo_attainment_rate_pct`, `by_course`, `by_instructor`, and optional scope filter contracts. |

---

## Step 2 — Verification Summary

| Suite / Check | Command | Result |
|---|---|---|
| Python `pytest -v` (offline, `GEMINI_API_KEY` / `GOOGLE_API_KEY` / `OBELISK_WEBAPP_SHARED_SECRET` unset) | `env -u GEMINI_API_KEY -u GOOGLE_API_KEY -u OBELISK_WEBAPP_SHARED_SECRET .venv/bin/python -m pytest -v` | **9 passed, 0 failed** (5 in `testing_modules_post_defense/test_setup_automation.py`, 4 in `testing_modules_post_defense/test_step2_analytics_enhancements.py`) |
| Python legacy verification (`testing_modules/old_test/run_all.py`) | `.venv/bin/python -B testing_modules/old_test/run_all.py` | **50 unittests passed** (0 failures, 0 errors, 0 skipped) + `test_validate` **PASS** (exit 0) + `test_ai_module` **PASS** (exit 0) |


---

# Post-Defense Changelog — Step 3

**Revision Scope:** Stateless F01-to-Excel Class Record Template Generator (`POST /etl/generate-template`) + Round-Trip Tests & Documentation Sync  
**Boundary Rules Preserved:**
- `apps/python-server` remains 100% stateless (zero database access, zero Registrar/SIS/GEO connections, all `.xlsx` generation performed in-memory via `io.BytesIO()`).
- `POST /upload`, `POST /upload/auto`, `POST /etl/auto-preview`, and all existing `/etl/*` and `/analytics/*` routes remain completely unchanged.

---

## Step 3 — File-by-File Diff Summary (`apps/python-server`)

| File | Status | Changes Implemented |
|---|---|---|
| `app/etl/etl_const.py` | Modified | Added `SetupSheet` constants for `SETUP` header cell addresses (`B3:D5`), `CLO_MASTER_LIST_END_ROW = 18`, `CLO_MASTER_LIST_MAX_SLOTS = 10`, and `BLANK_TEMPLATE_CANDIDATE_PATHS`. |
| `app/schemas/class_record.py` | Modified | Added strict Pydantic v2 (`ConfigDict(extra="forbid")`) schemas [`TemplateCloItem`](file:///home/hkfa/PycharmProjects/Obelisk/apps/python-server/app/schemas/class_record.py#L156-L169) and [`GenerateTemplatePayload`](file:///home/hkfa/PycharmProjects/Obelisk/apps/python-server/app/schemas/class_record.py#L172-L191) with non-blank field validation and `max_length=10` on `clos`. |
| `app/etl/template_generator.py` | Added | Implemented [`resolve_blank_template_path`](file:///home/hkfa/PycharmProjects/Obelisk/apps/python-server/app/etl/template_generator.py#L22-L29), [`build_safe_template_filename`](file:///home/hkfa/PycharmProjects/Obelisk/apps/python-server/app/etl/template_generator.py#L32-L46), and [`generate_class_record_template`](file:///home/hkfa/PycharmProjects/Obelisk/apps/python-server/app/etl/template_generator.py#L49-L108) loading `classrecord_templates/JMCFI_Class_Record_Template_AUN-OBE_BLANK.xlsx` (`data_only=False`), populating `SETUP` `B3:D5`, clearing `A9:E18` before writing `clos`, preserving all sheets/formulas (including `RECORD` `E7:M11`'s 9 standard Prelim/Midterm/Final assessment columns while leaving titles, max scores, CLO tags, and student rows blank), and serializing to `io.BytesIO()`. |
| `app/api/routes/etl.py` | Modified | Exposed `POST /etl/generate-template` returning `StreamingResponse` (`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`) with sanitized `Content-Disposition` attachment filename, delegating workbook generation to `asyncio.to_thread`. |
| `classrecord_templates/JMCFI_Class_Record_Template_AUN-OBE_BLANK.xlsx` | Modified | Replaced `#REF!` in `F12!D76:H76` with `=IFERROR(ROUND('Direct CLO'!I72,2),"")` (and `P72`/`W72`/`AD72`/`AK72`), eliminating `#REF!` in both blank and populated states (synced to `classrecord_templates/Postdefense/`). |
| `testing_modules_post_defense/test_step3_template_generator.py` | Modified | Added offline tests covering `POST /etl/generate-template` headers/cells/formulas (`F12!D76:H76`, `RECORD!E7:M11`), edge-case CLO counts (`1`, `5`, `10` max, `11` -> 422), roster scaling (`1` and `30` students), **150-row same-score behavioral diff parity** against `mixed(1).xlsx` via LibreOffice recalculation, `extra="forbid"` 422 checks, and `FileNotFoundError` on missing master template. |
| `documentations/INTEGRATION.md` | Modified | Documented `POST /etl/generate-template` request schema (`GenerateTemplatePayload`), response headers, roster/privacy boundary, and WIN-OBE governance ownership. |

---

## Step 3 — Verification Summary

| Suite / Check | Command | Result |
|---|---|---|
| Python `pytest -v` (offline, `GEMINI_API_KEY` / `GOOGLE_API_KEY` / `OBELISK_WEBAPP_SHARED_SECRET` unset) | `env -u GEMINI_API_KEY -u GOOGLE_API_KEY -u OBELISK_WEBAPP_SHARED_SECRET .venv/bin/python -m pytest -v` | **13 passed, 0 failed** (5 in `testing_modules_post_defense/test_setup_automation.py`, 4 in `testing_modules_post_defense/test_step2_analytics_enhancements.py`, 4 in `testing_modules_post_defense/test_step3_template_generator.py`) |
| Python legacy verification (`testing_modules/old_test/run_all.py`) | `.venv/bin/python -B testing_modules/old_test/run_all.py` | **50 unittests passed** (0 failures, 0 errors, 0 skipped) + `test_validate` **PASS** (exit 0) + `test_ai_module` **PASS** (exit 0) |

### Step 3 — Institutional Grading & Formula Audit

- Audited `POST /etl/generate-template` output (backed by `classrecord_templates/JMCFI_Class_Record_Template_AUN-OBE_BLANK.xlsx`) against `classrecord_templates/JMCFI_Class_Record_Template_AUN-OBE(mixed)(1).xlsx`: confirmed **0 formula diffs and 0 literal diffs** across `GRADES`, `PRINTABLE (per grading)`, `PRINTABLE (GRADESHEET)`, `RECORD!R1:R6`, `RECORD!EQ:HL`, and transmutation table `GRADES!AG:AH`, with `RECORD!E7:M11` preserving the 9 standard Prelim/Midterm/Final Lecture assessment columns, `F12!D76:H76` `#REF!` fixed, and 150-row LibreOffice recalculation confirming **0 attainment diffs** across all 30 students × 5 CLOs.

---

# Post-Defense Changelog — Steps 4 & 5 (2026-12-05)

**Revision Scope:** Per-Run Governance Isolation, Dynamic `CLO6–CLO10` Scaling, Intent-Driven Linear Workflows (IAP `FINAL_v5`), Plain-English Modernization & Upstream Consolidation

---

## Step 4 & Step 5 — File-by-File Summary

### `apps/python-server`
| File | Status | Changes Implemented |
|---|---|---|
| `app/etl/template_generator.py` & tests | Modified | Dynamic worksheet expansion for courses with `6–10 CLOs` across `Direct CLO`, `Indirect CLO`, `F12`, and `Dashboard`. |

### `apps/backend`
| File | Status | Changes Implemented |
|---|---|---|
| `src/v1/ingest/service.ts`, `src/v1/rollup/service.ts` | Modified | Snapshots `effectiveCloPloMapping` per `ComputationRun.etlSnapshotJson` (scoped to `classSectionId` + `termId` + `facultyId`) without mutating canonical `CloToPloMap` during unapproved faculty upload; promotes mappings strictly on Program Chair approval; resolves rollups from run snapshot first. Aligned Dr. Murcia's `clo_attainment_rate_pct` and unique at-risk students vs. CLO flag counts. |
| `src/v1/cqi/service.ts`, `src/v1/cqi/model.ts` | Modified | Updated `AnnualProgramReportService.generate` to auto-detect approved `cohort_tracking` submissions (`approvedCohortTrackingId`) and pre-populate `attachments.cohort_tracking = true`. |
| `src/v1/forms/upstream-pull-compute.ts`, `src/v1/forms/upstream-pull.ts`, `src/v1/forms/controller.ts` | Added / Modified | Pure aggregation helpers (`aggregateLikertRows`, `consolidatePacPeoRecords`, `consolidateOjtRecords`, `consolidateExitInterviewRecords`, `aggregateAlumniSurveys`, `aggregateEmployerSurveys`) and `POST /api/v1/forms/:id/pull-upstream` for cross-program `F38`, `F13`, `F17`, and `F22`. |
| `src/v1/check/{service,controller}.ts` | Modified | Added `pullUpstream` and `POST /api/v1/check/{clo-perception-survey,student-exit-survey}/:id/pull-upstream`. |
| `src/v1/periodic/{model,service,controller}.ts` | Modified | Added `InstitutionalReviewInitSchema` (optional `programId` for institution-wide drafts) and `POST /api/v1/periodic/{alumni-tracer,employer-survey,institutional-review}/:id/pull-upstream` consolidating `F31`, `F34`, `APAR`, `CTL`, `F39`, `CAPA`, and `CqiInstitutionalReportService`. |
| `prisma/seed.ts` | Modified | Aligned `IT 202` seeded `sectionCode` to `2A` (2nd-year level). |
| `test/unit/upstream-pull.test.ts` | Added | Unit tests for Likert pooling, cross-program PAC PEO consolidation, OJT cohort rates, exit interviews, alumni, and employer aggregators. |

### `apps/frontend`
| File | Status | Changes Implemented |
|---|---|---|
| `config/navigation.ts`, `lib/forms/layouts/index.ts`, `proxy.ts`, `app/(app)/{workflow,kiosk}/*`, `components/kiosk/*` | Added / Modified | Replaced the flat 49-form sidebar dump with 4 linear guided workflows (**Course Attainment & Reporting**, **Program Outcomes & Setup** [4 steps], **Program PLO & CQI Cycle** [6 steps], **College Validation & Escalation** [5 steps including `Assessment Budget` & `Resource Monitoring` per IAP §4.1.1 Step 10]), normalized supporting titles (`target_setting_matrix`, `assessment_budget`, `resource_monitoring`, `peer_observation`, `exhibition_feedback`, `action_taken`, `plo_management`), and preserved `/kiosk/*` redirects. |
| `app/(app)/dashboard/role-dashboard.tsx` | Modified | Hid irrelevant class-section selector (`hideSectionSelector`) on `program_chair` and `dean` dashboards. |
| `components/forms/role-frequency-banner.tsx`, `form-document.tsx` | Added / Modified | Added `RoleFrequencyBanner` showing preparer role, approval chain, frequency, and upstream source. |
| `components/forms/form-layout-editor.tsx`, `lib/forms/layouts/types.ts`, `lib/forms/layouts/manual/batch-{1,3,4,5,6}.ts` | Modified | Added `tooltip` headers, `recomputeRowMetrics` live calculations (`N`, `% Agree`, `% Disagree`, `Weighted Mean`, `Relevance %`, `Attainment %`), `hideWizardStepper`, empty addable row support (`+ Add row`), humanized plain-English column labels while keeping canonical `filedColumns` for PDF parity. |
| `components/forms/{exhibition-feedback-form,target-setting-matrix-form,apar-form,generic-manual-form,clo-perception-survey-form,student-exit-survey-form,institutional-review-form,context-required}.tsx`, `server/actions/{forms,check,periodic}.ts` | Modified | Replaced Exhibition JSON rating box with per-PLO `0–10` numeric inputs; renamed `Y1..Y4` target headers; surfaced auto-attached Cohort Tracking status on APAR; wired `Pull Upstream Data` buttons and `"term"` context support on institution-wide review. |

---

## Steps 4 & 5 — Verification Summary

| Suite / Check | Result |
|---|---|
| Backend unit tests (`cd apps/backend && bun run test:unit`) | **305 passed, 0 failed** (7,247 assertions across 33 files) |
| Backend typecheck (`cd apps/backend && bunx tsc --noEmit`) | **0 errors** in backend source files |
| Frontend unit tests (`cd apps/frontend && bun test`) | **36 passed, 0 failed** (162 assertions across 13 files) |
| Frontend lint/format (`bunx oxlint`, `bunx oxfmt --check`) | **0 errors, 0 warnings** across all modified/new files |
| Frontend production build (`cd apps/frontend && bun run build`) | **Compiled cleanly (54/54 routes)** |
