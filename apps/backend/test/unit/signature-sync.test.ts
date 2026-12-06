import { describe, expect, it } from "bun:test";

import {
	markSignatureReturned,
	stampApproverSignature,
	stampPreparerSignature,
} from "../../src/v1/forms/signature-sync";

describe("digital signature sync helpers", () => {
	const fixedDate = new Date("2026-12-05T08:00:00.000Z");

	it("stamps preparer and role aliases on submit", () => {
		const stamped = stampPreparerSignature(
			{ signatures: { preparer: "Dr. Ana Santos", preparerDate: "2026-12-05" } },
			{ userId: "u-dean", name: "Dr. Ana Santos", role: "dean" },
			fixedDate,
		);

		const digital = stamped.__digitalSignatures as Record<
			string,
			Record<string, unknown>
		>;
		expect(digital.preparer).toEqual({
			userId: "u-dean",
			name: "Dr. Ana Santos",
			role: "dean",
			signed: true,
			signedAt: "2026-12-05T08:00:00.000Z",
		});
		expect(digital.dean?.signed).toBe(true);
		const sigs = stamped.signatures as Record<string, unknown>;
		expect(sigs.preparer).toEqual({
			name: "Dr. Ana Santos",
			signed: true,
			signedAt: "2026-12-05T08:00:00.000Z",
		});
		expect(sigs.preparerDate).toBe("2026-12-05");
	});

	it("stamps approver signature and approvedBy on final step", () => {
		const initial = stampPreparerSignature(
			{},
			{ userId: "u-dean", name: "Dr. Ana Santos", role: "dean" },
			fixedDate,
		);
		const approved = stampApproverSignature(
			initial,
			"vpaa",
			{ userId: "u-vpaa", name: "Dr. Carlos Reyes", role: "vpaa" },
			{ isFinalStep: true, now: fixedDate },
		);

		const digital = approved.__digitalSignatures as Record<
			string,
			Record<string, unknown>
		>;
		expect(digital.vpaa?.name).toBe("Dr. Carlos Reyes");
		expect(digital.vpaa?.signed).toBe(true);
		expect(digital.avpVpaa?.signed).toBe(true);
		expect(digital.approvedBy?.signed).toBe(true);
	});

	it("marks returning role as returned, clears prior signed flags, and unwraps signatures to strings", () => {
		const initial = stampPreparerSignature(
			{},
			{ userId: "u-dean", name: "Dr. Ana Santos", role: "dean" },
			fixedDate,
		);
		const returned = markSignatureReturned(
			initial,
			"vpaa",
			{ userId: "u-vpaa", name: "Dr. Carlos Reyes", role: "vpaa" },
			"Please clarify PEO2 remarks",
			fixedDate,
		);

		const digital = returned.__digitalSignatures as Record<
			string,
			Record<string, unknown>
		>;
		expect(digital.preparer?.signed).toBe(false);
		expect(digital.vpaa).toEqual({
			userId: "u-vpaa",
			name: "Dr. Carlos Reyes",
			role: "vpaa",
			signed: false,
			returned: true,
			returnedAt: "2026-12-05T08:00:00.000Z",
			returnedBy: "Dr. Carlos Reyes",
			comment: "Please clarify PEO2 remarks",
		});
		const sigs = returned.signatures as Record<string, unknown>;
		expect(sigs.preparer).toBe("Dr. Ana Santos");
	});
});
