export interface ProgramReviewSortRow {
	programCode?: string;
	overallPloAttainmentPct?: number;
	ctlSubmitted?: boolean;
	aparComplete?: boolean;
	systemicGapReported?: boolean;
}

export function reviewNeedsAttention(row: ProgramReviewSortRow): boolean {
	return (
		!row.ctlSubmitted ||
		!row.aparComplete ||
		Boolean(row.systemicGapReported) ||
		(typeof row.overallPloAttainmentPct === "number" &&
			row.overallPloAttainmentPct < 70)
	);
}

export function compareProgramReviews(
	a: ProgramReviewSortRow,
	b: ProgramReviewSortRow,
): number {
	const aFlag = reviewNeedsAttention(a) ? 0 : 1;
	const bFlag = reviewNeedsAttention(b) ? 0 : 1;
	if (aFlag !== bFlag) return aFlag - bFlag;
	// NOTE: persisted rows may omit programCode despite the TypeScript contract.
	return (a.programCode ?? "").localeCompare(b.programCode ?? "");
}
