"use client";

import { useAtom, useAtomValue, useSetAtom } from "jotai";
import {
	AlertCircle,
	AlertTriangle,
	CheckCircle2,
	CheckIcon,
	ChevronDown,
	ChevronRight,
	Download,
	FileSpreadsheet,
	Info,
	RotateCcw,
	Sparkles,
	X,
} from "lucide-react";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import { AddClassSectionDialog } from "@/components/dashboard/add-class-section-dialog";
import { ContextRequired } from "@/components/forms/context-required";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Progress, ProgressValue } from "@/components/ui/progress";
import { toast, toastError } from "@/components/ui/toast";
import {
	FileUpload,
	type FileUploadItem,
} from "@/components/upload/file-upload";
import { api, isApiError } from "@/lib/api-client";
import { buildSetupDiff } from "@/lib/ingest/setup-diff";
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
	type SetupBaselineClo,
	type SetupCloDefinition,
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

const F01_FIELD_LABELS: Record<
	"clo_statement" | "blooms_level" | "target_pct",
	string
> = {
	clo_statement: "Statement",
	blooms_level: "Bloom's level",
	target_pct: "Target %",
};

/** Narrows a variance list to one kind so each group renders typed items. */
function f01VariancesOfKind<K extends F01Variance["kind"]>(
	variances: F01Variance[],
	kind: K,
): Extract<F01Variance, { kind: K }>[] {
	return variances.filter(
		(v): v is Extract<F01Variance, { kind: K }> => v.kind === kind,
	);
}

/** One titled block inside the F01 banner. */
function F01Group({
	title,
	count,
	children,
}: {
	title: string;
	count: number;
	children: ReactNode;
}) {
	return (
		<div className="bg-background/70 space-y-1 rounded-lg border p-2">
			<p className="font-medium">
				{title}{" "}
				<span className="text-muted-foreground font-normal">({count})</span>
			</p>
			{children}
		</div>
	);
}

