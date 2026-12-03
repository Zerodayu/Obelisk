// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { describe, expect, it } from "bun:test";

import { renderToStaticMarkup } from "react-dom/server";

import { FormLayoutView } from "@/components/forms/form-layout";
import type { FormLayout } from "@/lib/forms/layouts";

describe("filed form layout", () => {
	it("renders only manual content with blank cells and reference formatting", () => {
		const layout: FormLayout = {
			title: "Filed manual",
			sections: [
				{
					title: "Details",
					blocks: [
						{
							type: "fields",
							fields: [
								{ key: "date", label: "Date", format: "date" },
								{ key: "checked", label: "Checked", format: "yesNo" },
							],
						},
						{
							type: "table",
							table: {
								path: "rows",
								columns: [{ key: "value", label: "Value" }],
								blankRows: 2,
							},
						},
					],
				},
			],
		};
		const html = renderToStaticMarkup(
			<FormLayoutView
				data={{
					date: "2026-01-02T00:00:00.000Z",
					checked: "No",
					rows: [],
					secret: "not in the manual",
				}}
				layout={layout}
				strict
			/>,
		);

		expect(html).toContain("01/02/2026");
		expect(html).toContain("☐");
		expect(html).not.toContain("—");
		expect(html).not.toContain("No entries filed");
		expect(html).not.toContain("Other filed data");
		expect(html).not.toContain("not in the manual");
		expect(html.match(/<tr/g)).toHaveLength(3);
	});

	it("uses filed-only columns without changing the editor columns", () => {
		const layout: FormLayout = {
			title: "Survey",
			sections: [
				{
					title: "Ratings",
					blocks: [
						{
							type: "table",
							table: {
								path: "rows",
								columns: [{ key: "rating", label: "Rating" }],
								filedColumns: [
									{
										key: "five",
										label: "5",
										format: "yesNo",
										valueKey: "rating",
										checkedValue: "5",
									},
									{
										key: "four",
										label: "4",
										format: "yesNo",
										valueKey: "rating",
										checkedValue: "4",
									},
								],
							},
						},
					],
				},
			],
		};
		const html = renderToStaticMarkup(
			<FormLayoutView
				data={{ rows: [{ rating: "5" }] }}
				layout={layout}
				strict
			/>,
		);

		expect(html).toContain("☒");
		expect(html).toContain("☐");
		expect(html).not.toContain(">Rating<");
	});

	it("flattens nested computed rows and pivots reference matrix cells", () => {
		const layout: FormLayout = {
			title: "Computed table",
			sections: [
				{
					title: "Cohorts",
					blocks: [
						{
							type: "table",
							table: {
								path: "groups",
								rowPath: "rows",
								columns: [],
								filedColumns: [
									{
										key: "cloAndCohort",
										label: "CLO & Cohort",
										joinKeys: ["cloCode", "yearLevel"],
										joinWith: " · ",
									},
									{
										key: "plo1",
										label: "PLO1",
										arrayMatch: {
											path: "cells",
											key: "ploCode",
											value: "PLO1",
											fields: ["stage", "cloCodes"],
											joinWith: " / ",
										},
									},
								],
							},
						},
					],
				},
			],
		};
		const html = renderToStaticMarkup(
			<FormLayoutView
				data={{
					groups: [
						{
							yearLevel: 1,
							rows: [
								{
									cloCode: "CLO1",
									cells: [{ ploCode: "PLO1", stage: "D", cloCodes: "CLO1" }],
								},
							],
						},
					],
				}}
				layout={layout}
				strict
			/>,
		);

		expect(html).toContain("CLO1 · 1");
		expect(html).toContain("D / CLO1");
	});

	it("hides database ids from the diagnostic extra-data list", () => {
		const layout: FormLayout = {
			title: "Extra data",
			sections: [{ title: "Details" }],
		};
		const html = renderToStaticMarkup(
			<FormLayoutView
				data={{
					formSubmissionId: "sub-123",
					nested: { computationRunId: "run-456", note: "keep me" },
				}}
				layout={layout}
			/>,
		);

		expect(html).not.toContain("sub-123");
		expect(html).not.toContain("run-456");
		expect(html).toContain("keep me");
	});
});
