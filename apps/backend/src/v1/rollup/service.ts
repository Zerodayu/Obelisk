import type {
	AnalyticsCourseSubmission,
	AnalyticsSubmissionsPayload,
	AnalyticsSummaryResponse,
	EtlSnapshot,
} from "@lib/ingest/ingest-client";
import { ingestClient } from "@lib/ingest/ingest-client";
import { prisma } from "@lib/prisma";
import {
	assertClassSectionInScope,
	assertProgramInScope,
	assertTargetInScope,
	cloAttainmentUnitWhere,
	peoAttainmentUnitWhere,
	submissionUnitWhere,
	type UnitScope,
	unitScopeForUser,
} from "@lib/unit-scope";
import { round2 } from "@lib/validators/attainment";
import { Prisma } from "@prisma/generated/prisma/client";
import { aggregateClo, cloLevel, meanPct } from "@v1/car/compute";
import { submissionService } from "@v1/forms/service";

import {
	attainmentStatus,
	buildCohortLines,
	type CohortEntryInput,
	type CohortPloEntryInput,
	resolveRunCloPloMapping,
	resolveRunCloTargets,
	SCORE_BANDS,
	scoreBandOf,
	summarizeRunAtRiskFlags,
} from "./compute";
import type {
	CloAttainmentPayload,
	CloSectionSummary,
	CloSummaryPayload,
	CloSummaryRow,
	CohortAnnotations,
	CohortPayload,
	CohortStudentRow,
	CohortStudentsPayload,
	PloSummaryPayload,
	PloSummaryRow,
	RollupSubmissionListItem,
} from "./model";

const CLO_SUMMARY_FORM_TYPE_CODE = "clo_attainment_summary";
const PLO_SUMMARY_FORM_TYPE_CODE = "plo_attainment_summary";
const COHORT_TRACKING_FORM_TYPE_CODE = "cohort_tracking";
const MIN_ATTAINMENT_PCT = 70;
const EDITABLE_STATUSES = ["draft", "returned"] as const;
// NOTE: statuses whose row ensureDraft reuses — snapshot lookups must match.
const LIVE_STATUSES = [...EDITABLE_STATUSES, "submitted", "approved"] as const;

/**
 * Runs a draft find+create in one serializable tx so concurrent generates
 * serialize instead of each inserting a parallel draft (P2034 → retry).
 */
async function withDraftTx<T>(
	run: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
	for (let attempt = 0; attempt < 3; attempt++) {
		try {
			return await prisma.$transaction(run, {
				isolationLevel: "Serializable",
			});
		} catch (error) {
			const retryable =
				error instanceof Prisma.PrismaClientKnownRequestError &&
				error.code === "P2034";
			if (!retryable || attempt === 2) throw error;
		}
	}
	throw new Error("withDraftTx: exhausted retries"); // NOTE: unreachable — loop returns or throws
}

export class RollupSourceNotFoundError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "RollupSourceNotFoundError";
	}
}

export class RollupSubmissionNotFoundError extends Error {
	constructor(id: string) {
		super(`Roll-up submission '${id}' not found`);
		this.name = "RollupSubmissionNotFoundError";
	}
}

export class RollupInvalidEditError extends Error {
	constructor(form: string) {
		super(
			`${form} content may only be edited while the submission is draft or returned.`,
		);
		this.name = "RollupInvalidEditError";
	}
}

type AttainmentRow = Prisma.CloAttainmentGetPayload<{
	include: {
		clo: {
			select: {
				code: true;
				description: true;
				targetAttainmentPct: true;
				cloToPloMaps: {
					select: { plo: { select: { code: true; description: true } } };
				};
			};
		};
	};
}>;

/** CLO rows as loaded for the cohort grid: student cohort + section term + CLO→PLO map. */
type CohortAttainmentRow = Prisma.CloAttainmentGetPayload<{
	include: {
		clo: {
			select: {
				code: true;
				description: true;
				cloToPloMaps: {
					select: { plo: { select: { code: true; description: true } } };
				};
			};
		};
		student: { select: { yearLevel: true } };
		classSection: { select: { termId: true } };
	};
}>;

// --- CloSummaryService -----------------------------------------------------
// F14 `clo_attainment_summary`: a per-class-section CLO attainment summary
// assembled live from the section's stored `CloAttainment` rows (CAR mirror).

export class CloSummaryService {
	async ensureFormType(): Promise<string> {
		return ensureRollupFormType(
			CLO_SUMMARY_FORM_TYPE_CODE,
			"CLO Attainment Summary (Full Term)",
			14,
		);
	}

	/** Creates a CLO-summary draft for a class section if none exists yet. */
	async ensureDraft(
		classSectionId: string,
		userId: string,
		computationRunId?: string,
	): Promise<{ id: string }> {
		// NOTE: unit check before the reuse lookup — otherwise a scoped caller
		// could adopt (and then be handed the id of) another unit's open draft.
		await assertTargetInScope(await unitScopeForUser(userId), {
			classSectionId,
		});

		const formTypeId = await this.ensureFormType();
		// NOTE: serializable find+create — concurrent generates can't double-draft.
		return withDraftTx(async (tx) => {
			const existing = await tx.formSubmission.findFirst({
				where: {
					formTypeId,
					classSectionId,
					status: { in: [...LIVE_STATUSES] },
				},
				orderBy: { createdAt: "desc" },
				select: { id: true },
			});
			if (existing) return existing;

			const section = await tx.classSection.findUnique({
				where: { id: classSectionId },
				select: { termId: true, course: { select: { programId: true } } },
			});
			if (!section) {
				throw new RollupSourceNotFoundError(
					`Class section '${classSectionId}' not found`,
				);
			}

			const created = await submissionService.create(
				{
					formTypeId,
					classSectionId,
					programId: section.course.programId,
					termId: section.termId,
					formData: computationRunId ? { computationRunId } : {},
				},
				userId,
				tx,
			);
			return { id: created.id };
		});
	}

	async generate(
		classSectionId: string,
		computationRunId?: string,
		userId?: string,
	): Promise<CloSummaryPayload> {
		const run = await this.resolveRun(classSectionId, computationRunId);

		const section = await prisma.classSection.findUnique({
			where: { id: classSectionId },
			select: {
				sectionCode: true,
				course: {
					select: {
						code: true,
						title: true,
						program: { select: { code: true, name: true } },
					},
				},
				term: { select: { schoolYear: true, semester: true } },
			},
		});
		if (!section) {
			throw new RollupSourceNotFoundError(
				`Class section '${classSectionId}' not found`,
			);
		}

		const [attainments, atRiskCounts] = await Promise.all([
			prisma.cloAttainment.findMany({
				where: { classSectionId, computationRunId: run.id },
				include: {
					clo: {
						select: {
							code: true,
							description: true,
							targetAttainmentPct: true,
							cloToPloMaps: {
								select: { plo: { select: { code: true, description: true } } },
							},
						},
					},
				},
				orderBy: { clo: { code: "asc" } },
			}),
			countRunAtRisk(classSectionId, run.id),
		]);

		const snapshot = (run.etlSnapshotJson ??
			null) as Partial<EtlSnapshot> | null;
		const rows = buildCloRows(attainments, snapshot);

		const averagePct = meanPct(rows.map((row) => row.weightedAvgPct));
		const summary: CloSectionSummary = {
			averagePct,
			level: averagePct === null ? null : cloLevel(averagePct),
			belowCount: rows.filter((row) => row.status === "NOT MET").length,
			totalCount: rows.length,
			cloAttainmentRatePct:
				rows.length === 0
					? null
					: meanPct(rows.map((row) => row.cloAttainmentRatePct)),
			atRiskStudentsCount: atRiskCounts.atRiskStudentsCount,
			atRiskFlagsCount: atRiskCounts.atRiskFlagsCount,
		};

		const submission = await this.findSectionSubmission(classSectionId);
		if (submission && userId) {
			await snapshotFormData(submission.id, "computed", {
				generatedAt: new Date().toISOString(),
				summary,
				rows,
			});
			await audit(userId, "clo_attainment_summary.generated", {
				targetRecordId: submission.id,
				classSectionId,
				computationRunId: run.id,
			});
		}

		return {
			classSectionId,
			computationRunId: run.id,
			formSubmissionId: submission?.id ?? null,
			generatedAt: new Date().toISOString(),
			course: { code: section.course.code, title: section.course.title },
			sectionCode: section.sectionCode,
			program: {
				code: section.course.program.code,
				name: section.course.program.name,
			},
			term: {
				schoolYear: section.term.schoolYear,
				semester: section.term.semester,
			},
			summary,
			rows,
		};
	}

