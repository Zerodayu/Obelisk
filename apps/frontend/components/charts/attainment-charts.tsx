"use client";

import { useAtomValue } from "jotai";

import {
	ChartEmptyState,
	ChartLoadingState,
} from "@/components/charts/chart-empty-state";
import type {
	CloAttainmentDatum,
	CohortTrendDatum,
	PeoAttainmentDatum,
	PloAttainmentDatum,
	ScoreBandDatum,
} from "@/components/charts/obe-sample-data";
import {
	type ChartConfig,
	EChartsBarChart,
} from "@/components/evilcharts/charts/echarts-bar-chart";
import {
	EChartsLineChart,
	type ChartConfig as LineConfig,
} from "@/components/evilcharts/charts/echarts-line-chart";
import {
	cloAttainmentsStateAtom,
	cohortTrendsDataAtom,
	cohortTrendsStateAtom,
	peoAttainmentsDataAtom,
	peoAttainmentsStateAtom,
	ploAttainmentsDataAtom,
	ploAttainmentsStateAtom,
	scoreBandsDataAtom,
	scoreBandsStateAtom,
} from "@/lib/store/atoms/attainments";

const FLOOR_NOTE =
	"Composite = Direct × 70% + Indirect × 30%. The ≥70% floor is enforced server-side.";

// NOTE: reference lines pass no color — ECharts paints on canvas, so CSS vars do not resolve; the wrapper's mutedForeground token keeps them theme-aware.

const attainmentConfig = {
	direct: {
		label: "Direct",
		colors: { light: ["var(--chart-1)"] },
	},
	indirect: {
		label: "Indirect",
		colors: { light: ["var(--info)"] },
	},
	composite: {
		label: "Composite",
		colors: { light: ["var(--chart-3)"] },
	},
} satisfies ChartConfig;

const floorConfig = {
	met: { label: "Composite ≥70%", colors: { light: ["var(--chart-1)"] } },
	notMet: {
		label: "Composite <70%",
		colors: { light: ["var(--destructive)"] },
	},
} satisfies ChartConfig;

const rateConfig = {
	rate: {
		label: "Assessed Students Meeting CLO Target (Default >=70%)",
		colors: { light: ["var(--chart-5)"] },
	},
} satisfies ChartConfig;

const ploConfig = {
	attained: {
		label: "Attained",
		colors: { light: ["var(--chart-1)"] },
	},
	target: {
		label: "Target",
		colors: { light: ["var(--muted-foreground)"] },
	},
} satisfies ChartConfig;

const peoConfig = {
	attained: {
		label: "Attained",
		colors: { light: ["var(--chart-2)"] },
	},
} satisfies ChartConfig;

const bandConfig = {
	count: {
		label: "Students",
		colors: { light: ["var(--primary)"] },
	},
} satisfies ChartConfig;

const cohortConfig = {
	Y1: { label: "Year 1", colors: { light: ["var(--chart-1)"] } },
	Y2: { label: "Year 2", colors: { light: ["var(--chart-3)"] } },
	Y3: { label: "Year 3", colors: { light: ["var(--warning)"] } },
	Y4: { label: "Year 4", colors: { light: ["var(--success)"] } },
} satisfies LineConfig;

function CloAttainmentBarsChart({ data }: { data: CloAttainmentDatum[] }) {
	if (data.length === 0) return <ChartEmptyState />;

	const hasDirect = data.some((c) => c.directScorePct != null);
	const hasIndirect = data.some((c) => c.indirectScorePct != null);

	if (hasDirect || hasIndirect) {
		const rows = data.map((c) => ({
			cloCode: c.cloCode,
			direct: c.directScorePct ?? 0,
			indirect: c.indirectScorePct ?? 0,
			composite: c.compositeScorePct,
		}));
		return (
			<EChartsBarChart
				data={rows}
				config={attainmentConfig}
				xDataKey="cloCode"
				className="h-full w-full"
				referenceLine={{ value: 70, label: "70% Floor" }}
			>
				<EChartsBarChart.Grid />
				<EChartsBarChart.XAxis dataKey="cloCode" />
				<EChartsBarChart.YAxis
					tickFormatter={(value) => `${Number(value).toFixed(0)}%`}
					label="Attainment"
				/>
				<EChartsBarChart.Tooltip
					valueFormatter={(value) => `${value.toFixed(1)}%`}
				/>
				<EChartsBarChart.Legend />
				{hasDirect ? <EChartsBarChart.Bar dataKey="direct" /> : null}
				{hasIndirect ? <EChartsBarChart.Bar dataKey="indirect" /> : null}
				<EChartsBarChart.Bar dataKey="composite" />
			</EChartsBarChart>
		);
	}

	const rows = data.map((c) => {
		const below = c.isBelowThreshold || c.compositeScorePct < 70;
		return {
			cloCode: c.cloCode,
			met: below ? null : c.compositeScorePct,
			notMet: below ? c.compositeScorePct : null,
		};
	});

	return (
		<EChartsBarChart
			data={rows}
			config={floorConfig}
			xDataKey="cloCode"
			className="h-full w-full"
			stackType="stacked"
			referenceLine={{ value: 70, label: "70% Floor" }}
		>
			<EChartsBarChart.Grid />
			<EChartsBarChart.XAxis dataKey="cloCode" />
			<EChartsBarChart.YAxis
				tickFormatter={(value) => `${Number(value).toFixed(0)}%`}
				label="Mean %"
			/>
			<EChartsBarChart.Tooltip
				valueFormatter={(value) => `${value.toFixed(1)}%`}
			/>
			<EChartsBarChart.Legend />
			<EChartsBarChart.Bar dataKey="met" />
			<EChartsBarChart.Bar dataKey="notMet" />
		</EChartsBarChart>
	);
}

