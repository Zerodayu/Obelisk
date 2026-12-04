# System Audit & Manuscript Verification Tasks

Please review the items below so we can reconcile the discrepancies between the codebase, test outputs, and the manuscript before the panel defense.

## 1. AI Timing (Two Numbers That Disagree)

- **Problem:** Table 1.15 states CQI recommendation generation takes \~4.4 s, while §5.6 states the asynchronous AI run took 17.0 to 32.9 s.
- **Where to Look:**
  - The script or results file behind the performance table (wherever the `4,404 ms` came from).
  - `apps/python-server/testing_modules/cqi_narrative_system_test/` (`live_*.json` files contain timestamps).
  - `apps/backend/src/v1/ai/`
  - `IS_DEBUG_MODE` in `cqi_recommender.py`
- **Action Required:**
  1. Identify which endpoint the 4.4 s test called, and whether debug mode was `True` or `False` at that time.
  2. Re-run live generation 3 to 5 times and time it from the initial request until the result is saved in the database.
- **Deliverables:** Endpoint called, debug mode status (`on`/`off`), exact timer start/stop points, number of runs, and `min` / `mean` / `max` timings.

## 2. Who Can Generate and View AI Recommendations

- **Where to Look:**
  - `apps/backend/lib/role-access.ts`
  - `src/v1/ai/controller.ts` (`POST /ai/recommendation/generate`, `GET /ai/recommendation/latest`)
- **Action Required:**
  1. Log in as each seeded role and call both endpoints. Record the HTTP status code and whether the response returns data or `null`:

| Role            | Generate (`POST`) | View Latest (`GET`) |
| :-------------- | :---------------- | :------------------ |
| `faculty`       |                   |                     |
| `program_chair` |                   |                     |
| `dean`          |                   |                     |
| `aqau`          |                   |                     |
| `vpaa`          |                   |                     |
| `system_admin`  |                   |                     |

2. **Team Decision Needed:** The manuscript states _Generate_ is VPAA-only and _View_ is VPAA + AQAU, whereas the AQAU questionnaire item states AQAU and VPAA for both. Once we see the actual behavior, we will decide whether to update the code or update the manuscript text.

## 3. Test Counts & Coverage

- **Problem:** §5.1.1 states 15 unit tests (14 passed, 1 not run), §5.1.2 states 17 integration tests (16 passed, 1 not run), and §5.6 states `"72/72"`.
- **Where to Look:**
  - `apps/backend/test/unit` and `apps/backend/test/integration` (run via `apps/backend/test/helpers/run-tests.ts`)
  - `pytest` in `apps/python-server`
  - The coverage report showing `96.44%`
- **Action Required:**
  1. Run both test suites and save the full console output.
  2. Record the `passed`, `failed`, and `skipped` counts per suite.
  3. Confirm what the `96.44%` coverage metric applies to (Python only, backend only, or combined).
  4. Note the exact **git commit hash** and **date** of the test run so we can label the build in the manuscript.
- **Deliverables:** A summary table of test totals, build hash/date, coverage scope, and an explanation of where `"72"` came from.

## 4. Class-Record Timing

- **Problem:** The manuscript text states \~6.5 s for a single upload, while the table states 10.6 s for three concurrent uploads.
- **Action Required:** Locate where the `6.5 s` figure came from in the performance test results. If it is a verified measurement, we will add it as its own row in the table; if not, we will drop it from the text.

## 5. PLO3 in the CQI Report (Correctness Bug)

