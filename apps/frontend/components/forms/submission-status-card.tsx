"use client";

import { FormWorkflow } from "./form-workflow";

/**
 * Status tag plus the full approval panel at the top of a form screen: current
 * status, the step it waits on, the signature block, and the
 * Submit/Approve/Return/Archive actions. The approval view lives here now, not
 * on a separate route.
 */
export function SubmissionStatusCard({
	submissionId,
}: {
	submissionId: string | null | undefined;
}) {
	return <FormWorkflow layout="page" submissionId={submissionId} />;
}
