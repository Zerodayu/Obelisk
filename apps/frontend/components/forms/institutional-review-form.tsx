"use client";

import { useAtom, useAtomValue, useSetAtom } from "jotai";
import {
	CheckCircle2Icon,
	ChevronDownIcon,
	Edit3Icon,
	FileTextIcon,
	FilterIcon,
	PlusIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { ExecutiveKpiStrip } from "@/components/dashboard/executive-kpi-strip";
import {
	type ExecutiveTabId,
	ExecutiveTabNav,
} from "@/components/dashboard/executive-tab-nav";
import { ContextRequired } from "@/components/forms/context-required";
import { FormLayoutView } from "@/components/forms/form-layout";
import { FormLayoutEditor } from "@/components/forms/form-layout-editor";
import { GeneratingState } from "@/components/forms/generating";
import { SubmissionStatusCard } from "@/components/forms/submission-status-card";
import {
	CompactStatusPill,
	TruncatedCellText,
} from "@/components/forms/table-cell-helpers";
import {
	Frame,
	FrameDescription,
	FrameHeader,
	FramePanel,
	FrameTitle,
} from "@/components/reui/frame";
import { Button } from "@/components/ui/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/components/ui/sheet";
import { TermSelect } from "@/components/ui/term-select";
import { Textarea } from "@/components/ui/textarea";
import { toast, toastError } from "@/components/ui/toast";
import { computeExecutiveStripFromReview } from "@/lib/dashboard/executive-kpis";
import { readSignatureName } from "@/lib/forms/digital-signature";
import {
	compareProgramReviews,
	reviewNeedsAttention,
} from "@/lib/forms/institutional-review-sort";
import { type FormLayout, layoutForCode } from "@/lib/forms/layouts";
import { withEditableFormData } from "@/lib/forms/manual-data";
import { saveWithManualData } from "@/lib/forms/manual-persistence";
import {
	type FormValidationSummaryItem,
	parseBackendValidationError,
	validateFormLayout,
} from "@/lib/forms/validation";
import { useAutoGenerate } from "@/lib/hooks/use-auto-generate";
import type { PeriodicFormCode } from "@/lib/periodic-slugs";
import {
	refreshTerms,
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import {
	getPeriodicForm,
	initPeriodicForm,
	pullPeriodicUpstream,
	savePeriodicForm,
} from "@/server/actions/periodic";

const FORM_CODE: PeriodicFormCode = "institutional_review";

interface ProgramReviewRow {
	college?: string;
	programCode: string;
	programName?: string;
	overallPloAttainmentPct?: number;
	ctlSubmitted?: boolean;
	aparComplete?: boolean;
	systemicGapReported?: boolean;
	activeCapa?: string;
	priorityNotes?: string;
}

interface CqiCompletionRow {
	programCode: string;
	programName?: string;
	totalPlanned?: number;
	completed?: number;
	completionRatePct?: number;
	loopsClosed?: number;
	notes?: string;
	vpaaNotes?: string;
}

interface Decisions {
	institutionalPriorities?: string;
	capaStatusUpdates?: string;
	resourceAllocations?: string;
	policyUpdates?: string;
	nonCompliantPrograms?: string;
}

interface Payload {
	id: string;
	status: string;
	header: {
		meetingDate?: string;
		venueMode?: string;
		presidedBy?: string;
		qaDirector?: string;
		deansPresent?: string[];
		deansAbsent?: string[];
	};
	programReviews: ProgramReviewRow[];
	cqiCompletions: CqiCompletionRow[];
	decisions: Decisions;
	sectionD?: {
		capaPlans?: Array<Record<string, unknown>>;
		[key: string]: unknown;
	};
	signatures?: {
		qaDirector?: unknown;
		president?: unknown;
		[key: string]: unknown;
	};
	[key: string]: unknown;
}

function sliceLayout(
	layout: FormLayout | undefined,
	sectionFilter: (title: string) => boolean,
	options?: { excludeCapaTable?: boolean; capaOnly?: boolean },
): FormLayout | undefined {
	if (!layout) return undefined;
	const sections = layout.sections
		.filter((section) => sectionFilter(section.title))
		.map((section) => {
			if (!options?.excludeCapaTable && !options?.capaOnly) return section;
			const blocks = (section.blocks ?? []).filter((block) => {
				const isCapa =
					block.type === "table" && block.table.path === "sectionD.capaPlans";
				if (options?.capaOnly) return isCapa;
				if (options?.excludeCapaTable) return !isCapa;
				return true;
			});
			return { ...section, blocks };
		})
		.filter(
			(section) =>
				(section.blocks?.length ?? 0) > 0 ||
				(section.signatures?.length ?? 0) > 0,
		);
	return { ...layout, purpose: undefined, sections };
}

export default function InstitutionalReviewForm() {
	const [payload, setPayload] = useState<Payload | null>(null);
	const programId = useAtomValue(selectedProgramIdAtom);
	const [termId, setTermId] = useAtom(selectedTermIdAtom);
	const refreshTermList = useSetAtom(refreshTerms);
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);
	const [pulling, setPulling] = useState(false);
	const [activeTab, setActiveTab] = useState<ExecutiveTabId>("compliance");
	const [needsAttentionOnly, setNeedsAttentionOnly] = useState(false);
	const [detailsOpen, setDetailsOpen] = useState(false);
	const [previewOpen, setPreviewOpen] = useState(false);
	const [validationErrors, setValidationErrors] = useState<
		Record<string, string>
	>({});
	const [validationSummary, setValidationSummary] = useState<
		FormValidationSummaryItem[]
	>([]);
	const [errorTriggerCount, setErrorTriggerCount] = useState(0);
	const [noteDrawer, setNoteDrawer] = useState<{
		kind: "review" | "cqi";
		programCode: string;
		field: "priorityNotes" | "notes" | "vpaaNotes";
		title: string;
		value: string;
	} | null>(null);

	useEffect(() => {
		if (!termId.trim()) {
			void refreshTermList();
		}
	}, [refreshTermList, termId]);

	const handleInit = useCallback(async () => {
		if (!termId.trim()) return;
		setLoading(true);
		try {
			const result = await initPeriodicForm(FORM_CODE, {
				programId: programId.trim() || null,
				termId,
			});
			if (result.ok) {
				const payloadResult = await getPeriodicForm<Payload>(
					FORM_CODE,
					result.data.id,
				);
				if (payloadResult.ok) {
					setPayload(payloadResult.data);
					toast.create({ title: "Form initialized", type: "success" });
				} else {
					toastError({
						title: "Load failed",
						description: payloadResult.error,
						scope: "periodic:load",
					});
				}
			} else {
				toastError({
					title: "Init failed",
					description: result.error,
					scope: "periodic:init",
				});
			}
		} finally {
			setLoading(false);
		}
	}, [programId, termId]);

	const auto = useAutoGenerate([termId], handleInit);

	const handlePullUpstream = useCallback(async () => {
		if (!payload) return;
		setPulling(true);
		try {
			const res = await pullPeriodicUpstream<Payload>(FORM_CODE, payload.id);
			if (!res.ok) {
				toastError({
					title: "Pull failed",
					description: res.error,
					scope: "periodic:pull",
				});
				return;
			}
			setPayload(res.data);
			toast.create({
				title: `Consolidated ${res.data.sourceCount ?? payload.programReviews.length} program(s)`,
				type: "success",
			});
		} finally {
			setPulling(false);
		}
	}, [payload]);

	const layout = layoutForCode(FORM_CODE);

	const clearValidation = useCallback(() => {
		setValidationErrors({});
		setValidationSummary([]);
	}, []);

	const handlePayloadChange = useCallback(
		(next: Payload) => {
			setPayload(next);
			if (validationSummary.length > 0 && layout) {
				const rechecked = validateFormLayout(layout, next, "save");
				setValidationErrors(rechecked.errors);
				setValidationSummary(rechecked.summary);
			}
		},
		[layout, validationSummary.length],
	);

	const handleSave = useCallback(async (): Promise<boolean> => {
		if (!payload) return false;
		if (layout) {
			const localCheck = validateFormLayout(layout, payload, "save");
			if (localCheck.summary.length > 0) {
				setValidationErrors(localCheck.errors);
				setValidationSummary(localCheck.summary);
				setErrorTriggerCount((c) => c + 1);
				toastError({
					title: "Check highlighted fields",
					description: `${localCheck.summary[0].section} → ${localCheck.summary[0].label}: ${localCheck.summary[0].message}`,
					scope: "periodic:save",
				});
				return false;
			}
		}
		setSaving(true);
		try {
			const qaDirectorName = readSignatureName(payload.signatures?.qaDirector);
			const presidentName = readSignatureName(payload.signatures?.president);
			const result = await saveWithManualData(
				FORM_CODE,
				payload.id,
				payload,
				() =>
					savePeriodicForm<Payload>(FORM_CODE, payload.id, {
						header: payload.header,
						programReviews: payload.programReviews.map((row) => ({
							programCode: row.programCode,
							programName: row.programName ?? undefined,
							overallPloAttainmentPct: row.overallPloAttainmentPct,
							ctlSubmitted: row.ctlSubmitted ?? false,
							aparComplete: row.aparComplete ?? false,
							systemicGapReported: row.systemicGapReported ?? false,
							priorityNotes: row.priorityNotes ?? undefined,
						})),
						cqiCompletions: payload.cqiCompletions.map((row) => ({
							programCode: row.programCode,
							programName: row.programName ?? undefined,
							totalPlanned: row.totalPlanned,
							completed: row.completed,
							completionRatePct: row.completionRatePct,
							notes: row.notes ?? undefined,
						})),
						decisions: payload.decisions,
						signatures: {
							...(qaDirectorName ? { qaDirector: qaDirectorName } : {}),
							...(presidentName ? { president: presidentName } : {}),
						},
					}),
			);
			if (result.ok) {
				clearValidation();
				setPayload(withEditableFormData(FORM_CODE, result.data, payload));
				toast.create({ title: "Saved successfully", type: "success" });
				return true;
			}
			if (layout) {
				const parsed = parseBackendValidationError(result.error, layout);
				setValidationErrors(parsed.errors);
				setValidationSummary(parsed.summary);
				setErrorTriggerCount((c) => c + 1);
			}
			toastError({
				title: "Save failed",
				description: result.error,
				scope: "periodic:save",
			});
			return false;
		} finally {
			setSaving(false);
		}
	}, [clearValidation, layout, payload]);

	const handleBeforeSubmit = useCallback(async () => {
		if (!payload || !layout) return true;
		const submitCheck = validateFormLayout(layout, payload, "submit");
		if (submitCheck.summary.length > 0) {
			setValidationErrors(submitCheck.errors);
			setValidationSummary(submitCheck.summary);
			setErrorTriggerCount((c) => c + 1);
			toastError({
				title: "Complete highlighted required fields before submitting",
				description: `${submitCheck.summary[0].section} → ${submitCheck.summary[0].label}: ${submitCheck.summary[0].message}`,
				scope: "periodic:submit",
			});
			return false;
		}
		return handleSave();
	}, [handleSave, layout, payload]);

	const handleSubmitError = useCallback(
		(message: string) => {
			if (!layout) return;
			const parsed = parseBackendValidationError(message, layout);
			if (parsed.summary.length > 0) {
				setValidationErrors(parsed.errors);
				setValidationSummary(parsed.summary);
				setErrorTriggerCount((c) => c + 1);
			}
		},
		[layout],
	);

	const sortedReviews = useMemo(() => {
		const list = [...(payload?.programReviews ?? [])];
		list.sort(compareProgramReviews);
		return list;
	}, [payload?.programReviews]);

	const visibleReviews = useMemo(
		() =>
			needsAttentionOnly
				? sortedReviews.filter(reviewNeedsAttention)
				: sortedReviews,
		[needsAttentionOnly, sortedReviews],
	);

	if (!payload) {
		return (
			<Frame>
				<FrameHeader>
					<FrameTitle>Institutional Management Review Records</FrameTitle>
					<FrameDescription>
						Generated automatically for the current Program and Term.
					</FrameDescription>
				</FrameHeader>
				<FramePanel>
					{!termId ? (
						<div className="space-y-4">
							<ContextRequired scope="term" />
							<div className="bg-background border-border max-w-sm space-y-1.5 rounded-xl border p-4">
								<label className="text-foreground block text-xs font-semibold">
									Select Academic Term to Load Review
								</label>
								<TermSelect
									className="w-full"
									onValueChange={setTermId}
									placeholder="Choose academic term…"
									value={termId}
								/>
							</div>
						</div>
					) : (
						<GeneratingState busy={loading || auto.busy} retry={auto.retry} />
					)}
				</FramePanel>
			</Frame>
		);
	}

	const editable = payload.status === "draft" || payload.status === "returned";
	const secondarySetupLayout = sliceLayout(
		layout,
		(title) =>
			title.startsWith("Section A") ||
			title.startsWith("Section C-1") ||
			title.startsWith("Section C2"),
	);
	const capaLayout = sliceLayout(
		layout,
		(title) => title.startsWith("Section D"),
		{ capaOnly: true },
	);
	const decisionsLayout = sliceLayout(
		layout,
		(title) =>
			title.startsWith("Section D") ||
			title.startsWith("Section E") ||
			title.startsWith("Section F"),
		{ excludeCapaTable: true },
	);

	const flaggedCount = sortedReviews.filter(reviewNeedsAttention).length;
	const capaPlans = payload.sectionD?.capaPlans ?? [];
	const activeCapaCount = Math.max(
		capaPlans.length,
		sortedReviews.filter((r) => r.systemicGapReported || r.activeCapa).length,
	);
	const stripMetrics = computeExecutiveStripFromReview(payload);

	const saveNoteDrawer = () => {
		if (!noteDrawer) return;
		if (noteDrawer.kind === "review") {
			setPayload((prev) =>
				prev
					? {
							...prev,
							programReviews: prev.programReviews.map((row) =>
								row.programCode === noteDrawer.programCode
									? { ...row, priorityNotes: noteDrawer.value }
									: row,
							),
						}
					: prev,
			);
		} else {
			setPayload((prev) =>
				prev
					? {
							...prev,
							cqiCompletions: prev.cqiCompletions.map((row) =>
								row.programCode === noteDrawer.programCode
									? { ...row, [noteDrawer.field]: noteDrawer.value }
									: row,
							),
						}
					: prev,
			);
		}
		setNoteDrawer(null);
	};

	const openCapaEditor = () => {
		setPayload((prev) =>
			prev
				? {
						...prev,
						sectionD: {
							...prev.sectionD,
							capaPlans: [
								...(prev.sectionD?.capaPlans ?? []),
								{
									capaNo: "",
									program: "",
									ploPeo: "",
									aqauStatus: "OPEN",
									decision: "Continue",
									notes: "",
								},
							],
						},
					}
				: prev,
		);
	};

	return (
		<div className="space-y-6">
			<ExecutiveKpiStrip override={stripMetrics} />

			<SubmissionStatusCard
				onBeforeSubmit={handleBeforeSubmit}
				onChanged={auto.retry}
				onSubmitError={handleSubmitError}
				submissionId={payload.id}
			/>

			<div className="mt-6">
				<ExecutiveTabNav
					activeTab={activeTab}
					onTabChange={setActiveTab}
					tabs={[
						{
							id: "compliance",
							label: "Program Compliance & Attainment",
							badge: flaggedCount > 0 ? `${flaggedCount} flagged` : "All clear",
							badgeVariant:
								flaggedCount > 0 ? "warning-light" : "success-light",
						},
						{
							id: "cqi",
							label: "CQI Loops & CAPA Monitoring",
							badge:
								activeCapaCount > 0 ? `${activeCapaCount} CAPA` : "0 Active",
							badgeVariant:
								activeCapaCount > 0 ? "destructive-light" : "success-light",
						},
						{
							id: "decisions",
							label: "Executive Decisions & Sign-Off",
						},
					]}
				/>

				<div className="border-border bg-card rounded-b-2xl border p-5 shadow-xs">
					{/* Tab 1: Program Compliance & Attainment (CSS kept-mounted) */}
					<div
						className={
							activeTab === "compliance" ? "block space-y-4" : "hidden"
						}
					>
						<Frame>
							<FrameHeader>
								<div className="flex flex-wrap items-center justify-between gap-3">
									<div>
										<FrameTitle>Program Compliance &amp; Attainment</FrameTitle>
										<FrameDescription>
											Flagged and incomplete programs are sorted first for rapid
											exception review.
										</FrameDescription>
									</div>
									<div className="flex flex-wrap items-center gap-2">
										<Button
											onClick={() => setNeedsAttentionOnly(false)}
											size="sm"
											type="button"
											variant={!needsAttentionOnly ? "default" : "outline"}
										>
											All ({sortedReviews.length})
										</Button>
										<Button
											onClick={() => setNeedsAttentionOnly(true)}
											size="sm"
											type="button"
											variant={needsAttentionOnly ? "default" : "outline"}
										>
											<FilterIcon className="size-3.5" />
											Needs Attention Only ({flaggedCount})
										</Button>
									</div>
								</div>
							</FrameHeader>
							<FramePanel>
								{visibleReviews.length === 0 ? (
									<div className="border-success/30 bg-success/10 text-success flex items-center gap-2 rounded-2xl border p-4 text-sm">
										<CheckCircle2Icon className="text-success size-4" />
										<span>
											{sortedReviews.length === 0
												? "No program reviews consolidated yet. Click Pull Program Reviews under Tab 3 or Re-generate."
												: "All programs meet APAR, CTL, and attainment benchmarks."}
										</span>
									</div>
								) : (
									<div className="overflow-x-auto rounded-2xl border">
										<table className="w-full text-sm">
											<thead>
												<tr className="text-muted-foreground bg-background border-b text-left text-xs uppercase">
													<th className="px-3 py-2">Program</th>
													<th className="px-3 py-2 text-right">
														Overall PLO %
													</th>
													<th className="px-3 py-2">CTL Filed</th>
													<th className="px-3 py-2">APAR Complete</th>
													<th className="px-3 py-2">Systemic Gap</th>
													<th className="px-3 py-2">Notes</th>
												</tr>
											</thead>
											<tbody>
												{visibleReviews.map((row, idx) => {
													const displayCode =
														row.programCode?.trim() ||
														row.programName?.trim() ||
														row.college?.trim() ||
														`Program ${idx + 1}`;
													const displaySub =
														row.programName?.trim() &&
														row.programName.trim() !== displayCode
															? row.programName.trim()
															: null;
													const plo = row.overallPloAttainmentPct;
													const ploStatus =
														typeof plo !== "number"
															? "NOT AVAILABLE"
															: plo >= 70
																? "MET"
																: "NOT MET";
													return (
														<tr
															className="hover:bg-background border-b last:border-0"
															key={`${displayCode}-${idx}`}
														>
															<td className="px-3 py-2 whitespace-nowrap">
																<span className="font-semibold">
																	{displayCode}
																</span>
																{displaySub ? (
																	<span className="text-muted-foreground ml-1.5 text-xs">
																		{displaySub}
																	</span>
																) : null}
															</td>
															<td className="px-3 py-2 text-right whitespace-nowrap">
																<span className="mr-2 font-medium tabular-nums">
																	{typeof plo === "number"
																		? `${plo.toFixed(1)}%`
																		: "—"}
																</span>
																<CompactStatusPill value={ploStatus} />
															</td>
															<td className="px-3 py-2">
																<CompactStatusPill
																	columnKey="ctlSubmitted"
																	value={Boolean(row.ctlSubmitted)}
																/>
															</td>
															<td className="px-3 py-2">
																<CompactStatusPill
																	columnKey="aparComplete"
																	value={Boolean(row.aparComplete)}
																/>
															</td>
															<td className="px-3 py-2">
																<CompactStatusPill
																	columnKey="systemicGapReported"
																	value={Boolean(row.systemicGapReported)}
																/>
															</td>
															<td className="px-3 py-2">
																<div className="flex items-center gap-1.5">
																	{row.priorityNotes ? (
																		<TruncatedCellText
																			limit={48}
																			text={row.priorityNotes}
																			title={`${row.programCode} Notes`}
																		/>
																	) : (
																		<span className="text-muted-foreground text-xs">
																			—
																		</span>
																	)}
																	{editable ? (
																		<Button
																			aria-label={`Edit notes for ${row.programCode}`}
																			onClick={() =>
																				setNoteDrawer({
																					kind: "review",
																					programCode: row.programCode,
																					field: "priorityNotes",
																					title: `${row.programCode} — Review Notes`,
																					value: row.priorityNotes ?? "",
																				})
																			}
																			size="xs"
																			type="button"
																			variant="ghost"
																		>
																			<Edit3Icon className="size-3" />
																		</Button>
																	) : null}
																</div>
															</td>
														</tr>
													);
												})}
											</tbody>
										</table>
									</div>
								)}
							</FramePanel>
						</Frame>

						{secondarySetupLayout ? (
							<div className="border-border bg-background rounded-2xl border">
								<button
									className="text-foreground hover:bg-muted flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium"
									onClick={() => setDetailsOpen((prev) => !prev)}
									type="button"
								>
									<span>
										Meeting Details, Attendance &amp; Statements / Quality
										Dashboard (Sections A, C-1, C2)
									</span>
									<ChevronDownIcon
										className={`size-4 transition-transform duration-150 ${
											detailsOpen ? "rotate-180" : ""
										}`}
									/>
								</button>
								{detailsOpen ? (
									<div className="border-border bg-card border-t p-4">
										<FormLayoutEditor
											data={payload}
											editable={editable}
											errorTriggerCount={errorTriggerCount}
											errors={validationErrors}
											hideWizardStepper
											layout={secondarySetupLayout}
											onChange={(next) => handlePayloadChange(next as Payload)}
											validationSummary={validationSummary}
										/>
									</div>
								) : null}
							</div>
						) : null}
					</div>

					{/* Tab 2: CQI Loops & CAPA Monitoring (CSS kept-mounted) */}
					<div className={activeTab === "cqi" ? "block space-y-4" : "hidden"}>
						<Frame>
							<FrameHeader>
								<FrameTitle>CQI Action Completion Rate</FrameTitle>
								<FrameDescription>
									Planned vs. completed interventions across programs (≥70%
									institutional benchmark).
								</FrameDescription>
							</FrameHeader>
							<FramePanel>
								{payload.cqiCompletions.length === 0 ? (
									<p className="text-muted-foreground text-sm">
										No CQI completion records loaded for this term.
									</p>
								) : (
									<div className="overflow-x-auto rounded-2xl border">
										<table className="w-full text-sm">
											<thead>
												<tr className="text-muted-foreground bg-background border-b text-left text-xs uppercase">
													<th className="px-3 py-2">Program</th>
													<th className="px-3 py-2 text-right">Planned</th>
													<th className="px-3 py-2 text-right">Completed</th>
													<th className="px-3 py-2 text-right">
														Completion Rate
													</th>
													<th className="px-3 py-2">Target ≥70%</th>
													<th className="px-3 py-2 text-right">Loops Closed</th>
													<th className="px-3 py-2">Notes</th>
												</tr>
											</thead>
											<tbody>
												{payload.cqiCompletions.map((row) => {
													const rate = row.completionRatePct;
													const benchmarkStatus =
														typeof rate !== "number"
															? "PENDING"
															: rate >= 70
																? "MET"
																: "NOT MET";
													return (
														<tr
															className="hover:bg-background border-b last:border-0"
															key={row.programCode}
														>
															<td className="px-3 py-2 font-semibold whitespace-nowrap">
																{row.programCode}
															</td>
															<td className="px-3 py-2 text-right tabular-nums">
																{row.totalPlanned ?? 0}
															</td>
															<td className="px-3 py-2 text-right tabular-nums">
																{row.completed ?? 0}
															</td>
															<td className="px-3 py-2 text-right font-medium tabular-nums">
																{typeof rate === "number"
																	? `${rate.toFixed(1)}%`
																	: "—"}
															</td>
															<td className="px-3 py-2">
																<CompactStatusPill value={benchmarkStatus} />
															</td>
															<td className="px-3 py-2 text-right tabular-nums">
																{row.loopsClosed ?? 0}
															</td>
															<td className="px-3 py-2">
																<div className="flex items-center gap-1.5">
																	{row.notes ? (
																		<TruncatedCellText
																			limit={48}
																			text={row.notes}
																			title={`${row.programCode} CQI Notes`}
																		/>
																	) : (
																		<span className="text-muted-foreground text-xs">
																			—
																		</span>
																	)}
																	{editable ? (
																		<Button
																			aria-label={`Edit CQI notes for ${row.programCode}`}
																			onClick={() =>
																				setNoteDrawer({
																					kind: "cqi",
																					programCode: row.programCode,
																					field: "notes",
																					title: `${row.programCode} — CQI Notes`,
																					value: row.notes ?? "",
																				})
																			}
																			size="xs"
																			type="button"
																			variant="ghost"
																		>
																			<Edit3Icon className="size-3" />
																		</Button>
																	) : null}
																</div>
															</td>
														</tr>
													);
												})}
											</tbody>
										</table>
									</div>
								)}
							</FramePanel>
						</Frame>

						<Frame>
							<FrameHeader>
								<div className="flex flex-wrap items-center justify-between gap-2">
									<div>
										<FrameTitle>Active Systemic CAPA Plans</FrameTitle>
										<FrameDescription>
											Institution-level Corrective &amp; Preventive Actions
											escalated from Systemic Gap Reports.
										</FrameDescription>
									</div>
									{editable && capaPlans.length === 0 ? (
										<Button
											onClick={openCapaEditor}
											size="sm"
											type="button"
											variant="outline"
										>
											<PlusIcon className="size-3.5" /> Add CAPA Plan
										</Button>
									) : null}
								</div>
							</FrameHeader>
							<FramePanel>
								{capaPlans.length === 0 ? (
									<div className="border-success/30 bg-success/10 text-success flex items-center gap-2 rounded-2xl border p-4 text-sm">
										<CheckCircle2Icon className="text-success size-4 shrink-0" />
										<span>
											No active systemic CAPA plans — all programs are clear of
											open systemic escalations.
										</span>
									</div>
								) : capaLayout ? (
									<FormLayoutEditor
										data={payload}
										editable={editable}
										errorTriggerCount={errorTriggerCount}
										errors={validationErrors}
										hideWizardStepper
										layout={capaLayout}
										onChange={(next) => handlePayloadChange(next as Payload)}
										validationSummary={validationSummary}
									/>
								) : null}
							</FramePanel>
						</Frame>
					</div>

					{/* Tab 3: Executive Decisions & Sign-Off (CSS kept-mounted) */}
					<div
						className={activeTab === "decisions" ? "block space-y-4" : "hidden"}
					>
						{decisionsLayout ? (
							<FormLayoutEditor
								data={payload}
								editable={editable}
								errorTriggerCount={errorTriggerCount}
								errors={validationErrors}
								hideWizardStepper
								layout={decisionsLayout}
								onChange={(next) => handlePayloadChange(next as Payload)}
								validationSummary={validationSummary}
							/>
						) : null}

						{layout ? (
							<div className="border-border bg-background rounded-2xl border">
								<button
									className="text-foreground hover:bg-muted flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium"
									onClick={() => setPreviewOpen((prev) => !prev)}
									type="button"
								>
									<span className="inline-flex items-center gap-2">
										<FileTextIcon className="text-muted-foreground size-4" />
										Preview Official Form Document
									</span>
									<ChevronDownIcon
										className={`text-muted-foreground size-4 transition-transform duration-150 ${
											previewOpen ? "rotate-180" : ""
										}`}
									/>
								</button>
								{previewOpen ? (
									<div className="border-border bg-card border-t p-4">
										<FormLayoutView data={payload} layout={layout} strict />
									</div>
								) : null}
							</div>
						) : null}
					</div>
				</div>
			</div>

			<div className="border-border flex flex-wrap items-center gap-3 border-t pt-4">
				<Button
					variant="outline"
					onClick={handlePullUpstream}
					disabled={pulling || saving || !editable}
				>
					{pulling ? "Pulling..." : "Pull Program Reviews"}
				</Button>
				<Button
					variant="outline"
					onClick={auto.retry}
					disabled={loading || auto.busy}
				>
					Re-generate
				</Button>
				<Button onClick={handleSave} disabled={saving || !editable}>
					{saving ? "Saving..." : "Save"}
				</Button>
			</div>

			<Sheet
				onOpenChange={(open) => !open && setNoteDrawer(null)}
				open={noteDrawer !== null}
			>
				<SheetContent side="right">
					<SheetHeader>
						<SheetTitle>{noteDrawer?.title ?? "Notes"}</SheetTitle>
						<SheetDescription>
							Review or update notes without widening the oversight table.
						</SheetDescription>
					</SheetHeader>
					<div className="flex-1 p-4">
						<Textarea
							className="min-h-40"
							onChange={(event) =>
								setNoteDrawer((prev) =>
									prev ? { ...prev, value: event.target.value } : null,
								)
							}
							placeholder="Enter review notes…"
							value={noteDrawer?.value ?? ""}
						/>
					</div>
					<SheetFooter>
						<Button
							onClick={() => setNoteDrawer(null)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button onClick={saveNoteDrawer} type="button">
							Apply notes
						</Button>
					</SheetFooter>
				</SheetContent>
			</Sheet>
		</div>
	);
}
