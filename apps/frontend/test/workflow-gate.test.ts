// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { describe, expect, it } from "bun:test";

import { canSubmitDraft, isDevUser } from "@/lib/forms/workflow-gate";

const draft = { status: "draft" as const, submittedByUserId: "owner-1" };

describe("canSubmitDraft", () => {
	it("allows the owner on a draft", () => {
		expect(canSubmitDraft({ id: "owner-1", role: "faculty" }, draft)).toBe(
			true,
		);
	});

	it("allows a system_admin who is not the owner", () => {
		expect(canSubmitDraft({ id: "other", role: "system_admin" }, draft)).toBe(
			true,
		);
	});

	it("allows the simulated dev user (backend re-checks the real session)", () => {
		expect(isDevUser({ id: "dev-user" })).toBe(true);
		expect(canSubmitDraft({ id: "dev-user", role: "faculty" }, draft)).toBe(
			true,
		);
	});

	it("denies a different signed-in user", () => {
		expect(canSubmitDraft({ id: "faculty1", role: "faculty" }, draft)).toBe(
			false,
		);
	});

	it("denies when there is no user or the row is already submitted", () => {
		expect(canSubmitDraft(null, draft)).toBe(false);
		expect(
			canSubmitDraft(
				{ id: "owner-1", role: "faculty" },
				{ ...draft, status: "submitted" },
			),
		).toBe(false);
	});
});
