"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import { useAtomValue } from "jotai";
import {
	AlertTriangleIcon,
	ArrowRightIcon,
	CheckIcon,
	ChevronDownIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
	FolderOpenIcon,
	LockIcon,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";

import { AcademicContextPicker } from "@/components/dashboard/academic-context";
import { InsideKioskContext } from "@/components/kiosk/kiosk-context";
import { Badge, type BadgeProps } from "@/components/reui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
	FORM_STATUS_LABELS,
	type FormSubmissionRecord,
	type FormSubmissionStatus,
	mySubmissionsDataAtom,
} from "@/lib/store/atoms/forms";

export type KioskStepStatus = "ready" | "completed" | "locked" | "attention";

export interface KioskStepDef {
	id: string;
	title: string;
	subtitle: string;
	status: KioskStepStatus;
	statusLabel?: string;
	lockReason?: string;
	unlockStepId?: string;
}

export interface EvidenceItemDef {
	code?: string;
	title: string;
	href: string;
	description: string;
	hint?: string;
}

export interface EvidenceGroupDef {
	label: string;
	items: EvidenceItemDef[];
}

function submissionBadgeVariant(
	status: FormSubmissionStatus,
): BadgeProps["variant"] {
	switch (status) {
		case "approved":
		case "archived":
			return "success-light";
		case "returned":
			return "warning-light";
		case "submitted":
			return "info-light";
		default:
			return "secondary";
	}
}

