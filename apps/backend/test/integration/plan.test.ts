import { describe, expect, it } from "bun:test";

import { ApprovalForbiddenError } from "@lib/forms/approval-routes";
import { prisma } from "@lib/prisma";
import { unitScopeOf } from "@lib/unit-scope";
import { isDbReachable } from "@test/helpers/db-gate";
import { submissionService } from "@v1/forms/service";
import { MissingRationaleError, TargetBelowFloorError } from "@v1/plan/compute";
import {
	assessmentBudgetService,
	assessmentCalendarService,
	curriculumMapService,
	PlanTemplateProtectedError,
	PloDuplicateError,
	PloInUseError,
	PloNotFoundError,
	PloSourceNotFoundError,
	ploService,
	targetSettingMatrixService,
} from "@v1/plan/service";

const db = await isDbReachable();

const IDS = {
	department: "it-plan-dept",
	program: "it-plan-prog",
	term: "it-plan-term",
	user: "it-plan-user",
	/** Second account for approval steps — the owner may never sign their own row. */
	approver: "it-plan-approver",
	plo1: "it-plan-plo-1",
	plo2: "it-plan-plo-2",
};

const PLAN_FORM_CODES = [
	"curriculum_map",
	"assessment_calendar",
	"target_setting_matrix",
	"assessment_budget",
];

async function seedAcademicChain() {
	await prisma.department.create({
		data: {
			id: IDS.department,
			name: "Integration PLAN Dept",
			code: "IT-PLAN",
		},
	});
	await prisma.program.create({
		data: {
			id: IDS.program,
			departmentId: IDS.department,
			name: "Integration Test PLAN Program",
			code: "IT-PLAN-PROG",
		},
	});
	await prisma.academicTerm.create({
		data: {
			id: IDS.term,
			schoolYear: "2096-2097",
			semester: "1st",
			isActive: false,
		},
	});
	await prisma.plo.create({
		data: {
			id: IDS.plo1,
			programId: IDS.program,
			code: "ITPLAN-PLO1",
			description: "PLAN integration PLO 1",
			targetAttainmentPct: 70,
		},
	});
	await prisma.plo.create({
		data: {
			id: IDS.plo2,
			programId: IDS.program,
			code: "ITPLAN-PLO2",
			description: "PLAN integration PLO 2",
			targetAttainmentPct: 70,
		},
	});
	await prisma.user.create({
		data: {
			id: IDS.user,
			name: "PLAN User",
			email: "plan@obelisktest.local",
		},
	});
	await prisma.user.create({
		data: {
			id: IDS.approver,
			name: "PLAN VPAA",
			email: "plan-vpaa@obelisktest.local",
			role: "vpaa",
		},
	});
}

/** Clears any rows left over by an aborted earlier run (timeouts skip `finally`). */
async function resetPlanData() {
	await prisma.formSubmission.deleteMany({
		where: {
			formType: { code: { in: PLAN_FORM_CODES } },
			programId: IDS.program,
		},
	});
	await prisma.auditLog.deleteMany({
		where: { moduleAffected: "plan", userId: IDS.user },
	});
	await prisma.plo.deleteMany({ where: { programId: IDS.program } });
	await prisma.academicTerm.deleteMany({ where: { id: IDS.term } });
	await prisma.program.deleteMany({ where: { id: IDS.program } });
	await prisma.department.deleteMany({ where: { id: IDS.department } });
	await prisma.user.deleteMany({
		where: { id: { in: [IDS.user, IDS.approver] } },
	});
	await prisma.formType.deleteMany({
		where: { code: { in: PLAN_FORM_CODES } },
	});
}

async function cleanup(draftIds: string[]) {
	await prisma.auditLog.deleteMany({
		where: { moduleAffected: "plan", userId: IDS.user },
	});
	await prisma.formSubmission.deleteMany({ where: { id: { in: draftIds } } });
}