- **Problem:** PLO3 displays Direct `74.73` and Indirect `78.00`, which should compute to a Composite of `75.71`. Instead, the report shows `72.70` (which is CLO3's composite), even though the report's mapping table links PLO3 only to CLO1.
- **Where to Look:**
  - Database table `CloToPloMap` (BSIT rows for PLO3)
  - `src/v1/rollup/service.ts` (`loadCloPloMapping`)
  - `app/analytics/institutional_summary.py`
  - The generator code that builds the CQI report's PLO table
- **Action Required:**
  1. Query which CLOs PLO3 actually maps to. If it only maps to CLO1, trace where the `72.70` composite is being pulled from and fix the bug.
  2. Regenerate the CQI report and verify all PLO composites against the expected values below:

| PLO                 | Mapped CLO(s) | Expected Composite |
| :------------------ | :------------ | :----------------- |
| 1, 2, 3, 4, 5, 7, 8 | CLO1          | `75.71`            |
| 6, 12               | CLO4          | `74.06`            |
| 9                   | CLO2          | `75.81`            |
| 10                  | CLO2, CLO5    | `76.75`            |
| 11                  | CLO3          | `72.70`            |
| 13                  | CLO3, CLO5    | `75.19`            |

- **Deliverables:** Root cause, code fix, and the newly generated CQI report PDF.

## 6. Form Count ("25 of 29 End-to-End")

- **Context:** The 25-form count comes from an older audit table, so it needs to be re-verified against the current codebase. Currently, the breakdown is expected to be:
  - **Expected 25 End-to-End Forms** (backend service + frontend screen + approval chain):
    - `F01`, `F03`, `F04`, `F06` (planning forms)
    - `F07` to `F12` _(Note: `F07` is a data-capture route with no `FormType` row)_
    - `F13` to `F19`
    - `F22` to `F28`
    - Action-Taken Record
  - **Remaining 4 Forms:** `F02`, `F20`, and `F21` (backend-only); `F05` (registry-only).
- **Action Required:**
  1. Audit all 29 form types in the current build to confirm whether each has a `FormType` database row, a backend service, and a frontend page.
  2. Pay special attention to `F01` and `F13` (previously blocked, later marked fixed) and the four periodic screens built after the audit (`F09`, `F26`, `F27`, `F28`).
  3. Decide on a clear definition of "end-to-end" for `F07` before including it in the final count (if the final count changes, we must update Limitation 2 in the manuscript).
- **Deliverables:** A 29-row verification table confirming or correcting the status of every form.

## 7. The 36 Verification Checks (§5.4)

- **Action Required:**
  1. Locate the script or file containing the 36 verification checks and the `0.026 s` execution time, and keep it bookmarked/ready to demonstrate to the panel.
  2. Confirm who hand-computed the reference values used in those checks.

## 8. The "41 Claims" in the AI Grounding Check

- **Problem:** §5.6 states that none of the 41 quantitative and identifier claims checked in the audited AI outputs lacked a matching source fact. The audit report only shows 6/6 numbers traced for `live_baseline_output.json`. We need to know where 41 comes from.
- **Where to Look:**
  - `apps/python-server/testing_modules/cqi_narrative_system_test/test_cqi_narrative_system.py`
  - All seven `live_*.json` outputs (baseline, gemini, all_met, missing_data, two_not_met, escalated_entry, prompt_injection)
- **Action Required:**
  1. Run the traceability check across all seven live outputs and save the per-output counts.
  2. Confirm what is counted: numbers only, or numbers plus identifiers (fact IDs, outcome codes)?
  3. Confirm the total is still 41 (or give the correct total).
- **Deliverables:** A table of claims checked per output file, the grand total, and what counts as one "claim." We will correct §5.6 if the number is wrong.

## 9. The Integration Test That Was "Not Run"

- **Problem:** §5.1.2 says 16 of 17 integration tests passed and 1 was not run. The manuscript has to name that test and give the reason, as it does for the unit test (the Asia/Manila timestamp display).
- **Where to Look:**
  - `apps/backend/test/integration`
  - The saved console output from `run-tests.ts` (look for `skip`, `todo`, or `not run`)
- **Action Required:** Identify the skipped test, why it was skipped, and whether it affects any claim we make.
- **Deliverables:** Test name, one-sentence reason, and whether it should be fixed or documented as a limitation.

## 10. Will the Two Known Defects Be Fixed Before the Defense?

- **Why we need this:** The manuscript is adding a sentence disclosing these defects. The ending depends on whether they are fixed.
  1. **Re-upload duplicates:** Re-uploading a class record creates an extra computation run, and gap analysis (`src/v1/cqi/service.ts`, around lines 275–280) double-counts because it does not filter by the latest run.
  2. **Chair self-approval:** Program chairs can prepare and approve F10, F11, F12, and F17 (check preparer and approver roles in

## Stretch Goals / Known System Defects (If Time Allows)

- [ ] **Duplicate Runs on Re-upload:** Re-uploading a class record creates duplicate runs, causing gap analysis to double-count (`src/v1/cqi/service.ts`, around lines 275–280). Needs filtering by active/latest run.
- [ ] **Empty Dashboard Widgets:** The dashboard KPI row and at-risk donut chart are currently rendering empty.
- [ ] **Approval Permissions:** Program chairs can currently both prepare and approve `F10`, `F11`, `F12`, and `F17`.
- [ ] **Seeded Demo Accounts Security:** Change the passwords or remove the seeded demo accounts (`<role>@jmcfi.edu.ph`) on the deployed server before it becomes publicly reachable. **Do not do this before the defense if the demo needs them.**
- [ ] **CQI Report Formatting & Cosmetics:**
  - Fix character encoding issues where `≥` and `→` render incorrectly.
  - Fix typo `"Webapp,"` and doubled `"Proposed additions:"` label.
  - Replace raw fact IDs with human-readable labels and clean up the weights column.