	async generateFromSubmission(
		submissionId: string,
		userId?: string,
	): Promise<CloSummaryPayload> {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: { classSectionId: true, formData: true },
		});
		if (!submission) throw new RollupSubmissionNotFoundError(submissionId);
		if (!submission.classSectionId) {
			throw new RollupSourceNotFoundError(
				`CLO summary '${submissionId}' has no attached class section.`,
			);
		}
		const savedRunId = (submission.formData as { computationRunId?: string })
			?.computationRunId;
		return this.generate(submission.classSectionId, savedRunId, userId);
	}

	private async findSectionSubmission(classSectionId: string) {
		const formTypeId = await this.ensureFormType();
		// NOTE: live statuses only — never snapshot into an archived cycle's row.
		return prisma.formSubmission.findFirst({
			where: {
				formTypeId,
				classSectionId,
				status: { in: [...LIVE_STATUSES] },
			},
			orderBy: { createdAt: "desc" },
			select: { id: true },
		});
	}

	private async resolveRun(
		classSectionId: string,
		computationRunId?: string,
	): Promise<{ id: string; etlSnapshotJson: unknown }> {
		if (computationRunId) {
			const run = await prisma.computationRun.findFirst({
				where: { id: computationRunId, scope: classSectionId },
				select: { id: true, etlSnapshotJson: true },
			});
			if (run) return run;
			throw new RollupSourceNotFoundError(
				`Computation run '${computationRunId}' not found for class section '${classSectionId}'`,
			);
		}
		const run = await prisma.computationRun.findFirst({
			where: { scope: classSectionId },
			orderBy: { runAt: "desc" },
			select: { id: true, etlSnapshotJson: true },
		});
		if (!run) {
			throw new RollupSourceNotFoundError(
				`No computation run found for class section '${classSectionId}'. Upload a class record first.`,
			);
		}
		return run;
	}
}

// --- PloSummaryService -----------------------------------------------------
// F15 `plo_attainment_summary`: feeds section snapshots to python-server
// `/analytics/summary` (Formulas 7A/7C); persists `PloAttainment` per fresh `ComputationRun`.

export type AnalyticsSummaryFetcher = (
	payload: AnalyticsSubmissionsPayload,
) => Promise<AnalyticsSummaryResponse>;

const defaultFetcher: AnalyticsSummaryFetcher = (payload) =>
	ingestClient.analyticsSummary(payload);

export class PloSummaryService {
	constructor(
		private readonly fetchSummary: AnalyticsSummaryFetcher = defaultFetcher,
	) {}

	async ensureFormType(): Promise<string> {
		return ensureRollupFormType(
			PLO_SUMMARY_FORM_TYPE_CODE,
			"PLO Attainment Summary",
			15,
		);
	}

	async ensureDraft(
		programId: string,
		termId: string,
		userId: string,
	): Promise<{ id: string }> {
		// NOTE: unit check before the reuse lookup — otherwise a scoped caller
		// could adopt (and then be handed the id of) another unit's open draft.
		await assertTargetInScope(await unitScopeForUser(userId), { programId });

		const formTypeId = await this.ensureFormType();
		// NOTE: serializable find+create — concurrent generates can't double-draft.
		return withDraftTx(async (tx) => {
			const existing = await tx.formSubmission.findFirst({
				where: {
					formTypeId,
					programId,
					termId,
					status: { in: [...LIVE_STATUSES] },
				},
				orderBy: { createdAt: "desc" },
				select: { id: true },
			});
			if (existing) return existing;

			const created = await submissionService.create(
				{ formTypeId, programId, termId, formData: {} },
				userId,
				tx,
			);
			return { id: created.id };
		});
	}

