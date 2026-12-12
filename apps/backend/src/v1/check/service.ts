import { portfolioLevel, scorePortfolioCriterion } from "@lib/forms/portfolio";
import { EDITABLE_STATUSES } from "@lib/forms/state-machine";
import { registerSubmitGate, SubmitGateError } from "@lib/forms/submit-gates";
import { prisma } from "@lib/prisma";
import {
	assertProgramInScope,
	assertTargetInScope,
	submissionUnitWhere,
	type UnitScope,
	unitScopeForUser,
} from "@lib/unit-scope";
import { MIN_ATTAINMENT_PCT, round2 } from "@lib/validators/attainment";
import type { MidCycleStatus, Prisma } from "@prisma/generated/prisma/client";
import { submissionService } from "@v1/forms/service";
import {
	aggregateLikertRows,
	asArray,
	asNum,
	asRecord,
	asStr,
} from "@v1/forms/upstream-pull-compute";

import type {
	SaveCapstonePanelEvaluation,
	SaveCloPerceptionSurvey,
	SaveExhibitionFeedback,
	SaveMidCycleAttainment,
	SavePeerObservation,
	SavePortfolioAssessment,
	SaveStudentExitSurvey,
} from "./model";

// --- Form type codes -----------------------------------------------------------

const MID_CYCLE_CODE = "mid_cycle_attainment";
const PEER_OBS_CODE = "peer_observation";
const EXHIBITION_CODE = "exhibition_feedback";
const CLO_SURVEY_CODE = "clo_perception_survey";
const EXIT_SURVEY_CODE = "student_exit_survey";
const PORTFOLIO_ASSESS_CODE = "portfolio_assessment_record";
const CAPSTONE_PANEL_CODE = "capstone_panel_evaluation";

const FORM_TYPES = {
	[MID_CYCLE_CODE]: {
		name: "Mid-Cycle CLO Attainment Summary",
		sequenceNo: 21,
	},
	[PEER_OBS_CODE]: { name: "Peer Observation Record", sequenceNo: 22 },
	[EXHIBITION_CODE]: {
		name: "Portfolio Exhibition Industry Feedback Record",
		sequenceNo: 23,
	},
	[CLO_SURVEY_CODE]: {
		name: "CLO Achievement Perception Survey Tabulation",
		sequenceNo: 24,
	},
	[EXIT_SURVEY_CODE]: {
		name: "Student Exit Survey Tabulation",
		sequenceNo: 25,
	},
	[PORTFOLIO_ASSESS_CODE]: {
		name: "Portfolio Assessment Record with CLO Evidence",
		sequenceNo: 26,
	},
	[CAPSTONE_PANEL_CODE]: {
		name: "Capstone/Culminating Panel Evaluation Sheet",
		sequenceNo: 27,
	},
} as const;

type CheckFormCode = keyof typeof FORM_TYPES;

// --- Errors --------------------------------------------------------------------

export class CheckSubmissionNotFoundError extends Error {
	constructor(id: string) {
		super(`CHECK submission '${id}' not found`);
		this.name = "CheckSubmissionNotFoundError";
	}
}

export class CheckInvalidEditError extends Error {
	constructor(form: string) {
		super(
			`${form} content may only be edited while the submission is draft or returned.`,
		);
		this.name = "CheckInvalidEditError";
	}
}

// --- Shared helpers ------------------------------------------------------------

