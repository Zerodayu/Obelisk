import { describe, expect, it } from "bun:test";

import { Value } from "@sinclair/typebox/value";
import { SaveCarPartsSchema } from "@v1/car/model";

describe("CAR saved parts", () => {
	it("accepts faculty certification in Part 7", () => {
		const saved = Value.Parse(SaveCarPartsSchema, {
			part7: { facultyCertification: true },
		});

		expect(saved.part7?.facultyCertification).toBe(true);
	});
});