	async generate(
		programId: string,
		termId: string,
		userId?: string,
		scope?: {
			program_code?: string;
			course_code?: string;
			instructor_name?: string;
		},
	): Promise<PloSummaryPayload> {
		const [program, term] = await Promise.all([
			prisma.program.findUnique({
				where: { id: programId },
				select: {
					id: true,
					code: true,
					name: true,
					plos: {
						select: {
							id: true,
							code: true,
							description: true,
							targetAttainmentPct: true,
						},
					},
				},
			}),
			prisma.academicTerm.findUnique({
				where: { id: termId },
				select: { schoolYear: true, semester: true },
			}),
		]);
		if (!program || !term) {
			throw new RollupSourceNotFoundError(
				`Program '${programId}' or term '${termId}' not found`,
			);
		}

		const { submissions, fed, sectionCount } = await this.loadSubmissions(
			program.id,
			program.name,
			program.code,
			termId,
		);

		const response = await this.fetchSummary({
			period: {
				type: "semester",
				label: `${term.schoolYear} ${term.semester}`,
			},
			submissions,
			// NOTE: scope filters narrow python rollups; program scope stays within caller's program.
			...(scope?.program_code?.trim()
				? { program_code: scope.program_code.trim() }
				: {}),
			...(scope?.course_code?.trim()
				? { course_code: scope.course_code.trim() }
				: {}),
			...(scope?.instructor_name?.trim()
				? { instructor_name: scope.instructor_name.trim() }
				: {}),
		});

		const programSummary = response.program_summary[program.name];
		if (!programSummary) {
			throw new RollupSourceNotFoundError(
				`Python summary returned no data for program '${program.name}'. Upload and persist class records for the term first.`,
			);
		}

		const ploRows: PloSummaryRow[] = [];
		let belowCount = 0;
		for (const plo of program.plos) {
			const ps = programSummary.plos[plo.code];
			if (!ps) continue;

			const attainedPct = toPct(ps.plo_attainment_direct_only);
			const studentsBelow = await this.countStudentsBelowTarget(
				programId,
				termId,
				plo.id,
				Number(plo.targetAttainmentPct),
			);
			ploRows.push({
				ploCode: plo.code,
				ploDescription: plo.description,
				targetAttainmentPct: Number(plo.targetAttainmentPct),
				attainedPct,
				achieved: attainedPct >= Number(plo.targetAttainmentPct),
				studentsBelowTargetCount: studentsBelow,
				completenessPct: toPct(ps.plo_completeness_pct),
				// NOTE: python `clo_attainment_rate_pct` is already 0-100 (not a fraction).
				cloAttainmentRatePct:
					ps.clo_attainment_rate_pct == null
						? null
						: round2(ps.clo_attainment_rate_pct),
				rule3Met: ps.plo_rule3_met,
				mappedClos: (ps.mapped_clos ?? []).map((mapped) => ({
					cloCode: mapped.clo_code,
					meanAttainmentPct: toPct(mapped.mean_attainment_pct),
					rule1Met: mapped.rule1_met,
				})),
			});
			if (attainedPct < Number(plo.targetAttainmentPct)) belowCount++;
		}

		const summaryAverage = meanPct(ploRows.map((row) => row.attainedPct));
		const computationRunId = await this.persistPloAttainment(
			programId,
			termId,
			ploRows,
			new Map(program.plos.map((plo) => [plo.code, plo.id])),
			userId,
		);

		const submission = await this.findProgramTermSubmission(programId, termId);
		if (submission && userId) {
			await snapshotFormData(submission.id, "computed", {
				generatedAt: new Date().toISOString(),
				feed: { sections: sectionCount, fed },
				summary: {
					averagePct: summaryAverage,
					belowCount,
					cloAttainmentRatePct:
						typeof programSummary.clo_attainment_rate_pct === "number"
							? round2(programSummary.clo_attainment_rate_pct)
							: null,
				},
				plos: ploRows,
			});
			await audit(userId, "plo_attainment_summary.generated", {
				targetRecordId: submission.id,
				programId,
				termId,
				computationRunId,
			});
		}

		return {
			programId,
			termId,
			computationRunId,
			formSubmissionId: submission?.id ?? null,
			generatedAt: new Date().toISOString(),
			program: { code: program.code, name: program.name },
			term: { schoolYear: term.schoolYear, semester: term.semester },
			feed: { sections: sectionCount, fed },
			summary: {
				averagePct: summaryAverage,
				belowCount,
				cloAttainmentRatePct:
					typeof programSummary.clo_attainment_rate_pct === "number"
						? round2(programSummary.clo_attainment_rate_pct)
						: null,
			},
			plos: ploRows,
		};
	}

