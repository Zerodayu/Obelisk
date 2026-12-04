# OBELISK — Development Roadmap

> Live progress tracker for the OBELISK platform (JMCFI OBE system).
> Services: `backend` (Elysia/Prisma), `frontend` (Next.js 16), `python-server` (FastAPI ETL/analytics).
> Domain reference: `JMCFI-WIN-OBE-Forms-Digitization-Reference.md`.
> Architecture & ownership: root `SYSTEM-DESIGN.md`.

Legend: `[ ]` pending · `[~]` in progress · `[x]` done. Update the box when a task is truly done (including verification).

**Build strategy: backend-first.** The entire backend (all form phases, incl. tests/lint/typecheck green) is stabilized before **any** frontend form screens are built. Frontend work is consolidated in a single deferred section at the bottom and does not start until the backend is stable. **Phase 0 is complete** (tsconfig, scripts, test harness, validators, forms module, ingest client, archival migration applied); Phases 1–7 proceed backend-only. A routing/scope **foundation** (shell, role-gated routes, adaptive per-role dashboards, API client) was landed early to lock the frontend architecture — see the deferred section.

---

## Target Timeline — Split Sprint, Compressed (Aug 8–17)

> Hard target: full pipeline working by Aug 17. Soft target: Aug 15. Aug 18–23 is
> buffer for demo prep and client/adviser conversations — no new building in that
> window unless something broke. Dates are checkpoints, not caps — finish early,
> roll into the next task same session. But if a day's task is genuinely done and
> you're tired, stop; don't force hours just because the schedule is tight.

**Harold's lane — Phases 1–3 (partial) + AI integration + approval-chain wiring.**
Primary tool: Gemini (daily quota); Copilot as backup only.

Goal: upload a class record → compute → persist → CAR → PLO rollup → AI
recommendation → routed through the existing approval chain (program_chair →
dean → aqau → vpaa — Phase 0 machinery, no new approval logic).

- **Aug 8 (Sat)** — rest (last full rest day before the compressed sprint)
- **Aug 9 (Sun)** — audit `ingest` module; scope `attainment-service` prompt `[x]`
- **Aug 10 (Mon)** — Student/Clo matching logic + `ComputationRun`/`CloAttainment` inserts (composite fallback resolved same day) `[x]`
- **Aug 11 (Tue)** — `AtRiskFlag` auto-derivation + verify: real upload → DB rows match hand-verified Python output `[x]` — verified: 36/50 correctly flagged, cross-checked against `isBelowThreshold`, no false positives on passing attainments
- **Aug 12 (Wed)** — wire `/forms/clo-raw-data` panel to upload + polling; render real attainment `[x]` — required an unplanned rework: sync long-poll → async job-id + polling (fixed a false-401 display bug), plus a working dev-auth seed user. Verified visually in UI: "Processing Complete — 50 CLO attainments recorded, 36 at-risk"
- **Aug 13 (Thu)** — Gemini API integration in `call_llm_api()` + verify end-to-end against real gap data `[ ]`
- **Aug 14 (Fri)** — CAR Part 3 (consolidated CLO summary) + Part 4 (at-risk watchlist) auto-populate `[x]` — all 7 parts built in the `car` module: assessment-type means (Part 2), year-level cohort summaries (Part 3), at-risk watchlist from `isBelowThreshold` (Part 4), CQI entries (Part 5); integration test persists attainment → generates all 7 parts → saves Part 5 → regenerates
- **Aug 15 (Sat)** — `plo_attainment_summary` via `/analytics/summary`, persisted to `PloAttainment` — **soft target: full data pipeline complete** `[ ]`
- **Aug 16 (Sun)** — wire `FormSubmission` creation on persist → route through existing approval chain to VPAA `[ ]`
- **Aug 17 (Mon)** — verify full chain end-to-end (upload → ... → visible at every approval step incl. VPAA); dashboard check — **hard target: done** `[ ]`
-

**Aug 18–23** — buffer: demo prep, client/adviser conversations, fix whatever broke. No new scope unless Aug 17 slipped.

**Explicitly deferred, unscheduled:** `clo_attainment_summary`; `cohort_tracking`; Phase 4 (gap analysis/CQI action plan — VPAA sees raw attainment data, not a full CQI plan); Phase 7. (CAR is now done — see Phase 2. Manual edit + CSV re-import and the ingest test suite are done — see Phase 1. Phase 6 is done — see below.)

**Exit criteria:** upload → compute → persist → CAR → PLO rollup → AI recommendation → routed through full approval chain to VPAA, no manual re-entry.

---

**Kim's lane — Phase 5: PLAN-phase setup forms** (independent, parallel).

- `curriculum_map`, `assessment_calendar`, `target_setting_matrix`, `assessment_budget`

## Phase 0 — Backend Foundation & Stabilization

Goal: make the backend buildable, testable, and lint-clean, then stand up the shared plumbing all phases depend on.

