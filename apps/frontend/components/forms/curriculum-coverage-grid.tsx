"use client";

import { useAtomValue } from "jotai";

import type { CurriculumCoverageDatum } from "@/components/charts/obe-sample-data";
import { curriculumCoverageDataAtom } from "@/lib/store/atoms/plan";

/**
 * CLO-PLO curriculum-map coverage grid. Reads the shared curriculum-coverage
 * atom so the coverage check (≥1 mapped CLO per PLO) reflects the same data
 * as the coverage chart.
 */
export function CurriculumCoverageGrid() {
	const coverage = useAtomValue(curriculumCoverageDataAtom);
	const plos = [...new Set(coverage.map((m) => m.ploCode))].sort();

	return (
		<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
			{plos.map((plo) => (
				<CoverageCell
					key={plo}
					plo={plo}
					mapped={coverage.filter((m) => m.ploCode === plo)}
				/>
			))}
		</div>
	);
}

function CoverageCell({
	plo,
	mapped,
}: {
	plo: string;
	mapped: CurriculumCoverageDatum[];
}) {
	const passed = mapped.length > 0;
	return (
		<div
			className={`rounded-2xl border p-3 text-sm shadow-sm ${
				passed ? "bg-card border-success/40" : "bg-card border-destructive/50"
			}`}
		>
			<div className="flex items-center justify-between">
				<span className="font-semibold">{plo}</span>
				<span className="text-muted-foreground text-xs">
					{passed ? "✓ Covered" : "✗ Gap"}
				</span>
			</div>
			<p className="text-muted-foreground mt-1 text-xs">
				{mapped.length} CLO{mapped.length === 1 ? "" : "s"} ·{" "}
				{mapped.map((m) => m.cloCode).join(", ") || "unmapped"}
			</p>
		</div>
	);
}