const F01_CHIP = "bg-background rounded-md border px-1.5 py-0.5 font-medium";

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
	const list = variances ?? [];
	const added = f01VariancesOfKind(list, "clo_added");
	const removed = f01VariancesOfKind(list, "clo_removed");
	const changed = f01VariancesOfKind(list, "clo_changed");
	const mappingAdded = f01VariancesOfKind(list, "mapping_added");
	const mappingRemoved = f01VariancesOfKind(list, "mapping_removed");
	const hasVariances = list.length > 0;
	const hasNewClos = Boolean(newClos && newClos.length > 0);
	if (!hasVariances && !hasNewClos) return null;

	const f01Value = (
		field: "clo_statement" | "blooms_level" | "target_pct",
		value: string | number | null,
	) =>
		value == null
			? "not set"
			: field === "target_pct"
				? `${value}%`
				: String(value);

	return (
		<div
			className={`space-y-3 rounded-2xl border p-3 text-xs ${
				hasVariances
					? "border-warning/30 bg-warning/10 dark:bg-warning/20"
					: "border-info/30 bg-info/10 dark:bg-info/20"
			}`}
		>
			{hasVariances ? (
				<>
					<div className="space-y-0.5">
						<p className="text-foreground flex items-center gap-1.5 font-semibold">
							<AlertTriangle className="text-warning size-4 shrink-0" />
							Workbook SETUP differs from the approved F01 ({list.length})
						</p>
						<p className="text-muted-foreground">
							F01 is the course&apos;s approved CLO list and CLO–PLO map. These
							differences are flagged for Program Chair review/approval and do
							not replace it until approved.
						</p>
					</div>

					<div className="grid gap-2 sm:grid-cols-2">
						{added.length > 0 ? (
							<F01Group title="CLOs only in workbook" count={added.length}>
								<div className="flex flex-wrap gap-1">
									{added.map((v) => (
										<span key={v.cloCode} className={F01_CHIP}>
											{v.cloCode}
										</span>
									))}
								</div>
							</F01Group>
						) : null}
						{removed.length > 0 ? (
							<F01Group
								title="CLOs only in approved F01"
								count={removed.length}
							>
								<div className="flex flex-wrap gap-1">
									{removed.map((v) => (
										<span key={v.cloCode} className={F01_CHIP}>
											{v.cloCode}
										</span>
									))}
								</div>
							</F01Group>
						) : null}
						{changed.length > 0 ? (
							<F01Group title="Changed CLO details" count={changed.length}>
								<ul className="space-y-0.5">
									{changed.map((v, idx) => (
										<li
											key={`${v.cloCode}-${v.field}-${idx}`}
											className="flex flex-wrap items-center gap-1"
										>
											<span className="font-medium">{v.cloCode}</span>
											<span className="text-muted-foreground">
												{F01_FIELD_LABELS[v.field]}:
											</span>
											<span className="text-muted-foreground line-through">
												{f01Value(v.field, v.baseline)}
											</span>
											<span aria-hidden>→</span>
											<span className="font-medium">
												{f01Value(v.field, v.uploaded)}
											</span>
										</li>
									))}
								</ul>
							</F01Group>
						) : null}
						{mappingAdded.length > 0 || mappingRemoved.length > 0 ? (
							<div className="space-y-2">
								{mappingAdded.length > 0 ? (
									<F01Group
										title="New CLO–PLO mappings"
										count={mappingAdded.length}
									>
										<div className="flex flex-wrap gap-1">
											{mappingAdded.map((v) => (
												<span
													key={`${v.cloCode}-${v.ploCode}`}
													className={F01_CHIP}
												>
													{v.cloCode} → {v.ploCode}
												</span>
											))}
										</div>
									</F01Group>
								) : null}
								{mappingRemoved.length > 0 ? (
									<F01Group
										title="Removed CLO–PLO mappings"
										count={mappingRemoved.length}
									>
										<div className="flex flex-wrap gap-1">
											{mappingRemoved.map((v) => (
												<span
													key={`${v.cloCode}-${v.ploCode}`}
													className={F01_CHIP}
												>
													{v.cloCode} → {v.ploCode}
												</span>
											))}
										</div>
									</F01Group>
								) : null}
							</div>
						) : null}
					</div>
				</>
			) : null}

			{hasNewClos ? (
				<div className="bg-background/70 space-y-1 rounded-lg border p-2">
					<p className={hasVariances ? "font-medium" : "font-semibold"}>
						New CLO codes in workbook{" "}
						<span className="text-muted-foreground font-normal">
							({newClos!.length})
						</span>
					</p>
					<div className="flex flex-wrap gap-1">
						{newClos!.map((c) => (
							<span key={c.cloCode} className={F01_CHIP}>
								{c.cloCode}
								<span className="text-muted-foreground"> · {c.rows} rows</span>
							</span>
						))}
					</div>
					<p className="text-muted-foreground">
						Created for the course on save.
					</p>
				</div>
			) : null}
		</div>
	);
}

