// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { describe, expect, it } from "bun:test";

import { renderToStaticMarkup } from "react-dom/server";

import { FormLayoutEditor } from "@/components/forms/form-layout-editor";
import type { FormLayout, TableSpec } from "@/lib/forms/layouts";

const addableTable: TableSpec = {
	path: "rows",
	editable: true,
	addable: true,
	removable: true,
	columns: [{ key: "name", label: "Name" }],
};

// NOTE: counts body rows only (total <tr> minus the header row).
function bodyRowCount(html: string): number {
	return (html.match(/<tr/g) ?? []).length - 1;
}

function renderEditor(table: TableSpec, data: unknown): string {
	const layout: FormLayout = {
		title: "T",
		sections: [{ title: "S", tables: [table] }],
	};
	return renderToStaticMarkup(
		<FormLayoutEditor
			data={data}
			editable
			layout={layout}
			onChange={() => {}}
		/>,
	);
}

describe("editor table minimum rows", () => {
	it("shows 3 blank input rows for an empty addable table instead of the empty text", () => {
		const html = renderEditor(addableTable, {});
		expect(bodyRowCount(html)).toBe(3);
		expect(html).toContain("Add row");
		expect(html).not.toContain("No entries filed");
	});

	it("trims trailing stored blanks and pads back to 3 rows", () => {
		const html = renderEditor(addableTable, {
			rows: [{ name: "Ada" }, {}, { name: "" }],
		});
		expect(bodyRowCount(html)).toBe(3);
		expect(html).toContain("Ada");
	});

	it("keeps stored rows of a fixed (non-addable) editable table as fillable slots", () => {
		const html = renderEditor(
			{ ...addableTable, addable: false },
			{ rows: [{}] },
		);
		expect(bodyRowCount(html)).toBe(1);
	});
});