function CloAttainmentBarsFromAtom() {
	const state = useAtomValue(cloAttainmentsStateAtom);
	if (state.status === "loading") return <ChartLoadingState />;
	return <CloAttainmentBarsChart data={state.data} />;
}

/** Composite mean attainment per CLO (%) against the 70% threshold. */
export function CloAttainmentBars({
	data: override,
}: {
	data?: CloAttainmentDatum[];
}) {
	if (override) return <CloAttainmentBarsChart data={override} />;
	return <CloAttainmentBarsFromAtom />;
}

function PloAttainmentBarsChart({ data }: { data: PloAttainmentDatum[] }) {
	const rows = data.map((p) => ({
		ploCode: p.ploCode,
		attained: p.attainedPct,
		target: p.targetAttainmentPct,
	}));
	if (rows.length === 0) return <ChartEmptyState />;

	return (
		<EChartsBarChart
			data={rows}
			config={ploConfig}
			xDataKey="ploCode"
			className="h-full w-full"
		>
			<EChartsBarChart.Grid />
			<EChartsBarChart.XAxis dataKey="ploCode" />
			<EChartsBarChart.YAxis
				tickFormatter={(value) => `${Number(value).toFixed(0)}%`}
				label="Attainment"
			/>
			<EChartsBarChart.Tooltip
				valueFormatter={(value) => `${value.toFixed(1)}%`}
			/>
			<EChartsBarChart.Legend />
			<EChartsBarChart.Bar dataKey="attained" />
			<EChartsBarChart.Bar dataKey="target" />
		</EChartsBarChart>
	);
}

function PloAttainmentBarsFromAtom() {
	const atomData = useAtomValue(ploAttainmentsDataAtom);
	const state = useAtomValue(ploAttainmentsStateAtom);
	if (state.status === "loading") return <ChartLoadingState />;
	return <PloAttainmentBarsChart data={atomData} />;
}

/** Grouped bars of PLO attainment vs the configured target (≥70% floor). */
export function PloAttainmentBars({
	data: override,
}: {
	data?: PloAttainmentDatum[];
}) {
	if (override) return <PloAttainmentBarsChart data={override} />;
	return <PloAttainmentBarsFromAtom />;
}

/** Bars of PEO attainment per PEO (biennial). Targetless — see the atom. */
export function PeoAttainmentBars({
	data: override,
}: {
	data?: PeoAttainmentDatum[];
}) {
	const atomData = useAtomValue(peoAttainmentsDataAtom);
	const state = useAtomValue(peoAttainmentsStateAtom);
	if (!override && state.status === "loading") return <ChartLoadingState />;
	const data = override ?? atomData;
	const rows = data.map((p) => ({
		peoCode: p.peoCode,
		attained: p.attainedPct,
	}));
	if (rows.length === 0) return <ChartEmptyState />;

	return (
		<EChartsBarChart
			data={rows}
			config={peoConfig}
			xDataKey="peoCode"
			className="h-full w-full"
		>
			<EChartsBarChart.Grid />
			<EChartsBarChart.XAxis dataKey="peoCode" />
			<EChartsBarChart.YAxis
				tickFormatter={(value) => `${Number(value).toFixed(0)}%`}
				label="Attainment"
			/>
			<EChartsBarChart.Tooltip />
			<EChartsBarChart.Legend />
			<EChartsBarChart.Bar dataKey="attained" variant="expandable" />
		</EChartsBarChart>
	);
}

/**
 * CLO Attainment Rate per CLO (% of Assessed Students Meeting CLO Target
 * (Default >=70%; equals Enrolled at 100% completeness)).
 * Complements `CloAttainmentBars` (cohort mean score depth) with pass-breadth
 * per CLO and `attaining / assessed` student counts in the tooltip.
 */
