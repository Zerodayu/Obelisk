// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { expect, test } from "bun:test";

import { kioskSidebarNavFor, titleForPathname } from "@/config/navigation";
import { SUPPORTING_FORM_TITLES, titleForCode } from "@/lib/forms/layouts";

test("titleForCode maps every supporting non-F## code to a human-readable title", () => {
	expect(titleForCode("target_setting_matrix")).toBe("Target Setting Matrix");
	expect(titleForCode("assessment_budget")).toBe("Assessment Budget");
	expect(titleForCode("resource_monitoring")).toBe("Resource Monitoring");
	expect(titleForCode("peer_observation")).toBe("Peer Observation Record");
	expect(titleForCode("exhibition_feedback")).toBe(
		"Portfolio Exhibition Feedback",
	);
	expect(titleForCode("action_taken")).toBe(
		"Action-Taken Record (At-Risk Students)",
	);
	for (const code of Object.keys(SUPPORTING_FORM_TITLES)) {
		expect(titleForCode(code)).not.toContain("_");
	}
});

test("kioskSidebarNavFor returns clean role-specific guided workflow navigation", () => {
	expect(kioskSidebarNavFor("faculty").map((i) => i.title)).toEqual([
		"Dashboard",
		"Course Attainment & Reporting",
		"CLO Management",
		"My Submissions",
	]);
	expect(kioskSidebarNavFor("program_chair").map((i) => i.title)).toEqual([
		"Dashboard",
		"Pending Approvals",
		"Program Outcomes & Setup",
		"Program PLO & CQI Cycle",
		"Submissions",
	]);
	expect(kioskSidebarNavFor("dean").map((i) => i.title)).toEqual([
		"Dashboard",
		"Pending Approvals",
		"College Validation & Escalation",
		"Submissions",
	]);
	expect(kioskSidebarNavFor("aqau").map((i) => i.title)).toEqual([
		"Dashboard",
		"Pending Approvals",
		"CQI Institutional Report",
		"AI Insights",
		"Institutional Review (F41)",
		"Closing-the-Loop (F30)",
		"Archives",
		"Submissions",
	]);
	expect(kioskSidebarNavFor("vpaa").map((i) => i.title)).toEqual([
		"Dashboard",
		"Pending Approvals",
		"CQI Institutional Report",
		"AI Insights",
		"Archives",
		"Audit Logs",
		"Submissions",
	]);

	for (const role of [
		"faculty",
		"program_chair",
		"dean",
		"aqau",
		"vpaa",
		"system_admin",
	] as const) {
		for (const item of kioskSidebarNavFor(role)) {
			expect(item.title.toLowerCase()).not.toContain("kiosk");
		}
	}
});

test("titleForPathname resolves all 4 guided workflow routes without kiosk terminology", () => {
	expect(titleForPathname("/workflow/course-attainment")).toBe(
		"Course Attainment & Reporting",
	);
	expect(titleForPathname("/workflow/program-setup")).toBe(
		"Program Outcomes & Setup",
	);
	expect(titleForPathname("/workflow/program-cqi")).toBe(
		"Program PLO & CQI Cycle",
	);
	expect(titleForPathname("/workflow/escalation")).toBe(
		"College Validation & Escalation",
	);
	expect(titleForPathname("/ai-insights")).toBe("AI Insights");
});
