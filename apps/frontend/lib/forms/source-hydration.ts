/**
 * Snapshot hydration for fields marked `↪ Fxx` in the manual layouts.
 *
 * The layout `source` string is display metadata; this module turns it into a
 * one-time seed written to `formData.__source` when a draft is first read.
 * Derived fields stay read-only — the canonical source form remains the only
 * place to edit them.
 */

import type { FormLayout } from "./layouts/types";

/** Stable codes in F01–F41 order (mirrors backend/lib/forms/manual-catalog.ts). */
const SOURCE_CODES = [
	"program_outcomes_matrix",
	"plo_peo_matrix",
	"curriculum_map",
	"portfolio_roadmap",
	"assessment_calendar",
	"rubric_test_bank_registry",
	"cqi_implementation_monitoring",
	"clo_raw_data",
	"curriculum_evaluation_summary",
	"ojt_supervisor_evaluation",
	"portfolio_assessment_record",
	"capstone_panel_evaluation",
	"ojt_satisfactory_summary",
	"mid_cycle_attainment",
	"clo_achievement_survey",
	"clo_perception_survey",
	"multi_section_clo_consolidation",
	"clo_attainment_summary",
	"student_exit_questionnaire",
	"student_exit_survey",
	"student_exit_interview",
	"exit_interview_tabulation",
	"course_assessment_report",
	"student_plo_profile",
	"plo_attainment_summary",
	"cohort_tracking",
	"plo_gap_analysis",
	"cqi_action_plan",
	"annual_program_report",
	"closing_the_loop",
	"alumni_attainment_survey",
	"alumni_tracer",
	"industry_partner_survey",
	"employer_validation_survey",
	"employer_satisfaction_survey",
	"peo_attainment_report",
	"pac_validation_record",
	"college_pac_peo_summary",
	"systemic_gap_report",
	"capa_plan",
	"institutional_review",
] as const;

/** Resolve the stable code behind a `↪ Fnn` / `Σ Fnn` layout annotation. */
export function sourceFormCodes(source?: string): string[] {
	const codes: string[] = [];
	for (const match of (source ?? "").matchAll(/(?:↪|Σ)\s*F(\d+)/g)) {
		const code = SOURCE_CODES[Number(match[1]) - 1];
		if (code && !codes.includes(code)) codes.push(code);
	}
	return codes;
}

/** Resolve the first stable code behind a `↪ Fnn` / `Σ Fnn` annotation. */
export function sourceFormCode(source?: string): string | null {
	return sourceFormCodes(source)[0] ?? null;
}

function tokens(path: string): string[] {
	return path
		.replace(/\[(\d+)\]/g, ".$1")
		.split(".")
		.filter((part) => part.length > 0);
}

export function getPath(source: unknown, path: string): unknown {
	let current: unknown = source;
	for (const token of tokens(path)) {
		if (current == null || typeof current !== "object") return undefined;
		current = (current as Record<string, unknown>)[token];
	}
	return current;
}

/** Set a dotted path, creating objects/arrays on the way — used for seeds only. */
export function setPath(
	target: Record<string, unknown>,
	path: string,
	value: unknown,
) {
	const parts = tokens(path);
	if (parts.length === 0) return;
	let current: Record<string, unknown> = target;
	for (const [index, part] of parts.entries()) {
		const last = index === parts.length - 1;
		if (last) {
			if (value !== undefined && value !== null && value !== "")
				current[part] = value;
			continue;
		}
		const next = current[part];
		if (next == null || typeof next !== "object") {
			current[part] = /^\d+$/.test(parts[index + 1] ?? "") ? [] : {};
		}
		current = current[part] as Record<string, unknown>;
	}
}

export interface SourceValues {
	programName?: string;
	programCode?: string;
	schoolYear?: string;
	semester?: string;
	programChair?: string;
	departmentChair?: string;
	department?: string;
	college?: string;
	dean?: string;
	aqau?: string;
	vpaa?: string;
	facultyName?: string;
	section?: string;
	preparedBy?: string;
	preparedDate?: string;
	plos?: Array<{ code?: string; description?: string }>;
	clos?: Array<{ code?: string; description?: string }>;
	counts?: Record<string, number>;
}

