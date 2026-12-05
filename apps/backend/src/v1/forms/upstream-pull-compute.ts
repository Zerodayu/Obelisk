import { MIN_ATTAINMENT_PCT, round2 } from "@lib/validators/attainment";

export type GenericRecord = Record<string, unknown>;

export function asRecord(val: unknown): GenericRecord {
	return val && typeof val === "object" && !Array.isArray(val)
		? (val as GenericRecord)
		: {};
}

export function asArray(val: unknown): GenericRecord[] {
	return Array.isArray(val) ? val.map(asRecord) : [];
}

export function asNum(val: unknown): number | null {
	if (typeof val === "number" && Number.isFinite(val)) return val;
	if (typeof val === "string") {
		const trimmed = val.trim();
		if (!trimmed || trimmed.toUpperCase() === "N/A") return null;
		const parsed = Number(trimmed);
		return Number.isFinite(parsed) ? parsed : null;
	}
	return null;
}

export function asStr(val: unknown): string {
	return typeof val === "string" ? val.trim() : "";
}

export interface AggregatedLikert {
	code: string;
	statement: string;
	rating5Count: number;
	rating4Count: number;
	rating3Count: number;
	rating2Count: number;
	rating1Count: number;
	totalResponses: number;
	percentAgree: number | null;
	percentDisagree: number | null;
	meanRating: number | null;
}

/**
 * Pool raw individual Likert responses (`rating: "5".."1"`) and/or pre-counted
 * rows (`rating5Count`..`rating1Count`) by code (e.g. `CLO1` or `PLO1`).
 */
export function aggregateLikertRows(
	rows: Array<{
		code: string;
		statement?: string;
		rating?: unknown;
		rating5?: unknown;
		rating4?: unknown;
		rating3?: unknown;
		rating2?: unknown;
		rating1?: unknown;
		ratingNa?: unknown;
		rating5Count?: unknown;
		rating4Count?: unknown;
		rating3Count?: unknown;
		rating2Count?: unknown;
		rating1Count?: unknown;
	}>,
): AggregatedLikert[] {
	const isChecked = (v: unknown): boolean =>
		v === true ||
		v === 1 ||
		(typeof v === "string" &&
			["true", "yes", "y", "1", "✓", "x"].includes(v.trim().toLowerCase()));

	const map = new Map<
		string,
		{
			code: string;
			statement: string;
			c5: number;
			c4: number;
			c3: number;
			c2: number;
			c1: number;
		}
	>();

	for (const row of rows) {
		const code = row.code.trim();
		if (!code) continue;
		const entry = map.get(code) ?? {
			code,
			statement: row.statement?.trim() ?? "",
			c5: 0,
			c4: 0,
			c3: 0,
			c2: 0,
			c1: 0,
		};
		if (!entry.statement && row.statement?.trim()) {
			entry.statement = row.statement.trim();
		}

		if (isChecked(row.ratingNa)) {
			map.set(code, entry);
			continue;
		}

		const c5 = asNum(row.rating5Count);
		const c4 = asNum(row.rating4Count);
		const c3 = asNum(row.rating3Count);
		const c2 = asNum(row.rating2Count);
		const c1 = asNum(row.rating1Count);
		if (
			c5 !== null ||
			c4 !== null ||
			c3 !== null ||
			c2 !== null ||
			c1 !== null
		) {
			entry.c5 += c5 ?? 0;
			entry.c4 += c4 ?? 0;
			entry.c3 += c3 ?? 0;
			entry.c2 += c2 ?? 0;
			entry.c1 += c1 ?? 0;
		} else if (
			isChecked(row.rating5) ||
			isChecked(row.rating4) ||
			isChecked(row.rating3) ||
			isChecked(row.rating2) ||
			isChecked(row.rating1)
		) {
			if (isChecked(row.rating5)) entry.c5 += 1;
			else if (isChecked(row.rating4)) entry.c4 += 1;
			else if (isChecked(row.rating3)) entry.c3 += 1;
			else if (isChecked(row.rating2)) entry.c2 += 1;
			else if (isChecked(row.rating1)) entry.c1 += 1;
		} else {
			const r = asNum(row.rating);
			if (r === 5) entry.c5 += 1;
			else if (r === 4) entry.c4 += 1;
			else if (r === 3) entry.c3 += 1;
			else if (r === 2) entry.c2 += 1;
			else if (r === 1) entry.c1 += 1;
		}

		map.set(code, entry);
	}

	return [...map.values()].map((e) => {
		const n = e.c5 + e.c4 + e.c3 + e.c2 + e.c1;
		const agree = e.c5 + e.c4;
		const disagree = e.c2 + e.c1;
		const weighted = e.c5 * 5 + e.c4 * 4 + e.c3 * 3 + e.c2 * 2 + e.c1 * 1;
		return {
			code: e.code,
			statement: e.statement,
			rating5Count: e.c5,
			rating4Count: e.c4,
			rating3Count: e.c3,
			rating2Count: e.c2,
			rating1Count: e.c1,
			totalResponses: n,
			percentAgree: n > 0 ? round2((agree / n) * 100) : null,
			percentDisagree: n > 0 ? round2((disagree / n) * 100) : null,
			meanRating: n > 0 ? round2(weighted / n) : null,
		};
	});
}

