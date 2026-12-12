import type { Column, Field, FormLayout, TableSpec } from "@/lib/forms/layouts";

export type FormValidationSummaryItem = {
	section: string;
	path: string;
	label: string;
	message: string;
};

export type FormValidationResult = {
	errors: Record<string, string>;
	summary: FormValidationSummaryItem[];
};

const NUMERIC_FORMATS = new Set(["integer", "decimal", "percent"]);

function isBlank(value: unknown): boolean {
	return (
		value === undefined ||
		value === null ||
		(typeof value === "string" && value.trim() === "") ||
		// NOTE: an emptied multi-value input submits [] and must count as blank.
		(Array.isArray(value) && value.length === 0)
	);
}

// NOTE: array-valued option columns (e.g. CAR assessmentTypes) validate per token, not joined.
function hasInvalidOption(value: unknown, options: string[]): boolean {
	return (Array.isArray(value) ? value : [value])
		.filter((item) => !isBlank(item))
		.some((item) => !options.includes(String(item).trim()));
}

function getByPath(data: unknown, path: string): unknown {
	if (!path) return data;
	let current: unknown = data;
	for (const part of path.split(".")) {
		if (current === null || typeof current !== "object") return undefined;
		current = Array.isArray(current)
			? /^\d+$/.test(part)
				? current[Number(part)]
				: undefined
			: (current as Record<string, unknown>)[part];
	}
	return current;
}

function validateNumeric(
	value: unknown,
	format: string | undefined,
): string | null {
	if (!format || !NUMERIC_FORMATS.has(format) || isBlank(value)) return null;
	const num = typeof value === "number" ? value : Number(String(value).trim());
	if (!Number.isFinite(num)) return "Enter a valid number";
	if (num < 0) return "Must be 0 or greater";
	if (format === "integer" && !Number.isInteger(num)) {
		return "Must be a whole number";
	}
	if (format === "percent" && num > 100) {
		return "Percentage cannot exceed 100";
	}
	return null;
}

function rowHasUserContent(
	row: Record<string, unknown>,
	columns: Column[],
): boolean {
	// NOTE: read-only carried values also mark a row active — otherwise a row
	// whose only editable cell is blank (e.g. CAR Part 4 intervention) never
	// flags its required columns.
	return columns.some((col) => {
		const val = row[col.key];
		if (Array.isArray(val)) return val.length > 0;
		return !isBlank(val);
	});
}

export function isRequiredSelectionColumn(col: Column): boolean {
	if (!col.options?.length || col.readOnly) return false;
	const k = `${col.key} ${col.label}`.toLowerCase();
	return (
		k.includes("recommend") ||
		k.includes("decision") ||
		k.includes("action") ||
		k.includes("status") ||
		k.includes("outcome")
	);
}

function addError(
	errors: Record<string, string>,
	summary: FormValidationSummaryItem[],
	section: string,
	path: string,
	label: string,
	message: string,
) {
	if (!errors[path]) {
		errors[path] = message;
		summary.push({ section, path, label, message });
	}
}

function validateFieldList(
	sectionTitle: string,
	fields: Field[],
	data: unknown,
	mode: "save" | "submit",
	errors: Record<string, string>,
	summary: FormValidationSummaryItem[],
) {
	for (const field of fields) {
		if (field.readOnly) continue;
		const val = getByPath(data, field.key);
		const numErr = validateNumeric(val, field.format);
		if (numErr) {
			addError(errors, summary, sectionTitle, field.key, field.label, numErr);
			continue;
		}
		// NOTE: blank-required blocks submit only — drafts must stay saveable mid-fill.
		if (mode === "submit" && field.required && isBlank(val)) {
			addError(
				errors,
				summary,
				sectionTitle,
				field.key,
				field.label,
				"This field is required",
			);
			continue;
		}
		if (
			field.options?.length &&
			!isBlank(val) &&
			hasInvalidOption(val, field.options)
		) {
			addError(
				errors,
				summary,
				sectionTitle,
				field.key,
				field.label,
				"Select one of the valid options",
			);
		}
	}
}

