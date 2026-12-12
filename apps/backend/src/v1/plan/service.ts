import { codeOrder } from "@lib/code-order";
import { registerApprovalEffect } from "@lib/forms/approval-effects";
import {
	curriculumJustification,
	registerJustification,
} from "@lib/forms/justification";
import { EDITABLE_STATUSES } from "@lib/forms/state-machine";
import { prisma } from "@lib/prisma";
import {
	assertProgramInScope,
	assertTargetInScope,
	submissionUnitWhere,
	type UnitScope,
	unitScopeForUser,
} from "@lib/unit-scope";
import type {
	CurriculumValidationStatus,
	IpdStage,
	Prisma,
} from "@prisma/generated/prisma/client";
import { submissionService } from "@v1/forms/service";

import {
	assertPloTargetsValid,
	budgetTotals,
	coverageCheck,
	programPloAverages,
	TargetBelowFloorError,
} from "./compute";
import type {
	AssessmentBudgetPayload,
	AssessmentCalendarPayload,
	CloDto,
	CloToPloMapDto,
	CloToPloMapInput,
	CreatePlo,
	CreatePloProposal,
	CurriculumMapPayload,
	PeoDto,
	PlanSubmissionListItem,
	PloDto,
	PloEntityDto,
	PloProposalDto,
	PloToPeoMapDto,
	SaveAssessmentBudget,
	SaveAssessmentCalendar,
	SaveCurriculumMap,
	SaveTargetSettingMatrix,
	TargetSettingMatrixPayload,
	UpdateCloToPloMap,
	UpdatePlo,
} from "./model";

const CURRICULUM_MAP_CODE = "curriculum_map";
const CALENDAR_CODE = "assessment_calendar";
const TARGET_MATRIX_CODE = "target_setting_matrix";
const BUDGET_CODE = "assessment_budget";
const PLO_MANAGEMENT_CODE = "plo_management";

const FORM_TYPES = {
	[PLO_MANAGEMENT_CODE]: {
		name: "Program Learning Outcome",
		sequenceNo: 2,
	},
	[CURRICULUM_MAP_CODE]: {
		name: "CLO-PLO Curriculum Map",
		sequenceNo: 1,
	},
	[CALENDAR_CODE]: {
		name: "Assessment Calendar with Cohort Tracking Milestones",
		sequenceNo: 3,
	},
	[TARGET_MATRIX_CODE]: {
		name: "Target-Setting Matrix",
		sequenceNo: 4,
	},
	[BUDGET_CODE]: {
		name: "Approved Assessment Budget",
		sequenceNo: 6,
	},
} as const;

// --- Seeded template content ---------------------------------------------------

const SEMESTER1_TEMPLATES: Array<[string, string, string]> = [
	["pac_convening", "June-July", "PAC convening and assessment planning"],
	["syllabi_finalization", "June-July", "OBE syllabi finalization"],
	["orientation", "Weeks 1-2", "Orientation and expectations setting"],
	["formative", "Weeks 3-5", "Formative assessments"],
	["midterm", "Weeks 7-9", "Midterm examinations"],
	["finals", "Weeks 15-18", "Final examinations"],
	["car_submission", "Within 10 days after term", "CAR submission per course"],
	["consolidation", "Within 4 weeks after term", "Attainment consolidation"],
	["cqi_plan", "Before next semester", "CQI action plan drafting"],
];

const ANNUAL_TEMPLATES: Array<[string, string, string]> = [
	["sem2_cycle", "Semester 2", "Semester 2 repeat assessment cycle"],
	["y3_portfolio_review", "Semester 2", "Year 3 Portfolio Review"],
	["y4_exhibition", "Semester 2", "Year 4 Portfolio Exhibition"],
	["apar", "June 30", "Annual Program Assessment Report submission"],
	["ctl", "End of academic year", "Closing-the-Loop report"],
	["institutional_review", "July 15", "Institutional Management Review"],
	[
		"alumni_employer_surveys",
		"Biennial",
		"Alumni tracer / employer survey window",
	],
	["escalation", "30 days after deadline", "Escalation for overdue forms"],
];

const FIXED_BUDGET_ITEMS: Array<{
	name: string;
	phase: "plan" | "do" | "check" | "act";
}> = [
	{ name: "Industry Practitioner Calibration", phase: "plan" },
	{ name: "Stakeholder Consultation", phase: "plan" },
	{ name: "Student Exit Survey admin", phase: "do" },
	{ name: "CLO Perception Survey", phase: "do" },
	{ name: "Portfolio Exhibition", phase: "do" },
	{ name: "Peer Observation support", phase: "do" },
	{ name: "Capstone Panel honoraria", phase: "do" },
	{ name: "Survey tabulation", phase: "check" },
	{ name: "Alumni Tracer", phase: "check" },
	{ name: "Employer Survey", phase: "check" },
	{ name: "CQI planning support", phase: "act" },
	{ name: "Contingency/Miscellaneous", phase: "act" },
];

const MIN_ATTAINMENT_PCT = 70;
const DEFAULT_TARGET = MIN_ATTAINMENT_PCT;

// --- Errors ---------------------------------------------------------------------

export class PlanSubmissionNotFoundError extends Error {
	constructor(id: string) {
		super(`PLAN submission '${id}' not found`);
		this.name = "PlanSubmissionNotFoundError";
	}
}

export class PlanSourceNotFoundError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "PlanSourceNotFoundError";
	}
}

export class PlanInvalidEditError extends Error {
	constructor(form: string) {
		super(
			`${form} content may only be edited while the submission is draft or returned.`,
		);
		this.name = "PlanInvalidEditError";
	}
}

export class PlanTemplateProtectedError extends Error {
	constructor(form: string) {
		super(`${form} template rows cannot be deleted.`);
		this.name = "PlanTemplateProtectedError";
	}
}

// --- Shared helpers ---------------------------------------------------------------

async function ensurePlanFormType(
	code: keyof typeof FORM_TYPES,
): Promise<string> {
	const existing = await prisma.formType.findUnique({
		where: { code },
		select: { id: true },
	});
	if (existing) return existing.id;

	const meta = FORM_TYPES[code];
	try {
		const created = await prisma.formType.create({
			data: {
				id: crypto.randomUUID(),
				code,
				name: meta.name,
				pdcaStage: "PLAN",
				sequenceNo: meta.sequenceNo,
			},
			select: { id: true },
		});
		return created.id;
	} catch {
		const retried = await prisma.formType.findUnique({
			where: { code },
			select: { id: true },
		});
		if (retried) return retried.id;
		throw new Error(`Failed to ensure the ${code} form type`);
	}
}

async function planAudit(
	userId: string,
	action: string,
	details: Record<string, unknown>,
): Promise<void> {
	await prisma.auditLog.create({
		data: {
			id: crypto.randomUUID(),
			userId,
			action,
			moduleAffected: "plan",
			targetRecordId:
				typeof details.targetRecordId === "string"
					? details.targetRecordId
					: null,
			details: details as Prisma.InputJsonValue,
		},
	});
}

