import type { ApiUser } from "@/lib/api-client";
import type { FormSubmissionRecord } from "@/lib/store/atoms/forms";

// NOTE: mirrors DEV_USER in server/api-client — id is the only client-visible signal.
export function isDevUser(
	user: Pick<ApiUser, "id"> | null | undefined,
): boolean {
	return user?.id === "dev-user";
}

/**
 * Frontend submit gate for a draft/returned row. NOTE: the simulated dev user
 * passes here because its id can never match a real draft owner — the backend
 * re-checks ownership against the real session cookie on submit.
 */
export function canSubmitDraft(
	user: Pick<ApiUser, "id" | "role"> | null | undefined,
	submission: Pick<FormSubmissionRecord, "status" | "submittedByUserId">,
): boolean {
	if (!user) return false;
	if (submission.status !== "draft" && submission.status !== "returned") {
		return false;
	}
	return (
		user.role === "system_admin" ||
		isDevUser(user) ||
		submission.submittedByUserId === user.id
	);
}
