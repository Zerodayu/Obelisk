import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";

import { APPROVAL_ROUTES } from "@lib/forms/approval-routes";
import { MANUAL_FORMS } from "@lib/forms/manual-catalog";

import {
	FORM_LAYOUTS,
	type FormLayout,
} from "../../../frontend/lib/forms/layouts";
import { unconsumedFormData } from "../../../frontend/lib/forms/layouts/unconsumed";

/**
 * Drift guard: a submission layout is only useful if its code exists and every
 * section, field and table is named — an unnamed entry renders as a blank row.
 */
describe("submission layouts", () => {
	it("only registers stable form codes", () => {
		for (const code of Object.keys(FORM_LAYOUTS)) {
			expect(APPROVAL_ROUTES[code], `unknown form code ${code}`).toBeDefined();
		}
	});

	it("covers every manual form exactly once", () => {
		expect(Object.keys(FORM_LAYOUTS).sort()).toEqual(
			MANUAL_FORMS.map((form) => form.code).sort(),
		);
		for (const form of MANUAL_FORMS) {
			expect(FORM_LAYOUTS[form.code].title, form.code).toBe(form.title);
		}
	});

	it("matches the cross-reference titles, sections, metadata and signatures", () => {
		const text = readFileSync(
			new URL(
				"../../../../system-docs/JMCFI_WIN-OBE_Forms_F01-F41_xref.md",
				import.meta.url,
			),
			"utf8",
		);
		const headings = [...text.matchAll(/^## WIN-OBE-F(\d+) — (.+)$/gm)];
		expect(headings).toHaveLength(MANUAL_FORMS.length);

		for (const [index, form] of MANUAL_FORMS.entries()) {
			const heading = headings[index];
			const body = text.slice(
				heading.index,
				headings[index + 1]?.index ?? text.length,
			);
			const layout = FORM_LAYOUTS[form.code];
			const sections = [...body.matchAll(/^### (.+)$/gm)].map((match) =>
				match[1].trim(),
			);
			const signatures = [
				...body.matchAll(/^\*\*Signature block(?: \([^)]*\))?:\*\* (.+)$/gm),
			].flatMap((match) => match[1].split(" · ").map((role) => role.trim()));
			const metadata = ["Phase", "Evidence", "Deadline", "Retention"]
				.map((label) => ({
					label,
					value: body
						.match(new RegExp(`\\*\\*${label}:\\*\\* ([^·\\n]+)`))?.[1]
						?.trim(),
				}))
				.filter((item): item is { label: string; value: string } =>
					Boolean(item.value),
				);

			expect(layout.title, form.code).toBe(heading[2].trim());
			expect(
				layout.sections.map((section) => section.title),
				form.code,
			).toEqual(sections);
			expect(layout.metadata, form.code).toEqual(metadata);
			expect(layout.approval, form.code).toBe(
				body.match(/^> \*\*Approval depth:\*\* (.+)$/m)?.[1]?.trim(),
			);
			expect(
				layout.sections.flatMap((section) =>
					(section.signatures ?? []).map((slot) => slot.role),
				),
				form.code,
			).toEqual(signatures);
		}
	});

	it("keeps every reference table header in the filed columns", () => {
		const text = readFileSync(
			new URL(
				"../../../../system-docs/JMCFI_WIN-OBE_Forms_F01-F41_xref.md",
				import.meta.url,
			),
			"utf8",
		);
		const headings = [...text.matchAll(/^## WIN-OBE-F\d+ — .+$/gm)];
		const clean = (value: string) =>
			value
				.replace(/\*\*?/g, "")
				.replace(/↪.*$/, "")
				.replace(/\s+/g, " ")
				.trim()
				.replace(/[’‘]/g, "'");
		const normalize = (value: string) =>
			clean(value)
				.toLowerCase()
				.replace(/[^a-z0-9≥≤+%]+/g, " ")
				.trim();
		const condensedHeaders = new Set(["… (6 sections)", "Sec … (6)"]);

		for (const [index, heading] of headings.entries()) {
			const body = text.slice(
				heading.index,
				headings[index + 1]?.index ?? text.length,
			);
			const layout = FORM_LAYOUTS[MANUAL_FORMS[index].code];
			const chunks = body.split(/^### /m).slice(1);
			for (const [sectionIndex, section] of layout.sections.entries()) {
				const lines = (chunks[sectionIndex] ?? "").split("\n");
				const required: string[] = [];
				for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
					if (!lines[lineIndex].startsWith("|")) continue;
					const cells = lines[lineIndex]
						.split("|")
						.slice(1, -1)
						.map((cell) => cell.trim());
					const next = lines[lineIndex + 1]
						?.split("|")
						.slice(1, -1)
						.map((cell) => cell.trim());
					if (
						!next ||
						next.length !== cells.length ||
						!next.every((cell) => /^:?-+:?$/.test(cell))
					) {
						continue;
					}
					if (cells[0] === "Field" && cells[1] === "Entry") continue;
					for (const cell of cells) {
						const label = clean(cell).split(";")[0];
						if (label && !condensedHeaders.has(label)) required.push(label);
					}
				}
				const rendered = (
					section.blocks ?? [
						...(section.fields?.length
							? [{ type: "fields" as const, fields: section.fields }]
							: []),
						...(section.tables?.length
							? section.tables.map((table) => ({
									type: "table" as const,
									table,
								}))
							: []),
					]
				).flatMap((block) => {
					if (block.type === "fields") {
						return block.fields.map((field) => field.label);
					}
					if (block.type === "table") {
						return (block.table.filedColumns ?? block.table.columns).map(
							(column) => column.label,
						);
					}
					return [];
				});
				const corpus = normalize(JSON.stringify(rendered ?? []));
				for (const label of new Set(required)) {
					expect(
						corpus,
						`${MANUAL_FORMS[index].code}: ${section.title}: ${label}`,
					).toContain(normalize(label));
				}
			}
		}
	});

	it("uses only cross-reference source annotations", () => {
		for (const [code, layout] of Object.entries(FORM_LAYOUTS)) {
			for (const section of layout.sections) {
				for (const block of section.blocks ?? []) {
					const items =
						block.type === "fields"
							? block.fields
							: block.type === "table"
								? block.table.columns
								: [];
					for (const item of items) {
						if (item.source) {
							expect(item.source, `${code}: ${item.label}`).toMatch(/^↪ F\d+/);
						}
					}
				}
			}
		}
	});

	it("names every section, field and table", () => {
		for (const [code, layout] of Object.entries(FORM_LAYOUTS)) {
			expect(layout.title.length, code).toBeGreaterThan(0);
			for (const section of layout.sections) {
				expect(section.title.length, code).toBeGreaterThan(0);
				for (const field of section.fields ?? []) {
					expect(field.key.length, `${code}: ${field.label}`).toBeGreaterThan(
						0,
					);
					expect(field.label.length, `${code}: ${field.key}`).toBeGreaterThan(
						0,
					);
				}
				for (const table of section.tables ?? []) {
					expect(
						table.columns.length,
						`${code}: ${table.path}`,
					).toBeGreaterThan(0);
				}
				for (const block of section.blocks ?? []) {
					if (block.type === "fields") {
						for (const field of block.fields) {
							expect(
								field.key.length,
								`${code}: ${field.label}`,
							).toBeGreaterThan(0);
							expect(
								field.label.length,
								`${code}: ${field.key}`,
							).toBeGreaterThan(0);
						}
					}
					if (block.type === "table") {
						expect(
							block.table.columns.length,
							`${code}: ${block.table.path ?? block.table.title}`,
						).toBeGreaterThan(0);
					}
					if (block.type === "checklist") {
						for (const item of block.items) {
							expect(item.key.length, `${code}: ${item.label}`).toBeGreaterThan(
								0,
							);
							expect(item.label.length, `${code}: ${item.key}`).toBeGreaterThan(
								0,
							);
						}
					}
				}
				for (const slot of section.signatures ?? []) {
					expect(slot.role.length, `${code}: signature`).toBeGreaterThan(0);
				}
			}
		}
	});

	it("keeps nested fields the descriptor does not name", () => {
		const layout = {
			title: "Example",
			sections: [
				{
					title: "Details",
					fields: [{ key: "header.known", label: "Known" }],
					tables: [
						{
							path: "rows",
							columns: [
								{ key: "code", label: "Code" },
								{ key: "value", label: "Value" },
							],
						},
					],
				},
			],
		};
		expect(
			unconsumedFormData(
				{
					header: { known: "shown", extra: "kept" },
					rows: [{ code: "A", value: 1, extra: "kept" }],
				},
				layout,
			),
		).toEqual({
			header: { extra: "kept" },
			rows: [{ extra: "kept" }],
		});
	});

	it("protects calendar templates and preserves the CTL review fields", () => {
		const calendar = FORM_LAYOUTS.assessment_calendar;
		const events = calendar.sections
			.flatMap((section) => [
				...(section.tables ?? []),
				...(section.blocks ?? [])
					.filter((block) => block.type === "table")
					.map((block) => block.table),
			])
			.find((table) => table.path === "events");
		expect(events?.readOnlyWhenTrue).toBe("isTemplate");
		expect(events?.groupBy).toBe("section");
		expect(events?.groupLabels?.semester1).toContain("Semester 1");

		const ctl = FORM_LAYOUTS.closing_the_loop;
		const columns = ctl.sections
			.flatMap((section) => [
				...(section.tables ?? []),
				...(section.blocks ?? [])
					.filter((block) => block.type === "table")
					.map((block) => block.table),
			])
			.flatMap((table) => table.columns);
		for (const key of [
			"gapFindingAndEvidence",
			"interventionImplementedText",
			"priorAttainmentPct",
			"currentAttainmentPct",
			"conditions12Met",
			"condition3Met",
			"condition4Met",
			"condition5Met",
		]) {
			expect(
				columns.find((column) => column.key === key)?.readOnly,
				key,
			).not.toBe(true);
		}
	});

	it("keeps only unknown values from ordered and numeric blocks", () => {
		const layout: FormLayout = {
			title: "Manual document",
			sections: [
				{
					title: "Part",
					blocks: [
						{
							type: "fields",
							fields: [{ key: "groups.0.known", label: "Known" }],
						},
						{
							type: "table",
							table: {
								path: "groups.0.rows",
								columns: [{ key: "value", label: "Value" }],
								groupBy: "section",
								readOnlyWhenTrue: "locked",
							},
						},
						{
							type: "checklist",
							items: [{ key: "checklist.complete", label: "Complete" }],
						},
					],
					signatures: [
						{
							role: "Chair",
							nameKey: "signatures.chair.name",
							designationKey: "signatures.chair.role",
							dateKey: "signatures.chair.date",
						},
					],
				},
				{
					title: "Guide",
					blocks: [
						{
							type: "table",
							table: {
								staticRows: [{ step: "Read first" }],
								columns: [{ key: "step", label: "Step" }],
							},
						},
					],
				},
			],
		};
		const result = unconsumedFormData(
			{
				groups: [
					{
						known: "described",
						extra: "kept",
						rows: [
							{
								id: "row-1",
								_id: "row-1",
								section: "A",
								locked: true,
								value: 70,
								status: "filed",
								extra: "kept",
							},
						],
					},
					{ known: "second kept", rows: [{ value: 80 }] },
				],
				checklist: { complete: true, extra: "kept" },
				signatures: {
					chair: {
						name: "Chair",
						role: "PC",
						date: "11/28/2026",
						extra: "kept",
					},
				},
				guideRows: [{ step: "filed data" }],
			},
			layout,
		);

		expect(result).toEqual({
			groups: [
				{ extra: "kept", rows: [{ status: "filed", extra: "kept" }] },
				{ known: "second kept", rows: [{ value: 80 }] },
			],
			checklist: { extra: "kept" },
			signatures: { chair: { extra: "kept" } },
			guideRows: [{ step: "filed data" }],
		});
	});
});