	async generateFromSubmission(
		submissionId: string,
		userId?: string,
	): Promise<PloSummaryPayload> {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: {
				id: true,
				programId: true,
				termId: true,
				formData: true,
				program: { select: { code: true, name: true } },
				term: { select: { schoolYear: true, semester: true } },
			},
		});
		if (!submission) throw new RollupSubmissionNotFoundError(submissionId);

		const emptyPayload = (): PloSummaryPayload => ({
			programId: submission.programId ?? "",
			termId: submission.termId,
			computationRunId: "",
			formSubmissionId: submission.id,
			generatedAt: new Date().toISOString(),
			program: submission.program ?? { code: "", name: "" },
			term: submission.term ?? { schoolYear: "", semester: "" },
			feed: { sections: 0, fed: 0 },
			summary: {
				averagePct: null,
				belowCount: 0,
				cloAttainmentRatePct: null,
			},
			plos: [],
		});

		if (!submission.programId) {
			return emptyPayload();
		}

		try {
			return await this.generate(
				submission.programId,
				submission.termId,
				userId,
			);
		} catch {
			// NOTE: python-server may be offline (`ECONNREFUSED`) or no new
			// class-record snapshots exist yet — fall back to snapshotted
			// `formData.computed`, persisted `PloAttainment` rows, or a clean
			// empty payload so dashboard reads never surface an unhandled 500.
			const stored = (
				submission.formData as {
					computed?: {
						generatedAt?: string;
						feed?: { sections?: number; fed?: number };
						summary?: {
							averagePct?: number | null;
							belowCount?: number;
							cloAttainmentRatePct?: number | null;
						};
						plos?: PloSummaryRow[];
					};
				} | null
			)?.computed;
			if (stored && Array.isArray(stored.plos) && stored.plos.length > 0) {
				const plos = [...stored.plos].sort((a, b) =>
					codeOrder(a.ploCode, b.ploCode),
				);
				return {
					programId: submission.programId,
					termId: submission.termId,
					computationRunId: "",
					formSubmissionId: submission.id,
					generatedAt: stored.generatedAt ?? new Date().toISOString(),
					program: submission.program ?? { code: "", name: "" },
					term: submission.term ?? { schoolYear: "", semester: "" },
					feed: {
						sections: stored.feed?.sections ?? 0,
						fed: stored.feed?.fed ?? 0,
					},
					summary: {
						averagePct:
							stored.summary?.averagePct ??
							meanPct(plos.map((row) => row.attainedPct)),
						belowCount:
							stored.summary?.belowCount ??
							plos.filter((row) => row.attainedPct < row.targetAttainmentPct)
								.length,
						cloAttainmentRatePct: stored.summary?.cloAttainmentRatePct ?? null,
					},
					plos,
				};
			}

			const persisted = await prisma.ploAttainment.findMany({
				where: {
					programId: submission.programId,
					termId: submission.termId,
				},
				include: {
					plo: {
						select: {
							code: true,
							description: true,
							targetAttainmentPct: true,
						},
					},
				},
			});
			if (persisted.length > 0) {
				const plos: PloSummaryRow[] = persisted
					.map((row) => {
						const target = Number(row.plo.targetAttainmentPct);
						const attainedPct = Number(row.attainedPct);
						return {
							ploCode: row.plo.code,
							ploDescription: row.plo.description,
							targetAttainmentPct: target,
							attainedPct,
							achieved: attainedPct >= target,
							studentsBelowTargetCount: row.studentsBelowTargetCount,
							completenessPct: 100,
							cloAttainmentRatePct: null,
							rule3Met: true,
							mappedClos: [],
						};
					})
					.sort((a, b) => codeOrder(a.ploCode, b.ploCode));
				return {
					programId: submission.programId,
					termId: submission.termId,
					computationRunId: persisted[0]?.computationRunId ?? "",
					formSubmissionId: submission.id,
					generatedAt: new Date().toISOString(),
					program: submission.program ?? { code: "", name: "" },
					term: submission.term ?? { schoolYear: "", semester: "" },
					feed: { sections: 0, fed: 0 },
					summary: {
						averagePct: meanPct(plos.map((row) => row.attainedPct)),
						belowCount: plos.filter((row) => !row.achieved).length,
						cloAttainmentRatePct: null,
					},
					plos,
				};
			}

			return emptyPayload();
		}
	}

	/** Replaces this program+term's PLO roll-ups under a fresh computation run. */
	private async persistPloAttainment(
		programId: string,
		termId: string,
		rows: PloSummaryRow[],
		ploIdByCode: Map<string, string>,
		userId?: string,
	): Promise<string> {
		const computationRunId = crypto.randomUUID();
		await prisma.computationRun.create({
			data: {
				id: computationRunId,
				scope: `plo:${programId}:${termId}`,
				formulaVersion: "70_30_v1",
				directWeight: 0.7,
				indirectWeight: 0.3,
				...(userId ? { triggeredByUserId: userId } : {}),
			},
		});

		await prisma.ploAttainment.deleteMany({
			where: { programId, termId },
		});

		if (rows.length > 0) {
			await prisma.ploAttainment.createMany({
				data: rows.map((row) => {
					const ploId = ploIdByCode.get(row.ploCode);
					if (!ploId) {
						throw new RollupSourceNotFoundError(
							`PLO '${row.ploCode}' reported by python-server is not in the program's PLO set.`,
						);
					}
					return {
						id: crypto.randomUUID(),
						ploId,
						programId,
						termId,
						attainedPct: row.attainedPct,
						studentsBelowTargetCount: row.studentsBelowTargetCount,
						computationRunId,
					};
				}),
			});
		}

		return computationRunId;
	}

	/**
	 * Curriculum Map CLO→PLO rows shaped for python-server's `clo_plo_mapping`.
	 * Program-scoped on both sides so foreign PLO codes never reach
	 * `persistPloAttainment`; `correlation_strength` carries the `weight`.
	 */
	/**
	 * Build python `AnalyticsCourseSubmission[]` from persisted section snapshots
	 * (newest ComputationRun per section); `fed` counts sections with data.
	 */
	async loadSubmissions(
		programId: string,
		programName: string,
		programCode: string,
		termId: string,
		facultyId?: string,
	): Promise<{
		submissions: AnalyticsCourseSubmission[];
		fed: number;
		sectionCount: number;
	}> {
		const sections = await prisma.classSection.findMany({
			where: {
				course: { programId },
				termId,
				...(facultyId ? { facultyId } : {}),
			},
			select: {
				id: true,
				courseId: true,
				sectionCode: true,
				faculty: { select: { name: true } },
				course: {
					select: {
						code: true,
						clos: { select: { code: true, targetAttainmentPct: true } },
					},
				},
			},
		});

		// NOTE: legacy runs without `etlSnapshotJson.effectiveCloPloMapping` fall
		// back to course-scoped canonical `CloToPloMap` rows; snapshot runs stay isolated.
		const canonicalByCourse = await this.loadCloPloMappingByCourse(programId);

		const submissions: AnalyticsCourseSubmission[] = [];
		let fed = 0;
		for (const section of sections) {
			const run = await prisma.computationRun.findFirst({
				where: { scope: section.id },
				orderBy: { runAt: "desc" },
				select: { etlSnapshotJson: true },
			});
			const snapshot = run?.etlSnapshotJson as EtlSnapshot | null;
			if (!snapshot || !Array.isArray(snapshot.attainments)) continue;

			const canonicalCourseTargets: Record<string, number> = {};
			for (const clo of section.course.clos) {
				if (clo.targetAttainmentPct != null) {
					canonicalCourseTargets[clo.code.trim().toUpperCase()] = Number(
						clo.targetAttainmentPct,
					);
				}
			}

			const header = (snapshot.header ?? {}) as Record<string, unknown>;
			submissions.push({
				program: programName,
				program_code: programCode,
				course_code: (header.course_code as string) ?? section.course.code,
				section: (header.section as string) ?? section.sectionCode,
				// NOTE: faculty-scoped reports key on the assigned user, not the sheet header.
				instructor_name: facultyId
					? (section.faculty?.name ??
						(header.instructor_name as string) ??
						null)
					: ((header.instructor_name as string) ?? null),
				header,
				attainments: snapshot.attainments,
				clo_plo_mapping: resolveRunCloPloMapping(
					snapshot,
					canonicalByCourse.get(section.courseId) ?? [],
				),
				clo_targets: resolveRunCloTargets(snapshot, canonicalCourseTargets),
			});
			fed++;
		}
		return { submissions, fed, sectionCount: sections.length };
	}

	/**
	 * Scoped analytics (`POST /analytics/summary` passthrough): rebuild payload,
	 * forward `program_code`/`course_code`/`instructor_name`, return rollups incl.
	 * `clo_attainment_rate_pct`, `by_course`, `by_instructor`.
	 */
	async scopedSummary(
		programId: string,
		termId: string,
		scope?: {
			program_code?: string;
			course_code?: string;
			instructor_name?: string;
			instructorId?: string;
		},
	): Promise<AnalyticsSummaryResponse> {
		const [program, term] = await Promise.all([
			prisma.program.findUnique({
				where: { id: programId },
				select: { id: true, code: true, name: true },
			}),
			prisma.academicTerm.findUnique({
				where: { id: termId },
				select: { schoolYear: true, semester: true },
			}),
		]);
		if (!program || !term) {
			throw new RollupSourceNotFoundError(
				`Program '${programId}' or term '${termId}' not found`,
			);
		}
		const { submissions } = await this.loadSubmissions(
			program.id,
			program.name,
			program.code,
			termId,
			scope?.instructorId,
		);
		return ingestClient.analyticsSummary({
			period: {
				type: "semester",
				label: `${term.schoolYear} ${term.semester}`,
			},
			submissions,
			...(scope?.program_code?.trim()
				? { program_code: scope.program_code.trim() }
				: {}),
			...(scope?.course_code?.trim()
				? { course_code: scope.course_code.trim() }
				: {}),
			...(scope?.instructor_name?.trim()
				? { instructor_name: scope.instructor_name.trim() }
				: {}),
		});
	}

	private async loadCloPloMappingByCourse(
		programId: string,
	): Promise<Map<string, Record<string, unknown>[]>> {
		const maps = await prisma.cloToPloMap.findMany({
			where: { plo: { programId }, clo: { course: { programId } } },
			select: {
				weight: true,
				clo: { select: { code: true, courseId: true } },
				plo: { select: { code: true } },
			},
			orderBy: [{ plo: { code: "asc" } }, { clo: { code: "asc" } }],
		});
		const byCourse = new Map<string, Record<string, unknown>[]>();
		for (const map of maps) {
			const list = byCourse.get(map.clo.courseId) ?? [];
			list.push({
				clo_code: map.clo.code,
				plo_code: map.plo.code,
				correlation_strength: Number(map.weight),
			});
			byCourse.set(map.clo.courseId, list);
		}
		return byCourse;
	}

	private async countStudentsBelowTarget(
		programId: string,
		termId: string,
		ploId: string,
		targetPct: number,
	): Promise<number> {
		const [plo, sections] = await Promise.all([
			prisma.plo.findUnique({
				where: { id: ploId },
				select: {
					code: true,
					cloToPloMaps: {
						select: {
							cloId: true,
							clo: { select: { code: true, courseId: true } },
						},
					},
				},
			}),
			prisma.classSection.findMany({
				where: { termId, course: { programId } },
				select: { id: true, courseId: true },
			}),
		]);
		if (!plo || sections.length === 0) return 0;

		const ploCodeNorm = plo.code.trim().toUpperCase();
		const canonicalCodesByCourse = new Map<string, Set<string>>();
		for (const mapped of plo.cloToPloMaps) {
			const bucket =
				canonicalCodesByCourse.get(mapped.clo.courseId) ?? new Set<string>();
			bucket.add(mapped.clo.code.trim().toUpperCase());
			canonicalCodesByCourse.set(mapped.clo.courseId, bucket);
		}

		const runIds: string[] = [];
		const matchingSectionCloKeys = new Set<string>();
		for (const section of sections) {
			const run = await prisma.computationRun.findFirst({
				where: { scope: section.id },
				orderBy: { runAt: "desc" },
				select: { id: true, etlSnapshotJson: true },
			});
			if (!run) continue;
			runIds.push(run.id);

			const snapshot = (run.etlSnapshotJson ??
				null) as Partial<EtlSnapshot> | null;
			const canonicalCourseEntries = [
				...(canonicalCodesByCourse.get(section.courseId) ?? []),
			].map((code) => ({
				clo_code: code,
				plo_code: plo.code,
				correlation_strength: 1,
			}));
			const effectiveMap = resolveRunCloPloMapping(
				snapshot,
				canonicalCourseEntries,
			);
			for (const entry of effectiveMap) {
				const entryPlo = String(entry.plo_code ?? "")
					.trim()
					.toUpperCase();
				const entryClo = String(entry.clo_code ?? "")
					.trim()
					.toUpperCase();
				if (entryPlo === ploCodeNorm && entryClo) {
					matchingSectionCloKeys.add(`${run.id}|${entryClo}`);
				}
			}
		}

		if (matchingSectionCloKeys.size === 0 || runIds.length === 0) return 0;

		const rows = await prisma.cloAttainment.findMany({
			where: {
				computationRunId: { in: runIds },
				compositeScorePct: { lt: targetPct },
			},
			select: {
				studentId: true,
				computationRunId: true,
				clo: { select: { code: true } },
			},
		});
		const belowStudents = new Set<string>();
		for (const row of rows) {
			const key = `${row.computationRunId}|${row.clo.code.trim().toUpperCase()}`;
			if (matchingSectionCloKeys.has(key)) {
				belowStudents.add(row.studentId);
			}
		}
		return belowStudents.size;
	}

	private async findProgramTermSubmission(programId: string, termId: string) {
		const formTypeId = await this.ensureFormType();
		// NOTE: live statuses only — never snapshot into an archived cycle's row.
		return prisma.formSubmission.findFirst({
			where: {
				formTypeId,
				programId,
				termId,
				status: { in: [...LIVE_STATUSES] },
			},
			orderBy: { createdAt: "desc" },
			select: { id: true },
		});
	}
}

