import type {
	CqiActionDatum,
	LoopStatusDatum,
	PloAttainmentDatum,
} from "@/components/charts/obe-sample-data";
import type { KpiMetricCardProps } from "@/components/dashboard/kpi-summary-strip";
import type { FormSubmissionRecord } from "@/lib/store/atoms/forms";
import type { CqiReport } from "@/server/actions/reports";

export interface ExecutiveKpiMetrics {
	compliance: KpiMetricCardProps;
	attainment: KpiMetricCardProps;
	cqiLoops: KpiMetricCardProps;
	escalations: KpiMetricCardProps;
}

function formatPct(value: number | null | undefined): string {
	return value === null || value === undefined ? "—" : `${value.toFixed(1)}%`;
}

export function computeExecutiveStripFromAtoms(input: {
	programsCount: number;
	submissions: FormSubmissionRecord[];
	ploAttainments: PloAttainmentDatum[];
	cqiActions: CqiActionDatum[];
	loopStatuses: LoopStatusDatum[];
}): ExecutiveKpiMetrics {
	const {
		programsCount,
		submissions,
		ploAttainments,
		cqiActions,
		loopStatuses,
	} = input;

	const compliantPrograms = new Set<string>();
	let aparFiled = 0;
	let ctlFiled = 0;
	let activeEscalations = 0;

	for (const sub of submissions) {
		const code = sub.formType?.code ?? "";
		const active = sub.status !== "draft";
		if (code === "annual_program_report" && active) {
			aparFiled += 1;
			if (sub.programId) compliantPrograms.add(sub.programId);
		}
		if (code === "closing_the_loop" && active) {
			ctlFiled += 1;
			if (sub.programId) compliantPrograms.add(sub.programId);
		}
		if (
			(code === "systemic_gap_report" || code === "capa_plan") &&
			sub.status !== "archived"
		) {
			activeEscalations += 1;
		}
	}

	const totalPrograms =
		programsCount > 0 ? programsCount : compliantPrograms.size;
	const filedPrograms =
		totalPrograms > 0 ? Math.min(compliantPrograms.size, totalPrograms) : 0;
	const missingCount = Math.max(0, totalPrograms - filedPrograms);

	const compliance: KpiMetricCardProps = {
		label: "Submission Compliance",
		value:
			totalPrograms > 0
				? `${filedPrograms} / ${totalPrograms} Programs Filed`
				: "—",
		subtitle:
			totalPrograms === 0
				? "Waiting for program filings"
				: missingCount === 0
					? `All programs filed (${aparFiled} APAR · ${ctlFiled} CTL)`
					: `${missingCount} missing APAR/CTL filing${missingCount === 1 ? "" : "s"}`,
		tone:
			totalPrograms === 0
				? "default"
				: missingCount === 0
					? "ok"
					: filedPrograms === 0
						? "danger"
						: "warn",
	};

	const meanPlo =
		ploAttainments.length > 0
			? ploAttainments.reduce((sum, p) => sum + p.attainedPct, 0) /
				ploAttainments.length
			: null;
	const metPloCount = ploAttainments.filter(
		(p) => p.attainedPct >= Math.max(70, p.targetAttainmentPct),
	).length;

	const attainment: KpiMetricCardProps = {
		label: "Attainment Benchmark Status",
		value: formatPct(meanPlo),
		subtitle:
			ploAttainments.length > 0
				? `${metPloCount} / ${ploAttainments.length} meeting ≥70% floor`
				: "No PLO rollups computed yet",
		tone: meanPlo === null ? "default" : meanPlo >= 70 ? "ok" : "danger",
	};

	let closedCount = 0;
	let openCount = 0;
	for (const loop of loopStatuses) {
		if (loop.status === "CLOSED") closedCount += loop.count;
		else openCount += loop.count;
	}
	const plannedTotal = cqiActions.reduce((s, a) => s + a.planned, 0);
	const completedTotal = cqiActions.reduce((s, a) => s + a.completed, 0);
	const totalActions = plannedTotal + completedTotal;
	const actionPct =
		totalActions > 0
			? (completedTotal / totalActions) * 100
			: closedCount + openCount > 0
				? (closedCount / (closedCount + openCount)) * 100
				: null;

	const cqiLoops: KpiMetricCardProps = {
		label: "CQI Loop Status",
		value:
			closedCount + openCount > 0
				? `${closedCount} Closed / ${openCount} Open`
				: totalActions > 0
					? `${completedTotal} / ${totalActions} Actions`
					: "—",
		subtitle:
			actionPct !== null
				? `${actionPct.toFixed(0)}% completion rate (target ≥70%)`
				: "No CQI cycle records yet",
		tone:
			actionPct === null
				? "default"
				: actionPct >= 70
					? "ok"
					: actionPct >= 50
						? "warn"
						: "danger",
	};

	const escalations: KpiMetricCardProps = {
		label: "Escalation & CAPA Alerts",
		value: `${activeEscalations} Active`,
		subtitle:
			activeEscalations === 0
				? "All clear · No open CAPA/systemic gap alerts"
				: `${activeEscalations} open systemic gap / CAPA record${activeEscalations === 1 ? "" : "s"}`,
		tone: activeEscalations > 0 ? "danger" : "ok",
	};

	return { compliance, attainment, cqiLoops, escalations };
}

