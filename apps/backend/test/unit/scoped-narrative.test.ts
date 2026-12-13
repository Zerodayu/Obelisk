import { describe, expect, it } from "bun:test";

import { RoleAccessForbiddenError } from "@lib/role-access";
import { UnitScopeError } from "@lib/unit-scope";
import { authPlugin } from "@v1/auth/controller";
import { reportsPlugin } from "@v1/reports/controller";
import {
	assertNoForbiddenStudentKeys,
	ForbiddenPiiPayloadError,
	resolveScopedNarrativeScope,
	type ScopedNarrativeCaller,
	type ScopedNarrativeDeps,
	ScopedNarrativeService,
} from "@v1/reports/scoped-narrative";
import { Elysia } from "elysia";

const DEPS: ScopedNarrativeDeps = {
	async findClassSection(id) {
		if (id === "sec-fac1") {
			return {
				id: "sec-fac1",
				termId: "term-1",
				sectionCode: "1A",
				facultyId: "user-fac-1",
				courseId: "course-bsit-1",
				course: {
					code: "IT 101",
					title: "Intro to Computing",
					programId: "prog-bsit",
					program: {
						id: "prog-bsit",
						code: "BSIT",
						name: "BS Information Technology",
						departmentId: "dept-cite",
					},
				},
				faculty: { id: "user-fac-1", name: "Prof. Alan Turing" },
			};
		}
		if (id === "sec-fac2") {
			return {
				id: "sec-fac2",
				termId: "term-1",
				sectionCode: "2A",
				facultyId: "user-fac-2",
				courseId: "course-bsit-2",
				course: {
					code: "IT 202",
					title: "Networking 1",
					programId: "prog-bsit",
					program: {
						id: "prog-bsit",
						code: "BSIT",
						name: "BS Information Technology",
						departmentId: "dept-cite",
					},
				},
				faculty: { id: "user-fac-2", name: "Prof. Grace Hopper" },
			};
		}
		if (id === "sec-other-prog") {
			return {
				id: "sec-other-prog",
				termId: "term-1",
				sectionCode: "1A",
				facultyId: "user-fac-other",
				courseId: "course-bsn-1",
				course: {
					code: "NCM 101",
					title: "Foundations of Nursing",
					programId: "prog-bsn",
					program: {
						id: "prog-bsn",
						code: "BSN",
						name: "BS Nursing",
						departmentId: "dept-health",
					},
				},
				faculty: { id: "user-fac-other", name: "Prof. Florence" },
			};
		}
		return null;
	},
	async findProgram(id) {
		if (id === "prog-bsit") {
			return {
				id: "prog-bsit",
				code: "BSIT",
				name: "BS Information Technology",
				departmentId: "dept-cite",
			};
		}
		if (id === "prog-bsn") {
			return {
				id: "prog-bsn",
				code: "BSN",
				name: "BS Nursing",
				departmentId: "dept-health",
			};
		}
		return null;
	},
	async findCourse(id) {
		if (id === "course-bsit-1") {
			return {
				id: "course-bsit-1",
				code: "IT 101",
				title: "Intro to Computing",
				programId: "prog-bsit",
			};
		}
		if (id === "course-bsn-1") {
			return {
				id: "course-bsn-1",
				code: "NCM 101",
				title: "Foundations of Nursing",
				programId: "prog-bsn",
			};
		}
		return null;
	},
	async findInstructorInProgram(instructorId, programId) {
		if (instructorId === "user-fac-1") {
			return {
				id: "user-fac-1",
				name: "Prof. Alan Turing",
				programId: "prog-bsit",
				teachesInProgram: programId === "prog-bsit",
			};
		}
		if (instructorId === "user-fac-other") {
			return {
				id: "user-fac-other",
				name: "Prof. Florence",
				programId: "prog-bsn",
				teachesInProgram: programId === "prog-bsn",
			};
		}
		return null;
	},
};

const FACULTY_1: ScopedNarrativeCaller = {
	id: "user-fac-1",
	name: "Prof. Alan Turing",
	role: "faculty",
	programId: "prog-bsit",
	departmentId: "dept-cite",
};

