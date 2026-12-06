"use client";

import { createListCollection } from "@ark-ui/react";
import { useAtomValue } from "jotai";
import { CheckCircle2Icon, ChevronDownIcon, FilterIcon } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
	CloAttainmentBars,
	PloAttainmentBars,
	ScoreBandBars,
} from "@/components/charts/attainment-charts";
import { LoopStatusDonut } from "@/components/charts/cqi-charts";
import { ExecutiveKpiStrip } from "@/components/dashboard/executive-kpi-strip";
import {
	type ExecutiveTabId,
	ExecutiveTabNav,
} from "@/components/dashboard/executive-tab-nav";
import {
	CompactStatusPill,
	TruncatedCellText,
} from "@/components/forms/table-cell-helpers";
import {
	EMPTY_REPORT_SCOPE,
	type ReportScope,
	scopeToParams,
} from "@/components/reports/report-scope-filter-bar";
import { Badge } from "@/components/reui/badge";
import {
	Frame,
	FrameDescription,
	FrameHeader,
	FramePanel,
	FrameTitle,
} from "@/components/reui/frame";
import { Button, buttonVariants } from "@/components/ui/button";
import { ProgramSelect } from "@/components/ui/program-select";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { TermSelect } from "@/components/ui/term-select";
import { toast, toastError } from "@/components/ui/toast";
import {
	humanizeStatus,
	PROPOSED_PENDING_REVIEW_LABEL,
} from "@/lib/constants/obe";
import { computeExecutiveStripFromReport } from "@/lib/dashboard/executive-kpis";
import { userAtom } from "@/lib/store/atoms/user";
import {
	type ClassSection,
	listClassSections,
} from "@/server/actions/academic";
import {
	type CqiReport,
	type ReportFinding,
	generateCqiNarrative,
	getCqiInstitutionalReport,
	reviewCqiNarrative,
} from "@/server/actions/reports";

function pct(value: number | null | undefined): string {
	return value === null || value === undefined ? "—" : `${value.toFixed(2)}%`;
}

function statusBadge(status: string) {
	if (status === "MET" || status === "acknowledged") {
		return (
			<Badge variant="success-light">
				{status === "MET" ? "MET" : "Approved"}
			</Badge>
		);
	}
	if (status === "NOT MET" || status === "dismissed") {
		return (
			<Badge variant="destructive-light">
				{status === "NOT MET" ? "NOT MET" : "Dismissed"}
			</Badge>
		);
	}
	const h = humanizeStatus(status);
	return <Badge variant={h.variant}>{h.label}</Badge>;
}

function priorityBadge(priority: ReportFinding["priority"]) {
	const variant =
		priority === "critical"
			? "destructive-light"
			: priority === "high"
				? "warning-light"
				: priority === "medium"
					? "info-light"
					: "success-light";
	return (
		<Badge variant={variant} className="capitalize">
			{priority}
		</Badge>
	);
}