export function computeExecutiveStripFromReview(payload: {
	programReviews: Array<{
		programCode: string;
		overallPloAttainmentPct?: number;
		ctlSubmitted?: boolean;
		aparComplete?: boolean;
		systemicGapReported?: boolean;
		activeCapa?: string;
	}>;
	cqiCompletions: Array<{
		totalPlanned?: number;
		completed?: number;
		completionRatePct?: number;
		loopsClosed?: number;
	}>;
	sectionD?: { capaPlans?: unknown[] };
}): ExecutiveKpiMetrics {
	const reviews = payload.programReviews ?? [];
	const totalPrograms = reviews.length;
	const filedPrograms = reviews.filter(
		(r) => r.ctlSubmitted && r.aparComplete,
	).length;
	const missingPrograms = Math.max(0, totalPrograms - filedPrograms);

	const scores = reviews
		.map((r) => r.overallPloAttainmentPct)
		.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
	const meanPlo =
		scores.length > 0
			? scores.reduce((sum, s) => sum + s, 0) / scores.length
			: null;
	const meetingFloor = scores.filter((s) => s >= 70).length;

	const cqiRows = payload.cqiCompletions ?? [];
	const totalPlanned = cqiRows.reduce((s, r) => s + (r.totalPlanned ?? 0), 0);
	const completed = cqiRows.reduce((s, r) => s + (r.completed ?? 0), 0);
	const openActions = Math.max(0, totalPlanned - completed);
	const cqiRate = totalPlanned > 0 ? (completed / totalPlanned) * 100 : null;

	const gapPrograms = reviews.filter(
		(r) =>
			r.systemicGapReported ||
			(typeof r.activeCapa === "string" && r.activeCapa.trim().length > 0),
	).length;
	const activeCapaRows = payload.sectionD?.capaPlans?.length ?? 0;
	const alerts = Math.max(gapPrograms, activeCapaRows);

	return {
		compliance: {
			label: "Submission Compliance",
			value:
				totalPrograms > 0
					? `${filedPrograms} / ${totalPrograms} Programs Filed`
					: "—",
			subtitle:
				totalPrograms === 0
					? "Pull program reviews to compute"
					: missingPrograms === 0
						? "All APAR & CTL submissions complete"
						: `${missingPrograms} program${missingPrograms === 1 ? "" : "s"} missing APAR/CTL`,
			tone:
				totalPrograms === 0
					? "default"
					: missingPrograms === 0
						? "ok"
						: filedPrograms === 0
							? "danger"
							: "warn",
		},
		attainment: {
			label: "Attainment Benchmark Status",
			value: formatPct(meanPlo),
			subtitle:
				scores.length > 0
					? `${meetingFloor} / ${scores.length} programs meeting ≥70% floor`
					: "No program attainment percentages yet",
			tone: meanPlo === null ? "default" : meanPlo >= 70 ? "ok" : "danger",
		},
		cqiLoops: {
			label: "CQI Loop Status",
			value:
				totalPlanned > 0 ? `${completed} Closed / ${openActions} Open` : "—",
			subtitle:
				cqiRate !== null
					? `${cqiRate.toFixed(0)}% completion rate (target ≥70%)`
					: "No CQI completion records",
			tone:
				cqiRate === null
					? "default"
					: cqiRate >= 70
						? "ok"
						: cqiRate >= 50
							? "warn"
							: "danger",
		},
		escalations: {
			label: "Escalation & CAPA Alerts",
			value: `${alerts} Active`,
			subtitle:
				alerts === 0
					? "All clear · 0 systemic gaps / CAPA triggers"
					: `${alerts} active systemic gap / CAPA alert${alerts === 1 ? "" : "s"}`,
			tone: alerts > 0 ? "danger" : "ok",
		},
	};
}

