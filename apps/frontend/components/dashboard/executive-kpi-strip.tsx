"use client";

import { useAtomValue } from "jotai";

import type { PloAttainmentDatum } from "@/components/charts/obe-sample-data";
import { KpiMetricCard } from "@/components/dashboard/kpi-summary-strip";
import {
	computeExecutiveStripFromAtoms,
	type ExecutiveKpiMetrics,
} from "@/lib/dashboard/executive-kpis";
import {
	programsAtom,
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import { ploAttainmentsStateAtom } from "@/lib/store/atoms/attainments";
import {
	cqiActionsDataAtom,
	loopStatusesDataAtom,
} from "@/lib/store/atoms/cqi";
import { formSubmissionsDataAtom } from "@/lib/store/atoms/forms";

function ExecutiveKpiStripCards({ metrics }: { metrics: ExecutiveKpiMetrics }) {
	return (
		<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
			<KpiMetricCard {...metrics.compliance} />
			<KpiMetricCard {...metrics.attainment} />
			<KpiMetricCard {...metrics.cqiLoops} />
			<KpiMetricCard {...metrics.escalations} />
		</div>
	);
}

function LiveExecutiveKpiStripWithPlo({
	programsCount,
	submissions,
	cqiActions,
	loopStatuses,
}: {
	programsCount: number;
	submissions: ReturnType<typeof useAtomValue<typeof formSubmissionsDataAtom>>;
	cqiActions: ReturnType<typeof useAtomValue<typeof cqiActionsDataAtom>>;
	loopStatuses: ReturnType<typeof useAtomValue<typeof loopStatusesDataAtom>>;
}) {
	const ploState = useAtomValue(ploAttainmentsStateAtom);
	const ploAttainments: PloAttainmentDatum[] =
		ploState.status === "error" ? [] : ploState.data;
	const metrics = computeExecutiveStripFromAtoms({
		programsCount,
		submissions,
		ploAttainments,
		cqiActions,
		loopStatuses,
	});
	return <ExecutiveKpiStripCards metrics={metrics} />;
}

function LiveExecutiveKpiStrip() {
	const programId = useAtomValue(selectedProgramIdAtom).trim();
	const termId = useAtomValue(selectedTermIdAtom).trim();
	const programs = useAtomValue(programsAtom);
	const submissions = useAtomValue(formSubmissionsDataAtom);
	const cqiActions = useAtomValue(cqiActionsDataAtom);
	const loopStatuses = useAtomValue(loopStatusesDataAtom);

	if (programId && termId) {
		return (
			<LiveExecutiveKpiStripWithPlo
				programsCount={programs.length}
				submissions={submissions}
				cqiActions={cqiActions}
				loopStatuses={loopStatuses}
			/>
		);
	}

	const metrics = computeExecutiveStripFromAtoms({
		programsCount: programs.length,
		submissions,
		ploAttainments: [],
		cqiActions,
		loopStatuses,
	});

	return <ExecutiveKpiStripCards metrics={metrics} />;
}

/**
 * 4-card exception-first Executive Summary Bar shared by AQAU, Dean, VPAA
 * dashboards and institutional oversight screens (`F41`, CQI Report, `CTL`).
 */
export function ExecutiveKpiStrip({
	override,
}: {
	override?: ExecutiveKpiMetrics;
}) {
	if (override) {
		return <ExecutiveKpiStripCards metrics={override} />;
	}
	return <LiveExecutiveKpiStrip />;
}