function validateTableSpec(
	sectionTitle: string,
	table: TableSpec,
	data: unknown,
	mode: "save" | "submit",
	errors: Record<string, string>,
	summary: FormValidationSummaryItem[],
) {
	if (!table.path || !table.editable) return;
	const raw = getByPath(data, table.path);
	if (!Array.isArray(raw)) return;

	raw.forEach((rowValue, rowIndex) => {
		if (!rowValue || typeof rowValue !== "object" || Array.isArray(rowValue)) {
			return;
		}
		const row = rowValue as Record<string, unknown>;
		const rowActive = rowHasUserContent(row, table.columns);

		for (const col of table.columns) {
			if (col.readOnly) continue;
			const cellPath = `${table.path}.${rowIndex}.${col.key}`;
			const val = row[col.key];
			const cellLabel = `${table.title ?? "Row"} #${rowIndex + 1} · ${col.label}`;

			const numErr = validateNumeric(val, col.format);
			if (numErr) {
				addError(errors, summary, sectionTitle, cellPath, cellLabel, numErr);
				continue;
			}

			if (
				col.options?.length &&
				!isBlank(val) &&
				hasInvalidOption(val, col.options)
			) {
				addError(
					errors,
					summary,
					sectionTitle,
					cellPath,
					cellLabel,
					`Select a valid ${col.label.toLowerCase()}`,
				);
				continue;
			}

			// NOTE: explicit `required` columns join the required-selection heuristic.
			const requiredCol = col.required || isRequiredSelectionColumn(col);
			if (mode === "submit" && rowActive && requiredCol && isBlank(val)) {
				addError(
					errors,
					summary,
					sectionTitle,
					cellPath,
					cellLabel,
					col.options?.length
						? `Required: Select ${col.label.toLowerCase()}`
						: "This field is required",
				);
			}
		}

		// Cross-field count consistency for consolidation ratings (e.g. F38).
		const rel45 = Number(row.relevanceRating45Count);
		const relN = Number(row.relevanceRatedCount);
		if (
			!isBlank(row.relevanceRating45Count) &&
			!isBlank(row.relevanceRatedCount) &&
			Number.isFinite(rel45) &&
			Number.isFinite(relN) &&
			rel45 > relN
		) {
			addError(
				errors,
				summary,
				sectionTitle,
				`${table.path}.${rowIndex}.relevanceRating45Count`,
				`${table.title ?? "Row"} #${rowIndex + 1} · Relevance 4–5 Count`,
				"4–5 Count cannot exceed total Ratings (N)",
			);
		}
		const att45 = Number(row.attainmentRating45Count);
		const attN = Number(row.attainmentRatedCount);
		if (
			!isBlank(row.attainmentRating45Count) &&
			!isBlank(row.attainmentRatedCount) &&
			Number.isFinite(att45) &&
			Number.isFinite(attN) &&
			att45 > attN
		) {
			addError(
				errors,
				summary,
				sectionTitle,
				`${table.path}.${rowIndex}.attainmentRating45Count`,
				`${table.title ?? "Row"} #${rowIndex + 1} · Attainment 4–5 Count`,
				"4–5 Count cannot exceed total Ratings (N)",
			);
		}
	});
}

/**
 * Validates editable fields and tables in a `FormLayout`, returning exact dot
 * paths (`section3.peoConsolidation.0.recommendation`) plus user-facing labels.
 */
export function validateFormLayout(
	layout: FormLayout,
	data: unknown,
	mode: "save" | "submit",
): FormValidationResult {
	const errors: Record<string, string> = {};
	const summary: FormValidationSummaryItem[] = [];

	const editableTables: Array<{ sectionTitle: string; table: TableSpec }> = [];

	for (const section of layout.sections) {
		if (section.fields?.length) {
			validateFieldList(
				section.title,
				section.fields,
				data,
				mode,
				errors,
				summary,
			);
		}
		for (const table of section.tables ?? []) {
			if (table.editable && table.path) {
				editableTables.push({ sectionTitle: section.title, table });
			}
			validateTableSpec(section.title, table, data, mode, errors, summary);
		}
		for (const block of section.blocks ?? []) {
			if (block.type === "fields") {
				validateFieldList(
					section.title,
					block.fields,
					data,
					mode,
					errors,
					summary,
				);
			} else if (block.type === "table") {
				if (block.table.editable && block.table.path) {
					editableTables.push({
						sectionTitle: section.title,
						table: block.table,
					});
				}
				validateTableSpec(
					section.title,
					block.table,
					data,
					mode,
					errors,
					summary,
				);
			}
		}
	}

	if (mode === "submit" && editableTables.length > 0) {
		const hasAnyRow = editableTables.some(({ table }) => {
			const val = table.path ? getByPath(data, table.path) : undefined;
			return Array.isArray(val) && val.length > 0;
		});
		if (!hasAnyRow) {
			const first = editableTables[0];
			if (first.table.path) {
				addError(
					errors,
					summary,
					first.sectionTitle,
					first.table.path,
					first.table.title ?? first.sectionTitle,
					"At least 1 row is required before submitting",
				);
			}
		}
	}

	return { errors, summary };
}

