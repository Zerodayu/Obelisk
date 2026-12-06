import { EDITABLE_STATUSES } from "@lib/forms/state-machine";
import { prisma } from "@lib/prisma";
import { MIN_ATTAINMENT_PCT, round2 } from "@lib/validators/attainment";
import type { Prisma, SubmissionStatus } from "@prisma/generated/prisma/client";

import {
	asArray,
	asNum,
	asRecord,
	asStr,
	consolidateExitInterviewRecords,
	consolidateOjtRecords,
	consolidatePacPeoRecords,
	type GenericRecord,
} from "./upstream-pull-compute";

const SOURCE_STATUSES: SubmissionStatus[] = ["submitted", "approved"];

export class UpstreamPullNotFoundError extends Error {
	constructor(id: string) {
		super(`Form submission '${id}' not found`);
		this.name = "UpstreamPullNotFoundError";
	}
}

export class UpstreamPullForbiddenError extends Error {
	constructor(message = "You may only pull upstream data into your own submission.") {
		super(message);
		this.name = "UpstreamPullForbiddenError";
	}
}

export class UpstreamPullNotEditableError extends Error {
	constructor() {
		super("Upstream pull is only allowed while a submission is draft or returned.");
		this.name = "UpstreamPullNotEditableError";
	}
}

async function fetchSourceSubmissions(
	code: string,
	opts: { programIds?: string[]; programId?: string | null; termId?: string },
) {
	const formType = await prisma.formType.findUnique({
		where: { code },
		select: { id: true },
	});
	if (!formType) return [];

	const programFilter = opts.programIds
		? { programId: { in: opts.programIds } }
		: opts.programId
			? { programId: opts.programId }
			: {};

	const querySubmissions = (termId?: string) =>
		prisma.formSubmission.findMany({
			where: {
				formTypeId: formType.id,
				...(termId ? { termId } : {}),
				status: { in: SOURCE_STATUSES },
				...programFilter,
			},
			include: {
				program: { select: { id: true, code: true, name: true } },
				classSection: {
					select: {
						id: true,
						sectionCode: true,
						faculty: { select: { name: true } },
						course: { select: { id: true, code: true, title: true } },
						_count: { select: { enrollments: true } },
					},
				},
			},
			orderBy: { updatedAt: "desc" },
		});

	if (opts.termId) {
		const exact = await querySubmissions(opts.termId);
		if (exact.length > 0) return exact;
	}

	return querySubmissions();
}

function deepMergePatch(
	current: GenericRecord,
	patch: GenericRecord,
): GenericRecord {
	const out: GenericRecord = { ...current };
	for (const [k, v] of Object.entries(patch)) {
		if (
			v &&
			typeof v === "object" &&
			!Array.isArray(v) &&
			current[k] &&
			typeof current[k] === "object" &&
			!Array.isArray(current[k])
		) {
			out[k] = deepMergePatch(asRecord(current[k]), asRecord(v));
		} else {
			out[k] = v;
		}
	}
	return out;
}

