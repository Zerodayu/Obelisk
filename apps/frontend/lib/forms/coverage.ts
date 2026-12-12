/**
 * Live coverage derivations for manual forms whose checks come from their own
 * editable rows. These are simple counts/booleans over form data, not
 * institutional computations — backend-owned values (F03's D-level coverage,
 * attainment, statuses) are deliberately not touched here.
 */

const ELEMENTS = [
	"p",
	"v",
	"m",
	"g",
	"cv",
	"ga1",
	"ga2",
	"ga3",
	"ga4",
	"ga5",
	"ga6",
];
const GA_KEYS = ELEMENTS.slice(5);
const PEO_KEYS = ["peo1", "peo2", "peo3", "peo4"];

function rows(value: unknown): Record<string, unknown>[] {
	return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

function checked(row: Record<string, unknown>, key: string): boolean {
	return row[key] === true || row[key] === "true" || row[key] === "✓";
}

function f01(data: Record<string, unknown>): Record<string, unknown> {
	const department = rows(data.departmentAlignmentRows);
	const peo = rows(data.peoAlignmentRows);
	const plo = rows(data.ploAlignmentRows);
	return {
		departmentCoverageCheck: Object.fromEntries(
			ELEMENTS.map((key) => [key, department.some((row) => checked(row, key))]),
		),
		peoCoverageCheck: Object.fromEntries(
			ELEMENTS.map((key) => [key, peo.some((row) => checked(row, key))]),
		),
		ploCoverageCheck: Object.fromEntries(
			GA_KEYS.map((key) => [
				key,
				plo.filter((row) => checked(row, key)).length,
			]),
		),
	};
}

function f02(data: Record<string, unknown>): Record<string, unknown> {
	const ploPeoRows = rows(data.ploPeoRows);
	return {
		coverageCheck: Object.fromEntries(
			PEO_KEYS.map((key) => [
				key,
				ploPeoRows.filter((row) => ["H", "M"].includes(String(row[key])))
					.length,
			]),
		),
		ploPeoRows: ploPeoRows.map((row) => ({
			...row,
			noOfPeosSupported: PEO_KEYS.filter((key) => Boolean(row[key])).length,
		})),
	};
}

function f06(
	data: Record<string, unknown>,
	curriculum: Record<string, unknown>,
): Record<string, unknown> {
	const courses = rows(curriculum.courseRows);
	const byCourse = new Map<string, { clos: Set<string>; plos: Set<string> }>();
	for (const course of courses) {
		const code = String(course.courseCode ?? course.courseTitle ?? "");
		if (!code) continue;
		const entry = byCourse.get(code) ?? { clos: new Set(), plos: new Set() };
		for (const cell of rows(course.cells)) {
			if (cell.ploCode) entry.plos.add(String(cell.ploCode));
			for (const clo of String(cell.cloCodes ?? "")
				.split(/[,\s]+/)
				.filter(Boolean))
				entry.clos.add(clo);
		}
		byCourse.set(code, entry);
	}
	return {
		testBankRows: rows(data.testBankRows).map((row) => {
			const entry = byCourse.get(String(row.courseCode ?? ""));
			return {
				...row,
				closCovered: entry?.clos.size ?? 0,
				plosCovered: entry?.plos.size ?? 0,
			};
		}),
	};
}

// NOTE: supporting forms store enum codes; filed/PDF views print these labels.
const PEER_CRITERIA_LABELS: Record<string, Record<string, string>> = {
	obeSyllabusAlignment: {
		fully_aligned: "Fully Aligned",
		partially_aligned: "Partially Aligned",
		not_aligned: "Not Aligned",
	},
	bloomsLevel: {
		appropriate: "Appropriate",
		below: "Below Expected",
		above: "Above Expected",
	},
	cloAssessmentMapping: {
		clearly_evident: "Clearly Evident",
		partially_evident: "Partially Evident",
		not_evident: "Not Evident",
	},
	rubricUse: {
		used_aligned: "Used & Aligned",
		used_not_aligned: "Used, Not Aligned",
		no_rubric: "No Rubric Used",
	},
	formativeFeedback: {
		specific_clo_ref: "Specific & CLO-Referenced",
		general_only: "General Only",
		not_observed: "Not Observed",
	},
	activeExperientialLearning: {
		yes: "Yes",
		partially: "Partially",
		no: "No",
	},
	studentEngagement: { high: "High", moderate: "Moderate", low: "Low" },
};

const PHASE_LABELS: Record<string, string> = {
	plan: "Plan",
	do: "Do",
	check: "Check",
	act: "Act",
};
const BUDGET_SOURCE_LABELS: Record<string, string> = {
	aqau: "AQAU",
	dean: "Dean",
	vpaa: "VPAA",
};
const ACQUISITION_LABELS: Record<string, string> = {
	acquired: "Acquired",
	pending: "Pending",
	not_acquired: "Not Acquired",
	na: "N/A",
};
const IMPLEMENTATION_LABELS: Record<string, string> = {
	fully: "Fully",
	partially: "Partially",
	not_yet: "Not Yet",
};

function mapRowField(
	list: Record<string, unknown>[],
	field: string,
	labels: Record<string, string>,
): Record<string, unknown>[] {
	return list.map((row) => ({
		...row,
		[field]: labels[String(row[field])] ?? row[field],
	}));
}

function peerObservation(
	data: Record<string, unknown>,
): Record<string, unknown> {
	const criteria = (data.criteria ?? {}) as Record<string, unknown>;
	const mapped = Object.fromEntries(
		Object.entries(criteria).map(([key, value]) => [
			key,
			PEER_CRITERIA_LABELS[key]?.[String(value)] ?? value,
		]),
	);
	return { ...data, criteria: mapped };
}

function assessmentBudget(
	data: Record<string, unknown>,
): Record<string, unknown> {
	const phased = mapRowField(rows(data.lineItems), "phase", PHASE_LABELS);
	return {
		...data,
		lineItems: mapRowField(phased, "source", BUDGET_SOURCE_LABELS),
	};
}

function resourceMonitoring(
	data: Record<string, unknown>,
): Record<string, unknown> {
	const phased = mapRowField(rows(data.resourceItems), "phase", PHASE_LABELS);
	return {
		...data,
		resourceItems: mapRowField(phased, "acquisitionStatus", ACQUISITION_LABELS),
		cqiImplementRows: mapRowField(
			rows(data.cqiImplementRows),
			"implementationStatus",
			IMPLEMENTATION_LABELS,
		),
	};
}

/** Apply the live derived fields for a form code to a copy of its data. */
export function applyDerivedFields(
	code: string,
	data: unknown,
	curriculum: Record<string, unknown> = {},
): unknown {
	if (!data || typeof data !== "object" || Array.isArray(data)) return data;
	const source = data as Record<string, unknown>;
	switch (code) {
		case "program_outcomes_matrix":
			return { ...source, ...f01(source) };
		case "plo_peo_matrix":
			return { ...source, ...f02(source) };
		case "rubric_test_bank_registry":
			return { ...source, ...f06(source, curriculum) };
		case "peer_observation":
			return peerObservation(source);
		case "assessment_budget":
			return assessmentBudget(source);
		case "resource_monitoring":
			return resourceMonitoring(source);
		default:
			return source;
	}
}
