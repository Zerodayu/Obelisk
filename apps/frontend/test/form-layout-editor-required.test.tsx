// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { describe, expect, it } from "bun:test";

import { renderToStaticMarkup } from "react-dom/server";

import { isBlankTableRow } from "@/components/forms/form-layout";
import {
	blankRow,
	FormLayoutEditor,
} from "@/components/forms/form-layout-editor";
import {
	FORM_LAYOUTS,
	type FormLayout,
	type TableSpec,
} from "@/lib/forms/layouts";

function render(
	layout: FormLayout,
	data: unknown = {},
	errors?: Record<string, string>,
): string {
	return renderToStaticMarkup(
		<FormLayoutEditor
			data={data}
			editable
			errors={errors}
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

	it("renders a null percent column as a number input, not text", () => {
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
									{
										key: "studentAvgPerceived",
										label: "Perceived",
										format: "percent",
									},
								],
							},
						],
					},
				],
			},
			{ rows: [{ studentAvgPerceived: null }] },
		);
		expect(markup).toContain('type="number"');
	});

	it("starts new rows truly blank, with no synthetic numeric defaults", () => {
		const spec: TableSpec = {
			path: "part6.studentExitCrossReferences",
			columns: [
				{ key: "cloPloCode", label: "CLO" },
				{
					key: "studentAvgPerceived",
					label: "Perceived",
					format: "percent",
				},
				{ key: "maxScore", label: "Max" },
			],
		};
		const row = blankRow(spec);
		expect(row.cloPloCode).toBe("");
		expect(row.studentAvgPerceived).toBeUndefined();
		expect(row.maxScore).toBe(10);
	});

	it("counts an unchecked yes/no cell as empty", () => {
		const columns = [
			{ key: "certified", label: "Certified", format: "yesNo" as const },
		];
		expect(isBlankTableRow({ certified: false }, columns)).toBe(true);
		expect(isBlankTableRow({ certified: true }, columns)).toBe(false);
	});

	it("judges blankness only by hideWhenAllBlank keys", () => {
		const columns = [
			{ key: "cloCode", label: "CLO" },
			{ key: "ploCode", label: "PLO" },
		];
		const spec: TableSpec = { columns, hideWhenAllBlank: ["ploCode"] };
		expect(
			isBlankTableRow({ cloCode: "CLO2", ploCode: null }, columns, spec),
		).toBe(true);
		expect(
			isBlankTableRow({ cloCode: "CLO1", ploCode: "PLO1" }, columns, spec),
		).toBe(false);
		// NOTE: without the spec keys, identity values still count as content.
		expect(isBlankTableRow({ cloCode: "CLO2", ploCode: null }, columns)).toBe(
			false,
		);
	});

	it("shows only autofilled rows in CAR 1.1 mapping", () => {
		const markup = render(FORM_LAYOUTS.course_assessment_report, {
			part1: {
				cloPloMapping: [
					{
						cloCode: "CLO1",
						cloDescription: "Mapped statement",
						ploCode: "PLO1",
						bloomsLevel: null,
						ipdStage: "I",
						assessmentTypes: null,
						weightInGradePct: null,
					},
					{
						cloCode: "CLO2",
						cloDescription: "Unmapped statement",
						ploCode: null,
						bloomsLevel: null,
						ipdStage: null,
						assessmentTypes: null,
						weightInGradePct: null,
					},
				],
			},
		});
		expect(markup).toContain("Mapped statement");
		expect(markup).not.toContain("Unmapped statement");
	});
});
