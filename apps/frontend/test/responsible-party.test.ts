// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import { responsiblePartyLabel } from "@/lib/forms/responsible-party";

test("preparers read as alternatives, then the ordered chain", () => {
	expect(
		responsiblePartyLabel(
			["program_chair", "faculty", "dean"],
			["program_chair", "dean", "aqau", "vpaa"],
		),
	).toBe("Program Chair / Faculty / Dean → Program Chair → Dean → AQAU → VPAA");
});

test("empty preparer or chain groups are omitted", () => {
	expect(responsiblePartyLabel(["faculty"], [])).toBe("Faculty");
	expect(responsiblePartyLabel([], ["dean", "vpaa"])).toBe("Dean → VPAA");
	expect(responsiblePartyLabel([], [])).toBe("");
});