async function mergeFormData(
	submissionId: string,
	patch: Record<string, unknown>,
): Promise<void> {
	const existing = await prisma.formSubmission.findUnique({
		where: { id: submissionId },
		select: { formData: true },
	});
	await prisma.formSubmission.update({
		where: { id: submissionId },
		data: {
			formData: {
				...((existing?.formData ?? {}) as Record<string, unknown>),
				...patch,
			} as Prisma.InputJsonValue,
		},
		select: { id: true },
	});
}

async function assertEditable(
	submissionId: string,
	form: string,
): Promise<void> {
	const submission = await prisma.formSubmission.findUnique({
		where: { id: submissionId },
		select: { status: true },
	});
	if (!submission) throw new PlanSubmissionNotFoundError(submissionId);
	if (
		!EDITABLE_STATUSES.includes(
			submission.status as (typeof EDITABLE_STATUSES)[number],
		)
	) {
		throw new PlanInvalidEditError(form);
	}
}

/** Find-or-create the single active draft for a PLAN form + program + term. */
async function ensureDraft(
	code: keyof typeof FORM_TYPES,
	programId: string,
	termId: string,
	userId: string,
): Promise<{ id: string }> {
	// NOTE: unit check before the reuse lookup — otherwise a scoped caller
	// could adopt (and then be handed the id of) another unit's open draft.
	await assertTargetInScope(await unitScopeForUser(userId), { programId });

	const formTypeId = await ensurePlanFormType(code);
	const existing = await prisma.formSubmission.findFirst({
		where: {
			formTypeId,
			programId,
			termId,
			status: { in: [...EDITABLE_STATUSES, "submitted", "approved"] },
		},
		orderBy: { createdAt: "desc" },
		select: { id: true },
	});
	if (existing) return existing;
	const created = await submissionService.create(
		{ formTypeId, programId, termId, formData: {} },
		userId,
	);
	return { id: created.id };
}

export async function listPlanSubmissions(
	formTypeCode: keyof typeof FORM_TYPES,
	opts: { unit: UnitScope; programId?: string; termId?: string },
): Promise<PlanSubmissionListItem[]> {
	// NOTE: `unit` is required, never defaulted — a missed call site is a
	// typecheck error rather than an institution-wide list.
	if (opts.programId) await assertProgramInScope(opts.unit, opts.programId);

	const formType = await prisma.formType.findUnique({
		where: { code: formTypeCode },
		select: { id: true },
	});
	if (!formType) return [];

	return prisma.formSubmission.findMany({
		where: {
			formTypeId: formType.id,
			...submissionUnitWhere(opts.unit),
			...(opts.programId ? { programId: opts.programId } : {}),
			// NOTE: term filter — dashboard charts resolve the newest submission for the picked program+term.
			...(opts.termId ? { termId: opts.termId } : {}),
		},
		orderBy: { createdAt: "desc" },
		select: {
			id: true,
			status: true,
			currentApproverRole: true,
			createdAt: true,
			updatedAt: true,
			program: { select: { code: true, name: true } },
		},
	});
}

function toNumber(value: Prisma.Decimal | number | null): number | null {
	if (value === null || value === undefined) return null;
	return Number(value);
}

// --- curriculum_map -----------------------------------------------------------------

export class CurriculumMapService {
	async init(
		programId: string,
		termId: string,
		userId: string,
	): Promise<{ draft: { id: string }; payload: CurriculumMapPayload }> {
		const program = await prisma.program.findUnique({
			where: { id: programId },
			select: { id: true },
		});
		if (!program) {
			throw new PlanSourceNotFoundError(`Program '${programId}' not found`);
		}
		const draft = await ensureDraft(
			CURRICULUM_MAP_CODE,
			programId,
			termId,
			userId,
		);
		await planAudit(userId, "curriculum_map.initialized", {
			targetRecordId: draft.id,
			programId,
			termId,
		});
		const payload = await this.get(draft.id);
		return { draft, payload };
	}

	async get(submissionId: string): Promise<CurriculumMapPayload> {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: {
				id: true,
				formType: { select: { code: true } },
				formData: true,
				directoryRows: { orderBy: { sortOrder: "asc" } },
				courseRows: {
					orderBy: [{ yearLevel: "asc" }, { sortOrder: "asc" }],
					include: { cells: { orderBy: { ploCode: "asc" } } },
				},
			},
		});
		if (!submission || submission.formType.code !== CURRICULUM_MAP_CODE) {
			throw new PlanSubmissionNotFoundError(submissionId);
		}

		return {
			formSubmissionId: submission.id,
			generatedAt: new Date().toISOString(),
			header:
				(((submission.formData ?? {}) as Record<string, unknown>)
					.header as Record<string, unknown>) ?? {},
			directoryRows: submission.directoryRows.map((row) => ({
				id: row.id,
				ploId: row.ploId,
				code: row.code,
				statement: row.statement,
				evidenceSources: row.evidenceSources,
				dStageCourse: row.dStageCourse,
				validationStatus: row.validationStatus,
			})),
			courseRows: submission.courseRows.map((row) => ({
				id: row.id,
				yearLevel: row.yearLevel,
				courseCode: row.courseCode,
				courseTitle: row.courseTitle,
				cells: row.cells.map((cell) => ({
					id: cell.id,
					ploCode: cell.ploCode,
					stage: cell.stage,
					cloCodes: cell.cloCodes,
				})),
			})),
			coverageCheck: coverageCheck(
				submission.courseRows.map((row) => ({ cells: row.cells })),
			),
		};
	}

	async save(
		submissionId: string,
		userId: string,
		body: SaveCurriculumMap,
	): Promise<CurriculumMapPayload> {
		await assertEditable(submissionId, "Curriculum map");

		const ploRows = await prisma.plo.findMany({
			select: { id: true, code: true },
		});
		const ploByCode = new Map(ploRows.map((p) => [p.code, p.id]));

		await prisma.$transaction(async (tx) => {
			await tx.ploDirectoryRow.deleteMany({
				where: { curriculumMapId: submissionId },
			});
			for (const [i, plo] of body.plos.entries()) {
				const rawStatus = plo.validationStatus?.trim();
				const validationStatus = (
					rawStatus === "confirmed" ||
					rawStatus === "pending_review" ||
					rawStatus === "needs_update"
						? rawStatus
						: "pending_review"
				) as CurriculumValidationStatus;
				await tx.ploDirectoryRow.create({
					data: {
						id: crypto.randomUUID(),
						curriculumMapId: submissionId,
						ploId: ploByCode.get(plo.ploCode) ?? null,
						code: plo.ploCode,
						statement: plo.statement,
						evidenceSources: plo.evidenceSources,
						dStageCourse: plo.dStageCourse ?? null,
						validationStatus,
						sortOrder: i,
					},
				});
			}

			await tx.curriculumCourseRow.deleteMany({
				where: { curriculumMapId: submissionId },
			});
			let courseOrder = 0;
			for (const course of [...body.courses].sort(
				(a, b) => a.yearLevel - b.yearLevel,
			)) {
				const courseRow = await tx.curriculumCourseRow.create({
					data: {
						id: crypto.randomUUID(),
						curriculumMapId: submissionId,
						yearLevel: course.yearLevel,
						courseCode: course.courseCode,
						courseTitle: course.courseTitle,
						sortOrder: courseOrder++,
					},
				});
				for (const cell of course.cells) {
					const rawStage = cell.stage?.trim().toLowerCase();
					const normalizedStage = (
						rawStage === "i" || rawStage === "p" || rawStage === "d"
							? rawStage
							: null
					) as IpdStage | null;
					await tx.curriculumMapCell.create({
						data: {
							id: crypto.randomUUID(),
							courseRowId: courseRow.id,
							ploCode: cell.ploCode,
							ploId: ploByCode.get(cell.ploCode) ?? null,
							stage: normalizedStage,
							cloCodes: cell.cloCodes?.trim() || null,
						},
					});
				}
			}
		});

		if (body.header) {
			await mergeFormData(submissionId, { header: body.header });
		}
		await planAudit(userId, "curriculum_map.saved", {
			targetRecordId: submissionId,
		});
		return this.get(submissionId);
	}
}