function canonicalValue(key: string, values: SourceValues): unknown {
	const name = key.toLowerCase();
	const leaf = name.split(".").at(-1) ?? "";
	if (name.endsWith(".program") || name.includes("programtitle"))
		return values.programName;
	if (leaf === "name" && name.includes("program")) return values.programName;
	if (leaf === "code" && name.includes("program")) return values.programCode;
	if (name.includes("academicyear") || name.includes("schoolyear"))
		return values.schoolYear;
	if (name.includes("semester")) return values.semester;
	if (name.includes("programchair")) return values.programChair;
	if (name.includes("departmentchair")) return values.departmentChair;
	if (name.includes("department") || name.includes("college"))
		return values.department ?? values.college;
	if (name.includes("dean")) return values.dean;
	if (name.includes("facultyname") || name.includes("facultyincharge"))
		return values.facultyName;
	if (name.includes("section")) return values.section;
	if (name.includes("preparedby")) return values.preparedBy;
	if (name.includes("dateprepared") || name.includes("datefiled"))
		return values.preparedDate;
	if (name.includes("count") && values.counts) {
		const match = Object.entries(values.counts).find(([keyName]) =>
			name.includes(keyName),
		);
		if (match) return match[1];
	}
	return undefined;
}

function listValue(
	key: string,
	source: string | undefined,
	values: SourceValues,
): unknown[] | undefined {
	const name = `${key} ${source ?? ""}`.toLowerCase();
	if (name.includes("clo")) return values.clos;
	if (name.includes("plo")) return values.plos;
	// NOTE: a plain directory table holds PLOs unless the source says otherwise.
	return values.plos?.length ? values.plos : values.clos;
}

function copyReference(
	seed: Record<string, unknown>,
	path: string,
	sourceCodes: string[],
	values: SourceValues,
	sourcePayloads: Record<string, unknown>,
) {
	const canonical = canonicalValue(path, values);
	let copied: unknown;
	for (const code of sourceCodes) {
		const found = getPath(sourcePayloads[code], path);
		if (found !== undefined && found !== null && found !== "") {
			copied = found;
			break;
		}
	}
	setPath(seed, path, canonical ?? copied);
}

/** Resolve the name for a signature slot from its printed role label. */
export function signatureNameFor(
	role: string,
	values: SourceValues,
): string | undefined {
	const label = role.toLowerCase();
	// NOTE: only offices with a name source are filled; PAC/panel/industry and
	// President slots stay blank instead of borrowing the preparer's name.
	if (label.includes("aqau")) return values.aqau;
	if (label.includes("vpaa")) return values.vpaa;
	if (label.includes("department chair")) return values.departmentChair;
	if (label.includes("program chair") || label.includes("progchair"))
		return values.programChair;
	if (label.includes("dean")) return values.dean;
	if (
		label.includes("prepared") ||
		label.includes("submitted") ||
		label.includes("tabulated") ||
		label.includes("tallied") ||
		label.includes("consolidated") ||
		label.includes("recorded") ||
		label.includes("accomplished")
	)
		return values.preparedBy;
	return undefined;
}

/** Signature name paths only — the refreshable subset of a seed. */
export function signatureNamePaths(layout: FormLayout): string[] {
	return layout.sections.flatMap((section) =>
		(section.signatures ?? [])
			.filter((signature) => signature.nameKey)
			.map((signature) => signature.nameKey as string),
	);
}

/** Name-only seed, refreshed on load without touching dates or designations. */
export function buildSignatureNames(
	layout: FormLayout,
	values: SourceValues,
): Record<string, unknown> {
	const seed: Record<string, unknown> = {};
	for (const section of layout.sections) {
		for (const signature of section.signatures ?? []) {
			if (!signature.nameKey) continue;
			setPath(
				seed,
				signature.nameKey,
				signatureNameFor(signature.role, values),
			);
		}
	}
	return seed;
}

/** Paths written by signature seeding, so a re-seed can replace only those. */
export function signatureSeedPaths(
	layout: FormLayout,
	values: SourceValues,
): string[] {
	const paths: string[] = [];
	for (const section of layout.sections) {
		for (const signature of section.signatures ?? []) {
			const name = signatureNameFor(signature.role, values);
			if (signature.nameKey && name) paths.push(signature.nameKey);
			if (signature.designationKey) paths.push(signature.designationKey);
			if (signature.dateKey && values.preparedDate)
				paths.push(signature.dateKey);
		}
	}
	return paths;
}

/** Remove a dotted path from a seed/manual map — used before re-seeding names. */
export function deletePath(target: Record<string, unknown>, path: string) {
	const parts = tokens(path);
	if (parts.length === 0) return;
	let current: Record<string, unknown> = target;
	for (const part of parts.slice(0, -1)) {
		const next = current[part];
		if (next == null || typeof next !== "object") return;
		current = next as Record<string, unknown>;
	}
	delete current[parts.at(-1) ?? path];
}

