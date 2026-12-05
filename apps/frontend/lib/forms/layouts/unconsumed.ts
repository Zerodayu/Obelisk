import type { FormLayout, TableSpec } from "./types";

type RecordValue = Record<string, unknown>;

// NOTE: raw DB ids are plumbing, never form content — hide them at any depth.
const INTERNAL_ID_KEYS = new Set([
	"id",
	"_id",
	"formSubmissionId",
	"classSectionId",
	"programId",
	"termId",
	"departmentId",
	"courseId",
	"computationRunId",
	"submittedByUserId",
	"__manual",
	"__source",
	"__sourcesSeeded",
	"__sourceSignatureKeys",
	"__sourceSignatureNames",
	"__digitalSignatures",
	"__signatures",
]);

function isEmpty(value: unknown) {
	return (
		value === null ||
		value === undefined ||
		value === "" ||
		(Array.isArray(value) && value.length === 0) ||
		(typeof value === "object" && Object.keys(value).length === 0)
	);
}

function isRecordColumns(spec: TableSpec) {
	return (
		spec.columns.length === 2 &&
		spec.columns[0]?.key === "key" &&
		spec.columns[1]?.key === "value"
	);
}

/**
 * Return only filed values the layout does not render. Table rows keep keys not
 * listed as columns, so an incomplete descriptor cannot hide nested data.
 */
export function unconsumedFormData(data: unknown, layout: FormLayout) {
	const fields = new Set<string>();
	const tables = new Map<string, TableSpec>();

	function addTable(table: TableSpec) {
		if (table.path) tables.set(table.path, table);
	}

	for (const section of layout.sections) {
		for (const field of section.fields ?? []) fields.add(field.key);
		for (const table of section.tables ?? []) addTable(table);
		for (const item of section.checklist ?? []) fields.add(item.key);
		for (const slot of section.signatures ?? []) {
			for (const key of [
				slot.nameKey,
				slot.designationKey,
				slot.dateKey,
				slot.secondaryNameKey,
			]) {
				if (key) fields.add(key);
			}
		}
		for (const block of section.blocks ?? []) {
			if (block.type === "fields") {
				for (const field of block.fields) fields.add(field.key);
			} else if (block.type === "table") {
				addTable(block.table);
			} else if (block.type === "checklist") {
				for (const item of block.items) fields.add(item.key);
			}
		}
	}

	function strip(
		value: unknown,
		path: string,
		allowedKeys?: Set<string>,
	): unknown {
		if (fields.has(path) || isEmpty(value)) return undefined;
		const table = tables.get(path);

		if (Array.isArray(value)) {
			if (table && isRecordColumns(table)) return undefined;
			const allowed = table
				? new Set(
						[
							...table.columns.map((column) => column.key),
							"id",
							"_id",
							table.groupBy,
							table.readOnlyWhenTrue,
						].filter((key): key is string => Boolean(key)),
					)
				: undefined;
			return value
				.map((row, index) => {
					if (typeof row !== "object" || row === null || Array.isArray(row)) {
						return row;
					}
					const rowPath = path ? `${path}.${index}` : String(index);
					return table
						? stripRecord(row as RecordValue, rowPath, allowed)
						: strip(row, rowPath);
				})
				.filter((row) => row !== undefined && !isEmpty(row));
		}

		if (typeof value !== "object" || value === null) return value;
		if (table && isRecordColumns(table)) return undefined;
		return stripRecord(value as RecordValue, path, allowedKeys);
	}

	function stripRecord(
		record: RecordValue,
		path: string,
		allowedKeys?: Set<string>,
	): RecordValue | undefined {
		const result: RecordValue = {};
		for (const [key, value] of Object.entries(record)) {
			if (
				key.startsWith("__") ||
				INTERNAL_ID_KEYS.has(key) ||
				allowedKeys?.has(key) ||
				isEmpty(value)
			)
				continue;
			const childPath = path ? `${path}.${key}` : key;
			const child = strip(value, childPath);
			if (child !== undefined && !isEmpty(child)) result[key] = child;
		}
		return Object.keys(result).length > 0 ? result : undefined;
	}

	return strip(data, "") as RecordValue | undefined;
}
