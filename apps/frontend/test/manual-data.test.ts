// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import { applyManualData } from "../lib/forms/manual-data";

// NOTE: ploCode on cloPloMapping is read-only, server-derived; saved __manual must not shadow it.
test("applyManualData strips saved ploCode from cloPloMapping", () => {
	const payload = {
		part1: {
			cloPloMapping: [{ cloCode: "CLO1", ploCode: "PLO1", bloomsLevel: null }],
		},
	};
	const formData = {
		__manual: {
			part1: {
				cloPloMapping: [
					{ cloCode: "CLO1", ploCode: "CLO1", bloomsLevel: "Apply" },
				],
			},
		},
	};
	const merged = applyManualData(payload, formData);
	expect(merged).toEqual({
		part1: {
			cloPloMapping: [
				{ cloCode: "CLO1", ploCode: "PLO1", bloomsLevel: "Apply" },
			],
		},
	});
});

// NOTE: saved read-only `cloCode`/`ploCode` can't swap CLO↔PLO; server re-derives both.
test("applyManualData strips swapped cloCode/ploCode from saved rows", () => {
	const payload = { rows: [{ cloCode: "CLO1", ploCode: "PLO1" }] };
	const formData = {
		__manual: { rows: [{ cloCode: "PLO1", ploCode: "PLO1" }] },
	};
	expect(applyManualData(payload, formData)).toEqual(payload);
});