/** Build the snapshot seed for one layout from canonical values + source payloads. */
export function buildSourceSeed(
	layout: FormLayout,
	values: SourceValues,
	sourcePayloads: Record<string, unknown>,
): Record<string, unknown> {
	const seed: Record<string, unknown> = {};

	for (const section of layout.sections) {
		for (const field of section.fields ?? []) {
			if (!field.source) continue;
			copyReference(
				seed,
				field.key,
				sourceFormCodes(field.source),
				values,
				sourcePayloads,
			);
		}
		for (const table of section.tables ?? []) {
			if (!table.path) continue;
			// NOTE: coverage/check tables are records, not arrays — copy the whole map.
			const tableSource = table.columns.find((column) => column.source)?.source;
			for (const code of sourceFormCodes(tableSource)) {
				const found = getPath(sourcePayloads[code], table.path);
				if (found && typeof found === "object" && !Array.isArray(found)) {
					setPath(seed, table.path, found);
					break;
				}
			}
			for (const column of table.columns) {
				if (!column.source) continue;
				const sourceCodes = sourceFormCodes(column.source);
				const rows = listValue(table.path, column.source, values);
				let sourceRows: unknown;
				for (const code of sourceCodes) {
					const found = getPath(sourcePayloads[code], table.path);
					if (found !== undefined && found !== null) {
						sourceRows = found;
						break;
					}
				}
				const count = Math.max(
					rows?.length ?? 0,
					Array.isArray(sourceRows) ? sourceRows.length : 0,
				);
				for (let index = 0; index < count; index += 1) {
					const row = rows?.[index] as Record<string, unknown> | undefined;
					const fromSource = Array.isArray(sourceRows)
						? (sourceRows[index] as Record<string, unknown> | undefined)
						: undefined;
					const alias =
						column.key === "statement"
							? "description"
							: column.key.toLowerCase();
					const value =
						row?.[column.key] ??
						row?.[alias] ??
						fromSource?.[column.key] ??
						fromSource?.[alias] ??
						canonicalValue(column.key, values);
					setPath(seed, `${table.path}[${index}].${column.key}`, value);
				}
			}
		}
		for (const block of section.blocks ?? []) {
			if (block.type === "fields") {
				for (const field of block.fields) {
					if (!field.source) continue;
					copyReference(
						seed,
						field.key,
						sourceFormCodes(field.source),
						values,
						sourcePayloads,
					);
				}
			} else if (block.type === "table" && block.table.path) {
				const table = block.table;
				if (!table.path) continue;
				const tableSource = table.columns.find(
					(column) => column.source,
				)?.source;
				for (const code of sourceFormCodes(tableSource)) {
					const found = getPath(sourcePayloads[code], table.path);
					if (found && typeof found === "object" && !Array.isArray(found)) {
						setPath(seed, table.path, found);
						break;
					}
				}
				for (const column of table.columns) {
					if (!column.source) continue;
					const sourceCodes = sourceFormCodes(column.source);
					const rows = listValue(table.path, column.source, values);
					let sourceRows: unknown;
					for (const code of sourceCodes) {
						const found = getPath(sourcePayloads[code], table.path);
						if (found !== undefined && found !== null) {
							sourceRows = found;
							break;
						}
					}
					const count = Math.max(
						rows?.length ?? 0,
						Array.isArray(sourceRows) ? sourceRows.length : 0,
					);
					for (let index = 0; index < count; index += 1) {
						const row = rows?.[index] as Record<string, unknown> | undefined;
						const fromSource = Array.isArray(sourceRows)
							? (sourceRows[index] as Record<string, unknown> | undefined)
							: undefined;
						const alias =
							column.key === "statement"
								? "description"
								: column.key.toLowerCase();
						const value =
							row?.[column.key] ??
							row?.[alias] ??
							fromSource?.[column.key] ??
							fromSource?.[alias] ??
							canonicalValue(column.key, values);
						setPath(seed, `${table.path}[${index}].${column.key}`, value);
					}
				}
			}
		}
	}

	// NOTE: names use the shared helper so load-time refreshes use the same rules.
	const names = buildSignatureNames(layout, values);
	for (const path of signatureNamePaths(layout)) {
		setPath(seed, path, getPath(names, path));
	}
	for (const section of layout.sections) {
		for (const signature of section.signatures ?? []) {
			setPath(seed, signature.designationKey ?? "", signature.role);
			setPath(seed, signature.dateKey ?? "", values.preparedDate);
		}
	}

	return seed;
}