// --- F38: College PAC PEO Validation Summary (cross-program F37s) ------------

export interface PacRecordInput {
	programCode: string;
	programName: string;
	formData: GenericRecord;
}

export function consolidatePacPeoRecords(records: PacRecordInput[]) {
	const programSubmissions = records.map((rec) => {
		const sec1 = asRecord(rec.formData.section1);
		const sec2 = asRecord(rec.formData.section2);
		const quorum = sec2.quorumMet;
		const membersCount =
			asArray(sec2.attendanceRows).filter(
				(r) => asStr(r.attendance).toLowerCase() !== "absent",
			).length || asArray(asRecord(rec.formData.section4).individualRatings).length;

		return {
			program: rec.programCode,
			title: rec.programName,
			meetingDate: asStr(sec1.meetingDate) || null,
			membersRating: membersCount > 0 ? `${membersCount} member(s)` : "Recorded",
			quorumMet:
				typeof quorum === "boolean"
					? quorum
					: asStr(quorum).toLowerCase() === "yes" || membersCount > 0,
			receivedByDean: true,
			receivedByDeanDate: new Date().toISOString().slice(0, 10),
		};
	});

	type PeoProgramRow = {
		peoCode: string;
		statement: string;
		program: string;
		relevanceRating45Count: number;
		relevanceRatedCount: number;
		relevancePct: number | null;
		attainmentRating45Count: number;
		attainmentRatedCount: number;
		attainmentPct: number | null;
		recommendation: string;
		revisionRemarks: string;
	};

	const rawRows: PeoProgramRow[] = [];
	const peoPooled = new Map<
		string,
		{
			peoCode: string;
			statement: string;
			r45: number;
			rN: number;
			a45: number;
			aN: number;
			recs: Array<{ program: string; rec: string; remarks: string }>;
		}
	>();

	for (const rec of records) {
		const sec4 = asRecord(rec.formData.section4);
		const sec5 = asRecord(rec.formData.section5);
		const ratingSummary = asArray(sec4.ratingSummary);
		const peoValidation = asArray(sec5.peoValidation);
		const individualRatings = asArray(sec4.individualRatings);

		// Build a map of PEO code -> { statement, rec, remarks }
		const valByPeo = new Map<string, GenericRecord>();
		for (const row of peoValidation) {
			const code = asStr(row.peoCode);
			if (code) valByPeo.set(code, row);
		}

		// Collect all PEO codes referenced either in ratingSummary or peoValidation
		const codes = new Set<string>([
			...ratingSummary.map((r) => asStr(r.peoCode)).filter(Boolean),
			...peoValidation.map((r) => asStr(r.peoCode)).filter(Boolean),
		]);
		if (codes.size === 0 && individualRatings.length > 0) {
			for (let i = 1; i <= 5; i += 1) {
				const hasR = individualRatings.some(
					(r) => asNum(r[`peo${i}Relevance`]) !== null,
				);
				const hasA = individualRatings.some(
					(r) => asNum(r[`peo${i}Attainment`]) !== null,
				);
				if (hasR || hasA) codes.add(`PEO${i}`);
			}
		}

		for (const peoCode of codes) {
			const sumRow = ratingSummary.find((r) => asStr(r.peoCode) === peoCode);
			const valRow = valByPeo.get(peoCode);
			const numIdx = peoCode.replace(/[^0-9]/g, "");

			let r45 = asNum(sumRow?.relevanceRating45Count);
			let rN = asNum(sumRow?.relevanceRatedCount);
			let a45 = asNum(sumRow?.attainmentRating45Count);
			let aN = asNum(sumRow?.attainmentRatedCount);

			if ((rN === null || aN === null) && numIdx && individualRatings.length > 0) {
				const rVals = individualRatings
					.map((r) => asNum(r[`peo${numIdx}Relevance`]))
					.filter((v): v is number => v !== null);
				const aVals = individualRatings
					.map((r) => asNum(r[`peo${numIdx}Attainment`]))
					.filter((v): v is number => v !== null);
				rN = rVals.length;
				r45 = rVals.filter((v) => v >= 4).length;
				aN = aVals.length;
				a45 = aVals.filter((v) => v >= 4).length;
			}

			const r45Num = r45 ?? 0;
			const rNNum = rN ?? 0;
			const a45Num = a45 ?? 0;
			const aNNum = aN ?? 0;

			const relevancePct =
				asNum(sumRow?.relevancePct) ??
				(rNNum > 0 ? round2((r45Num / rNNum) * 100) : null);
			const attainmentPct =
				asNum(sumRow?.attainmentPct) ??
				(aNNum > 0 ? round2((a45Num / aNNum) * 100) : null);

			const statement = asStr(valRow?.statement);
			const recommendation = asStr(valRow?.recommendation);
			const revisionRemarks = asStr(valRow?.revisionRemarks ?? valRow?.remarks);

			rawRows.push({
				peoCode,
				statement,
				program: rec.programCode,
				relevanceRating45Count: r45Num,
				relevanceRatedCount: rNNum,
				relevancePct,
				attainmentRating45Count: a45Num,
				attainmentRatedCount: aNNum,
				attainmentPct,
				recommendation,
				revisionRemarks,
			});

			const pooled = peoPooled.get(peoCode) ?? {
				peoCode,
				statement,
				r45: 0,
				rN: 0,
				a45: 0,
				aN: 0,
				recs: [],
			};
			if (!pooled.statement && statement) pooled.statement = statement;
			pooled.r45 += r45Num;
			pooled.rN += rNNum;
			pooled.a45 += a45Num;
			pooled.aN += aNNum;
			pooled.recs.push({
				program: rec.programCode,
				rec: recommendation,
				remarks: revisionRemarks,
			});
			peoPooled.set(peoCode, pooled);
		}
	}

	const peoConsolidation: PeoProgramRow[] = [];
	const attainmentSummary: Array<GenericRecord> = [];
	const recommendationSummary: Array<GenericRecord> = [];
	let collegeRetainCount = 0;
	let collegeReviseCount = 0;
	let collegeReplaceCount = 0;

	const sortedPeoCodes = [...peoPooled.keys()].sort((a, b) =>
		a.localeCompare(b, undefined, { numeric: true }),
	);

	for (const peoCode of sortedPeoCodes) {
		const pooled = peoPooled.get(peoCode);
		if (!pooled) continue;
		const collegeR =
			pooled.rN > 0 ? round2((pooled.r45 / pooled.rN) * 100) : null;
		const collegeA =
			pooled.aN > 0 ? round2((pooled.a45 / pooled.aN) * 100) : null;

		for (const row of rawRows.filter((r) => r.peoCode === peoCode)) {
			peoConsolidation.push(row);
			attainmentSummary.push({
				peoCode,
				program: row.program,
				programRelevancePct: row.relevancePct,
				programAttainmentPct: row.attainmentPct,
				collegeRelevancePct: collegeR,
				collegeAttainmentPct: collegeA,
			});
		}

		// College decision heuristic based on program recommendations
		const lowerRecs = pooled.recs.map((r) => r.rec.toLowerCase());
		const hasReplace = lowerRecs.some(
			(r) => r.includes("replace") || r.includes("remove") || r === "x",
		);
		const hasRevise = lowerRecs.some(
			(r) => r.includes("revise") || r.includes("reword") || r === "rw",
		);
		let collegeDecision = "Retain";
		if (hasReplace) {
			collegeDecision = "Replace / Remove";
			collegeReplaceCount += 1;
		} else if (hasRevise) {
			collegeDecision = "Revise / Reword";
			collegeReviseCount += 1;
		} else if (pooled.recs.length > 0) {
			collegeRetainCount += 1;
		}

		peoConsolidation.push({
			peoCode,
			statement: pooled.statement,
			program: "COLLEGE (Pooled)",
			relevanceRating45Count: pooled.r45,
			relevanceRatedCount: pooled.rN,
			relevancePct: collegeR,
			attainmentRating45Count: pooled.a45,
			attainmentRatedCount: pooled.aN,
			attainmentPct: collegeA,
			recommendation: collegeDecision,
			revisionRemarks: "",
		});

		recommendationSummary.push({
			peoCode,
			programRecommendations: pooled.recs
				.map((r) => `${r.program}: ${r.rec || "Pending"}`)
				.join("; "),
			collegeDecision,
			proposedText: pooled.recs
				.map((r) => r.remarks)
				.filter(Boolean)
				.join("; "),
		});
	}

	return {
		programSubmissions,
		peoConsolidation,
		collegeRetainCount,
		collegeReviseCount,
		collegeReplaceCount,
		collegeReviewRequired: collegeReviseCount > 0 || collegeReplaceCount > 0,
		attainmentSummary,
		recommendationSummary,
	};
}

