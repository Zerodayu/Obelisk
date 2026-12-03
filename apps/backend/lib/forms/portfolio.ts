type PortfolioCriterionScores = {
	maxScore?: number | null;
	assessor1Score?: number | null;
	assessor2Score?: number | null;
	industryScore?: number | null;
	consensusScore?: number | null;
};

export function portfolioLevel(attainmentPct: number | null) {
	if (attainmentPct === null) return null;
	if (attainmentPct >= 85) return "Exceptional";
	if (attainmentPct >= 70) return "Proficient";
	if (attainmentPct >= 60) return "Basic";
	return "Below Basic";
}

export function scorePortfolioCriterion(row: PortfolioCriterionScores) {
	const maxScore = row.maxScore ?? 10;
	const assessorScores = [
		row.assessor1Score,
		row.assessor2Score,
		row.industryScore,
	].filter((score): score is number => score !== null && score !== undefined);
	const consensusScore =
		row.consensusScore ??
		(assessorScores.length
			? assessorScores.reduce((total, score) => total + score, 0) /
				assessorScores.length
			: null);
	const attainmentPct =
		consensusScore === null
			? null
			: Number(((consensusScore / maxScore) * 100).toFixed(2));

	return {
		maxScore,
		consensusScore,
		attainmentPct,
		level: portfolioLevel(attainmentPct),
	};
}
