import { describe, expect, it } from "bun:test";

import { portfolioLevel, scorePortfolioCriterion } from "@lib/forms/portfolio";

describe("portfolio scoring", () => {
	it("defaults to the manual's 10-point scale and averages available assessors", () => {
		expect(
			scorePortfolioCriterion({
				assessor1Score: 8,
				assessor2Score: 6,
				industryScore: null,
			}),
		).toEqual({
			maxScore: 10,
			consensusScore: 7,
			attainmentPct: 70,
			level: "Proficient",
		});
	});

	it("prefers an explicit consensus and keeps a custom stored scale", () => {
		expect(
			scorePortfolioCriterion({
				maxScore: 5,
				assessor1Score: 4,
				consensusScore: 4.5,
			}),
		).toEqual({
			maxScore: 5,
			consensusScore: 4.5,
			attainmentPct: 90,
			level: "Exceptional",
		});
	});

	it("keeps unscored criteria empty and rounds attainment to two decimals", () => {
		expect(scorePortfolioCriterion({})).toEqual({
			maxScore: 10,
			consensusScore: null,
			attainmentPct: null,
			level: null,
		});
		expect(
			scorePortfolioCriterion({
				assessor1Score: 7,
				assessor2Score: 8,
				industryScore: 8,
			}).attainmentPct,
		).toBe(76.67);
	});

	it.each([
		[85, "Exceptional"],
		[84.99, "Proficient"],
		[70, "Proficient"],
		[69.99, "Basic"],
		[60, "Basic"],
		[59.99, "Below Basic"],
	] as const)("maps %s%% to %s", (pct, level) => {
		expect(portfolioLevel(pct)).toBe(level);
		expect(portfolioLevel(null)).toBeNull();
	});
});