// --- assessment_calendar --------------------------------------------------------------

export class AssessmentCalendarService {
	async init(
		programId: string,
		termId: string,
		userId: string,
	): Promise<{ draft: { id: string }; payload: AssessmentCalendarPayload }> {
		const program = await prisma.program.findUnique({
			where: { id: programId },
			select: { id: true },
		});
		if (!program) {
			throw new PlanSourceNotFoundError(`Program '${programId}' not found`);
		}
		const draft = await ensureDraft(CALENDAR_CODE, programId, termId, userId);
		await this.seedTemplates(draft.id);
		await planAudit(userId, "assessment_calendar.initialized", {
			targetRecordId: draft.id,
			programId,
			termId,
		});
		const payload = await this.get(draft.id);
		return { draft, payload };
	}

	private async seedTemplates(submissionId: string): Promise<void> {
		const templateCount = await prisma.calendarEventRow.count({
			where: { assessmentCalendarId: submissionId, isTemplate: true },
		});
		if (templateCount > 0) return;

		let order = 0;
		const templateRow = (
			section: "semester1" | "annual_and_semester2",
			[templateKey, periodWeeks, activity]: [string, string, string],
		) => ({
			id: crypto.randomUUID(),
			assessmentCalendarId: submissionId,
			section,
			templateKey,
			isTemplate: true,
			periodWeeks,
			activity,
			cohortYears: [] as number[],
			responsibleParty: null,
			outputForms: [] as string[],
			sortOrder: order++,
		});
		const rows = [
			...SEMESTER1_TEMPLATES.map((t) => templateRow("semester1", t)),
			...ANNUAL_TEMPLATES.map((t) => templateRow("annual_and_semester2", t)),
		];
		await prisma.calendarEventRow.createMany({ data: rows });
	}

	async get(submissionId: string): Promise<AssessmentCalendarPayload> {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: {
				id: true,
				formType: { select: { code: true } },
				formData: true,
				calendarRows: { orderBy: { sortOrder: "asc" } },
			},
		});
		if (!submission || submission.formType.code !== CALENDAR_CODE) {
			throw new PlanSubmissionNotFoundError(submissionId);
		}

		return {
			formSubmissionId: submission.id,
			generatedAt: new Date().toISOString(),
			header:
				(((submission.formData ?? {}) as Record<string, unknown>)
					.header as Record<string, unknown>) ?? {},
			events: submission.calendarRows.map((row) => ({
				id: row.id,
				section: row.section,
				templateKey: row.templateKey,
				isTemplate: row.isTemplate,
				periodWeeks: row.periodWeeks,
				activity: row.activity,
				cohortYears: row.cohortYears,
				responsibleParty: row.responsibleParty,
				outputForms: row.outputForms,
			})),
		};
	}

	async save(
		submissionId: string,
		userId: string,
		body: SaveAssessmentCalendar,
	): Promise<AssessmentCalendarPayload> {
		await assertEditable(submissionId, "Assessment calendar");

		const existing = await prisma.calendarEventRow.findMany({
			where: { assessmentCalendarId: submissionId },
			select: { id: true, isTemplate: true, sortOrder: true },
		});
		const byId = new Map(existing.map((r) => [r.id, r]));

		for (const removeId of body.removeEventIds ?? []) {
			const row = byId.get(removeId);
			if (!row || row.isTemplate) {
				throw new PlanTemplateProtectedError("Assessment calendar");
			}
		}

		await prisma.$transaction(async (tx) => {
			for (const removeId of body.removeEventIds ?? []) {
				await tx.calendarEventRow.delete({ where: { id: removeId } });
			}

			let nextOrder =
				existing.reduce((max, r) => Math.max(max, r.sortOrder), -1) + 1;
			for (const event of body.events) {
				const patch = {
					...(event.section !== undefined ? { section: event.section } : {}),
					...(event.periodWeeks !== undefined
						? { periodWeeks: event.periodWeeks }
						: {}),
					...(event.activity !== undefined ? { activity: event.activity } : {}),
					...(event.cohortYears !== undefined
						? { cohortYears: event.cohortYears }
						: {}),
					...(event.responsibleParty !== undefined
						? { responsibleParty: event.responsibleParty }
						: {}),
					...(event.outputForms !== undefined
						? { outputForms: event.outputForms }
						: {}),
				};
				if (event.id && byId.has(event.id)) {
					await tx.calendarEventRow.update({
						where: { id: event.id },
						data: patch,
					});
				} else if (event.id && !byId.has(event.id)) {
					throw new PlanSubmissionNotFoundError(event.id);
				} else {
					await tx.calendarEventRow.create({
						data: {
							id: crypto.randomUUID(),
							assessmentCalendarId: submissionId,
							isTemplate: false,
							templateKey: null,
							section: event.section,
							periodWeeks: event.periodWeeks ?? null,
							activity: event.activity ?? "",
							cohortYears: event.cohortYears ?? [],
							responsibleParty: event.responsibleParty ?? null,
							outputForms: event.outputForms ?? [],
							sortOrder: nextOrder++,
						},
					});
				}
			}
		});

		if (body.header) {
			await mergeFormData(submissionId, { header: body.header });
		}
		await planAudit(userId, "assessment_calendar.saved", {
			targetRecordId: submissionId,
		});
		return this.get(submissionId);
	}
}

// --- target_setting_matrix --------------------------------------------------------------