- [x] Prisma schema (auth, academic, outcomes, assessment, forms, attainment, monitoring, reports, archive) — validated, client generated
- [x] better-auth (email/password, sessions), `/auth/me`, OpenAPI
- [x] **Fix `tsconfig.json`** — `moduleResolution: "node"` maps to removed `node10` (TS5108); set to `bundler` so `bunx tsc --noEmit` passes
- [x] **Add quality scripts** to `package.json` — `typecheck`, `lint` (biome), `test` (bun:test); all three green on baseline
- [x] **bun:test harness** — unit tests for services/validators (no DB); integration tests against dev DB gated on Neon reachability
- [x] Apply archival migration to DB (Neon reachable — applied, `migrate status` up to date)
- [x] **Backend: forms module** — `FormSubmission`/`ApprovalStep` CRUD + submit/approve lifecycle (status machine: draft → submitted → returned → approved → archived)
- [x] **Backend: python-server ingest client** — `POST /upload` → poll `GET /jobs/{job_id}`, structured error mapping (`error_type`/`details`)
- [x] **Backend: shared validators** — ≥70% floor, `direct×0.70 + indirect×0.30` constants, 6-category root-cause enum, retention classes

**Exit gate for Phase 0:** `bun run typecheck`, `bun run lint`, and `bun test` all pass; forms module + ingest client + validators exist behind `api/v1`.

---

## Phase 1 — Per-Student CLO Raw Data (`clo_raw_data`)

The foundational data-capture form; exercises the full 3-service integration.

- [x] **Backend: ingest endpoint** — accept uploaded class record, forward to python-server, persist result
- [x] **Backend: persist ETL output** — `AssessmentItem` / `StudentScore` / `CloAttainment` + `ComputationRun` (formula version/weights recorded)
- [x] **Backend: at-risk auto-flag** — any CLO <70% → `AtRiskFlag` (computed, no manual entry)
- [x] **Backend: manual edit + CSV re-import** for per-student scores — `PUT /attainments` (direct-score edits, composite/threshold recompute, at-risk reconciliation) + `POST /attainments/reimport` (wide-format roster CSV/TSV upsert); CSV parsing in `lib/ingest/csv.ts`
- [x] **Tests:** unit (validators, at-risk computation, CSV parsing) + integration (persist → edit → reimport, upload history) green against the live dev DB
- [x] **Exit check:** an uploaded class record produces correct per-student attainment via the API

---

## Phase 2 — Course Assessment Report (`course_assessment_report`, CAR)

The term-level hub that consolidates a term's data.

- [x] **Backend: CAR service** — parts 1–7, auto-populate Part 3 from stored attainment (no re-entry) — `src/v1/car` (`compute.ts`/`model.ts`/`service.ts`/`controller.ts`), mounted at `/api/v1/car/*`
- [x] **Backend: assessment-type breakdown** (2.1–2.4) + weighted CLO avg — `exam`/`rubric`/`perf.tasks`/`portfolio` means from the persisted `CloAttainment` category pct columns
- [x] **Backend: at-risk watchlist** (Part 4) + **CQI entries** (Part 5) → feeds gap analysis/CQI — watchlist derives from `isBelowThreshold` (computed, never manual)
- [x] **Tests:** CAR generation from Phase 1 data (no manual re-entry); watchlist/CQI wiring — `test/integration/car.test.ts` + `test/unit/car.compute.test.ts` green
- [x] **Exit check:** CAR generates from Phase 1 data without manual re-entry

---

## Phase 3 — Roll-up Chain

`clo_attainment_summary` → `plo_attainment_summary` → `cohort_tracking`

- [x] **Backend: `clo_attainment_summary`** — full-term CLO attainment by cohort (reusable year block ×4)
- [x] **Backend: `plo_attainment_summary`** — aggregate CARs via python-server `/analytics/summary`, persist into `PloAttainment`
- [x] **Backend: `cohort_tracking`** — longitudinal tracking (permanent retention, strict audit trail), trend + CQI-triggered flags
- [x] **Tests:** rollup correctness (CLO → PLO → cohort), audit-trail writes
- [x] **Exit check:** program-level PLO attainment visible end-to-end from uploaded records

**Done (Phase 3):** the roll-up chain ships as `src/v1/rollup/` exposed under `/api/v1/rollup` (`rollup-plugin`). `computation_run.etl_snapshot_json` now persists the raw `{header, attainments, clo_plo_mapping}` at ingest time so F15 can reproduce the exact source records when feeding python-server; note the snapshot's `clo_plo_mapping` is **always empty** (the ETL retired it), so F15 loads mappings from the DB `CloToPloMap` instead (`PloSummaryService.loadCloPloMapping`). `plo_attainment` indexes `[program_id, term_id]` and `clo_attainment` indexes `[class_section_id, computation_run_id]`. Migration `20260822000000_add_etl_snapshot_and_rollup_indexes` (apply with `bun run db:migrate`, then `bun run db:generate`). Backend gates green (`bun run typecheck`, `bun run lint`, `bun test` — 84 tests).

---

## Phase 4 — CQI / ACT Loop

`plo_gap_analysis` → `cqi_action_plan` → `closing_the_loop`

- [x] **Backend: `plo_gap_analysis`** — gap row per NOT-MET PLO-cohort combo, 6-category root cause
- [x] **Backend: `cqi_action_plan`** — stateful two-phase lifecycle (planned → tracked-to-completion)
- [x] **Backend: `closing_the_loop`** — CTL report with **hard-computed loop status** (CLOSED only if 5 conditions met)
- [x] **Backend: `annual_program_report` validation gate** — blocked if `cohort_tracking` absent
- [x] **Tests:** 5-condition CLOSED computation; APAR gate; gap → plan → loop trace
- [x] **Exit check:** a gap traced from analysis → CQI plan → loop closure with computed status