function humanizeBackendIssue(rawMessage: string): string {
	const lower = rawMessage.toLowerCase();
	if (lower.includes("expected union") || lower.includes("should be one of")) {
		return "Select one of the allowed options";
	}
	if (lower.includes("expected integer") || lower.includes("to be integer")) {
		return "Enter a whole number";
	}
	if (lower.includes("expected number") || lower.includes("to be number")) {
		return "Enter a valid number";
	}
	if (lower.includes("expected string") || lower.includes("to be string")) {
		return "Enter valid text";
	}
	if (lower.includes("expected required") || lower.includes("required")) {
		return "This field is required";
	}
	return rawMessage.trim() || "Invalid value";
}

function describePath(
	layout: FormLayout,
	dotPath: string,
): { section: string; label: string } {
	for (const section of layout.sections) {
		const allFields = [
			...(section.fields ?? []),
			...(section.blocks ?? []).flatMap((b) =>
				b.type === "fields" ? b.fields : [],
			),
		];
		const field = allFields.find((f) => f.key === dotPath);
		if (field) return { section: section.title, label: field.label };

		const allTables = [
			...(section.tables ?? []),
			...(section.blocks ?? []).flatMap((b) =>
				b.type === "table" ? [b.table] : [],
			),
		];
		for (const table of allTables) {
			if (!table.path) continue;
			if (dotPath === table.path) {
				return {
					section: section.title,
					label: table.title ?? section.title,
				};
			}
			if (dotPath.startsWith(`${table.path}.`)) {
				const rest = dotPath.slice(table.path.length + 1).split(".");
				const rowIdx = /^\d+$/.test(rest[0] ?? "") ? Number(rest[0]) + 1 : null;
				const colKey = rowIdx !== null ? rest[1] : rest[0];
				const col = table.columns.find((c) => c.key === colKey);
				const base = table.title ?? section.title;
				return {
					section: section.title,
					label:
						rowIdx !== null && col
							? `${base} #${rowIdx} · ${col.label}`
							: (col?.label ?? base),
				};
			}
		}
	}
	return { section: layout.title, label: dotPath };
}

/**
 * Translates backend TypeBox / Elysia / API error messages into field-level
 * red highlights and clickable summary items, removing raw schema jargon.
 */
export function parseBackendValidationError(
	errorMsg: string,
	layout: FormLayout,
): FormValidationResult {
	const errors: Record<string, string> = {};
	const summary: FormValidationSummaryItem[] = [];

	// NOTE: every backend error is located — collect all of them, not just the first.
	const found: Array<{ dotPath: string; detail: string }> = [];
	const seen = new Set<string>();
	const push = (rawPath: string, detail: string) => {
		const dotPath = rawPath
			.replace(/^\//, "")
			.replace(/^formData\//, "")
			.replaceAll("/", ".");
		if (!dotPath || seen.has(dotPath)) return;
		seen.add(dotPath);
		found.push({ dotPath, detail });
	};
	// NOTE: `Property '/section3/peoConsolidation/0/recommendation': Expected union value`
	for (const match of errorMsg.matchAll(/'(\/[^']+)'\s*:\s*([^\n;]+)/g)) {
		push(match[1], match[2]);
	}
	for (const match of errorMsg.matchAll(
		/(?:Property|At)\s+'(\/[^']+)'\s+([^\n;]+)/gi,
	)) {
		push(match[1], match[2]);
	}
	if (!found.length) {
		// NOTE: Elysia summaries use dot paths: "Expected property 'part5.0.x' to be string …"
		for (const match of errorMsg.matchAll(
			/(?:Property|Expected property)\s+'([A-Za-z0-9_.-]+)'([^\n;]*)/gi,
		)) {
			push(match[1], match[2] || errorMsg);
		}
	}
	for (const { dotPath, detail } of found) {
		const info = describePath(layout, dotPath);
		addError(
			errors,
			summary,
			info.section,
			dotPath,
			info.label,
			humanizeBackendIssue(detail),
		);
	}
	if (found.length) return { errors, summary };

	const friendly = humanizeBackendIssue(errorMsg);
	summary.push({
		section: layout.title,
		path: "__form__",
		label: "Submission check",
		message: friendly,
	});
	return { errors, summary };
}
