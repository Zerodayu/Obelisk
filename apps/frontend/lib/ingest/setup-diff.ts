/**
 * Unified-diff view of the uploaded SETUP CLO master list against the stored
 * F01 baseline. Uses the same normalization as the backend `compareF01`
 * (trimmed text, target null → 70) so the diff and the F01 variance count agree.
 */

export interface SetupBaselineCloLike {
	cloCode: string;
	statement: string;
	bloomsLevel: string | null;
	targetPct: number | null;
	mappedPlos: string[];
}

export interface SetupUploadedCloLike {
	clo_code: string;
	clo_statement?: string | null;
	blooms_level?: string | null;
	target_pct?: number | null;
	mapped_plos?: string[];
}

export interface SetupDiffLine {
	type: "add" | "del";
	text: string;
}

export interface SetupDiffHunk {
	cloCode: string;
	lines: SetupDiffLine[];
}

export interface SetupDiff {
	hunks: SetupDiffHunk[];
	unchanged: number;
}

const DEFAULT_TARGET_PCT = 70;

const normCode = (value: string | null | undefined) =>
	(value ?? "").trim().toUpperCase();

const normText = (value: string | null | undefined) => (value ?? "").trim();

const targetOf = (value: number | null | undefined) =>
	value == null || !Number.isFinite(value)
		? DEFAULT_TARGET_PCT
		: Math.round(value * 100) / 100;

const display = (value: string | null | undefined) =>
	normText(value) || "not set";

export function buildSetupDiff(
	baseline: SetupBaselineCloLike[],
	uploaded: SetupUploadedCloLike[],
): SetupDiff {
	const baselineByCode = new Map(
		baseline.map((clo) => [normCode(clo.cloCode), clo]),
	);
	const uploadedByCode = new Map(
		uploaded.map((clo) => [normCode(clo.clo_code), clo]),
	);
	const codes = [
		...new Set([...baselineByCode.keys(), ...uploadedByCode.keys()]),
	]
		.filter(Boolean)
		.sort();

	const hunks: SetupDiffHunk[] = [];
	let unchanged = 0;

	for (const code of codes) {
		const before = baselineByCode.get(code);
		const after = uploadedByCode.get(code);
		const lines: SetupDiffLine[] = [];

		if (!before && after) {
			lines.push(
				{ type: "add", text: `Statement: ${display(after.clo_statement)}` },
				{ type: "add", text: `Bloom's level: ${display(after.blooms_level)}` },
				{ type: "add", text: `Target: ${targetOf(after.target_pct)}%` },
				...(after.mapped_plos ?? []).map((plo) => ({
					type: "add" as const,
					text: `PLO: ${plo}`,
				})),
			);
		} else if (before && !after) {
			lines.push(
				{ type: "del", text: `Statement: ${display(before.statement)}` },
				{ type: "del", text: `Bloom's level: ${display(before.bloomsLevel)}` },
				{ type: "del", text: `Target: ${targetOf(before.targetPct)}%` },
				...before.mappedPlos.map((plo) => ({
					type: "del" as const,
					text: `PLO: ${plo}`,
				})),
			);
		} else if (before && after) {
			if (normText(before.statement) !== normText(after.clo_statement)) {
				lines.push(
					{ type: "del", text: `Statement: ${display(before.statement)}` },
					{ type: "add", text: `Statement: ${display(after.clo_statement)}` },
				);
			}
			if (normText(before.bloomsLevel) !== normText(after.blooms_level)) {
				lines.push(
					{
						type: "del",
						text: `Bloom's level: ${display(before.bloomsLevel)}`,
					},
					{
						type: "add",
						text: `Bloom's level: ${display(after.blooms_level)}`,
					},
				);
			}
			if (targetOf(before.targetPct) !== targetOf(after.target_pct)) {
				lines.push(
					{ type: "del", text: `Target: ${targetOf(before.targetPct)}%` },
					{ type: "add", text: `Target: ${targetOf(after.target_pct)}%` },
				);
			}
			const beforePlos = new Set(before.mappedPlos.map(normCode));
			const afterPlos = new Set((after.mapped_plos ?? []).map(normCode));
			for (const plo of beforePlos) {
				if (!afterPlos.has(plo))
					lines.push({ type: "del", text: `PLO: ${plo}` });
			}
			for (const plo of afterPlos) {
				if (!beforePlos.has(plo))
					lines.push({ type: "add", text: `PLO: ${plo}` });
			}
		}

		if (lines.length === 0) {
			unchanged++;
			continue;
		}
		hunks.push({ cloCode: before?.cloCode ?? after?.clo_code ?? code, lines });
	}

	return { hunks, unchanged };
}
