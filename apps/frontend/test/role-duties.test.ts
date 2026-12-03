// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import { ROLE_DUTIES } from "@/config/role-duties";

test("faculty owns the CLO-PLO mapping duty", () => {
	const step = ROLE_DUTIES.faculty
		?.flatMap((section) => section.steps)
		.find((item) => item.id === "faculty-curriculum-map");

	expect(step?.status).toEqual({ kind: "prepare", code: "curriculum_map" });
	expect(step?.url).toBe("/forms/plan/curriculum-map");
});

test("the chair's curriculum map step is optional", () => {
	const step = ROLE_DUTIES.program_chair
		?.flatMap((section) => section.steps)
		.find((item) => item.id === "chair-curriculum-map");

	expect(step?.status).toEqual({ kind: "link" });
	expect(step?.roles).toContain("program_chair");
});