async function ensureCheckFormType(code: CheckFormCode): Promise<string> {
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
				pdcaStage: "CHECK",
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

async function checkAudit(
	userId: string,
	action: string,
	details: Record<string, unknown>,
): Promise<void> {
	await prisma.auditLog.create({
		data: {
			id: crypto.randomUUID(),
			userId,
			action,
			moduleAffected: "check",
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
	if (!submission) throw new CheckSubmissionNotFoundError(submissionId);
	if (
		!EDITABLE_STATUSES.includes(
			submission.status as (typeof EDITABLE_STATUSES)[number],
		)
	) {
		throw new CheckInvalidEditError(form);
	}
}

async function ensureCheckDraft(
	code: CheckFormCode,
	programId: string,
	termId: string,
	userId: string,
): Promise<{ id: string }> {
	// NOTE: unit check before the reuse lookup — otherwise a scoped caller
	// could adopt (and then be handed the id of) another unit's open draft.
	await assertTargetInScope(await unitScopeForUser(userId), { programId });

	const formTypeId = await ensureCheckFormType(code);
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

export async function listCheckSubmissions(
	formTypeCode: CheckFormCode,
	opts: { unit: UnitScope; programId?: string; termId?: string },
): Promise<
	Array<{
		id: string;
		status: string;
		currentApproverRole: string | null;
		createdAt: Date;
		updatedAt: Date;
		program: { code: string; name: string } | null;
	}>
> {
	// NOTE: `unit` is required, never defaulted — a missed call site is a
	// typecheck error rather than an institution-wide list. A foreign
	// `?programId=` is refused (403) before the query.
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

// --- F08 mid_cycle_attainment -------------------------------------------------

export class MidCycleAttainmentService {
	async init(programId: string, termId: string, userId: string) {
		const draft = await ensureCheckDraft(
			MID_CYCLE_CODE,
			programId,
			termId,
			userId,
		);
		await checkAudit(userId, "mid_cycle_attainment.initialized", {
			targetRecordId: draft.id,
			programId,
			termId,
		});
		return draft;
	}

	async get(submissionId: string) {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: {
				id: true,
				formData: true,
				status: true,
				midCycleCohortRows: {
					orderBy: [{ yearLevel: "asc" }, { cloCode: "asc" }],
				},
			},
		});
		if (!submission) throw new CheckSubmissionNotFoundError(submissionId);
		return {
			id: submission.id,
			status: submission.status,
			header: (submission.formData as Record<string, unknown>)?.header ?? {},
			cohortRows: submission.midCycleCohortRows,
		};
	}

	async save(
		submissionId: string,
		userId: string,
		body: SaveMidCycleAttainment,
	) {
		await assertEditable(submissionId, "Mid-Cycle Attainment");

		if (body.header) {
			await mergeFormData(submissionId, { header: body.header });
		}

		await prisma.midCycleCohortRow.deleteMany({
			where: { midCycleAttainmentId: submissionId },
		});
		if (body.cohortRows.length > 0) {
			await prisma.midCycleCohortRow.createMany({
				data: body.cohortRows.map((row) => ({
					id: crypto.randomUUID(),
					midCycleAttainmentId: submissionId,
					yearLevel: row.yearLevel,
					cloCode: row.cloCode,
					cloDescription: row.cloDescription ?? null,
					attainmentPct: row.attainmentPct,
					benchmarkPct: row.benchmarkPct ?? 70,
					status: (row.status ?? "pending") as MidCycleStatus,
					studentCount: row.studentCount ?? 0,
					belowTargetCount: row.belowTargetCount ?? 0,
				})),
			});
		}

		await checkAudit(userId, "mid_cycle_attainment.saved", {
			targetRecordId: submissionId,
		});
		return this.get(submissionId);
	}
}

// --- F10 peer_observation -----------------------------------------------------

export class PeerObservationService {
	async init(programId: string, termId: string, userId: string) {
		const draft = await ensureCheckDraft(
			PEER_OBS_CODE,
			programId,
			termId,
			userId,
		);
		await checkAudit(userId, "peer_observation.initialized", {
			targetRecordId: draft.id,
			programId,
			termId,
		});
		return draft;
	}

	async get(submissionId: string) {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: {
				id: true,
				formData: true,
				status: true,
			},
		});
		if (!submission) throw new CheckSubmissionNotFoundError(submissionId);
		const data = (submission.formData ?? {}) as Record<string, unknown>;
		return {
			id: submission.id,
			status: submission.status,
			header: data.header ?? {},
			criteria: data.criteria ?? {},
			strengths: data.strengths ?? null,
			areasForImprovement: data.areasForImprovement ?? null,
			cqiImplications: data.cqiImplications ?? null,
		};
	}

	async save(submissionId: string, userId: string, body: SavePeerObservation) {
		await assertEditable(submissionId, "Peer Observation");

		const patch: Record<string, unknown> = {};
		if (body.header) patch.header = body.header;
		if (body.criteria) patch.criteria = body.criteria;
		if (body.strengths !== undefined) patch.strengths = body.strengths;
		if (body.areasForImprovement !== undefined)
			patch.areasForImprovement = body.areasForImprovement;
		if (body.cqiImplications !== undefined)
			patch.cqiImplications = body.cqiImplications;

		await mergeFormData(submissionId, patch);
		await checkAudit(userId, "peer_observation.saved", {
			targetRecordId: submissionId,
		});
		return this.get(submissionId);
	}
}

// --- F11 exhibition_feedback --------------------------------------------------

export class ExhibitionFeedbackService {
	async init(programId: string, termId: string, userId: string) {
		const draft = await ensureCheckDraft(
			EXHIBITION_CODE,
			programId,
			termId,
			userId,
		);
		await checkAudit(userId, "exhibition_feedback.initialized", {
			targetRecordId: draft.id,
			programId,
			termId,
		});
		return draft;
	}

	async get(submissionId: string) {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: {
				id: true,
				formData: true,
				status: true,
				exhibitionGuestRows: { orderBy: { guestName: "asc" } },
			},
		});
		if (!submission) throw new CheckSubmissionNotFoundError(submissionId);
		return {
			id: submission.id,
			status: submission.status,
			header: (submission.formData as Record<string, unknown>)?.header ?? {},
			guests: submission.exhibitionGuestRows,
			qualitativeFeedback:
				(submission.formData as Record<string, unknown>)?.qualitativeFeedback ??
				null,
		};
	}

	async save(
		submissionId: string,
		userId: string,
		body: SaveExhibitionFeedback,
	) {
		await assertEditable(submissionId, "Exhibition Feedback");

		if (body.header) {
			await mergeFormData(submissionId, {
				header: body.header,
				qualitativeFeedback: body.qualitativeFeedback ?? null,
			});
		} else if (body.qualitativeFeedback !== undefined) {
			await mergeFormData(submissionId, {
				qualitativeFeedback: body.qualitativeFeedback,
			});
		}

		await prisma.exhibitionGuestRow.deleteMany({
			where: { exhibitionFeedbackId: submissionId },
		});
		if (body.guests.length > 0) {
			await prisma.exhibitionGuestRow.createMany({
				data: body.guests.map((row) => ({
					id: crypto.randomUUID(),
					exhibitionFeedbackId: submissionId,
					guestName: row.guestName,
					guestAffiliation: row.guestAffiliation ?? null,
					ploRatings: row.ploRatings as Prisma.InputJsonValue,
					overallComments: row.overallComments ?? null,
				})),
			});
		}

		// NOTE: filed view/PDF read formData only — mirror the guest rows there.
		await mergeFormData(submissionId, {
			guests: body.guests.map((row) => ({
				guestName: row.guestName,
				guestAffiliation: row.guestAffiliation ?? null,
				emailContact: row.emailContact ?? null,
				ploRatings: row.ploRatings,
				overallComments: row.overallComments ?? null,
			})),
		});

		await checkAudit(userId, "exhibition_feedback.saved", {
			targetRecordId: submissionId,
		});
		return this.get(submissionId);
	}
}

