import type { FormLayout, LayoutBlock } from "./types";

function editableBlock(block: LayoutBlock): LayoutBlock {
	if (block.type === "fields") {
		return {
			...block,
			fields: block.fields.map((field) => ({ ...field, readOnly: false })),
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
				readOnly: false,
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
			...(section.blocks ? { blocks: section.blocks.map(editableBlock) } : {}),
		})),
	};
}