**Done (Phase 4):** the CQI / ACT loop ships as `src/v1/cqi/` exposed under `/api/v1/cqi` (`cqi-plugin`). Dedicated `gap_row` / `cqi_entry` / `ctl_row` tables (migration `20260820193045_add_cqi_act_models`) back the stateful lifecycle: `plo_gap_analysis` derives per-PLO-per-cohort attainment from stored `clo_attainment` (via the CLO→PLO map and `student.year_level`) and reconciles one gap row per NOT-MET combo with 6-category root cause; `cqi_action_plan` moves entries from planned → tracked-to-completion; `closing_the_loop` hard-computes loop status (CLOSED only when all five conditions hold, else OPEN — Re-assess / OPEN — Not Implemented) with the mandatory Identify step; `annual_program_report` blocks submission when the Cohort Tracking Sheet isn't attached (submit-gate registry in `lib/forms/submit-gates.ts`). Backend gates green (`bun run typecheck`, `bun run lint`, `bun test` — 106 tests).

---

## Phase 5 — PLAN-Phase Setup Forms

- [x] **`curriculum_map`** — dynamic CLO-PLO matrix + computed Coverage Check (D-stage)
- [x] **`assessment_calendar`** — pre-seeded editable calendar (non-deletable template rows)
- [x] **`target_setting_matrix`** — per-year targets, ≥70% hard floor + rationale
- [x] **`assessment_budget`** — 12 fixed line items by PDCA phase, computed totals
- [x] **Tests:** ≥70% floor validation, coverage check, calendar row protection

**Done (Phase 5):** the four PLAN setup forms ship as `src/v1/plan/` exposed under `/api/v1/plan` (`plan-plugin`, `pdcaStage` PLAN). Dedicated row tables in `12-plan.prisma` (migration `20260823170939_add_plan_phase_setup_forms`): `curriculum_map` full-replaces the PLO directory + year-grouped I-P-D matrix and computes the Coverage Check per PLO; `assessment_calendar` seeds 17 institutional template milestones (editable, non-deletable) plus free-form program-specific events; `target_setting_matrix` seeds 70%-default PLO rows and enforces the ≥70% hard floor with rationale-required-above-floor on save; `assessment_budget` seeds the 12 fixed line items by PDCA phase (non-deletable, extendable) with computed estimated/approved TOTALs. `CloToPloMap.stage` models the attainment-side I-P-D stage. Backend gates green (`bun run typecheck`, `bun run lint`, `bun test` — 120 tests).

**CLO-PLO Connection (added):** `CloToPloMapService` provides CRUD for the many-to-many CLO↔PLO mapping (`/plan/clo-plo-map/*`) with weight (0–1) and optional I-P-D stage. Frontend panel integrated into the curriculum map form (`clo-plo-map-panel.tsx`) lets users create, edit, and delete connections with dropdown selectors for CLOs (grouped by course) and PLOs.

---

## Phase 6 — Supporting & Periodic / Institutional Forms

### DO/CHECK instruments

- [x] `mid_cycle_attainment` — reusable cohort attainment block ×4 + at-risk watchlist
- [x] `peer_observation` — 7 fixed criteria, per-criterion scales
- [x] `exhibition_feedback` — min 3 industry guests, computed means
- [x] `clo_perception_survey` + `student_exit_survey` — Likert tabulation, divergence auto-flag (indirect evidence)
- [x] `portfolio_assessment_record` + `capstone_panel_evaluation` — panel rubric scoring (portfolio programs / Year 4)

### Periodic / institutional

- [x] `resource_monitoring` — budget line-item status + CQI implementation tracking
- [x] `alumni_tracer` + `employer_satisfaction_survey` — biennial surveys → **PEO attainment evidence** + feed composite (Direct×70% + Indirect×30%)
- [x] `systemic_gap_report` — trigger: 3 consecutive NOT-MET, due trigger + 30 days
- [x] `capa_plan` — actions/milestones, AQAU progress monitoring
- [x] `institutional_review` — program APAR review, institutional CQI completion rate
- [x] `portfolio_roadmap` — 4-year roadmap + rubric standards (portfolio programs)

- [x] **Tests:** 19 integration tests across `check.test.ts` (9) + `periodic.test.ts` (10); submit gates (F11 ≥3 guests, F19 ≥2 faculty + 1 industry, F20/F21 biennial 18mo, F26 3+ consecutive NOT-MET, F27 referenced F26 approved)

**Done (Phase 6):** 14 forms shipped across two new plugins — `check-plugin` (`/api/v1/check`, PDCA stage CHECK: F08/F10/F11/F12/F17/F18/F19, sequence nos 21–27) and `periodic-plugin` (`/api/v1/periodic`, PDCA stage ACT: F09/F20/F21/F26/F27/F28/F02, sequence nos 28–34). Schema `13-phase6.prisma` adds 8 dedicated row tables (`MidCycleCohortRow`, `ResourceItemRow`, `CqiImplementRow`, `ExhibitionGuestRow`, `PortfolioCriterionRow`, `CapstonePanelistRow`, `PortfolioRoadmapRow`, `PortfolioRubricRow`) + 3 new enums (`MidCycleStatus`, `AcquisitionStatus`, `CqiImplementationStatus`) + 8 back-relations on `FormSubmission`. 5 submit gates enforced via `lib/forms/submit-gates.ts`. Migration `20260915145318_add_phase6`. Backend gates green (`bun run typecheck`, `bun run lint`, `bun test` — 107 unit + 30 integration tests).

---

## Phase 7 — Graduation-Cluster Archival (compiled, read-only)