// --- CohortTrackingService -------------------------------------------------
// F16 `cohort_tracking` (Permanent retention + strict audit): snapshots the
// longitudinal per-year-level CLO grid into `formData` at generation; audits every write.

export class CohortTrackingService {
	async ensureFormType(): Promise<string> {
		return ensureRollupFormType(
			COHORT_TRACKING_FORM_TYPE_CODE,
			"Cohort CLO/PLO Attainment Tracking Sheet",
			16,
		);
	}

	async ensureDraft(
		programId: string,
		userId: string,
		termId?: string,
	): Promise<{ id: string }> {
		// NOTE: unit check before the reuse lookup — otherwise a scoped caller
		// could adopt (and then be handed the id of) another unit's open draft.
		await assertTargetInScope(await unitScopeForUser(userId), { programId });

		const formTypeId = await this.ensureFormType();
		const reportingTermId =
			termId ?? (await this.latestTermWithData(programId));

		// NOTE: serializable find+create — concurrent generates can't double-draft.
		return withDraftTx(async (tx) => {
			const existing = await tx.formSubmission.findFirst({
				where: {
					formTypeId,
					programId,
					...(termId ? { termId } : {}),
					status: { in: [...LIVE_STATUSES] },
				},
				orderBy: { createdAt: "desc" },
				select: { id: true },
			});
			if (existing) return existing;

			const created = await submissionService.create(
				{ formTypeId, programId, termId: reportingTermId, formData: {} },
				userId,
				tx,
			);
			return { id: created.id };
		});
	}

	async generate(
		programId: string,
		termId?: string,
		userId?: string,
	): Promise<CohortPayload> {
		const program = await prisma.program.findUnique({
			where: { id: programId },
			select: { code: true, name: true },
		});
		if (!program) {
			throw new RollupSourceNotFoundError(`Program '${programId}' not found`);
		}

		const sections = await prisma.classSection.findMany({
			where: { course: { programId } },
			select: { id: true, termId: true },
		});
		const sectionsForTerm = termId
			? sections.filter((section) => section.termId === termId)
			: sections;
		if (sectionsForTerm.length === 0) {
			throw new RollupSourceNotFoundError(
				`No class sections found for program '${program.name}'${
					termId ? " in the given term" : ""
				}.`,
			);
		}

		const [attainments, ploAttainments, terms] = await Promise.all([
			prisma.cloAttainment.findMany({
				where: { classSectionId: { in: sectionsForTerm.map((s) => s.id) } },
				include: {
					clo: {
						select: {
							code: true,
							description: true,
							// NOTE: the CLO→PLO map feeds the per-cohort PLO columns.
							cloToPloMaps: {
								select: { plo: { select: { code: true, description: true } } },
							},
						},
					},
					student: { select: { yearLevel: true } },
					classSection: { select: { termId: true } },
				},
			}),
			prisma.ploAttainment.findMany({
				where: { programId, ...(termId ? { termId } : {}) },
				include: { plo: { select: { code: true, description: true } } },
			}),
			prisma.academicTerm.findMany({
				where: { id: { in: sectionsForTerm.map((s) => s.termId) } },
				select: { id: true, schoolYear: true, semester: true },
			}),
		]);

		const termById = new Map(terms.map((term) => [term.id, term]));
		const entries = buildCohortEntries(attainments, termById);
		const ploEntries = buildCohortPloEntries(attainments, termById);

		const lines = buildCohortLines(entries, ploEntries);

		const submission = await this.findProgramSubmission(programId, termId);
		const existingFormData = (submission?.formData ?? {}) as {
			annotations?: CohortAnnotations["annotations"];
		};
		const annotations = existingFormData.annotations ?? [];

		const plos = ploAttainments.map((row) => ({
			termId: row.termId,
			ploCode: row.plo.code,
			ploDescription: row.plo.description,
			attainmentPct: Number(row.attainedPct),
			achieved: Number(row.attainedPct) >= MIN_ATTAINMENT_PCT,
		}));

		if (submission && userId) {
			await snapshotFormData(submission.id, "computed", {
				generatedAt: new Date().toISOString(),
				lines,
				plos,
			});
			await audit(userId, "cohort_tracking.generated", {
				targetRecordId: submission.id,
				programId,
				termId: submission.termId,
			});
		}

		return {
			programId,
			formSubmissionId: submission?.id ?? null,
			generatedAt: new Date().toISOString(),
			program: { code: program.code, name: program.name },
			lines,
			annotations,
			plos,
		};
	}

