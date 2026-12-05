"use client";

import { useAtom, useAtomValue, useSetAtom } from "jotai";
import {
	AlertCircle,
	AlertTriangle,
	CheckCircle2,
	CheckIcon,
	ChevronLeft,
	ChevronRight,
	Download,
	FileSpreadsheet,
	Info,
	RotateCcw,
	Sparkles,
	X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { ContextRequired } from "@/components/forms/context-required";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Progress, ProgressValue } from "@/components/ui/progress";
import { toast, toastError } from "@/components/ui/toast";
import {
	FileUpload,
	type FileUploadItem,
} from "@/components/upload/file-upload";
import { api, isApiError } from "@/lib/api-client";
import {
	selectedClassSectionAtom,
	setClassSectionContextAtom,
} from "@/lib/store/atoms/academic";
import { refreshScoreBandsAtom } from "@/lib/store/atoms/attainments";
import {
	refreshAtRiskAtom,
	refreshStudentsVsAtRiskAtom,
} from "@/lib/store/atoms/governance";
import {
	type AutoPreviewResponse,
	completeIngestAtom,
	type F01Variance,
	failIngestAtom,
	type IdentityWarning,
	ingestJobIdAtom,
	ingestPreviewAtom,
	ingestStatusAtom,
	markProcessingAtom,
	markReviewAtom,
	markSavingAtom,
	persistenceSummaryAtom,
	type PersistenceSummary,
	refreshComputationRunsAtom,
	refreshUploadHistoryAtom,
	resetIngestAtom,
	sectionAtUploadAtom,
	type SectionComparisonResult,
	selectedClassSectionIdAtom,
	startUploadAtom,
	type UploadPreview,
} from "@/lib/store/atoms/ingest";

