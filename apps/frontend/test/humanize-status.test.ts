// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import { humanizeStatus } from "@/lib/constants/obe";

test("humanizes raw enum strings into styled pills", () => {
	expect(humanizeStatus("pending_review").label).toBe("Pending Review");
	expect(humanizeStatus("open_reassess").label).toBe("Open — Re-assess");
	expect(humanizeStatus("open_not_implemented").label).toBe(
		"Open — Not Implemented",
	);
	expect(humanizeStatus("OPEN_REASSESS").label).toBe("Open — Re-assess");
	expect(humanizeStatus("OPEN_NOT_IMPLEMENTED").label).toBe(
		"Open — Not Implemented",
	);
	expect(humanizeStatus("closed").label).toBe("Closed");
	expect(humanizeStatus("CLOSED").label).toBe("Closed");
	expect(humanizeStatus("pending_review").variant).toBe("info-light");
	expect(humanizeStatus("open_not_implemented").variant).toBe(
		"destructive-light",
	);
	expect(humanizeStatus("UNASSESSED")).toEqual({
		label: "Unassessed",
		variant: "secondary",
	});
});
