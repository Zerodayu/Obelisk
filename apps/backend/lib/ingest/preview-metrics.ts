/**
 * Computes the mean CLO Attainment Rate (% of assessed students attaining >= 70%
 * target, averaged across CLOs) from parsed attainment rows.
 */
export function computePreviewCloAttainmentRatePct(
	attainments: ReadonlyArray<{
		clo_code?: string | null;
		met_threshold?: boolean | null;
		composite_clo_attainment_pct?: number | null;
	}>,
): number {
	if (attainments.length === 0) return 0;

	const byClo = new Map<string, { attained: number; total: number }>();
	for (const record of attainments) {
		const cloCode = String(record.clo_code ?? "")
			.trim()
			.toUpperCase();
		if (!cloCode) continue;
		const bucket = byClo.get(cloCode) ?? { attained: 0, total: 0 };
		bucket.total++;
		const met =
			typeof record.met_threshold === "boolean"
				? record.met_threshold
				: Number(record.composite_clo_attainment_pct ?? 0) >= 70;
		if (met) bucket.attained++;
		byClo.set(cloCode, bucket);
	}

	if (byClo.size === 0) return 0;
	const perCloRates = [...byClo.values()].map(
		(bucket) => (bucket.attained / bucket.total) * 100,
	);
	const mean =
		perCloRates.reduce((sum, rate) => sum + rate, 0) / perCloRates.length;
	return Math.round(mean * 100) / 100;
}

/**
 * Counts distinct at-risk students alongside total below-70% CLO flag rows
 * from parsed attainment records so previews separate failing student headcount
 * from per-CLO occurrences.
 */
export function summarizePreviewAtRisk(
	attainments: ReadonlyArray<{
		student_name?: string | null;
		student_id?: string | null;
		met_threshold?: boolean | null;
		composite_clo_attainment_pct?: number | null;
	}>,
): { atRiskStudentsCount: number; atRiskFlagsCount: number } {
	const atRiskStudents = new Set<string>();
	let atRiskFlagsCount = 0;

	for (const record of attainments) {
		const isBelow =
			typeof record.met_threshold === "boolean"
				? !record.met_threshold
				: Number(record.composite_clo_attainment_pct ?? 100) < 70;
		if (!isBelow) continue;

		atRiskFlagsCount++;
		const studentId =
			record.student_id == null ? "" : String(record.student_id).trim();
		const studentName = String(record.student_name ?? "")
			.trim()
			.toLowerCase();
		atRiskStudents.add(studentId ? `id:${studentId}` : `name:${studentName}`);
	}

	return {
		atRiskStudentsCount: atRiskStudents.size,
		atRiskFlagsCount,
	};
}