// --- F12 clo_perception_survey ------------------------------------------------

export class CloPerceptionSurveyService {
	async init(programId: string, termId: string, userId: string) {
		const draft = await ensureCheckDraft(
			CLO_SURVEY_CODE,
			programId,
			termId,
			userId,
		);
		await checkAudit(userId, "clo_perception_survey.initialized", {
			targetRecordId: draft.id,
			programId,
			termId,
		});
		return draft;
	}

	async get(submissionId: string) {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: {
				id: true,
				formData: true,
				status: true,
			},
		});
		if (!submission) throw new CheckSubmissionNotFoundError(submissionId);
		const data = (submission.formData ?? {}) as Record<string, unknown>;
		return {
			id: submission.id,
			status: submission.status,
			header: data.header ?? {},
			cloRows: data.cloRows ?? [],
			divergenceNotes: data.divergenceNotes ?? null,
		};
	}

	async save(
		submissionId: string,
		userId: string,
		body: SaveCloPerceptionSurvey,
	) {
		await assertEditable(submissionId, "CLO Perception Survey");

		const patch: Record<string, unknown> = {};
		if (body.header) patch.header = body.header;
		if (body.cloRows) patch.cloRows = body.cloRows;
		if (body.divergenceNotes !== undefined)
			patch.divergenceNotes = body.divergenceNotes;

		await mergeFormData(submissionId, patch);
		await checkAudit(userId, "clo_perception_survey.saved", {
			targetRecordId: submissionId,
		});
		return this.get(submissionId);
	}

	async pullUpstream(submissionId: string, userId: string) {
		await assertEditable(submissionId, "CLO Perception Survey");
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: { id: true, programId: true, termId: true, formData: true },
		});
		if (!submission) throw new CheckSubmissionNotFoundError(submissionId);

		const surveyType = await prisma.formType.findUnique({
			where: { code: "clo_achievement_survey" },
			select: { id: true },
		});
		const f15Exact =
			surveyType && submission.programId
				? await prisma.formSubmission.findMany({
						where: {
							formTypeId: surveyType.id,
							programId: submission.programId,
							termId: submission.termId,
							status: { in: ["submitted", "approved"] },
						},
						select: { id: true, formData: true },
					})
				: [];
		const f15s =
			f15Exact.length > 0
				? f15Exact
				: surveyType && submission.programId
					? await prisma.formSubmission.findMany({
							where: {
								formTypeId: surveyType.id,
								programId: submission.programId,
								status: { in: ["submitted", "approved"] },
							},
							select: { id: true, formData: true },
						})
					: [];

		const existingData = asRecord(submission.formData);
		const existingHeader = asRecord(existingData.header);
		const targetCourseCode = asStr(existingHeader.courseCode);

		const flatCloRows: Array<{
			code: string;
			statement?: string;
			rating?: unknown;
			rating5Count?: unknown;
			rating4Count?: unknown;
			rating3Count?: unknown;
			rating2Count?: unknown;
			rating1Count?: unknown;
		}> = [];

		for (const item of f15s) {
			const data = asRecord(item.formData);
			const h = asRecord(data.header);
			if (
				targetCourseCode &&
				asStr(h.courseCode) &&
				asStr(h.courseCode).toLowerCase() !== targetCourseCode.toLowerCase()
			) {
				continue;
			}
			for (const row of asArray(data.cloRows)) {
				const code = asStr(row.cloCode);
				if (!code) continue;
				flatCloRows.push({
					code,
					statement: asStr(row.statement),
					rating: row.rating,
					rating5Count: row.rating5Count,
					rating4Count: row.rating4Count,
					rating3Count: row.rating3Count,
					rating2Count: row.rating2Count,
					rating1Count: row.rating1Count,
				});
			}
		}

		// Compute direct CLO attainment % for comparison in this program & term
		const cloAttainments = submission.programId
			? await prisma.cloAttainment.findMany({
					where: {
						classSection: {
							termId: submission.termId,
							course: {
								programId: submission.programId,
								...(targetCourseCode ? { code: targetCourseCode } : {}),
							},
						},
					},
					include: { clo: { select: { code: true } } },
				})
			: [];

		const directByClo = new Map<string, { attained: number; total: number }>();
		for (const ca of cloAttainments) {
			const prev = directByClo.get(ca.clo.code) ?? { attained: 0, total: 0 };
			prev.total += 1;
			if (Number(ca.compositeScorePct) >= MIN_ATTAINMENT_PCT) {
				prev.attained += 1;
			}
			directByClo.set(ca.clo.code, prev);
		}

		const cloRows = aggregateLikertRows(flatCloRows).map((r) => {
			const direct = directByClo.get(r.code);
			const directAttainmentPct =
				direct && direct.total > 0
					? round2((direct.attained / direct.total) * 100)
					: undefined;
			return {
				cloCode: r.code,
				statement: r.statement,
				rating5Count: r.rating5Count,
				rating4Count: r.rating4Count,
				rating3Count: r.rating3Count,
				rating2Count: r.rating2Count,
				rating1Count: r.rating1Count,
				...(directAttainmentPct !== undefined ? { directAttainmentPct } : {}),
			};
		});

		const totalRespondents = f15s.length;
		const enrolled = asNum(existingHeader.totalEnrolled);
		const responseRatePct =
			enrolled && enrolled > 0
				? round2((totalRespondents / enrolled) * 100)
				: existingHeader.responseRatePct;

		await mergeFormData(submissionId, {
			header: {
				...existingHeader,
				totalRespondents,
				...(responseRatePct !== undefined ? { responseRatePct } : {}),
			},
			cloRows,
		});
		await checkAudit(userId, "clo_perception_survey.upstream_pulled", {
			targetRecordId: submissionId,
			sourceCount: f15s.length,
		});
		return {
			sourceCount: f15s.length,
			...(await this.get(submissionId)),
		};
	}
}

