import type {
	SetupCloDefinition,
	SetupCloMappingEntry,
} from "@lib/ingest/ingest-client";

const DEFAULT_CLO_TARGET_PCT = 70;

function targetLookup(
	cloTargets?: Map<string, number> | Record<string, number>,
): Map<string, number> {
	const map = new Map<string, number>();
	if (!cloTargets) return map;
	const entries =
		cloTargets instanceof Map
			? cloTargets.entries()
			: Object.entries(cloTargets);
	for (const [code, value] of entries) {
		const norm = code.trim().toUpperCase();
		if (norm && typeof value === "number" && Number.isFinite(value)) {
			map.set(norm, value);
		}
	}
	return map;
}

/**
 * Merges canonical F01 course CLO targets with any uploaded SETUP `target_pct`
 * overrides (uploaded SETUP wins when provided; defaults to `70.0` when unset).
 */
export function buildCloTargetMap(
	setupClos?: ReadonlyArray<
		Pick<SetupCloDefinition, "clo_code" | "target_pct">
	> | null,
	baselineClos?: ReadonlyArray<{
		code: string;
		targetAttainmentPct: number | null;
	}> | null,
): Record<string, number> {
	const targets: Record<string, number> = {};
	for (const base of baselineClos ?? []) {
		const code = base.code.trim().toUpperCase();
		if (!code) continue;
		targets[code] =
			base.targetAttainmentPct != null &&
			Number.isFinite(base.targetAttainmentPct)
				? base.targetAttainmentPct
				: DEFAULT_CLO_TARGET_PCT;
	}
	for (const setup of setupClos ?? []) {
		const code = String(setup.clo_code ?? "")
			.trim()
			.toUpperCase();
		if (!code) continue;
		if (
			typeof setup.target_pct === "number" &&
			Number.isFinite(setup.target_pct)
		) {
			targets[code] = setup.target_pct;
		} else if (targets[code] === undefined) {
			targets[code] = DEFAULT_CLO_TARGET_PCT;
		}
	}
	return targets;
}

/**
 * Builds the validated, deduplicated `effectiveCloPloMapping` stored on a
 * `ComputationRun` snapshot from uploaded `clo_plo_mapping` + `setup_clos`.
 */
export function normalizeEffectiveCloPloMapping(
	setupClos?: ReadonlyArray<SetupCloDefinition> | null,
	cloPloMapping?: ReadonlyArray<SetupCloMappingEntry> | null,
): SetupCloMappingEntry[] {
	const setupByCode = new Map<string, SetupCloDefinition>();
	for (const clo of setupClos ?? []) {
		const code = String(clo.clo_code ?? "")
			.trim()
			.toUpperCase();
		if (code) setupByCode.set(code, clo);
	}

	const byPair = new Map<string, SetupCloMappingEntry>();
	for (const entry of cloPloMapping ?? []) {
		const cloCode = String(entry.clo_code ?? "").trim();
		const ploCode = String(entry.plo_code ?? "").trim();
		if (!cloCode || !ploCode) continue;
		const key = `${cloCode.toUpperCase()}|${ploCode.toUpperCase()}`;
		const setupMeta = setupByCode.get(cloCode.toUpperCase());
		byPair.set(key, {
			clo_code: cloCode,
			plo_code: ploCode,
			correlation_strength:
				typeof entry.correlation_strength === "number" &&
				Number.isFinite(entry.correlation_strength)
					? entry.correlation_strength
					: 1,
			blooms_level: entry.blooms_level ?? setupMeta?.blooms_level ?? null,
			clo_statement: entry.clo_statement ?? setupMeta?.clo_statement ?? null,
			target_pct:
				typeof entry.target_pct === "number" &&
				Number.isFinite(entry.target_pct)
					? entry.target_pct
					: (setupMeta?.target_pct ?? null),
		});
	}

	// Fill any mapping declared on `setup_clos[].mapped_plos` if omitted from `clo_plo_mapping`.
	for (const clo of setupClos ?? []) {
		const cloCode = String(clo.clo_code ?? "").trim();
		if (!cloCode) continue;
		for (const rawPlo of clo.mapped_plos ?? []) {
			const ploCode = String(rawPlo ?? "").trim();
			if (!ploCode) continue;
			const key = `${cloCode.toUpperCase()}|${ploCode.toUpperCase()}`;
			if (!byPair.has(key)) {
				byPair.set(key, {
					clo_code: cloCode,
					plo_code: ploCode,
					correlation_strength: 1,
					blooms_level: clo.blooms_level ?? null,
					clo_statement: clo.clo_statement ?? null,
					target_pct: clo.target_pct ?? null,
				});
			}
		}
	}

	return [...byPair.values()];
}

/**
 * Computes the mean CLO Attainment Rate (% of Assessed Students Meeting CLO
 * Target (Default >=70%; equals Enrolled at 100% completeness), averaged across
 * CLOs) from parsed attainment rows.
 */
export function computePreviewCloAttainmentRatePct(
	attainments: ReadonlyArray<{
		clo_code?: string | null;
		met_threshold?: boolean | null;
		composite_clo_attainment_pct?: number | null;
		direct_clo_attainment_pct?: number | null;
	}>,
	cloTargets?: Map<string, number> | Record<string, number>,
): number {
	if (attainments.length === 0) return 0;

	const targets = targetLookup(cloTargets);
	const byClo = new Map<string, { attained: number; total: number }>();
	for (const record of attainments) {
		const cloCode = String(record.clo_code ?? "")
			.trim()
			.toUpperCase();
		if (!cloCode) continue;
		const bucket = byClo.get(cloCode) ?? { attained: 0, total: 0 };
		bucket.total++;
		const targetPct = targets.get(cloCode) ?? DEFAULT_CLO_TARGET_PCT;
		const numericScore =
			record.composite_clo_attainment_pct != null &&
			Number.isFinite(Number(record.composite_clo_attainment_pct))
				? Number(record.composite_clo_attainment_pct)
				: record.direct_clo_attainment_pct != null &&
					  Number.isFinite(Number(record.direct_clo_attainment_pct))
					? Number(record.direct_clo_attainment_pct) * 100
					: null;
		const met =
			numericScore !== null
				? numericScore >= targetPct
				: Boolean(record.met_threshold);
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
				: Number(record.composite_clo_attainment_pct ?? 100) <
					DEFAULT_CLO_TARGET_PCT;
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
