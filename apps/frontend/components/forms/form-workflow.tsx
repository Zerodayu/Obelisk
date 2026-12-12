"use client";

import { useAtomValue, useSetAtom } from "jotai";
import {
	ArchiveIcon,
	CheckIcon,
	ChevronDownIcon,
	CornerUpLeftIcon,
	SendIcon,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/reui/badge";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogClose,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogFooter,
	DialogHeader,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast, toastError } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { formNeedsApproval } from "@/lib/form-tags";
import { responsiblePartyLabel } from "@/lib/forms/responsible-party";
import { canSubmitDraft, isDevUser } from "@/lib/forms/workflow-gate";
import { ARCHIVE_ROLES, FORM_ACCESS } from "@/lib/role-access";
import { roleLabel, type UserRole } from "@/lib/roles";
import {
	refreshCloAttainmentsAtom,
	refreshCohortTrendsAtom,
	refreshPloAttainmentsAtom,
} from "@/lib/store/atoms/attainments";
import {
	refreshCqiActionsAtom,
	refreshLoopStatusesAtom,
	refreshPloGapsAtom,
	refreshRootCausesAtom,
} from "@/lib/store/atoms/cqi";
import {
	type ApprovalStepRecord,
	FORM_STATUS_LABELS,
	FORM_STATUS_TONES,
	type FormSubmissionRecord,
	refreshFormSubmissionsAtom,
	refreshMySubmissionsAtom,
	refreshPendingApprovalsAtom,
} from "@/lib/store/atoms/forms";
import {
	refreshAssessmentTypesAtom,
	refreshBudgetLinesAtom,
	refreshCurriculumCoverageAtom,
	refreshPloToPeoCoverageAtom,
	refreshTargetSettingsAtom,
} from "@/lib/store/atoms/plan";
import { userAtom } from "@/lib/store/atoms/user";
import {
	type ApproverRoleValue,
	approveFormAction,
	archiveFormAction,
	returnFormAction,
	submitFormAction,
	type WorkflowActionResult,
} from "@/server/actions/forms";

const DECISION_LABELS: Record<ApprovalStepRecord["decision"], string> = {
	pending: "Pending",
	approved: "Approved",
	returned: "Returned",
};

const DECISION_TONES: Record<
	ApprovalStepRecord["decision"],
	"secondary" | "success" | "warning"
> = {
	pending: "secondary",
	approved: "success",
	returned: "warning",
};

type BusyAction = "submit" | "approve" | "return" | "archive" | null;

/**
 * Page-layout signature text for one approval step, in the manual's footer
 * wording ("Approved by <Printed Name> · <role>"). A pending step names who
 * is expected to sign instead; `approver` is null until the step is decided.
 */
function signatureLine(step: ApprovalStepRecord): string {
	const role = roleLabel(step.approverRole as UserRole);
	if (step.decision === "pending") {
		return `${step.sequenceNo}. Awaiting ${role}`;
	}
	const verb =
		step.decision === "approved"
			? step.approverRole === "aqau"
				? "Received"
				: "Approved"
			: "Returned";
	return step.approver?.name
		? `${step.sequenceNo}. ${verb} by ${step.approver.name} · ${role}`
		: `${step.sequenceNo}. ${verb} by ${role}`;
}

function decisionLabel(step: ApprovalStepRecord): string {
	return step.decision === "approved" && step.approverRole === "aqau"
		? "Received"
		: DECISION_LABELS[step.decision];
}

/**
 * Shared approval workflow: status badge, PDCA stage, step progress, the
 * standard-header metadata block (retention / deadline / responsible party),
 * and the ordered approval list rendered as the manual's signature block —
 * "Prepared by …" then "Approved by <Printed Name> · <role>" per step, plus
 * the Submit / Approve / Return (with required comment) / Archive actions.
 *
 * Pass the screen's `submissionId` (from its payload) — `null` renders the
 * "no submission record yet" placeholder. After any action it refetches the
 * submission, refreshes both inbox atoms + the dashboard donut, and notifies
 * the host via `onChanged` so the screen can reload its payload.
 *
 * `layout="bar"` (default) is the compact strip embedded in edit screens.
 * `layout="page"` keeps the full approval card; `layout="filed"` is the compact
 * status/decision header above a filed manual, whose signatures live in its body.
 */