// --- F17 student_exit_survey --------------------------------------------------

export class StudentExitSurveyService {
	async init(programId: string, termId: string, userId: string) {
		const draft = await ensureCheckDraft(
			EXIT_SURVEY_CODE,
			programId,
			termId,
			userId,
		);
		await checkAudit(userId, "student_exit_survey.initialized", {
			targetRecordId: draft.id,
			programId,
			termId,
		});
		return draft;
	}

	async get(submissionId: string) {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: {
				id: true,
				formData: true,
				status: true,
			},
		});
		if (!submission) throw new CheckSubmissionNotFoundError(submissionId);
		const data = (submission.formData ?? {}) as Record<string, unknown>;
		return {
			id: submission.id,
			status: submission.status,
			header: data.header ?? {},
			ploRows: data.ploRows ?? [],
			divergenceInvestigationNotes: data.divergenceInvestigationNotes ?? null,
			qualitativeThemes: data.qualitativeThemes ?? null,
		};
	}

	async save(
		submissionId: string,
		userId: string,
		body: SaveStudentExitSurvey,
	) {
		await assertEditable(submissionId, "Student Exit Survey");

		const patch: Record<string, unknown> = {};
		if (body.header) patch.header = body.header;
		if (body.ploRows) patch.ploRows = body.ploRows;
		if (body.divergenceInvestigationNotes !== undefined)
			patch.divergenceInvestigationNotes = body.divergenceInvestigationNotes;
		if (body.qualitativeThemes !== undefined)
			patch.qualitativeThemes = body.qualitativeThemes;

		await mergeFormData(submissionId, patch);
		await checkAudit(userId, "student_exit_survey.saved", {
			targetRecordId: submissionId,
		});
		return this.get(submissionId);
	}

	async pullUpstream(submissionId: string, userId: string) {
		await assertEditable(submissionId, "Student Exit Survey");
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: { id: true, programId: true, termId: true, formData: true },
		});
		if (!submission) throw new CheckSubmissionNotFoundError(submissionId);

		const exitType = await prisma.formType.findUnique({
			where: { code: "student_exit_questionnaire" },
			select: { id: true },
		});
		const f19Exact =
			exitType && submission.programId
				? await prisma.formSubmission.findMany({
						where: {
							formTypeId: exitType.id,
							programId: submission.programId,
							termId: submission.termId,
							status: { in: ["submitted", "approved"] },
						},
						select: { id: true, formData: true },
					})
				: [];
		const f19s =
			f19Exact.length > 0
				? f19Exact
				: exitType && submission.programId
					? await prisma.formSubmission.findMany({
							where: {
								formTypeId: exitType.id,
								programId: submission.programId,
								status: { in: ["submitted", "approved"] },
							},
							select: { id: true, formData: true },
						})
					: [];

		const yearCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };
		const ploYearBuckets = new Map<
			string,
			{
				ploCode: string;
				description: string;
				byYear: Record<number, number[]>;
			}
		>();

		for (const item of f19s) {
			const data = asRecord(item.formData);
			const h = asRecord(data.header);
			const yearMatch = asStr(h.yearLevel).match(/[1-4]/);
			const yearLevel = yearMatch ? Number(yearMatch[0]) : 4;
			if (yearLevel >= 1 && yearLevel <= 4) {
				yearCounts[yearLevel as 1 | 2 | 3 | 4] += 1;
			}
			for (const row of asArray(data.ploRows)) {
				const code = asStr(row.ploCode);
				const r = asNum(row.rating);
				if (!code || r === null) continue;
				const bucket = ploYearBuckets.get(code) ?? {
					ploCode: code,
					description: asStr(row.statement),
					byYear: { 1: [], 2: [], 3: [], 4: [] },
				};
				if (!bucket.description && asStr(row.statement)) {
					bucket.description = asStr(row.statement);
				}
				if (yearLevel >= 1 && yearLevel <= 4) {
					bucket.byYear[yearLevel]?.push(r);
				}
				ploYearBuckets.set(code, bucket);
			}
		}

		const avg = (vals: number[] | undefined) =>
			vals && vals.length > 0
				? round2(vals.reduce((s, v) => s + v, 0) / vals.length)
				: undefined;

		const ploRows = [...ploYearBuckets.values()]
			.sort((a, b) =>
				a.ploCode.localeCompare(b.ploCode, undefined, { numeric: true }),
			)
			.map((b) => ({
				ploCode: b.ploCode,
				description: b.description,
				...(avg(b.byYear[1]) !== undefined
					? { y1AvgRating: avg(b.byYear[1]) }
					: {}),
				...(avg(b.byYear[2]) !== undefined
					? { y2AvgRating: avg(b.byYear[2]) }
					: {}),
				...(avg(b.byYear[3]) !== undefined
					? { y3AvgRating: avg(b.byYear[3]) }
					: {}),
				...(avg(b.byYear[4]) !== undefined
					? { y4AvgRating: avg(b.byYear[4]) }
					: {}),
			}));

		const existingData = asRecord(submission.formData);
		const existingHeader = asRecord(existingData.header);
		const totalRespondents = f19s.length;
		const totalEnrolled = asNum(existingHeader.totalEnrolled);
		const responseRatePct =
			totalEnrolled && totalEnrolled > 0
				? round2((totalRespondents / totalEnrolled) * 100)
				: existingHeader.responseRatePct;

		await mergeFormData(submissionId, {
			header: {
				...existingHeader,
				totalRespondents,
				year1Respondents: yearCounts[1],
				year2Respondents: yearCounts[2],
				year3Respondents: yearCounts[3],
				year4Respondents: yearCounts[4],
				...(responseRatePct !== undefined ? { responseRatePct } : {}),
			},
			ploRows,
		});
		await checkAudit(userId, "student_exit_survey.upstream_pulled", {
			targetRecordId: submissionId,
			sourceCount: f19s.length,
		});
		return {
			sourceCount: f19s.length,
			...(await this.get(submissionId)),
		};
	}
}

