export interface CurriculumMapPloRowInput {
	code: string;
	statement: string;
	evidenceSources?: string[] | string | null;
	dStageCourse?: string | null;
	validationStatus?: string | null;
}

export interface CurriculumMapCellInput {
	ploCode: string;
	stage?: string | null;
	cloCodes?: string | string[] | null;
}

export interface CurriculumMapCourseRowInput {
	yearLevel: number;
	courseCode: string;
	courseTitle: string;
	cells?: CurriculumMapCellInput[] | null;
}

export interface CurriculumMapPayloadLike {
	header?: Record<string, unknown>;
	directoryRows?: CurriculumMapPloRowInput[] | null;
	courseRows?: CurriculumMapCourseRowInput[] | null;
}

const VALID_VALIDATION_STATUSES = new Set([
	"confirmed",
	"pending_review",
	"needs_update",
]);

const VALID_IPD_STAGES = new Set(["i", "p", "d"]);

function normalizeValidationStatus(
	raw: string | null | undefined,
): string | undefined {
	if (!raw) return undefined;
	const normalized = raw.trim().toLowerCase().replace(/\s+/g, "_");
	return VALID_VALIDATION_STATUSES.has(normalized) ? normalized : undefined;
}

function normalizeIpdStage(raw: string | null | undefined): string | undefined {
	if (!raw) return undefined;
	const normalized = raw.trim().toLowerCase();
	return VALID_IPD_STAGES.has(normalized) ? normalized : undefined;
}

function normalizeEvidenceSources(
	raw: string[] | string | null | undefined,
): string[] {
	const items = Array.isArray(raw)
		? raw
		: typeof raw === "string"
			? raw.split(",")
			: [];
	return items.map((s) => String(s).trim().toLowerCase()).filter(Boolean);
}

function normalizeCloCodes(
	raw: string | string[] | null | undefined,
): string | undefined {
	if (Array.isArray(raw)) {
		const joined = raw
			.map((c) => String(c).trim())
			.filter(Boolean)
			.join(", ");
		return joined || undefined;
	}
	if (typeof raw === "string") {
		const trimmed = raw.trim();
		return trimmed || undefined;
	}
	return undefined;
}

/**
 * Normalize editable F01 Curriculum Map state into the exact payload shape
 * expected by `PUT /plan/curriculum-map/:id`, omitting blank/unset union
 * values (such as `stage: ""` or `validationStatus: ""`) and ghost cells.
 */
export function normalizeCurriculumMapSaveBody(
	payload: CurriculumMapPayloadLike,
) {
	return {
		header: payload.header,
		plos: (payload.directoryRows ?? []).map((p) => ({
			ploCode: p.code.trim(),
			statement: p.statement,
			evidenceSources: normalizeEvidenceSources(p.evidenceSources),
			dStageCourse: p.dStageCourse?.trim() || undefined,
			validationStatus: normalizeValidationStatus(p.validationStatus),
		})),
		courses: (payload.courseRows ?? []).map((c) => ({
			yearLevel: c.yearLevel,
			courseCode: c.courseCode,
			courseTitle: c.courseTitle,
			cells: (c.cells ?? [])
				.map((cell) => {
					const ploCode = String(cell.ploCode ?? "").trim();
					const stage = normalizeIpdStage(cell.stage);
					const cloCodes = normalizeCloCodes(cell.cloCodes);
					return { ploCode, stage, cloCodes };
				})
				.filter((cell) => cell.ploCode.length > 0),
		})),
	};
}
