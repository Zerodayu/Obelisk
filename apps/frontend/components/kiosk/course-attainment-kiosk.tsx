"use client";

import { useAtomValue, useSetAtom } from "jotai";
import {
	ArrowLeftIcon,
	ArrowRightIcon,
	BookOpenIcon,
	ChevronLeftIcon,
	ChevronRightIcon,
	DownloadIcon,
	ExternalLinkIcon,
	PlusIcon,
	RefreshCwIcon,
} from "lucide-react";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";

import { AddClassSectionDialog } from "@/components/dashboard/add-class-section-dialog";
import { ActionTakenForm } from "@/components/forms/action-taken-form";
import { CarForm } from "@/components/forms/car-form";
import { ClassRecordUpload } from "@/components/forms/class-record-upload";
import { CloSummaryForm } from "@/components/forms/clo-summary-form";
import {
	type EvidenceGroupDef,
	KioskShell,
	type KioskStepDef,
	StepPanel,
	useVisitedSteps,
} from "@/components/kiosk/kiosk-shell";
import {
	getOrFetchCourseStatus,
	invalidateCourseStatus,
} from "@/components/kiosk/workflow-status-cache";
import { CloVerifyTabs } from "@/components/outcomes/clo-verify-tabs";
import { Badge } from "@/components/reui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast, toastError } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api-client";
import { canAccess } from "@/lib/role-access";
import {
	type ClassSection,
	selectedClassSectionAtom,
	selectedClassSectionIdAtom,
	selectedProgramIdAtom,
	selectedTermIdAtom,
	setClassSectionContextAtom,
} from "@/lib/store/atoms/academic";
import {
	ingestStatusAtom,
	resetIngestAtom,
	sectionAtUploadAtom,
	type UploadHistoryRecord,
} from "@/lib/store/atoms/ingest";
import {
	scopedNarrativeCacheAtom,
	scopedSectionNarrativeKey,
	toPdfAdvisoryNarrative,
} from "@/lib/store/atoms/scoped-narrative";
import { userAtom } from "@/lib/store/atoms/user";
import { listClassSections, listClos } from "@/server/actions/academic";
import { type AtRiskFlagRow, listAtRiskFlags } from "@/server/actions/at-risk";
import { listCloPloMaps } from "@/server/actions/plan";
import { generateCloSummary } from "@/server/actions/rollup";

interface SectionCardStatus {
	hasRun: boolean;
	atRiskStudents: number;
	atRiskFlags: number;
}

function formatSemesterLabel(semester: string): string {
	const clean = semester.trim();
	if (clean === "1") return "1st Sem";
	if (clean === "2") return "2nd Sem";
	if (clean === "3" || clean.toLowerCase().includes("sum")) return "Summer";
	return clean;
}

function sectionYearHint(sectionCode: string): string {
	const trimmed = sectionCode.trim();
	if (!trimmed) return "Section —";
	return /^y\d/i.test(trimmed) ? trimmed : `Section ${trimmed}`;
}

const COURSE_EVIDENCE_GROUPS: EvidenceGroupDef[] = [
	{
		label: "Mid-Cycle & Surveys",
		items: [
			{
				code: "mid_cycle_attainment",
				title: "Mid-Cycle CLO Attainment Summary",
				href: "/forms/check/mid-cycle-attainment",
				description: "Optional mid-term cohort CLO check before finals.",
			},
			{
				code: "clo_achievement_survey",
				title: "CLO Achievement Survey",
				href: "/forms/manual/clo_achievement_survey",
				description: "Student self-assessment questionnaire on CLO mastery.",
			},
			{
				code: "clo_perception_survey",
				title: "CLO Perception Survey Tabulation",
				href: "/forms/check/clo-perception-survey",
				description:
					"Course-level student perception ratings vs direct scores.",
			},
			{
				code: "multi_section_clo_consolidation",
				title: "Multi-Section CLO Consolidation",
				href: "/forms/manual/multi_section_clo_consolidation",
				description:
					"Merge direct course report and perception results across sections.",
			},
			{
				code: "peer_observation",
				title: "Peer Observation Record",
				href: "/forms/check/peer-observation",
				description: "7-criterion peer teaching observation record.",
			},
		],
	},
	{
		label: "Practicum & Capstone",
		items: [
			{
				code: "ojt_supervisor_evaluation",
				title: "OJT / Internship Supervisor Evaluation",
				href: "/forms/manual/ojt_supervisor_evaluation",
				description: "Industry supervisor competency ratings for OJT courses.",
			},
			{
				code: "portfolio_assessment_record",
				title: "Portfolio Assessment Record",
				href: "/forms/check/portfolio-assessment",
				description: "Rubric-scored portfolio evidence aligned to CLOs.",
			},
			{
				code: "capstone_panel_evaluation",
				title: "Capstone Panel Evaluation",
				href: "/forms/check/capstone-panel",
				description:
					"Requires at least 2 faculty and 1 industry panelist before submit.",
			},
			{
				code: "ojt_satisfactory_summary",
				title: "Cohort OJT Satisfactory Rate Summary",
				href: "/forms/manual/ojt_satisfactory_summary",
				description: "Program-level summary of satisfactory OJT placements.",
			},
			{
				code: "exhibition_feedback",
				title: "Portfolio Exhibition Feedback",
				href: "/forms/check/exhibition-feedback",
				description: "Industry guest ratings (minimum 3 guests required).",
			},
		],
	},
];

