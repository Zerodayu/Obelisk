import { describe, expect, it } from "bun:test";

import {
	APPROVAL_ROUTES,
	ApprovalForbiddenError,
	ARCHIVE_ROLES,
	approvalRouteFor,
	assertCanArchive,
	assertCanDecide,
	assertCanSubmit,
	assertNotSelfApproval,
	chainSteps,
	chainStepsFor,
	DEFAULT_APPROVAL_ROUTE,
	NotOwnerError,
} from "@lib/forms/approval-routes";
import { MANUAL_FORMS } from "@lib/forms/manual-catalog";
import {
	APPROVAL_CHAIN,
	validateApprovalChain,
} from "@lib/forms/state-machine";

/** Every stable form code from the catalog (backend/SYSTEM-DESIGN.md §5). */
const ALL_FORM_CODES = [
	"curriculum_map",
	"portfolio_roadmap",
	"assessment_calendar",
	"target_setting_matrix",
	"stakeholder_consultation",
	"assessment_budget",
	"clo_raw_data",
	"mid_cycle_attainment",
	"resource_monitoring",
	"peer_observation",
	"exhibition_feedback",
	"clo_perception_survey",
	"course_assessment_report",
	"clo_attainment_summary",
	"plo_attainment_summary",
	"cohort_tracking",
	"student_exit_survey",
	"portfolio_assessment_record",
	"capstone_panel_evaluation",
	"alumni_tracer",
	"employer_satisfaction_survey",
	"plo_gap_analysis",
	"cqi_action_plan",
	"annual_program_report",
	"closing_the_loop",
	"systemic_gap_report",
	"capa_plan",
	"institutional_review",
	"action_taken",
];

const VALID_USER_ROLES = [
	"user",
	"faculty",
	"program_chair",
	"dean",
	"aqau",
	"vpaa",
	"system_admin",
];

describe("approval routes registry", () => {
	it("covers every stable form code", () => {
		for (const code of ALL_FORM_CODES) {
			expect(APPROVAL_ROUTES[code]).toBeDefined();
		}
		for (const form of MANUAL_FORMS) {
			expect(APPROVAL_ROUTES[form.code], form.code).toBeDefined();
		}
	});

	it("registers only valid roles in every route", () => {
		for (const [code, route] of Object.entries(APPROVAL_ROUTES)) {
			for (const role of route.chain) {
				expect(APPROVAL_CHAIN).toContain(role);
			}
			expect(route.preparerRoles.length).toBeGreaterThan(0);
			for (const role of route.preparerRoles) {
				expect(VALID_USER_ROLES).toContain(role);
			}
			// Chains must ascend the canonical order.
			expect(() => validateApprovalChain(chainSteps(route.chain))).not.toThrow(
				`${code} chain must be ascending`,
			);
		}
	});

	it("keeps manual approval depth separate from filing-only roles", () => {
		for (const [code, route] of Object.entries(APPROVAL_ROUTES)) {
			expect(() => validateApprovalChain(chainSteps(route.chain))).not.toThrow(
				`${code} chain must be ascending`,
			);
			for (const role of route.filingRoles ?? []) {
				expect(VALID_USER_ROLES).toContain(role);
				expect(route.chain, `${code} filer must not decide`).not.toContain(
					role,
				);
			}
		}
		expect(approvalRouteFor("curriculum_map").chain).toEqual([]);
		expect(approvalRouteFor("curriculum_map").filingRoles).toEqual(["aqau"]);
		expect(approvalRouteFor("course_assessment_report").chain).toEqual([
			"program_chair",
		]);
		expect(approvalRouteFor("course_assessment_report").filingRoles).toEqual([
			"aqau",
		]);
		expect(DEFAULT_APPROVAL_ROUTE.chain).toEqual(APPROVAL_CHAIN);
	});

	it("never lets the VPAA prepare a submission", () => {
		for (const [code, route] of Object.entries(APPROVAL_ROUTES)) {
			expect(route.preparerRoles, `${code} preparers`).not.toContain("vpaa");
		}
		expect(DEFAULT_APPROVAL_ROUTE.preparerRoles).not.toContain("vpaa");
		// The two manual lines that name the VPAA as a preparer drop it.
		expect(approvalRouteFor("capa_plan").preparerRoles).toEqual(["dean"]);
		expect(approvalRouteFor("institutional_review").preparerRoles).toEqual([
			"aqau",
		]);
	});

	it("falls back to the full canonical chain for unknown codes", () => {
		const route = approvalRouteFor("some_future_form");
		expect(route).toBe(DEFAULT_APPROVAL_ROUTE);
		expect(route.chain).toEqual(["program_chair", "dean", "aqau", "vpaa"]);
	});

	it("materializes steps with 1-based sequence numbers", () => {
		expect(chainSteps(["dean", "aqau"])).toEqual([
			{ approverRole: "dean", sequenceNo: 1 },
			{ approverRole: "aqau", sequenceNo: 2 },
		]);
	});

	it("stops each manual chain at its stated digital approval depth", () => {
		expect(approvalRouteFor("clo_raw_data").chain).toEqual(["program_chair"]);
		expect(approvalRouteFor("course_assessment_report").chain).toEqual([
			"program_chair",
		]);
		expect(approvalRouteFor("assessment_budget").chain).toEqual(["vpaa"]);
		expect(approvalRouteFor("annual_program_report").chain).toEqual([
			"dean",
			"vpaa",
		]);
		expect(approvalRouteFor("closing_the_loop").chain).toEqual(["aqau"]);
		expect(approvalRouteFor("capa_plan").chain).toEqual(["vpaa"]);
		expect(approvalRouteFor("institutional_review").chain).toEqual(["vpaa"]);
		expect(chainSteps([])).toEqual([]);
	});

	it("routes chair-prepared forms past the chair to the dean", () => {
		// These list the chair as a preparer as well; a chair-prepared row
		// skips the chair rung at submit time (`chainStepsFor`).
		for (const code of [
			"alumni_tracer",
			"employer_satisfaction_survey",
			"student_exit_survey",
			"cohort_tracking",
			"clo_perception_survey",
		]) {
			expect(approvalRouteFor(code).chain, code).toEqual([
				"program_chair",
				"dean",
			]);
		}
	});

	it("skips the submitter's own rung when materializing steps", () => {
		expect(chainStepsFor(["program_chair", "dean"], "program_chair")).toEqual([
			{ approverRole: "dean", sequenceNo: 1 },
		]);
		// The submitter's role was the only approver → nothing left to decide.
		expect(chainStepsFor(["program_chair"], "program_chair")).toEqual([]);
		// A role that is not in the chain leaves it untouched.
		expect(chainStepsFor(["dean"], "faculty")).toEqual([
			{ approverRole: "dean", sequenceNo: 1 },
		]);
	});
});

