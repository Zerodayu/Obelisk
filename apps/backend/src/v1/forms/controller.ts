import { cached } from "@lib/cache";
import {
	ApprovalForbiddenError,
	NotOwnerError,
} from "@lib/forms/approval-routes";
import { formMetaFor } from "@lib/forms/form-meta";
import { InvalidTransitionError } from "@lib/forms/state-machine";
import { SubmitGateError } from "@lib/forms/submit-gates";
import { UnitScopeError } from "@lib/unit-scope";
import { authPlugin } from "@v1/auth/controller";
import { Elysia, t } from "elysia";

import {
	CreateFormSubmissionSchema,
	InitFormSubmissionSchema,
	SubmitFormSchema,
	UpdateFormSubmissionSchema,
} from "./model";
import {
	FormTypeNotFoundError,
	NoPendingApprovalError,
	SubmissionForbiddenError,
	SubmissionNotFoundError,
	scopeWhere,
	submissionService,
} from "./service";
import {
	pullUpstreamIntoSubmission,
	UpstreamPullForbiddenError,
	UpstreamPullNotEditableError,
	UpstreamPullNotFoundError,
} from "./upstream-pull";

const APPROVER_ROLE_ENUM = {
	program_chair: "program_chair",
	dean: "dean",
	aqau: "aqau",
	vpaa: "vpaa",
} as const;

/** The authenticated caller's role (better-auth additional field). */
function callerRole(user: unknown): string {
	return (user as { role?: string } | undefined)?.role ?? "user";
}

/** Map the service layer's typed errors onto HTTP statuses. */
function mapFormsError(
	error: unknown,
	set: { status?: string | number },
): unknown {
	if (
		error instanceof SubmissionNotFoundError ||
		error instanceof FormTypeNotFoundError ||
		error instanceof UpstreamPullNotFoundError
	) {
		set.status = 404;
		return { error: error.message };
	}
	if (
		error instanceof ApprovalForbiddenError ||
		error instanceof NotOwnerError ||
		error instanceof SubmissionForbiddenError ||
		error instanceof UpstreamPullForbiddenError ||
		// Wrong unit — the row belongs to another program/department.
		error instanceof UnitScopeError
	) {
		set.status = 403;
		return { error: error.message };
	}
	if (
		error instanceof InvalidTransitionError ||
		error instanceof NoPendingApprovalError ||
		error instanceof SubmitGateError ||
		error instanceof UpstreamPullNotEditableError
	) {
		set.status = 409;
		return { error: error.message };
	}
	throw error;
}

