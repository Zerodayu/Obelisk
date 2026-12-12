// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { describe, expect, it } from "bun:test";

import { renderToStaticMarkup } from "react-dom/server";

import { FormLayoutEditor } from "@/components/forms/form-layout-editor";
import type { FormLayout } from "@/lib/forms/layouts";

function render(layout: FormLayout, data: unknown = {}): string {
	return renderToStaticMarkup(
		<FormLayoutEditor
			data={data}
			editable
			layout={layout}
			onChange={() => {}}
		/>,
	);
}

describe("required field indicator", () => {
	it("marks a scalar field flagged required", () => {
		const markup = render({
			title: "T",
			sections: [
				{
					title: "S",
					fields: [{ key: "a", label: "Faculty", required: true }],
				},
			],
		});
		expect(markup).toContain("Faculty");
		expect(markup).toContain("*");
		expect(markup).toContain("required");
	});

	it("marks required-selection table columns", () => {
		const markup = render(
			{
				title: "T",
				sections: [
					{
						title: "S",
						tables: [
							{
								path: "rows",
								editable: true,
								columns: [
									{ key: "name", label: "Name" },
									{
										key: "recommendation",
										label: "Recommendation",
										options: ["A", "B"],
									},
								],
							},
						],
					},
				],
			},
			{ rows: [{}] },
		);
		expect(markup).toContain("Recommendation");
		expect(markup).toContain("*");
	});

	it("flags an errored field invalid and links its message", () => {
		const markup = render(
			{
				title: "T",
				sections: [
					{
						title: "S",
						fields: [{ key: "a", label: "Faculty", required: true }],
					},
				],
			},
			{ a: "" },
			{ a: "This field is required" },
		);
		expect(markup).toContain("This field is required");
		expect(markup).toContain('aria-invalid="true"');
		expect(markup).toContain('aria-describedby="error-a"');
		expect(markup).toContain('id="error-a"');
	});

	it("leaves non-required fields unmarked", () => {
		const markup = render({
			title: "T",
			sections: [{ title: "S", fields: [{ key: "a", label: "Faculty" }] }],
		});
		expect(markup).not.toContain("*");
	});
});
