import type {
	SetupCloDefinition,
	SetupCloMappingEntry,
} from "@lib/ingest/ingest-client";

/** 400 — uploaded workbook maps a CLO to a PLO not registered under the section's program. */
export class InvalidPloCodeError extends Error {
	constructor(
		public readonly invalidPloCodes: string[],
		public readonly validPloCodes: string[],
	) {
		super(
			`Invalid PLO code(s) ${invalidPloCodes.join(", ")} — not registered under this program. ` +
				`Valid PLO codes: ${validPloCodes.length > 0 ? validPloCodes.join(", ") : "(none seeded)"}`,
		);
		this.name = "InvalidPloCodeError";
	}
}

/** One soft F01 variance — non-blocking, surfaced for Program Chair review/approval. */
export type F01Variance =
	| { kind: "clo_added"; cloCode: string }
	| { kind: "clo_removed"; cloCode: string }
	| {
			kind: "clo_changed";
			cloCode: string;
			field: "clo_statement" | "blooms_level" | "target_pct";
			baseline: string | number | null;
			uploaded: string | number | null;
	  }
	| { kind: "mapping_added"; cloCode: string; ploCode: string }
	| { kind: "mapping_removed"; cloCode: string; ploCode: string };

/** Baseline CLO shape read from Prisma. */
export interface BaselineClo {
	code: string;
	description: string;
	bloomsLevel: string | null;
	targetAttainmentPct: number | null;
	mappedPlos: string[];
}

export interface F01Comparison {
	f01Variances: F01Variance[];
	invalidPloCodes: string[];
}

const DEFAULT_TARGET_PCT = 70.0;

function normCode(value: string | null | undefined): string {
	return (value ?? "").trim().toUpperCase();
}

function round2(value: number): number {
	return Math.round(value * 100) / 100;
}

function targetOf(value: number | null | undefined): number {
	return value == null || !Number.isFinite(value) ? DEFAULT_TARGET_PCT : value;
}

/** Normalize python `clo_plo_mapping` entries into `{clo, plo}` pairs. */
export function mappingPairs(
	entries: SetupCloMappingEntry[] | null | undefined,
): { cloCode: string; ploCode: string }[] {
	if (!Array.isArray(entries)) return [];
	const pairs: { cloCode: string; ploCode: string }[] = [];
	for (const entry of entries) {
		const cloCode = (entry.clo_code ?? "").trim();
		const ploCode = (entry.plo_code ?? "").trim();
		if (!cloCode || !ploCode) continue;
		pairs.push({ cloCode, ploCode });
	}
	return pairs;
}

/**
 * Compare uploaded F01 (`setup_clos` + `clo_plo_mapping`) against the stored
 * Prisma F01 baseline. `invalidPloCodes` lists PLO codes not in `validPloCodes`.
 * Pure — caller decides whether to reject invalid PLOs and emit variances.
 */
export function compareF01(
	uploadedClos: SetupCloDefinition[] | null | undefined,
	uploadedMapping: SetupCloMappingEntry[] | null | undefined,
	baselineClos: BaselineClo[],
	validPloCodes: string[],
): F01Comparison {
	const valid = new Set(validPloCodes.map(normCode));
	const baselineByCode = new Map(
		baselineClos.map((clo) => [normCode(clo.code), clo]),
	);
	const uploadedByCode = new Map(
		(uploadedClos ?? []).map((clo) => [normCode(clo.clo_code), clo]),
	);

	// --- invalid PLO codes (from mapping pairs + per-CLO mapped_plos) ---------
	const referencedPlos = new Set<string>();
	for (const pair of mappingPairs(uploadedMapping))
		referencedPlos.add(normCode(pair.ploCode));
	for (const clo of uploadedClos ?? []) {
		for (const plo of clo.mapped_plos ?? []) referencedPlos.add(normCode(plo));
	}
	const invalidPloCodes = [...referencedPlos]
		.filter((plo) => plo !== "" && !valid.has(plo))
		.sort();

	const f01Variances: F01Variance[] = [];

	// --- CLO-level diffs (only when the upload carries a CLO master list) ----
	if (Array.isArray(uploadedClos)) {
		for (const [code, uploaded] of uploadedByCode) {
			const baseline = baselineByCode.get(code);
			if (!baseline) {
				f01Variances.push({ kind: "clo_added", cloCode: uploaded.clo_code });
				continue;
			}
			if (
				(uploaded.clo_statement ?? "").trim() !== baseline.description.trim()
			) {
				f01Variances.push({
					kind: "clo_changed",
					cloCode: baseline.code,
					field: "clo_statement",
					baseline: baseline.description,
					uploaded: uploaded.clo_statement ?? null,
				});
			}
			const uploadedBlooms = uploaded.blooms_level ?? null;
			const baselineBlooms = baseline.bloomsLevel ?? null;
			if ((uploadedBlooms ?? "").trim() !== (baselineBlooms ?? "").trim()) {
				f01Variances.push({
					kind: "clo_changed",
					cloCode: baseline.code,
					field: "blooms_level",
					baseline: baselineBlooms,
					uploaded: uploadedBlooms,
				});
			}
			const uploadedTarget = targetOf(uploaded.target_pct ?? null);
			const baselineTarget = round2(targetOf(baseline.targetAttainmentPct));
			if (round2(uploadedTarget) !== baselineTarget) {
				f01Variances.push({
					kind: "clo_changed",
					cloCode: baseline.code,
					field: "target_pct",
					baseline: baselineTarget,
					uploaded: round2(uploadedTarget),
				});
			}
		}
		for (const [code, baseline] of baselineByCode) {
			if (!uploadedByCode.has(code)) {
				f01Variances.push({ kind: "clo_removed", cloCode: baseline.code });
			}
		}
	}

	// --- mapping diffs -------------------------------------------------------
	const baselinePairs = new Set<string>();
	for (const clo of baselineClos) {
		for (const plo of clo.mappedPlos)
			baselinePairs.add(`${normCode(clo.code)}|${normCode(plo)}`);
	}
	const uploadedPairs = new Set(
		mappingPairs(uploadedMapping).map(
			(p) => `${normCode(p.cloCode)}|${normCode(p.ploCode)}`,
		),
	);
	// NOTE: only compare mapping when the upload actually carries mapping data.
	if (Array.isArray(uploadedMapping)) {
		for (const key of uploadedPairs) {
			if (!baselinePairs.has(key)) {
				const [cloCode, ploCode] = key.split("|");
				f01Variances.push({ kind: "mapping_added", cloCode, ploCode });
			}
		}
		for (const key of baselinePairs) {
			if (!uploadedPairs.has(key)) {
				const [cloCode, ploCode] = key.split("|");
				f01Variances.push({ kind: "mapping_removed", cloCode, ploCode });
			}
		}
	}

	return { f01Variances, invalidPloCodes };
}
