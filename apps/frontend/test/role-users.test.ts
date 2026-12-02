// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import {
	fieldRoleKind,
	roleUserKinds,
	roleUserOptionsFor,
} from "@/lib/forms/role-users";

test("combined signature roles resolve in label order", () => {
	expect(roleUserKinds("Dean/Progchair")).toEqual(["dean", "chair"]);
	expect(roleUserKinds("Received by (AQAU)")).toEqual(["aqau"]);
});

test("only office-name fields get role user options", () => {
	expect(fieldRoleKind("header.dean")).toBe("dean");
	expect(fieldRoleKind("header.programChair")).toBe("chair");
	expect(fieldRoleKind("programChair")).toBe("chair");
	expect(fieldRoleKind("header.aqau")).toBe("aqau");
	expect(fieldRoleKind("header.vpaa")).toBe("vpaa");
	expect(fieldRoleKind("header.dateApprovedByDean")).toBeNull();
	expect(fieldRoleKind("header.deanApprovalDate")).toBeNull();
	expect(fieldRoleKind("header.chair")).toBeNull();
	expect(fieldRoleKind("header.qaDirector")).toBeNull();
});

test("combined role options are grouped and labeled by role", () => {
	const options = roleUserOptionsFor("Dean/Progchair", {
		dean: [{ value: "Dean Name", label: "Dean Name" }],
		chair: [{ value: "Chair Name", label: "Chair Name" }],
		aqau: [],
		vpaa: [],
	});

	expect(options).toEqual([
		{ value: "Dean Name", label: "Dean Name", group: "Dean" },
		{ value: "Chair Name", label: "Chair Name", group: "Program Chair" },
	]);
});
