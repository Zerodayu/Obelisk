import { cached } from "@lib/cache";
import { RoleAccessForbiddenError } from "@lib/role-access";
import {
	assertClassSectionInScope,
	assertProgramInScope,
	assertSubmissionInScope,
	scopeCaller,
	unitScopeOf,
} from "@lib/unit-scope";
import { authPlugin } from "@v1/auth/controller";
import { Elysia } from "elysia";

import {
	CloAttainmentQuerySchema,
	CloSummaryParamsSchema,
	CohortAnnotationsSchema,
	CohortParamsSchema,
	CohortStudentsQuerySchema,
	PloSummaryParamsSchema,
	AnalyticsSummaryParamsSchema,
	RollupListQuerySchema,
	ScoreBandsQuerySchema,
} from "./model";
import {
	cloSummaryService,
	cohortTrackingService,
	listCloAttainment,
	listRollupSubmissions,
	listPeoAttainment,
	listScoreBands,
	ploSummaryService,
	RollupInvalidEditError,
	RollupSourceNotFoundError,
	RollupSubmissionNotFoundError,
} from "./service";

export const rollupPlugin = new Elysia({
	prefix: "/rollup",
	name: "rollup",
	tags: ["Roll-up"],
})
	.use(authPlugin)
	.get(
		"/peo-attainment",
		cached(300, async ({ user }) => listPeoAttainment(unitScopeOf(user))),
		{
			auth: true,
			detail: {
				summary: "Newest PEO attainment per PEO",
				description:
					"Unit-scoped. PeoAttainment carries no target field (unlike Plo.targetAttainmentPct), so this reports attainment only — inventing a target by borrowing the PLO's would be re-deriving an institutional rule the manual does not set. Newest term per PEO, since PEOs are captured biennially.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "PEO code -> description + attained Pct" },
					401: { description: "Unauthorized" },
				},
			},
		},
	)
	.get(
		"/score-bands",
		cached(300, async ({ user, query }) =>
			listScoreBands(unitScopeOf(user), query.classSectionId),
		),
		{
			auth: true,
			query: ScoreBandsQuerySchema,
			detail: {
				summary: "Students distributed across the 4-tier rubric bands",
				description:
					"Unit-scoped, or section-scoped with `classSectionId`. Each student is counted once, in the band of their lowest composite CLO score (the same any-CLO-below-the-floor rule the at-risk flag uses). All four bands are always returned, zeros included, so the chart axis is stable.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Band -> student count" },
					401: { description: "Unauthorized" },
				},
			},
		},
	)
	.get(
		"/clo-attainment",
		async ({ query, user }) =>
			listCloAttainment(unitScopeOf(user), query.classSectionId),
		{
			auth: true,
			query: CloAttainmentQuerySchema,
			detail: {
				summary: "Live per-CLO attainment for a class section",
				description:
					"Unit-scoped. Reads the section's newest computation run directly — no generated summary submission required. Defaults to the unit's newest captured section. Uncached so an upload is reflected on the next dashboard refresh.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Per-CLO rows + section summary" },
					401: { description: "Unauthorized" },
					403: { description: "Section outside the caller's unit" },
				},
			},
		},
	)
	.post(
		"/clo-attainment-summary/generate",
		async ({ body, user }) => {
			const draft = await cloSummaryService.ensureDraft(
				body.classSectionId,
				user.id,
				body.computationRunId,
			);
			const payload = await cloSummaryService.generate(
				body.classSectionId,
				body.computationRunId,
				user.id,
			);
			return { draft, payload };
		},
		{
			auth: true,
			body: CloSummaryParamsSchema,
			detail: {
				summary: "Generate the per-section CLO attainment summary",
				description:
					"Assembles the full-term CLO attainment summary (F14) for a class section from its stored attainment and snapshots it into the section's CLO-summary submission.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "CLO summary draft id + assembled payload" },
					401: { description: "Unauthorized" },
					404: {
						description:
							"No class section or computation run found (upload a class record first)",
					},
				},
			},
		},
	)
	.get(
		"/clo-attainment-summary",
		cached(60, async ({ query, user }) =>
			listRollupSubmissions("clo_attainment_summary", {
				classSectionId: query.classSectionId,
				programId: query.programId,
				termId: query.termId,
				unit: unitScopeOf(user),
			}),
		),
		{
			auth: true,
			query: RollupListQuerySchema,
			detail: {
				summary: "List CLO attainment summary submissions",
				description:
					"Optionally filtered by class section; newest first, without the assembled payload.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "List of CLO summary submissions" },
					401: { description: "Unauthorized" },
				},
			},
		},
	)
	.get(
		"/clo-attainment-summary/:id",
		cached(300, async ({ params, user, set }) => {
			// NOTE: unit gate — a submission id from another program/department
			// is refused (403) before the payload is read or cached.
			await assertSubmissionInScope(unitScopeOf(user), params.id);
			try {
				return await cloSummaryService.generateFromSubmission(params.id);
			} catch (error) {
				if (
					error instanceof RollupSubmissionNotFoundError ||
					error instanceof RollupSourceNotFoundError
				) {
					set.status = 404;
					return { error: error.message };
				}
				throw error;
			}
		}),
		{
			auth: true,
			detail: {
				summary: "Get an assembled CLO attainment summary by submission id",
				description:
					"Re-derives the CLO summary from stored attainment and returns the assembled payload.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Assembled CLO summary payload" },
					401: { description: "Unauthorized" },
					404: { description: "Submission or source data not found" },
				},
			},
		},
	)
	.post(
		"/analytics-summary",
		async ({ body, user }) => {
			// NOTE: unit scope — caller can only roll up its own program.
			await assertProgramInScope(unitScopeOf(user), body.programId);
			// NOTE: faculty term exports are always their own sections.
			let instructorId = body.instructorId?.trim() || undefined;
			const caller = scopeCaller(user);
			if (caller.role === "faculty") {
				if (instructorId && instructorId !== caller.id) {
					throw new RoleAccessForbiddenError(
						"Faculty may only export rollups for their own sections.",
					);
				}
				instructorId = caller.id || undefined;
			}
			return ploSummaryService.scopedSummary(body.programId, body.termId, {
				program_code: body.program_code,
				course_code: body.course_code,
				instructor_name: body.instructor_name,
				instructorId,
			});
		},
		{
			auth: true,
			body: AnalyticsSummaryParamsSchema,
			detail: {
				summary:
					"Scoped analytics rollups (Python POST /analytics/summary passthrough)",
				description:
					"Rebuilds the submissions payload and forwards Program/Subject/Instructor scope filters; returns clo_attainment_rate_pct, by_course, by_instructor.",
			},
		},
	)
	.post(
		"/plo-attainment-summary/generate",
		async ({ body, user }) => {
			const draft = await ploSummaryService.ensureDraft(
				body.programId,
				body.termId,
				user.id,
			);
			const payload = await ploSummaryService.generate(
				body.programId,
				body.termId,
				user.id,
				{
					program_code: body.program_code,
					course_code: body.course_code,
					instructor_name: body.instructor_name,
				},
			);
			return { draft, payload };
		},
		{
			auth: true,
			body: PloSummaryParamsSchema,
			detail: {
				summary: "Generate the program+term PLO attainment summary",
				description:
					"Feeds the program's section ETL snapshots to python-server /analytics/summary (Formula 7A/7C), then persists the PLO roll-ups into PloAttainment under a fresh ComputationRun.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "PLO summary draft id + assembled payload" },
					401: { description: "Unauthorized" },
					404: {
						description:
							"Program/term not found, or no persisted class records to feed",
					},
				},
			},
		},
	)
	.get(
		"/plo-attainment-summary",
		cached(60, async ({ query, user }) =>
			listRollupSubmissions("plo_attainment_summary", {
				classSectionId: query.classSectionId,
				programId: query.programId,
				termId: query.termId,
				unit: unitScopeOf(user),
			}),
		),
		{
			auth: true,
			query: RollupListQuerySchema,
			detail: {
				summary: "List PLO attainment summary submissions",
				description: "Optionally filtered by program; newest first.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "List of PLO summary submissions" },
					401: { description: "Unauthorized" },
				},
			},
		},
	)
	.get(
		"/plo-attainment-summary/:id",
		cached(300, async ({ params, user, set }) => {
			// NOTE: unit gate — a submission id from another program/department
			// is refused (403) before the payload is read or cached.
			await assertSubmissionInScope(unitScopeOf(user), params.id);
			try {
				return await ploSummaryService.generateFromSubmission(params.id);
			} catch (error) {
				if (
					error instanceof RollupSubmissionNotFoundError ||
					error instanceof RollupSourceNotFoundError
				) {
					set.status = 404;
					return { error: error.message };
				}
				throw error;
			}
		}),
		{
			auth: true,
			detail: {
				summary: "Get an assembled PLO attainment summary by submission id",
				description:
					"Re-runs the PLO roll-up for the submission's program+term and returns the assembled payload.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Assembled PLO summary payload" },
					401: { description: "Unauthorized" },
					404: { description: "Submission or source data not found" },
				},
			},
		},
	)
	.post(
		"/cohort-tracking/generate",
		async ({ body, user }) => {
			const draft = await cohortTrackingService.ensureDraft(
				body.programId,
				user.id,
				body.termId,
			);
			const payload = await cohortTrackingService.generate(
				body.programId,
				body.termId,
				user.id,
			);
			return { draft, payload };
		},
		{
			auth: true,
			body: CohortParamsSchema,
			detail: {
				summary: "Generate the cohort CLO/PLO attainment tracking sheet",
				description:
					"Snapshots the longitudinal per-year-level CLO grid (F16) into the program's cohort-tracking submission and audits the write (Permanent retention).",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Cohort tracking draft id + assembled payload" },
					401: { description: "Unauthorized" },
					404: { description: "Program or stored attainment not found" },
				},
			},
		},
	)
	.get(
		"/cohort-tracking",
		cached(60, async ({ query, user }) =>
			listRollupSubmissions("cohort_tracking", {
				classSectionId: query.classSectionId,
				programId: query.programId,
				termId: query.termId,
				unit: unitScopeOf(user),
			}),
		),
		{
			auth: true,
			query: RollupListQuerySchema,
			detail: {
				summary: "List cohort tracking submissions",
				description: "Optionally filtered by program; newest first.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "List of cohort tracking submissions" },
					401: { description: "Unauthorized" },
				},
			},
		},
	)
	.get(
		"/cohort-tracking/students",
		cached(60, async ({ query, user, set }) => {
			await assertProgramInScope(unitScopeOf(user), query.programId);
			// NOTE: a scoped class must also sit inside the caller's unit — the program assert alone would let a mismatched section probe other units' rows.
			if (query.classSectionId) {
				await assertClassSectionInScope(
					unitScopeOf(user),
					query.classSectionId,
				);
			}
			try {
				return await cohortTrackingService.listStudents(
					query.programId,
					query.termId,
					query.classSectionId,
				);
			} catch (error) {
				if (error instanceof RollupSourceNotFoundError) {
					set.status = 404;
					return { error: error.message };
				}
				throw error;
			}
		}),
		{
			auth: true,
			query: CohortStudentsQuerySchema,
			detail: {
				summary: "List per-student CLO/PLO attainment for a program",
				description:
					"One row per student in the program's latest (or given) term: mean CLO composite per code and PLO scores derived through the CLO→PLO map.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Per-student cohort rows" },
					401: { description: "Unauthorized" },
					403: { description: "Program outside the caller's unit" },
					404: { description: "Program or stored attainment not found" },
				},
			},
		},
	)
	.get(
		"/cohort-tracking/:id",
		cached(300, async ({ params, user, set }) => {
			// NOTE: unit gate — a submission id from another program/department
			// is refused (403) before the payload is read or cached.
			await assertSubmissionInScope(unitScopeOf(user), params.id);
			try {
				return await cohortTrackingService.generateFromSubmission(params.id);
			} catch (error) {
				if (
					error instanceof RollupSubmissionNotFoundError ||
					error instanceof RollupSourceNotFoundError
				) {
					set.status = 404;
					return { error: error.message };
				}
				throw error;
			}
		}),
		{
			auth: true,
			detail: {
				summary: "Get an assembled cohort tracking sheet by submission id",
				description:
					"Re-derives the longitudinal cohort grid and returns the assembled payload.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Assembled cohort payload" },
					401: { description: "Unauthorized" },
					404: { description: "Submission or source data not found" },
				},
			},
		},
	)
	.put(
		"/cohort-tracking/:id",
		async ({ params, body, user, set }) => {
			await assertSubmissionInScope(unitScopeOf(user), params.id);
			try {
				return await cohortTrackingService.save(params.id, user.id, body);
			} catch (error) {
				if (error instanceof RollupSubmissionNotFoundError) {
					set.status = 404;
					return { error: error.message };
				}
				if (error instanceof RollupInvalidEditError) {
					set.status = 409;
					return { error: error.message };
				}
				throw error;
			}
		},
		{
			auth: true,
			body: CohortAnnotationsSchema,
			detail: {
				summary: "Save CQI follow-up annotations on the tracking sheet",
				description:
					"Writes per-cohort annotations into the sheet's formData and audits the mutation (Permanent retention). Only allowed while draft or returned.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Saved annotations" },
					401: { description: "Unauthorized" },
					404: { description: "Submission not found" },
					409: { description: "Submission is not editable" },
				},
			},
		},
	);
