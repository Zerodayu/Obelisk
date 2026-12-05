import type { PloMiniRow } from "@/components/pdf/program-attainment-mini-report";
import type { PloRecord } from "@/server/actions/plan";

function ploSortOrder(code: string): number {
	const match = /(\d+)/.exec(code);
	return match ? Number.parseInt(match[1], 10) : Number.MAX_SAFE_INTEGER;
}

/**
 * Merges unassessed program PLOs (from `/plan/plos`) into the assessed PLO
 * summary rows and sorts naturally (`PLO1`..`PLO13`) so PDFs never omit
 * unmapped outcomes or render blank cells.
 */
export function mergeUnassessedPlos(
	assessed: PloMiniRow[],
	catalog: PloRecord[],
): PloMiniRow[] {
	const byCode = new Map<string, PloMiniRow>();
	for (const row of assessed) {
		byCode.set(row.ploCode.trim().toUpperCase(), row);
	}

	for (const plo of catalog) {
		const key = plo.code.trim().toUpperCase();
		if (byCode.has(key)) continue;
		byCode.set(key, {
			ploCode: plo.code,
			ploDescription: plo.description,
			targetAttainmentPct: plo.targetAttainmentPct ?? 70,
			attainedPct: null,
			achieved: false,
			completenessPct: 0,
			rule3Met: false,
			studentsBelowTargetCount: 0,
			mappedClos: [],
		});
	}

	return [...byCode.values()].sort((a, b) => {
		const diff = ploSortOrder(a.ploCode) - ploSortOrder(b.ploCode);
		return diff !== 0 ? diff : a.ploCode.localeCompare(b.ploCode);
	});
}