export function FormWorkflow({
	submissionId,
	onChanged,
	layout = "bar",
	mode = "compact",
	approvalSummary,
	onBeforeSubmit,
	onSubmitError,
}: {
	submissionId: string | null | undefined;
	onChanged?: () => void;
	layout?: "bar" | "page" | "filed";
	mode?: "compact" | "full";
	approvalSummary?: string;
	onBeforeSubmit?: () => Promise<boolean> | boolean;
	onSubmitError?: (error: string) => void;
}) {
	const user = useAtomValue(userAtom);
	const refreshMine = useSetAtom(refreshMySubmissionsAtom);
	const refreshPending = useSetAtom(refreshPendingApprovalsAtom);
	const refreshAll = useSetAtom(refreshFormSubmissionsAtom);
	// NOTE: every submission-derived dashboard chart re-fetches after a workflow
	// action, so the dashboards never show stale aggregates (same pattern as the
	// upload panel's at-risk/score-band refreshes).
	const refreshClo = useSetAtom(refreshCloAttainmentsAtom);
	const refreshPlo = useSetAtom(refreshPloAttainmentsAtom);
	const refreshCohort = useSetAtom(refreshCohortTrendsAtom);
	const refreshGaps = useSetAtom(refreshPloGapsAtom);
	const refreshRootCauses = useSetAtom(refreshRootCausesAtom);
	const refreshCqiActions = useSetAtom(refreshCqiActionsAtom);
	const refreshLoop = useSetAtom(refreshLoopStatusesAtom);
	const refreshBudget = useSetAtom(refreshBudgetLinesAtom);
	const refreshCurriculum = useSetAtom(refreshCurriculumCoverageAtom);
	const refreshTargets = useSetAtom(refreshTargetSettingsAtom);
	const refreshPloToPeo = useSetAtom(refreshPloToPeoCoverageAtom);
	const refreshAssessmentTypes = useSetAtom(refreshAssessmentTypesAtom);

	const [submission, setSubmission] = useState<FormSubmissionRecord | null>(
		null,
	);
	const [loading, setLoading] = useState(false);
	const [busy, setBusy] = useState<BusyAction>(null);
	const [returnOpen, setReturnOpen] = useState(false);
	const [returnComment, setReturnComment] = useState("");
	const [detailsOpen, setDetailsOpen] = useState(false);

	const load = useCallback(async () => {
		if (!submissionId) return;
		setLoading(true);
		try {
			setSubmission(
				await api.get<FormSubmissionRecord>(`/forms/${submissionId}`),
			);
		} catch {
			// Host screen surfaces its own load errors; a missing submission just
			// leaves the workflow strip in its empty state.
			setSubmission(null);
		} finally {
			setLoading(false);
		}
	}, [submissionId]);

	useEffect(() => {
		void load();
	}, [load]);

	async function run(
		action: Exclude<BusyAction, null>,
		scope: string,
		successTitle: string,
		fn: () => Promise<WorkflowActionResult>,
		onError?: (error: string) => void,
	) {
		setBusy(action);
		const result = await fn();
		if (!result.ok) {
			onError?.(result.error);
			toastError({
				title: "Workflow action failed",
				description: result.error,
				status: result.status,
				scope,
			});
		} else {
			toast.success({ title: successTitle });
			await load();
			refreshMine();
			refreshPending();
			refreshAll();
			refreshClo();
			refreshPlo();
			refreshCohort();
			refreshGaps();
			refreshRootCauses();
			refreshCqiActions();
			refreshLoop();
			refreshBudget();
			refreshCurriculum();
			refreshTargets();
			refreshPloToPeo();
			refreshAssessmentTypes();
			onChanged?.();
		}
		setBusy(null);
	}

	if (!submissionId) {
		return (
			<section className="bg-muted/30 text-muted-foreground rounded-2xl border border-dashed p-4 text-sm">
				Approval workflow activates once this form has a submission record.
			</section>
		);
	}

	if (loading && !submission) {
		return (
			<section className="bg-card rounded-2xl border p-4 shadow-sm">
				<div className="text-muted-foreground flex items-center gap-2 text-sm">
					<Spinner className="size-4" /> Loading approval status…
				</div>
			</section>
		);
	}

	if (!submission) return null;

	const isPage = layout === "page";
	const isFiled = layout === "filed";
	const status = submission.status;
	const steps = submission.approvalSteps ?? [];
	const pendingStep = steps.find((step) => step.decision === "pending");
	const isOwner = user?.id != null && submission.submittedByUserId === user.id;
	const isAdmin = user?.role === "system_admin";

	const label = (role: string) => roleLabel(role as UserRole);

	const formMeta = submission.formMeta ?? null;
	// NOTE: Setup/Record-tagged forms file with no approval — no route preview,
	// no steps; submitting moves them straight to `approved`.
	const approvalFree = !formNeedsApproval(submission.formType?.code ?? "");
	// Route preview: `ApprovalStep` rows are only materialized on submit, so a
	// draft/returned submission derives the route from the mirrored registry.
	const previewChain: readonly UserRole[] =
		(isPage || isFiled) &&
		!approvalFree &&
		steps.length === 0 &&
		(status === "draft" || status === "returned")
			? (FORM_ACCESS[submission.formType?.code ?? ""]?.chain ?? [])
			: [];

	const responsiblePartyLine = formMeta
		? responsiblePartyLabel(
				formMeta.responsibleParty.preparers,
				formMeta.responsibleParty.chain,
			)
		: null;

	const totalSteps = steps.length > 0 ? steps.length : previewChain.length;
	const signedSteps = steps.filter(
		(step) => step.decision !== "pending",
	).length;
	const progressLabel =
		totalSteps === 0
			? ""
			: status === "approved"
				? `All ${totalSteps} approved`
				: `Step ${Math.min(signedSteps + 1, totalSteps)} of ${totalSteps}`;

	// The signature block's "Prepared by … — date" row: the audit-trail submit
	// time, falling back to the draft's creation date (never submitted).
	const preparedAt = submission.submittedAt ?? submission.createdAt;

	const metaItems: { label: string; value: string; wide?: boolean }[] = isPage
		? [
				{ label: "PDCA phase", value: submission.formType?.pdcaStage ?? "" },
				{ label: "Retention", value: formMeta?.retention ?? "" },
				...(formMeta?.deadline
					? [{ label: "Deadline", value: formMeta.deadline }]
					: []),
				...(responsiblePartyLine
					? [
							{
								label: "Responsible party",
								value: responsiblePartyLine,
								wide: true,
							},
						]
					: []),
			].filter((item) => item.value.length > 0)
		: [];

	// The manual's footer opens with "Prepared by … — Date"; rendered once as
	// the first row of the page-layout signature list.
	const preparedRow =
		isPage && submission.submittedBy ? (
			<li className="bg-muted/30 flex gap-3 rounded-2xl border border-dashed px-4 py-3">
				<span
					aria-hidden
					className="bg-muted-foreground/50 mt-2 size-2 shrink-0 rounded-full"
				/>
				<div className="min-w-0 flex-1">
					<span className="text-sm font-medium">
						Prepared by {submission.submittedBy.name} ·{" "}
						{label(submission.submittedBy.role)}
					</span>
					<p className="text-muted-foreground mt-0.5 text-xs">
						{new Date(preparedAt).toLocaleString()}
					</p>
				</div>
			</li>
		) : null;

	const canSubmit = canSubmitDraft(user, submission);
	const canDecide =
		status === "submitted" &&
		pendingStep != null &&
		user != null &&
		(user.role === pendingStep.approverRole || isAdmin);
	// NOTE: the backend refuses self-approval (assertNotSelfApproval) — don't
	// offer the owner a dead Approve button. They can still Return (withdraw)
	// their own row, which stays under `canDecide`.
	const canApprove = canDecide && (!isOwner || isAdmin);
	const canArchive =
		status === "approved" && user != null && ARCHIVE_ROLES.includes(user.role);

	const submitterLine =
		!isPage && submission.submittedBy && submission.submittedBy.id !== user?.id
			? `Submitted by ${submission.submittedBy.name}`
			: null;

	const isCompactPage = isPage && !isFiled && mode === "compact";
	const showWorkflowDetails = !isCompactPage || detailsOpen;

	return (
		<section
			className={
				isCompactPage
					? "bg-card border-border space-y-3 rounded-2xl border px-4 py-3 shadow-xs"
					: isPage
						? "bg-card border-border space-y-4 rounded-2xl border p-5 shadow-xs sm:p-6"
						: "bg-card border-border space-y-3 rounded-2xl border p-4 shadow-xs"
			}
		>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex flex-wrap items-center gap-2">
					{isFiled || isCompactPage ? null : (
						<span
							className={
								isPage ? "text-base font-semibold" : "text-sm font-semibold"
							}
						>
							Approval &amp; Signatures
						</span>
					)}
					<Badge radius="full" variant={FORM_STATUS_TONES[status]}>
						{FORM_STATUS_LABELS[status]}
					</Badge>
					{progressLabel ? (
						<Badge radius="full" variant="secondary">
							{progressLabel}
						</Badge>
					) : null}
					{status === "submitted" && pendingStep ? (
						<Badge radius="full" variant="outline">
							Waiting on {roleLabel(pendingStep.approverRole as UserRole)}
						</Badge>
					) : null}
					{submitterLine ? (
						<span className="text-muted-foreground text-xs">
							{submitterLine}
						</span>
					) : null}
				</div>

				<div className="flex flex-wrap items-center gap-2">
					{isCompactPage ? (
						<Button
							type="button"
							variant="ghost"
							className="text-muted-foreground hover:text-foreground"
							onClick={() => setDetailsOpen((prev) => !prev)}
						>
							<span>{detailsOpen ? "Hide workflow" : "Approval details"}</span>
							<ChevronDownIcon
								className={`size-4 transition-transform duration-150 ${detailsOpen ? "rotate-180" : ""}`}
							/>
						</Button>
					) : null}
					{/* NOTE: explain a missing Submit instead of leaving a silent gap. */}
					{!canSubmit &&
					user &&
					!isDevUser(user) &&
					!isAdmin &&
					(status === "draft" || status === "returned") ? (
						<span className="text-muted-foreground text-xs">
							Only {submission.submittedBy?.name ?? "the preparer"} can submit
							this draft
						</span>
					) : null}
					{canSubmit ? (
						<Button
							disabled={busy != null}
							onClick={async () => {
								if (onBeforeSubmit) {
									const ok = await onBeforeSubmit();
									if (!ok) return;
								}
								await run(
									"submit",
									"form-workflow:submit",
									approvalFree ? "Form filed" : "Submitted for approval",
									() => submitFormAction(submission.id),
									onSubmitError,
								);
							}}
							type="button"
						>
							{busy === "submit" ? (
								<Spinner className="size-3.5" />
							) : (
								<SendIcon />
							)}
							{approvalFree ? "File form" : "Submit for approval"}
						</Button>
					) : null}

					{canDecide && pendingStep ? (
						<>
							{canApprove ? (
								<Button
									disabled={busy != null}
									onClick={() =>
										void run(
											"approve",
											"form-workflow:approve",
											pendingStep.approverRole === "aqau"
												? "Filing received"
												: "Step approved",
											() =>
												approveFormAction(
													submission.id,
													pendingStep.approverRole as ApproverRoleValue,
												),
										)
									}
									type="button"
								>
									{busy === "approve" ? (
										<Spinner className="size-3.5" />
									) : (
										<CheckIcon />
									)}
									{pendingStep.approverRole === "aqau" ? "Receive" : "Approve"}
								</Button>
							) : null}

							<Dialog
								onOpenChange={(details) => setReturnOpen(details.open)}
								open={returnOpen}
							>
								<Button
									disabled={busy != null}
									onClick={() => {
										setReturnComment("");
										setReturnOpen(true);
									}}
									type="button"
									variant="outline"
								>
									<CornerUpLeftIcon />
									Return
								</Button>
								<DialogContent className="">
									<DialogHeader
										description="Send the submission back to its owner with a comment. The owner can edit and resubmit."
										title="Return to faculty"
									/>
									<DialogBody className="my-2">
										<Textarea
											autoFocus
											onChange={(event) => setReturnComment(event.target.value)}
											placeholder="What needs to be corrected?"
											value={returnComment}
											className="inline-flex"
										/>
									</DialogBody>
									<DialogFooter>
										<Button
											disabled={returnComment.trim().length === 0}
											onClick={() =>
												void run(
													"return",
													"form-workflow:return",
													"Returned to faculty",
													() =>
														returnFormAction(
															submission.id,
															pendingStep.approverRole as ApproverRoleValue,
															returnComment.trim(),
														).then((result) => {
															if (result.ok) setReturnOpen(false);
															return result;
														}),
												)
											}
											type="button"
										>
											{busy === "return" ? (
												<Spinner className="size-3.5" />
											) : (
												<CornerUpLeftIcon />
											)}
											Return with comment
										</Button>
									</DialogFooter>
								</DialogContent>
							</Dialog>
						</>
					) : null}

					{canArchive ? (
						<AlertDialog>
							<AlertDialogTrigger asChild>
								<Button disabled={busy != null} type="button" variant="outline">
									<ArchiveIcon />
									Archive
								</Button>
							</AlertDialogTrigger>
							<AlertDialogContent>
								<AlertDialogHeader>
									<AlertDialogTitle>Archive this submission?</AlertDialogTitle>
									<AlertDialogDescription>
										Archiving is permanent — an archived submission can no
										longer be edited or reactivated.
									</AlertDialogDescription>
								</AlertDialogHeader>
								<AlertDialogFooter>
									<AlertDialogCancel>Cancel</AlertDialogCancel>
									<AlertDialogClose asChild>
										<AlertDialogAction
											onClick={() =>
												void run(
													"archive",
													"form-workflow:archive",
													"Submission archived",
													() => archiveFormAction(submission.id),
												)
											}
											variant="destructive"
										>
											<ArchiveIcon />
											Archive
										</AlertDialogAction>
									</AlertDialogClose>
								</AlertDialogFooter>
							</AlertDialogContent>
						</AlertDialog>
					) : null}
				</div>
			</div>

			{showWorkflowDetails && isFiled && approvalSummary ? (
				<p className="text-muted-foreground text-xs">
					Manual approval: {approvalSummary}
				</p>
			) : null}

			{showWorkflowDetails && metaItems.length > 0 ? (
				<dl className="bg-muted/30 grid gap-x-6 gap-y-2 rounded-2xl border px-4 py-3 sm:grid-cols-3">
					{metaItems.map((item) => (
						<div
							className={item.wide ? "sm:col-span-3" : undefined}
							key={item.label}
						>
							<dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
								{item.label}
							</dt>
							<dd className="text-sm break-words">{item.value}</dd>
						</div>
					))}
				</dl>
			) : null}

			{showWorkflowDetails && isFiled && steps.length > 0 ? (
				<ol className="flex flex-wrap gap-2">
					{steps.map((step) => (
						<li
							className="bg-muted/30 flex flex-wrap items-center gap-2 rounded-2xl border px-3 py-2 text-xs"
							key={step.id}
						>
							<span className="font-medium">
								{step.sequenceNo}. {label(step.approverRole)}
								{step.approver?.name ? ` — ${step.approver.name}` : ""}
							</span>
							<Badge radius="full" variant={DECISION_TONES[step.decision]}>
								{decisionLabel(step)}
							</Badge>
							{step.decidedAt ? (
								<span className="text-muted-foreground">
									{new Date(step.decidedAt).toLocaleDateString("en-US", {
										day: "2-digit",
										month: "2-digit",
										year: "numeric",
									})}
								</span>
							) : null}
						</li>
					))}
				</ol>
			) : null}

			{showWorkflowDetails &&
			isFiled &&
			steps.some((step) => step.decision === "returned" && step.comment) ? (
				<blockquote className="text-warning border-warning/40 border-l-2 pl-3 text-sm">
					{steps.find((step) => step.decision === "returned")?.comment}
				</blockquote>
			) : null}

			{!showWorkflowDetails ? null : steps.length > 0 && !isFiled ? (
				<ol className={isPage ? "space-y-3" : "flex flex-wrap gap-2"}>
					{preparedRow}
					{steps.map((step) => (
						<li
							className={
								isPage
									? "bg-muted/30 flex gap-3 rounded-2xl border px-4 py-3"
									: "bg-muted/30 min-w-40 flex-1 rounded-2xl border px-3 py-2"
							}
							key={step.id}
						>
							{isPage ? (
								<span
									aria-hidden
									className="bg-primary/60 mt-2 size-2 shrink-0 rounded-full"
								/>
							) : null}
							<div className="min-w-0 flex-1">
								<div className="flex items-center justify-between gap-2">
									<span
										className={
											isPage ? "text-sm font-medium" : "text-xs font-medium"
										}
									>
										{isPage ? signatureLine(step) : null}
										{!isPage ? (
											<>
												{step.sequenceNo}. {label(step.approverRole)}
											</>
										) : null}
									</span>
									<Badge radius="full" variant={DECISION_TONES[step.decision]}>
										{decisionLabel(step)}
									</Badge>
								</div>
								{step.comment && step.decision === "returned" ? (
									<div className="typeset">
										<blockquote className="text-warning py-2 font-mono text-sm">
											{step.comment}
										</blockquote>
									</div>
								) : null}
								{step.decidedAt ? (
									<p className="text-muted-foreground mt-0.5 text-xs">
										{new Date(step.decidedAt).toLocaleString()}
									</p>
								) : null}
							</div>
						</li>
					))}
				</ol>
			) : isFiled && previewChain.length > 0 ? (
				<p className="text-muted-foreground text-xs">
					Route: {previewChain.map(label).join(" → ")}
				</p>
			) : previewChain.length > 0 ? (
				<div className="space-y-3">
					<ol className="space-y-3">
						{preparedRow}
						{previewChain.map((role, index) => (
							<li
								className="bg-muted/30 flex gap-3 rounded-2xl border border-dashed px-4 py-3"
								key={role}
							>
								<span
									aria-hidden
									className="bg-muted-foreground/40 mt-2 size-2 shrink-0 rounded-full"
								/>
								<div className="min-w-0 flex-1">
									<div className="flex items-center justify-between gap-2">
										<span className="text-muted-foreground text-sm font-medium">
											{index + 1}. Awaiting {label(role)}
										</span>
										<Badge radius="full" variant="secondary">
											Pending
										</Badge>
									</div>
								</div>
							</li>
						))}
					</ol>
					<p className="text-muted-foreground text-xs">
						Route preview — the chain is materialized when you submit.
					</p>
				</div>
			) : status === "draft" || status === "returned" ? (
				<p className="text-muted-foreground text-xs">
					{approvalFree
						? "No approval required — submitting files this form as a record."
						: "No approval steps yet — the chain is created from this form's registered route when you submit."}
				</p>
			) : null}
		</section>
	);
}