Purpose: compile finished cohorts into compact, permanent, read-only snapshots to reclaim space while keeping data viewable. Clustering keyed by **actual graduation term** (protects transferees + irregular students). **Runs AFTER PEO attainment is captured** — the compiled snapshot must include the cohort's PEO evidence from the biennial alumni/employer surveys (Phase 6) before granular data is purged. Schema is done; pipeline pending (post PEO data capture).

### Schema (done)

- [x] `StudentStatus` + `GraduationClusterStatus` enums
- [x] `GraduationCluster` model (per program × graduation term; open → compiling → archived) + `peoAttainmentCapturedAt` gate
- [x] `GraduationClusterEntry` (write-once read-only snapshot + `peoAttainment` snapshot column + detail-artifact URL + purge audit)
- [x] `Student` fields (`studentStatus`, `graduationTermId`, `graduationClusterId`) + relations
- [x] `PeoAttainment` model (unique `[peoId, termId]`, `attainedPct`, `evidenceJson`) — PEO capture records feeding the snapshot
- [x] Migration SQL written (`20260805000000_add_graduation_cluster_archival`) — applied to DB

### Pipeline (backend `archival-service`)

- [ ] Auto-create cluster at AY end (graduates + transferred_out/withdrawn candidates)
- [ ] Confirm to compile (aqau / system_admin only) — `open → compiling → archived`, gated on `peoAttainmentCapturedAt`
- [ ] Compile per-student snapshot into `compiledData` — **including PEO attainment (alumni/employer survey results)**
- [ ] Export full detail artifact (`detailArtifactUrl`; storage provider TBD)
- [ ] Purge granular hot rows (StudentScore, per-student CloAttainment, AtRiskFlag) — keep PloAttainment/enrollments
- [ ] Read-only enforcement: GET-only endpoints + audit log; optional DB write-block trigger
- [ ] **Tests:** write-once enforcement, purge audit, PEO gate

---

## Frontend (deferred — starts only after backend is stable)

> All frontend work is consolidated here and does **not** begin until the backend phases (0–7) are stable (typecheck + lint + tests green, DB migration applied). Carried forward from the original interleaved plan. Route sheer/scoping foundation landed ahead of full backend stabilization to lock the architecture.

### Already built

- [x] App shell, theme, sidebar, login
- [x] File-upload preview (`faculty` page)
- [x] **Role-scoped routing foundation** — `proxy.ts` coarse auth gate; `(app)` layout (server `requireUser`); single adaptive `/dashboard` with per-role dashboards (registry in `role-dashboard.tsx`); form route groups keyed by stable codes; archives viewer gated to aqau/vpaa/dean/system_admin; `/faculty` redirects → `/forms/clo-raw-data`.
- [x] **API client layer** — `lib/api-client.ts` (browser), `server/api-client.ts` (Server Components + `actionApi` for Server Actions), `server/auth.ts` (guards).
- [x] **Role & nav registry** — `lib/roles.ts` + `config/navigation.ts` drive the sidebar, forms index, and route gating (config-driven; add role/route = add one entry).
- [x] **Sign-up + role request** — `/register` with role selection; new accounts default to `user` until a `system_admin` approves (`requestedRole` + `roleRequestStatus` on the user; `GET/POST /auth/role-requests*`; approval UI on the system-admin dashboard).
- [x] **Google-only account creation** — `/register` shows only the org-restricted Google provider (email/password sign-up disabled; login kept for existing accounts); role selection moved to a post-login `/onboarding` route (`POST /auth/role-request`); the `(app)` shell redirects role-less users to `/onboarding`.
- [x] **DEVELOPMENT auth bypass** — frontend-only dev mode: when `DEVELOPMENT=true`, `proxy.ts` + server auth guards short-circuit to a dev user (role set by `DEV_ROLE` in `server/api-client.ts`, currently `dean`) so every route is viewable without an account; route gates match prod only when `DEV_ENFORCE_ROLE_ACCESS` in `lib/dev-mode.ts` is `true` (default `false` = open navigation). Backend always requires a session. **Currently `DEVELOPMENT=false`** — the app runs with real login/role gates against seeded accounts (`bun run db:seed` in `apps/backend`, adds the missing `db:seed` script); flip back with `bunx dotenvx set DEVELOPMENT true -f ../../.env.local` (from `apps/frontend/`, against the root env file) + restart the dev server.
- [x] **6 role-specific dashboards** — faculty, program_chair, dean, aqau, vpaa, system_admin (chart panels). **Chart atoms wired to live endpoints:** rollup (`clo-attainment-summary` / `plo-attainment-summary` / `cohort-tracking`), CQI (`plo-gap-analysis` + `/plan/plos` targets, `cqi-action-plan`, `closing-the-loop`), PLAN (`assessment-budget`, `clo-plo-map`, `target-setting-matrix`), plus `formStatusCountsAtom` / `approvalFlowDataAtom` (`GET /forms`) and `uploadStatusesDataAtom` (`GET /ingest/history`). Rollup/CQI/PLAN payloads resolve the newest submission (`lib/store/latest-payload.ts`: list → `/:id`). **All `MOCK_*` datasets removed** — datasets with no backend route are seeded `[]` and render `ChartEmptyState` (each atom carries a `TODO(...)` naming the missing route). No rollup/CQI/plan submissions are seeded, so charts stay empty until real submissions exist. Stat cards on the 6 dashboards are still unwired.

### Shared infrastructure

