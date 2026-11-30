import { describe, expect, it } from "bun:test";

import { FORM_LAYOUTS } from "../../../frontend/lib/forms/layouts";
import { genericEditableLayout } from "../../../frontend/lib/forms/layouts/generic";
import {
	applyManualData,
	editableFormData,
	withEditableFormData,
} from "../../../frontend/lib/forms/manual-data";
import { formPayloadRoute } from "../../../frontend/lib/forms/payload-routes";

describe("manual form overlays", () => {
	it("extracts editable table columns without shifting rows", () => {
		const manual = editableFormData(FORM_LAYOUTS.curriculum_map, {
			directoryRows: [
				{ code: "PLO 1", evidenceSources: ["exam"] },
				{ code: "PLO 2", evidenceSources: ["rubric"] },
			],
		});

		expect(manual.directoryRows).toEqual([
			{ evidenceSources: ["exam"] },
			{ evidenceSources: ["rubric"] },
		]);
	});

	it("keeps assembled values and applies manual row deletion", () => {
		const assembled = {
			directoryRows: [
				{ code: "PLO 1", statement: "First" },
				{ code: "PLO 2", statement: "Second" },
				{ code: "PLO 3", statement: "Removed" },
			],
		};
		const merged = applyManualData(assembled, {
			__manual: {
				directoryRows: [
					{ evidenceSources: ["exam"] },
					{ evidenceSources: ["rubric"] },
				],
			},
		});

		expect(merged as unknown).toEqual({
			directoryRows: [
				{ code: "PLO 1", statement: "First", evidenceSources: ["exam"] },
				{ code: "PLO 2", statement: "Second", evidenceSources: ["rubric"] },
			],
		});
		expect(assembled.directoryRows).toHaveLength(3);
	});

	it("overlays local edits onto a computed save response", () => {
		const local = {
			directoryRows: [{ code: "PLO 1", evidenceSources: ["portfolio"] }],
		};
		const response = {
			directoryRows: [{ code: "PLO 1", evidenceSources: [] }],
		};

		expect(
			withEditableFormData("curriculum_map", response, local) as unknown,
		).toEqual({
			directoryRows: [{ code: "PLO 1", evidenceSources: ["portfolio"] }],
		});
	});
});

describe("generic manual layouts", () => {
	it("makes recorded fields editable without mutating the catalog", () => {
		const catalog = FORM_LAYOUTS.curriculum_map;
		const editable = genericEditableLayout(catalog);
		const table = editable.sections
			.flatMap((section) => section.blocks ?? [])
			.find(
				(block) =>
					block.type === "table" && block.table.path === "directoryRows",
			);

		expect(table?.type).toBe("table");
		if (table?.type !== "table") return;
		expect(table.table.editable).toBe(true);
		expect(table.table.addable).toBe(true);
		expect(table.table.removable).toBe(true);
		// Columns without a `↪ Fxx` source are the manual-editable ones.
		expect(
			table.table.columns
				.filter((column) => !column.source)
				.every((column) => !column.readOnly),
		).toBe(true);
		// Carried columns stay locked to their source form.
		expect(
			table.table.columns
				.filter((column) => column.source)
				.every((column) => column.readOnly),
		).toBe(true);
		expect(
			catalog.sections
				.flatMap((section) => section.blocks ?? [])
				.find(
					(block) =>
						block.type === "table" && block.table.path === "directoryRows",
				),
		).not.toEqual(table);
	});
});

describe("filed payload routes", () => {
	it("uses bespoke assemblers and falls back for stored-only forms", () => {
		expect(formPayloadRoute("course_assessment_report")).toBe("/car/:id");
		expect(formPayloadRoute("mid_cycle_attainment")).toBe(
			"/check/mid-cycle-attainment/:id",
		);
		expect(formPayloadRoute("capa_plan")).toBe("/periodic/capa-plan/:id");
		expect(formPayloadRoute("clo_raw_data")).toBeNull();
	});
});