// --- F13: OJT Satisfactory Rate Summary (from F10s) -------------------------

export function consolidateOjtRecords(forms: GenericRecord[]) {
	const hostCompanies = new Set<string>();
	const studentRoster = forms.map((formData, idx) => {
		const header = asRecord(formData.header);
		const ratings = asArray(
			formData.competencyRatings ?? formData.competencies ?? formData.ploRows,
		)
			.map((r) => asNum(r.rating))
			.filter((n): n is number => n !== null);
		const lowestRating =
			ratings.length > 0 ? Math.min(...ratings) : null;
		const lowRatingCount = ratings.filter((n) => n <= 2).length;
		const satisfactoryOnAll =
			ratings.length > 0 ? lowRatingCount === 0 && (lowestRating ?? 0) >= 3 : true;
		const companyAgency = asStr(header.partnerInstitution);
		if (companyAgency) hostCompanies.add(companyAgency);

		return {
			number: idx + 1,
			studentName: asStr(header.internName) || `Intern ${idx + 1}`,
			studentId: asStr(header.studentId),
			companyAgency,
			lowestRating,
			lowRatingCount,
			satisfactoryOnAll,
		};
	});

	const totalStudents = studentRoster.length;
	const satisfactoryStudents = studentRoster.filter(
		(r) => r.satisfactoryOnAll,
	).length;
	const satisfactoryRatePct =
		totalStudents > 0
			? round2((satisfactoryStudents / totalStudents) * 100)
			: null;

	return {
		hostCompanyCount: hostCompanies.size,
		evaluationsReceivedCount: totalStudents,
		studentRoster,
		rosterTotal: { satisfactoryCount: satisfactoryStudents },
		cohortRate: {
			totalStudents,
			satisfactoryStudents,
			satisfactoryRatePct,
			benchmarkPct: MIN_ATTAINMENT_PCT,
			status:
				satisfactoryRatePct !== null
					? satisfactoryRatePct >= MIN_ATTAINMENT_PCT
						? "MET"
						: "NOT MET"
					: null,
		},
	};
}