- [x] UI primitives — `components/ui/` (button, input, select, dialog, badge, tooltip, skeleton, etc.)
- [x] Layout components — `app-shell`, `app-sidebar`, `site-header`, `nav-*`
- [x] Chart system — `evilcharts/` (ECharts wrappers) + `components/charts/` (attainment, CQI, governance, plan, ingest chart sets)
- [x] Data grid — `reui/data-grid/` (TanStack Table-based, virtual scrolling, column visibility, pagination)
- [x] Form frame — `reui/frame.tsx`, `reui/badge.tsx`, `reui/filters.tsx`
- [ ] `components/obe/` primitives — status badge, I-P-D selector, cohort selector, root-cause selector, Bloom's selector, rubric scale, Likert scale, loop-status badge, header/footer blocks, row-editor table (**not built as a package — screens inline these today**; shared pieces that do exist: `reui/frame|badge`, `ui/status`, `ui/form-select` + academic selects, `lib/constants/obe.ts`)
- [x] Canonical manual-form catalog — **Done (2026-11-29):** all 41 cross-reference forms have separate title-based layouts and edit routes; catalog forms without a bespoke computed screen use `/forms/manual/[code]`; filed records open inline on the owning form route with `?submission=<id>`; sidebar separates Forms, Tools, and Supporting Records. Existing aggregate survey codes remain readable while new instruments have separate codes. Bespoke filed/edit views hydrate module payloads and overlay descriptor-owned edits from `formData.__manual`; portfolio scoring defaults to the manual's 10-point scale and computes attainment/level.
- [x] Form rendering + hydration sync (2026-12-03): preparer roles render as alternatives not approval steps (`responsiblePartyLabel`); role-name fields (`dean`/`programChair`/`aqau`/`vpaa`) use filtered user dropdowns; carried `↪ Fxx` values seed once + role-name signatures refresh on load (`PUT` best-effort); legacy non-xref submissions render strict via `genericFiledLayout`; raw DB ids removed from form/PDF/evidence displays (only plumbing keys filtered); `seed-demo` seeds a returned CAR bound to a real class section + computation run; docs synced.

### Form screens — Phases 0–5 (13 forms, all fully built)

- [x] `clo_raw_data` (`/forms/clo-raw-data`) — upload panel + ETL polling + upload history table
- [x] `course_assessment_report` (`/forms/course-assessment-report`) — shared seven-part CAR layout editor with persisted Part 4 interventions/report date
- [x] `clo_attainment_summary` (`/forms/attainment/clo-attainment-summary`) — generate + display
- [x] `plo_attainment_summary` (`/forms/attainment/plo-attainment-summary`) — generate + display
- [x] `cohort_tracking` (`/forms/attainment/cohort-tracking`) — generate + annotation editor + grid
- [x] `plo_gap_analysis` (`/forms/cqi/plo-gap-analysis`) — gap rows + root-cause editor
- [x] `cqi_action_plan` (`/forms/cqi/cqi-action-plan`) — action plan table with tracking
- [x] `closing_the_loop` (`/forms/cqi/closing-the-loop`) — condition editor + identify section
- [x] `annual_program_report` (`/forms/cqi/annual-program-report`) — KPIs + attachments + narratives
- [x] `curriculum_map` (`/forms/plan/curriculum-map`) — matrix editor with I/P/D stage selects + CLO codes, plus the CLO-PLO connection panel (weight/stage per mapping)
- [x] `assessment_calendar` (`/forms/plan/assessment-calendar`) — calendar event table
- [x] `target_setting_matrix` (`/forms/plan/target-setting-matrix`) — PLO + CLO target tables
- [x] `assessment_budget` (`/forms/plan/assessment-budget`) — budget line-item table

### Form screens — Phase 6 (canonical routes/layouts complete; bespoke computed subset)

#### CHECK module (`/forms/check/`) — built, wired to `server/actions/check.ts` (`initCheckForm`/`getCheckForm`/`saveCheckForm` → `/api/v1/check/*`)

- [x] `mid_cycle_attainment` — 4 cohort blocks, per-CLO attainment table, at-risk watchlist
- [x] `peer_observation` — 7 criteria rows, each with own rating scale + evidence text
- [x] `exhibition_feedback` — dynamic guest rows, per-PLO 0-10 ratings, computed means
- [x] `clo_perception_survey` — Likert tabulation per CLO, divergence flag
- [x] `student_exit_survey` — PLO × cohort matrix, divergence flag
- [x] `portfolio_assessment` — rubric scoring per criterion, 3 assessor scores, consensus
- [x] `capstone_panel` — dynamic panelist rows, per-PLO 0-10 ratings, panel composition

> **Done:** all 7 show `SubmissionStatusCard` in edit mode; their `payload.id` _is_ the `FormSubmission` id (created by the CHECK `init`), and filed records render the inline approval workflow on the owning form route with `?submission=<id>`. Each screen locks Save outside `draft`/`returned`.

#### Periodic module (`/forms/periodic/`) — canonical routes/layouts complete; `resource_monitoring` remains a Supporting Records screen (backend `/api/v1/periodic` is live)

- [x] `resource_monitoring` — resource items + CQI implementation rows (Supporting Records)
- [x] `alumni_tracer` — canonical manual layout/route plus periodic backend for legacy computed records
- [x] `employer_satisfaction_survey` — canonical manual layout/route plus periodic backend for legacy computed records
- [x] `systemic_gap_report` — 3-cycle evidence, root cause, structural response
- [x] `capa_plan` — action rows (≤8), progress reviews, closure declaration
- [x] `institutional_review` — program reviews + CQI completion table
- [x] `portfolio_roadmap` — canonical manual layout/route plus periodic roadmap/rubric backend