export class TargetSettingMatrixService {
	async init(
		programId: string,
		termId: string,
		userId: string,
	): Promise<{ draft: { id: string }; payload: TargetSettingMatrixPayload }> {
		const program = await prisma.program.findUnique({
			where: { id: programId },
			select: { id: true, plos: { orderBy: { code: "asc" } } },
		});
		if (!program) {
			throw new PlanSourceNotFoundError(`Program '${programId}' not found`);
		}
		const draft = await ensureDraft(
			TARGET_MATRIX_CODE,
			programId,
			termId,
			userId,
		);
		await this.seedPloRows(draft.id, program.plos);
		await this.snapshotFiledRows(draft.id);
		await planAudit(userId, "target_setting_matrix.initialized", {
			targetRecordId: draft.id,
			programId,
			termId,
		});
		const payload = await this.get(draft.id);
		return { draft, payload };
	}

	private async seedPloRows(
		submissionId: string,
		plos: { id: string; code: string; description: string }[],
	): Promise<void> {
		const rowCount = await prisma.ploTargetRow.count({
			where: { targetSettingMatrixId: submissionId },
		});
		if (rowCount > 0) return;

		await prisma.ploTargetRow.createMany({
			data: plos.map((plo, i) => ({
				id: crypto.randomUUID(),
				targetSettingMatrixId: submissionId,
				ploId: plo.id,
				ploCode: plo.code,
				statement: plo.description,
				y1TargetPct: DEFAULT_TARGET,
				y2TargetPct: DEFAULT_TARGET,
				y3TargetPct: DEFAULT_TARGET,
				y4TargetPct: DEFAULT_TARGET,
				rationale: null,
				sortOrder: i,
			})),
		});
	}

	async get(submissionId: string): Promise<TargetSettingMatrixPayload> {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: {
				id: true,
				formType: { select: { code: true } },
				formData: true,
				ploTargetRows: { orderBy: { sortOrder: "asc" } },
				cloTargetRows: { orderBy: { sortOrder: "asc" } },
			},
		});
		if (!submission || submission.formType.code !== TARGET_MATRIX_CODE) {
			throw new PlanSubmissionNotFoundError(submissionId);
		}

		const ploRows = submission.ploTargetRows.map((row) => ({
			id: row.id,
			ploId: row.ploId,
			ploCode: row.ploCode,
			statement: row.statement,
			targets: [
				Number(row.y1TargetPct),
				Number(row.y2TargetPct),
				Number(row.y3TargetPct),
				Number(row.y4TargetPct),
			] as [number, number, number, number],
			rationale: row.rationale,
		}));

		return {
			formSubmissionId: submission.id,
			generatedAt: new Date().toISOString(),
			header:
				(((submission.formData ?? {}) as Record<string, unknown>)
					.header as Record<string, unknown>) ?? {},
			ploRows,
			programPloAvg: programPloAverages(
				ploRows.map((row) => ({ ploCode: row.ploCode, targets: row.targets })),
			),
			courseRows: submission.cloTargetRows.map((row) => ({
				id: row.id,
				courseCode: row.courseCode,
				courseTitle: row.courseTitle,
				cloCode: row.cloCode,
				targets: [
					toNumber(row.y1TargetPct),
					toNumber(row.y2TargetPct),
					toNumber(row.y3TargetPct),
					toNumber(row.y4TargetPct),
				],
				notes: row.notes,
			})),
		};
	}

	async save(
		submissionId: string,
		userId: string,
		body: SaveTargetSettingMatrix,
	): Promise<TargetSettingMatrixPayload> {
		await assertEditable(submissionId, "Target-setting matrix");

		for (const row of body.ploRows) {
			assertPloTargetsValid({
				ploCode: row.ploCode,
				targets: [
					row.y1TargetPct,
					row.y2TargetPct,
					row.y3TargetPct,
					row.y4TargetPct,
				],
				rationale: row.rationale,
			});
		}

		const ploRows = await prisma.plo.findMany({
			select: { id: true, code: true },
		});
		const ploByCode = new Map(ploRows.map((p) => [p.code, p.id]));

		await prisma.$transaction(async (tx) => {
			await tx.ploTargetRow.deleteMany({
				where: { targetSettingMatrixId: submissionId },
			});
			for (const [i, row] of body.ploRows.entries()) {
				await tx.ploTargetRow.create({
					data: {
						id: crypto.randomUUID(),
						targetSettingMatrixId: submissionId,
						ploId: ploByCode.get(row.ploCode) ?? null,
						ploCode: row.ploCode,
						statement: row.statement ?? null,
						y1TargetPct: row.y1TargetPct,
						y2TargetPct: row.y2TargetPct,
						y3TargetPct: row.y3TargetPct,
						y4TargetPct: row.y4TargetPct,
						rationale: row.rationale ?? null,
						sortOrder: i,
					},
				});
			}

			await tx.courseCloTargetRow.deleteMany({
				where: { targetSettingMatrixId: submissionId },
			});
			for (const [i, row] of body.courseRows.entries()) {
				await tx.courseCloTargetRow.create({
					data: {
						id: crypto.randomUUID(),
						targetSettingMatrixId: submissionId,
						courseCode: row.courseCode,
						courseTitle: row.courseTitle ?? null,
						cloCode: row.cloCode,
						y1TargetPct: row.y1TargetPct,
						y2TargetPct: row.y2TargetPct,
						y3TargetPct: row.y3TargetPct,
						y4TargetPct: row.y4TargetPct,
						notes: row.notes ?? null,
						sortOrder: i,
					},
				});
			}
		});

		if (body.header) {
			await mergeFormData(submissionId, { header: body.header });
		}
		await this.snapshotFiledRows(submissionId);
		await planAudit(userId, "target_setting_matrix.saved", {
			targetRecordId: submissionId,
		});
		return this.get(submissionId);
	}

	// NOTE: filed view/PDF read formData only — mirror the row tables there.
	private async snapshotFiledRows(submissionId: string): Promise<void> {
		const [ploRows, courseRows] = await Promise.all([
			prisma.ploTargetRow.findMany({
				where: { targetSettingMatrixId: submissionId },
				orderBy: { sortOrder: "asc" },
			}),
			prisma.courseCloTargetRow.findMany({
				where: { targetSettingMatrixId: submissionId },
				orderBy: { sortOrder: "asc" },
			}),
		]);
		const averages = programPloAverages(
			ploRows.map((row) => ({
				ploCode: row.ploCode,
				targets: [
					Number(row.y1TargetPct),
					Number(row.y2TargetPct),
					Number(row.y3TargetPct),
					Number(row.y4TargetPct),
				],
			})),
		);
		await mergeFormData(submissionId, {
			ploRows: ploRows.map((row) => ({
				ploCode: row.ploCode,
				statement: row.statement,
				y1TargetPct: Number(row.y1TargetPct),
				y2TargetPct: Number(row.y2TargetPct),
				y3TargetPct: Number(row.y3TargetPct),
				y4TargetPct: Number(row.y4TargetPct),
				rationale: row.rationale,
			})),
			courseRows: courseRows.map((row) => ({
				courseCode: row.courseCode,
				courseTitle: row.courseTitle,
				cloCode: row.cloCode,
				y1TargetPct: toNumber(row.y1TargetPct),
				y2TargetPct: toNumber(row.y2TargetPct),
				y3TargetPct: toNumber(row.y3TargetPct),
				y4TargetPct: toNumber(row.y4TargetPct),
				notes: row.notes,
			})),
			programPloAvg: {
				y1: averages[0] ?? null,
				y2: averages[1] ?? null,
				y3: averages[2] ?? null,
				y4: averages[3] ?? null,
			},
		});
	}
}

