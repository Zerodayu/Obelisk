// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import { genericFiledLayout } from "@/lib/forms/layouts/generic";

test("generated filed layout turns stored data into descriptor fields and tables", () => {
	const layout = genericFiledLayout("Evidence", {
		formSubmissionId: "sub-123",
		studentName: "Juan",
		passed: true,
		runAt: "2026-12-03T04:00:00.000Z",
		course: { code: "IT101", title: "Programming" },
		rows: [{ cloCode: "CLO1", attainmentPct: 85 }],
	});

	expect(layout.title).toBe("Evidence");
	expect(layout.sections[0]?.fields).toEqual([
		{ key: "studentName", label: "Student Name" },
		{ key: "passed", label: "Passed", format: "yesNo" },
		{ key: "runAt", label: "Run At", format: "date" },
	]);
	expect(layout.sections[0]?.tables).toEqual([
		{
			path: "rows",
			columns: [
				{ key: "cloCode", label: "Clo Code" },
				{ key: "attainmentPct", label: "Attainment Pct" },
			],
		},
	]);
	expect(layout.sections[1]).toMatchObject({
		title: "Course",
		fields: [
			{ key: "course.code", label: "Code" },
			{ key: "course.title", label: "Title" },
		],
	});
	expect(JSON.stringify(layout)).not.toContain("sub-123");
});