// --- F18 portfolio_assessment_record -----------------------------------------

export class PortfolioAssessmentService {
	async init(programId: string, termId: string, userId: string) {
		const draft = await ensureCheckDraft(
			PORTFOLIO_ASSESS_CODE,
			programId,
			termId,
			userId,
		);
		await checkAudit(userId, "portfolio_assessment_record.initialized", {
			targetRecordId: draft.id,
			programId,
			termId,
		});
		return draft;
	}

	async get(submissionId: string) {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: {
				id: true,
				formData: true,
				status: true,
				portfolioCriterionRows: { orderBy: { cloCode: "asc" } },
			},
		});
		if (!submission) throw new CheckSubmissionNotFoundError(submissionId);
		return {
			id: submission.id,
			status: submission.status,
			header: (submission.formData as Record<string, unknown>)?.header ?? {},
			criteriaRows: submission.portfolioCriterionRows.map((row) => {
				const attainmentPct =
					row.attainmentPct === null ? null : Number(row.attainmentPct);
				return {
					...row,
					consensusScore:
						row.consensusScore === null ? null : Number(row.consensusScore),
					attainmentPct,
					level: portfolioLevel(attainmentPct),
				};
			}),
		};
	}

	async save(
		submissionId: string,
		userId: string,
		body: SavePortfolioAssessment,
	) {
		await assertEditable(submissionId, "Portfolio Assessment Record");

		if (body.header) {
			await mergeFormData(submissionId, { header: body.header });
		}

		await prisma.portfolioCriterionRow.deleteMany({
			where: { portfolioAssessmentId: submissionId },
		});
		if (body.criteriaRows.length > 0) {
			await prisma.portfolioCriterionRow.createMany({
				data: body.criteriaRows.map((row) => {
					const { maxScore, consensusScore, attainmentPct } =
						scorePortfolioCriterion(row);
					return {
						id: crypto.randomUUID(),
						portfolioAssessmentId: submissionId,
						cloCode: row.cloCode,
						cloDescription: row.cloDescription ?? null,
						criterionName: row.criterionName,
						maxScore,
						assessor1Score: row.assessor1Score ?? null,
						assessor2Score: row.assessor2Score ?? null,
						industryScore: row.industryScore ?? null,
						consensusScore,
						attainmentPct,
						evidenceNotes: row.evidenceNotes ?? null,
					};
				}),
			});
		}

		await checkAudit(userId, "portfolio_assessment_record.saved", {
			targetRecordId: submissionId,
		});
		return this.get(submissionId);
	}
}

