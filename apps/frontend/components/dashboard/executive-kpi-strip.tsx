"use client";

import { useAtomValue } from "jotai";

import { KpiMetricCard } from "@/components/dashboard/kpi-summary-strip";
import {
	computeExecutiveStripFromAtoms,
	type ExecutiveKpiMetrics,
} from "@/lib/dashboard/executive-kpis";
import { programsAtom } from "@/lib/store/atoms/academic";
import { ploAttainmentsStateAtom } from "@/lib/store/atoms/attainments";
import {
	cqiActionsDataAtom,
	loopStatusesDataAtom,
} from "@/lib/store/atoms/cqi";
import { formSubmissionsDataAtom } from "@/lib/store/atoms/forms";

/**
 * 4-card exception-first Executive Summary Bar shared by AQAU, Dean, VPAA
 * dashboards and institutional oversight screens (`F41`, CQI Report, `CTL`).
 */
export function ExecutiveKpiStrip({
	override,
}: {
	override?: ExecutiveKpiMetrics;
}) {
	const programs = useAtomValue(programsAtom);
	const submissions = useAtomValue(formSubmissionsDataAtom);
	const ploState = useAtomValue(ploAttainmentsStateAtom);
	const cqiActions = useAtomValue(cqiActionsDataAtom);
	const loopStatuses = useAtomValue(loopStatusesDataAtom);

	const metrics =
		override ??
		computeExecutiveStripFromAtoms({
			programsCount: programs.length,
			submissions,
			ploAttainments: ploState.data,
			cqiActions,
			loopStatuses,
		});

	return (
		<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
			<KpiMetricCard {...metrics.compliance} />
			<KpiMetricCard {...metrics.attainment} />
			<KpiMetricCard {...metrics.cqiLoops} />
			<KpiMetricCard {...metrics.escalations} />
		</div>
	);
}