// --- F22: Exit Interview Tabulation (from F21s) -----------------------------

export function consolidateExitInterviewRecords(
	forms: GenericRecord[],
	noGraduating?: number | null,
) {
	const planLabels: Array<[string, string]> = [
		["relatedEmployment", "Related employment"],
		["unrelatedEmployment", "Unrelated employment"],
		["licensureReview", "Licensure review"],
		["furtherStudies", "Further studies"],
		["business", "Business"],
		["undecided", "Undecided"],
		["other", "Other"],
	];
	const planCounts = new Map<string, number>();
	for (const [, label] of planLabels) planCounts.set(label, 0);

	const ojtSites = new Map<string, number>();
	const ploFlatRows: Array<{
		code: string;
		statement?: string;
		rating?: unknown;
	}> = [];

	for (const formData of forms) {
		const plans = asRecord(formData.plans);
		for (const [key, label] of planLabels) {
			if (plans[key] === true) {
				planCounts.set(label, (planCounts.get(label) ?? 0) + 1);
			}
		}
		const header = asRecord(formData.header);
		const site = asStr(header.ojtHost);
		if (site) ojtSites.set(site, (ojtSites.get(site) ?? 0) + 1);

		for (const row of asArray(formData.ploRows)) {
			const code = asStr(row.ploCode);
			if (!code) continue;
			ploFlatRows.push({
				code,
				statement: asStr(row.statement),
				rating: row.rating,
			});
		}
	}

	const nInterviewed = forms.length;
	const plans = [...planCounts.entries()].map(([plan, studentCount]) => ({
		plan,
		studentCount,
		percent:
			nInterviewed > 0 ? round2((studentCount / nInterviewed) * 100) : null,
	}));

	const ojtSiteRows = [...ojtSites.entries()].map(
		([companySite, studentCount]) => ({
			companySite,
			studentCount,
			percent:
				nInterviewed > 0 ? round2((studentCount / nInterviewed) * 100) : null,
		}),
	);

	const ploResults = aggregateLikertRows(ploFlatRows).map((r) => ({
		ploCode: r.code,
		rating5Count: r.rating5Count,
		rating4Count: r.rating4Count,
		rating3Count: r.rating3Count,
		rating2Count: r.rating2Count,
		rating1Count: r.rating1Count,
		totalResponses: r.totalResponses,
		percentAgree: r.percentAgree,
		meanRating: r.meanRating,
		targetMet: r.percentAgree !== null ? r.percentAgree >= 80 : null,
	}));

	return {
		noInterviewed: nInterviewed,
		participationRatePct:
			noGraduating && noGraduating > 0
				? round2((nInterviewed / noGraduating) * 100)
				: null,
		plans,
		ojtSites: ojtSiteRows,
		ploResults,
	};
}

