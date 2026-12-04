# FR evidence

**Commit:** `9a5f144b8f3d6844980f9f32f8a291b1078e3d68`

## FR-03 — WIN-OBE Form Automation

**Current source:**

- `apps/backend/lib/forms/manual-catalog.ts` — `MANUAL_FORMS`.
- `apps/backend/src/v1/car/` — CAR generated from stored attainment.
- `apps/backend/src/v1/rollup/service.ts` — PLO summary from `CloAttainment` + `CloToPloMap`.
- `apps/backend/src/v1/cqi/service.ts` — `PloGapAnalysisService`, `ClosingTheLoopService`.
- `apps/backend/test/integration/car.test.ts`, `apps/backend/test/integration/rollup.test.ts`, `apps/backend/test/integration/cqi.test.ts`.

**Recorded evidence:**

- `system-docs/obelisk-pending-tests.md` `IT-003`, `IT-004`, `TC-03`, `TC-05`, `TC-06`, `TC-10`.
- `system-docs/evidence/20261012T013819Z-pre-uat/IT-003.txt`.
- `system-docs/evidence/20261012T013819Z-pre-uat/IT-004.txt`.

**Stable codes:**

- CAR `course_assessment_report`
- PLO summary `plo_attainment_summary`
- Gap analysis `plo_gap_analysis`
- Closing-the-Loop `closing_the_loop`

**Form-count wording for manuscript:** `All 37 in-scope WIN-OBE forms are implemented.` Do not use current repo’s 41-form catalog wording in this manuscript.

## FR-04 — Hierarchical Approval Workflow

**Current source:**

- `apps/backend/lib/forms/state-machine.ts` — `APPROVAL_CHAIN`.
- `apps/backend/lib/forms/approval-routes.ts` — per-form `APPROVAL_ROUTES`, `chainStepsFor`, `assertCanSubmit`, `assertCanDecide`, `assertNotSelfApproval`, `assertCanArchive`.
- `apps/backend/src/v1/forms/service.ts` — submit/decide transactions.
- `apps/backend/src/v1/forms/controller.ts` — error mapping.
- `apps/backend/test/unit/approval-routes.test.ts`.

**Recorded evidence:**

- `IT-008`, `IT-010`, `ST-F-004`, `ST-F-008`, `TC-07`.
- `system-docs/evidence/20261012T013819Z-pre-uat/IT-008.txt`.
- `system-docs/evidence/20261012T013819Z-pre-uat/IT-010.txt`.

**Verified rules:**

- `APPROVAL_CHAIN = program_chair → dean → aqau → vpaa`.
- Faculty never approves.
- Per-form chains may stop earlier.
- Approval-free Setup/Record forms exist.
- `system_admin` can override.
- Wrong role → **403**.
- Out-of-turn/no pending step → **409**.
- `chainStepsFor` removes submitter’s own rung.
- `assertNotSelfApproval` blocks owner self-approval.

**Do not claim:** Program Chairs can both prepare and approve F10/F11/F12/F17.

## FR-06 — Comprehensive Analytics and Report Generation

**Current source:**

- `apps/backend/src/v1/rollup/service.ts`.
- `apps/backend/src/v1/rollup/compute.ts`.
- `apps/backend/src/v1/cqi/service.ts`.
- `apps/backend/test/unit/rollup.compute.test.ts`.

**Verified rules:**

- `clo_attainment_summary`, `plo_attainment_summary`, `cohort_tracking`, `plo_gap_analysis` use stored data.
- `buildCohortLines` compares last two terms per cohort.
- `CohortTrackingService.generate` reads all terms unless `termId` filters to one term.
- Synthetic multi-term data can produce `UP`; no code gate on S.Y. 2027–2028.

**Recorded evidence:** `ST-F-006`, `TC-05`, `TC-06`, `TC-11`, `ST-F-016`, `apps/backend/test/unit/rollup.compute.test.ts`.

## FR-08 — Document Export and Archival

**Current source:**

- `apps/frontend/components/dashboard/export-pdf-menu.tsx`.
- `apps/frontend/components/pdf/submission-pdf.tsx`.
- `apps/frontend/components/pdf/cqi-form-pdf.tsx`.
- `apps/frontend/components/submissions/cqi-export-button.tsx`.
- `apps/frontend/components/pdf/cqi-institutional-pdf.tsx`.
- `apps/frontend/components/reports/cqi-institutional-report.tsx`.
- `apps/frontend/package.json` — `@react-pdf/renderer`.
- `apps/backend/prisma/schema/09-reports.prisma`.
- `apps/backend/src/v1/reports/service.ts`.

**Verified rules:**

- PDF generated client-side.
- Saved form submissions export PDF.
- CQI forms/institutional CQI report export PDF.
- `ReportExport` supports pdf/excel/word schema.
- Current code generates PDF only.
- No `prisma.reportExport.create(...)`.
- No persisted `fileUrl`.
- No exported-file archive.
- No PDF/ReportExport audit-log entry.
- `GET /api/v1/reports/exports` only reads `ReportExport` counts.

**Recorded evidence:** `IT-011`, `ST-F-007`; supersede stale historical no-PDF entries with current source evidence.

## FR-09 — Comprehensive Activity Logging

**Current source:**

- `apps/backend/prisma/schema/08-monitoring.prisma` — `AuditLog`, `ApprovalStep`.
- `apps/backend/src/v1/forms/service.ts` — `audit()`, submit/decide logging.
- `apps/backend/src/v1/audit/service.ts`.
- `apps/backend/src/v1/audit/controller.ts`.
- `apps/backend/test/integration/audit.test.ts`.

**`AuditLog` fields:** `userId`, `action`, `moduleAffected`, `targetRecordId`, `details`, `createdAt`.

**`ApprovalStep` fields:** `approverRole`, `approverUserId`, `decision`, `comment`, `decidedAt`.

**Logged form actions include:** `form_submission.submitted`, `form_submission.approved`, `form_submission.returned`, `form_submission.updated`, `form_submission.archived`.

**Caveats:**

- Actor role is not snapshotted at action time; API uses current user role.
- Deleted user → `actor: null`.
- No DB append-only/immutability.
- Not every data modification logged.
- PDF/report exports not audit-logged.

**Recorded evidence:** `ST-F-008`, `ST-NF-005`, `system-docs/evidence/20261012T013819Z-pre-uat/ST-NF-005.txt`.
