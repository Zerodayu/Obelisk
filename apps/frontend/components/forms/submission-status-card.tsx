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
	mode = "compact",
	onChanged,
}: {
	submissionId: string | null | undefined;
	/** `"compact"` shows a slim header status pill (default); `"full"` expands the full signature chain. */
	mode?: "compact" | "full";
	/** Called after submit/approve/return/archive so the host can reload. */
	onChanged?: () => void;
}) {
	return (
		<FormWorkflow
			layout="page"
			mode={mode}
			onChanged={onChanged}
			submissionId={submissionId}
		/>
	);
}