> **Done (manual-named 4):** `resource_monitoring`, `systemic_gap_report`, `capa_plan`, and `institutional_review` now have screens under `/forms/periodic/`, wired through `lib/periodic-slugs.ts` + `server/actions/periodic.ts` (generic `initPeriodicForm`/`getPeriodicForm`/`savePeriodicForm`/`listPeriodicForm` → `/api/v1/periodic/*`), registered in `config/navigation.ts` and the per-role duty registry. `capa_plan` selects its referenced **approved** F26 report; `systemic_gap_report` carries the 3-consecutive-NOT-MET note and the F26/F27 submit gates stay server-side.

### Workflow UI (partially done)

- [x] Approval workflow — submit / review / approve / return buttons on form screens — **Done:** edit screens show `SubmissionStatusCard`; filed records render `FormWorkflow` inside `FormDocument` on the owning form route with `?submission=<id>`, including approval steps/comments and Submit / Approve / Return-with-comment / Archive. Chain + RBAC remain server-derived (`apps/backend/lib/forms/approval-routes.ts`).
- [x] Submission inbox — "My Submissions" + "Pending Approvals" pages — **Done:** `/submissions` + `/approvals` backed by `GET /forms?scope=mine|pending` (session-derived)
- [ ] Export / print — PDF / Excel / Word on form screens

### Archives

- [~] `archives/` cluster list (role-gated aqau/vpaa/dean/system_admin) — **route + role gate exist**, content still placeholder until the backend `archival-service` compiles clusters (Phase 7)
- [~] `archives/[clusterId]` read-only per-student snapshot + artifact drill-down — **route exists**, placeholder content

### Dashboard data wiring (partially done)

- [x] `formStatusCountsAtom` — wired to `GET /forms`
- [x] `uploadsHistoryDataAtom` — wired to `GET /ingest/history`
- [x] **Audit-log waterfall (read side)** — `AuditLog` was written across the backend but never read by a route (dashboard chart stayed mock). — **Done (2026-10-05):** `GET /audit/logs` (`apps/backend/src/v1/audit/`) with server-enforced scoping — `vpaa`/`system_admin` get every role's rows (`viewAllAuditLogs` in `FEATURE_ACCESS` + frontend mirror, drift-tested), all other roles get only their own and a foreign `?userId=` answers **403**; newest-first keyset paging (`limit`/`before`), actor joined from `user` (current role; `null` = deleted user, full view only), deliberately uncached. Frontend: `/audit-logs` page (nav entry, all roles) rendering a **role-hierarchy waterfall** — VPAA → system_admin → AQAU → Dean → Program Chair → Faculty cascade, each tier its own cohort-tracking-style `DataGrid` (client-side Filters: module/action/record/actor + sort + pagination, details dialog with the raw `details` JSON; `forms` record ids deep-link to the owning form route with `?submission=<id>`); non-privileged callers render only their own tier. `auditActivityDataAtom` now derives the dashboard per-module chart from the real fetch. Tests: `test/integration/audit.test.ts` (self scoping, 403 on foreign userId, full view + orphans, limit/cursor, bad cursor)
- [ ] Wire remaining ~17 atoms to real backend endpoints (attainment trends, cohort trends, PEO attainment, budget data, approval flows, etc.)
- [ ] Populate stat cards on all 6 role dashboards (currently empty `stats: []`) — browser-confirmed 2026-09-29: chart cards below render live numbers, the header row stays blank (`role-dashboard.tsx:87`)

---

## Service Readiness (underlying capabilities)

### python-server (pure-compute ETL/analytics)

- [x] Class-record `.xlsx` extraction (openpyxl, `etl_const` cell map)
- [x] Formula 1A direct CLO attainment + 4-tier levels + Rule-1 completeness
- [x] Analytics rollups (Formulas 2A/7A/7C, Rule 3)
- [ ] Real loader/delivery to backend (currently `DummyLoader`)
- [x] Real LLM integration (currently `IS_DEBUG_MODE` placeholder)
- [x] Indirect (30%) attainment pipeline (needs survey data)
- [ ] Persistent job queue (currently in-memory)

### backend (Elysia + Prisma) — **active focus**

- [x] Prisma schema (auth, academic, outcomes, assessment, forms, attainment, monitoring, reports, archive)
- [x] better-auth (email/password, sessions), `/auth/me`, OpenAPI
- [x] Role request workflow — `requestedRole`/`roleRequestStatus` on `user`; system_admin-only list/approve/deny endpoints
- [x] Phase 0 stabilization (tsconfig fix, scripts, test harness, validators, forms module, ingest client)
- [x] Feature routes (all forms) — canonical generic init/CRUD plus the bespoke Phases 1–6 module routes
  - [x] CAR routes (`/api/v1/car/*`) — submit-time assembly, per-section CAR resolution, editable-parts save (Phases 1–2)
  - [x] Check routes (`/api/v1/check/*`) — F08/F10/F11/F12/F17/F18/F19 (Phase 6)
  - [x] Periodic routes (`/api/v1/periodic/*`) — F09/F20/F21/F26/F27/F28/F02 (Phase 6)