// --- assessment_budget ---------------------------------------------------------------------

export class AssessmentBudgetService {
	async init(
		programId: string,
		termId: string,
		userId: string,
	): Promise<{ draft: { id: string }; payload: AssessmentBudgetPayload }> {
		const program = await prisma.program.findUnique({
			where: { id: programId },
			select: { id: true },
		});
		if (!program) {
			throw new PlanSourceNotFoundError(`Program '${programId}' not found`);
		}
		const draft = await ensureDraft(BUDGET_CODE, programId, termId, userId);
		await this.seedFixedItems(draft.id);
		await this.snapshotFiledRows(draft.id);
		await planAudit(userId, "assessment_budget.initialized", {
			targetRecordId: draft.id,
			programId,
			termId,
		});
		const payload = await this.get(draft.id);
		return { draft, payload };
	}

	private async seedFixedItems(submissionId: string): Promise<void> {
		const fixedCount = await prisma.budgetLineItem.count({
			where: { assessmentBudgetId: submissionId, isFixed: true },
		});
		if (fixedCount > 0) return;

		await prisma.budgetLineItem.createMany({
			data: FIXED_BUDGET_ITEMS.map((item) => ({
				id: crypto.randomUUID(),
				assessmentBudgetId: submissionId,
				phase: item.phase,
				name: item.name,
				isFixed: true,
				estimatedCost: 0,
				approvedCost: null,
				source: null,
				notes: null,
			})),
		});
	}

	async get(submissionId: string): Promise<AssessmentBudgetPayload> {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: {
				id: true,
				formType: { select: { code: true } },
				formData: true,
				budgetLines: { orderBy: { id: "asc" } },
			},
		});
		if (!submission || submission.formType.code !== BUDGET_CODE) {
			throw new PlanSubmissionNotFoundError(submissionId);
		}

		const lineItems = submission.budgetLines.map((line) => ({
			id: line.id,
			phase: line.phase,
			name: line.name,
			isFixed: line.isFixed,
			estimatedCost: Number(line.estimatedCost),
			approvedCost: toNumber(line.approvedCost),
			source: line.source,
			notes: line.notes,
		}));

		return {
			formSubmissionId: submission.id,
			generatedAt: new Date().toISOString(),
			header:
				(((submission.formData ?? {}) as Record<string, unknown>)
					.header as Record<string, unknown>) ?? {},
			lineItems,
			totals: budgetTotals(lineItems),
		};
	}

	async save(
		submissionId: string,
		userId: string,
		body: SaveAssessmentBudget,
	): Promise<AssessmentBudgetPayload> {
		await assertEditable(submissionId, "Assessment budget");

		const existing = await prisma.budgetLineItem.findMany({
			where: { assessmentBudgetId: submissionId },
			select: { id: true, isFixed: true },
		});
		const byId = new Map(existing.map((l) => [l.id, l]));

		for (const removeId of body.removeLineItemIds ?? []) {
			const line = byId.get(removeId);
			if (!line || line.isFixed) {
				throw new PlanTemplateProtectedError("Assessment budget");
			}
		}

		await prisma.$transaction(async (tx) => {
			for (const removeId of body.removeLineItemIds ?? []) {
				await tx.budgetLineItem.delete({ where: { id: removeId } });
			}

			for (const item of body.lineItems) {
				const patch = {
					...(item.phase !== undefined ? { phase: item.phase } : {}),
					...(item.name !== undefined ? { name: item.name } : {}),
					...(item.estimatedCost !== undefined
						? { estimatedCost: item.estimatedCost }
						: {}),
					...(item.approvedCost !== undefined
						? { approvedCost: item.approvedCost }
						: {}),
					...(item.source !== undefined ? { source: item.source } : {}),
					...(item.notes !== undefined ? { notes: item.notes } : {}),
				};
				if (item.id && byId.has(item.id)) {
					await tx.budgetLineItem.update({
						where: { id: item.id },
						data: patch,
					});
				} else if (item.id && !byId.has(item.id)) {
					throw new PlanSubmissionNotFoundError(item.id);
				} else {
					await tx.budgetLineItem.create({
						data: {
							id: crypto.randomUUID(),
							assessmentBudgetId: submissionId,
							isFixed: false,
							phase: item.phase ?? "plan",
							name: item.name ?? "Program-specific item",
							estimatedCost: item.estimatedCost ?? 0,
							approvedCost: item.approvedCost ?? null,
							source: item.source ?? null,
							notes: item.notes ?? null,
						},
					});
				}
			}
		});

		if (body.header) {
			await mergeFormData(submissionId, { header: body.header });
		}
		await this.snapshotFiledRows(submissionId);
		await planAudit(userId, "assessment_budget.saved", {
			targetRecordId: submissionId,
		});
		return this.get(submissionId);
	}

	// NOTE: filed view/PDF read formData only — mirror the line items there.
	private async snapshotFiledRows(submissionId: string): Promise<void> {
		const lines = await prisma.budgetLineItem.findMany({
			where: { assessmentBudgetId: submissionId },
			orderBy: { id: "asc" },
		});
		const lineItems = lines.map((line) => ({
			phase: line.phase,
			name: line.name,
			estimatedCost: Number(line.estimatedCost),
			approvedCost: toNumber(line.approvedCost),
			source: line.source,
			notes: line.notes,
		}));
		await mergeFormData(submissionId, {
			lineItems,
			totals: budgetTotals(lineItems),
		});
	}
}

// --- plo entity ----------------------------------------------------------------

export class PloNotFoundError extends Error {
	constructor(id: string) {
		super(`PLO '${id}' not found`);
		this.name = "PloNotFoundError";
	}
}

export class PloDuplicateError extends Error {
	constructor(code: string) {
		super(`A PLO with code '${code}' already exists for this program`);
		this.name = "PloDuplicateError";
	}
}

export class PloSourceNotFoundError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "PloSourceNotFoundError";
	}
}

export class PloInUseError extends Error {
	constructor(code: string) {
		super(
			`PLO '${code}' is mapped to a CLO or carries attainment/gap/CQI history and cannot be deleted`,
		);
		this.name = "PloInUseError";
	}
}