const CHAIR_BSIT: ScopedNarrativeCaller = {
	id: "user-chair-1",
	name: "Dr. Chair",
	role: "program_chair",
	programId: "prog-bsit",
	departmentId: "dept-cite",
};

const DEAN_CITE: ScopedNarrativeCaller = {
	id: "user-dean-1",
	name: "Dr. Dean",
	role: "dean",
	programId: null,
	departmentId: "dept-cite",
};

const AQAU_USER: ScopedNarrativeCaller = {
	id: "user-aqau-1",
	name: "AQAU Officer",
	role: "aqau",
};

const VPAA_USER: ScopedNarrativeCaller = {
	id: "user-vpaa-1",
	name: "VPAA",
	role: "vpaa",
};

describe("resolveScopedNarrativeScope", () => {
	it("allows faculty only on their own assigned classSectionId and forces section scope", async () => {
		const resolved = await resolveScopedNarrativeScope(
			FACULTY_1,
			{ termId: "term-1", classSectionId: "sec-fac1" },
			DEPS,
		);
		expect(resolved.scopeLevel).toBe("section");
		expect(resolved.classSectionId).toBe("sec-fac1");
		expect(resolved.programId).toBe("prog-bsit");
		expect(resolved.courseId).toBe("course-bsit-1");
		expect(resolved.instructorId).toBe("user-fac-1");
		expect(resolved.courseCode).toBe("IT 101");
		expect(resolved.instructorName).toBe("Prof. Alan Turing");
	});

	it("allows faculty without classSectionId as a term-wide self scope", async () => {
		const resolved = await resolveScopedNarrativeScope(
			FACULTY_1,
			{ termId: "term-1" },
			DEPS,
		);
		expect(resolved.scopeLevel).toBe("program");
		expect(resolved.classSectionId).toBeUndefined();
		expect(resolved.programId).toBe("prog-bsit");
		expect(resolved.instructorId).toBe("user-fac-1");
		expect(resolved.instructorName).toBe("Prof. Alan Turing");
		expect(resolved.programCode).toBe("BSIT");
	});

	it("blocks faculty term-wide tampering with another instructor/program/course", async () => {
		await expect(
			resolveScopedNarrativeScope(
				FACULTY_1,
				{ termId: "term-1", instructorId: "user-fac-2" },
				DEPS,
			),
		).rejects.toThrow(RoleAccessForbiddenError);

		await expect(
			resolveScopedNarrativeScope(
				FACULTY_1,
				{ termId: "term-1", programId: "prog-bsn" },
				DEPS,
			),
		).rejects.toThrow(UnitScopeError);

		await expect(
			resolveScopedNarrativeScope(
				FACULTY_1,
				{ termId: "term-1", courseId: "course-bsn-1" },
				DEPS,
			),
		).rejects.toThrow(UnitScopeError);
	});

	it("blocks faculty term-wide scope without a program on file", async () => {
		await expect(
			resolveScopedNarrativeScope(
				{ ...FACULTY_1, programId: null },
				{ termId: "term-1" },
				DEPS,
			),
		).rejects.toThrow(RoleAccessForbiddenError);
	});

	it("blocks faculty querying another instructor's classSectionId", async () => {
		await expect(
			resolveScopedNarrativeScope(
				FACULTY_1,
				{ termId: "term-1", classSectionId: "sec-fac2" },
				DEPS,
			),
		).rejects.toThrow(RoleAccessForbiddenError);
	});

	it("blocks faculty tampering with another instructorId or another programId", async () => {
		await expect(
			resolveScopedNarrativeScope(
				FACULTY_1,
				{
					termId: "term-1",
					classSectionId: "sec-fac1",
					instructorId: "user-fac-2",
				},
				DEPS,
			),
		).rejects.toThrow(RoleAccessForbiddenError);

		await expect(
			resolveScopedNarrativeScope(
				FACULTY_1,
				{
					termId: "term-1",
					classSectionId: "sec-fac1",
					programId: "prog-bsn",
				},
				DEPS,
			),
		).rejects.toThrow(UnitScopeError);
	});

	it("allows program_chair within assigned programId and supports course/instructor drilldown", async () => {
		const resolved = await resolveScopedNarrativeScope(
			CHAIR_BSIT,
			{
				termId: "term-1",
				programId: "prog-bsit",
				courseId: "course-bsit-1",
				instructorId: "user-fac-1",
			},
			DEPS,
		);
		expect(resolved.scopeLevel).toBe("program");
		expect(resolved.programId).toBe("prog-bsit");
		expect(resolved.courseId).toBe("course-bsit-1");
		expect(resolved.instructorId).toBe("user-fac-1");
	});

	it("blocks program_chair from unscoped institutional narrative or other programs", async () => {
		await expect(
			resolveScopedNarrativeScope(CHAIR_BSIT, { termId: "term-1" }, DEPS),
		).rejects.toThrow(RoleAccessForbiddenError);

		await expect(
			resolveScopedNarrativeScope(
				CHAIR_BSIT,
				{ termId: "term-1", programId: "prog-bsn" },
				DEPS,
			),
		).rejects.toThrow(UnitScopeError);

		await expect(
			resolveScopedNarrativeScope(
				CHAIR_BSIT,
				{
					termId: "term-1",
					programId: "prog-bsit",
					courseId: "course-bsn-1",
				},
				DEPS,
			),
		).rejects.toThrow(UnitScopeError);
	});

	it("requires programId for dean and aqau; leaves unscoped calls strictly VPAA-only", async () => {
		await expect(
			resolveScopedNarrativeScope(DEAN_CITE, { termId: "term-1" }, DEPS),
		).rejects.toThrow(RoleAccessForbiddenError);

		await expect(
			resolveScopedNarrativeScope(
				DEAN_CITE,
				{ termId: "term-1", programId: "prog-bsn" },
				DEPS,
			),
		).rejects.toThrow(UnitScopeError);

		const deanOk = await resolveScopedNarrativeScope(
			DEAN_CITE,
			{ termId: "term-1", programId: "prog-bsit" },
			DEPS,
		);
		expect(deanOk.scopeLevel).toBe("program");

		await expect(
			resolveScopedNarrativeScope(AQAU_USER, { termId: "term-1" }, DEPS),
		).rejects.toThrow(RoleAccessForbiddenError);

		const aqauOk = await resolveScopedNarrativeScope(
			AQAU_USER,
			{ termId: "term-1", programId: "prog-bsn" },
			DEPS,
		);
		expect(aqauOk.scopeLevel).toBe("program");

		const vpaaUnscoped = await resolveScopedNarrativeScope(
			VPAA_USER,
			{ termId: "term-1" },
			DEPS,
		);
		expect(vpaaUnscoped.scopeLevel).toBe("institution");
	});
});