// --- F19 capstone_panel_evaluation -------------------------------------------

export class CapstonePanelEvaluationService {
	async init(programId: string, termId: string, userId: string) {
		const draft = await ensureCheckDraft(
			CAPSTONE_PANEL_CODE,
			programId,
			termId,
			userId,
		);
		await checkAudit(userId, "capstone_panel_evaluation.initialized", {
			targetRecordId: draft.id,
			programId,
			termId,
		});
		return draft;
	}

	async get(submissionId: string) {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: {
				id: true,
				formData: true,
				status: true,
				capstonePanelistRows: { orderBy: { panelistName: "asc" } },
			},
		});
		if (!submission) throw new CheckSubmissionNotFoundError(submissionId);
		const data = (submission.formData ?? {}) as Record<string, unknown>;
		return {
			id: submission.id,
			status: submission.status,
			header: data.header ?? {},
			panelistRows: submission.capstonePanelistRows,
			programReadinessDeclaration: data.programReadinessDeclaration ?? null,
			cqiActionRequired: data.cqiActionRequired ?? null,
		};
	}

	async save(
		submissionId: string,
		userId: string,
		body: SaveCapstonePanelEvaluation,
	) {
		await assertEditable(submissionId, "Capstone Panel Evaluation");

		const patch: Record<string, unknown> = {};
		if (body.header) patch.header = body.header;
		if (body.programReadinessDeclaration !== undefined)
			patch.programReadinessDeclaration = body.programReadinessDeclaration;
		if (body.cqiActionRequired !== undefined)
			patch.cqiActionRequired = body.cqiActionRequired;

		await mergeFormData(submissionId, patch);

		await prisma.capstonePanelistRow.deleteMany({
			where: { capstonePanelEvalId: submissionId },
		});
		if (body.panelistRows.length > 0) {
			await prisma.capstonePanelistRow.createMany({
				data: body.panelistRows.map((row) => ({
					id: crypto.randomUUID(),
					capstonePanelEvalId: submissionId,
					panelistName: row.panelistName,
					panelistRole: row.panelistRole,
					ploRatings: row.ploRatings as Prisma.InputJsonValue,
					overallComments: row.overallComments ?? null,
				})),
			});
		}

		await checkAudit(userId, "capstone_panel_evaluation.saved", {
			targetRecordId: submissionId,
		});
		return this.get(submissionId);
	}
}