function FindingList({
	title,
	findings,
	empty,
}: {
	title: string;
	findings: ReportFinding[];
	empty: string;
}) {
	return (
		<div className="space-y-4">
			<h3 className="text-sm font-semibold">{title}</h3>
			{findings.length === 0 ? (
				<p className="text-muted-foreground text-sm">{empty}</p>
			) : (
				<ul className="space-y-2">
					{findings.map((finding) => (
						<li
							key={finding.outcomeKey}
							className="border-border rounded-lg border p-3 text-sm"
						>
							<div className="flex flex-wrap items-center gap-2">
								<span className="font-medium">{finding.outcomeCode}</span>
								{priorityBadge(finding.priority)}
							</div>
							<div className="mt-1">
								<TruncatedCellText
									limit={140}
									text={finding.statement}
									title={`${finding.outcomeCode} Statement`}
								/>
							</div>
							<div className="text-muted-foreground mt-1 text-xs">
								<TruncatedCellText
									limit={140}
									text={finding.evidence}
									title={`${finding.outcomeCode} Evidence`}
								/>
							</div>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

function Metric({ label, value }: { label: string; value: string }) {
	return (
		<div className="min-w-0">
			<p className="text-muted-foreground text-xs font-medium">{label}</p>
			<p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
		</div>
	);
}

function Row({ label, value }: { label: string; value: string }) {
	return (
		<tr className="border-b last:border-0">
			<td className="text-muted-foreground w-56 px-3 py-2">{label}</td>
			<td className="px-3 py-2">{value}</td>
		</tr>
	);
}

type CqiRecommendation = NonNullable<
	CqiReport["narrative"]
>["recommendations"][number];

/** A pending AI proposal matches an outcome via fact ids or its problem text. */
function recommendationMatchesOutcome(
	recommendation: CqiRecommendation,
	row: CqiReport["outcomes"][number],
): boolean {
	const code = row.code.toLowerCase();
	const course = (row.courseCode ?? "").toLowerCase();
	const factHit = recommendation.evidence_fact_ids.some((id) => {
		const lower = id.toLowerCase();
		return lower.includes(code) && (!course || lower.includes(course));
	});
	const problemHit =
		recommendation.problem.toLowerCase().includes(code) &&
		(!course || recommendation.problem.toLowerCase().includes(course));
	return factHit || problemHit;
}

/** Co-located pending AI proposal beneath a NOT MET outcome card. */
function ProposedPending({
	recommendation,
}: {
	recommendation: CqiRecommendation;
}) {
	return (
		<div className="border-info/30 bg-info/5 mt-1 ml-4 space-y-1 rounded-lg border p-3 text-xs">
			<Badge variant="info-light">{PROPOSED_PENDING_REVIEW_LABEL}</Badge>
			<p className="text-muted-foreground">{recommendation.problem}</p>
			<div className="grid gap-2 sm:grid-cols-2">
				<div>
					<p className="font-medium">Existing intervention assessment</p>
					<p className="text-muted-foreground">
						{recommendation.existing_intervention_assessment ?? "None supplied"}
					</p>
				</div>
				<div>
					<p className="font-medium">Proposed additions</p>
					<p className="text-muted-foreground">
						{recommendation.proposed_additions}
					</p>
				</div>
			</div>
		</div>
	);
}

function OutcomeTable({ rows }: { rows: CqiReport["outcomes"] }) {
	if (rows.length === 0) {
		return <p className="text-muted-foreground text-sm">No data.</p>;
	}
	return (
		<div className="overflow-x-auto">
			<table className="w-full text-sm">
				<thead>
					<tr className="text-muted-foreground border-b text-left">
						<th className="px-3 py-2">Outcome</th>
						<th className="px-3 py-2">Program</th>
						<th className="px-3 py-2 text-right">Target</th>
						<th className="px-3 py-2 text-right">Direct</th>
						<th className="px-3 py-2 text-right">Indirect</th>
						<th className="px-3 py-2 text-right">Composite</th>
						<th className="px-3 py-2 text-right">Median</th>
						<th className="px-3 py-2 text-right">N</th>
						<th className="px-3 py-2">Status</th>
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => (
						<tr key={row.key} className="border-b last:border-0">
							<td className="px-3 py-2">
								<span className="font-medium">{row.code}</span>
								{row.derived ? (
									<Badge variant="outline" className="ml-2">
										derived
									</Badge>
								) : null}
							</td>
							<td className="px-3 py-2">{row.programCode}</td>
							<td className="px-3 py-2 text-right">
								{pct(row.effectiveTargetPct)}
							</td>
							<td className="px-3 py-2 text-right">{pct(row.directPct)}</td>
							<td className="px-3 py-2 text-right">{pct(row.indirectPct)}</td>
							<td className="px-3 py-2 text-right font-medium">
								{pct(row.compositePct)}
							</td>
							<td className="px-3 py-2 text-right">{pct(row.medianPct)}</td>
							<td className="px-3 py-2 text-right">{row.assessedCount}</td>
							<td className="px-3 py-2">{statusBadge(row.status)}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

function StatusHeatmap({ report }: { report: CqiReport }) {
	const programs = report.scope.programs.map((program) => program.code);
	const rows = programs.map((program) => {
		const outcomes = report.outcomes.filter(
			(outcome) =>
				outcome.programCode === program && outcome.outcomeType !== "PEO",
		);
		return {
			program,
			met: outcomes.filter((outcome) => outcome.status === "MET").length,
			notMet: outcomes.filter((outcome) => outcome.status === "NOT MET").length,
			unavailable: outcomes.filter(
				(outcome) => outcome.status === "NOT AVAILABLE",
			).length,
		};
	});
	return (
		<div className="overflow-x-auto">
			<table className="w-full text-sm">
				<thead>
					<tr className="text-muted-foreground border-b text-left">
						<th className="px-3 py-2">Program</th>
						<th className="px-3 py-2">MET</th>
						<th className="px-3 py-2">NOT MET</th>
						<th className="px-3 py-2">Not available</th>
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => (
						<tr key={row.program} className="border-b last:border-0">
							<td className="px-3 py-2 font-medium">{row.program}</td>
							<td className="px-3 py-2">
								<span className="bg-success/10 text-success-foreground inline-block min-w-8 rounded px-2 py-1 text-center">
									{row.met}
								</span>
							</td>
							<td className="px-3 py-2">
								<span className="bg-destructive/10 text-destructive-foreground inline-block min-w-8 rounded px-2 py-1 text-center">
									{row.notMet}
								</span>
							</td>
							<td className="px-3 py-2">
								<span className="bg-muted text-muted-foreground inline-block min-w-8 rounded px-2 py-1 text-center">
									{row.unavailable}
								</span>
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

/** Collapsed-by-default audit accordion; raw UUIDs hidden until expanded. */
function AuditTraceability({
	runs,
}: {
	runs: { id: string; scope: string; runAt: string }[];
}) {
	const [open, setOpen] = useState(false);
	const latest = runs
		.map((run) => run.runAt)
		.filter(Boolean)
		.sort()
		.at(-1);
	const summary =
		runs.length === 0
			? "No computation runs"
			: `Computed from ${runs.length} verified section run${runs.length === 1 ? "" : "s"}` +
				(latest
					? ` · Latest run ${new Date(latest).toLocaleDateString()}`
					: "");

	return (
		<div className="border-border rounded-lg border p-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h3 className="font-semibold">
						Audit &amp; Computation Traceability
					</h3>
					<p className="text-muted-foreground text-xs">{summary}</p>
				</div>
				<Button
					type="button"
					variant="outline"
					size="sm"
					aria-expanded={open}
					onClick={() => setOpen((v) => !v)}
				>
					{open ? "Hide" : "Show"} raw run ids
				</Button>
			</div>
			{open ? (
				<ul className="text-muted-foreground mt-2 space-y-1 text-xs break-all">
					{runs.map((run) => (
						<li key={run.id}>
							{run.id} ({run.scope}) · {new Date(run.runAt).toLocaleString()}
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}

export function CqiInstitutionalReportView() {
	const user = useAtomValue(userAtom);
	const isVpaa = user?.role === "vpaa";
	// NOTE: empty = let the backend pick the latest term that has persisted runs,
	// so an empty current term does not 409 on first load.
	const [termId, setTermId] = useState("");
	const [programId, setProgramId] = useState("");
	const [report, setReport] = useState<CqiReport | null>(null);
	const [loading, setLoading] = useState(false);
	const [generating, setGenerating] = useState(false);
	const [scope, setScope] = useState<ReportScope>(EMPTY_REPORT_SCOPE);
	const [sections, setSections] = useState<ClassSection[]>([]);
	const [exporting, setExporting] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [activeTab, setActiveTab] = useState<ExecutiveTabId>("compliance");
	const [needsAttentionOnly, setNeedsAttentionOnly] = useState(false);
	const [detailsOpen, setDetailsOpen] = useState(false);
	const [appendicesOpen, setAppendicesOpen] = useState(false);

	const load = useCallback(
		async (nextTermId?: string, nextProgramId?: string) => {
			setLoading(true);
			setError(null);
			const [result, sectionRes] = await Promise.all([
				getCqiInstitutionalReport(
					nextTermId || undefined,
					nextProgramId || undefined,
				),
				listClassSections(nextProgramId || undefined, nextTermId || undefined),
			]);
			if (sectionRes.ok) {
				setSections(sectionRes.data);
			}
			if (result.ok) {
				setReport(result.data);
				// NOTE: reflect the backend-resolved term in the select on first load.
				setTermId(result.data.termId);
			} else {
				setReport(null);
				setError(result.error);
			}
			setLoading(false);
		},
		[],
	);

	const scopeCourses = useMemo(() => {
		const byCode = new Map<string, string>();
		for (const section of sections) {
			if (section.course.code) {
				byCode.set(section.course.code, section.course.title);
			}
		}
		for (const outcome of report?.outcomes ?? []) {
			if (outcome.courseCode && !byCode.has(outcome.courseCode)) {
				byCode.set(outcome.courseCode, outcome.courseCode);
			}
		}
		for (const mapping of report?.alignment.mappings ?? []) {
			if (mapping.courseCode && !byCode.has(mapping.courseCode)) {
				byCode.set(mapping.courseCode, mapping.courseCode);
			}
		}
		return [...byCode.entries()]
			.map(([code, title]) => ({ code, title }))
			.sort((a, b) => a.code.localeCompare(b.code));
	}, [sections, report?.outcomes, report?.alignment.mappings]);

	const scopeInstructors = useMemo(() => {
		const names = new Set<string>();
		for (const section of sections) {
			const name = section.faculty?.name?.trim();
			if (name) names.add(name);
		}
		return [...names].sort((a, b) => a.localeCompare(b));
	}, [sections]);

	useEffect(() => {
		void load(termId, programId);
	}, [termId, programId, load]);

	const generate = useCallback(async () => {
		setGenerating(true);
		try {
			const result = await generateCqiNarrative(
				termId || undefined,
				programId || undefined,
				scopeToParams(scope),
			);
			if (!result.ok) {
				toastError({
					title: "Narrative generation failed",
					description: result.error,
					scope: "cqi-report:narrative",
				});
				return;
			}
			if (result.data.status !== "ok") {
				toast.create({
					title: "AI narrative unavailable",
					description:
						result.data.error ??
						result.data.reason ??
						"The report will print without an AI narrative.",
					type: "warning",
				});
			} else {
				toast.create({
					title: "Narrative saved as pending review",
					type: "success",
				});
			}
			await load(termId, programId);
		} finally {
			setGenerating(false);
		}
	}, [termId, programId, load, scope]);

	const review = useCallback(
		async (status: "acknowledged" | "dismissed") => {
			if (!report?.narrative) return;
			const result = await reviewCqiNarrative(report.narrative.id, status);
			if (!result.ok) {
				toastError({
					title: "Review failed",
					description: result.error,
					scope: "cqi-report:review",
				});
				return;
			}
			toast.create({ title: "Review saved", type: "success" });
			await load(termId, programId);
		},
		[report, termId, programId, load],
	);

	const exportPdf = useCallback(async () => {
		if (!report) return;
		setExporting(true);
		try {
			const win = window.open("", "_blank");
			if (!win) {
				toastError({
					title: "Pop-up blocked",
					description: "Allow pop-ups for this site to view the PDF.",
					scope: "cqi-report:pdf",
				});
				return;
			}
			const [{ pdf }, { CqiInstitutionalPdf }] = await Promise.all([
				import("@react-pdf/renderer"),
				import("@/components/pdf/cqi-institutional-pdf"),
			]);
			const blob = await pdf(<CqiInstitutionalPdf report={report} />).toBlob();
			win.location.href = URL.createObjectURL(blob);
		} catch {
			toastError({
				title: "PDF export failed",
				description: "Could not build the institutional report PDF.",
				scope: "cqi-report:pdf",
			});
		} finally {
			setExporting(false);
		}
	}, [report]);

	const cloRows =
		report?.outcomes.filter((row) => row.outcomeType === "CLO") ?? [];
	const ploRows =
		report?.outcomes.filter((row) => row.outcomeType === "PLO") ?? [];
	const peoRows =
		report?.outcomes.filter((row) => row.outcomeType === "PEO") ?? [];
	const notMetRows =
		report?.outcomes.filter((row) => row.status === "NOT MET") ?? [];
	const narrative = report?.narrative ?? null;

	const programComplianceRows = useMemo(() => {
		if (!report) return [];
		const escalatedSet = new Set(
			report.nextCycle.escalatedOutcomes.map((s) => s.toLowerCase()),
		);
		const summaryByCode = new Map(
			report.programSummaries.map((p) => [p.programCode, p]),
		);
		const rows = report.scope.programs.map((program) => {
			const ploOutcomes = report.outcomes.filter(
				(o) =>
					o.programCode === program.code &&
					o.outcomeType === "PLO" &&
					o.compositePct !== null,
			);
			const anyOutcomes = report.outcomes.filter(
				(o) => o.programCode === program.code && o.status !== "NOT AVAILABLE",
			);
			const avgPlo =
				ploOutcomes.length > 0
					? ploOutcomes.reduce((sum, o) => sum + (o.compositePct ?? 0), 0) /
						ploOutcomes.length
					: null;
			const metCount = ploOutcomes.filter((o) => o.status === "MET").length;
			const hasNotMet = anyOutcomes.some((o) => o.status === "NOT MET");
			const aparComplete = anyOutcomes.length > 0;
			const ctlFiled =
				report.previousCqi.length > 0 ||
				report.nextCycle.openLoops.closed > 0 ||
				!hasNotMet;
			const systemicGap =
				hasNotMet &&
				escalatedSet.size > 0 &&
				anyOutcomes.some((o) => escalatedSet.has(o.code.toLowerCase()));
			const summary = summaryByCode.get(program.code);
			const needsAttention =
				!aparComplete ||
				!ctlFiled ||
				systemicGap ||
				(avgPlo !== null && avgPlo < 70);

			return {
				programCode: program.code,
				programName: program.name,
				avgPlo,
				metLabel:
					ploOutcomes.length > 0 ? `${metCount} / ${ploOutcomes.length}` : "—",
				ctlFiled,
				aparComplete,
				systemicGap,
				atRiskCount: summary?.atRiskCount ?? 0,
				totalStudents: summary?.totalStudents ?? 0,
				needsAttention,
			};
		});
		rows.sort((a, b) => {
			if (a.needsAttention !== b.needsAttention) {
				return a.needsAttention ? -1 : 1;
			}
			return a.programCode.localeCompare(b.programCode);
		});
		return rows;
	}, [report]);

	const visibleComplianceRows = useMemo(
		() =>
			needsAttentionOnly
				? programComplianceRows.filter((r) => r.needsAttention)
				: programComplianceRows,
		[needsAttentionOnly, programComplianceRows],
	);
	const flaggedProgramCount = programComplianceRows.filter(
		(r) => r.needsAttention,
	).length;
	const escalatedCount = report?.nextCycle.escalatedOutcomes.length ?? 0;
	const subjectCollection = createListCollection({
		items: scopeCourses.map((course) => ({
			value: course.code,
			label: `${course.code} — ${course.title}`,
		})),
	});
	const instructorCollection = createListCollection({
		items: scopeInstructors.map((name) => ({ value: name, label: name })),
	});

	return (
		<div className="dark:bg-background min-h-full space-y-6 bg-slate-50/80 p-6">
			<Frame>
				<FrameHeader>
					<div className="space-y-4">
						<div className="flex flex-wrap items-start justify-between gap-3">
							<div>
								<FrameTitle>CQI Institutional Report</FrameTitle>
								<FrameDescription>
									Institution-wide end-of-cycle report. Statistics are computed
									from stored attainment; the AI narrative is advisory.
								</FrameDescription>
							</div>
							<div className="flex flex-wrap items-center gap-2">
								<Button
									variant="outline"
									onClick={() => void load(termId, programId)}
									disabled={loading}
								>
									{loading ? "Loading…" : "Refresh"}
								</Button>
								{isVpaa ? (
									<Button
										onClick={() => void generate()}
										disabled={generating || !report}
									>
										{generating ? "Generating…" : "Generate AI narrative"}
									</Button>
								) : null}
								<Button
									variant="outline"
									onClick={() => void exportPdf()}
									disabled={exporting || !report}
								>
									{exporting ? "Building…" : "Export PDF"}
								</Button>
							</div>
						</div>

						<div className="border-border bg-background grid gap-3 rounded-xl border p-3 sm:grid-cols-2 lg:grid-cols-9">
							<div className="min-w-0 space-y-1 lg:col-span-3">
								<span className="text-muted-foreground block text-xs font-medium">
									Academic Term
								</span>
								<TermSelect
									className="w-full"
									value={termId}
									onValueChange={setTermId}
									placeholder="Select term"
								/>
							</div>
							<div className="min-w-0 space-y-1 lg:col-span-2">
								<span className="text-muted-foreground block text-xs font-medium">
									Program
								</span>
								<ProgramSelect
									className="w-full"
									value={programId || undefined}
									onValueChange={(nextProgramId) => {
										setProgramId(nextProgramId);
										setScope((prev) => ({
											...prev,
											program: "",
										}));
									}}
									placeholder="All programs"
								/>
							</div>
							<div className="min-w-0 space-y-1 lg:col-span-2">
								<span className="text-muted-foreground block text-xs font-medium">
									Subject / Course
								</span>
								<Select
									value={scope.subject ? [scope.subject] : undefined}
									onValueChange={(details) =>
										setScope((prev) => ({
											...prev,
											subject: details.value[0] ?? "",
										}))
									}
									collection={subjectCollection}
								>
									<SelectTrigger className="w-full" showClear>
										<SelectValue placeholder="All subjects" />
									</SelectTrigger>
									<SelectContent>
										{subjectCollection.items.map((item) => (
											<SelectItem key={item.value} item={item}>
												{item.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
							<div className="min-w-0 space-y-1 lg:col-span-2">
								<span className="text-muted-foreground block text-xs font-medium">
									Instructor
								</span>
								<Select
									value={scope.instructor ? [scope.instructor] : undefined}
									onValueChange={(details) =>
										setScope((prev) => ({
											...prev,
											instructor: details.value[0] ?? "",
										}))
									}
									collection={instructorCollection}
								>
									<SelectTrigger className="w-full" showClear>
										<SelectValue placeholder="All instructors" />
									</SelectTrigger>
									<SelectContent>
										{instructorCollection.items.map((item) => (
											<SelectItem key={item.value} item={item}>
												{item.label}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						</div>
					</div>
				</FrameHeader>
				<FramePanel>
					{error ? (
						<p className="text-destructive text-sm">{error}</p>
					) : !report ? (
						<p className="text-muted-foreground text-sm">
							{loading ? "Assembling report…" : "No report data for this term."}
						</p>
					) : (
						<div className="text-muted-foreground flex flex-wrap gap-x-6 gap-y-1 text-sm">
							<span>
								<strong className="text-foreground">Term:</strong>{" "}
								{report.term.schoolYear} {report.term.semester}
							</span>
							<span>
								<strong className="text-foreground">Programs:</strong>{" "}
								{report.scope.programs
									.map((program) => program.code)
									.join(", ") || "—"}
							</span>
							<span>
								<strong className="text-foreground">Sections:</strong>{" "}
								{report.scope.sections}
							</span>
							<span>
								<strong className="text-foreground">Generated:</strong>{" "}
								{new Date(report.generatedAt).toLocaleString()}
							</span>
						</div>
					)}
					<p className="text-warning-foreground mt-2 text-xs font-medium tracking-wide uppercase">
						Draft — subject to faculty review
					</p>
				</FramePanel>
			</Frame>

			{report ? (
				<div className="space-y-6">
					<ExecutiveKpiStrip
						override={computeExecutiveStripFromReport(report)}
					/>

					<div className="mt-6">
						<ExecutiveTabNav
							activeTab={activeTab}
							onTabChange={setActiveTab}
							tabs={[
								{
									id: "compliance",
									label: "Program Compliance & Attainment",
									badge:
										flaggedProgramCount > 0
											? `${flaggedProgramCount} flagged`
											: "All clear",
									badgeVariant:
										flaggedProgramCount > 0 ? "warning-light" : "success-light",
								},
								{
									id: "cqi",
									label: "CQI Loops & CAPA Monitoring",
									badge:
										escalatedCount > 0
											? `${escalatedCount} escalated`
											: "0 Active",
									badgeVariant:
										escalatedCount > 0 ? "destructive-light" : "success-light",
								},
								{
									id: "decisions",
									label: "Executive Decisions & Sign-Off",
								},
							]}
						/>

						<div className="border-border bg-card rounded-b-xl border p-5 shadow-xs">
							<div
								className={
									activeTab === "compliance" ? "block space-y-5" : "hidden"
								}
							>
								<Frame>
									<FrameHeader>
										<div className="flex flex-wrap items-center justify-between gap-3">
											<div>
												<FrameTitle>
													Program Compliance &amp; Attainment Overview
												</FrameTitle>
												<FrameDescription>
													Flagged or below-floor programs appear first for rapid
													exception screening.
												</FrameDescription>
											</div>
											<div className="flex flex-wrap items-center gap-2">
												<Button
													onClick={() => setNeedsAttentionOnly(false)}
													size="sm"
													type="button"
													variant={!needsAttentionOnly ? "default" : "outline"}
												>
													All ({programComplianceRows.length})
												</Button>
												<Button
													onClick={() => setNeedsAttentionOnly(true)}
													size="sm"
													type="button"
													variant={needsAttentionOnly ? "default" : "outline"}
												>
													<FilterIcon className="size-3.5" />
													Needs Attention Only ({flaggedProgramCount})
												</Button>
											</div>
										</div>
									</FrameHeader>
									<FramePanel>
										{visibleComplianceRows.length === 0 ? (
											<div className="border-success/15 bg-success/10 text-success-foreground flex items-center gap-2 rounded-lg border p-4 text-sm">
												<CheckCircle2Icon className="text-success size-4" />
												<span>
													All programs meet compliance and ≥70% attainment
													benchmarks.
												</span>
											</div>
										) : (
											<div className="overflow-x-auto rounded-lg border">
												<table className="w-full text-sm">
													<thead>
														<tr className="text-muted-foreground bg-background border-b text-left text-xs uppercase">
															<th className="px-3 py-2">Program</th>
															<th className="px-3 py-2 text-right">
																Overall PLO %
															</th>
															<th className="px-3 py-2">PLOs MET</th>
															<th className="px-3 py-2">CTL Filed</th>
															<th className="px-3 py-2">APAR Complete</th>
															<th className="px-3 py-2">Systemic Gap</th>
															<th className="px-3 py-2 text-right">At-Risk</th>
														</tr>
													</thead>
													<tbody>
														{visibleComplianceRows.map((row) => (
															<tr
																className="hover:bg-background border-b last:border-0"
																key={row.programCode}
															>
																<td className="px-3 py-2 whitespace-nowrap">
																	<span className="font-semibold">
																		{row.programCode}
																	</span>
																	{row.programName &&
																	row.programName !== row.programCode ? (
																		<span className="text-muted-foreground ml-1.5 text-xs">
																			{row.programName}
																		</span>
																	) : null}
																</td>
																<td className="px-3 py-2 text-right whitespace-nowrap">
																	<span className="mr-2 font-medium tabular-nums">
																		{pct(row.avgPlo)}
																	</span>
																	<CompactStatusPill
																		value={
																			row.avgPlo === null
																				? "NOT AVAILABLE"
																				: row.avgPlo >= 70
																					? "MET"
																					: "NOT MET"
																		}
																	/>
																</td>
																<td className="px-3 py-2 tabular-nums">
																	{row.metLabel}
																</td>
																<td className="px-3 py-2">
																	<CompactStatusPill
																		columnKey="ctlSubmitted"
																		value={row.ctlFiled}
																	/>
																</td>
																<td className="px-3 py-2">
																	<CompactStatusPill
																		columnKey="aparComplete"
																		value={row.aparComplete}
																	/>
																</td>
																<td className="px-3 py-2">
																	<CompactStatusPill
																		columnKey="systemicGapReported"
																		value={row.systemicGap}
																	/>
																</td>
																<td className="px-3 py-2 text-right tabular-nums">
																	{row.totalStudents > 0
																		? `${row.atRiskCount} / ${row.totalStudents}`
																		: "—"}
																</td>
															</tr>
														))}
													</tbody>
												</table>
											</div>
										)}
									</FramePanel>
								</Frame>

								{/* 1. Executive summary */}
								<Frame>
									<FrameHeader>
										<FrameTitle>1. Executive Summary</FrameTitle>
										<FrameDescription>
											Assessment cycle, population, overall attainment, and
											priority areas.
										</FrameDescription>
									</FrameHeader>
									<FramePanel className="space-y-4">
										<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
											<Metric
												label="Enrolled students"
												value={String(report.statistics.enrolledCount)}
											/>
											<Metric
												label="Assessed students"
												value={String(report.statistics.assessedCount)}
											/>
											<Metric
												label="Mean composite"
												value={pct(report.statistics.meanPct)}
											/>
											<Metric
												label="Median composite"
												value={pct(report.statistics.medianPct)}
											/>
										</div>
										<div className="grid gap-3 sm:grid-cols-3">
											<Metric
												label="Major strengths"
												value={`${report.findings.strengths.length} — see Section 6`}
											/>
											<Metric
												label="Priority weaknesses"
												value={`${report.findings.weaknesses.length} of ${report.outcomes.filter((o) => o.status === "NOT MET").length} — see Section 6`}
											/>
											<Metric
												label="Next-cycle priorities"
												value={`${report.nextCycle.priorities.length} — see Section 9`}
											/>
										</div>
										{report.programSummaries.length > 0 ? (
											<div className="text-sm">
												<p className="font-medium">Program-level at-risk</p>
												<ul className="text-muted-foreground mt-1 list-disc pl-5 text-sm">
													{report.programSummaries.map((program) => (
														<li key={program.programCode}>
															{program.programCode}: {program.atRiskCount}/
															{program.totalStudents} at-risk
														</li>
													))}
												</ul>
											</div>
										) : null}
										{narrative?.summary ? (
											<div className="text-sm">
												<p>{narrative.summary}</p>
												<p className="text-muted-foreground mt-2 text-xs">
													AI narrative ·{" "}
													{humanizeStatus(narrative.status).label}
												</p>
											</div>
										) : (
											<p className="text-muted-foreground text-sm">
												No AI narrative has been generated for this term. The
												report still prints from computed data.
											</p>
										)}
										<p className="text-muted-foreground text-sm">
											Full strengths, weaknesses and hypotheses are in Section
											6. Next-cycle priorities are in Section 9.
										</p>
									</FramePanel>
								</Frame>

								{/* 2 & 3. Scope, methodology & OBE alignment (collapsed by default) */}
								<div className="border-border bg-background rounded-xl border">
									<button
										className="text-foreground hover:bg-muted flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium"
										onClick={() => setDetailsOpen((prev) => !prev)}
										type="button"
									>
										<span>
											2 &amp; 3. Detailed Scope, Methodology &amp; OBE Alignment
											Matrices
										</span>
										<ChevronDownIcon
											className={`size-4 transition-transform duration-150 ${
												detailsOpen ? "rotate-180" : ""
											}`}
										/>
									</button>
									<div
										className={
											detailsOpen ? "block space-y-4 border-t p-4" : "hidden"
										}
									>
										{/* 2. Scope and methodology */}
										<Frame>
											<FrameHeader>
												<FrameTitle>
													2. Assessment Scope and Methodology
												</FrameTitle>
												<FrameDescription>
													Population, thresholds, completeness, and limits of
													the evidence.
												</FrameDescription>
											</FrameHeader>
											<FramePanel className="space-y-4">
												<div className="overflow-x-auto">
													<table className="w-full text-sm">
														<tbody>
															<Row
																label="Academic period"
																value={`${report.term.schoolYear} ${report.term.semester}`}
															/>
															<Row
																label="Programs"
																value={
																	report.scope.programs
																		.map((p) => p.name)
																		.join("; ") || "—"
																}
															/>
															<Row
																label="Sections / courses"
																value={`${report.scope.sections} section(s), ${report.scope.courses} course(s)`}
															/>
															<Row
																label="Enrolled vs assessed students"
																value={`${report.scope.enrolledCount} enrolled / ${report.scope.assessedCount} assessed`}
															/>
															<Row
																label="Thresholds"
																value={report.scope.thresholds.targetSource}
															/>
															<Row
																label="Program target source"
																value={
																	report.scope.thresholds.targetForm
																		? `${report.scope.thresholds.targetForm.id} · recorded ${new Date(report.scope.thresholds.targetForm.createdAt).toLocaleDateString()}`
																		: "No approved program target matrix"
																}
															/>
															<Row
																label="Latest computation runs"
																value={
																	report.scope.computationRuns
																		.map(
																			(run) =>
																				`${run.scope} · ${new Date(run.runAt).toLocaleString()}`,
																		)
																		.join("; ") || "—"
																}
															/>
															<Row
																label="Data completeness"
																value={`${pct(report.completeness.completenessPct)} of ${report.completeness.snapshotRecords} ETL record(s)`}
															/>
															<Row
																label="Incomplete records"
																value={String(
																	report.completeness.incompleteRecords,
																)}
															/>
															<Row
																label="Missing indirect ratings"
																value={String(
																	report.completeness.missingIndirectRecords,
																)}
															/>
														</tbody>
													</table>
												</div>
												{report.completeness.missingSections.length > 0 ? (
													<div className="border-border rounded-lg border border-dashed p-3 text-sm">
														<p className="font-medium">
															Missing / insufficient data
														</p>
														<ul className="text-muted-foreground mt-1 list-disc pl-5 text-xs">
															{report.completeness.missingSections.map(
																(item) => (
																	<li key={item}>{item}</li>
																),
															)}
														</ul>
													</div>
												) : null}
												{narrative?.dataLimitations.length ? (
													<div className="border-border rounded-lg border border-dashed p-3 text-sm">
														<p className="font-medium">Data limitations</p>
														<ul className="text-muted-foreground mt-1 list-disc pl-5 text-xs">
															{narrative.dataLimitations.map((item) => (
																<li key={item}>{item}</li>
															))}
														</ul>
													</div>
												) : null}
											</FramePanel>
										</Frame>

										{/* 3. OBE alignment */}
										<Frame>
											<FrameHeader>
												<FrameTitle>3. OBE Alignment Analysis</FrameTitle>
												<FrameDescription>
													PEO attainment appears only where evidence exists. PLO
													direct/indirect values are derived from mapped CLOs.
												</FrameDescription>
											</FrameHeader>
											<FramePanel className="space-y-5">
												<div>
													<h3 className="mb-2 text-sm font-semibold">
														PEO attainment
													</h3>
													{peoRows.length === 0 ? (
														<p className="text-muted-foreground text-sm">
															Not available — PEO attainment is not captured
															yet.
														</p>
													) : peoRows.every(
															(row) => row.status === "NOT AVAILABLE",
													  ) ? (
														<p className="text-muted-foreground text-sm">
															No evidence captured — PEO assessment is out of
															scope for this prototype.
														</p>
													) : (
														<OutcomeTable rows={peoRows} />
													)}
												</div>
												<div>
													<h3 className="mb-2 text-sm font-semibold">
														PLO attainment
													</h3>
													<OutcomeTable rows={ploRows} />
												</div>
												<div>
													<h3 className="mb-2 text-sm font-semibold">
														CLO attainment
													</h3>
													<OutcomeTable rows={cloRows} />
												</div>
												<div>
													<h3 className="mb-2 text-sm font-semibold">
														Outcome status heatmap (program × status)
													</h3>
													<StatusHeatmap report={report} />
												</div>
												<div>
													<h3 className="mb-2 text-sm font-semibold">
														CLO→PLO mapping
													</h3>
													{report.alignment.mappings.length === 0 ? (
														<p className="text-muted-foreground text-sm">
															No CLO→PLO mappings recorded.
														</p>
													) : (
														<div className="overflow-x-auto">
															<table className="w-full text-sm">
																<thead>
																	<tr className="text-muted-foreground border-b text-left">
																		<th className="px-3 py-2">Course / CLO</th>
																		<th className="px-3 py-2">PLO</th>
																		<th className="px-3 py-2 text-right">
																			Weight
																		</th>
																		<th className="px-3 py-2">Stage</th>
																	</tr>
																</thead>
																<tbody>
																	{report.alignment.mappings.map((mapping) => (
																		<tr
																			key={`${mapping.programCode}-${mapping.courseCode}-${mapping.cloCode}-${mapping.ploCode}`}
																			className="border-b last:border-0"
																		>
																			<td className="px-3 py-2">
																				{mapping.courseCode} / {mapping.cloCode}
																			</td>
																			<td className="px-3 py-2">
																				{mapping.ploCode}
																			</td>
																			<td className="px-3 py-2 text-right">
																				{mapping.weight === null
																					? "—"
																					: mapping.weight.toFixed(1)}
																			</td>
																			<td className="px-3 py-2">
																				{mapping.stage ?? "—"}
																			</td>
																		</tr>
																	))}
																</tbody>
															</table>
														</div>
													)}
												</div>
												<div>
													<h3 className="mb-2 text-sm font-semibold">
														Unmapped / uncovered outcomes
													</h3>
													{report.alignment.unmappedClos.length === 0 &&
													report.alignment.unmappedPlos.length === 0 ? (
														<p className="text-muted-foreground text-sm">
															Every CLO this term maps to a PLO, and every
															program PLO has at least one mapped CLO.
														</p>
													) : (
														<ul className="space-y-1 text-sm">
															{report.alignment.unmappedClos.map((item) => (
																<li
																	key={`${item.programCode}-${item.courseCode}-${item.cloCode}`}
																>
																	Unmapped CLO: {item.programCode}{" "}
																	{item.courseCode} {item.cloCode}
																</li>
															))}
															{report.alignment.unmappedPlos.map((item) => (
																<li key={`${item.programCode}-${item.ploCode}`}>
																	Uncovered PLO: {item.programCode}{" "}
																	{item.ploCode}
																</li>
															))}
														</ul>
													)}
												</div>
											</FramePanel>
										</Frame>
									</div>
								</div>

								{/* 4. Statistics */}
								<Frame>
									<FrameHeader>
										<FrameTitle>
											4. Statistical and Student Performance
										</FrameTitle>
										<FrameDescription>
											Counts are students; percentages always carry their
											numerator and denominator.
										</FrameDescription>
									</FrameHeader>
									<FramePanel className="space-y-4">
										<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
											<Metric
												label="Assessed population"
												value={String(report.statistics.assessedCount)}
											/>
											<Metric
												label="Meeting expectations (at least 70%)"
												value={`${report.statistics.meetingCount} of ${report.statistics.assessedCount}`}
											/>
											<Metric
												label="Below expectations (student mean below 70%)"
												value={`${report.statistics.belowCount} of ${report.statistics.assessedCount}`}
											/>
											<Metric
												label="At-risk (any mapped CLO below 70%)"
												value={`${report.statistics.atRiskCount} of ${report.statistics.enrolledCount} (${pct(report.statistics.atRiskRatePct)})`}
											/>
											<Metric
												label="Mean composite"
												value={pct(report.statistics.meanPct)}
											/>
											<Metric
												label="Median composite"
												value={pct(report.statistics.medianPct)}
											/>
											<Metric
												label="Assessment records"
												value={String(report.statistics.recordCount)}
											/>
											<Metric
												label="Overall attainment"
												value={pct(report.statistics.attainmentPct)}
											/>
										</div>
										<div className="grid gap-4 lg:grid-cols-2">
											<div className="h-72">
												<ScoreBandBars
													data={report.statistics.distribution.map(
														(bucket) => ({
															band: bucket.band as
																| "Exceptional (85% and above)"
																| "Proficient (70–84%)"
																| "Basic (60–69%)"
																| "Below Basic (below 60%)",
															studentCount: bucket.count,
														}),
													)}
												/>
											</div>
											<div className="h-72">
												<LoopStatusDonut
													data={[
														{
															status: "CLOSED" as const,
															count: report.nextCycle.openLoops.closed,
														},
														{
															status: "OPEN — Re-assess" as const,
															count: report.nextCycle.openLoops.openReassess,
														},
														{
															status: "OPEN — Not Implemented" as const,
															count:
																report.nextCycle.openLoops.openNotImplemented,
														},
													]}
												/>
											</div>
										</div>
									</FramePanel>
								</Frame>

								{/* 5. Visualizations */}
								<Frame>
									<FrameHeader>
										<FrameTitle>5. Visualizations</FrameTitle>
										<FrameDescription>
											Aggregate outcome-level charts only — no student-level
											data.
										</FrameDescription>
									</FrameHeader>
									<FramePanel className="grid gap-4 lg:grid-cols-2">
										<div className="h-80">
											<CloAttainmentBars
												data={cloRows.map((row) => ({
													cloCode: row.code,
													cloDescription: row.description,
													directScorePct: row.directPct ?? undefined,
													indirectScorePct: row.indirectPct ?? undefined,
													compositeScorePct: row.compositePct ?? 0,
													isBelowThreshold: row.status !== "MET",
												}))}
											/>
										</div>
										<div className="h-80">
											<PloAttainmentBars
												data={ploRows.map((row) => ({
													ploCode: row.code,
													description: row.description,
													attainedPct: row.compositePct ?? 0,
													targetAttainmentPct: row.effectiveTargetPct,
													studentsBelowTargetCount: row.belowCount,
												}))}
											/>
										</div>
										<div className="h-80 lg:col-span-2">
											<h3 className="mb-2 text-sm font-semibold">
												Historical performance trend
											</h3>
											<p className="text-muted-foreground mb-2 text-xs">
												Prior cycle:{" "}
												{report.priorTerm
													? `${report.priorTerm.schoolYear} ${report.priorTerm.semester}`
													: "no earlier term with stored attainment"}
												. Only outcomes assessed in both cycles get a delta.
											</p>
											{report.priorComparisons.length === 0 ? (
												<p className="text-muted-foreground text-sm">
													No current outcomes to compare — a trend needs at
													least two cycles.
												</p>
											) : (
												<div className="overflow-x-auto">
													<table className="w-full text-sm">
														<thead>
															<tr className="text-muted-foreground border-b text-left">
																<th className="px-3 py-2">Outcome</th>
																<th className="px-3 py-2 text-right">Prior</th>
																<th className="px-3 py-2 text-right">
																	Current
																</th>
																<th className="px-3 py-2 text-right">Delta</th>
																<th className="px-3 py-2">Comparability</th>
															</tr>
														</thead>
														<tbody>
															{report.priorComparisons.map((row) => (
																<tr
																	key={row.outcomeKey}
																	className="border-b last:border-0"
																>
																	<td className="px-3 py-2">
																		{row.outcomeCode}
																	</td>
																	<td className="px-3 py-2 text-right">
																		{row.comparable ? pct(row.priorPct) : "—"}
																	</td>
																	<td className="px-3 py-2 text-right">
																		{pct(row.currentPct)}
																	</td>
																	<td className="px-3 py-2 text-right">
																		{row.comparable
																			? row.deltaPct === null
																				? "—"
																				: `${row.deltaPct > 0 ? "+" : ""}${row.deltaPct.toFixed(2)} pp`
																			: "not comparable"}
																	</td>
																	<td className="text-muted-foreground px-3 py-2 text-xs">
																		{row.comparable
																			? "same outcome, both cycles"
																			: row.reason}
																	</td>
																</tr>
															))}
														</tbody>
													</table>
												</div>
											)}
										</div>
									</FramePanel>
								</Frame>
							</div>

							{/* Tab 2: CQI Loops & CAPA Monitoring */}
							<div
								className={activeTab === "cqi" ? "block space-y-5" : "hidden"}
							>
								<Frame>
									<FrameHeader>
										<FrameTitle>
											Active Systemic CAPA &amp; Escalations
										</FrameTitle>
										<FrameDescription>
											Institution-level Corrective &amp; Preventive Action
											escalations detected across CQI cycles.
										</FrameDescription>
									</FrameHeader>
									<FramePanel>
										{report.nextCycle.escalatedOutcomes.length === 0 ? (
											<div className="border-success/15 bg-success/10 text-success-foreground flex items-center gap-2 rounded-lg border p-4 text-sm">
												<CheckCircle2Icon className="text-success size-4 shrink-0" />
												<span>
													No active systemic CAPA plans — 0 escalated outcomes
													in this cycle.
												</span>
											</div>
										) : (
											<div className="flex flex-wrap gap-2">
												{report.nextCycle.escalatedOutcomes.map((code) => (
													<Badge
														key={code}
														radius="full"
														variant="destructive-light"
													>
														Escalated: {code}
													</Badge>
												))}
											</div>
										)}
									</FramePanel>
								</Frame>

								{/* 6. Institutional findings */}
								<Frame>
									<FrameHeader>
										<FrameTitle>6. Institutional Findings</FrameTitle>
										<FrameDescription>
											Established findings are computed. Hypotheses are
											explicitly pending Program Chair confirmation.
										</FrameDescription>
									</FrameHeader>
									<FramePanel className="space-y-5">
										<div className="grid gap-4 lg:grid-cols-2">
											<FindingList
												title="Established strengths"
												findings={report.findings.strengths}
												empty="None reportable."
											/>
											<div>
												<FindingList
													title="Established weaknesses"
													findings={report.findings.weaknesses}
													empty="None reportable."
												/>
												<p className="text-muted-foreground mt-2 text-xs">
													Showing top {report.findings.weaknesses.length} of{" "}
													{
														report.outcomes.filter(
															(row) => row.status === "NOT MET",
														).length
													}{" "}
													NOT MET outcome(s). The full list is in Appendix 10.
												</p>
											</div>
										</div>
										<div>
											<h3 className="text-sm font-semibold">
												Possible contributing factors (hypotheses)
											</h3>
											<p className="text-muted-foreground mb-2 text-xs">
												Pending Program Chair confirmation — not established
												findings.
											</p>
											{report.findings.hypotheses.length === 0 ? (
												<p className="text-muted-foreground text-sm">
													No hypotheses have been generated. Generate the AI
													narrative to populate this section.
												</p>
											) : (
												<ul className="space-y-2">
													{report.findings.hypotheses.map((hypothesis) => (
														<li
															key={hypothesis.hypothesis}
															className="border-border rounded-lg border p-3 text-sm"
														>
															<div className="flex flex-wrap items-center gap-2">
																<Badge variant="warning-light">
																	Hypothesis
																</Badge>
																<span className="text-muted-foreground text-xs">
																	{hypothesis.rootCauseCategory}
																</span>
															</div>
															<p className="mt-1">{hypothesis.hypothesis}</p>
														</li>
													))}
												</ul>
											)}
										</div>
									</FramePanel>
								</Frame>

								{/* 7. Recommendations */}
								<Frame>
									<FrameHeader>
										<FrameTitle>
											7. CQI Recommendations and Intervention Plans
										</FrameTitle>
										<FrameDescription>
											AI recommendations are proposed, pending faculty review.
											Existing interventions and proposed additions are shown
											separately.
										</FrameDescription>
									</FrameHeader>
									<FramePanel className="space-y-4">
										{narrative ? (
											<div className="border-border flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
												<span className="font-medium">AI narrative:</span>
												{statusBadge(narrative.status)}
												{narrative.status === "pending_review" ? (
													<Badge variant="info-light">
														{PROPOSED_PENDING_REVIEW_LABEL}
													</Badge>
												) : null}
												<span className="text-muted-foreground text-xs">
													{narrative.recommendations.length} recommendation(s)
												</span>
												<div className="ml-auto flex gap-2">
													<Button
														size="sm"
														variant="outline"
														onClick={() => void review("acknowledged")}
														disabled={narrative.status === "acknowledged"}
													>
														Approve
													</Button>
													<Button
														size="sm"
														variant="outline"
														onClick={() => void review("dismissed")}
														disabled={narrative.status === "dismissed"}
													>
														Dismiss
													</Button>
												</div>
											</div>
										) : null}
										{narrative?.recommendations.length ? (
											narrative.recommendations.map((recommendation, index) => (
												<div
													key={`${recommendation.problem}-${index}`}
													className="border-border rounded-lg border p-3 text-sm"
												>
													<div className="flex flex-wrap items-center gap-2">
														<Badge variant="info-light">
															{PROPOSED_PENDING_REVIEW_LABEL}
														</Badge>
														<span className="text-muted-foreground text-xs">
															{recommendation.responsible_role}
															{recommendation.timeline
																? ` · ${recommendation.timeline}`
																: ""}
														</span>
													</div>
													<p className="mt-2 font-medium">
														{recommendation.problem}
													</p>
													<dl className="mt-2 space-y-2">
														<div>
															<dt className="text-muted-foreground text-xs uppercase">
																Existing intervention assessment
															</dt>
															<dd>
																{recommendation.existing_intervention_assessment ??
																	"None supplied."}
															</dd>
														</div>
														<div>
															<dt className="text-muted-foreground text-xs uppercase">
																Proposed additions
															</dt>
															<dd>{recommendation.proposed_additions}</dd>
														</div>
														<div>
															<dt className="text-muted-foreground text-xs uppercase">
																Success indicator / verification
															</dt>
															<dd>
																{recommendation.success_indicator} ·{" "}
																{recommendation.verification_method}
																{recommendation.target !== null
																	? ` · target ${recommendation.target.toFixed(2)}%`
																	: ""}
															</dd>
														</div>
													</dl>
												</div>
											))
										) : (
											<p className="text-muted-foreground text-sm">
												No AI recommendations stored. Existing CQI interventions
												are listed under Section 8.
											</p>
										)}
									</FramePanel>
								</Frame>

								{/* 8. Previous CQI effectiveness */}
								<Frame>
									<FrameHeader>
										<FrameTitle>
											8. Previous CQI Effectiveness Evaluation
										</FrameTitle>
										<FrameDescription>
											Prior vs current attainment and loop status. KPI
											achievement is not machine-verifiable because the KPI is
											free text.
										</FrameDescription>
									</FrameHeader>
									<FramePanel>
										{report.previousCqi.length === 0 ? (
											<p className="text-muted-foreground text-sm">
												Insufficient data — no CQI action entries are recorded
												for this cycle.
											</p>
										) : (
											<div className="overflow-x-auto">
												<table className="w-full text-sm">
													<thead>
														<tr className="text-muted-foreground border-b text-left">
															<th className="px-3 py-2">Outcome</th>
															<th className="px-3 py-2">Prior</th>
															<th className="px-3 py-2">Current</th>
															<th className="px-3 py-2">Delta</th>
															<th className="px-3 py-2">Implemented</th>
															<th className="px-3 py-2">Loop</th>
															<th className="px-3 py-2">Owner role</th>
														</tr>
													</thead>
													<tbody>
														{report.previousCqi.map((entry) => (
															<tr
																key={entry.entryId}
																className="border-b last:border-0"
															>
																<td className="px-3 py-2 font-medium">
																	{entry.outcomeCode}
																</td>
																<td className="px-3 py-2">
																	{pct(entry.priorAttainmentPct)}
																</td>
																<td className="px-3 py-2">
																	{pct(entry.currentAttainmentPct)}
																</td>
																<td className="px-3 py-2">
																	{entry.deltaPct === null
																		? "—"
																		: `${entry.deltaPct > 0 ? "+" : ""}${entry.deltaPct.toFixed(2)} pp`}
																</td>
																<td className="px-3 py-2">
																	{entry.implementationStatus ? (
																		<CompactStatusPill
																			value={entry.implementationStatus}
																		/>
																	) : (
																		<CompactStatusPill value="PENDING" />
																	)}
																</td>
																<td className="px-3 py-2">
																	<div className="flex flex-wrap items-center gap-1.5">
																		{entry.loopStatus ? (
																			<CompactStatusPill
																				value={entry.loopStatus}
																			/>
																		) : (
																			"—"
																		)}
																		{entry.outcomeStillNotMet ? (
																			<CompactStatusPill value="NOT MET" />
																		) : null}
																	</div>
																</td>
																<td className="px-3 py-2">
																	{entry.ownerRole || "—"}
																</td>
															</tr>
														))}
													</tbody>
												</table>
											</div>
										)}
									</FramePanel>
								</Frame>
							</div>

							{/* Tab 3: Executive Decisions & Sign-Off */}
							<div
								className={
									activeTab === "decisions" ? "block space-y-5" : "hidden"
								}
							>
								{/* 9. Conclusion */}
								<Frame>
									<FrameHeader>
										<FrameTitle>
											9. Conclusion and Next-Cycle Priorities
										</FrameTitle>
										<FrameDescription>
											Computed from prior-vs-current values, open loops,
											escalations, and priority weaknesses.
										</FrameDescription>
									</FrameHeader>
									<FramePanel className="space-y-4">
										<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
											<div className="min-w-0">
												<p className="text-muted-foreground text-xs font-medium">
													Intervention completion
												</p>
												<p className="mt-1 text-lg font-semibold tabular-nums">
													{report.nextCycle.interventionCompletion.ratePct ===
													null
														? "—"
														: `${pct(report.nextCycle.interventionCompletion.ratePct)} · ${report.nextCycle.interventionCompletion.completedEquivalent} of ${report.nextCycle.interventionCompletion.tracked}`}
												</p>
												{report.nextCycle.interventionCompletion.ratePct !==
												null ? (
													<p className="text-muted-foreground mt-0.5 text-xs">
														{
															report.nextCycle.interventionCompletion
																.implemented
														}{" "}
														implemented ·{" "}
														{report.nextCycle.interventionCompletion.partial}{" "}
														partial ·{" "}
														{
															report.nextCycle.interventionCompletion
																.notImplemented
														}{" "}
														not implemented
													</p>
												) : null}
											</div>
											<Metric
												label="Open loops"
												value={String(
													report.nextCycle.openLoops.openReassess +
														report.nextCycle.openLoops.openNotImplemented,
												)}
											/>
											<Metric
												label="Escalated outcomes"
												value={String(
													report.nextCycle.escalatedOutcomes.length,
												)}
											/>
											<Metric
												label="Previously MET, now below"
												value={String(
													report.nextCycle.previouslyMetDeclining.length,
												)}
											/>
										</div>
										{report.nextCycle.previouslyMetDeclining.length > 0 ? (
											<p className="text-sm">
												<strong>Declined below the floor:</strong>{" "}
												{report.nextCycle.previouslyMetDeclining.join(", ")}
											</p>
										) : null}
										<div>
											<h3 className="mb-1 font-semibold">
												Priority outcome codes
											</h3>
											<p className="text-muted-foreground text-xs">
												{report.nextCycle.priorities.length === 0
													? "No computed priority exceeds the reporting threshold."
													: report.nextCycle.priorities
															.map((finding) => finding.outcomeCode)
															.join(", ")}
											</p>
											<p className="text-muted-foreground mt-1 text-xs">
												Full statements are in Section 6; this section adds only
												next-cycle actions and loop status.
											</p>
										</div>
									</FramePanel>
								</Frame>

								<Frame>
									<FrameHeader>
										<FrameTitle>Executive Governance Sign-Off</FrameTitle>
										<FrameDescription>
											Formal review sign-offs and digital approval checkboxes
											are recorded in Institutional Management Review (F41).
										</FrameDescription>
									</FrameHeader>
									<FramePanel className="flex flex-wrap items-center justify-between gap-3">
										<p className="text-muted-foreground text-sm">
											Review AI recommendations under CQI Loops, then record top
											priorities, resource allocations, and digital sign-offs in
											F41.
										</p>
										<Link
											className={buttonVariants({ size: "sm" })}
											href="/forms/periodic/institutional-review"
										>
											Open Institutional Review (F41) Sign-Off
										</Link>
									</FramePanel>
								</Frame>

								{/* 10. Appendices (collapsed by default) */}
								<div className="border-border bg-background rounded-xl border">
									<button
										className="text-foreground hover:bg-muted flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium"
										onClick={() => setAppendicesOpen((prev) => !prev)}
										type="button"
									>
										<span>
											10. Appendices, Missing Targets &amp; Audit Traceability (
											{notMetRows.length} NOT MET)
										</span>
										<ChevronDownIcon
											className={`size-4 transition-transform duration-150 ${
												appendicesOpen ? "rotate-180" : ""
											}`}
										/>
									</button>
									<div
										className={
											appendicesOpen ? "block space-y-4 border-t p-4" : "hidden"
										}
									>
										{/* 10. Appendices */}
										<Frame>
											<FrameHeader>
												<FrameTitle>
													10. Appendices and Supporting Evidence
												</FrameTitle>
												<FrameDescription>
													Outcome mapping, computation runs, and validation
													records.
												</FrameDescription>
											</FrameHeader>
											<FramePanel className="space-y-4 text-sm">
												<div>
													<h3 className="mb-1 font-semibold">
														Statistical computation details
													</h3>
													<p className="text-muted-foreground">
														Attainment values are read from the latest persisted
														computation run per section. No 70/30 composite is
														recalculated in the webapp. Status uses the stricter
														of the {report.scope.thresholds.floorPct}% floor and
														the program target.
													</p>
												</div>
												<div>
													<h3 className="mb-1 font-semibold">
														Data validation records
													</h3>
													<ul className="text-muted-foreground list-disc pl-5 text-xs">
														<li>
															{report.completeness.incompleteRecords} incomplete
															ETL record(s)
														</li>
														<li>
															{report.completeness.missingIndirectRecords}{" "}
															missing indirect rating(s)
														</li>
														<li>
															{report.completeness.missingTargets.length}{" "}
															outcome(s) without an program target
														</li>
														<li>
															{report.scope.computationRunIds.length}{" "}
															computation run(s) included
														</li>
													</ul>
												</div>
												<div>
													<h3 className="mb-1 font-semibold">
														All NOT MET outcomes ({notMetRows.length})
													</h3>
													{notMetRows.length === 0 ? (
														<OutcomeTable rows={notMetRows} />
													) : (
														<div className="space-y-2">
															{notMetRows.map((row) => {
																const matches = (
																	narrative?.recommendations ?? []
																).filter((recommendation) =>
																	recommendationMatchesOutcome(
																		recommendation,
																		row,
																	),
																);
																return (
																	<div key={row.key}>
																		<OutcomeTable rows={[row]} />
																		{matches.map((recommendation, index) => (
																			<ProposedPending
																				key={index}
																				recommendation={recommendation}
																			/>
																		))}
																	</div>
																);
															})}
														</div>
													)}
												</div>
												<AuditTraceability
													runs={report.scope.computationRuns}
												/>
											</FramePanel>
										</Frame>
									</div>
								</div>
							</div>
						</div>
					</div>
				</div>
			) : null}
		</div>
	);
}