describe("assertNoForbiddenStudentKeys", () => {
	it("rejects nested student identifiers", () => {
		expect(() =>
			assertNoForbiddenStudentKeys({
				outcomes: [{ outcome_code: "CLO1", student_name: "Alice" }],
			}),
		).toThrow(ForbiddenPiiPayloadError);
		expect(() =>
			assertNoForbiddenStudentKeys({ students: [{ id: "2024-0001" }] }),
		).toThrow(ForbiddenPiiPayloadError);
	});

	it("accepts clean aggregate facts payloads", () => {
		expect(() =>
			assertNoForbiddenStudentKeys({
				program_code: "BSIT",
				course_code: "IT 101",
				counts: { enrolled_count: 40, assessed_count: 38 },
				outcomes: [
					{
						outcome_type: "CLO",
						outcome_code: "CLO1",
						composite_pct: 74.5,
					},
				],
			}),
		).not.toThrow();
	});
});

describe("ScopedNarrativeService & HTTP 403/200 boundary", () => {
	it("returns validated advisory summary for valid faculty and program_chair scopes", async () => {
		let capturedPayload: unknown = null;
		const service = new ScopedNarrativeService(
			async (payload) => {
				capturedPayload = payload;
				return {
					status: "ok",
					summary: "IT 101 CLO2 shows strong lab alignment.",
					recommendations: [
						{
							problem: "CLO1 below 70% threshold",
							evidence_fact_ids: ["fact_outcome_1"],
							existing_intervention_assessment: null,
							proposed_additions: "Add guided formative lab walkthroughs.",
							responsible_role: "Faculty",
							timeline: "Next cycle",
							success_indicator: "CLO1 attainment >= 70%",
							target: 70,
							verification_method: "Direct rubric scores",
						},
					],
					possible_contributing_factors: [
						{
							hypothesis: "Insufficient guided lab practice before finals.",
							root_cause_category: "Instructional Delivery",
							evidence_fact_ids: ["fact_outcome_1"],
						},
					],
					pattern: null,
					data_limitations: [],
					missing_sections: ["cqi_entries"],
					facts_used: [],
					provenance: { model: "mock-gemini" },
					error: null,
					reason: null,
				};
			},
			DEPS,
			async (scope) => ({
				program_code: scope.programCode,
				course_code: scope.courseCode,
				instructor_name: scope.instructorName,
				program_term: {
					program_code: scope.programCode,
					program_name: scope.programName,
					term_label: "2026-2027 1",
					academic_year: "2026-2027",
				},
				counts: { enrolled_count: 35, assessed_count: 35 },
				outcomes: [
					{
						outcome_type: "CLO",
						program_code: scope.programCode,
						course_code: scope.courseCode,
						outcome_code: "CLO1",
						target_pct: 70,
						composite_pct: 68.2,
						is_complete: true,
						status: "NOT MET",
					},
				],
				cqi_entries: [],
			}),
		);

		const facRes = await service.generate(FACULTY_1, {
			termId: "term-1",
			classSectionId: "sec-fac1",
		});
		expect(facRes.status).toBe("ok");
		expect(facRes.scopeLevel).toBe("section");
		expect(facRes.narrative?.humanReviewRequired).toBe(true);
		expect(facRes.narrative?.summary).toContain("IT 101");
		expect(capturedPayload).toBeTruthy();

		const chairRes = await service.generate(CHAIR_BSIT, {
			termId: "term-1",
			programId: "prog-bsit",
		});
		expect(chairRes.status).toBe("ok");
		expect(chairRes.scopeLevel).toBe("program");

		const termFacRes = await service.generate(FACULTY_1, { termId: "term-1" });
		expect(termFacRes.status).toBe("ok");
		expect(termFacRes.scopeLevel).toBe("program");
		expect(termFacRes.scopeLabel).toContain("Instructor-scoped");
	});

	it("mounts POST /reports/scoped-narrative returning 403 for cross-scope and 403 for unauthenticated-style role rejections", async () => {
		// Verify controller handles RoleAccessForbiddenError -> 403
		const app = new Elysia().use(authPlugin).use(reportsPlugin);

		// Inject a fake session user by directly exercising the error handler via a thin test plugin
		const scopedRouteApp = new Elysia()
			.derive(() => ({ user: FACULTY_1 as unknown }))
			.use(reportsPlugin);

		// NOTE: term-wide faculty scope is allowed, but another instructorId is refused (403) before any DB payload lookup.
		const missingSectionRes = await scopedRouteApp.handle(
			new Request("http://localhost/reports/scoped-narrative", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ termId: "term-1", instructorId: "user-fac-2" }),
			}),
		);
		expect(missingSectionRes.status).toBe(403);

		// Program chair omitting programId -> 403
		const chairRouteApp = new Elysia()
			.derive(() => ({ user: CHAIR_BSIT as unknown }))
			.use(reportsPlugin);
		const chairUnscopedRes = await chairRouteApp.handle(
			new Request("http://localhost/reports/scoped-narrative", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ termId: "term-1" }),
			}),
		);
		expect(chairUnscopedRes.status).toBe(403);
		void app;
	});
});