// --- Submit gates --------------------------------------------------------------

// F11: Exhibition Feedback requires ≥3 industry guests
registerSubmitGate(EXHIBITION_CODE, async (submission) => {
	const guestCount = await prisma.exhibitionGuestRow.count({
		where: { exhibitionFeedbackId: submission.id },
	});
	if (guestCount < 3) {
		throw new SubmitGateError(
			EXHIBITION_CODE,
			`Exhibition Feedback blocked: requires at least 3 industry guests (found ${guestCount}).`,
		);
	}
});

// F19: Capstone Panel requires ≥2 faculty + ≥1 industry panelists
registerSubmitGate(CAPSTONE_PANEL_CODE, async (submission) => {
	const panelists = await prisma.capstonePanelistRow.findMany({
		where: { capstonePanelEvalId: submission.id },
		select: { panelistRole: true },
	});
	const facultyCount = panelists.filter(
		(p) => p.panelistRole === "faculty",
	).length;
	const industryCount = panelists.filter(
		(p) => p.panelistRole === "industry",
	).length;
	if (facultyCount < 2 || industryCount < 1) {
		throw new SubmitGateError(
			CAPSTONE_PANEL_CODE,
			`Capstone Panel blocked: requires at least 2 faculty + 1 industry panelist (found ${facultyCount} faculty, ${industryCount} industry).`,
		);
	}
});

// --- Singleton exports --------------------------------------------------------

export const midCycleAttainmentService = new MidCycleAttainmentService();
export const peerObservationService = new PeerObservationService();
export const exhibitionFeedbackService = new ExhibitionFeedbackService();
export const cloPerceptionSurveyService = new CloPerceptionSurveyService();
export const studentExitSurveyService = new StudentExitSurveyService();
export const portfolioAssessmentService = new PortfolioAssessmentService();
export const capstonePanelEvaluationService =
	new CapstonePanelEvaluationService();