function latestSubmissionForCode(
	submissions: FormSubmissionRecord[],
	code: string,
	programId?: string,
	termId?: string,
): FormSubmissionRecord | undefined {
	return submissions
		.filter(
			(s) =>
				s.formType?.code === code &&
				(!programId || !s.programId || s.programId === programId) &&
				(!termId || s.termId === termId),
		)
		.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

/**
 * Keeps visited panels mounted via CSS (`block` / `hidden`) so switching steps
 * or tabs is instant (`0ms`) without unmounting tables/charts or re-fetching.
 */
export function StepPanel({
	active,
	visited,
	children,
}: {
	active: boolean;
	visited: boolean;
	children: ReactNode;
}) {
	if (!visited && !active) return null;
	return (
		<div className={active ? "block space-y-4" : "hidden"}>{children}</div>
	);
}

/** Tracks which step IDs have been visited for a given context key. */
export function useVisitedSteps(activeStepId: string, contextKey: string) {
	const [state, setState] = useState<{
		key: string;
		ids: string[];
	}>(() => ({ key: contextKey, ids: [activeStepId] }));

	useEffect(() => {
		setState((prev) => {
			if (prev.key !== contextKey) {
				return { key: contextKey, ids: [activeStepId] };
			}
			if (prev.ids.includes(activeStepId)) return prev;
			return { key: contextKey, ids: [...prev.ids, activeStepId] };
		});
	}, [activeStepId, contextKey]);

	return new Set(state.key === contextKey ? state.ids : [activeStepId]);
}

export function KioskShell({
	title,
	description,
	steps,
	activeStepId,
	onStepChange,
	hideSectionSelector = false,
	contextHeader,
	hideProgressTrack = false,
	hideFooterNav = false,
	headerAction,
	children,
	evidenceTitle,
	evidenceDescription,
	evidenceGroups,
	evidenceCompact = false,
	programId,
	termId,
}: {
	title: string;
	description: string;
	steps: KioskStepDef[];
	activeStepId: string;
	onStepChange: (stepId: string) => void;
	hideSectionSelector?: boolean;
	contextHeader?: ReactNode;
	hideProgressTrack?: boolean;
	hideFooterNav?: boolean;
	headerAction?: ReactNode;
	children: ReactNode;
	evidenceTitle?: string;
	evidenceDescription?: string;
	evidenceGroups?: EvidenceGroupDef[];
	evidenceCompact?: boolean;
	programId?: string;
	termId?: string;
}) {
	const activeIndex = Math.max(
		0,
		steps.findIndex((s) => s.id === activeStepId),
	);
	const activeStep = steps[activeIndex] ?? steps[0];
	const prevStep = activeIndex > 0 ? steps[activeIndex - 1] : null;
	const nextStep =
		activeIndex < steps.length - 1 ? steps[activeIndex + 1] : null;
	const isLocked = activeStep?.status === "locked";

	return (
		<div className="dark:bg-background min-h-full bg-slate-50/80">
			<div className="mx-auto w-full max-w-5xl space-y-5 px-6 py-6">
				{/* Top Workflow Header */}
				<div className="flex flex-wrap items-start justify-between gap-4">
					<div className="space-y-1">
						<h2 className="text-foreground text-2xl font-semibold tracking-tight">
							{title}
						</h2>
						<p className="text-muted-foreground text-sm">{description}</p>
					</div>
					{headerAction}
				</div>

				{/* Custom Context Header or Shared Academic Context */}
				{contextHeader !== undefined ? (
					contextHeader
				) : (
					<AcademicContextPicker hideSectionSelector={hideSectionSelector} />
				)}

				{/* Single Unified Slim Progress Rail */}
				{!hideProgressTrack ? (
					<nav
						aria-label={`${title} steps`}
						className="bg-card rounded-xl border px-3 py-2.5 shadow-xs"
					>
						<ol className="flex flex-wrap items-center gap-1.5 sm:gap-2">
							{steps.map((step, index) => {
								const isActive = step.id === activeStep?.id;
								const stepLocked = step.status === "locked";
								const isDone = step.status === "completed";
								const isAttention = step.status === "attention";

								const pillClasses = isActive
									? "border-blue-200 bg-blue-50/70 text-blue-950 ring-1 ring-blue-200/70 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-100 dark:ring-blue-800"
									: isAttention
										? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100/70 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
										: isDone
											? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
											: stepLocked
												? "border-transparent bg-transparent text-muted-foreground opacity-75 hover:bg-muted/50"
												: "border-border/70 bg-background text-foreground hover:bg-muted/50";

								const circleClasses = isActive
									? "bg-primary text-primary-foreground"
									: isDone
										? "bg-emerald-600 text-white"
										: isAttention
											? "bg-amber-500 text-white"
											: "bg-muted text-muted-foreground";

								return (
									<li
										key={step.id}
										className="flex items-center gap-1.5 sm:gap-2"
									>
										<button
											type="button"
											onClick={() => onStepChange(step.id)}
											aria-current={isActive ? "step" : undefined}
											title={step.subtitle}
											className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-left transition-colors ${pillClasses}`}
										>
											<span
												className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${circleClasses}`}
											>
												{isDone && !isActive ? (
													<CheckIcon className="size-3" />
												) : stepLocked ? (
													<LockIcon className="size-3" />
												) : isAttention ? (
													<AlertTriangleIcon className="size-3" />
												) : (
													index + 1
												)}
											</span>
											<span className="text-xs font-semibold whitespace-nowrap sm:text-sm">
												{step.title}
											</span>
											{isAttention && step.statusLabel ? (
												<span className="hidden rounded-full border border-amber-300 bg-amber-100/80 px-1.5 py-0.5 text-xs font-medium text-amber-900 lg:inline dark:border-amber-700 dark:bg-amber-900/40 dark:text-amber-200">
													{step.statusLabel}
												</span>
											) : null}
										</button>
										{index < steps.length - 1 ? (
											<ChevronRightIcon
												aria-hidden="true"
												className="text-muted-foreground/50 size-4 shrink-0"
											/>
										) : null}
									</li>
								);
							})}
						</ol>
					</nav>
				) : null}

				{/* Prerequisite Gate Card (when active step is locked) */}
				{!hideProgressTrack && isLocked ? (
					<section className="bg-card space-y-4 rounded-xl border p-6 shadow-xs">
						<div className="flex items-start gap-3">
							<span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-full border">
								<LockIcon className="size-5" />
							</span>
							<div className="space-y-1">
								<div className="flex flex-wrap items-center gap-2">
									<h3 className="text-foreground text-base font-semibold">
										{activeStep.title} is locked
									</h3>
									<Badge variant="secondary" size="sm">
										{activeStep.statusLabel ?? "Prerequisite required"}
									</Badge>
								</div>
								<p className="text-muted-foreground text-sm">
									{activeStep.lockReason ??
										"Complete the prerequisite step before opening this stage."}
								</p>
							</div>
						</div>
						{activeStep.unlockStepId ? (
							<div>
								<Button
									type="button"
									onClick={() => onStepChange(activeStep.unlockStepId!)}
								>
									Go to Prerequisite Step
									<ArrowRightIcon className="ml-1.5 size-4" />
								</Button>
							</div>
						) : null}
					</section>
				) : null}

				{/* Keep visited step children mounted so step transitions take 0ms */}
				{!hideProgressTrack ? (
					<InsideKioskContext.Provider value={true}>
						<div className={isLocked ? "hidden" : "space-y-4"}>{children}</div>
					</InsideKioskContext.Provider>
				) : null}

				{/* Linear Prev / Next Controls (hidden when inner cards own primary CTA) */}
				{!hideProgressTrack && !hideFooterNav ? (
					<div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
						<div>
							{prevStep ? (
								<Button
									type="button"
									variant="outline"
									onClick={() => onStepChange(prevStep.id)}
								>
									<ChevronLeftIcon className="mr-1.5 size-4" />
									Previous: {prevStep.title}
								</Button>
							) : null}
						</div>
						<div>
							{nextStep ? (
								<Button type="button" onClick={() => onStepChange(nextStep.id)}>
									Continue to Next Step
									<ChevronRightIcon className="ml-1.5 size-4" />
								</Button>
							) : null}
						</div>
					</div>
				) : null}

				{/* Collapsed-by-default Specialized Evidence & Surveys Drawer */}
				{evidenceGroups && evidenceGroups.length > 0 ? (
					<SpecializedEvidenceDrawer
						title={evidenceTitle ?? "Specialized Evidence & Surveys"}
						description={
							evidenceDescription ??
							"Optional, periodic, or program-elective compliance forms."
						}
						groups={evidenceGroups}
						compact={evidenceCompact}
						programId={programId}
						termId={termId}
					/>
				) : null}
			</div>
		</div>
	);
}