export async function pullUpstreamIntoSubmission(
	submissionId: string,
	user: { id: string; role: string; departmentId?: string | null },
) {
	const submission = await prisma.formSubmission.findUnique({
		where: { id: submissionId },
		include: {
			formType: { select: { code: true } },
			program: {
				select: {
					id: true,
					code: true,
					name: true,
					departmentId: true,
					department: { select: { name: true, code: true } },
				},
			},
			term: { select: { id: true, schoolYear: true, semester: true } },
			classSection: {
				select: { courseId: true, course: { select: { code: true, title: true } } },
			},
		},
	});
	if (!submission) throw new UpstreamPullNotFoundError(submissionId);

	if (user.role !== "system_admin" && submission.submittedByUserId !== user.id) {
		throw new UpstreamPullForbiddenError();
	}
	if (
		!EDITABLE_STATUSES.includes(
			submission.status as (typeof EDITABLE_STATUSES)[number],
		)
	) {
		throw new UpstreamPullNotEditableError();
	}

	const code = submission.formType.code;
	const existingData = asRecord(submission.formData);
	let patch: GenericRecord | null = null;
	let sourceCount = 0;

	if (code === "college_pac_peo_summary") {
		const departmentId =
			user.departmentId ?? submission.program?.departmentId ?? null;
		const deptPrograms = departmentId
			? await prisma.program.findMany({
					where: { departmentId },
					select: { id: true, code: true, name: true },
				})
			: await prisma.program.findMany({
					select: { id: true, code: true, name: true },
				});
		const programIds = deptPrograms.map((p) => p.id);
		const pacRecords = await fetchSourceSubmissions("pac_validation_record", {
			programIds,
			termId: submission.termId,
		});
		// Deduplicate to latest F37 per program
		const latestByProgram = new Map<string, (typeof pacRecords)[number]>();
		for (const row of pacRecords) {
			if (row.programId && !latestByProgram.has(row.programId)) {
				latestByProgram.set(row.programId, row);
			}
		}
		const pacInputs = [...latestByProgram.values()].map((r) => ({
			programCode: r.program?.code ?? "PROGRAM",
			programName: r.program?.name ?? "",
			formData: asRecord(r.formData),
		}));
		sourceCount = pacInputs.length;
		const consolidated = consolidatePacPeoRecords(pacInputs);
		patch = {
			section1: {
				college:
					submission.program?.department?.name ??
					asStr(asRecord(existingData.section1).college),
				academicYear: submission.term.schoolYear,
				programSubmissions: consolidated.programSubmissions,
			},
			section3: {
				peoConsolidation: consolidated.peoConsolidation,
				collegeRetainCount: consolidated.collegeRetainCount,
				collegeReviseCount: consolidated.collegeReviseCount,
				collegeReplaceCount: consolidated.collegeReplaceCount,
				collegeReviewRequired: consolidated.collegeReviewRequired,
			},
			section4: {
				attainmentSummary: consolidated.attainmentSummary,
				recommendationSummary: consolidated.recommendationSummary,
			},
		};
	} else if (code === "ojt_satisfactory_summary") {
		const f10s = await fetchSourceSubmissions("ojt_supervisor_evaluation", {
			programId: submission.programId,
			termId: submission.termId,
		});
		sourceCount = f10s.length;
		const consolidated = consolidateOjtRecords(
			f10s.map((s) => asRecord(s.formData)),
		);
		patch = {
			header: {
				hostCompanyCount: consolidated.hostCompanyCount,
				evaluationsReceivedCount: consolidated.evaluationsReceivedCount,
			},
			studentRoster: consolidated.studentRoster,
			rosterTotal: consolidated.rosterTotal,
			cohortRate: consolidated.cohortRate,
		};
	} else if (code === "exit_interview_tabulation") {
		const f21s = await fetchSourceSubmissions("student_exit_interview", {
			programId: submission.programId,
			termId: submission.termId,
		});
		sourceCount = f21s.length;
		const header = asRecord(existingData.header);
		const consolidated = consolidateExitInterviewRecords(
			f21s.map((s) => asRecord(s.formData)),
			asNum(header.noGraduating),
		);
		patch = {
			header: {
				noInterviewed: consolidated.noInterviewed,
				...(consolidated.participationRatePct !== null
					? { participationRatePct: consolidated.participationRatePct }
					: {}),
			},
			plans: consolidated.plans,
			...(consolidated.ojtSites.length > 0
				? { ojtSites: consolidated.ojtSites }
				: {}),
			ploResults: consolidated.ploResults,
		};
	} else if (code === "multi_section_clo_consolidation") {
		const targetCourseId = submission.classSection?.courseId ?? null;
		const targetCourseCode =
			submission.classSection?.course.code ??
			asStr(asRecord(existingData.header).courseCode);

		const [cars, f16s, sections] = await Promise.all([
			fetchSourceSubmissions("course_assessment_report", {
				programId: submission.programId,
				termId: submission.termId,
			}),
			fetchSourceSubmissions("clo_perception_survey", {
				programId: submission.programId,
				termId: submission.termId,
			}),
			prisma.classSection.findMany({
				where: {
					termId: submission.termId,
					...(targetCourseId
						? { courseId: targetCourseId }
						: targetCourseCode
							? { course: { code: targetCourseCode } }
							: submission.programId
								? { course: { programId: submission.programId } }
								: {}),
				},
				include: {
					course: { select: { code: true, title: true } },
					faculty: { select: { name: true } },
					_count: { select: { enrollments: true } },
					cloAttainments: {
						include: { clo: { select: { code: true } } },
					},
				},
				orderBy: { sectionCode: "asc" },
			}),
		]);

		sourceCount = cars.length + f16s.length + sections.length;

		const f16BySection = new Map<string, GenericRecord>();
		for (const f16 of f16s) {
			const h = asRecord(asRecord(f16.formData).header);
			const sec = f16.classSection?.sectionCode ?? asStr(h.section);
			if (sec && !f16BySection.has(sec)) {
				f16BySection.set(sec, asRecord(f16.formData));
			}
		}

		let totalEnrolled = 0;
		let totalRespondents = 0;
		const sectionRows = sections.map((sec) => {
			const f16Data = f16BySection.get(sec.sectionCode);
			const f16Header = asRecord(f16Data?.header);
			const enrolled = sec._count.enrollments;
			const respondents = asNum(f16Header.totalRespondents) ?? 0;
			totalEnrolled += enrolled;
			totalRespondents += respondents;
			return {
				section: `${sec.course.code} - ${sec.sectionCode}`,
				facultyName: sec.faculty?.name ?? "",
				enrolled,
				respondents,
				responseRatePct:
					enrolled > 0 ? round2((respondents / enrolled) * 100) : null,
				perceptionFiled: Boolean(f16Data),
			};
		});

		const pooledResponseRate =
			totalEnrolled > 0 ? round2((totalRespondents / totalEnrolled) * 100) : null;

		// Build directRows per CLO across the up-to-3 first sections
		const cloCodes = new Set<string>();
		const secCloStats = sections.slice(0, 3).map((sec) => {
			const byClo = new Map<string, { attained: number; total: number }>();
			for (const ca of sec.cloAttainments) {
				cloCodes.add(ca.clo.code);
				const prev = byClo.get(ca.clo.code) ?? { attained: 0, total: 0 };
				prev.total += 1;
				if (Number(ca.compositeScorePct) >= MIN_ATTAINMENT_PCT) {
					prev.attained += 1;
				}
				byClo.set(ca.clo.code, prev);
			}
			return byClo;
		});

		const directRows = [...cloCodes]
			.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
			.map((cloCode) => {
				const pcts: number[] = [];
				let weightedNum = 0;
				let weightedDen = 0;
				const slot = (idx: number) => {
					const st = secCloStats[idx]?.get(cloCode);
					if (!st || st.total === 0) return { pct: null, n: null };
					const pct = round2((st.attained / st.total) * 100);
					pcts.push(pct);
					weightedNum += pct * st.total;
					weightedDen += st.total;
					return { pct, n: st.total };
				};
				const s1 = slot(0);
				const s2 = slot(1);
				const s3 = slot(2);
				const weightedPct =
					weightedDen > 0 ? round2(weightedNum / weightedDen) : null;
				return {
					cloCode,
					section1AttainmentPct: s1.pct,
					section1StudentCount: s1.n,
					section2AttainmentPct: s2.pct,
					section2StudentCount: s2.n,
					section3AttainmentPct: s3.pct,
					section3StudentCount: s3.n,
					weightedAttainmentPct: weightedPct,
					status:
						weightedPct !== null
							? weightedPct >= MIN_ATTAINMENT_PCT
								? "MET"
								: "NOT MET"
							: null,
				};
			});

		patch = {
			header: {
				sectionCount: sections.length,
			},
			sectionRows,
			summary: {
				totalEnrolled,
				totalRespondents,
				responseRatePct: pooledResponseRate,
				responseRateMet:
					pooledResponseRate !== null
						? pooledResponseRate >= 60
							? "MET (≥60%)"
							: "BELOW 60%"
						: "Pending",
			},
			directRows,
		};
	} else {
		return {
			pulled: false,
			sourceCount: 0,
			message: `No upstream consolidation rule registered for '${code}'.`,
			formData: existingData,
		};
	}

	const merged = deepMergePatch(existingData, patch);
	await prisma.formSubmission.update({
		where: { id: submissionId },
		data: { formData: merged as Prisma.InputJsonValue },
		select: { id: true },
	});

	return {
		pulled: true,
		sourceCount,
		message:
			sourceCount > 0
				? `Pulled and consolidated ${sourceCount} upstream record(s).`
				: "No submitted or approved upstream records found yet for this scope.",
		formData: merged,
	};
}

// Keep unused-export lint quiet cleanly if helpers imported elsewhere
export { asArray };
