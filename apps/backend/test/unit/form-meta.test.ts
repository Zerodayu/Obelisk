import { describe, expect, it } from "bun:test";

import { APPROVAL_ROUTES, approvalRouteFor } from "@lib/forms/approval-routes";
import { formMetaFor } from "@lib/forms/form-meta";
import { MANUAL_FORMS } from "@lib/forms/manual-catalog";
import {
	PERMANENT_FORM_CODES,
	RETENTION_FIVE_YEARS,
	retentionClassForCode,
} from "@lib/validators/retention";

describe("form metadata registry", () => {
	it("returns metadata for every registered form code", () => {
		const codes = Object.keys(APPROVAL_ROUTES);
		expect(codes.length).toBeGreaterThan(0);
		for (const code of codes) {
			const meta = formMetaFor(code);
			expect(meta.retention).toBeDefined();
			expect(meta.responsibleParty.preparers.length).toBeGreaterThan(0);
			expect(meta.responsibleParty.chain).toBeDefined();
		}
	});

	it("derives retention from the shared validator, not a copy", () => {
		for (const code of Object.keys(APPROVAL_ROUTES)) {
			expect(formMetaFor(code).retention).toBe(retentionClassForCode(code));
		}
		for (const code of PERMANENT_FORM_CODES) {
			expect(formMetaFor(code).retention).toBe("Permanent");
		}
		expect(formMetaFor("course_assessment_report").retention).toBe(
			RETENTION_FIVE_YEARS,
		);
	});

	it("mirrors the canonical approval route as the responsible party", () => {
		for (const code of Object.keys(APPROVAL_ROUTES)) {
			const route = approvalRouteFor(code);
			const party = formMetaFor(code).responsibleParty;
			expect(party.preparers).toEqual(route.preparerRoles);
			expect(party.chain).toEqual(route.chain);
		}
		// Curriculum Committee review is an offline manual sign-off; AQAU files it.
		const cm = formMetaFor("curriculum_map").responsibleParty;
		expect(cm.preparers).toEqual(["program_chair", "faculty"]);
		expect(cm.chain).toEqual([]);
		expect(approvalRouteFor("curriculum_map").filingRoles).toEqual(["aqau"]);
	});

	it("carries the manual catalog metadata for every canonical form", () => {
		for (const form of MANUAL_FORMS) {
			const meta = formMetaFor(form.code);
			expect(meta.retention, form.code).toBe(form.retention);
			expect(meta.deadline, form.code).toBe(form.deadline);
			expect(meta.phase, form.code).toBe(form.phase);
			expect(meta.evidence, form.code).toBe(form.evidence);
		}

		expect(formMetaFor("institutional_review").deadline).toBe(
			"July 15 each AY",
		);
		expect(formMetaFor("course_assessment_report").deadline).toBeUndefined();
	});

	it("falls back to the default route for an unregistered code", () => {
		const meta = formMetaFor("unknown-form");
		expect(meta.retention).toBe(retentionClassForCode("unknown-form"));
		expect(meta.responsibleParty.chain).toEqual(
			approvalRouteFor("unknown-form").chain,
		);
		expect(meta).not.toHaveProperty("deadline");
	});
});
