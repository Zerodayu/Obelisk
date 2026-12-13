"use client";

import { useAtomValue } from "jotai";

import {
	cloAttainmentsStateAtom,
	ploAttainmentsStateAtom,
	scoreBandsDataAtom,
} from "@/lib/store/atoms/attainments";
import {
	atRiskStateAtom,
	studentsVsAtRiskAtom,
} from "@/lib/store/atoms/governance";

export type KpiTone = "default" | "ok" | "warn" | "danger";

export interface KpiMetricCardProps {
	label: string;
	value: string;
	subtitle: string;
	tone?: KpiTone;
}

// NOTE: tone wash (top-left → center, transparent by the midpoint) + matching border-2 replace the old left-border accent.
const TONE_GRADIENT: Record<KpiTone, string> = {
	default: "border-primary bg-linear-to-br from-primary/20 to-card to-70%",
	ok: "border-success/40 bg-linear-to-br from-success/20 to-card to-70%",
	warn: "border-warning/40 bg-linear-to-br from-warning/20 to-card to-70%",
	danger:
		"border-destructive/40 bg-linear-to-br from-destructive/20 to-transparent to-70%",
};

export function KpiMetricCard({
	label,
	value,
	subtitle,
	tone = "default",
}: KpiMetricCardProps) {
	return (
		<div
			className={`bg-card flex min-w-0 flex-col justify-between rounded-xl border-2 p-4 break-words shadow-xs ${TONE_GRADIENT[tone]}`}
		>
			<p className="text-muted-foreground min-w-0 text-xs font-medium tracking-wide break-words uppercase">
				{label}
			</p>
			<p className="text-foreground mt-2 min-w-0 text-2xl leading-tight font-semibold tracking-tight break-words tabular-nums">
				{value}
			</p>
			<p className="text-muted-foreground mt-1.5 min-w-0 text-xs leading-snug break-words">
				{subtitle}
			</p>
		</div>
	);
}

function meanOf(values: (number | null | undefined)[]): number | null {
	// NOTE: a null row must not be averaged as 0.
	const present = values.filter(
		(v): v is number => v != null && Number.isFinite(v),
	);
	if (present.length === 0) return null;
	return present.reduce((sum, v) => sum + v, 0) / present.length;
}

function formatPct(value: number | null): string {
	return value === null ? "—" : `${value.toFixed(1)}%`;
}

/** Above-the-fold KPI strip for Faculty class-section oversight. */
export function SectionKpiSummaryStrip() {
	const cloState = useAtomValue(cloAttainmentsStateAtom);
	const scoreBands = useAtomValue(scoreBandsDataAtom);
	const studentsVsAtRisk = useAtomValue(studentsVsAtRiskAtom);
	const atRiskState = useAtomValue(atRiskStateAtom);

	const rows = cloState.data;
	const meanComposite = meanOf(rows.map((r) => r.compositeScorePct));
	const attainmentRates = rows
		.map((r) => r.cloAttainmentRatePct)
		.filter((v): v is number => typeof v === "number");
	const meanAttainmentRate = meanOf(attainmentRates);

	const totalBandStudents = scoreBands.reduce(
		(sum, band) => sum + band.studentCount,
		0,
	);
	const bandAtRisk = scoreBands
		.filter(
			(band) =>
				band.band === "Basic (60–69%)" ||
				band.band === "Below Basic (below 60%)",
		)
		.reduce((sum, band) => sum + band.studentCount, 0);

	const hasBands = totalBandStudents > 0;
	// NOTE: the flags list folds into the atom as [] on error, so a failed fetch
	// must not read as "0 at-risk students".
	const atRiskUnavailable = !hasBands && atRiskState.status === "error";
	const atRiskCount = hasBands ? bandAtRisk : studentsVsAtRisk.atRisk;

	return (
		<div className="grid gap-4 sm:grid-cols-3">
			<KpiMetricCard
				label="Mean Composite Attainment %"
				value={formatPct(meanComposite)}
				subtitle={
					rows.length > 0
						? `Target ≥70.0% · ${rows.length} ${rows.length === 1 ? "CLO" : "CLOs"} assessed`
						: "Select a class section with uploaded records"
				}
				tone={
					meanComposite === null
						? "default"
						: meanComposite >= 70
							? "ok"
							: "danger"
				}
			/>
			<KpiMetricCard
				label="CLO Attainment Rate %"
				value={formatPct(meanAttainmentRate)}
				subtitle="% of Assessed Students Meeting CLO Target (Default >=70%; equals Enrolled at 100% completeness)"
				tone={
					meanAttainmentRate === null
						? "default"
						: meanAttainmentRate >= 70
							? "ok"
							: "warn"
				}
			/>
			<KpiMetricCard
				label="At-Risk Students"
				value={atRiskUnavailable ? "—" : String(atRiskCount)}
				subtitle={
					atRiskUnavailable
						? "At-risk watchlist unavailable"
						: hasBands
							? atRiskCount === 0
								? `All ${totalBandStudents} students meeting ≥70% floor`
								: `${atRiskCount} of ${totalBandStudents} students below 70% floor`
							: "Distinct flagged students (<70%)"
				}
				tone={
					atRiskUnavailable
						? "default"
						: atRiskCount > 0
							? "warn"
							: hasBands
								? "ok"
								: "default"
				}
			/>
		</div>
	);
}

/** Above-the-fold KPI strip for Program Chair and Dean oversight. */
export function ProgramKpiSummaryStrip() {
	const ploState = useAtomValue(ploAttainmentsStateAtom);
	const studentsVsAtRisk = useAtomValue(studentsVsAtRiskAtom);

	const plos = ploState.data;
	const meanPlo = meanOf(plos.map((p) => p.attainedPct));
	const metCount = plos.filter(
		(p) => p.attainedPct >= p.targetAttainmentPct,
	).length;

	return (
		<div className="grid gap-4 sm:grid-cols-3">
			<KpiMetricCard
				label="Mean PLO Attainment %"
				value={formatPct(meanPlo)}
				subtitle={
					plos.length > 0
						? `Across ${plos.length} assessed PLOs`
						: "Generate a PLO summary to populate rollups"
				}
				tone={meanPlo === null ? "default" : meanPlo >= 70 ? "ok" : "danger"}
			/>
			<KpiMetricCard
				label="PLOs Meeting ≥70% Target"
				value={plos.length > 0 ? `${metCount} / ${plos.length}` : "—"}
				subtitle="Target & Rule 3 completeness threshold"
				tone={
					plos.length === 0
						? "default"
						: metCount === plos.length
							? "ok"
							: "warn"
				}
			/>
			<KpiMetricCard
				label="At-Risk Students"
				value={String(studentsVsAtRisk.atRisk)}
				subtitle={
					studentsVsAtRisk.total > 0
						? `of ${studentsVsAtRisk.total} unit-scoped students (<70%)`
						: "Distinct flagged students (<70%)"
				}
				tone={studentsVsAtRisk.atRisk > 0 ? "warn" : "ok"}
			/>
		</div>
	);
}