async function assertPloProgramExists(programId: string): Promise<void> {
	const program = await prisma.program.findUnique({
		where: { id: programId },
		select: { id: true },
	});
	if (!program) {
		throw new PloSourceNotFoundError(`Program '${programId}' not found`);
	}
}

function toPloEntity(plo: {
	id: string;
	programId: string;
	code: string;
	description: string;
	targetAttainmentPct: string | number | { toString(): string };
}): PloEntityDto {
	return {
		id: plo.id,
		programId: plo.programId,
		code: plo.code,
		description: plo.description,
		targetAttainmentPct: Number(plo.targetAttainmentPct),
	};
}

export class PloService {
	/**
	 * List a program's PLO entities ordered by code.
	 *
	 * `unit` is the caller's session unit (`lib/unit-scope.ts`) — a `programId`
	 * outside it is refused with 403 before anything is read.
	 */
	async list(programId: string, unit: UnitScope): Promise<PloEntityDto[]> {
		await assertProgramInScope(unit, programId);
		await assertPloProgramExists(programId);
		const plos = await prisma.plo.findMany({ where: { programId } });
		// NOTE: natural order so PLO10 follows PLO9 (Prisma sorts lexicographically).
		plos.sort((a, b) => codeOrder(a.code, b.code));
		return plos.map(toPloEntity);
	}

	/**
	 * Create a PLO for a program. The code must be unique within the program
	 * and the target must clear the >=70% institutional hard floor.
	 */
	async create(input: CreatePlo, userId: string): Promise<PloEntityDto> {
		// NOTE: unit resolved from the DB row, not the request body — a dean may
		// only add PLOs to a program of its own department.
		await assertProgramInScope(await unitScopeForUser(userId), input.programId);
		await assertPloProgramExists(input.programId);

		const target = input.targetAttainmentPct ?? DEFAULT_TARGET;
		if (target < MIN_ATTAINMENT_PCT) {
			throw new TargetBelowFloorError(input.code, target);
		}

		const duplicate = await prisma.plo.findFirst({
			where: { programId: input.programId, code: input.code },
			select: { id: true },
		});
		if (duplicate) throw new PloDuplicateError(input.code);

		const created = await prisma.plo.create({
			data: {
				id: crypto.randomUUID(),
				programId: input.programId,
				code: input.code,
				description: input.description,
				targetAttainmentPct: target,
			},
		});
		await planAudit(userId, "plo.created", {
			targetRecordId: created.id,
			programId: input.programId,
			code: input.code,
		});
		return toPloEntity(created);
	}

	/**
	 * Update a PLO's code, statement, and/or target. Uniqueness and the
	 * >=70% floor are re-checked on the patched values.
	 */
	async update(
		id: string,
		body: UpdatePlo,
		userId: string,
	): Promise<PloEntityDto> {
		const existing = await prisma.plo.findUnique({ where: { id } });
		if (!existing) throw new PloNotFoundError(id);
		// NOTE: the PLO's own program decides — editing another unit's PLO is a
		// 403 even for a dean (which may only touch its department's programs).
		await assertProgramInScope(
			await unitScopeForUser(userId),
			existing.programId,
		);

		const patch: Prisma.PloUpdateInput = {};
		if (body.code !== undefined && body.code !== existing.code) {
			const duplicate = await prisma.plo.findFirst({
				where: {
					programId: existing.programId,
					code: body.code,
					id: { not: id },
				},
				select: { id: true },
			});
			if (duplicate) throw new PloDuplicateError(body.code);
			patch.code = body.code;
		}
		if (body.description !== undefined) patch.description = body.description;
		if (body.targetAttainmentPct !== undefined) {
			if (body.targetAttainmentPct < MIN_ATTAINMENT_PCT) {
				throw new TargetBelowFloorError(
					body.code ?? existing.code,
					body.targetAttainmentPct,
				);
			}
			patch.targetAttainmentPct = body.targetAttainmentPct;
		}

		const updated = await prisma.plo.update({ where: { id }, data: patch });
		await planAudit(userId, "plo.updated", {
			targetRecordId: id,
			programId: existing.programId,
			code: updated.code,
		});
		return toPloEntity(updated);
	}

	/**
	 * Delete a PLO that is not mapped to a CLO and carries no attainment,
	 * gap, or CQI history — those references cascade and deleting would
	 * silently destroy assessment history.
	 */
	async delete(id: string, userId: string): Promise<void> {
		const existing = await prisma.plo.findUnique({ where: { id } });
		if (!existing) throw new PloNotFoundError(id);
		await assertProgramInScope(
			await unitScopeForUser(userId),
			existing.programId,
		);

		const [maps, attainments, gaps, cqiEntries] = await Promise.all([
			prisma.cloToPloMap.count({ where: { ploId: id } }),
			prisma.ploAttainment.count({ where: { ploId: id } }),
			prisma.gapRow.count({ where: { ploId: id } }),
			prisma.cqiEntry.count({ where: { ploId: id } }),
		]);
		if (maps > 0 || attainments > 0 || gaps > 0 || cqiEntries > 0) {
			throw new PloInUseError(existing.code);
		}

		await prisma.plo.delete({ where: { id } });
		await planAudit(userId, "plo.deleted", {
			targetRecordId: id,
			programId: existing.programId,
			code: existing.code,
		});
	}

	/**
	 * Propose a PLO for dean approval. Creates a `plo_management` form
	 * submission draft (the chair's proposal); the Plo row is only
	 * materialized when the dean approves it (see the approval effect
	 * registered at the bottom of this module).
	 */
	async createProposal(
		input: CreatePloProposal,
		userId: string,
	): Promise<PloProposalDto> {
		await assertProgramInScope(await unitScopeForUser(userId), input.programId);
		await assertPloProgramExists(input.programId);

		const target = input.targetAttainmentPct ?? DEFAULT_TARGET;
		if (target < MIN_ATTAINMENT_PCT) {
			throw new TargetBelowFloorError(input.code, target);
		}

		const [existingPlo, existingProposal] = await Promise.all([
			prisma.plo.findFirst({
				where: { programId: input.programId, code: input.code },
				select: { id: true },
			}),
			this.findProposalByCode(input.programId, input.code),
		]);
		if (existingPlo || existingProposal)
			throw new PloDuplicateError(input.code);

		const formTypeId = await ensurePlanFormType(PLO_MANAGEMENT_CODE);
		const submission = await submissionService.create(
			{
				formTypeId,
				programId: input.programId,
				termId: input.termId,
				formData: {
					code: input.code,
					description: input.description,
					targetAttainmentPct: target,
				},
			},
			userId,
		);
		await planAudit(userId, "plo.proposed", {
			targetRecordId: submission.id,
			programId: input.programId,
			code: input.code,
		});
		return {
			id: submission.id,
			programId: input.programId,
			code: input.code,
			description: input.description,
			targetAttainmentPct: target,
			status: "draft",
			submittedByUserId: userId,
			submittedByName: null,
			createdAt: submission.createdAt,
			updatedAt: submission.updatedAt,
		};
	}