/** Git-style diff of the approved F01 against the uploaded SETUP CLO list. */
function SetupDiffSection({
	baselineClos,
	uploadedClos,
}: {
	baselineClos?: SetupBaselineClo[];
	uploadedClos?: SetupCloDefinition[] | null;
}) {
	const diff = useMemo(
		() => buildSetupDiff(baselineClos ?? [], uploadedClos ?? []),
		[baselineClos, uploadedClos],
	);
	// NOTE: no uploaded CLO list means the workbook carried no SETUP master list.
	if (
		!baselineClos ||
		!Array.isArray(uploadedClos) ||
		diff.hunks.length === 0
	) {
		return null;
	}

	return (
		<details className="border-border bg-background/60 rounded-xl border text-xs">
			<summary className="text-foreground cursor-pointer px-3 py-2 font-medium">
				SETUP diff — approved F01 → uploaded ({diff.hunks.length} changed
				{diff.unchanged > 0 ? `, ${diff.unchanged} unchanged` : ""})
			</summary>
			<div className="space-y-2 border-t px-3 py-2 font-mono">
				{diff.hunks.map((hunk) => (
					<div key={hunk.cloCode} className="space-y-0.5">
						<p className="text-muted-foreground font-semibold">
							{hunk.cloCode}
						</p>
						{hunk.lines.map((line, idx) => (
							<p
								key={`${line.type}-${idx}`}
								className={`rounded px-1.5 py-0.5 ${
									line.type === "add"
										? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
										: "bg-destructive/10 text-destructive"
								}`}
							>
								{line.type === "add" ? "+" : "-"} {line.text}
							</p>
						))}
					</div>
				))}
			</div>
		</details>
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
	onContinueToCar,
}: {
	initialStep?: 1 | 2 | 3;
	onContinueToCar?: () => void;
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
	const [templateDownloaded, setTemplateDownloaded] = useState(false);
	const [autoPreviewData, setAutoPreviewData] =
		useState<AutoPreviewResponse | null>(null);
	const [addSectionOpen, setAddSectionOpen] = useState(false);
	// NOTE: default on — the SETUP import is additive; off uses the course's stored CLOs.
	const [importSetup, setImportSetup] = useState(true);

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
				: 2),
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

	// NOTE: the workbook belongs to another existing section → block this upload.
	const matchedElsewhere =
		!!autoPreviewData?.matchedSection &&
		autoPreviewData.matchedSection.id !== classSectionId;

	// Prefill for the "new section" path: the workbook matched nothing.
	const newSectionPrefill = useMemo(() => {
		if (!autoPreviewData || autoPreviewData.matchedSection) return null;
		const summary = autoPreviewData.setup_automation_summary;
		return {
			sectionCode:
				summary?.detected_section ?? autoPreviewData.section?.code ?? "",
			courseCode:
				summary?.detected_course_code ??
				autoPreviewData.setup?.course_code ??
				"",
			courseTitle:
				summary?.detected_course_title ??
				autoPreviewData.setup?.course_title ??
				"",
			programCode:
				summary?.detected_program ?? autoPreviewData.section?.program ?? "",
			clos: autoPreviewData.setup_clos.map((clo) => ({
				code: clo.clo_code,
				description: clo.clo_statement ?? "",
			})),
		};
	}, [autoPreviewData]);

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
		setTemplateDownloaded(false);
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
			setTemplateDownloaded(true);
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
				const matched = previewRes.matchedSection;
				if (matched && matched.id !== classSectionId) {
					toast.create({
						id: "ingest:section-mismatch",
						title: "Class section mismatch",
						description: `This class record belongs to ${matched.course.code} · ${matched.sectionCode}. Switch to Existing Class for this upload.`,
						type: "warning",
					});
				} else {
					toast.success({
						id: "ingest:auto-detect",
						title: "SETUP Sheet Detected",
						description: summary
							? `${summary.detected_course_code ?? "Course"} · ${summary.clo_count} CLOs · ${summary.auto_mapped_plo_pairs_count} CLO-PLO mappings`
							: `${previewRes.students} students · ${previewRes.rows} attainment rows`,
					});
				}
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
		[file, autoDetecting, isWorking, classSectionId],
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
		const matched = autoPreviewData?.matchedSection;
		if (matched && matched.id !== classSectionId) {
			toast.create({
				id: "ingest:section-mismatch",
				title: "Class section mismatch",
				description: `This class record belongs to ${matched.course.code} · ${matched.sectionCode}. Switch to Existing Class for this upload.`,
				type: "warning",
			});
			return;
		}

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
		return startUploadTo(
			importSetup ? "/ingest/upload-auto" : "/ingest/upload",
		);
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

	const isUploadDisabled =
		isWorking ||
		autoDetecting ||
		matchedElsewhere ||
		!file ||
		!classSectionId.trim();
	const isUploadStepDone =
		status === "review" || status === "saving" || status === "completed";
	const isSaveStepDone = status === "completed";
	const isTemplateDone = templateDownloaded || isUploadStepDone;

	return (
		<section className="mx-auto w-full max-w-5xl space-y-5">
			{/* Class section comes from the active workflow or Academic Context picker. */}
			{!classSectionId ? <ContextRequired scope="class-section" /> : null}

			<div className="divide-border border-border bg-card divide-y overflow-hidden rounded-xl border shadow-xs">
				{/* Checklist Step 1: Download Pre-Filled Template */}
				<div>
					<div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
						<button
							type="button"
							onClick={() => setWizardStep(wizardStep === 1 ? 2 : 1)}
							aria-expanded={wizardStep === 1}
							className="flex min-w-0 flex-1 items-center gap-3 text-left"
						>
							<span
								className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
									isTemplateDone
										? "bg-emerald-600 text-white"
										: wizardStep === 1
											? "bg-primary text-primary-foreground"
											: "bg-muted text-muted-foreground"
								}`}
							>
								{isTemplateDone ? <CheckIcon className="size-3.5" /> : "1"}
							</span>
							<div className="min-w-0">
								<p className="text-foreground text-sm font-semibold">
									Download Pre-Filled Template (.xlsx)
								</p>
								<p className="text-muted-foreground text-xs">
									Optional if you already have a filled class record workbook.
								</p>
							</div>
						</button>

						<div className="flex items-center gap-2">
							<Button
								type="button"
								size="sm"
								variant="outline"
								disabled={
									!classSectionId.trim() || downloadingTemplate || isWorking
								}
								onClick={() => void handleDownloadTemplate()}
							>
								<Download className="mr-1.5 size-3.5" />
								{downloadingTemplate
									? "Preparing…"
									: "Download Template (.xlsx)"}
							</Button>
							<button
								type="button"
								onClick={() => setWizardStep(wizardStep === 1 ? 2 : 1)}
								aria-label="Toggle template details"
								className="text-muted-foreground hover:bg-muted rounded-md p-1.5 transition-colors"
							>
								<ChevronDown
									className={`size-4 transition-transform duration-150 ${
										wizardStep === 1 ? "rotate-180" : ""
									}`}
								/>
							</button>
						</div>
					</div>

					{wizardStep === 1 ? (
						<div className="bg-muted/20 space-y-4 border-t px-5 py-4">
							{selectedSection ? (
								<dl className="bg-card border-border grid grid-cols-1 gap-4 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-4">
									<div>
										<dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
											Course
										</dt>
										<dd className="text-foreground mt-1 text-sm font-semibold">
											{selectedSection.course.code} —{" "}
											{selectedSection.course.title}
										</dd>
									</div>
									<div>
										<dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
											Section
										</dt>
										<dd className="text-foreground mt-1 text-sm font-semibold">
											{selectedSection.sectionCode}
										</dd>
									</div>
									<div>
										<dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
											Term
										</dt>
										<dd className="text-foreground mt-1 text-sm font-medium">
											{selectedSection.term.schoolYear} ·{" "}
											{selectedSection.term.semester}
										</dd>
									</div>
									<div>
										<dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
											Instructor
										</dt>
										<dd className="text-foreground mt-1 text-sm font-medium">
											{selectedSection.faculty?.name ?? "Assigned faculty"}
										</dd>
									</div>
								</dl>
							) : null}

							<div className="bg-card border-border flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4">
								<div className="flex items-start gap-3">
									<div className="bg-info/10 text-info flex size-9 shrink-0 items-center justify-center rounded-lg">
										<FileSpreadsheet className="size-4" />
									</div>
									<div className="space-y-0.5">
										<p className="text-foreground text-sm font-medium">
											Pre-Configured F01 Class Record Workbook
										</p>
										<p className="text-muted-foreground text-xs">
											Includes approved CLOs, CLO–PLO mapping in{" "}
											<span className="text-foreground font-medium">SETUP</span>
											, and student roster in{" "}
											<span className="text-foreground font-medium">
												RECORD
											</span>
											.
										</p>
									</div>
								</div>
								<Button
									type="button"
									size="sm"
									variant="outline"
									onClick={() => setWizardStep(2)}
								>
									Continue to Upload
									<ChevronRight className="ml-1.5 size-3.5" />
								</Button>
							</div>
						</div>
					) : null}
				</div>

				{/* Checklist Step 2: Upload Filled Workbook */}
				<div>
					<button
						type="button"
						onClick={() => setWizardStep(2)}
						aria-expanded={wizardStep === 2}
						className={`flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors ${
							wizardStep === 2
								? "bg-blue-50/50 dark:bg-blue-950/20"
								: "hover:bg-muted/30"
						}`}
					>
						<div className="flex items-center gap-3">
							<span
								className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
									isUploadStepDone
										? "bg-emerald-600 text-white"
										: wizardStep === 2
											? "bg-primary text-primary-foreground"
											: "bg-muted text-muted-foreground"
								}`}
							>
								{isUploadStepDone ? <CheckIcon className="size-3.5" /> : "2"}
							</span>
							<div>
								<p className="text-foreground text-sm font-semibold">
									Upload Filled Workbook
								</p>
								<p className="text-muted-foreground text-xs">
									Drop your completed .xlsx, .xls, .csv, or .tsv class record to
									parse and auto-detect SETUP metadata.
								</p>
							</div>
						</div>

						<div className="flex items-center gap-2">
							{isUploadStepDone ? (
								<span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
									Parsed
								</span>
							) : wizardStep === 2 ? (
								<span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
									Active
								</span>
							) : null}
							<ChevronDown
								className={`text-muted-foreground size-4 transition-transform duration-150 ${
									wizardStep === 2 ? "rotate-180" : ""
								}`}
							/>
						</div>
					</button>

					{wizardStep === 2 ? (
						<div className="space-y-5 border-t px-5 py-5">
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
										"border-2 border-dashed border-input bg-background hover:border-primary/60 hover:bg-primary/5 rounded-xl p-8 transition-colors",
								}}
							/>

							{autoDetecting ? (
								<div className="border-info/30 bg-info/10 text-info flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-medium">
									<Sparkles className="size-4 animate-pulse" />
									Inspecting workbook SETUP sheet and CLO–PLO mappings…
								</div>
							) : null}

							{autoPreviewData ? (
								<div className="border-info/30 bg-info/10 space-y-4 rounded-xl border p-4 text-sm">
									<div className="flex flex-wrap items-start justify-between gap-3">
										<div className="text-foreground flex items-center gap-2 font-semibold">
											<Sparkles className="text-primary size-4" />
											Auto-Detected from SETUP Sheet
										</div>
									</div>

									{matchedElsewhere && autoPreviewData.matchedSection ? (
										<div className="border-destructive/30 bg-destructive/10 dark:bg-destructive/20 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
											<div className="flex items-start gap-2">
												<AlertTriangle className="text-destructive mt-0.5 size-4 shrink-0" />
												<div className="space-y-0.5">
													<p className="text-foreground text-xs font-semibold">
														Class section mismatch
													</p>
													<p className="text-muted-foreground text-xs">
														This class record belongs to{" "}
														{autoPreviewData.matchedSection.course.code} ·{" "}
														{autoPreviewData.matchedSection.sectionCode}. Switch
														to Existing Class for this upload.
													</p>
												</div>
											</div>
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
												Use Existing Class (
												{autoPreviewData.matchedSection.course.code} ·{" "}
												{autoPreviewData.matchedSection.sectionCode})
											</Button>
										</div>
									) : !autoPreviewData.matchedSection ? (
										<div className="border-info/30 bg-info/10 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
											<div className="flex items-start gap-2">
												<Info className="text-info mt-0.5 size-4 shrink-0" />
												<div className="space-y-0.5">
													<p className="text-foreground text-xs font-semibold">
														New class section detected
													</p>
													<p className="text-muted-foreground text-xs">
														No existing section matches this workbook. Add it,
														or continue uploading under the selected section.
													</p>
												</div>
											</div>
											<Button
												size="sm"
												variant="outline"
												onClick={() => setAddSectionOpen(true)}
											>
												Add class section
											</Button>
										</div>
									) : null}

									<dl className="border-border bg-card grid grid-cols-1 gap-3 rounded-xl border p-4 sm:grid-cols-3">
										<div>
											<dt className="text-muted-foreground text-xs font-medium">
												Course &amp; Title
											</dt>
											<dd className="text-foreground mt-0.5 text-sm font-medium">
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
											<dt className="text-muted-foreground text-xs font-medium">
												Section &amp; Term
											</dt>
											<dd className="text-foreground mt-0.5 text-sm font-medium">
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
											<dt className="text-muted-foreground text-xs font-medium">
												Instructor
											</dt>
											<dd className="text-foreground mt-0.5 text-sm font-medium">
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

									{autoPreviewData.setup_clos.length > 0 ? (
										<div className="border-border bg-card overflow-x-auto rounded-xl border">
											<table className="w-full text-left text-xs">
												<thead className="bg-background border-border text-muted-foreground border-b">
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
												<tbody className="divide-border divide-y">
													{autoPreviewData.setup_clos.map((clo) => (
														<tr key={clo.clo_code}>
															<td className="text-foreground px-3 py-2 font-medium">
																{clo.clo_code}
															</td>
															<td className="text-foreground px-3 py-2">
																{clo.clo_statement || "—"}
															</td>
															<td className="text-foreground px-3 py-2">
																{clo.blooms_level || "—"}
															</td>
															<td className="text-foreground px-3 py-2">
																{clo.mapped_plos.length > 0
																	? clo.mapped_plos.join(", ")
																	: "—"}
															</td>
															<td className="text-foreground px-3 py-2">
																{clo.target_pct != null
																	? `${clo.target_pct}%`
																	: "—"}
															</td>
														</tr>
													))}
												</tbody>
											</table>
										</div>
									) : null}

									<SetupDiffSection
										baselineClos={autoPreviewData.baselineClos}
										uploadedClos={autoPreviewData.setup_clos}
									/>
									<IdentityWarningsBanner
										warnings={autoPreviewData.identity_warnings}
									/>
									<F01VariancesBanner
										variances={autoPreviewData.f01Variances}
									/>
								</div>
							) : null}

							{mismatchError ? (
								<div className="border-destructive/30 bg-destructive/10 dark:bg-destructive/20 rounded-xl border p-4 text-sm">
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
												{mismatchError.mismatches.length > 0 ? (
													<ul className="text-muted-foreground list-inside list-disc pt-1 text-xs">
														{mismatchError.mismatches.map((m, idx) => (
															<li key={idx}>{m}</li>
														))}
													</ul>
												) : null}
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
							) : null}

							{isWorking ? (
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
							) : null}

							<div className="border-border flex flex-wrap items-center justify-between gap-3 border-t pt-4">
								<div className="flex flex-wrap items-center gap-2">
									{file && !isWorking ? (
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() => void handleAutoDetect()}
											isLoading={autoDetecting}
											disabled={autoDetecting}
										>
											<Sparkles className="mr-1.5 size-3.5" />
											Re-scan SETUP
										</Button>
									) : null}
								</div>

								{isMounted && !isWorking ? (
									<div className="flex flex-wrap items-center gap-2">
										{isUploadStepDone ? (
											<Button type="button" onClick={() => setWizardStep(3)}>
												Open Confirm &amp; Save
												<ChevronRight className="ml-1.5 size-4" />
											</Button>
										) : (
											<>
												<label className="text-muted-foreground flex items-center gap-2 text-xs">
													<Checkbox
														checked={importSetup}
														disabled={autoDetecting}
														onCheckedChange={(checked) =>
															setImportSetup(checked === true)
														}
													/>
													Import CLOs &amp; mappings from SETUP sheet
												</label>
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
					) : null}
				</div>

				{/* Checklist Step 3: Confirm & Save */}
				<div>
					<button
						type="button"
						onClick={() => setWizardStep(3)}
						aria-expanded={wizardStep === 3}
						className={`flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors ${
							wizardStep === 3
								? "bg-blue-50/50 dark:bg-blue-950/20"
								: "hover:bg-muted/30"
						}`}
					>
						<div className="flex items-center gap-3">
							<span
								className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
									isSaveStepDone
										? "bg-emerald-600 text-white"
										: wizardStep === 3
											? "bg-primary text-primary-foreground"
											: "bg-muted text-muted-foreground"
								}`}
							>
								{isSaveStepDone ? <CheckIcon className="size-3.5" /> : "3"}
							</span>
							<div>
								<p className="text-foreground text-sm font-semibold">
									Confirm &amp; Save Attainment Records
								</p>
								<p className="text-muted-foreground text-xs">
									Verify computed CLO metrics and section match before
									committing to database.
								</p>
							</div>
						</div>

						<div className="flex items-center gap-2">
							{isSaveStepDone ? (
								<span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
									Saved
								</span>
							) : status === "review" ? (
								<span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
									Awaiting Save
								</span>
							) : null}
							<ChevronDown
								className={`text-muted-foreground size-4 transition-transform duration-150 ${
									wizardStep === 3 ? "rotate-180" : ""
								}`}
							/>
						</div>
					</button>

					{wizardStep === 3 ? (
						<div className="space-y-5 border-t px-5 py-5">
							{status === "completed" ? (
								<div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-900 dark:bg-emerald-950/30">
									<div className="flex items-start gap-3">
										<CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
										<div className="space-y-1">
											<p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
												Attainment Records Saved
											</p>
											{persistenceSummary ? (
												<ul className="space-y-0.5 text-xs text-emerald-700 dark:text-emerald-300">
													<li>
														<span className="font-medium">Students:</span>{" "}
														{persistenceSummary.studentsProcessed}
													</li>
													<li>
														<span className="font-medium">
															CLO attainment records:
														</span>{" "}
														{persistenceSummary.cloAttainmentsCreated} (one per
														student per CLO)
													</li>
													<li>
														<span className="font-medium">At-risk:</span>{" "}
														{persistenceSummary.atRiskFlagsCreated} CLO scores
														below target
														{persistenceSummary.atRiskStudentsCount != null
															? ` across ${persistenceSummary.atRiskStudentsCount} students`
															: ""}
													</li>
												</ul>
											) : (
												<p className="text-xs text-emerald-700 dark:text-emerald-300">
													Class record attainments are persisted and available
													for your section report.
												</p>
											)}
										</div>
									</div>

									{verificationResult?.status === "unverified" ? (
										<div className="border-warning/30 bg-warning/10 rounded-xl border p-3 text-xs">
											<p className="text-foreground font-semibold">
												Uploaded Without Verification
											</p>
											<p className="text-foreground mt-0.5">
												The workbook section could not be verified. Records were
												saved under the selected section.
											</p>
										</div>
									) : null}

									{verificationResult?.warnings &&
									verificationResult.warnings.length > 0 ? (
										<div className="border-warning/30 bg-warning/10 rounded-xl border p-3 text-xs">
											<p className="text-foreground flex items-center gap-1.5 font-semibold">
												<AlertTriangle className="text-warning size-4" />
												Workbook Warnings
											</p>
											<ul className="text-foreground mt-1 list-inside list-disc space-y-0.5">
												{verificationResult.warnings.map((w, idx) => (
													<li key={idx}>{w}</li>
												))}
											</ul>
										</div>
									) : null}

									<div className="flex flex-wrap items-center justify-between gap-3 border-t border-emerald-200 pt-3 dark:border-emerald-900">
										<Button
											type="button"
											variant="outline"
											onClick={() => {
												handleResetFile();
												setWizardStep(2);
											}}
										>
											<RotateCcw className="mr-1.5 size-4" />
											Upload Another Workbook
										</Button>
										{onContinueToCar ? (
											<Button type="button" onClick={onContinueToCar}>
												Continue to Attainment &amp; CAR
												<ChevronRight className="ml-1.5 size-4" />
											</Button>
										) : null}
									</div>
								</div>
							) : status === "review" && preview ? (
								<div className="border-border bg-background space-y-4 rounded-xl border p-5 text-sm">
									<div className="space-y-1">
										<p className="text-foreground flex items-center gap-2 font-semibold">
											<CheckCircle2 className="text-success size-5" />
											Ready to save
										</p>
										<p className="text-muted-foreground text-xs">
											Parsed class record — nothing is written until you save
											it.
										</p>
										{preview.setup &&
										(preview.setup.course_code ||
											preview.setup.term ||
											preview.setup.faculty_name) ? (
											<p className="text-foreground text-xs font-medium">
												{[
													preview.setup.course_code,
													preview.setup.term,
													preview.setup.faculty_name,
												]
													.filter(Boolean)
													.join(" · ")}
											</p>
										) : null}
									</div>

									<dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
										<ReviewStat
											label="Students"
											value={preview.students}
											hint="Distinct students in this workbook"
										/>
										<ReviewStat
											label="CLO scores"
											value={preview.rows}
											hint="Student × CLO attainment rows parsed"
										/>
										<ReviewStat
											label="At-Risk Students"
											value={preview.atRiskStudentsCount ?? preview.atRisk}
											hint={`${preview.atRiskFlagsCount ?? preview.atRisk} CLO scores below target`}
										/>
										<ReviewStat
											label="CLO Attainment Rate"
											value={`${(preview.cloAttainmentRatePct ?? 0).toFixed(1)}%`}
											hint="Average per-CLO share of students meeting the ≥70% target"
										/>
									</dl>

									{preview.verification.status === "mismatch" ? (
										<div className="border-destructive/30 bg-destructive/10 dark:bg-destructive/20 rounded-xl border p-3">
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

									{preview.verification.warnings.length > 0 ? (
										<ul className="text-muted-foreground list-inside list-disc space-y-0.5 text-xs">
											{preview.verification.warnings.map((w, idx) => (
												<li key={idx}>{w}</li>
											))}
										</ul>
									) : null}

									{preview.setup_automation_summary ? (
										<p className="text-primary text-xs font-medium">
											SETUP Auto-Mapping:{" "}
											{preview.setup_automation_summary.clo_count} CLOs &middot;{" "}
											{
												preview.setup_automation_summary
													.auto_mapped_plo_pairs_count
											}{" "}
											CLO–PLO pairs extracted
										</p>
									) : null}

									<IdentityWarningsBanner
										warnings={preview.identity_warnings}
									/>
									<F01VariancesBanner
										variances={preview.f01Variances}
										newClos={preview.newClos}
									/>
									<SetupDiffSection
										baselineClos={preview.baselineClos}
										uploadedClos={preview.setup_clos}
									/>

									<div className="border-border flex flex-wrap items-center justify-between gap-3 border-t pt-4">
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
											Discard &amp; Re-Upload
										</Button>
										<Button
											type="button"
											onClick={handleSave}
											disabled={
												preview.verification.status === "mismatch" || isWorking
											}
										>
											<CheckCircle2 className="mr-1.5 size-4" />
											Save Attainment Records
										</Button>
									</div>
								</div>
							) : isWorking ? (
								<div className="border-border bg-background flex flex-col items-center gap-4 rounded-xl border py-10">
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
								<div className="border-input bg-background flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-8 text-center">
									<FileSpreadsheet className="text-muted-foreground size-7" />
									<div className="space-y-1">
										<p className="text-foreground text-sm font-semibold">
											No Parsed Workbook Ready Yet
										</p>
										<p className="text-muted-foreground text-xs">
											Upload and process a workbook in checklist step 2 above
											before reviewing metrics here.
										</p>
									</div>
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => setWizardStep(2)}
									>
										Go to Upload Step
									</Button>
								</div>
							)}
						</div>
					) : null}
				</div>
			</div>

			<AddClassSectionDialog
				open={addSectionOpen}
				onOpenChange={setAddSectionOpen}
				initialValues={newSectionPrefill}
				onCreated={(section) => {
					setSectionContext(section);
					setAddSectionOpen(false);
					// NOTE: drop the stale "new section" prefill so it can't be added twice.
					setAutoPreviewData(null);
					toast.success({
						title: `Section ${section.sectionCode} added`,
						description: "Continue the upload with this section.",
					});
				}}
			/>
		</section>
	);
}