export const formsPlugin = new Elysia({
	prefix: "/forms",
	name: "forms",
	tags: ["Forms"],
})
	.use(authPlugin)
	.get(
		// NOTE: registered before `/:id` so the literal path wins over the
		// parameter route ("types" is not a submission id).
		"/types",
		cached(300, async () => submissionService.listTypes()),
		{
			auth: true,
			detail: {
				summary: "List the form-type catalog",
				description:
					"Every registered form (code, name, PDCA stage, manual sequence number) ordered by sequence. Reference data — not scoped to the caller's unit, since every role needs to know which forms exist.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "List of form types" },
					401: { description: "Unauthorized" },
				},
			},
		},
	)
	.get(
		"/",
		async ({ query, user }) => {
			const rows = await submissionService.list({
				...(query.formTypeId ? { formTypeId: query.formTypeId } : {}),
				...(query.classSectionId
					? { classSectionId: query.classSectionId }
					: {}),
				...(query.status ? { status: query.status } : {}),
				// Session-derived scoping — the caller cannot spoof whose inbox
				// or approval queue they are listing. `scopeWhere` additionally
				// narrows every scope to the caller's unit (program/department).
				...scopeWhere(query.scope, user),
			});
			// NOTE: audit-trail dates in one query, not one per row.
			const submittedAt = await submissionService.submittedAtFor(
				rows.map((row) => row.id),
			);
			return rows.map((row) => ({
				...row,
				submittedAt: submittedAt.get(row.id) ?? null,
			}));
		},
		{
			auth: true,
			query: t.Object({
				formTypeId: t.Optional(t.String()),
				classSectionId: t.Optional(t.String()),
				status: t.Optional(
					t.Union([
						t.Literal("draft"),
						t.Literal("submitted"),
						t.Literal("returned"),
						t.Literal("approved"),
						t.Literal("archived"),
					]),
				),
				scope: t.Optional(
					t.Union(
						[
							t.Literal("mine"),
							t.Literal("visible"),
							t.Literal("pending"),
							t.Literal("all"),
						],
						{
							description:
								"mine (or omitted) = caller's own submissions; visible = own plus every form whose approval chain contains the caller's role (the data of the roles at/below theirs that must reach their step — institution-wide for vpaa/system_admin); pending = submitted records awaiting the caller's role (all pending for system_admin); all = institution-wide list (vpaa/system_admin only, others match nothing)",
						},
					),
				),
			}),
			detail: {
				summary: "List form submissions",
				description:
					"Filtered by formTypeId/classSectionId/status on top of a session-derived scope: omitted/`mine` = the caller's own submissions, `visible` = chain-entitled read (own + forms whose chain contains their role), `pending` = awaiting the caller's role, `all` = institution-wide (archive roles only). Every row carries `submittedAt` from the audit trail (null while a draft).",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "List of form submissions" },
					401: { description: "Unauthorized" },
				},
			},
		},
	)
	.post(
		"/",
		async ({ body, user }) => submissionService.create(body, user.id),
		{
			auth: true,
			body: CreateFormSubmissionSchema,
			detail: {
				summary: "Create a form submission draft",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					201: { description: "Created form submission" },
					401: { description: "Unauthorized" },
				},
			},
		},
	)
	.post(
		"/init",
		async ({ body, user, set }) => {
			try {
				return await submissionService.init(body, user.id);
			} catch (error) {
				return mapFormsError(error, set);
			}
		},
		{
			auth: true,
			body: InitFormSubmissionSchema,
			detail: {
				summary: "Start a manual form draft by stable code",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					201: { description: "Created form submission" },
					401: { description: "Unauthorized" },
					403: { description: "Role may not prepare this form" },
					404: { description: "Unknown form code" },
				},
			},
		},
	)
	.get(
		"/:id",
		async ({ params, user, set }) => {
			// Uncached: the stepper must reflect the latest decision right after
			// an approve/return.
			try {
				const submission = await submissionService.getForViewer(
					params.id,
					user,
				);
				// Response-only composition — keeps `getForViewer`'s Prisma
				// return type (and `evidence()`, which shares it) untouched.
				// `submittedAt: null` means the chain has never run (draft).
				const submittedAt = await submissionService.submittedAt(submission.id);
				return {
					...submission,
					submittedAt,
					formMeta: formMetaFor(submission.formType.code),
				};
			} catch (error) {
				return mapFormsError(error, set);
			}
		},
		{
			auth: true,
			detail: {
				summary: "Get a form submission by id",
				description:
					"Includes the ordered approval steps (each with its approver's id/name/role), the form type (code/name/pdcaStage), the submitter, the `submittedAt` timestamp from the audit trail (null while still a draft), and the standard-header `formMeta` (retention class, responsible-party roles, manual deadline when the form states one — `lib/forms/form-meta.ts`). Visible to the owner, system_admin, and any role in the form's registered approval chain.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Form submission" },
					401: { description: "Unauthorized" },
					403: { description: "Caller may not view this submission" },
					404: { description: "Not found" },
				},
			},
		},
	)
	.get(
		"/:id/evidence",
		async ({ params, user, set }) => {
			try {
				return await submissionService.evidence(params.id, user);
			} catch (error) {
				return mapFormsError(error, set);
			}
		},
		{
			auth: true,
			detail: {
				summary: "Submission evidence for the approval screen",
				description:
					"The stored formData plus the bound class section, its capture summary (attainment rows, distinct students, below-threshold rows, at-risk students, latest computation run), and the form's pedagogical justification (Bloom's Taxonomy, I-P-D stage, assessment evidence as read-only text). Same visibility rule as GET /forms/:id; counts only, never raw scores.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Submission evidence" },
					401: { description: "Unauthorized" },
					403: { description: "Caller may not view this submission" },
					404: { description: "Not found" },
				},
			},
		},
	)
	.put(
		"/:id",
		async ({ params, body, user, set }) => {
			try {
				return await submissionService.update(
					params.id,
					user.id,
					callerRole(user),
					body,
				);
			} catch (error) {
				return mapFormsError(error, set);
			}
		},
		{
			auth: true,
			body: UpdateFormSubmissionSchema,
			detail: {
				summary: "Update a draft/returned form submission",
				description: "Owner (or system_admin) only.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Updated form submission" },
					401: { description: "Unauthorized" },
					403: { description: "Caller is not the submission owner" },
					404: { description: "Not found" },
					409: { description: "Submission is not editable" },
				},
			},
		},
	)
	.post(
		"/:id/pull-upstream",
		async ({ params, user, set }) => {
			try {
				return await pullUpstreamIntoSubmission(params.id, {
					id: user.id,
					role: callerRole(user),
					departmentId:
						(user as { departmentId?: string | null } | undefined)
							?.departmentId ?? null,
				});
			} catch (error) {
				return mapFormsError(error, set);
			}
		},
		{
			auth: true,
			detail: {
				summary: "Pull and consolidate upstream submissions into a form draft",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Consolidated upstream data merged into draft" },
					401: { description: "Unauthorized" },
					403: { description: "Forbidden" },
					404: { description: "Not found" },
					409: { description: "Submission not editable" },
				},
			},
		},
	)
	.post(
		"/:id/submit",
		async ({ params, user, set }) => {
			try {
				// Body steps ignored — the chain comes from the form's registered
				// route (lib/forms/approval-routes.ts).
				return await submissionService.submit(
					params.id,
					user.id,
					callerRole(user),
				);
			} catch (error) {
				return mapFormsError(error, set);
			}
		},
		{
			auth: true,
			body: SubmitFormSchema,
			detail: {
				summary: "Submit a form for approval",
				description:
					"Derives the ordered ApprovalStep chain from the form's registered approval route (owner + preparer-role required) and moves the submission to submitted.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Submitted form with approval chain" },
					401: { description: "Unauthorized" },
					403: { description: "Not the owner or not a preparer role" },
					404: { description: "Not found" },
					409: { description: "Invalid transition or submit gate blocked" },
				},
			},
		},
	)
	.post(
		"/:id/approve/:role",
		async ({ params, body, user, set }) => {
			try {
				return await submissionService.decide(
					params.id,
					params.role,
					user.id,
					callerRole(user),
					{ decision: "approved", comment: body.comment },
				);
			} catch (error) {
				return mapFormsError(error, set);
			}
		},
		{
			auth: true,
			params: t.Object({ id: t.String(), role: t.Enum(APPROVER_ROLE_ENUM) }),
			body: t.Object({ comment: t.Optional(t.String()) }),
			detail: {
				summary: "Approve the current pending step for a role",
				description:
					"Caller must hold the step's role; system_admin may act on any step.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Approved form submission" },
					401: { description: "Unauthorized" },
					403: { description: "Caller's role may not decide this step" },
					404: { description: "Not found" },
					409: { description: "No pending step for role" },
				},
			},
		},
	)
	.post(
		"/:id/return",
		async ({ params, body, user, set }) => {
			try {
				return await submissionService.decide(
					params.id,
					body.role,
					user.id,
					callerRole(user),
					{ decision: "returned", comment: body.comment },
				);
			} catch (error) {
				return mapFormsError(error, set);
			}
		},
		{
			auth: true,
			body: t.Object({
				role: t.Enum(APPROVER_ROLE_ENUM),
				comment: t.Optional(t.String()),
			}),
			detail: {
				summary: "Return the current pending step for a role",
				description:
					"Caller must hold the step's role; system_admin may act on any step.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Returned form submission" },
					401: { description: "Unauthorized" },
					403: { description: "Caller's role may not decide this step" },
					404: { description: "Not found" },
					409: { description: "No pending step for role" },
				},
			},
		},
	)
	.post(
		"/:id/archive",
		async ({ params, user, set }) => {
			try {
				return await submissionService.archive(
					params.id,
					user.id,
					callerRole(user),
				);
			} catch (error) {
				return mapFormsError(error, set);
			}
		},
		{
			auth: true,
			detail: {
				summary: "Archive an approved form submission",
				description: "aqau/vpaa/system_admin only.",
				security: [{ bearerAuth: [] }, { apiKeyCookie: [] }],
				responses: {
					200: { description: "Archived form submission" },
					401: { description: "Unauthorized" },
					403: { description: "Caller may not archive" },
					404: { description: "Not found" },
					409: { description: "Submission is not approved" },
				},
			},
		},
	);