	async generateFromSubmission(
		submissionId: string,
		userId?: string,
	): Promise<CohortPayload> {
		const submission = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: { programId: true, termId: true },
		});
		if (!submission) throw new RollupSubmissionNotFoundError(submissionId);
		if (!submission.programId) {
			throw new RollupSourceNotFoundError(
				`Cohort tracking '${submissionId}' has no attached program.`,
			);
		}
		return this.generate(submission.programId, undefined, userId);
	}

	/**
	 * Saves CQI follow-up annotations onto the tracking sheet. Every write is
	 * audited (Permanent retention class). Only allowed while draft or returned.
	 */
	async save(
		submissionId: string,
		userId: string,
		annotations: CohortAnnotations,
	): Promise<{ id: string; annotations: CohortAnnotations["annotations"] }> {
		const existing = await prisma.formSubmission.findUnique({
			where: { id: submissionId },
			select: { id: true, status: true, formData: true },
		});
		if (!existing) throw new RollupSubmissionNotFoundError(submissionId);
		if (
			!EDITABLE_STATUSES.includes(
				existing.status as (typeof EDITABLE_STATUSES)[number],
			)
		) {
			throw new RollupInvalidEditError("Cohort tracking");
		}

		const formData = (existing.formData ?? {}) as Record<string, unknown>;
		const updated = await prisma.formSubmission.update({
			where: { id: submissionId },
			data: {
				formData: {
					...formData,
					annotations: annotations.annotations,
				} as Prisma.InputJsonValue,
			},
			select: { id: true },
		});

		await audit(userId, "cohort_tracking.annotations_saved", {
			targetRecordId: submissionId,
			count: annotations.annotations.length,
		});

		return { id: updated.id, annotations: annotations.annotations };
	}

	/**
	 * Per-student CLO/PLO attainment for the cohort-tracking screen. One row
	 * per student in the program's term (default latest with data): each CLO
	 * column is the student's mean composite across their courses with that
	 * code, each PLO column the mean of the CLO composites mapped to it (same
	 * rule as the aggregate sheet), status NOT MET when any CLO dips under the
	 * 70% floor.
	 */
	async listStudents(
		programId: string,
		termId?: string,
		classSectionId?: string,
	): Promise<CohortStudentsPayload> {
		const program = await prisma.program.findUnique({
			where: { id: programId },
			select: { code: true, name: true },
		});
		if (!program) {
			throw new RollupSourceNotFoundError(`Program '${programId}' not found`);
		}

		const reportingTermId =
			termId ?? (await this.latestTermWithData(programId));
		const sections = await prisma.classSection.findMany({
			where: {
				course: { programId },
				termId: reportingTermId,
				// NOTE: section scope — the breakdown follows the class picked in the action bar when one is set.
				...(classSectionId ? { id: classSectionId } : {}),
			},
			select: {
				id: true,
				sectionCode: true,
				course: { select: { code: true } },
			},
		});
		// NOTE: catalog + labels for the Section filter — built from the same scoped section list as the rows.
		const sectionCatalog = sections
			.map((s) => ({
				id: s.id,
				label: `${s.course.code} · ${s.sectionCode}`,
			}))
			.sort((a, b) => a.label.localeCompare(b.label));
		const term = await prisma.academicTerm.findUnique({
			where: { id: reportingTermId },
			select: { schoolYear: true, semester: true },
		});

		const attainments = await prisma.cloAttainment.findMany({
			where: { classSectionId: { in: sections.map((s) => s.id) } },
			include: {
				clo: {
					select: {
						code: true,
						cloToPloMaps: { select: { plo: { select: { code: true } } } },
					},
				},
				student: {
					select: {
						id: true,
						firstName: true,
						lastName: true,
						studentNumber: true,
						yearLevel: true,
					},
				},
			},
		});

		const meta = new Map<
			string,
			{ name: string; number: string; yearLevel: number | null }
		>();
		const cloValues = new Map<string, Map<string, number[]>>();
		const ploValues = new Map<string, Map<string, number[]>>();
		const cloCodes = new Set<string>();
		const ploCodes = new Set<string>();
		const studentSections = new Map<string, Set<string>>();

		for (const row of attainments) {
			const pct = toNumber(row.compositeScorePct);
			const studentId = row.student.id;
			const sectionsForStudent = studentSections.get(studentId) ?? new Set();
			sectionsForStudent.add(row.classSectionId);
			studentSections.set(studentId, sectionsForStudent);
			if (!meta.has(studentId)) {
				meta.set(studentId, {
					name: `${row.student.lastName}, ${row.student.firstName}`.trim(),
					number: row.student.studentNumber,
					yearLevel: row.student.yearLevel,
				});
			}
			cloCodes.add(row.clo.code);
			if (pct !== null) {
				const bucket = cloValues.get(studentId) ?? new Map<string, number[]>();
				const values = bucket.get(row.clo.code) ?? [];
				values.push(pct);
				bucket.set(row.clo.code, values);
				cloValues.set(studentId, bucket);
			}
			for (const mapped of row.clo.cloToPloMaps) {
				ploCodes.add(mapped.plo.code);
				if (pct !== null) {
					const bucket =
						ploValues.get(studentId) ?? new Map<string, number[]>();
					const values = bucket.get(mapped.plo.code) ?? [];
					values.push(pct);
					bucket.set(mapped.plo.code, values);
					ploValues.set(studentId, bucket);
				}
			}
		}

		const students: CohortStudentRow[] = [];
		for (const [studentId, info] of meta) {
			const cloScores: Record<string, number> = {};
			for (const [code, values] of cloValues.get(studentId) ?? []) {
				cloScores[code] = meanPct(values) ?? 0;
			}
			const ploScores: Record<string, number> = {};
			for (const [code, values] of ploValues.get(studentId) ?? []) {
				ploScores[code] = meanPct(values) ?? 0;
			}
			students.push({
				studentId,
				studentName: info.name,
				studentNumber: info.number,
				yearLevel: info.yearLevel,
				cloScores,
				ploScores,
				status: Object.values(cloScores).some((v) => v < MIN_ATTAINMENT_PCT)
					? "NOT MET"
					: "MET",
				sectionIds: [...(studentSections.get(studentId) ?? [])].sort(),
			});
		}
		students.sort((a, b) => a.studentName.localeCompare(b.studentName));

		return {
			programId,
			termId: reportingTermId,
			program: { code: program.code, name: program.name },
			term: term
				? { schoolYear: term.schoolYear, semester: term.semester }
				: null,
			cloCodes: [...cloCodes].sort(codeOrder),
			ploCodes: [...ploCodes].sort(codeOrder),
			sections: sectionCatalog,
			students,
		};
	}

	private async latestTermWithData(programId: string): Promise<string> {
		const term = await prisma.academicTerm.findFirst({
			where: { classSections: { some: { course: { programId } } } },
			orderBy: [{ schoolYear: "desc" }, { semester: "desc" }],
			select: { id: true },
		});
		if (!term) {
			throw new RollupSourceNotFoundError(
				`No stored attainment found for program '${programId}'. Upload and persist a class record first.`,
			);
		}
		return term.id;
	}

	private async findProgramSubmission(programId: string, termId?: string) {
		const formTypeId = await this.ensureFormType();
		// NOTE: live statuses only — never snapshot into an archived cycle's row.
		return prisma.formSubmission.findFirst({
			where: {
				formTypeId,
				programId,
				...(termId ? { termId } : {}),
				status: { in: [...LIVE_STATUSES] },
			},
			orderBy: { createdAt: "desc" },
			select: { id: true, termId: true, formData: true },
		});
	}
}

// --- Shared helpers --------------------------------------------------------