// --- F32: Alumni Tracer Study (from F31s) -----------------------------------

export function aggregateAlumniSurveys(forms: GenericRecord[]) {
	const totalRespondents = forms.length;
	const batches = new Set<string>();

	let hadJobCount = 0;
	let within6MoCount = 0;
	let related6MoCount = 0;
	let licensedCount = 0;
	let licensureApplicableCount = 0;
	let promotedYes = 0;
	let promotedTotal = 0;
	let profDevYes = 0;
	let furtherStudyCount = 0;

	const ploRaw: Array<{
		code: string;
		statement?: string;
		rating?: unknown;
		rating5?: unknown;
		rating4?: unknown;
		rating3?: unknown;
		rating2?: unknown;
		rating1?: unknown;
		ratingNa?: unknown;
	}> = [];

	for (const formData of forms) {
		const header = asRecord(formData.header);
		const batch = asStr(header.yearGraduated);
		if (batch) batches.add(batch);

		const part1 = asRecord(formData.part1);
		const timeToFirst = asStr(part1.timeToFirstJob).toLowerCase();
		const firstRelated = asStr(part1.firstJobRelated).toLowerCase();
		const licensure = asStr(part1.licensure).toLowerCase();
		const promoted = asStr(part1.promoted).toLowerCase();
		const profDev = asStr(part1.professionalDevelopment).toLowerCase();
		const further = asStr(part1.furtherStudies).toLowerCase();

		if (
			timeToFirst &&
			!timeToFirst.includes("not yet") &&
			!timeToFirst.includes("not applicable")
		) {
			hadJobCount += 1;
			if (timeToFirst.includes("6 months") || timeToFirst.includes("≤6")) {
				within6MoCount += 1;
				if (firstRelated === "yes") related6MoCount += 1;
			}
		}

		if (licensure && !licensure.includes("not applicable")) {
			licensureApplicableCount += 1;
			if (licensure.includes("licensed")) licensedCount += 1;
		}

		if (promoted === "yes" || promoted === "no") {
			promotedTotal += 1;
			if (promoted === "yes") promotedYes += 1;
		}
		if (profDev === "yes") profDevYes += 1;
		if (further && further !== "none") furtherStudyCount += 1;

		const part2 = asRecord(formData.part2);
		for (const row of asArray(part2.ploRows ?? formData.ploRows)) {
			const code = asStr(row.ploCode);
			if (!code) continue;
			ploRaw.push({
				code,
				statement: asStr(row.statement ?? row.description),
				rating: row.rating,
				rating5: row.rating5,
				rating4: row.rating4,
				rating3: row.rating3,
				rating2: row.rating2,
				rating1: row.rating1,
				ratingNa: row.ratingNa,
			});
		}
	}

	const employmentIndicators = [
		{
			indicator: "Employed within 6 Months",
			respondents: hadJobCount,
			pct: hadJobCount > 0 ? round2((within6MoCount / hadJobCount) * 100) : null,
			benchmark: MIN_ATTAINMENT_PCT,
			aqauNotes: `${within6MoCount} of ${hadJobCount} employed within 6 months`,
		},
		{
			indicator: "Related Employment within 6 Months",
			respondents: totalRespondents,
			pct:
				totalRespondents > 0
					? round2((related6MoCount / totalRespondents) * 100)
					: null,
			benchmark: MIN_ATTAINMENT_PCT,
			aqauNotes: `${related6MoCount} of ${totalRespondents} in related first job ≤6 months`,
		},
		{
			indicator: "Licensure Passing Rate (Applicable)",
			respondents: licensureApplicableCount,
			pct:
				licensureApplicableCount > 0
					? round2((licensedCount / licensureApplicableCount) * 100)
					: null,
			benchmark: MIN_ATTAINMENT_PCT,
			aqauNotes: `${licensedCount} licensed`,
		},
		{
			indicator: "Professional Advancement / Promoted",
			respondents: promotedTotal,
			pct:
				promotedTotal > 0 ? round2((promotedYes / promotedTotal) * 100) : null,
			benchmark: MIN_ATTAINMENT_PCT,
			aqauNotes: `${promotedYes} promoted`,
		},
		{
			indicator: "Continuing Professional Development",
			respondents: totalRespondents,
			pct:
				totalRespondents > 0
					? round2((profDevYes / totalRespondents) * 100)
					: null,
			benchmark: MIN_ATTAINMENT_PCT,
			aqauNotes: `${profDevYes} joined PD activities`,
		},
		{
			indicator: "Pursued Further Studies",
			respondents: totalRespondents,
			pct:
				totalRespondents > 0
					? round2((furtherStudyCount / totalRespondents) * 100)
					: null,
			benchmark: MIN_ATTAINMENT_PCT,
			aqauNotes: `${furtherStudyCount} enrolled/completed graduate/certificate study`,
		},
	];

	const ploRows = aggregateLikertRows(ploRaw).map((r) => ({
		ploCode: r.code,
		description: r.statement,
		pctSufficient: r.percentAgree,
		pctInsufficient: r.percentDisagree,
		// NOTE: Periodic schema caps alumniAvgRating at <= 4; map 1..5 Likert mean proportionally to 4-pt or keep null if >4 unless converted cleanly
		alumniAvgRating:
			r.meanRating !== null ? round2((r.meanRating / 5) * 4) : null,
		cqiAction:
			r.percentAgree !== null && r.percentAgree < MIN_ATTAINMENT_PCT
				? "Review curriculum alignment & alumni feedback"
				: "Maintain",
	}));

	return {
		targetGradBatches: [...batches].sort().join(", "),
		totalRespondents,
		employmentIndicators,
		ploRows,
	};
}

