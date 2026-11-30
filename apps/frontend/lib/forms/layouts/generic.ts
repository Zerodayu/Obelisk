import { sourceFormCode } from "../source-hydration";
import type { FormLayout, LayoutBlock } from "./types";

function editableBlock(block: LayoutBlock): LayoutBlock {
	if (block.type === "fields") {
		return {
			...block,
			// NOTE: carried (`↪ Fxx`) values stay read-only here — the source form
			// is the single place to edit them.
			fields: block.fields.map((field) => ({
				...field,
				readOnly: field.readOnly || Boolean(sourceFormCode(field.source)),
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
				readOnly: column.readOnly || Boolean(sourceFormCode(column.source)),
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
				readOnly: field.readOnly || Boolean(sourceFormCode(field.source)),
			})),
			tables: section.tables?.map((table) => ({
				...table,
				editable: true,
				addable: table.addable ?? !table.staticRows,
				removable: table.removable ?? !table.staticRows,
				columns: table.columns.map((column) => ({
					...column,
					readOnly: column.readOnly || Boolean(sourceFormCode(column.source)),
				})),
			})),
			...(section.blocks ? { blocks: section.blocks.map(editableBlock) } : {}),
		})),
	};
}