/** Lists roll-up submissions for a form type, newest first. */
export async function listRollupSubmissions(
	formTypeCode: string,
	opts: {
		unit: UnitScope;
		programId?: string;
		termId?: string;
		classSectionId?: string;
	},
): Promise<RollupSubmissionListItem[]> {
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
			// NOTE: term filter — dashboard charts resolve the newest submission for the picked program+term, not the unit's newest overall.
			...(opts.termId ? { termId: opts.termId } : {}),
			...(opts.classSectionId ? { classSectionId: opts.classSectionId } : {}),
		},
		orderBy: { createdAt: "desc" },
		select: {
			id: true,
			status: true,
			currentApproverRole: true,
			createdAt: true,
			updatedAt: true,
			classSection: {
				select: {
					sectionCode: true,
					course: { select: { code: true, title: true } },
				},
			},
			program: { select: { code: true, name: true } },
			term: { select: { schoolYear: true, semester: true } },
		},
	});
}

async function ensureRollupFormType(
	code: string,
	name: string,
	sequenceNo: number,
): Promise<string> {
	const existing = await prisma.formType.findUnique({
		where: { code },
		select: { id: true },
	});
	if (existing) return existing.id;

	try {
		const created = await prisma.formType.create({
			data: {
				id: crypto.randomUUID(),
				code,
				name,
				pdcaStage: "CHECK",
				sequenceNo,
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

async function snapshotFormData(
	submissionId: string,
	key: string,
	value: unknown,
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
				[key]: value,
			} as Prisma.InputJsonValue,
		},
		select: { id: true },
	});
}

async function audit(
	userId: string,
	action: string,
	details: Record<string, unknown>,
): Promise<void> {
	await prisma.auditLog.create({
		data: {
			id: crypto.randomUUID(),
			userId,
			action,
			moduleAffected: "rollup",
			targetRecordId:
				typeof details.targetRecordId === "string"
					? details.targetRecordId
					: null,
			details: details as Prisma.InputJsonValue,
		},
	});
}

/** Assembles the per-CLO summary rows from a section's stored attainment. */
function buildCloRows(
	attainments: AttainmentRow[],
	snapshot?: Partial<EtlSnapshot> | null,
): CloSummaryRow[] {
	const byClo = new Map<string, AttainmentRow[]>();
	for (const row of attainments) {
		const bucket = byClo.get(row.clo.code) ?? [];
		bucket.push(row);
		byClo.set(row.clo.code, bucket);
	}

	const canonicalTargets: Record<string, number> = {};
	for (const [code, group] of byClo) {
		const dbTarget = group[0]?.clo.targetAttainmentPct;
		if (dbTarget != null) {
			canonicalTargets[code.trim().toUpperCase()] = Number(dbTarget);
		}
	}
	const effectiveTargets = resolveRunCloTargets(snapshot, canonicalTargets);

	const snapshotMappedPloByClo = new Map<string, string>();
	if (Array.isArray(snapshot?.effectiveCloPloMapping)) {
		for (const entry of snapshot.effectiveCloPloMapping) {
			const c = String(entry.clo_code ?? "")
				.trim()
				.toUpperCase();
			const p = String(entry.plo_code ?? "").trim();
			if (c && p && !snapshotMappedPloByClo.has(c)) {
				snapshotMappedPloByClo.set(c, p);
			}
		}
	}

	const rows: CloSummaryRow[] = [];
	for (const [code, group] of byClo) {
		const aggregate = aggregateClo(
			group.map((row) => ({
				compositeScorePct: toNumber(row.compositeScorePct),
				examPct: toNumber(row.examPct),
				atPct: toNumber(row.atPct),
				tlaPct: toNumber(row.tlaPct),
				outputPct: toNumber(row.outputPct),
			})),
		);
		const targetPct =
			effectiveTargets[code.trim().toUpperCase()] ?? MIN_ATTAINMENT_PCT;
		const attainingTargetCount = group.filter((row) => {
			const pct = toNumber(row.compositeScorePct);
			return pct !== null && pct >= targetPct;
		}).length;
		const belowCount = group.filter((row) => {
			const pct = toNumber(row.compositeScorePct);
			return pct !== null && pct < MIN_ATTAINMENT_PCT;
		}).length;

		const snapshotPloCode = snapshotMappedPloByClo.get(
			code.trim().toUpperCase(),
		);
		const dbPlo = group[0].clo.cloToPloMaps[0]?.plo;

		rows.push({
			cloCode: code,
			cloDescription: group[0].clo.description,
			ploCode: snapshotPloCode ?? dbPlo?.code ?? null,
			ploDescription:
				snapshotPloCode && snapshotPloCode !== dbPlo?.code
					? null
					: (dbPlo?.description ?? null),
			count: aggregate.count,
			belowCount,
			cloAttainmentRatePct:
				aggregate.count === 0
					? 0
					: round2((attainingTargetCount / aggregate.count) * 100),
			examPct: aggregate.examPct,
			atPct: aggregate.atPct,
			tlaPct: aggregate.tlaPct,
			outputPct: aggregate.outputPct,
			weightedAvgPct: aggregate.weightedAvgPct,
			level: cloLevel(aggregate.weightedAvgPct),
			status: aggregate.belowBenchmark ? "NOT MET" : "MET",
		});
	}
	return rows;
}

/** Flattens per-student CLO rows into per-term/per-year-level cohort inputs. */
function buildCohortEntries(
	attainments: CohortAttainmentRow[],
	termById: Map<string, { id: string; schoolYear: string; semester: string }>,
): CohortEntryInput[] {
	const groups = new Map<
		string,
		{
			yearLevel: number | null;
			termId: string;
			cloCode: string;
			cloDescription: string;
			schoolYear: string;
			semester: string;
			composites: number[];
		}
	>();
	for (const row of attainments) {
		const term = termById.get(row.classSection.termId);
		if (!term) continue;

		const yearLevel = row.student.yearLevel ?? null;
		const key = `${row.classSection.termId}|${yearLevel ?? "null"}|${row.clo.code}`;
		let group = groups.get(key);
		if (!group) {
			group = {
				yearLevel,
				termId: row.classSection.termId,
				cloCode: row.clo.code,
				cloDescription: row.clo.description,
				schoolYear: term.schoolYear,
				semester: term.semester,
				composites: [],
			};
			groups.set(key, group);
		}
		const pct = toNumber(row.compositeScorePct);
		if (pct !== null) group.composites.push(pct);
	}

	const entries: CohortEntryInput[] = [];
	for (const group of groups.values()) {
		const attainment = meanPct(group.composites) ?? 0;
		entries.push({
			yearLevel: group.yearLevel,
			termId: group.termId,
			schoolYear: group.schoolYear,
			semester: group.semester,
			row: {
				cloCode: group.cloCode,
				cloDescription: group.cloDescription,
				attainmentPct: attainment,
				status: attainmentStatus(attainment),
			},
		});
	}
	return entries;
}

/**
 * Flattens the same per-student CLO rows into per-term/per-year-level PLO
 * inputs through the CLO→PLO map — one CLO composite feeds every PLO it maps
 * to, the same rule `cqi/service.ts` uses for the gap matrix.
 */
function buildCohortPloEntries(
	attainments: CohortAttainmentRow[],
	termById: Map<string, { id: string; schoolYear: string; semester: string }>,
): CohortPloEntryInput[] {
	const groups = new Map<
		string,
		{
			yearLevel: number | null;
			termId: string;
			ploCode: string;
			ploDescription: string;
			composites: number[];
		}
	>();
	for (const row of attainments) {
		if (!termById.has(row.classSection.termId)) continue;
		const pct = toNumber(row.compositeScorePct);
		if (pct === null) continue;

		const yearLevel = row.student.yearLevel ?? null;
		for (const mapped of row.clo.cloToPloMaps) {
			const key = `${row.classSection.termId}|${yearLevel ?? "null"}|${mapped.plo.code}`;
			let group = groups.get(key);
			if (!group) {
				group = {
					yearLevel,
					termId: row.classSection.termId,
					ploCode: mapped.plo.code,
					ploDescription: mapped.plo.description,
					composites: [],
				};
				groups.set(key, group);
			}
			group.composites.push(pct);
		}
	}

	const entries: CohortPloEntryInput[] = [];
	for (const group of groups.values()) {
		const attainment = meanPct(group.composites);
		if (attainment === null) continue;
		entries.push({
			yearLevel: group.yearLevel,
			termId: group.termId,
			row: {
				ploCode: group.ploCode,
				ploDescription: group.ploDescription,
				attainmentPct: attainment,
				// NOTE: same >=70% floor as the program-level `plos` payload.
				achieved: attainmentStatus(attainment) === "MET",
			},
		});
	}
	return entries;
}

// --- Module helpers --------------------------------------------------------

function toNumber(value: number | null | Prisma.Decimal): number | null {
	if (value === null || value === undefined) return null;
	return Number(value);
}

/** Orders codes numerically so CLO2/PLO2 precede CLO10/PLO10. */
function codeOrder(a: string, b: string): number {
	return a.localeCompare(b, undefined, { numeric: true });
}

/** Converts a python-server 0–1 fraction to the 0–100 percentage scale. */
function toPct(fraction: number): number {
	return Math.round(fraction * 10000) / 100;
}

/**
 * `GET /rollup/score-bands` — students distributed across the 4 rubric bands,
 * unit-scoped (or section-scoped when the caller picks one). Each student is
 * counted **once**, in the band of their *lowest* composite CLO score — the
 * same "any CLO below the floor" rule the at-risk flag uses, so a student
 * cannot appear in two bands or be counted twice.
 */
export async function listScoreBands(unit: UnitScope, classSectionId?: string) {
	if (classSectionId) await assertClassSectionInScope(unit, classSectionId);

	const lowest = await prisma.cloAttainment.groupBy({
		by: ["studentId"],
		where: { ...cloAttainmentUnitWhere(unit), classSectionId },
		_min: { compositeScorePct: true },
	});

	const counts = new Map<string, number>(SCORE_BANDS.map((band) => [band, 0]));
	for (const row of lowest) {
		const score = Number(row._min.compositeScorePct ?? 0);
		const band = scoreBandOf(score);
		counts.set(band, (counts.get(band) ?? 0) + 1);
	}

	// Always emit all four bands (zeros included) so the axis is stable.
	return SCORE_BANDS.map((band) => ({
		band,
		studentCount: counts.get(band) ?? 0,
	}));
}

/**
 * `GET /rollup/clo-attainment` — live per-CLO attainment for a section's newest
 * computation run, so the dashboard needs no generated summary submission.
 * Without `classSectionId` it reads the unit's newest captured section.
 */
export async function listCloAttainment(
	unit: UnitScope,
	classSectionId?: string,
): Promise<CloAttainmentPayload> {
	if (classSectionId) await assertClassSectionInScope(unit, classSectionId);

	// NOTE: fallback keeps the dashboard populated before a section is picked.
	const sectionId =
		classSectionId ??
		(
			await prisma.cloAttainment.findFirst({
				where: cloAttainmentUnitWhere(unit),
				orderBy: { computationRun: { runAt: "desc" } },
				select: { classSectionId: true },
			})
		)?.classSectionId;
	if (!sectionId) {
		return {
			classSectionId: null,
			computationRunId: null,
			rows: [],
			summary: null,
		};
	}

	const run = await prisma.computationRun.findFirst({
		where: { scope: sectionId },
		orderBy: { runAt: "desc" },
		select: { id: true, etlSnapshotJson: true },
	});
	if (!run) {
		return {
			classSectionId: sectionId,
			computationRunId: null,
			rows: [],
			summary: null,
		};
	}

	const [attainments, atRiskCounts] = await Promise.all([
		prisma.cloAttainment.findMany({
			where: { classSectionId: sectionId, computationRunId: run.id },
			include: {
				clo: {
					select: {
						code: true,
						description: true,
						targetAttainmentPct: true,
						cloToPloMaps: {
							select: { plo: { select: { code: true, description: true } } },
						},
					},
				},
			},
			orderBy: { clo: { code: "asc" } },
		}),
		countRunAtRisk(sectionId, run.id),
	]);

	const snapshot = (run.etlSnapshotJson ?? null) as Partial<EtlSnapshot> | null;
	const rows = buildCloRows(attainments, snapshot);
	const averagePct = meanPct(rows.map((row) => row.weightedAvgPct));
	return {
		classSectionId: sectionId,
		computationRunId: run.id,
		rows,
		summary: {
			averagePct,
			level: averagePct === null ? null : cloLevel(averagePct),
			belowCount: rows.filter((row) => row.status === "NOT MET").length,
			totalCount: rows.length,
			cloAttainmentRatePct:
				rows.length === 0
					? null
					: meanPct(rows.map((row) => row.cloAttainmentRatePct)),
			atRiskStudentsCount: atRiskCounts.atRiskStudentsCount,
			atRiskFlagsCount: atRiskCounts.atRiskFlagsCount,
		},
	};
}

async function countRunAtRisk(
	classSectionId: string,
	computationRunId: string,
): Promise<{ atRiskStudentsCount: number; atRiskFlagsCount: number }> {
	const flags = await prisma.atRiskFlag.findMany({
		where: {
			cloAttainment: { classSectionId, computationRunId },
		},
		select: { studentId: true },
	});
	return summarizeRunAtRiskFlags(flags);
}

/**
 * `GET /rollup/peo-attainment` — the newest `PeoAttainment` per PEO, for
 * the caller's unit.
 *
 * NOTE: there is no PEO target field in the schema (unlike
 * `Plo.targetAttainmentPct`), so this returns attainment only. Inventing a
 * target by borrowing the PLO's would be re-deriving an institutional rule
 * that the manual has not set — better to show the attainment and let the
 * reader compare than to fabricate a benchmark.
 */
export async function listPeoAttainment(unit: UnitScope) {
	const rows = await prisma.peoAttainment.findMany({
		where: peoAttainmentUnitWhere(unit),
		orderBy: [{ termId: "desc" }, { peoId: "asc" }],
		select: {
			attainedPct: true,
			peo: { select: { code: true, description: true } },
		},
	});

	// Newest only per PEO (a PEO is captured biennially, so an older term's
	// row must not double-count alongside a newer one).
	const latestByPeo = new Map<string, (typeof rows)[number]>();
	for (const row of rows) {
		if (!latestByPeo.has(row.peo.code)) latestByPeo.set(row.peo.code, row);
	}

	return [...latestByPeo].map(([peoCode, row]) => ({
		peoCode,
		description: row.peo.description,
		attainedPct: Number(row.attainedPct),
	}));
}

// --- Services --------------------------------------------------------------

export const cloSummaryService = new CloSummaryService();
export const ploSummaryService = new PloSummaryService();
export const cohortTrackingService = new CohortTrackingService();
