// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import { compareProgramReviews } from "../lib/forms/institutional-review-sort";

test("program review sorting tolerates rows missing programCode", () => {
	const rows = [
		{ programCode: "BSCS" },
		{},
		{ programCode: "BSIT" },
	] as unknown as Array<Parameters<typeof compareProgramReviews>[0]>;

	expect(() => rows.sort(compareProgramReviews)).not.toThrow();
	expect(rows[0]).toEqual({});
});