describe("workflow authorization", () => {
	it("lets only the step's role decide (admin overrides)", () => {
		expect(() =>
			assertCanDecide("program_chair", "program_chair"),
		).not.toThrow();
		expect(() => assertCanDecide("dean", "program_chair")).toThrow(
			ApprovalForbiddenError,
		);
		expect(() => assertCanDecide("faculty", "program_chair")).toThrow(
			ApprovalForbiddenError,
		);
		expect(() => assertCanDecide("system_admin", "vpaa")).not.toThrow();
	});

	it("never lets the owner approve their own submission", () => {
		const own = { submittedByUserId: "chair-1" };

		// The exposure: a route whose preparers and rung 1 are both chairs.
		expect(() =>
			assertNotSelfApproval({ id: "chair-1", role: "program_chair" }, own),
		).toThrow(ApprovalForbiddenError);

		// Another holder of the same role signs instead (same-role allowed).
		expect(() =>
			assertNotSelfApproval({ id: "chair-2", role: "program_chair" }, own),
		).not.toThrow();

		// A submission nobody prepared yet (null owner) can be decided.
		expect(() =>
			assertNotSelfApproval(
				{ id: "chair-1", role: "program_chair" },
				{
					submittedByUserId: null,
				},
			),
		).not.toThrow();

		// system_admin keeps its override.
		expect(() =>
			assertNotSelfApproval({ id: "chair-1", role: "system_admin" }, own),
		).not.toThrow();
	});

	it("requires owner + preparer role to submit", () => {
		const route = approvalRouteFor("clo_raw_data"); // preparers: faculty, program_chair
		const owner = { id: "u1", role: "faculty" };

		expect(() =>
			assertCanSubmit(owner, { submittedByUserId: "u1" }, route),
		).not.toThrow();

		// Wrong preparer role.
		expect(() =>
			assertCanSubmit(
				{ id: "u1", role: "dean" },
				{ submittedByUserId: "u1" },
				route,
			),
		).toThrow(ApprovalForbiddenError);

		// The VPAA never prepares, even on a form its approval closes out.
		expect(() =>
			assertCanSubmit(
				{ id: "u1", role: "vpaa" },
				{ submittedByUserId: "u1" },
				approvalRouteFor("capa_plan"),
			),
		).toThrow(ApprovalForbiddenError);

		// Right role, not the owner.
		expect(() =>
			assertCanSubmit(owner, { submittedByUserId: "someone-else" }, route),
		).toThrow(NotOwnerError);

		// system_admin bypasses both checks.
		expect(() =>
			assertCanSubmit(
				{ id: "admin", role: "system_admin" },
				{ submittedByUserId: "someone-else" },
				route,
			),
		).not.toThrow();
	});

	it("restricts archiving to vpaa/system_admin", () => {
		expect(ARCHIVE_ROLES).toEqual(["vpaa", "system_admin"]);
		expect(() => assertCanArchive("vpaa")).not.toThrow();
		expect(() => assertCanArchive("system_admin")).not.toThrow();
		expect(() => assertCanArchive("aqau")).toThrow(ApprovalForbiddenError);
		expect(() => assertCanArchive("faculty")).toThrow(ApprovalForbiddenError);
		expect(() => assertCanArchive("dean")).toThrow(ApprovalForbiddenError);
	});

	it("lets faculty and program chairs prepare class records", () => {
		expect(approvalRouteFor("clo_raw_data").preparerRoles).toEqual([
			"faculty",
			"program_chair",
		]);
	});
});
