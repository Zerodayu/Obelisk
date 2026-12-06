/**
 * Approval-workflow server actions — submit, approve, return, archive.
 *
 * These are the only places the client mutates a submission's workflow state.
 * The backend derives the approval chain from the form's registered route
 * (`backend/lib/forms/approval-routes.ts`) and enforces ownership + role
 * matches; the actions only forward the browser session.
 */

"use server";

import { ApiError } from "@/lib/api-client";
import { formPayloadRoute } from "@/lib/forms/payload-routes";
import type { FormSubmissionRecord } from "@/lib/store/atoms/forms";
import { actionApi } from "@/server/api-client";
import { hydrateFormPayload } from "@/server/form-payload";

/** Approver roles accepted by the workflow endpoints (`ApproverRole` enum). */
export type ApproverRoleValue = "program_chair" | "dean" | "aqau" | "vpaa";

export type WorkflowActionResult<TData = void> =
	| { ok: true; data: TData }
	| { ok: false; error: string; status?: number };

function workflowFailure(
	err: unknown,
	fallback: string,
): {
	ok: false;
	error: string;
	status?: number;
} {
	return {
		ok: false,
		error: err instanceof ApiError ? err.message : fallback,
		status: err instanceof ApiError ? err.status : undefined,
	};
}

/** Submit a draft/returned submission → derives the server-side approval chain. */
export async function submitFormAction(
	id: string,
): Promise<WorkflowActionResult> {
	try {
		await actionApi.post<unknown>(`/forms/${id}/submit`, {});
		return { ok: true, data: undefined };
	} catch (err) {
		return workflowFailure(err, "Failed to submit for approval.");
	}
}

/**
 * Open (or reuse) the `clo_raw_data` draft for a class section — term and
 * program are resolved server-side, so the client only picks the section.
 */
export async function initCloRawDataAction(
	classSectionId: string,
): Promise<WorkflowActionResult<{ formSubmissionId: string }>> {
	try {
		const data = await actionApi.post<{ formSubmissionId: string }>(
			"/ingest/clo-raw-data/init",
			{ classSectionId },
		);
		return { ok: true, data };
	} catch (err) {
		return workflowFailure(err, "Failed to start the submission.");
	}
}

/** Start a draft for any catalog form using its stable snake_case code. */
export async function initGenericFormAction(
	code: string,
	context: {
		programId?: string;
		termId: string;
		classSectionId?: string;
		formData?: unknown;
	},
): Promise<WorkflowActionResult<{ id: string; formData: unknown }>> {
	try {
		const data = await actionApi.post<{ id: string; formData: unknown }>(
			"/forms/init",
			{ code, ...context },
		);
		return { ok: true, data };
	} catch (err) {
		return workflowFailure(err, "Failed to start the form.");
	}
}

/** Save a draft/returned form's data. */
export async function saveGenericFormAction(
	id: string,
	formData: unknown,
): Promise<WorkflowActionResult<{ id: string; formData: unknown }>> {
	try {
		const data = await actionApi.put<{ id: string; formData: unknown }>(
			`/forms/${id}`,
			{ formData },
		);
		return { ok: true, data };
	} catch (err) {
		return workflowFailure(err, "Failed to save the form.");
	}
}

/** Load the visibility-checked submission with its bespoke assembled form payload. */
export async function getFiledFormAction(
	id: string,
	fallbackCode: string,
): Promise<WorkflowActionResult<FormSubmissionRecord>> {
	try {
		const submission = await actionApi.get<FormSubmissionRecord>(
			`/forms/${id}`,
		);
		const code = submission.formType?.code ?? fallbackCode;
		const route = formPayloadRoute(code);
		let payload: unknown = submission.formData;
		if (route) {
			try {
				payload = await actionApi.get<unknown>(route.replace(":id", id));
			} catch {
				// NOTE: a removed source record must not hide an otherwise readable filing.
			}
		}
		return {
			ok: true,
			data: {
				...submission,
				formData: await hydrateFormPayload(submission.id, payload),
			},
		};
	} catch (err) {
		return workflowFailure(err, "Failed to load the submission.");
	}
}

/** Approve the pending step for `role` (must match the caller's role). */
export async function approveFormAction(
	id: string,
	role: ApproverRoleValue,
	comment?: string,
): Promise<WorkflowActionResult> {
	try {
		await actionApi.post<unknown>(`/forms/${id}/approve/${role}`, {
			comment: comment || undefined,
		});
		return { ok: true, data: undefined };
	} catch (err) {
		return workflowFailure(err, "Failed to approve this step.");
	}
}

/** Return the pending step for `role` with a required reviewer comment. */
export async function returnFormAction(
	id: string,
	role: ApproverRoleValue,
	comment: string,
): Promise<WorkflowActionResult> {
	try {
		await actionApi.post<unknown>(`/forms/${id}/return`, { role, comment });
		return { ok: true, data: undefined };
	} catch (err) {
		return workflowFailure(err, "Failed to return this submission.");
	}
}

/** Pull and consolidate upstream submissions into a generic manual draft. */
export async function pullGenericFormUpstreamAction(id: string): Promise<
	WorkflowActionResult<{
		pulled: boolean;
		sourceCount: number;
		message: string;
		formData: unknown;
	}>
> {
	try {
		const data = await actionApi.post<{
			pulled: boolean;
			sourceCount: number;
			message: string;
			formData: unknown;
		}>(`/forms/${id}/pull-upstream`, {});
		return { ok: true, data };
	} catch (err) {
		return workflowFailure(err, "Failed to pull upstream submissions.");
	}
}

/** Archive an approved submission (aqau/vpaa/system_admin only). */
export async function archiveFormAction(
	id: string,
): Promise<WorkflowActionResult> {
	try {
		await actionApi.post<unknown>(`/forms/${id}/archive`, {});
		return { ok: true, data: undefined };
	} catch (err) {
		return workflowFailure(err, "Failed to archive this submission.");
	}
}
