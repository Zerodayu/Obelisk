import { sourceFormCode } from "../source-hydration";
import type {
	Field,
	FormLayout,
	LayoutBlock,
	Section,
	TableSpec,
	ValueFormat,
} from "./types";

// NOTE: plumbing ids never become printed fields on a generated filed document.
const SKIP_KEYS = new Set([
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
	"__sourceSignatureKeys",
	"__sourceSignatureNames",
	"__sourcesSeeded",
	"__digitalSignatures",
	"__signatures",
]);

function labelOf(key: string): string {
	return key
		.replace(/([a-z0-9])([A-Z])/g, "$1 $2")
		.replace(/[_-]/g, " ")
		.replace(/^./, (letter) => letter.toUpperCase());
}

function formatOf(value: unknown): ValueFormat | undefined {
	if (typeof value === "boolean") return "yesNo";
	if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value))
		return "date";
	return undefined;
}

function collect(
	title: string,
	record: Record<string, unknown>,
	path: string,
	sections: Section[],
) {
	const fields: Field[] = [];
	const tables: TableSpec[] = [];
	const nested: Section[] = [];
	for (const [key, value] of Object.entries(record)) {
		if (SKIP_KEYS.has(key) || value == null || value === "") continue;
		const keyPath = path ? `${path}.${key}` : key;
		if (Array.isArray(value)) {
			const rows = value.filter(
				(row): row is Record<string, unknown> =>
					row != null && typeof row === "object" && !Array.isArray(row),
			);
			if (rows.length === 0) {
				fields.push({ key: keyPath, label: labelOf(key) });
				continue;
			}
			const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))].filter(
				(column) => !SKIP_KEYS.has(column),
			);
			tables.push({
				path: keyPath,
				columns: keys.map((column) => ({
					key: column,
					label: labelOf(column),
				})),
			});
		} else if (typeof value === "object") {
			collect(labelOf(key), value as Record<string, unknown>, keyPath, nested);
		} else {
			const format = formatOf(value);
			fields.push({
				key: keyPath,
				label: labelOf(key),
				...(format ? { format } : {}),
			});
		}
	}
	sections.push({ title, fields, tables }, ...nested);
}

/**
 * Filed view for submissions without a canonical xref descriptor: same strict
 * renderer and blank/checkmark/date rules, driven by the stored data itself.
 */
export function genericFiledLayout(title: string, data: unknown): FormLayout {
	const sections: Section[] = [];
	if (data != null && typeof data === "object" && !Array.isArray(data))
		collect(title, data as Record<string, unknown>, "", sections);
	return { title, sections: sections.length > 0 ? sections : [{ title }] };
}

function isCarriedReadOnly(spec: {
	readOnly?: boolean;
	source?: string;
}): boolean {
	if (spec.readOnly === false) return false;
	return spec.readOnly === true || Boolean(sourceFormCode(spec.source));
}

function editableBlock(block: LayoutBlock): LayoutBlock {
	if (block.type === "fields") {
		return {
			...block,
			// NOTE: carried (`↪ Fxx`) values stay read-only unless explicitly unlocked.
			fields: block.fields.map((field) => ({
				...field,
				readOnly: isCarriedReadOnly(field),
			})),
		};
	}
	if (block.type !== "table" || !block.table.path) return block;
	const table = block.table;
	return {
		...block,
		table: {
			...table,
			editable: true,
			addable: table.addable ?? !table.staticRows,
			removable: table.removable ?? !table.staticRows,
			columns: table.columns.map((column) => ({
				...column,
				readOnly: isCarriedReadOnly(column),
			})),
		},
	};
}

/** Generic forms have no server assembler, so their recorded fields are manual. */
export function genericEditableLayout(layout: FormLayout): FormLayout {
	return {
		...layout,
		sections: layout.sections.map((section) => ({
			...section,
			// NOTE: legacy `fields`/`tables` sections get the same carried-field guard.
			fields: section.fields?.map((field) => ({
				...field,
				readOnly: isCarriedReadOnly(field),
			})),
			tables: section.tables?.map((table) => ({
				...table,
				editable: true,
				addable: table.addable ?? !table.staticRows,
				removable: table.removable ?? !table.staticRows,
				columns: table.columns.map((column) => ({
					...column,
					readOnly: isCarriedReadOnly(column),
				})),
			})),
			...(section.blocks ? { blocks: section.blocks.map(editableBlock) } : {}),
		})),
	};
}