	/** Duplicate-code guard against a program's live PLO proposals. */
	private async findProposalByCode(
		programId: string,
		code: string,
	): Promise<{ id: string } | null> {
		const formTypeId = await ensurePlanFormType(PLO_MANAGEMENT_CODE);
		return prisma.formSubmission.findFirst({
			where: {
				formTypeId,
				programId,
				status: { in: ["draft", "submitted", "returned"] },
				formData: { path: ["code"], equals: code },
			},
			select: { id: true },
		});
	}

	/**
	 * List a program's PLO proposals (its `plo_management` submissions) with
	 * their form payload + submitter. A dean never sees chair drafts (they are
	 * pre-submission); a chair sees the program's full proposal trail.
	 */
	async listProposals(
		programId: string,
		unit: UnitScope,
		role: string,
	): Promise<PloProposalDto[]> {
		await assertProgramInScope(unit, programId);
		await assertPloProgramExists(programId);

		const formTypeId = await ensurePlanFormType(PLO_MANAGEMENT_CODE);
		const rows = await prisma.formSubmission.findMany({
			where: {
				formTypeId,
				programId,
				...(role === "dean" ? { status: { not: "draft" } } : {}),
			},
			orderBy: { createdAt: "desc" },
			select: {
				id: true,
				status: true,
				formData: true,
				createdAt: true,
				updatedAt: true,
				submittedBy: { select: { id: true, name: true } },
			},
		});

		return rows.map((row) => {
			const data = (row.formData ?? {}) as {
				code?: string;
				description?: string;
				targetAttainmentPct?: number;
			};
			return {
				id: row.id,
				programId,
				code: data.code ?? "",
				description: data.description ?? "",
				targetAttainmentPct: data.targetAttainmentPct ?? DEFAULT_TARGET,
				status: row.status,
				submittedByUserId: row.submittedBy?.id ?? null,
				submittedByName: row.submittedBy?.name ?? null,
				createdAt: row.createdAt,
				updatedAt: row.updatedAt,
			};
		});
	}
}

// --- clo_to_plo_map ----------------------------------------------------------------

export class CloToPloMapNotFoundError extends Error {
	constructor(id: string) {
		super(`CLO-PLO mapping '${id}' not found`);
		this.name = "CloToPloMapNotFoundError";
	}
}

export class CloToPloMapDuplicateError extends Error {
	constructor() {
		super(`A mapping already exists for this CLO-PLO pair`);
		this.name = "CloToPloMapDuplicateError";
	}
}

export class CloToPloMapSourceNotFoundError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "CloToPloMapSourceNotFoundError";
	}
}

export class CloToPloMapService {
	/**
	 * List all CLO-PLO mappings for a program, including CLO and PLO details.
	 * Optionally filter by course (courseId) to scope to a specific course's CLOs.
	 */
	async list(
		programId: string,
		unit: UnitScope,
		opts: { courseId?: string } = {},
	): Promise<CloToPloMapDto[]> {
		// NOTE: a foreign `?programId=` is refused (403) before anything reads.
		await assertProgramInScope(unit, programId);

		const program = await prisma.program.findUnique({
			where: { id: programId },
			select: { id: true },
		});
		if (!program) {
			throw new CloToPloMapSourceNotFoundError(
				`Program '${programId}' not found`,
			);
		}

		const where: Prisma.CloToPloMapWhereInput = {
			plo: { programId },
			...(opts.courseId ? { clo: { courseId: opts.courseId } } : {}),
		};

		const maps = await prisma.cloToPloMap.findMany({
			where,
			include: {
				clo: { select: { code: true, description: true, courseId: true } },
				plo: { select: { code: true, description: true } },
			},
		});
		// NOTE: natural order so PLO10/CLO10 follow 9 instead of 1.
		maps.sort(
			(a, b) =>
				codeOrder(a.plo.code, b.plo.code) || codeOrder(a.clo.code, b.clo.code),
		);

		return maps.map((m) => ({
			id: m.id,
			cloId: m.cloId,
			ploId: m.ploId,
			weight: Number(m.weight),
			stage: m.stage,
			clo: m.clo,
			plo: m.plo,
		}));
	}

	/**
	 * List all CLOs for a program (via courses) and all PLOs for the program.
	 * Used to populate dropdown selectors.
	 */
	/**
	 * `GET /plan/plo-to-peo-map` — PLO→PEO coverage for a program. Same
	 * unit check as the CLO→PLO list above; the caller's `programId` is never
	 * trusted to widen the read.
	 */
	async listPloToPeo(
		programId: string,
		unit: UnitScope,
	): Promise<PloToPeoMapDto[]> {
		await assertProgramInScope(unit, programId);

		const program = await prisma.program.findUnique({
			where: { id: programId },
			select: { id: true },
		});
		if (!program) {
			throw new CloToPloMapSourceNotFoundError(
				`Program '${programId}' not found`,
			);
		}

		const maps = await prisma.ploToPeoMap.findMany({
			where: { plo: { programId } },
			select: {
				plo: { select: { code: true } },
				peo: { select: { code: true } },
			},
			orderBy: [{ plo: { code: "asc" } }, { peo: { code: "asc" } }],
		});

		return maps
			.map((m) => ({
				ploCode: m.plo.code,
				peoCode: m.peo.code,
			}))
			.sort((a, b) => codeOrder(a.ploCode, b.ploCode));
	}

	async listEntities(
		programId: string,
		unit: UnitScope,
	): Promise<{ clos: CloDto[]; plos: PloDto[]; peos: PeoDto[] }> {
		await assertProgramInScope(unit, programId);

		const program = await prisma.program.findUnique({
			where: { id: programId },
			select: {
				id: true,
				plos: { select: { id: true, code: true, description: true } },
				peos: {
					select: { id: true, code: true, description: true },
					orderBy: { code: "asc" },
				},
				courses: {
					select: {
						id: true,
						code: true,
						title: true,
						clos: { select: { id: true, code: true, description: true } },
					},
				},
			},
		});
		if (!program) {
			throw new CloToPloMapSourceNotFoundError(
				`Program '${programId}' not found`,
			);
		}

		const clos: CloDto[] = program.courses
			.flatMap((course) =>
				course.clos.map((clo) => ({
					id: clo.id,
					code: clo.code,
					description: clo.description,
					courseId: course.id,
					courseCode: course.code,
					courseTitle: course.title,
				})),
			)
			// NOTE: natural order so CLO10 follows CLO9 in the mapping dropdowns.
			.sort(
				(a, b) =>
					a.courseCode.localeCompare(b.courseCode) || codeOrder(a.code, b.code),
			);

		const plos: PloDto[] = program.plos
			.map((plo) => ({
				id: plo.id,
				code: plo.code,
				description: plo.description,
			}))
			.sort((a, b) => codeOrder(a.code, b.code));

		const peos: PeoDto[] = program.peos.map((peo) => ({
			id: peo.id,
			code: peo.code,
			description: peo.description,
		}));

		return { clos, plos, peos };
	}