export function SpecializedEvidenceDrawer({
	title,
	description,
	groups,
	compact = false,
	programId,
	termId,
}: {
	title: string;
	description: string;
	groups: EvidenceGroupDef[];
	compact?: boolean;
	programId?: string;
	termId?: string;
}) {
	const submissions = useAtomValue(mySubmissionsDataAtom);

	return (
		<section
			className={
				compact
					? "border-border/80 overflow-hidden rounded-xl border border-dashed bg-transparent"
					: "bg-card overflow-hidden rounded-xl border shadow-xs"
			}
		>
			<Collapsible.Root defaultOpen={false}>
				<Collapsible.Trigger
					className={
						compact
							? "hover:bg-card/80 group/drawer flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors"
							: "hover:bg-muted/50 group/drawer flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors"
					}
				>
					<div className="flex items-center gap-2.5">
						<FolderOpenIcon className="text-muted-foreground size-4 shrink-0" />
						<div>
							<p
								className={
									compact
										? "text-muted-foreground group-hover/drawer:text-foreground text-xs font-medium transition-colors sm:text-sm"
										: "text-foreground text-sm font-semibold"
								}
							>
								{title}
							</p>
							{!compact ? (
								<p className="text-muted-foreground mt-0.5 text-xs">
									{description}
								</p>
							) : null}
						</div>
					</div>
					<span className="text-muted-foreground inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium">
						<span>{compact ? "Browse forms" : "Show / Hide"}</span>
						<ChevronDownIcon className="size-3.5 transition-transform duration-150 group-data-panel-open/drawer:rotate-180" />
					</span>
				</Collapsible.Trigger>
				<Collapsible.Panel>
					<div className="bg-card space-y-6 border-t p-5">
						{compact && description ? (
							<p className="text-muted-foreground text-xs">{description}</p>
						) : null}
						{groups.map((group) => (
							<div key={group.label} className="space-y-3">
								<h4 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
									{group.label}
								</h4>
								<div className="grid gap-3 sm:grid-cols-2">
									{group.items.map((item) => {
										const latest = item.code
											? latestSubmissionForCode(
													submissions,
													item.code,
													programId,
													termId,
												)
											: undefined;
										return (
											<div
												key={item.href}
												className="bg-background flex flex-col justify-between gap-3 rounded-lg border p-3.5"
											>
												<div className="space-y-1.5">
													<div className="flex flex-wrap items-center justify-between gap-2">
														<p className="text-foreground text-sm font-medium">
															{item.title}
														</p>
														{latest ? (
															<Badge
																size="sm"
																variant={submissionBadgeVariant(latest.status)}
															>
																{FORM_STATUS_LABELS[latest.status]}
															</Badge>
														) : null}
													</div>
													<p className="text-muted-foreground text-xs">
														{item.description}
													</p>
													{item.hint ? (
														<p className="text-xs font-medium text-amber-700">
															{item.hint}
														</p>
													) : null}
												</div>
												<div>
													<Link
														href={item.href}
														className={buttonVariants({
															size: "sm",
															variant: "outline",
														})}
													>
														Open Form
														<ArrowRightIcon className="ml-1.5 size-3.5" />
													</Link>
												</div>
											</div>
										);
									})}
								</div>
							</div>
						))}
					</div>
				</Collapsible.Panel>
			</Collapsible.Root>
		</section>
	);
}
