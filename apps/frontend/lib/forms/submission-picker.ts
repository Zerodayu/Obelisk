/** Pick the submissions shown on one catalog form's screen. */

import type { FormSubmissionRecord } from "@/lib/store/atoms/forms";

export interface SubmissionContext {
	code: string;
	programId: string | null;
	termId: string | null;
}

/** Submissions for this form in the picked program/term, newest first. */
export function submissionsFor(
	rows: FormSubmissionRecord[],
	context: SubmissionContext,
): FormSubmissionRecord[] {
	return rows
		.filter(
			(row) =>
				row.formType?.code === context.code &&
				row.programId === context.programId &&
				row.termId === context.termId,
		)
		.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** The one submission this context can still edit, if any. */
export function editableSubmission(
	rows: FormSubmissionRecord[],
): FormSubmissionRecord | null {
	return (
		rows.find((row) => row.status === "draft" || row.status === "returned") ??
		null
	);
}