const ALLOWED_EXTENSIONS = [".csv", ".tsv", ".xls", ".xlsx"];
const ALLOWED_MIME = [
	"text/csv",
	"text/tab-separated-values",
	"application/vnd.ms-excel",
	"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

const POLL_INTERVAL_MS = 2000;

interface IngestJobError {
	error_type: string;
	message: string;
	verification?: SectionComparisonResult;
}

interface StatusResponse {
	status: "queued" | "running" | "ready" | "completed" | "failed";
	/** Set on `ready` — the pre-save summary; nothing is persisted yet. */
	preview?: UploadPreview;
	etl?: unknown;
	persistence?: PersistenceSummary;
	verification?: SectionComparisonResult;
	error?: IngestJobError;
}

/** Human-readable label for one soft F01 variance. */
function describeF01Variance(v: F01Variance): string {
	switch (v.kind) {
		case "clo_added":
			return `${v.cloCode} added (not in approved F01)`;
		case "clo_removed":
			return `${v.cloCode} removed (in approved F01)`;
		case "clo_changed":
			return `${v.cloCode} ${v.field} changed: ${v.baseline ?? "—"} → ${v.uploaded ?? "—"}`;
		case "mapping_added":
			return `${v.cloCode} → ${v.ploCode} mapping added`;
		case "mapping_removed":
			return `${v.cloCode} → ${v.ploCode} mapping removed`;
	}
}

/** Non-blocking amber banner — same Student ID, minor name variation across sheets. */
function IdentityWarningsBanner({
	warnings,
}: {
	warnings?: IdentityWarning[];
}) {
	if (!warnings || warnings.length === 0) return null;
	return (
		<div className="border-warning/30 bg-warning/10 dark:bg-warning/20 rounded-2xl border p-3 text-xs">
			<p className="font-semibold">
				Matched {warnings.length} student(s) by Student ID with minor name
				spelling/initial differences between Direct CLO and Indirect CLO.
			</p>
			<ul className="mt-1 list-disc space-y-0.5 pl-4">
				{warnings.map((w, idx) => (
					<li key={idx}>
						<span className="font-medium">{w.student_id}</span>: &ldquo;
						{w.direct_name}&rdquo; vs &ldquo;{w.indirect_name}&rdquo;
					</li>
				))}
			</ul>
		</div>
	);
}

/** Soft F01 variance flags vs stored Prisma F01 baseline — Program Chair review/approval. */
function F01VariancesBanner({
	variances,
	newClos,
}: {
	variances?: F01Variance[];
	newClos?: { cloCode: string; rows: number }[];
}) {
	const hasVariances = Boolean(variances && variances.length > 0);
	const hasNewClos = Boolean(newClos && newClos.length > 0);
	if (!hasVariances && !hasNewClos) return null;
	return (
		<div className="border-warning/30 bg-warning/10 dark:bg-warning/20 rounded-2xl border p-3 text-xs">
			{hasVariances ? (
				<>
					<p className="font-semibold">
						F01 variance ({variances!.length}) — flagged for Program Chair
						review/approval
					</p>
					<ul className="mt-1 list-disc space-y-0.5 pl-4">
						{variances!.map((v, idx) => (
							<li key={idx}>{describeF01Variance(v)}</li>
						))}
					</ul>
				</>
			) : null}
			{hasNewClos ? (
				<p className={hasVariances ? "mt-2" : "font-medium"}>
					Unmatched / new CLO codes (created on save):{" "}
					{newClos!.map((c) => `${c.cloCode} (${c.rows})`).join(", ")}
				</p>
			) : null}
		</div>
	);
}

/** One count in the review panel's stats grid. */
function ReviewStat({
	label,
	value,
	hint,
}: {
	label: string;
	value: number | string;
	hint?: string;
}) {
	return (
		<div className="border-border bg-muted/40 rounded-2xl border px-3 py-2">
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className="text-foreground text-lg font-semibold tabular-nums">
				{value}
			</dd>
			{hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
		</div>
	);
}

export function ClassRecordUpload({
	initialStep,
}: {
	initialStep?: 1 | 2 | 3;
} = {}) {
	const [items, setItems] = useState<FileUploadItem[]>([]);
	// NOTE: the section lives in an atom so the approval-workflow strip above
	// can bind its `clo_raw_data` draft to the same class section.
	const classSectionId = useAtomValue(selectedClassSectionIdAtom);
	const [isMounted, setIsMounted] = useState(false);
	// NOTE: the section the in-flight job was started with — an atom survives
	// the form-shell remount, so polling still queries the job's own section.
	const [sectionAtUpload, setSectionAtUpload] = useAtom(sectionAtUploadAtom);

	// Verification outcome state for persistent contextual notices
	const [verificationResult, setVerificationResult] =
		useState<SectionComparisonResult | null>(null);
	const [mismatchError, setMismatchError] = useState<{
		message: string;
		mismatches: string[];
	} | null>(null);
	const [autoDetecting, setAutoDetecting] = useState(false);
	const [downloadingTemplate, setDownloadingTemplate] = useState(false);
	const [autoPreviewData, setAutoPreviewData] =
		useState<AutoPreviewResponse | null>(null);

	const status = useAtomValue(ingestStatusAtom);
	const jobId = useAtomValue(ingestJobIdAtom);
	const preview = useAtomValue(ingestPreviewAtom);
	const persistenceSummary = useAtomValue(persistenceSummaryAtom);
	const selectedSection = useAtomValue(selectedClassSectionAtom);
	const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(
		() =>
			initialStep ??
			(status === "review" || status === "saving" || status === "completed"
				? 3
				: 1),
	);
	const prevStatusRef = useRef(status);

	const setStartUpload = useSetAtom(startUploadAtom);
	const setMarkProcessing = useSetAtom(markProcessingAtom);
	const setMarkReview = useSetAtom(markReviewAtom);
	const setMarkSaving = useSetAtom(markSavingAtom);
	const setCompleteIngest = useSetAtom(completeIngestAtom);
	const setFailIngest = useSetAtom(failIngestAtom);
	const setResetIngest = useSetAtom(resetIngestAtom);
	const setRefreshHistory = useSetAtom(refreshUploadHistoryAtom);
	const setSectionContext = useSetAtom(setClassSectionContextAtom);
	const setRefreshAtRisk = useSetAtom(refreshAtRiskAtom);
	const setRefreshStudentsVsAtRisk = useSetAtom(refreshStudentsVsAtRiskAtom);
	const setRefreshScoreBands = useSetAtom(refreshScoreBandsAtom);
	const setRefreshComputationRuns = useSetAtom(refreshComputationRunsAtom);

	useEffect(() => {
		setIsMounted(true);
	}, []);

	const file = items[0]?.file;
	const isWorking =
		status === "uploading" || status === "processing" || status === "saving";

	const patchItem = useCallback((patch: Partial<FileUploadItem>) => {
		setItems((prev) =>
			prev.length === 0 ? prev : [{ ...prev[0], ...patch }, ...prev.slice(1)],
		);
	}, []);

	// NOTE: a reviewed job was never saved — discard it server-side first or its
	// history row stays `queued` forever (best-effort, section bound at upload).
	const discardReviewed = useCallback(() => {
		if (status !== "review" || !jobId) return;
		void api
			.post(`/ingest/upload/${jobId}/discard`, {
				classSectionId: sectionAtUpload,
			})
			.catch(() => {
				/* best-effort — a failed discard only leaves a stale history row */
			});
	}, [status, jobId]);

	// NOTE: the section is owned by the dashboard picker now — clear stale
	// verification/ingest state on any section change, including mid-upload.
	useEffect(() => {
		// A review in progress was never saved — drop it too, or the history row
		// would stay `queued`.
		discardReviewed();
		setVerificationResult(null);
		setMismatchError(null);
		setResetIngest();
		// Reset any item error state so it shows ready to upload
		if (items.length > 0 && items[0]?.status === "error") {
			patchItem({ status: "queued", error: undefined, progress: 0 });
		}
		// NOTE: deps intentionally only the section — items/status churn must not
		// wipe a just-recorded verification result.
	}, [classSectionId]);

	useEffect(() => {
		if (
			prevStatusRef.current !== status &&
			(status === "review" || status === "saving" || status === "completed")
		) {
			setWizardStep(3);
		}
		prevStatusRef.current = status;
	}, [status]);

	const handleFilesChange = useCallback((nextItems: FileUploadItem[]) => {
		setItems(nextItems);
		setAutoPreviewData(null);
	}, []);

	const handleDownloadTemplate = useCallback(async () => {
		if (!classSectionId.trim()) return;
		setDownloadingTemplate(true);
		try {
			const { blob, filename } = await api.downloadBlob(
				`/sections/${classSectionId}/class-record-template`,
			);
			const url = URL.createObjectURL(blob);
			const anchor = document.createElement("a");
			anchor.href = url;
			anchor.download = filename ?? "ClassRecord.xlsx";
			document.body.appendChild(anchor);
			anchor.click();
			anchor.remove();
			setTimeout(() => URL.revokeObjectURL(url), 60_000);
			toast.success({ title: "Class record template downloaded" });
		} catch (e) {
			toastError({
				title: "Download failed",
				description:
					e instanceof Error ? e.message : "Could not download template.",
				status: isApiError(e) ? e.status : undefined,
				scope: "class-record-template",
			});
		} finally {
			setDownloadingTemplate(false);
		}
	}, [classSectionId]);

	const handleResetFile = useCallback(() => {
		discardReviewed();
		setItems([]);
		setVerificationResult(null);
		setMismatchError(null);
		setAutoPreviewData(null);
		setResetIngest();
	}, [discardReviewed, setResetIngest]);

	// Applies a saved job's result to the panel — shared by the poll loop and
	// the save call.
	const completeJob = useCallback(
		(res: StatusResponse) => {
			const summary = res.persistence;
			const verification = res.verification ?? summary?.verification ?? null;

			patchItem({ status: "success", progress: 100 });
			setCompleteIngest(summary ?? null);
			setRefreshHistory();
			setRefreshAtRisk();
			setRefreshStudentsVsAtRisk();
			setRefreshScoreBands();
			setRefreshComputationRuns();
			setVerificationResult(verification);
			setMismatchError(null);

			if (summary) {
				toast.success({
					id: "ingest:complete",
					title: "Processing Complete",
					description: [
						`${summary.studentsProcessed} students processed`,
						`${summary.cloAttainmentsCreated} CLO records recorded`,
						`${summary.atRiskFlagsCreated} at-risk students flagged`,
					].join(" · "),
				});

				if (summary.cloMatchFailures.length > 0) {
					toast.warning({
						id: "ingest:clo-match-warning",
						title: "CLO Matching Failures",
						description: `${summary.cloMatchFailures.length} attainment record${summary.cloMatchFailures.length === 1 ? "" : "s"} skipped (unmatched CLO codes).`,
					});
				}

				if (verification?.status === "unverified") {
					toast.warning({
						id: "ingest:unverified-section-notice",
						title: "Section Unverified",
						description:
							"Workbook section could not be read. Attainments were recorded under the selected section without verification.",
					});
				} else if (verification?.warnings && verification.warnings.length > 0) {
					toast.warning({
						id: "ingest:verification-warnings",
						title: "Workbook Warnings",
						description: verification.warnings.join(" · "),
					});
				}
			}
		},
		[
			patchItem,
			setCompleteIngest,
			setRefreshHistory,
			setRefreshAtRisk,
			setRefreshStudentsVsAtRisk,
			setRefreshScoreBands,
			setRefreshComputationRuns,
		],
	);

	// Shared failure path for upload, poll and save. `mismatches` renders the
	// section-mismatch panel instead of the plain error notice.
	const failJob = useCallback(
		(
			message: string,
			opts: { mismatches?: string[]; status?: number } = {},
		) => {
			patchItem({ status: "error", error: message });
			setFailIngest(message);
			setRefreshHistory();

			if (opts.mismatches) {
				setMismatchError({ message, mismatches: opts.mismatches });
				toastError({
					scope: "ingest:section-mismatch",
					title: "Section Mismatch",
					description: message,
				});
			} else {
				setMismatchError(null);
				toastError({
					status: opts.status,
					scope: "ingest",
					title: "Upload Failed",
					description: message,
				});
			}
		},
		[patchItem, setFailIngest, setRefreshHistory],
	);

	// Poll the ETL job while it is `processing`
	useEffect(() => {
		if (!jobId || status !== "processing") return;

		let disposed = false;
		const currentSectionId = sectionAtUpload;

		const interval = setInterval(async () => {
			try {
				const res = await api.get<StatusResponse>(
					`/ingest/upload/${jobId}/status`,
					{ query: { classSectionId: currentSectionId } },
				);

				if (disposed) return;

				if (res.status === "ready" && res.preview) {
					// NOTE: nothing was written server-side — the Save/Re-upload step
					// takes over (the status flip stops this effect).
					patchItem({ status: "success", progress: 100 });
					setMarkReview(res.preview);
				} else if (res.status === "completed") {
					completeJob(res);
				} else if (res.status === "failed") {
					const isMismatch = res.error?.error_type === "SectionMismatchError";
					const message = res.error?.message || "Processing failed.";

					failJob(
						message,
						isMismatch
							? { mismatches: res.error?.verification?.mismatches ?? [message] }
							: {},
					);
				}
				// If 'queued' or 'running', keep polling.
			} catch (error) {
				if (disposed) return;
				let message = "An unexpected error occurred while polling.";
				let errStatus: number | undefined;

				if (isApiError(error)) {
					errStatus = error.status;
					if (error.status === 400) {
						message =
							error.payload?.error ||
							error.payload?.message ||
							"Class section does not match the section bound to this upload job.";
					} else if (error.status === 404) {
						message =
							error.payload?.error ||
							error.payload?.message ||
							"Selected class section was not found.";
					} else {
						message = `Polling failed (status ${error.status}): ${
							error.payload?.error || error.payload?.message || error.message
						}`;
					}
				}

				failJob(message, { status: errStatus });
			}
		}, POLL_INTERVAL_MS);

		return () => {
			disposed = true;
			clearInterval(interval);
		};
	}, [jobId, status, patchItem, completeJob, failJob, setMarkReview]);

	const runAutoDetect = useCallback(
		async (targetFile?: File) => {
			const candidate = targetFile ?? file;
			if (!candidate || autoDetecting || isWorking) return;

			setAutoDetecting(true);
			try {
				const previewRes = await api.upload<AutoPreviewResponse>(
					"/ingest/auto-preview",
					candidate,
					{},
				);
				setAutoPreviewData(previewRes);
				const summary = previewRes.setup_automation_summary;
				toast.success({
					id: "ingest:auto-detect",
					title: "SETUP Sheet Detected",
					description: summary
						? `${summary.detected_course_code ?? "Course"} · ${summary.clo_count} CLOs · ${summary.auto_mapped_plo_pairs_count} CLO-PLO mappings`
						: `${previewRes.students} students · ${previewRes.rows} attainment rows`,
				});
			} catch (error) {
				const message = isApiError(error)
					? error.payload?.error || error.payload?.message || error.message
					: "Failed to inspect workbook SETUP sheet.";
				toastError({
					status: isApiError(error) ? error.status : undefined,
					scope: "ingest:auto-detect",
					title: "Auto-Detect Failed",
					description: message,
				});
			} finally {
				setAutoDetecting(false);
			}
		},
		[file, autoDetecting, isWorking],
	);

	function handleAutoDetect() {
		return runAutoDetect();
	}

	const handleFilesAdded = useCallback(
		(_added: FileUploadItem[], files: File[]) => {
			const picked = files[0];
			if (picked && isValidFile(picked)) {
				void runAutoDetect(picked);
			}
		},
		[runAutoDetect],
	);

	async function startUploadTo(
		endpoint: "/ingest/upload" | "/ingest/upload-auto",
	) {
		if (!file || !classSectionId.trim()) return;

		setSectionAtUpload(classSectionId.trim());
		setStartUpload();
		setVerificationResult(null);
		setMismatchError(null);
		patchItem({ status: "uploading", error: undefined });

		try {
			const { jobId: nextJobId } = await api.upload<{ jobId: string }>(
				endpoint,
				file,
				{ classSectionId: classSectionId.trim() },
			);
			// Hand off to the polling effect above.
			setMarkProcessing(nextJobId);
		} catch (error) {
			let message = "An unexpected error occurred during upload.";
			let errStatus: number | undefined;

			if (isApiError(error)) {
				errStatus = error.status;
				if (error.status === 400) {
					message =
						error.payload?.error ||
						error.payload?.message ||
						"Invalid upload parameters.";
				} else if (error.status === 404) {
					message =
						error.payload?.error ||
						error.payload?.message ||
						"Selected class section was not found. Please verify the section exists.";
				} else {
					message = `Upload failed (status ${error.status}): ${
						error.payload?.error || error.payload?.message || error.message
					}`;
				}
			}

			failJob(message, { status: errStatus });
			console.error(error);
		}
	}

	function handleUpload() {
		return startUploadTo("/ingest/upload");
	}

	function handleUploadAuto() {
		return startUploadTo("/ingest/upload-auto");
	}

	// Saves the reviewed job — the backend writes the DB rows exactly once.
	async function handleSave() {
		if (!jobId || !sectionAtUpload) return;

		const jobToSave = jobId;
		setMarkSaving();
		setVerificationResult(null);
		setMismatchError(null);

		try {
			const res = await api.post<StatusResponse>(
				`/ingest/upload/${jobToSave}/save`,
				{ classSectionId: sectionAtUpload },
			);

			if (res.status === "completed") {
				completeJob(res);
			} else if (res.status === "failed") {
				const isMismatch = res.error?.error_type === "SectionMismatchError";
				const message = res.error?.message || "Saving failed.";

				failJob(
					message,
					isMismatch
						? { mismatches: res.error?.verification?.mismatches ?? [message] }
						: {},
				);
			} else {
				// Still running server-side (e.g. another save in flight) — poll it out.
				setMarkProcessing(jobToSave);
			}
		} catch (error) {
			let message = "An unexpected error occurred while saving.";
			let errStatus: number | undefined;

			if (isApiError(error)) {
				errStatus = error.status;
				if (error.status === 400 || error.status === 404) {
					message =
						error.payload?.error || error.payload?.message || error.message;
				} else {
					message = `Save failed (status ${error.status}): ${
						error.payload?.error || error.payload?.message || error.message
					}`;
				}
			}

			failJob(message, { status: errStatus });
			console.error(error);
		}
	}

	function isValidFile(uploadedFile: File) {
		const ext = `.${uploadedFile.name.split(".").pop()?.toLowerCase() ?? ""}`;
		return (
			ALLOWED_EXTENSIONS.includes(ext) ||
			ALLOWED_MIME.includes(uploadedFile.type)
		);
	}

	const isUploading = status === "uploading";
	const progressLabel =
		status === "saving"
			? "Saving class record…"
			: isUploading
				? "Uploading class record…"
				: "Processing class record…";
	const buttonText =
		status === "uploading"
			? "Uploading..."
			: status === "processing"
				? "Processing..."
				: "Upload & Process";

	const isUploadDisabled = isWorking || !file || !classSectionId.trim();
	const wizardSteps = [
		{ id: 1 as const, label: "Select Section & Template" },
		{ id: 2 as const, label: "Upload & Auto-Detect" },
		{ id: 3 as const, label: "Review Metrics & Save" },
	];

	return (
		<section className="mx-auto w-full max-w-5xl space-y-6">
			{/* Class section comes from the Academic Context picker. */}
			{!classSectionId ? <ContextRequired scope="class-section" /> : null}

			<div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
				{/* 3-Step Horizontal Stepper */}
				<nav
					aria-label="Class record upload steps"
					className="bg-background border-b border-border px-6 py-4"
				>
					<ol className="flex flex-wrap items-center gap-2">
						{wizardSteps.map((step, index) => {
							const isCurrent = wizardStep === step.id;
							const isDone =
								wizardStep > step.id ||
								(step.id === 3 && status === "completed");
							return (
								<li className="flex items-center gap-2" key={step.id}>
									<button
										type="button"
										onClick={() => setWizardStep(step.id)}
										className={`inline-flex items-center gap-2 rounded-2xl border px-3 py-1.5 text-xs font-medium transition-colors ${
											isCurrent
												? "border-primary bg-primary text-primary-foreground shadow-xs"
												: isDone
													? "border-success/30 bg-success/10 text-success hover:bg-success/20"
													: "hover:bg-background border-border bg-card text-muted-foreground"
										}`}
									>
										<span
											className={`inline-flex size-5 items-center justify-center rounded-full text-xs font-semibold ${
												isCurrent
													? "bg-primary-foreground/20 text-primary-foreground"
													: isDone
														? "bg-success text-success-foreground"
														: "bg-background"
											}`}
										>
											{isDone ? <CheckIcon className="size-3" /> : step.id}
										</span>
										<span>{step.label}</span>
									</button>
									{index < wizardSteps.length - 1 ? (
										<span
											aria-hidden="true"
											className="bg-background hidden h-px w-6 sm:inline-block"
										/>
									) : null}
								</li>
							);
						})}
					</ol>
				</nav>

				<div className="space-y-6 p-6">
					{/* STEP 1: Select Section & Template */}
					{wizardStep === 1 && (
						<div className="space-y-6">
							<div className="space-y-1">
								<h3 className="text-base font-semibold text-foreground">
									1. Confirm Section &amp; Download F01 Template
								</h3>
								<p className="text-sm text-muted-foreground">
									Verify your active class section and download the pre-filled
									F01 class record workbook before entering or pasting student
									scores.
								</p>
							</div>

							{selectedSection ? (
								<dl className="bg-background grid grid-cols-1 gap-4 rounded-2xl border border-border p-4 sm:grid-cols-2 lg:grid-cols-4">
									<div>
										<dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
											Course
										</dt>
										<dd className="mt-1 text-sm font-semibold text-foreground">
											{selectedSection.course.code} —{" "}
											{selectedSection.course.title}
										</dd>
									</div>
									<div>
										<dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
											Section
										</dt>
										<dd className="mt-1 text-sm font-semibold text-foreground">
											{selectedSection.sectionCode}
										</dd>
									</div>
									<div>
										<dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
											Term
										</dt>
										<dd className="mt-1 text-sm font-medium text-foreground">
											{selectedSection.term.schoolYear} ·{" "}
											{selectedSection.term.semester}
										</dd>
									</div>
									<div>
										<dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
											Instructor
										</dt>
										<dd className="mt-1 text-sm font-medium text-foreground">
											{selectedSection.faculty?.name ?? "Assigned faculty"}
										</dd>
									</div>
								</dl>
							) : null}

							<div className="bg-background flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border p-5">
								<div className="flex items-start gap-3">
									<div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-info/10 text-info">
										<FileSpreadsheet className="size-5" />
									</div>
									<div className="space-y-1">
										<p className="text-sm font-semibold text-foreground">
											Pre-Configured F01 Class Record Workbook
										</p>
										<p className="text-xs text-muted-foreground">
											Includes approved CLOs, CLO–PLO mapping in{" "}
											<span className="font-medium text-foreground">SETUP</span>,
											and roster structure in{" "}
											<span className="font-medium text-foreground">RECORD</span>
											.
										</p>
									</div>
								</div>
								<Button
									type="button"
									variant="outline"
									disabled={
										!classSectionId.trim() || downloadingTemplate || isWorking
									}
									onClick={() => void handleDownloadTemplate()}
								>
									<Download className="mr-1.5 size-4" />
									{downloadingTemplate
										? "Preparing…"
										: "Download Pre-Filled Class Record (.xlsx)"}
								</Button>
							</div>

							<div className="flex items-center justify-between border-t border-border pt-4">
								<span className="text-xs text-muted-foreground">
									Already have a filled workbook ready? Continue directly to
									upload.
								</span>
								<Button type="button" onClick={() => setWizardStep(2)}>
									Next: Upload Workbook
									<ChevronRight className="ml-1.5 size-4" />
								</Button>
							</div>
						</div>
					)}

					{/* STEP 2: Upload & Auto-Detect */}
					{wizardStep === 2 && (
						<div className="space-y-5">
							<div className="space-y-1">
								<h3 className="text-base font-semibold text-foreground">
									2. Upload Workbook &amp; Auto-Detect SETUP
								</h3>
								<p className="text-sm text-muted-foreground">
									Drop your completed class record workbook below. SETUP
									metadata and CLO–PLO mappings are detected automatically upon
									selection.
								</p>
							</div>

							<FileUpload
								accept=".csv,.tsv,.xls,.xlsx"
								validateFile={isValidFile}
								value={items}
								variant="default"
								onValueChange={handleFilesChange}
								onFilesAdded={handleFilesAdded}
								maxFiles={1}
								title="Drop your class record workbook here"
								description="Supports .xlsx, .xls, .csv, or .tsv class record sheets"
								disabled={isWorking}
								onRetry={handleUpload}
								onRemove={handleResetFile}
								classNames={{
									dropzone:
										"border-2 border-dashed border-input bg-background hover:border-primary/60 hover:bg-primary/5 rounded-2xl p-8 transition-colors",
								}}
							/>

							{autoDetecting && (
								<div className="flex items-center gap-2 rounded-2xl border border-info/30 bg-info/10 px-4 py-3 text-xs font-medium text-info">
									<Sparkles className="size-4 animate-pulse" />
									Inspecting workbook SETUP sheet and CLO–PLO mappings…
								</div>
							)}

							{/* Zero-Typing SETUP Auto-Detect Preview Panel */}
							{autoPreviewData && (
								<div className="space-y-4 rounded-2xl border border-info/30 bg-info/10 p-5 text-sm">
									<div className="flex flex-wrap items-start justify-between gap-3">
										<div className="flex items-center gap-2 font-semibold text-foreground">
											<Sparkles className="text-primary size-4" />
											Auto-Detected from SETUP Sheet
										</div>

										{autoPreviewData.matchedSection &&
											autoPreviewData.matchedSection.id !== classSectionId && (
												<Button
													size="sm"
													variant="outline"
													onClick={() => {
														if (!autoPreviewData.matchedSection) return;
														setSectionContext({
															...autoPreviewData.matchedSection,
															faculty: null,
														});
														toast.success({
															title: "Class Section Selected",
															description: `Bound context to ${autoPreviewData.matchedSection.course.code} (${autoPreviewData.matchedSection.sectionCode})`,
														});
													}}
												>
													Apply Matched Section (
													{autoPreviewData.matchedSection.course.code} ·{" "}
													{autoPreviewData.matchedSection.sectionCode})
												</Button>
											)}
									</div>

									<dl className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3">
										<div>
											<dt className="text-xs font-medium text-muted-foreground">
												Course &amp; Title
											</dt>
											<dd className="mt-0.5 text-sm font-medium text-foreground">
												{[
													autoPreviewData.setup_automation_summary
														?.detected_course_code ??
														autoPreviewData.setup?.course_code,
													autoPreviewData.setup_automation_summary
														?.detected_course_title ??
														autoPreviewData.setup?.course_title,
												]
													.filter(Boolean)
													.join(" — ") || "—"}
											</dd>
										</div>
										<div>
											<dt className="text-xs font-medium text-muted-foreground">
												Section &amp; Term
											</dt>
											<dd className="mt-0.5 text-sm font-medium text-foreground">
												{[
													autoPreviewData.setup_automation_summary
														?.detected_section ?? autoPreviewData.section?.code,
													autoPreviewData.setup_automation_summary
														?.detected_program ??
														autoPreviewData.section?.program,
													autoPreviewData.setup?.term ??
														autoPreviewData.header.term,
												]
													.filter(Boolean)
													.join(" · ") || "—"}
											</dd>
										</div>
										<div>
											<dt className="text-xs font-medium text-muted-foreground">
												Instructor
											</dt>
											<dd className="mt-0.5 text-sm font-medium text-foreground">
												{autoPreviewData.setup_automation_summary
													?.detected_instructor_name ??
													autoPreviewData.setup?.faculty_name ??
													autoPreviewData.header.instructor ??
													"—"}
											</dd>
										</div>
									</dl>

									<dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
										<ReviewStat
											label="Students"
											value={autoPreviewData.students}
										/>
										<ReviewStat
											label="At-Risk Students"
											value={
												autoPreviewData.atRiskStudentsCount ??
												autoPreviewData.atRisk
											}
											hint={`${autoPreviewData.atRiskFlagsCount ?? autoPreviewData.atRisk} CLO flags`}
										/>
										<ReviewStat
											label="CLO Attainment Rate"
											value={`${(autoPreviewData.cloAttainmentRatePct ?? 0).toFixed(1)}%`}
											hint="% of assessed students meeting CLO target (default ≥70%)"
										/>
										<ReviewStat
											label="SETUP CLOs"
											value={
												autoPreviewData.setup_automation_summary?.clo_count ?? 0
											}
										/>
										<ReviewStat
											label="CLO–PLO Pairs"
											value={
												autoPreviewData.setup_automation_summary
													?.auto_mapped_plo_pairs_count ?? 0
											}
										/>
									</dl>

									{autoPreviewData.setup_clos.length > 0 && (
										<div className="overflow-x-auto rounded-2xl border border-border bg-card">
											<table className="w-full text-left text-xs">
												<thead className="bg-background border-b border-border text-muted-foreground">
													<tr>
														<th className="px-3 py-2 font-medium">CLO</th>
														<th className="px-3 py-2 font-medium">Statement</th>
														<th className="px-3 py-2 font-medium">
															Bloom&apos;s
														</th>
														<th className="px-3 py-2 font-medium">
															Mapped PLO(s)
														</th>
														<th className="px-3 py-2 font-medium">Target</th>
													</tr>
												</thead>
												<tbody className="divide-y divide-slate-100">
													{autoPreviewData.setup_clos.map((clo) => (
														<tr key={clo.clo_code}>
															<td className="px-3 py-2 font-medium text-foreground">
																{clo.clo_code}
															</td>
															<td className="px-3 py-2 text-foreground">
																{clo.clo_statement || "—"}
															</td>
															<td className="px-3 py-2 text-foreground">
																{clo.blooms_level || "—"}
															</td>
															<td className="px-3 py-2 text-foreground">
																{clo.mapped_plos.length > 0
																	? clo.mapped_plos.join(", ")
																	: "—"}
															</td>
															<td className="px-3 py-2 text-foreground">
																{clo.target_pct != null
																	? `${clo.target_pct}%`
																	: "—"}
															</td>
														</tr>
													))}
												</tbody>
											</table>
										</div>
									)}

									<IdentityWarningsBanner
										warnings={autoPreviewData.identity_warnings}
									/>
									<F01VariancesBanner
										variances={autoPreviewData.f01Variances}
									/>
								</div>
							)}

							{/* Mismatch Alert Box */}
							{mismatchError && (
								<div className="border-destructive/30 bg-destructive/10 dark:bg-destructive/20 rounded-2xl border p-4 text-sm">
									<div className="flex items-start justify-between gap-3">
										<div className="flex items-start gap-2.5">
											<AlertCircle className="text-destructive mt-0.5 size-5 shrink-0" />
											<div className="space-y-1">
												<p className="text-foreground font-semibold">
													Section Verification Mismatch
												</p>
												<p className="text-muted-foreground">
													{mismatchError.message}
												</p>
												{mismatchError.mismatches.length > 0 && (
													<ul className="text-muted-foreground list-inside list-disc pt-1 text-xs">
														{mismatchError.mismatches.map((m, idx) => (
															<li key={idx}>{m}</li>
														))}
													</ul>
												)}
												<p className="text-muted-foreground pt-2 text-xs">
													<span className="text-foreground font-medium">
														Hint:
													</span>{" "}
													Check that you selected the right section, or upload
													the correct workbook.
												</p>
											</div>
										</div>
										<Button
											variant="outline"
											size="sm"
											onClick={handleResetFile}
											className="shrink-0 text-xs"
										>
											<X className="mr-1 size-3.5" />
											Reset file
										</Button>
									</div>
								</div>
							)}

							{/* Processing Progress */}
							{isWorking && (
								<div className="flex justify-center py-2">
									<Field className="w-full max-w-sm">
										<Progress
											indeterminate
											className="flex items-center justify-center"
										>
											<FieldLabel>{progressLabel}</FieldLabel>
											<ProgressValue />
										</Progress>
									</Field>
								</div>
							)}

							{/* Step 2 Footer */}
							<div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
								<div className="flex flex-wrap items-center gap-2">
									<Button
										type="button"
										variant="outline"
										onClick={() => setWizardStep(1)}
									>
										<ChevronLeft className="mr-1.5 size-4" />
										Previous
									</Button>
									{file && !isWorking ? (
										<Button
											type="button"
											variant="outline"
											onClick={() => void handleAutoDetect()}
											isLoading={autoDetecting}
											disabled={autoDetecting}
										>
											<Sparkles className="mr-1.5 size-4" />
											Re-scan SETUP
										</Button>
									) : null}
								</div>

								{isMounted && !isWorking ? (
									<div className="flex flex-wrap items-center gap-2">
										{status === "review" || status === "completed" ? (
											<Button type="button" onClick={() => setWizardStep(3)}>
												Continue to Review &amp; Save
												<ChevronRight className="ml-1.5 size-4" />
											</Button>
										) : (
											<>
												<Button
													type="button"
													variant="outline"
													onClick={handleUploadAuto}
													disabled={isUploadDisabled || autoDetecting}
												>
													<Sparkles className="mr-1.5 size-4" />
													Upload via SETUP Auto-Map
												</Button>
												<Button
													type="button"
													onClick={handleUpload}
													disabled={isUploadDisabled}
												>
													{buttonText}
													<ChevronRight className="ml-1.5 size-4" />
												</Button>
											</>
										)}
									</div>
								) : null}
							</div>
						</div>
					)}

					{/* STEP 3: Review Metrics & Save */}
					{wizardStep === 3 && (
						<div className="space-y-5">
							<div className="space-y-1">
								<h3 className="text-base font-semibold text-foreground">
									3. Review Metrics &amp; Save Records
								</h3>
								<p className="text-sm text-muted-foreground">
									Confirm computed CLO attainment metrics and section
									verification before committing records to the database.
								</p>
							</div>

							{status === "completed" ? (
								<div className="space-y-4 rounded-2xl border border-success/30 bg-success/10 p-5">
									<div className="flex items-start gap-3">
										<CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
										<div className="space-y-1">
											<p className="text-sm font-semibold text-success">
												Attainment Records Saved
											</p>
											{persistenceSummary ? (
												<p className="text-xs text-success">
													{persistenceSummary.studentsProcessed} students
													processed · {persistenceSummary.cloAttainmentsCreated}{" "}
													CLO records saved ·{" "}
													{persistenceSummary.atRiskFlagsCreated} at-risk
													students flagged
												</p>
											) : (
												<p className="text-xs text-success">
													Class record attainments are persisted and available
													in your dashboard reports.
												</p>
											)}
										</div>
									</div>

									{verificationResult?.status === "unverified" && (
										<div className="border-warning/30 bg-warning/10 rounded-2xl border p-3 text-xs">
											<p className="font-semibold text-foreground">
												Uploaded Without Verification
											</p>
											<p className="mt-0.5 text-foreground">
												The workbook section could not be verified. Records were
												saved under the selected section.
											</p>
										</div>
									)}

									{verificationResult?.warnings &&
										verificationResult.warnings.length > 0 && (
											<div className="border-warning/30 bg-warning/10 rounded-2xl border p-3 text-xs">
												<p className="flex items-center gap-1.5 font-semibold text-foreground">
													<AlertTriangle className="text-warning size-4" />
													Workbook Warnings
												</p>
												<ul className="mt-1 list-inside list-disc space-y-0.5 text-foreground">
													{verificationResult.warnings.map((w, idx) => (
														<li key={idx}>{w}</li>
													))}
												</ul>
											</div>
										)}

									<div className="flex flex-wrap items-center justify-between gap-3 border-t border-success/30 pt-3">
										<Button
											type="button"
											variant="outline"
											onClick={() => setWizardStep(2)}
										>
											<ChevronLeft className="mr-1.5 size-4" />
											Previous
										</Button>
										<Button
											type="button"
											onClick={() => {
												handleResetFile();
												setWizardStep(1);
											}}
										>
											<RotateCcw className="mr-1.5 size-4" />
											Upload Another Workbook
										</Button>
									</div>
								</div>
							) : status === "review" && preview ? (
								<div className="bg-background space-y-4 rounded-2xl border border-border p-5 text-sm">
									<div className="space-y-1">
										<p className="flex items-center gap-2 font-semibold text-foreground">
											<CheckCircle2 className="text-success size-5" />
											Ready to save
										</p>
										<p className="text-xs text-muted-foreground">
											Parsed class record — nothing is written until you save
											it.
										</p>
										{preview.setup &&
											(preview.setup.course_code ||
												preview.setup.term ||
												preview.setup.faculty_name) && (
												<p className="text-xs font-medium text-foreground">
													{[
														preview.setup.course_code,
														preview.setup.term,
														preview.setup.faculty_name,
													]
														.filter(Boolean)
														.join(" · ")}
												</p>
											)}
									</div>

									{/* Parsed counts */}
									<dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
										<ReviewStat label="Students" value={preview.students} />
										<ReviewStat label="CLO rows" value={preview.rows} />
										<ReviewStat
											label="At-Risk Students"
											value={preview.atRiskStudentsCount ?? preview.atRisk}
											hint={`${preview.atRiskFlagsCount ?? preview.atRisk} CLO flags`}
										/>
										<ReviewStat
											label="CLO Attainment Rate"
											value={`${(preview.cloAttainmentRatePct ?? 0).toFixed(1)}%`}
											hint="% of assessed students meeting CLO target (default ≥70%)"
										/>
									</dl>

									{/* Verification outcome — the same rule the save enforces */}
									{preview.verification.status === "mismatch" ? (
										<div className="border-destructive/30 bg-destructive/10 dark:bg-destructive/20 rounded-2xl border p-3">
											<p className="text-foreground flex items-center gap-2 font-semibold">
												<AlertCircle className="text-destructive size-4" />
												Section mismatch — saving is blocked
											</p>
											<ul className="text-muted-foreground mt-1 list-inside list-disc text-xs">
												{preview.verification.mismatches.map((m, idx) => (
													<li key={idx}>{m}</li>
												))}
											</ul>
										</div>
									) : preview.verification.status === "unverified" ? (
										<p className="text-muted-foreground flex items-center gap-2 text-xs">
											<Info className="text-warning size-4 shrink-0" />
											Workbook section could not be verified — it will be saved
											under the selected section.
										</p>
									) : (
										<p className="text-success flex items-center gap-2 text-xs">
											<CheckCircle2 className="size-4 shrink-0" />
											Workbook section matches the selected section.
										</p>
									)}

									{preview.verification.warnings.length > 0 && (
										<ul className="text-muted-foreground list-inside list-disc space-y-0.5 text-xs">
											{preview.verification.warnings.map((w, idx) => (
												<li key={idx}>{w}</li>
											))}
										</ul>
									)}

									{preview.setup_automation_summary && (
										<p className="text-primary text-xs font-medium">
											SETUP Auto-Mapping:{" "}
											{preview.setup_automation_summary.clo_count} CLOs &middot;{" "}
											{
												preview.setup_automation_summary
													.auto_mapped_plo_pairs_count
											}{" "}
											CLO–PLO pairs extracted
										</p>
									)}

									<IdentityWarningsBanner
										warnings={preview.identity_warnings}
									/>
									<F01VariancesBanner
										variances={preview.f01Variances}
										newClos={preview.newClos}
									/>

									<div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
										<Button
											type="button"
											variant="outline"
											onClick={() => setWizardStep(2)}
											disabled={isWorking}
										>
											<ChevronLeft className="mr-1.5 size-4" />
											Previous
										</Button>
										<div className="flex flex-wrap items-center gap-2">
											<Button
												type="button"
												variant="outline"
												disabled={isWorking}
												onClick={() => {
													handleResetFile();
													setWizardStep(2);
												}}
											>
												<RotateCcw className="mr-1.5 size-4" />
												Discard
											</Button>
											<Button
												type="button"
												onClick={handleSave}
												disabled={
													preview.verification.status === "mismatch" ||
													isWorking
												}
											>
												<CheckCircle2 className="mr-1.5 size-4" />
												Save Attainment Records
											</Button>
										</div>
									</div>
								</div>
							) : isWorking ? (
								<div className="bg-background flex flex-col items-center gap-4 rounded-2xl border border-border py-10">
									<Field className="w-full max-w-sm">
										<Progress
											indeterminate
											className="flex items-center justify-center"
										>
											<FieldLabel>{progressLabel}</FieldLabel>
											<ProgressValue />
										</Progress>
									</Field>
								</div>
							) : (
								<div className="bg-background flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-input px-6 py-10 text-center">
									<FileSpreadsheet className="size-8 text-muted-foreground" />
									<div className="space-y-1">
										<p className="text-sm font-semibold text-foreground">
											No Parsed Workbook Ready Yet
										</p>
										<p className="text-xs text-muted-foreground">
											Upload and process a class record in Step 2 to review
											attainment metrics before saving.
										</p>
									</div>
									<Button
										type="button"
										variant="outline"
										onClick={() => setWizardStep(2)}
									>
										<ChevronLeft className="mr-1.5 size-4" />
										Go to Step 2
									</Button>
								</div>
							)}
						</div>
					)}
				</div>
			</div>
		</section>
	);
}