- [x] Approval workflow on `FormSubmission`/`ApprovalStep` — lifecycle implemented in Phase 0; per-form routing/RBAC now server-derived from `lib/forms/approval-routes.ts` (41 manual form codes plus legacy records, preparer roles + ordered chains, submit/decide/archive guards, `system_admin` override)
- [ ] Archival pipeline — see Phase 7

### frontend (Next.js 16) — **foundation and canonical form catalog landed**

- [x] App shell, theme, sidebar, login
- [x] File-upload preview (`faculty` page)
- [x] API client layer + role-gated routing + adaptive role dashboards (foundation)
- [x] OBE form components + wired form screens — all 41 canonical forms have routed edit/filed views; remaining work is source-data hydration and specialized rollup fidelity in bespoke screens

---

## Out of scope / deferred decisions

- Remaining non-manual legacy tools/supporting instruments and archival/export work — confirm scope before expanding them; the 41 cross-reference forms already have canonical codes and layouts.
- `F##` manual IDs are provisional — use form **titles / stable snake_case codes** everywhere.
- `python-server` database/auth scaffolding (`app/database`, `app/models`) is unused — pending removal decision.
- **DB blocker (resolved):** Neon (`ep-delicate-water-azqj15d0-pooler...neon.tech`) is reachable; archival migration applied and DB integration tests run in the suite. Monitor for future outages.
- **Archival storage:** object-storage provider for `detailArtifactUrl` TBD (S3/MinIO/local in dev; `ARCHIVE_STORAGE_URL`).

---

## Backlog

### Data Pipeline & Integration

- [ ] **Class record as required input** — class record upload is a hard prerequisite for the downstream pipeline (ingest → ETL → CAR → PLO → CQI); enforce at form level
- [x] **Input → Output pipeline (class record → CQI)** — end-to-end integration: upload class record → compute CLO attainment → generate CAR → roll up to PLO → feed CQI gap analysis + action plan; verify no manual re-entry — **Done (2026-09-29):** exercised end to end against the live stack with seeded role sessions (upload → 150 `CloAttainment` → CAR → 5 `PloAttainment` → 2 `GapRow`s → full approval chain), no manual re-entry anywhere (see `testing_results.md` §9). Two blockers fixed on the way: the roll-up ignored DB `CloToPloMap` rows, and the AI generate action posted no request body. The final `cqi_action_plan` hop still depends on 9.9's action-taken flow, which is not built.
- [x] **CLO-to-PLO connection** — wire the attainment-side CLO→PLO mapping end-to-end (confirm `curriculum_map` linkage feeds correctly into rollup chain and CQI) — **Done (2026-09-29):** `PloSummaryService.loadCloPloMapping` now injects the program's `CloToPloMap` rows into the python payload (the ETL snapshot's `clo_plo_mapping` is permanently empty), with the same injection on the AI path (`ai/compute.ts` + `ai/service.ts`); the CQI gap analysis already read `CloToPloMap` directly. Verified live: 5 `PloAttainment` rows persisted, and dropping a mapping removes its PLO without a crash (`testing_results.md` 9.1/9.2)

### CLO/PLO Management

- [x] **Add CLOs and PLOs with connection** — CRUD operations for CLOs and PLOs (add, edit, delete) + ability to link/map them to each other; currently `curriculum_map` shows the matrix but there is no standalone CLO/PLO entity management — **Done:** added `CloToPloMapService` with list/create/update/delete endpoints (`/plan/clo-plo-map/*`), integrated CLO-PLO connection panel into curriculum map form with weight (0-1) and I-P-D stage per mapping

### Forms & Workflow

