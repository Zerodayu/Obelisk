// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import { roleUserKinds, roleUserOptionsFor } from "@/lib/forms/role-users";

test("combined signature roles resolve in label order", () => {
	expect(roleUserKinds("Dean/Progchair")).toEqual(["dean", "chair"]);
	expect(roleUserKinds("Received by (AQAU)")).toEqual(["aqau"]);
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