export function CloAttainmentRateBars({
	data: override,
}: {
	data?: CloAttainmentDatum[];
}) {
	const state = useAtomValue(cloAttainmentsStateAtom);
	if (state.status === "loading") return <ChartLoadingState />;
	const data = override ?? state.data;
	const rows = data.map((c) => ({
		cloCode: c.cloCode,
		rate: c.cloAttainmentRatePct ?? 0,
		attainingStudentsCount: c.attainingStudentsCount,
		assessedStudentsCount: c.assessedStudentsCount,
	}));
	if (rows.length === 0) return <ChartEmptyState />;

	return (
		<EChartsBarChart
			data={rows}
			config={rateConfig}
			xDataKey="cloCode"
			className="h-full w-full"
			referenceLine={{ value: 70, label: "70% Target" }}
		>
			<EChartsBarChart.Grid />
			<EChartsBarChart.XAxis dataKey="cloCode" />
			<EChartsBarChart.YAxis
				tickFormatter={(value) => `${Number(value).toFixed(0)}%`}
				label="Pass Rate"
			/>
			<EChartsBarChart.Tooltip
				valueFormatter={(value, row) => {
					const attained = row.attainingStudentsCount;
					const assessed = row.assessedStudentsCount;
					if (
						typeof attained === "number" &&
						typeof assessed === "number" &&
						assessed > 0
					) {
						return `${value.toFixed(1)}% (${attained}/${assessed} assessed students meeting CLO target)`;
					}
					return `${value.toFixed(1)}%`;
				}}
			/>
			<EChartsBarChart.Legend />
			<EChartsBarChart.Bar dataKey="rate" />
		</EChartsBarChart>
	);
}

/** Longitudinal per-cohort composite attainment across terms (cohort tracking). */
export function CohortTrendLines({
	data: override,
}: {
	data?: CohortTrendDatum[];
}) {
	const atomData = useAtomValue(cohortTrendsDataAtom);
	const state = useAtomValue(cohortTrendsStateAtom);
	if (!override && state.status === "loading") return <ChartLoadingState />;
	const data = override ?? atomData;
	const terms = [...new Set(data.map((d) => d.term))];
	const rows = terms.map((term) => {
		const row: Record<string, unknown> = { term };
		for (const cohort of ["Y1", "Y2", "Y3", "Y4"] as const) {
			row[cohort] =
				data.find((d) => d.term === term && d.cohort === cohort)
					?.compositeScorePct ?? null;
		}
		return row;
	});
	if (rows.length === 0) return <ChartEmptyState />;

	return (
		<EChartsLineChart
			data={rows}
			config={cohortConfig}
			xDataKey="term"
			className="h-full w-full"
			curveType="monotone"
		>
			<EChartsLineChart.Grid />
			<EChartsLineChart.XAxis dataKey="term" />
			<EChartsLineChart.YAxis
				tickFormatter={(value) => `${value}%`}
				label="Attainment"
			/>
			<EChartsLineChart.Tooltip />
			<EChartsLineChart.Legend />
			<EChartsLineChart.Line dataKey="Y1" strokeWidth={2} />
			<EChartsLineChart.Line dataKey="Y2" strokeWidth={2} />
			<EChartsLineChart.Line dataKey="Y3" strokeWidth={2} />
			<EChartsLineChart.Line dataKey="Y4" strokeWidth={2} />
		</EChartsLineChart>
	);
}

function ScoreBandBarsChart({ data }: { data: ScoreBandDatum[] }) {
	const rows = data.map((b) => ({ band: b.band, count: b.studentCount }));
	if (rows.length === 0) return <ChartEmptyState />;
	return (
		<EChartsBarChart
			data={rows}
			config={bandConfig}
			xDataKey="band"
			className="h-full w-full"
		>
			<EChartsBarChart.Grid />
			<EChartsBarChart.XAxis
				dataKey="band"
				tickFormatter={(v) => v.split(" ")[0]}
			/>
			<EChartsBarChart.YAxis label="Student-CLO records" />
			<EChartsBarChart.Tooltip />
			<EChartsBarChart.Bar dataKey="count" variant="expandable" />
		</EChartsBarChart>
	);
}

function ScoreBandBarsFromAtom() {
	const atomData = useAtomValue(scoreBandsDataAtom);
	const state = useAtomValue(scoreBandsStateAtom);
	if (state.status === "loading") return <ChartLoadingState />;
	return <ScoreBandBarsChart data={atomData} />;
}

/** Distribution of student-CLO records across the 4-tier rubric bands. */
export function ScoreBandBars({ data: override }: { data?: ScoreBandDatum[] }) {
	if (override) return <ScoreBandBarsChart data={override} />;
	return <ScoreBandBarsFromAtom />;
}

export const ATTAINMENT_FLOOR_NOTE = FLOOR_NOTE;