	/**
	 * Create a new CLO-PLO mapping.
	 *
	 * Both ends are checked against the caller's unit (`userId` → session row):
	 * a mapping may only link a CLO and a PLO the caller can actually see.
	 */
	async create(
		input: CloToPloMapInput,
		userId: string,
	): Promise<CloToPloMapDto> {
		const unit = await unitScopeForUser(userId);

		const clo = await prisma.clo.findUnique({
			where: { id: input.cloId },
			select: {
				id: true,
				code: true,
				description: true,
				courseId: true,
				course: { select: { programId: true } },
			},
		});
		if (!clo) {
			throw new CloToPloMapSourceNotFoundError(
				`CLO '${input.cloId}' not found`,
			);
		}
		await assertProgramInScope(unit, clo.course.programId);

		const plo = await prisma.plo.findUnique({
			where: { id: input.ploId },
			select: { id: true, code: true, description: true, programId: true },
		});
		if (!plo) {
			throw new CloToPloMapSourceNotFoundError(
				`PLO '${input.ploId}' not found`,
			);
		}
		await assertProgramInScope(unit, plo.programId);

		const existing = await prisma.cloToPloMap.findFirst({
			where: { cloId: input.cloId, ploId: input.ploId },
		});
		if (existing) {
			throw new CloToPloMapDuplicateError();
		}

		const created = await prisma.cloToPloMap.create({
			data: {
				id: crypto.randomUUID(),
				cloId: input.cloId,
				ploId: input.ploId,
				weight: input.weight ?? 1.0,
				stage: input.stage ?? null,
			},
			include: {
				clo: { select: { code: true, description: true, courseId: true } },
				plo: { select: { code: true, description: true } },
			},
		});

		return {
			id: created.id,
			cloId: created.cloId,
			ploId: created.ploId,
			weight: Number(created.weight),
			stage: created.stage,
			clo: created.clo,
			plo: created.plo,
		};
	}

	/**
	 * Update weight and/or stage of an existing mapping.
	 */
	async update(
		id: string,
		body: UpdateCloToPloMap,
		userId: string,
	): Promise<CloToPloMapDto> {
		const existing = await prisma.cloToPloMap.findUnique({
			where: { id },
			select: {
				id: true,
				cloId: true,
				ploId: true,
				clo: { select: { course: { select: { programId: true } } } },
				plo: { select: { programId: true } },
			},
		});
		if (!existing) {
			throw new CloToPloMapNotFoundError(id);
		}
		const unit = await unitScopeForUser(userId);
		await assertProgramInScope(unit, existing.clo.course.programId);
		await assertProgramInScope(unit, existing.plo.programId);

		const patch: Prisma.CloToPloMapUpdateInput = {};
		if (body.weight !== undefined) patch.weight = body.weight;
		if (body.stage !== undefined) patch.stage = body.stage;

		const updated = await prisma.cloToPloMap.update({
			where: { id },
			data: patch,
			include: {
				clo: { select: { code: true, description: true, courseId: true } },
				plo: { select: { code: true, description: true } },
			},
		});

		return {
			id: updated.id,
			cloId: updated.cloId,
			ploId: updated.ploId,
			weight: Number(updated.weight),
			stage: updated.stage,
			clo: updated.clo,
			plo: updated.plo,
		};
	}

	/**
	 * Delete a CLO-PLO mapping.
	 */
	async delete(id: string, userId: string): Promise<void> {
		const existing = await prisma.cloToPloMap.findUnique({
			where: { id },
			select: {
				id: true,
				clo: { select: { course: { select: { programId: true } } } },
				plo: { select: { programId: true } },
			},
		});
		if (!existing) {
			throw new CloToPloMapNotFoundError(id);
		}
		const unit = await unitScopeForUser(userId);
		await assertProgramInScope(unit, existing.clo.course.programId);
		await assertProgramInScope(unit, existing.plo.programId);

		await prisma.cloToPloMap.delete({ where: { id } });
	}
}

export const curriculumMapService = new CurriculumMapService();
export const assessmentCalendarService = new AssessmentCalendarService();
export const targetSettingMatrixService = new TargetSettingMatrixService();
export const assessmentBudgetService = new AssessmentBudgetService();
export const ploService = new PloService();
export const cloToPloMapService = new CloToPloMapService();

/* NOTE: cells live in CurriculumCourseRow/CurriculumMapCell, not formData —
 * `get()` is the one place that already reassembles them alongside the
 * Coverage Check, so the resolver just reshapes its payload. */
registerJustification(CURRICULUM_MAP_CODE, async (ctx) => {
	const payload = await curriculumMapService.get(ctx.submissionId);
	return curriculumJustification({
		courses: payload.courseRows.map((row) => ({
			courseCode: row.courseCode,
			cells: row.cells.map((cell) => ({
				ploCode: cell.ploCode,
				stage: cell.stage,
			})),
		})),
		coverageCheck: payload.coverageCheck,
	});
});

// --- PLO proposal → active Plo on dean approval ------------------------------
// The dean's final approval materializes the proposed PLO as an active entity
// inside the same transaction that flips the submission to `approved` (so a
// crash can never leave "approved proposal, no PLO").
registerApprovalEffect(PLO_MANAGEMENT_CODE, async (tx, submission) => {
	const programId = (
		await tx.formSubmission.findUnique({
			where: { id: submission.id },
			select: { programId: true },
		})
	)?.programId;
	if (!programId) throw new Error("PLO proposal has no program");

	const data = (submission.formData ?? {}) as {
		code?: string;
		description?: string;
		targetAttainmentPct?: number;
	};
	const code = (data.code ?? "").trim();
	const description = (data.description ?? "").trim();
	if (!code || !description) {
		throw new Error("PLO proposal is missing its code or statement");
	}
	const target = data.targetAttainmentPct ?? DEFAULT_TARGET;
	if (target < MIN_ATTAINMENT_PCT) {
		throw new TargetBelowFloorError(code, target);
	}
	// shortcut: the duplicate re-check guards a rare race with a concurrent dean
	// direct-add; a thrown plan error surfaces as a 500 (the forms controller
	// maps no plan error) — acceptable, proposals are pre-checked on create.
	const duplicate = await tx.plo.findFirst({
		where: { programId, code },
		select: { id: true },
	});
	if (duplicate) throw new PloDuplicateError(code);

	const created = await tx.plo.create({
		data: {
			id: crypto.randomUUID(),
			programId,
			code,
			description,
			targetAttainmentPct: target,
		},
	});
	return { ploId: created.id, ploCode: code };
});