export function computeExecutiveStripFromReport(
	report: CqiReport,
): ExecutiveKpiMetrics {
	const totalPrograms = report.scope.programs.length;
	const assessedPrograms = new Set(
		report.outcomes
			.filter((o) => o.status !== "NOT AVAILABLE")
			.map((o) => o.programCode),
	);
	const filedPrograms = assessedPrograms.size;
	const missing = Math.max(0, totalPrograms - filedPrograms);

	const programPassCounts = report.scope.programs.filter((prog) => {
		const progPlos = report.outcomes.filter(
			(o) =>
				o.programCode === prog.code &&
				o.outcomeType === "PLO" &&
				o.compositePct !== null,
		);
		if (progPlos.length === 0) return false;
		const avg =
			progPlos.reduce((s, o) => s + (o.compositePct ?? 0), 0) / progPlos.length;
		return avg >= 70;
	}).length;

	const openLoops =
		report.nextCycle.openLoops.openReassess +
		report.nextCycle.openLoops.openNotImplemented;
	const closedLoops = report.nextCycle.openLoops.closed;
	const ratePct = report.nextCycle.interventionCompletion.ratePct;
	const escalated = report.nextCycle.escalatedOutcomes.length;

	return {
		compliance: {
			label: "Submission Compliance",
			value: `${filedPrograms} / ${totalPrograms} Programs Filed`,
			subtitle:
				missing === 0
					? `${report.scope.sections} sections consolidated (${report.completeness.completenessPct === null ? "—" : `${report.completeness.completenessPct.toFixed(0)}%`} ETL)`
					: `${missing} program${missing === 1 ? "" : "s"} awaiting run evidence`,
			tone: totalPrograms === 0 ? "default" : missing === 0 ? "ok" : "warn",
		},
		attainment: {
			label: "Attainment Benchmark Status",
			value: formatPct(report.statistics.meanPct),
			subtitle: `${programPassCounts} / ${totalPrograms} programs meeting ≥70% floor`,
			tone:
				report.statistics.meanPct === null
					? "default"
					: report.statistics.meanPct >= 70
						? "ok"
						: "danger",
		},
		cqiLoops: {
			label: "CQI Loop Status",
			value: `${closedLoops} Closed / ${openLoops} Open`,
			subtitle:
				ratePct !== null
					? `${ratePct.toFixed(0)}% completion rate (target ≥70%)`
					: "No tracked CQI interventions",
			tone:
				ratePct === null
					? openLoops > 0
						? "warn"
						: "default"
					: ratePct >= 70
						? "ok"
						: ratePct >= 50
							? "warn"
							: "danger",
		},
		escalations: {
			label: "Escalation & CAPA Alerts",
			value: `${escalated} Active`,
			subtitle:
				escalated === 0
					? "0 active systemic CAPA triggers"
					: `${escalated} escalated outcome${escalated === 1 ? "" : "s"} requiring CAPA`,
			tone: escalated > 0 ? "danger" : "ok",
		},
	};
}

export function computeExecutiveStripFromCtl(payload: {
	formSubmissionId: string | null;
	rows: Array<{
		currentAttainmentPct: number | null;
		loopStatus: string;
	}>;
}): ExecutiveKpiMetrics {
	const rows = payload.rows ?? [];
	const closed = rows.filter((r) => r.loopStatus === "closed").length;
	const open = rows.length - closed;
	const pctClosed = rows.length > 0 ? (closed / rows.length) * 100 : null;

	const scores = rows
		.map((r) => r.currentAttainmentPct)
		.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
	const meanScore =
		scores.length > 0
			? scores.reduce((s, v) => s + v, 0) / scores.length
			: null;
	const metCount = scores.filter((v) => v >= 70).length;
	const openNotImpl = rows.filter(
		(r) => r.loopStatus === "open_not_implemented",
	).length;

	return {
		compliance: {
			label: "Submission Compliance",
			value: payload.formSubmissionId ? "1 / 1 Program Filed" : "0 / 1 Pending",
			subtitle: `${rows.length} CQI outcome loop${rows.length === 1 ? "" : "s"} tracked`,
			tone: payload.formSubmissionId ? "ok" : "warn",
		},
		attainment: {
			label: "Attainment Benchmark Status",
			value: formatPct(meanScore),
			subtitle:
				scores.length > 0
					? `${metCount} / ${scores.length} outcomes meeting ≥70% floor`
					: "No current attainment recorded",
			tone: meanScore === null ? "default" : meanScore >= 70 ? "ok" : "danger",
		},
		cqiLoops: {
			label: "CQI Loop Status",
			value: rows.length > 0 ? `${closed} Closed / ${open} Open` : "—",
			subtitle:
				pctClosed !== null
					? `${pctClosed.toFixed(0)}% completion rate (target ≥70%)`
					: "No loops in this cycle",
			tone:
				pctClosed === null
					? "default"
					: pctClosed >= 70
						? "ok"
						: pctClosed >= 50
							? "warn"
							: "danger",
		},
		escalations: {
			label: "Escalation & CAPA Alerts",
			value: `${openNotImpl} Active`,
			subtitle:
				openNotImpl === 0
					? "0 unimplemented escalation flags"
					: `${openNotImpl} loop${openNotImpl === 1 ? "" : "s"} flagged for escalation`,
			tone: openNotImpl > 0 ? "danger" : "ok",
		},
	};
}
