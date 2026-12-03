import { describe, expect, it } from "bun:test";

import { MANUAL_FORMS } from "@lib/forms/manual-catalog";
import {
	PERMANENT_FORM_CODES,
	RETENTION_FIVE_YEARS,
	RETENTION_PERMANENT,
	retentionClassForCode,
} from "@lib/validators/retention";

describe("retention validators", () => {
	it("exposes the two retention classes", () => {
		expect(RETENTION_FIVE_YEARS).toBe("5 years");
		expect(RETENTION_PERMANENT).toBe("Permanent");
	});

	it("maps longitudinal/audit forms to Permanent", () => {
		expect(PERMANENT_FORM_CODES).toEqual(
			MANUAL_FORMS.filter((form) => form.retention === RETENTION_PERMANENT).map(
				(form) => form.code,
			),
		);
		for (const code of PERMANENT_FORM_CODES) {
			expect(retentionClassForCode(code)).toBe(RETENTION_PERMANENT);
		}
	});

	it("defaults everything else to 5 years", () => {
		expect(retentionClassForCode("clo_raw_data")).toBe(RETENTION_FIVE_YEARS);
		expect(retentionClassForCode("course_assessment_report")).toBe(
			RETENTION_FIVE_YEARS,
		);
		expect(retentionClassForCode("unknown-form")).toBe(RETENTION_FIVE_YEARS);
	});
});