- [x] **Action-taken form for at-risk students** — client requirement: flag an at-risk student, submit an action-taken form, approve it, flag clears. — **Done:** `action_taken` form type (ACT, seq 35) in `APPROVAL_ROUTES` + `FORM_ACCESS` (preparers `faculty`/`program_chair`; chain was `[program_chair]`, extended to `[program_chair, dean, aqau, vpaa]` on 2026-10-05 — see the "Extend every approval chain" entry below), `GET /atrisk/flags` watchlist, `/atrisk/action/{init,GET,PUT}` + submit gate (non-empty selection + note), clear-on-final-approval effect in `lib/forms/approval-effects.ts` (deletes the selected students' flags **inside the decide transaction**, scoped to the form's section); page `/forms/cqi/action-taken` under CQI & Loop with nav entry + `server/actions/at-risk.ts`. Verified live 2026-09-30 (`testing_results.md` 9.9): 34 flags → submit/return unchanged → approval → 25 (audit `flagsCleared: 9`); `test/integration/atrisk.test.ts` covers section scoping, gate, return-doesn't-clear, wrong-form-doesn't-clear. Still mock by agreement: the dashboard donut `atRiskDataAtom`; CAR P4 keeps reading `isBelowThreshold`, so its count is unaffected by a clear
- [x] **Forms connection, steps, approve/disapprove for users** — wire per-form approval step routing with user-facing approve/return buttons; submission inbox ("My Submissions" + "Pending Approvals"); extend existing Workflow UI stubs — **Done:** server registry (`apps/backend/lib/forms/approval-routes.ts`) derives each form's approval chain from its stable code (client `steps` deprecated); submit/decide/archive/update are role- and ownership-gated with proper 401/403/404/409; `SubmissionStatusCard` on edit screens and inline `FormDocument` filed views; `/submissions` + `/approvals` inboxes with nav entries and links to the owning form route with `?submission=<id>`; seeded one demo user per role (`<role>@jmcfi.edu.ph`)
- [x] **Extend every approval chain up to the VPAA** — approval stopped at the program chair for 9 form codes (and at dean/AQAU for 14 more), so the top role never reviewed anything; the VPAA should be the last reviewer, the AI-report generator, and the archivist — never a preparer. — **Done (2026-10-05):** new `ascendToVpaa(entry)` helper in `apps/backend/lib/forms/approval-routes.ts` keeps each form's manual entry rung and fills every rung above it, so **all 29 chains end at `vpaa`** (chair-entry forms now walk `program_chair → dean → aqau → vpaa`); `vpaa` removed from the `capa_plan` and `institutional_review` preparers and from `DEFAULT_APPROVAL_ROUTE`. Frontend `FORM_ACCESS` mirror updated in the same change (drift test green); new rule tests in `test/unit/approval-routes.test.ts` ("ends every chain at the VPAA (contiguous ladder from its entry role)", "never lets the VPAA prepare a submission"); integration walks extended in `forms.test.ts` (4-step RBAC walk to archive), `ingest.test.ts` (fresh-draft path needs all 4 approvals), `atrisk.test.ts` (flags survive chair/dean/aqau, clear on the VPAA step, `flagsCleared` on the last audit entry only) and `cqi.test.ts` (APAR = dean → aqau → vpaa); docs synced (`apps/backend/SYSTEM-DESIGN.md`, `AGENTS.md`, `system-docs/Synchronization_of_documents_and_system.md`, `FORMS_WORKFLOW_AND_VPAA_LIFECYCLE.md`, `testing_results.md` 9.6/9.9). Full suite 201 pass / 0 fail. Live browser re-walk still pending (`testing_results.md`).
- [x] **Align filed manuals and approval depth to the 41-form cross-reference** — **Done (2026-11-29):** strict filed rendering removes non-manual panels/raw extras, uses reference sections/tables/signatures/checkboxes/dates/blank rows, and keeps a compact status/approval header. All 41 titles, metadata, section headings, table headers, and signature labels are parity-tested. Digital chains now stop at the manual's stated depth; AQAU/copy access is filing-only, while offline committee/PAC/panel/President sign-offs remain in the form body.

### Bug / Investigation

- [ ] **Phantom GET calls on server** — investigate and fix unidentified/phantom GET requests hitting the backend; root-cause whether these are client-side misfires, stale polling, or external probes
- [x] **Workflow status on Phase 6 screens (superseded)** — the original CHECK-screen bar task is complete: edit screens now use `SubmissionStatusCard`; filed records use the inline `FormDocument` workflow on the owning form route with `?submission=<id>`. The CHECK `init` still creates the real `FormSubmission` id, Save stays locked outside `draft`/`returned`, and redundant footer status badges remain removed.
- [ ] **Live approval-depth verification** — unit parity now follows the 41-form cross-reference, but browser/API walks still need to confirm each shortened chain, filing-only AQAU access, and offline signature rendering
- [ ] **Feature-plugin draft save ownership** — decide whether shared-draft editing stays allowed or plugin save endpoints (`assertCanEdit`) become strictly owner-only like `PUT /forms/:id`

## Post-Defense — Website Frontend & Backend Checklist (`system-docs/post_defense_website_frontend_backend_checklist.md`)

- [x] **§1 two-way F01 class-record template** — `GET /api/v1/sections/:id/class-record-template` (unit-scoped, `assertCanCaptureClassRecords`) → python `POST /etl/generate-template` streams `.xlsx`; "Download Class Record (.xlsx)" in `class-record-upload.tsx`. `Clo.bloomsLevel` + `Clo.targetAttainmentPct` added.
- [x] **§1 F01 variance + PLO validation** — compare uploaded `setup_clos`/`clo_plo_mapping` vs Prisma F01; `InvalidPloCodeError` (400, lists valid program PLOs); soft `f01Variances`; auto-upsert `CloToPloMap` from `loaded.clo_plo_mapping`.
- [x] **§1 enriched preview** — `detected_course_title` + `detected_instructor_name`; non-blocking `identity_warnings` → amber banner.
- [x] **§1 `clo_attainment_rate_pct` + scoped rollups** — `cloAttainmentRatePct`; `by_course`/`by_instructor`; `POST /rollup/analytics-summary`; 3-control Report Scope Filter Bar → `POST /analytics/summary` + `POST /analytics/cqi-narrative`.
- [x] **§2 UI polish** — shared `humanizeStatus`; humanized pills; collapsed **Audit & Computation Traceability**; co-located `Proposed, pending faculty review`; soft rounded portal styling.
- [x] **§2 mini-reports** — 1–2 page `@react-pdf/renderer` Faculty Course Attainment + Program Chair Program Attainment; triggers in `clo-summary-form`/`plo-summary-form`/`export-pdf-menu`.
- [x] **§3 BSIT synthetic seeding** — F01 `Clo`+`CloToPloMap`+Bloom's+targets on `IT 101`/`IT 202`/shared `IT 102`; synthetic `Prof. Juan Dela Cruz`/`Prof. Alan Turing` bound; chair/dean/AQAU/VPAA scoped CITE/BSIT. 100% synthetic.
- [x] **§0 unblock** — resolved 3 merge-conflict blocks in `class-record-upload.tsx`.
- [ ] **§4 QA** — run §4.2 Test Cases 1–5 end-to-end.
