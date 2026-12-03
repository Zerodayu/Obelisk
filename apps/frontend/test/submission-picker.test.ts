// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import {
	editableSubmission,
	submissionsFor,
} from "@/lib/forms/submission-picker";
import type { FormSubmissionRecord } from "@/lib/store/atoms/forms";

function row(
	id: string,
	code: string,
	status: FormSubmissionRecord["status"],
	createdAt: string,
	programId: string | null = "program-1",
	termId = "term-1",
): FormSubmissionRecord {
	return {
		id,
		formType: { code },
		programId,
		termId,
		status,
		createdAt,
		updatedAt: createdAt,
	} as unknown as FormSubmissionRecord;
}

test("keeps only the selected form, program and term, newest first", () => {
	const rows = [
		row("a", "curriculum_map", "draft", "2026-01-01"),
		row("b", "curriculum_map", "approved", "2026-02-01"),
		row("c", "curriculum_map", "submitted", "2026-03-01", "program-2"),
		row("d", "portfolio_roadmap", "draft", "2026-04-01"),
		row("e", "curriculum_map", "draft", "2026-05-01", "program-1", "term-2"),
	];

	const matched = submissionsFor(rows, {
		code: "curriculum_map",
		programId: "program-1",
		termId: "term-1",
	});

	expect(matched.map((item) => item.id)).toEqual(["b", "a"]);
});

test("editableSubmission prefers the editable row", () => {
	const rows = [
		row("a", "curriculum_map", "approved", "2026-02-01"),
		row("b", "curriculum_map", "returned", "2026-01-01"),
	];

	expect(editableSubmission(rows)?.id).toBe("b");
	expect(
		editableSubmission([row("c", "curriculum_map", "approved", "2026-01-01")]),
	).toBeNull();
});