describe.skipIf(!db)("PLAN-phase setup forms (integration)", () => {
	it("exit check: all four PLAN forms initialize, save, protect templates, and compute rollups", async () => {
		await resetPlanData();
		await seedAcademicChain();
		const draftIds: string[] = [];
		try {
			// --- curriculum_map ------------------------------------------------
			const cm = await curriculumMapService.init(
				IDS.program,
				IDS.term,
				IDS.user,
			);
			draftIds.push(cm.draft.id);
			expect(cm.payload.directoryRows).toHaveLength(0);

			const cmSaved = await curriculumMapService.save(cm.draft.id, IDS.user, {
				header: { programTitle: "BS IT", revisionNumber: "Rev. 1" },
				plos: [
					{
						ploCode: "ITPLAN-PLO1",
						statement: "PLAN integration PLO 1",
						evidenceSources: ["exam", "rubric"],
						dStageCourse: "IT 401",
						validationStatus: "confirmed",
					},
					{
						ploCode: "ITPLAN-PLO2",
						statement: "PLAN integration PLO 2",
						evidenceSources: ["portfolio"],
					},
				],
				courses: [
					{
						yearLevel: 1,
						courseCode: "IT 101",
						courseTitle: "Intro to Computing",
						cells: [{ ploCode: "ITPLAN-PLO2", stage: "i" }],
					},
					{
						yearLevel: 4,
						courseCode: "IT 401",
						courseTitle: "Capstone",
						cells: [{ ploCode: "ITPLAN-PLO1", stage: "d", cloCodes: "CLO3" }],
					},
				],
			});
			expect(cmSaved.directoryRows).toHaveLength(2);
			expect(cmSaved.directoryRows[0].ploId).toBe(IDS.plo1);
			expect(cmSaved.courseRows).toHaveLength(2);
			expect(cmSaved.coverageCheck).toEqual({
				"ITPLAN-PLO1": true,
				"ITPLAN-PLO2": false,
			});
			expect(cmSaved.header).toMatchObject({ programTitle: "BS IT" });

			// The approval screen's justification reads the cells back out of
			// the DB (they never land in formData): I-P-D coverage counts plus
			// the PLO that still has no D-stage course (testing_results §2).
			const cmEvidence = await submissionService.evidence(cm.draft.id, {
				id: IDS.user,
				role: "faculty",
			});
			expect(cmEvidence.justification).toMatchObject({
				kind: "curriculum_map",
				coverage: { i: 1, p: 0, d: 1, unstaged: 0, courses: 2 },
				uncoveredPlos: ["ITPLAN-PLO2"],
			});
			expect(cmEvidence.justification?.notes[0]).toBe(
				"2 courses · 2 mapped cells — 1 Introduction, 0 Proficiency, 1 Demonstration, 0 unstaged.",
			);
			expect(cmEvidence.justification?.notes[1]).toContain("ITPLAN-PLO2");
			// NOTE: no Bloom's source exists for a curriculum map — rows stay empty.
			expect(cmEvidence.justification?.rows).toEqual([]);

			const cmAudit = await prisma.auditLog.findFirst({
				where: { action: "curriculum_map.saved", targetRecordId: cm.draft.id },
			});
			expect(auditLogged(cmAudit)).toBe(true);

			// --- assessment_calendar -------------------------------------------
			const cal = await assessmentCalendarService.init(
				IDS.program,
				IDS.term,
				IDS.user,
			);
			draftIds.push(cal.draft.id);
			// 9 Semester 1 + 8 Annual/Sem2 institutional template rows.
			expect(cal.payload.events).toHaveLength(17);
			expect(cal.payload.events.filter((e) => e.isTemplate)).toHaveLength(17);
			expect(cal.payload.events[0].templateKey).toBe("pac_convening");

			// Template dates are editable...
			const pacEvent = cal.payload.events.find(
				(e) => e.templateKey === "pac_convening",
			);
			if (!pacEvent) throw new Error("pac_convening template not seeded");
			const pacEventId = pacEvent.id;
			const calEdited = await assessmentCalendarService.save(
				cal.draft.id,
				IDS.user,
				{
					header: { dateApprovedByDean: "2026-06-01" },
					events: [
						{
							id: pacEventId,
							section: "semester1",
							periodWeeks: "June 1 - July 15",
							responsibleParty: "PAC Chair",
						},
					],
				},
			);
			expect(calEdited.events.find((e) => e.id === pacEventId)).toMatchObject({
				periodWeeks: "June 1 - July 15",
			});

			// ...but never deletable.
			await expect(
				assessmentCalendarService.save(cal.draft.id, IDS.user, {
					events: [],
					removeEventIds: [pacEventId],
				}),
			).rejects.toThrow(PlanTemplateProtectedError);

			// Program-specific rows are fully free-form.
			const calWithExtra = await assessmentCalendarService.save(
				cal.draft.id,
				IDS.user,
				{
					events: [
						{
							section: "program_specific",
							activity: "Local accreditation mock visit",
							cohortYears: [4],
						},
					],
				},
			);
			const extra = calWithExtra.events.find((e) => !e.isTemplate);
			if (!extra) throw new Error("program-specific event not created");
			expect(extra.activity).toBe("Local accreditation mock visit");
			const calAfterRemove = await assessmentCalendarService.save(
				cal.draft.id,
				IDS.user,
				{ events: [], removeEventIds: [extra.id] },
			);
			expect(calAfterRemove.events).toHaveLength(17);
			expect(calAfterRemove.header).toMatchObject({
				dateApprovedByDean: "2026-06-01",
			});

			// --- target_setting_matrix ------------------------------------------
			const tsm = await targetSettingMatrixService.init(
				IDS.program,
				IDS.term,
				IDS.user,
			);
			draftIds.push(tsm.draft.id);
			// One seeded row per program PLO at the 70% default.
			expect(tsm.payload.ploRows).toHaveLength(2);
			for (const row of tsm.payload.ploRows) {
				expect(row.targets).toEqual([70, 70, 70, 70]);
			}
			expect(tsm.payload.programPloAvg).toEqual([70, 70, 70, 70]);

			await expect(
				targetSettingMatrixService.save(tsm.draft.id, IDS.user, {
					ploRows: [
						{
							ploCode: "ITPLAN-PLO1",
							y1TargetPct: 65,
							y2TargetPct: 70,
							y3TargetPct: 70,
							y4TargetPct: 70,
						},
					],
					courseRows: [],
				}),
			).rejects.toThrow(TargetBelowFloorError);

			await expect(
				targetSettingMatrixService.save(tsm.draft.id, IDS.user, {
					ploRows: [
						{
							ploCode: "ITPLAN-PLO1",
							y1TargetPct: 75,
							y2TargetPct: 70,
							y3TargetPct: 70,
							y4TargetPct: 70,
						},
					],
					courseRows: [],
				}),
			).rejects.toThrow(MissingRationaleError);

			const tsmSaved = await targetSettingMatrixService.save(
				tsm.draft.id,
				IDS.user,
				{
					header: { priorYearProgramPloAvg: 72.5 },
					ploRows: [
						{
							ploCode: "ITPLAN-PLO1",
							statement: "PLAN integration PLO 1",
							y1TargetPct: 74,
							y2TargetPct: 75,
							y3TargetPct: 76,
							y4TargetPct: 77,
							rationale: "Consistently strong cohort history",
						},
						{
							ploCode: "ITPLAN-PLO2",
							y1TargetPct: 70,
							y2TargetPct: 71,
							y3TargetPct: 72,
							y4TargetPct: 73,
							rationale: "Improving indirect survey trend",
						},
					],
					courseRows: [
						{
							courseCode: "IT 101",
							courseTitle: "Intro to Computing",
							cloCode: "CLO1",
							y1TargetPct: 72,
							notes: "Gateway course",
						},
					],
				},
			);
			expect(tsmSaved.ploRows[0].targets).toEqual([74, 75, 76, 77]);
			expect(tsmSaved.programPloAvg).toEqual([72, 73, 74, 75]);
			expect(tsmSaved.courseRows[0].targets).toEqual([72, null, null, null]);
			expect(tsmSaved.header).toMatchObject({
				priorYearProgramPloAvg: 72.5,
			});
			// NOTE: filed view/PDF read formData — rows must be snapshotted there.
			const tsmFiled = await prisma.formSubmission.findUniqueOrThrow({
				where: { id: tsm.draft.id },
				select: { formData: true },
			});
			const tsmData = tsmFiled.formData as {
				ploRows?: Array<Record<string, unknown>>;
				courseRows?: Array<Record<string, unknown>>;
				programPloAvg?: Record<string, unknown>;
			};
			expect(tsmData.ploRows?.[0]).toMatchObject({
				ploCode: "ITPLAN-PLO1",
				y1TargetPct: 74,
				y4TargetPct: 77,
			});
			expect(tsmData.courseRows?.[0]).toMatchObject({ cloCode: "CLO1" });
			expect(tsmData.programPloAvg).toEqual({ y1: 72, y2: 73, y3: 74, y4: 75 });

			// --- assessment_budget ----------------------------------------------
			const budget = await assessmentBudgetService.init(
				IDS.program,
				IDS.term,
				IDS.user,
			);
			draftIds.push(budget.draft.id);
			// The 12 fixed line items grouped by PDCA phase.
			expect(budget.payload.lineItems).toHaveLength(12);
			expect(
				budget.payload.lineItems.filter((l) => l.phase === "plan"),
			).toHaveLength(2);
			expect(budget.payload.lineItems.filter((l) => l.isFixed)).toHaveLength(
				12,
			);
			expect(budget.payload.totals).toEqual({
				estimatedTotal: 0,
				approvedTotal: 0,
			});

			const calibration = budget.payload.lineItems.find(
				(l) => l.name === "Industry Practitioner Calibration",
			);
			const contingency = budget.payload.lineItems.find(
				(l) => l.name === "Contingency/Miscellaneous",
			);
			if (!calibration || !contingency) {
				throw new Error("fixed budget line items not seeded");
			}
			const budgetSaved = await assessmentBudgetService.save(
				budget.draft.id,
				IDS.user,
				{
					header: {
						totalBudgetRequested: 50000,
						vpaaName: "Dr. VPAA",
					},
					lineItems: [
						{
							id: calibration.id,
							estimatedCost: 15000,
							approvedCost: 12000,
							source: "vpaa",
							notes: "Semester calibration workshop",
						},
						{
							phase: "act",
							name: "Program-specific rubric printing",
							estimatedCost: 2000,
							approvedCost: 1800,
							source: "dean",
						},
					],
				},
			);
			expect(budgetSaved.totals).toEqual({
				estimatedTotal: 17000,
				approvedTotal: 13800,
			});
			expect(budgetSaved.header).toMatchObject({
				totalBudgetRequested: 50000,
			});
			// NOTE: filed view/PDF read formData — line items must be snapshotted there.
			const budgetFiled = await prisma.formSubmission.findUniqueOrThrow({
				where: { id: budget.draft.id },
				select: { formData: true },
			});
			const budgetData = budgetFiled.formData as {
				lineItems?: Array<Record<string, unknown>>;
				totals?: Record<string, unknown>;
			};
			expect(
				budgetData.lineItems?.find(
					(l) => l.name === "Program-specific rubric printing",
				),
			).toMatchObject({ phase: "act", source: "dean", estimatedCost: 2000 });
			expect(budgetData.totals).toEqual({
				estimatedTotal: 17000,
				approvedTotal: 13800,
			});

			// Fixed line items cannot be removed.
			await expect(
				assessmentBudgetService.save(budget.draft.id, IDS.user, {
					lineItems: [],
					removeLineItemIds: [contingency.id],
				}),
			).rejects.toThrow(PlanTemplateProtectedError);

			// Extra program-specific rows can be removed again.
			const extraLine = budgetSaved.lineItems.find(
				(l) => l.name === "Program-specific rubric printing",
			);
			if (!extraLine) throw new Error("program-specific line item not created");
			const budgetAfterRemove = await assessmentBudgetService.save(
				budget.draft.id,
				IDS.user,
				{ lineItems: [], removeLineItemIds: [extraLine.id] },
			);
			expect(budgetAfterRemove.lineItems).toHaveLength(12);
			expect(budgetAfterRemove.totals).toEqual({
				estimatedTotal: 15000,
				approvedTotal: 12000,
			});

			// --- assessment_budget → VPAA, no rung in between --------------------
			// The dean files it; the registered chain is `["vpaa"]` only, so the
			// budget lands on the VPAA's desk directly and no lower role can
			// decide it.
			const budgetSubmitted = await submissionService.submit(
				budget.draft.id,
				IDS.user,
				"dean",
			);
			expect(budgetSubmitted.status).toBe("submitted");
			expect(budgetSubmitted.currentApproverRole).toBe("vpaa");
			expect(budgetSubmitted.approvalSteps.map((s) => s.approverRole)).toEqual([
				"vpaa",
			]);

			await expect(
				submissionService.decide(
					budget.draft.id,
					"vpaa",
					IDS.approver,
					"aqau",
					{ decision: "approved" },
				),
			).rejects.toThrow(ApprovalForbiddenError);

			const budgetApproved = await submissionService.decide(
				budget.draft.id,
				"vpaa",
				IDS.approver,
				"vpaa",
				{ decision: "approved" },
			);
			expect(budgetApproved.status).toBe("approved");
			expect(budgetApproved.currentApproverRole).toBeNull();

			// --- shared lifecycle -------------------------------------------------
			// Re-initializing reuses the same active draft instead of duplicating.
			const again = await curriculumMapService.init(
				IDS.program,
				IDS.term,
				IDS.user,
			);
			expect(again.draft.id).toBe(cm.draft.id);

			const audits = await prisma.auditLog.count({
				where: { moduleAffected: "plan", userId: IDS.user },
			});
			expect(audits).toBeGreaterThan(0);
		} finally {
			await cleanup(draftIds);
		}
	}, 60000);

	it("PLO entity CRUD: create, list, update, and guarded delete", async () => {
		await resetPlanData();
		await seedAcademicChain();
		try {
			// --- list (seeded rows, ordered by code) ---------------------------
			// `IDS.user` is a plain pre-onboarding account (role `user` →
			// institution-wide) — PLO listing takes the caller's unit explicitly.
			const initial = await ploService.list(
				IDS.program,
				unitScopeOf({ id: IDS.user, role: "user" }),
			);
			expect(initial.map((p) => p.code)).toEqual([
				"ITPLAN-PLO1",
				"ITPLAN-PLO2",
			]);
			expect(initial[0].targetAttainmentPct).toBe(70);

			// --- create --------------------------------------------------------
			const created = await ploService.create(
				{
					programId: IDS.program,
					code: "ITPLAN-PLO3",
					description: "PLAN integration PLO 3",
					targetAttainmentPct: 75,
				},
				IDS.user,
			);
			expect(created.programId).toBe(IDS.program);
			expect(created.targetAttainmentPct).toBe(75);

			// Default target lands on the 70% floor.
			const defaulted = await ploService.create(
				{ programId: IDS.program, code: "ITPLAN-PLO4", description: "4th" },
				IDS.user,
			);
			expect(defaulted.targetAttainmentPct).toBe(70);

			// Duplicate code within the program is rejected.
			await expect(
				ploService.create(
					{
						programId: IDS.program,
						code: "ITPLAN-PLO3",
						description: "duplicate",
					},
					IDS.user,
				),
			).rejects.toThrow(PloDuplicateError);

			// Target below the 70% institutional hard floor is rejected.
			await expect(
				ploService.create(
					{
						programId: IDS.program,
						code: "ITPLAN-PLO5",
						description: "below floor",
						targetAttainmentPct: 69,
					},
					IDS.user,
				),
			).rejects.toThrow(TargetBelowFloorError);

			// Unknown program is rejected.
			await expect(
				ploService.create(
					{ programId: "it-plan-missing", code: "X", description: "x" },
					IDS.user,
				),
			).rejects.toThrow(PloSourceNotFoundError);

			const createdAudit = await prisma.auditLog.findFirst({
				where: { action: "plo.created", targetRecordId: created.id },
			});
			expect(auditLogged(createdAudit)).toBe(true);

			// --- update --------------------------------------------------------
			const updated = await ploService.update(
				created.id,
				{ description: "Revised statement", targetAttainmentPct: 80 },
				IDS.user,
			);
			expect(updated.description).toBe("Revised statement");
			expect(updated.targetAttainmentPct).toBe(80);

			// Code uniqueness and the floor are re-checked on patch.
			await expect(
				ploService.update(created.id, { code: "ITPLAN-PLO1" }, IDS.user),
			).rejects.toThrow(PloDuplicateError);
			await expect(
				ploService.update(created.id, { targetAttainmentPct: 65 }, IDS.user),
			).rejects.toThrow(TargetBelowFloorError);
			await expect(
				ploService.update("it-plan-missing", { description: "x" }, IDS.user),
			).rejects.toThrow(PloNotFoundError);

			const updatedAudit = await prisma.auditLog.findFirst({
				where: { action: "plo.updated", targetRecordId: created.id },
			});
			expect(auditLogged(updatedAudit)).toBe(true);

			// --- guarded delete ------------------------------------------------
			// A mapped PLO cannot be deleted...
			await prisma.course.create({
				data: {
					id: "it-plan-course",
					programId: IDS.program,
					code: "ITPLAN 101",
					title: "Intro to Computing",
				},
			});
			await prisma.clo.create({
				data: {
					id: "it-plan-clo",
					courseId: "it-plan-course",
					code: "CLO1",
					description: "Test CLO",
				},
			});
			await prisma.cloToPloMap.create({
				data: { id: "it-plan-map", cloId: "it-plan-clo", ploId: created.id },
			});
			await expect(ploService.delete(created.id, IDS.user)).rejects.toThrow(
				PloInUseError,
			);

			// ...until unmapped, then it deletes cleanly.
			await prisma.cloToPloMap.delete({ where: { id: "it-plan-map" } });
			await ploService.delete(created.id, IDS.user);
			expect(
				await prisma.plo.findUnique({ where: { id: created.id } }),
			).toBeNull();
			expect(
				await prisma.plo.findUnique({ where: { id: defaulted.id } }),
			).not.toBeNull();

			const deletedAudit = await prisma.auditLog.findFirst({
				where: { action: "plo.deleted", targetRecordId: created.id },
			});
			expect(auditLogged(deletedAudit)).toBe(true);

			await expect(
				ploService.delete("it-plan-missing", IDS.user),
			).rejects.toThrow(PloNotFoundError);
		} finally {
			await cleanup([]);
		}
	}, 60000);
});

function auditLogged(row: unknown): boolean {
	return row !== null;
}