// --- F35: Employer Satisfaction Survey (from F34s) --------------------------

export function aggregateEmployerSurveys(forms: GenericRecord[]) {
	const orgMap = new Map<
		string,
		{
			organizationName: string;
			industrySector: string;
			sector: string;
			graduatesEmployed: number;
			lengthOfSupervision: string;
			yearsSinceGraduation: string;
		}
	>();

	const ploRaw: Array<{
		code: string;
		statement?: string;
		rating?: unknown;
		rating5?: unknown;
		rating4?: unknown;
		rating3?: unknown;
		rating2?: unknown;
		rating1?: unknown;
		ratingNa?: unknown;
	}> = [];

	for (const formData of forms) {
		const part1 = asRecord(formData.part1);
		const org = asStr(part1.organizationName ?? part1.companyName);
		if (org) {
			const existing = orgMap.get(org) ?? {
				organizationName: org,
				industrySector: asStr(part1.industrySector ?? part1.industry),
				sector: asStr(part1.sector),
				graduatesEmployed: 0,
				lengthOfSupervision: asStr(part1.lengthOfSupervision),
				yearsSinceGraduation: asStr(part1.yearsSinceGraduation),
			};
			existing.graduatesEmployed +=
				asNum(part1.graduatesEmployed ?? part1.graduatesSupervised) ?? 1;
			orgMap.set(org, existing);
		}

		const part2 = asRecord(formData.part2);
		for (const row of asArray(part2.ploRows ?? formData.ploRows)) {
			const code = asStr(row.ploCode);
			if (!code) continue;
			ploRaw.push({
				code,
				statement: asStr(row.statement ?? row.competency),
				rating: row.rating,
				rating5: row.rating5,
				rating4: row.rating4,
				rating3: row.rating3,
				rating2: row.rating2,
				rating1: row.rating1,
				ratingNa: row.ratingNa,
			});
		}
	}

	const employerProfiles = [...orgMap.values()];
	const ploRows = aggregateLikertRows(ploRaw).map((r) => {
		const met =
			r.percentAgree !== null
				? r.percentAgree >= MIN_ATTAINMENT_PCT
					? "MET"
					: "NOT MET"
				: undefined;
		return {
			ploCode: r.code,
			competency: r.statement,
			avgRating:
				r.meanRating !== null ? round2((r.meanRating / 5) * 4) : undefined,
			pctSatisfactory: r.percentAgree ?? undefined,
			benchmarkStatus: met,
			programFlag: met === "NOT MET" ? "Needs CQI Action" : "OK",
		};
	});

	return {
		totalResponses: forms.length,
		employerOrgsSurveyed: employerProfiles.length,
		minimumTenMet: forms.length >= 10,
		employerProfiles,
		ploRows,
	};
}