interface CloSummaryMiniPayload {
	classSectionId: string;
	generatedAt: string;
	course: { code: string; title: string };
	sectionCode: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	facultyName?: string | null;
	summary: {
		averagePct: number | null;
		level: string | null;
		belowCount: number;
		totalCount: number;
		cloAttainmentRatePct?: number | null;
		atRiskStudentsCount?: number | null;
		atRiskFlagsCount?: number | null;
	};
	rows: {
		cloCode: string;
		cloDescription?: string;
		ploCode?: string | null;
		weightedAvgPct: number | null;
		cloAttainmentRatePct?: number;
		level: string | null;
		status: string;
	}[];
}

/**
 * First workflow step a section still needs input on. Unknown counts
 * (`null`) fall back to CLO verification, which shows their status.
 */
function firstNeededStep(input: {
	hasRun: boolean;
	atRiskFlags: number;
	cloCount: number | null;
	mapCount: number | null;
}): string {
	if (!input.hasRun) return "upload-record";
	if (
		input.cloCount == null ||
		input.mapCount == null ||
		input.cloCount === 0 ||
		input.mapCount === 0
	) {
		return "verify-clos";
	}
	if (input.atRiskFlags > 0) return "at-risk";
	return "section-car";
}

export function CourseAttainmentKiosk() {
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const classSectionId = useAtomValue(selectedClassSectionIdAtom);
	const selectedSection = useAtomValue(selectedClassSectionAtom);
	const ingestStatus = useAtomValue(ingestStatusAtom);
	const sectionAtUpload = useAtomValue(sectionAtUploadAtom);
	const user = useAtomValue(userAtom);
	const scopedCache = useAtomValue(scopedNarrativeCacheAtom);
	const setSectionContext = useSetAtom(setClassSectionContextAtom);
	const resetIngest = useSetAtom(resetIngestAtom);

	const [isMounted, setIsMounted] = useState(false);
	useEffect(() => {
		setIsMounted(true);
	}, []);

	const [sections, setSections] = useState<ClassSection[]>([]);
	const [loadingSections, setLoadingSections] = useState(false);
	const [sectionStatuses, setSectionStatuses] = useState<
		Record<string, SectionCardStatus>
	>({});
	const [addSectionOpen, setAddSectionOpen] = useState(false);

	const [activeStepId, setActiveStepId] = useState("upload-record");
	// NOTE: context whose step was already auto-picked, so a status refresh
	// never yanks the user off the step they are working on.
	const autoStepRef = useRef<string | null>(null);
	const [statusReadyKey, setStatusReadyKey] = useState("");
	const [step3Tab, setStep3Tab] = useState<"summary" | "car">("summary");
	const [step3VisitedMap, setStep3VisitedMap] = useState<Set<string>>(
		() => new Set(["summary"]),
	);

	const [checking, setChecking] = useState(false);
	const [cloCount, setCloCount] = useState<number | null>(null);
	const [mapCount, setMapCount] = useState<number | null>(null);
	const [hasComputationRun, setHasComputationRun] = useState(false);
	const [atRiskFlags, setAtRiskFlags] = useState<AtRiskFlagRow[]>([]);
	const [exportingPdf, setExportingPdf] = useState(false);

	const hasSection = isMounted && Boolean(classSectionId.trim());
	const contextKey = `${programId}|${termId}|${classSectionId}`;
	const visitedSteps = useVisitedSteps(activeStepId, contextKey);

	useEffect(() => {
		setStep3VisitedMap(new Set(["summary"]));
	}, [contextKey]);

	const loadSectionCards = useCallback(async () => {
		setLoadingSections(true);
		try {
			let loadedSections: ClassSection[] = [];
			const res = await listClassSections();
			if (res.ok && res.data.length > 0) {
				loadedSections = res.data;
			} else {
				loadedSections = await api
					.get<ClassSection[]>("/academic/class-sections")
					.catch(() => []);
			}
			setSections(loadedSections);

			if (loadedSections.length === 0) {
				setSectionStatuses({});
				return;
			}

			const [flagsRes, historyRes] = await Promise.all([
				listAtRiskFlags().catch(() => null),
				api.get<UploadHistoryRecord[]>("/ingest/history").catch(() => []),
			]);

			const completedFromHistory = new Set(
				(historyRes ?? [])
					.filter((h) => h.status === "completed" && h.computationRunId)
					.map((h) => h.classSectionId),
			);

			const flagsBySection = new Map<
				string,
				{ flags: number; students: Set<string> }
			>();
			if (flagsRes?.ok) {
				for (const flag of flagsRes.data) {
					const sid = flag.cloAttainment?.classSectionId;
					if (!sid) continue;
					const entry = flagsBySection.get(sid) ?? {
						flags: 0,
						students: new Set<string>(),
					};
					entry.flags += 1;
					entry.students.add(flag.studentId);
					flagsBySection.set(sid, entry);
				}
			}

			// Verify rollup presence for sections without an explicit completed upload row
			const unverifiedSections = loadedSections.filter(
				(s) => !completedFromHistory.has(s.id) && !flagsBySection.has(s.id),
			);
			const rollupChecks = await Promise.all(
				unverifiedSections.slice(0, 20).map(async (s) => {
					const runCheck = await api
						.get<{ rows?: unknown[] }>("/rollup/clo-attainment", {
							query: { classSectionId: s.id },
						})
						.catch(() => null);
					return [
						s.id,
						Boolean(runCheck?.rows && runCheck.rows.length > 0),
					] as const;
				}),
			);
			const rollupReadySet = new Set(
				rollupChecks.filter(([, ok]) => ok).map(([id]) => id),
			);

			const nextStatuses: Record<string, SectionCardStatus> = {};
			for (const s of loadedSections) {
				const flagEntry = flagsBySection.get(s.id);
				const atRiskCount = flagEntry?.flags ?? 0;
				const hasRun =
					completedFromHistory.has(s.id) ||
					rollupReadySet.has(s.id) ||
					atRiskCount > 0;
				nextStatuses[s.id] = {
					hasRun,
					atRiskFlags: atRiskCount,
					atRiskStudents: flagEntry?.students.size ?? 0,
				};
			}
			setSectionStatuses(nextStatuses);
		} finally {
			setLoadingSections(false);
		}
	}, []);

	useEffect(() => {
		if (!isMounted || hasSection) return;
		void loadSectionCards();
	}, [isMounted, hasSection, loadSectionCards]);

	const handleSelectSection = useCallback(
		(section: ClassSection) => {
			if (sectionAtUpload && sectionAtUpload !== section.id) {
				resetIngest();
			}
			setSectionContext(section);
			// NOTE: land on the first step the section still needs — a saved upload
			// skips straight ahead; mark it applied so the load-time redirect below
			// does not move the user again.
			autoStepRef.current = `${section.course.programId}|${section.term.id}|${section.id}`;
			const cardStatus = sectionStatuses[section.id];
			setActiveStepId(
				firstNeededStep({
					hasRun: cardStatus?.hasRun ?? false,
					atRiskFlags: cardStatus?.atRiskFlags ?? 0,
					cloCount: null,
					mapCount: null,
				}),
			);
		},
		[resetIngest, sectionAtUpload, sectionStatuses, setSectionContext],
	);

	const handleSwitchClass = useCallback(() => {
		setSectionContext(null);
		setActiveStepId("upload-record");
	}, [setSectionContext]);

	const cacheKey = `${classSectionId.trim()}|${selectedSection?.course.id ?? ""}|${
		selectedSection?.course.programId || programId.trim()
	}`;

	const checkPrerequisites = useCallback(
		async (forceRefresh = false) => {
			const sectionId = classSectionId.trim();
			if (!sectionId) {
				setCloCount(null);
				setMapCount(null);
				setHasComputationRun(false);
				setAtRiskFlags([]);
				return;
			}

			if (forceRefresh) invalidateCourseStatus(cacheKey);
			setChecking(true);
			try {
				const courseId = selectedSection?.course.id;
				const resolvedProgramId =
					selectedSection?.course.programId || programId.trim();

				const status = await getOrFetchCourseStatus(cacheKey, async () => {
					const [cloCheck, mapCheck, runCheck, flagsRes] = await Promise.all([
						courseId ? listClos(courseId) : Promise.resolve(null),
						resolvedProgramId && courseId
							? listCloPloMaps(resolvedProgramId, courseId)
							: Promise.resolve(null),
						api
							.get<{ classSectionId?: string; rows?: unknown[] }>(
								"/rollup/clo-attainment",
								{ query: { classSectionId: sectionId } },
							)
							.catch(() => null),
						listAtRiskFlags(sectionId).catch(() => null),
					]);

					return {
						cloCount: cloCheck?.ok ? cloCheck.data.length : null,
						mapCount: mapCheck?.ok ? mapCheck.data.length : null,
						hasComputationRun: Boolean(
							runCheck?.rows && runCheck.rows.length > 0,
						),
						atRiskFlags: flagsRes?.ok ? flagsRes.data : [],
					};
				});

				setCloCount(status.cloCount);
				setMapCount(status.mapCount);
				setHasComputationRun(status.hasComputationRun);
				setAtRiskFlags(status.atRiskFlags);
			} finally {
				setChecking(false);
			}
		},
		[cacheKey, classSectionId, programId, selectedSection],
	);

	useEffect(() => {
		let cancelled = false;
		void checkPrerequisites(false).then(() => {
			if (!cancelled) setStatusReadyKey(contextKey);
		});
		return () => {
			cancelled = true;
		};
	}, [checkPrerequisites, contextKey]);

	// NOTE: one-shot redirect on open — the sidebar should land on the step that
	// still needs input, not always the first one (an upload may already be saved).
	useEffect(() => {
		if (!hasSection || statusReadyKey !== contextKey) return;
		if (autoStepRef.current === contextKey) return;
		autoStepRef.current = contextKey;
		setActiveStepId(
			firstNeededStep({
				hasRun: hasComputationRun,
				atRiskFlags: atRiskFlags.length,
				cloCount,
				mapCount,
			}),
		);
	}, [
		hasSection,
		statusReadyKey,
		contextKey,
		hasComputationRun,
		atRiskFlags,
		cloCount,
		mapCount,
	]);

	useEffect(() => {
		if (ingestStatus === "completed") {
			void checkPrerequisites(true);
		}
	}, [ingestStatus, checkPrerequisites]);

	const handleExportMiniReport = useCallback(async () => {
		const sectionId = classSectionId.trim();
		if (!sectionId || exportingPdf) return;
		// NOTE: open the tab before any await — after one, browsers block it as a popup; opens PDF instead of downloading.
		const tab = window.open("", "_blank");
		if (!tab) {
			toastError({
				title: "Pop-up blocked",
				description: "Allow pop-ups for this site to view the PDF.",
				scope: "workflow:clo-mini-report",
			});
			return;
		}
		setExportingPdf(true);
		try {
			const generated = await generateCloSummary({ classSectionId: sectionId });
			if (!generated.ok) {
				tab.close();
				toastError({
					title: "PDF export failed",
					description: generated.error,
					scope: "workflow:clo-mini-report",
				});
				return;
			}
			const payload = generated.data
				.payload as unknown as CloSummaryMiniPayload;
			const resolvedFacultyName =
				payload.facultyName ??
				(selectedSection?.id === payload.classSectionId
					? selectedSection.faculty?.name
					: undefined) ??
				selectedSection?.faculty?.name ??
				user?.name ??
				"Faculty";

			const [{ pdf }, { CourseAttainmentMiniReport }] = await Promise.all([
				import("@react-pdf/renderer"),
				import("@/components/pdf/course-attainment-mini-report"),
			]);

			const blob = await pdf(
				<CourseAttainmentMiniReport
					course={payload.course}
					sectionCode={payload.sectionCode}
					program={payload.program}
					term={payload.term}
					facultyName={resolvedFacultyName}
					summary={{
						averagePct: payload.summary.averagePct,
						level: payload.summary.level,
						belowCount: payload.summary.belowCount,
						totalCount: payload.summary.totalCount,
						cloAttainmentRatePct: payload.summary.cloAttainmentRatePct ?? null,
						atRiskStudentsCount: payload.summary.atRiskStudentsCount ?? null,
						atRiskFlagsCount: payload.summary.atRiskFlagsCount ?? null,
					}}
					atRiskCount={payload.summary.atRiskStudentsCount ?? 0}
					rows={payload.rows.map((row) => ({
						cloCode: row.cloCode,
						cloDescription: row.cloDescription ?? row.cloCode,
						mappedPlos: row.ploCode ? [row.ploCode] : [],
						weightedAvgPct: row.weightedAvgPct,
						cloAttainmentRatePct: row.cloAttainmentRatePct ?? null,
						level: row.level,
						status: row.status,
					}))}
					advisoryNarrative={toPdfAdvisoryNarrative(
						scopedCache[scopedSectionNarrativeKey(sectionId)],
					)}
					generatedAt={payload.generatedAt}
				/>,
			).toBlob();

			const url = URL.createObjectURL(blob);
			tab.location.href = url;
			// NOTE: the new tab still needs the URL — revoke later, not immediately.
			setTimeout(() => URL.revokeObjectURL(url), 60_000);
			toast.success({ title: "PDF opened", description: "Course Mini-Report" });
		} catch (error) {
			tab.close();
			toastError({
				title: "PDF export failed",
				description:
					error instanceof ApiError || error instanceof Error
						? error.message
						: "Could not build the PDF.",
				scope: "workflow:clo-mini-report",
			});
		} finally {
			setExportingPdf(false);
		}
	}, [classSectionId, exportingPdf, scopedCache, selectedSection, user?.name]);

	const uniqueAtRiskStudents = new Set(atRiskFlags.map((f) => f.studentId))
		.size;
	const totalAtRiskFlags = atRiskFlags.length;
	const canAddSection =
		canAccess(user?.role, "manageClassSections") &&
		(user?.role === "system_admin" || !!user?.programId);

	const steps: KioskStepDef[] = [
		{
			id: "upload-record",
			title: "Download & Upload Record",
			subtitle: "Download F01 template, upload workbook & save",
			status: hasComputationRun ? "completed" : "ready",
			statusLabel: hasComputationRun ? "Saved" : "Ready",
		},
		{
			id: "verify-clos",
			title: "Verify CLOs & Map",
			subtitle: "Review auto-filled course outcomes & CLO–PLO connections",
			status:
				hasSection && (cloCount ?? 0) > 0 && (mapCount ?? 0) > 0
					? "completed"
					: "ready",
			statusLabel: hasSection
				? `${cloCount ?? 0} CLOs · ${mapCount ?? 0} maps`
				: "Select class",
		},
		{
			id: "section-car",
			title: "Attainment & CAR",
			subtitle: "CLO Attainment Summary & Course Report",
			status: !hasSection
				? "locked"
				: hasComputationRun
					? "completed"
					: "locked",
			statusLabel: hasComputationRun ? "Unlocked" : "Needs Upload",
			lockReason: !hasSection
				? "Select a class section first, then upload and save your class record in Step 1."
				: "Upload and save a class record workbook in Step 1 to unlock Section Attainment Summary and Course Assessment Report.",
			unlockStepId: "upload-record",
		},
		{
			id: "at-risk",
			title: "At-Risk Remediation",
			subtitle: "Action-Taken Record for flagged students",
			status: !hasComputationRun
				? "locked"
				: totalAtRiskFlags > 0
					? "attention"
					: "completed",
			statusLabel: !hasComputationRun
				? "Needs Upload"
				: totalAtRiskFlags > 0
					? `${uniqueAtRiskStudents} students · ${totalAtRiskFlags} flags`
					: "All clear",
			lockReason:
				"Upload and save a class record in Step 1 first so at-risk student flags can be computed.",
			unlockStepId: "upload-record",
		},
	];

	const entryGate = (
		<div className="space-y-4">
			<div className="bg-card space-y-5 rounded-xl border p-6 shadow-xs">
				<div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
					<div className="min-w-0 flex-1 space-y-1">
						<h3 className="text-foreground text-lg font-semibold">
							Select a Class Section
						</h3>
						<p className="text-muted-foreground text-sm">
							Choose one of your assigned classes below to upload your class
							record, review the auto-filled CLOs, and file your Course
							Assessment Report.
						</p>
					</div>
					{canAddSection ? (
						<Button
							type="button"
							variant="outline"
							onClick={() => setAddSectionOpen(true)}
						>
							<PlusIcon className="mr-1.5 size-4" />
							Add Class Section
						</Button>
					) : null}
				</div>

				{!isMounted || loadingSections ? (
					<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
						{[1, 2, 3].map((slot) => (
							<div
								key={slot}
								className="bg-muted/40 border-border h-36 animate-pulse rounded-xl border"
							/>
						))}
					</div>
				) : sections.length === 0 ? (
					<div className="border-border bg-muted/20 flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center">
						<BookOpenIcon className="text-muted-foreground size-8" />
						<div className="space-y-1">
							<p className="text-foreground text-sm font-semibold">
								No Assigned Class Sections Found
							</p>
							<p className="text-muted-foreground text-xs">
								Create a class section to initialize your Course Outcomes and
								class record template.
							</p>
						</div>
						{canAddSection ? (
							<Button
								type="button"
								variant="outline"
								onClick={() => setAddSectionOpen(true)}
							>
								<PlusIcon className="mr-1.5 size-3.5" />
								Add Class Section
							</Button>
						) : null}
					</div>
				) : (
					<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
						{sections.map((section) => {
							const cardStatus = sectionStatuses[section.id];
							const flags = cardStatus?.atRiskFlags ?? 0;
							const ready = cardStatus?.hasRun ?? false;

							const badgeLabel =
								flags > 0
									? "At-Risk Action Needed"
									: ready
										? "Attainment Ready"
										: "Needs Upload";
							const badgeClasses =
								flags > 0
									? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
									: ready
										? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
										: "border-blue-200 bg-blue-50/80 text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200";

							return (
								<button
									key={section.id}
									type="button"
									onClick={() => handleSelectSection(section)}
									className="bg-background hover:border-primary/50 hover:bg-card group flex h-full flex-col justify-between gap-4 rounded-xl border p-4 text-left shadow-xs transition-all hover:shadow-md"
								>
									<div className="space-y-2.5">
										<div className="flex flex-wrap items-center justify-between gap-2">
											<span className="rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-950 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-100">
												{section.course.code}
											</span>
											<span
												className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeClasses}`}
											>
												{badgeLabel}
											</span>
										</div>
										<p className="text-foreground line-clamp-2 text-sm font-semibold">
											{section.course.title}
										</p>
										<p className="text-muted-foreground text-xs">
											{sectionYearHint(section.sectionCode)} ·{" "}
											{section.term.schoolYear}{" "}
											{formatSemesterLabel(section.term.semester)}
										</p>
									</div>

									<div className="flex items-center justify-between border-t pt-2.5 text-xs">
										<span className="text-muted-foreground">
											{flags > 0
												? `${cardStatus.atRiskStudents} flagged student${cardStatus.atRiskStudents === 1 ? "" : "s"}`
												: ready
													? "CAR & CLO ready"
													: "Pending workbook"}
										</span>
										<span className="text-primary inline-flex items-center gap-1 font-semibold group-hover:underline">
											Open
											<ArrowRightIcon className="size-3.5" />
										</span>
									</div>
								</button>
							);
						})}
					</div>
				)}
			</div>

			<AddClassSectionDialog
				open={addSectionOpen}
				onOpenChange={setAddSectionOpen}
				onCreated={(created) => {
					setSections((prev) => [
						created,
						...prev.filter((item) => item.id !== created.id),
					]);
					handleSelectSection(created);
				}}
			/>
		</div>
	);

	const activeClassStrip = selectedSection ? (
		<div className="bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 shadow-xs">
			<div className="flex flex-wrap items-center gap-2.5">
				<span className="bg-primary text-primary-foreground rounded-xl px-2.5 py-1 text-xs font-semibold">
					{selectedSection.course.code}
				</span>
				<div>
					<p className="text-foreground text-sm font-semibold">
						{selectedSection.course.title}
					</p>
					<p className="text-muted-foreground text-xs">
						{sectionYearHint(selectedSection.sectionCode)} ·{" "}
						{selectedSection.term.schoolYear}{" "}
						{formatSemesterLabel(selectedSection.term.semester)}
						{selectedSection.faculty?.name
							? ` · ${selectedSection.faculty.name}`
							: ""}
					</p>
				</div>
				{totalAtRiskFlags > 0 ? (
					<span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
						At-Risk Action Needed ({uniqueAtRiskStudents})
					</span>
				) : hasComputationRun ? (
					<span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
						Attainment Ready
					</span>
				) : (
					<span className="rounded-full border border-blue-200 bg-blue-50/80 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
						Needs Upload
					</span>
				)}
			</div>

			<div className="flex items-center gap-2">
				<Button
					type="button"
					variant="ghost"
					disabled={checking}
					onClick={() => void checkPrerequisites(true)}
				>
					<RefreshCwIcon
						className={`mr-1.5 size-3.5 ${checking ? "animate-spin" : ""}`}
					/>
					Refresh
				</Button>
				<Button type="button" variant="outline" onClick={handleSwitchClass}>
					<ArrowLeftIcon className="mr-1.5 size-3.5" />
					Switch Class
				</Button>
			</div>
		</div>
	) : null;

	return (
		<KioskShell
			title="Course Attainment & Reporting"
			description={
				hasSection
					? "Work through each step below for your selected class section."
					: "Select one of your assigned classes below to launch its 4-step OBE workflow."
			}
			steps={steps}
			activeStepId={activeStepId}
			onStepChange={(id) => {
				// NOTE: an explicit step pick wins over the one-shot redirect.
				autoStepRef.current = contextKey;
				setActiveStepId(id);
			}}
			contextHeader={hasSection ? activeClassStrip : entryGate}
			hideProgressTrack={!hasSection}
			hideFooterNav
			evidenceCompact
			evidenceTitle="Need to file Mid-Cycle, Perception Survey, OJT, or Capstone forms?"
			evidenceDescription="Optional mid-cycle, perception survey, peer observation, OJT, portfolio, and capstone compliance forms."
			evidenceGroups={hasSection ? COURSE_EVIDENCE_GROUPS : undefined}
			programId={programId}
			termId={termId}
		>
			<StepPanel
				active={activeStepId === "verify-clos"}
				visited={visitedSteps.has("verify-clos")}
			>
				<div className="bg-card overflow-hidden rounded-xl border shadow-xs">
					<div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-200 bg-blue-50/70 px-5 py-4 text-blue-950 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-100">
						<div className="flex items-start gap-3">
							<span className="bg-primary text-primary-foreground mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
								2
							</span>
							<div className="space-y-0.5">
								<h3 className="text-base font-semibold">
									Verify CLOs &amp; Map
								</h3>
								<p className="text-xs text-blue-900/80 dark:text-blue-200/80">
									Review Course Learning Outcomes and CLO–PLO connections. A
									class-record upload fills them in automatically.
								</p>
							</div>
						</div>
					</div>

					<div className="p-5">
						<CloVerifyTabs
							key={contextKey}
							programId={programId}
							termId={termId}
							cloCount={cloCount}
							mapCount={mapCount}
							headerExtra={
								<Link
									href="/clo-management"
									className={buttonVariants({ variant: "outline" })}
								>
									Full Page
									<ExternalLinkIcon className="ml-1.5 size-3.5" />
								</Link>
							}
							footer={
								<div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
									<Button
										type="button"
										variant="outline"
										onClick={() => setActiveStepId("upload-record")}
									>
										<ChevronLeftIcon className="mr-1.5 size-4" />
										Previous: Download &amp; Upload Record
									</Button>
									{hasComputationRun ? (
										<Button
											type="button"
											onClick={() => setActiveStepId("section-car")}
										>
											Next: Attainment &amp; CAR
											<ChevronRightIcon className="ml-1.5 size-4" />
										</Button>
									) : null}
								</div>
							}
						/>
					</div>
				</div>
			</StepPanel>

			<StepPanel
				active={activeStepId === "upload-record"}
				visited={visitedSteps.has("upload-record")}
			>
				<div className="space-y-4">
					<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-5 py-4 text-blue-950 shadow-xs dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-100">
						<div className="flex items-start gap-3">
							<span className="bg-primary text-primary-foreground mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
								1
							</span>
							<div className="space-y-0.5">
								<h3 className="text-base font-semibold">
									Download &amp; Upload Record
								</h3>
								<p className="text-xs text-blue-900/80 dark:text-blue-200/80">
									Follow the 3-step checklist below to download the F01 template
									(if needed), upload your workbook, and save attainment
									metrics.
								</p>
							</div>
						</div>
						{hasComputationRun ? (
							<span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
								Computation Run Saved
							</span>
						) : null}
					</div>

					<ClassRecordUpload initialStep={2} />

					<div className="flex items-center justify-end pt-1">
						{hasComputationRun ? (
							<Button
								type="button"
								onClick={() => {
									void checkPrerequisites(true);
									setActiveStepId("verify-clos");
								}}
							>
								Next: Verify CLOs &amp; Map
								<ChevronRightIcon className="ml-1.5 size-4" />
							</Button>
						) : null}
					</div>
				</div>
			</StepPanel>

			{hasComputationRun ? (
				<StepPanel
					active={activeStepId === "section-car"}
					visited={visitedSteps.has("section-car")}
				>
					<div className="bg-card overflow-hidden rounded-xl border shadow-xs">
						<div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-200 bg-blue-50/70 px-5 py-4 text-blue-950 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-100">
							<div className="flex items-start gap-3">
								<span className="bg-primary text-primary-foreground mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
									3
								</span>
								<div className="space-y-0.5">
									<div className="flex flex-wrap items-center gap-2">
										<h3 className="text-base font-semibold">
											Attainment &amp; CAR
										</h3>
										<Badge variant="success-light">
											Computation Run Active
										</Badge>
									</div>
									<p className="text-xs text-blue-900/80 dark:text-blue-200/80">
										Review computed per-CLO attainment, export your 1-page
										mini-report PDF, and submit your Course Assessment Report.
									</p>
								</div>
							</div>

							<div className="flex flex-wrap items-center gap-2">
								<div className="bg-card/90 inline-flex items-center rounded-xl border p-0.5">
									<button
										type="button"
										onClick={() => {
											setStep3Tab("summary");
											setStep3VisitedMap(
												(prev) => new Set([...prev, "summary"]),
											);
										}}
										className={`rounded-xl px-2.5 py-1 text-xs font-medium transition-colors ${
											step3Tab === "summary"
												? "bg-blue-50 text-blue-950 shadow-xs dark:bg-blue-900/50 dark:text-blue-100"
												: "text-muted-foreground hover:text-foreground"
										}`}
									>
										CLO Attainment Summary
									</button>
									<button
										type="button"
										onClick={() => {
											setStep3Tab("car");
											setStep3VisitedMap((prev) => new Set([...prev, "car"]));
										}}
										className={`rounded-xl px-2.5 py-1 text-xs font-medium transition-colors ${
											step3Tab === "car"
												? "bg-blue-50 text-blue-950 shadow-xs dark:bg-blue-900/50 dark:text-blue-100"
												: "text-muted-foreground hover:text-foreground"
										}`}
									>
										Course Assessment Report
									</button>
								</div>
								<Button
									type="button"
									variant="outline"
									disabled={exportingPdf}
									onClick={() => void handleExportMiniReport()}
								>
									<DownloadIcon className="mr-1.5 size-3.5" />
									{exportingPdf ? "Exporting…" : "Export Mini-Report PDF"}
								</Button>
							</div>
						</div>

						<div className="space-y-5 p-5">
							<Fragment key={contextKey}>
								<StepPanel
									active={step3Tab === "summary"}
									visited={step3VisitedMap.has("summary")}
								>
									<CloSummaryForm />
								</StepPanel>
								<StepPanel
									active={step3Tab === "car"}
									visited={step3VisitedMap.has("car")}
								>
									<CarForm />
								</StepPanel>
							</Fragment>

							<div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
								<Button
									type="button"
									variant="outline"
									onClick={() => setActiveStepId("verify-clos")}
								>
									<ChevronLeftIcon className="mr-1.5 size-4" />
									Previous: Verify CLOs &amp; Map
								</Button>
								<Button
									type="button"
									variant="outline"
									onClick={() => setActiveStepId("at-risk")}
								>
									Next: At-Risk Remediation
									<ChevronRightIcon className="ml-1.5 size-4" />
								</Button>
							</div>
						</div>
					</div>
				</StepPanel>
			) : null}

			{hasComputationRun ? (
				<StepPanel
					active={activeStepId === "at-risk"}
					visited={visitedSteps.has("at-risk")}
				>
					<div className="bg-card overflow-hidden rounded-xl border shadow-xs">
						<div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-200 bg-blue-50/70 px-5 py-4 text-blue-950 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-100">
							<div className="flex items-start gap-3">
								<span className="bg-primary text-primary-foreground mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
									4
								</span>
								<div className="space-y-0.5">
									<div className="flex flex-wrap items-center gap-2">
										<h3 className="text-base font-semibold">
											At-Risk Remediation
										</h3>
										{totalAtRiskFlags > 0 ? (
											<Badge variant="warning-light">
												{uniqueAtRiskStudents}{" "}
												{uniqueAtRiskStudents === 1 ? "student" : "students"} ·{" "}
												{totalAtRiskFlags} CLO{" "}
												{totalAtRiskFlags === 1 ? "flag" : "flags"}
											</Badge>
										) : (
											<Badge variant="success-light">
												No active at-risk flags
											</Badge>
										)}
									</div>
									<p className="text-xs text-blue-900/80 dark:text-blue-200/80">
										Select affected students and document the academic
										intervention. Flags clear once approved.
									</p>
								</div>
							</div>
							<Link
								href="/forms/cqi/action-taken"
								className={buttonVariants({ variant: "outline" })}
							>
								Open Dedicated Screen
								<ExternalLinkIcon className="ml-1.5 size-3.5" />
							</Link>
						</div>

						<div className="space-y-5 p-5">
							<Fragment key={contextKey}>
								<ActionTakenForm />
							</Fragment>

							<div className="flex justify-start border-t pt-4">
								<Button
									type="button"
									variant="outline"
									onClick={() => setActiveStepId("section-car")}
								>
									<ChevronLeftIcon className="mr-1.5 size-4" />
									Previous: Attainment &amp; CAR
								</Button>
							</div>
						</div>
					</div>
				</StepPanel>
			) : null}
		</KioskShell>
	);
}
