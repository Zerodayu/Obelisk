"use client";

import { useState } from "react";

import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import type {
	ScopedAnalyticsSummary,
	ScopedCloSummary,
} from "@/server/actions/rollup";

function pct(value: number | null | undefined): string {
	return value === null || value === undefined ? "—" : `${value.toFixed(2)}%`;
}

/** Python `mean_attainment_pct` is a 0–1 fraction; convert to 0–100 display %. */
function fractionToPct(value: number | null | undefined): number | null {
	if (value === null || value === undefined || !Number.isFinite(value)) {
		return null;
	}
	return value <= 1 ? value * 100 : value;
}

/** Weighted mean attainment (%) across a course's CLO buckets. */
function courseMeanPct(clos: Record<string, ScopedCloSummary>): number | null {
	const entries = Object.values(clos);
	if (entries.length === 0) return null;
	let totalRecords = 0;
	let weightedSum = 0;
	for (const entry of entries) {
		const pctVal = fractionToPct(entry.mean_attainment_pct);
		if (pctVal === null) continue;
		const count = entry.record_count > 0 ? entry.record_count : 1;
		weightedSum += pctVal * count;
		totalRecords += count;
	}
	return totalRecords > 0 ? weightedSum / totalRecords : null;
}

function rateBadge(rate: number | null | undefined) {
	if (rate === null || rate === undefined) {
		return <Badge variant="secondary">—</Badge>;
	}
	return (
		<Badge variant={rate >= 70 ? "success-light" : "destructive-light"}>
			{rate.toFixed(2)}%
		</Badge>
	);
}

export function ScopedRollupTables({
	summary,
	loading = false,
	rateLimited = false,
}: {
	summary: ScopedAnalyticsSummary | null;
	loading?: boolean;
	rateLimited?: boolean;
}) {
	const [tab, setTab] = useState<"course" | "instructor">("course");

	if (!summary && !loading && !rateLimited) return null;

	const courseEntries = Object.entries(summary?.by_course ?? {}).sort(([a], [b]) =>
		a.localeCompare(b),
	);
	const instructorEntries = Object.entries(summary?.by_instructor ?? {}).sort(
		([a], [b]) => a.localeCompare(b),
	);

	return (
		<div className="border-border bg-card space-y-3 rounded-xl border p-4 text-sm">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h3 className="font-semibold">
						Scoped Rollups — Per-Subject &amp; Per-Teacher
					</h3>
					<p className="text-muted-foreground text-xs">
						{summary?.clo_attainment_rate_pct != null
							? `Overall CLO Attainment Rate: ${summary.clo_attainment_rate_pct.toFixed(2)}%`
							: "Direct × 70% + Indirect × 30% rollups from persisted class records."}
					</p>
				</div>
				<div className="flex items-center gap-2">
					<Button
						type="button"
						size="sm"
						variant={tab === "course" ? "default" : "outline"}
						className="rounded-full"
						onClick={() => setTab("course")}
					>
						By Subject ({courseEntries.length})
					</Button>
					<Button
						type="button"
						size="sm"
						variant={tab === "instructor" ? "default" : "outline"}
						className="rounded-full"
						onClick={() => setTab("instructor")}
					>
						By Teacher ({instructorEntries.length})
					</Button>
				</div>
			</div>

			{rateLimited ? (
				<p className="border-warning/30 bg-warning/10 text-muted-foreground rounded-lg border px-3 py-2 text-xs">
					Scoped breakdown temporarily rate-limited; retry in a moment.
				</p>
			) : null}

			{loading && !summary ? (
				<p className="text-muted-foreground text-xs">Loading rollups…</p>
			) : !summary ? null : tab === "course" ? (
				courseEntries.length === 0 ? (
					<p className="text-muted-foreground text-xs">
						No subject rollups matched the current scope.
					</p>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full text-sm">
							<thead>
								<tr className="text-muted-foreground border-b text-left text-xs">
									<th className="py-2 pr-4">Subject</th>
									<th className="py-2 pr-4">Sections</th>
									<th className="py-2 pr-4">Instructor(s)</th>
									<th className="py-2 pr-4 text-right">Mean Attainment</th>
									<th className="py-2 pr-4 text-right">CLO Attainment Rate</th>
									<th className="py-2 pr-4 text-right">At-Risk Students</th>
									<th className="py-2 text-right">At-Risk Records</th>
								</tr>
							</thead>
							<tbody>
								{courseEntries.map(([code, row]) => (
									<tr key={code} className="border-b last:border-0">
										<td className="py-2 pr-4">
											<span className="font-medium">{code}</span>
											{row.course_title ? (
												<span className="text-muted-foreground block text-xs">
													{row.course_title}
												</span>
											) : null}
										</td>
										<td className="py-2 pr-4 text-xs">
											{row.sections?.length
												? row.sections.join(", ")
												: String(row.section_count ?? 0)}
										</td>
										<td className="py-2 pr-4 text-xs">
											{row.instructors?.length
												? row.instructors.join(", ")
												: "—"}
										</td>
										<td className="py-2 pr-4 text-right tabular-nums">
											{pct(courseMeanPct(row.clos))}
										</td>
										<td className="py-2 pr-4 text-right">
											{rateBadge(row.clo_attainment_rate_pct)}
										</td>
										<td className="py-2 pr-4 text-right tabular-nums">
											{row.at_risk_students_count ?? 0}
										</td>
										<td className="py-2 text-right tabular-nums">
											{row.at_risk_records_count ?? 0}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)
			) : instructorEntries.length === 0 ? (
				<p className="text-muted-foreground text-xs">
					No teacher rollups matched the current scope.
				</p>
			) : (
				<div className="overflow-x-auto">
					<table className="w-full text-sm">
						<thead>
							<tr className="text-muted-foreground border-b text-left text-xs">
								<th className="py-2 pr-4">Instructor</th>
								<th className="py-2 pr-4">Subjects</th>
								<th className="py-2 pr-4 text-right">Sections</th>
								<th className="py-2 pr-4 text-right">Mean Attainment</th>
								<th className="py-2 pr-4 text-right">CLO Attainment Rate</th>
								<th className="py-2 pr-4 text-right">At-Risk Students</th>
								<th className="py-2 text-right">At-Risk Records</th>
							</tr>
						</thead>
						<tbody>
							{instructorEntries.map(([name, row]) => (
								<tr key={name} className="border-b last:border-0">
									<td className="py-2 pr-4 font-medium">{name}</td>
									<td className="py-2 pr-4 text-xs">
										{row.courses?.length ? row.courses.join(", ") : "—"}
									</td>
									<td className="py-2 pr-4 text-right tabular-nums">
										{row.section_count ?? row.sections?.length ?? 0}
									</td>
									<td className="py-2 pr-4 text-right tabular-nums">
										{pct(fractionToPct(row.mean_attainment_pct))}
									</td>
									<td className="py-2 pr-4 text-right">
										{rateBadge(row.clo_attainment_rate_pct)}
									</td>
									<td className="py-2 pr-4 text-right tabular-nums">
										{row.at_risk_students_count ?? 0}
									</td>
									<td className="py-2 text-right tabular-nums">
										{row.at_risk_records_count ?? 0}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</div>
	);
}
