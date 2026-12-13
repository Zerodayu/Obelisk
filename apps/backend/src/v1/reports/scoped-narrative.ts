import { findSystemicTriggers } from "@lib/forms/systemic-trigger";
import {
	type CqiNarrativeEntry,
	type CqiNarrativeOutcome,
	type CqiNarrativePayload,
	ingestClient,
} from "@lib/ingest/ingest-client";
import { prisma } from "@lib/prisma";
import { RoleAccessForbiddenError } from "@lib/role-access";
import { UnitScopeError, unitScopeOf } from "@lib/unit-scope";
import { round2 } from "@lib/validators/attainment";

import {
	computeDerivedOutcome,
	computeOutcome,
	FLOOR_PCT,
	type OutcomeInput,
	type OutcomeRow,
	naturalCompare,
} from "./cqi-institutional.compute";
import type {
	ScopedNarrativeDto,
	ScopedNarrativeRequest,
} from "./cqi-institutional.model";
import {
	type CqiNarrativeFetcher,
	CqiReportNoDataError,
	CqiTermNotFoundError,
} from "./cqi-institutional.service";

export class ScopedNarrativeNotFoundError extends Error {
	readonly status = 404;

	constructor(message: string) {
		super(message);
		this.name = "ScopedNarrativeNotFoundError";
	}
}

export class ForbiddenPiiPayloadError extends Error {
	readonly status = 400;

	constructor(key: string) {
		super(`Refusing to transmit forbidden student identifier field: '${key}'`);
		this.name = "ForbiddenPiiPayloadError";
	}
}

/** Mirrors `apps/python-server/app/schemas/cqi_narrative.py:FORBIDDEN_STUDENT_KEYS`. */
export const FORBIDDEN_STUDENT_KEYS = new Set([
	"student_id",
	"student_name",
	"studentid",
	"studentname",
	"student_ids",
	"student_names",
	"students",
	"student",
]);

/** Deep check guaranteeing zero student PII keys ever reach Python AI routes. */
export function assertNoForbiddenStudentKeys(value: unknown): void {
	if (!value || typeof value !== "object") return;
	if (Array.isArray(value)) {
		for (const item of value) assertNoForbiddenStudentKeys(item);
		return;
	}
	for (const [key, nested] of Object.entries(
		value as Record<string, unknown>,
	)) {
		const normalized = key.toLowerCase().replace(/-/g, "_");
		if (FORBIDDEN_STUDENT_KEYS.has(normalized)) {
			throw new ForbiddenPiiPayloadError(key);
		}
		assertNoForbiddenStudentKeys(nested);
	}
}

export interface ScopedNarrativeCaller {
	id?: string;
	name?: string | null;
	role?: string | null;
	programId?: string | null;
	departmentId?: string | null;
}

export interface ScopedSectionRecord {
	id: string;
	termId: string;
	sectionCode: string;
	facultyId: string | null;
	courseId: string;
	course: {
		code: string;
		title: string;
		programId: string;
		program: { id: string; code: string; name: string; departmentId: string };
	};
	faculty: { id: string; name: string } | null;
}

export interface ScopedProgramRecord {
	id: string;
	code: string;
	name: string;
	departmentId: string;
}

export interface ScopedCourseRecord {
	id: string;
	code: string;
	title: string;
	programId: string;
}

export interface ScopedInstructorRecord {
	id: string;
	name: string;
	programId: string | null;
	teachesInProgram: boolean;
}

export interface ScopedNarrativeDeps {
	findClassSection: (id: string) => Promise<ScopedSectionRecord | null>;
	findProgram: (id: string) => Promise<ScopedProgramRecord | null>;
	findCourse: (id: string) => Promise<ScopedCourseRecord | null>;
	findInstructorInProgram: (
		instructorId: string,
		programId?: string,
	) => Promise<ScopedInstructorRecord | null>;
}

export interface ResolvedScopedNarrativeScope {
	scopeLevel: "section" | "program" | "institution";
	termId: string;
	programId?: string;
	courseId?: string;
	classSectionId?: string;
	instructorId?: string;
	programCode?: string;
	programName?: string;
	courseCode?: string;
	courseTitle?: string;
	sectionCode?: string;
	instructorName?: string;
}

const SCOPED_NARRATIVE_ROLES = new Set([
	"faculty",
	"program_chair",
	"dean",
	"aqau",
	"vpaa",
	"system_admin",
]);

const INSTITUTION_UNSCOPED_ROLES = new Set(["vpaa", "system_admin"]);

function cleanId(value: string | undefined | null): string | undefined {
	const trimmed = value?.trim();
	return trimmed ? trimmed : undefined;
}

function formatScopeLabel(scope: ResolvedScopedNarrativeScope): string {
	const parts: string[] = [];
	if (scope.programCode) parts.push(scope.programCode);
	if (scope.courseCode) parts.push(scope.courseCode);
	if (scope.sectionCode) parts.push(`Section ${scope.sectionCode}`);
	if (scope.instructorName && scope.scopeLevel !== "section") {
		parts.push("Instructor-scoped");
	}
	return parts.length > 0 ? parts.join(" · ") : "Institution-wide";
}

/**
 * Resolve & strictly enforce role + `unitScopeOf(user)` boundaries before
 * building or sending any facts to python-server.
 */
export async function resolveScopedNarrativeScope(
	caller: ScopedNarrativeCaller | null | undefined,
	input: ScopedNarrativeRequest,
	deps: ScopedNarrativeDeps,
): Promise<ResolvedScopedNarrativeScope> {
	const role = caller?.role ?? "user";
	if (!caller?.id || !SCOPED_NARRATIVE_ROLES.has(role)) {
		throw new RoleAccessForbiddenError(
			`Your role (${role}) is not permitted to generate scoped AI narratives.`,
		);
	}

	const unit = unitScopeOf(caller);
	const termId = cleanId(input.termId);
	if (!termId) {
		throw new RoleAccessForbiddenError("termId is required.");
	}

	let programId = cleanId(input.programId);
	let courseId = cleanId(input.courseId);
	const classSectionId = cleanId(input.classSectionId);
	let instructorId = cleanId(input.instructorId);

	// --- Faculty: own class section, or every own section for the term -------
	if (role === "faculty") {
		if (!classSectionId) {
			// NOTE: no section → term-wide faculty report, still locked to self.
			const ownProgramId = cleanId(caller.programId);
			if (!ownProgramId) {
				throw new RoleAccessForbiddenError(
					"Faculty term-wide AI narratives require a program on file.",
				);
			}
			if (programId && programId !== ownProgramId) {
				throw new UnitScopeError("Faculty may not override program scope.");
			}
			if (instructorId && instructorId !== caller.id) {
				throw new RoleAccessForbiddenError(
					"Faculty may not query AI narratives for another instructor.",
				);
			}
			const program = await deps.findProgram(ownProgramId);
			if (!program) {
				throw new ScopedNarrativeNotFoundError(
					`Program '${ownProgramId}' not found.`,
				);
			}
			let course: ScopedCourseRecord | null = null;
			if (courseId) {
				course = await deps.findCourse(courseId);
				if (!course) {
					throw new ScopedNarrativeNotFoundError(
						`Course '${courseId}' not found.`,
					);
				}
				if (course.programId !== ownProgramId) {
					throw new UnitScopeError(
						"Selected course belongs to another program.",
					);
				}
			}
			return {
				scopeLevel: "program",
				termId,
				programId: ownProgramId,
				courseId,
				instructorId: caller.id,
				instructorName: caller.name?.trim() || "Faculty",
				programCode: program.code,
				programName: program.name,
				courseCode: course?.code,
				courseTitle: course?.title,
			};
		}
		const section = await deps.findClassSection(classSectionId);
		if (!section) {
			throw new ScopedNarrativeNotFoundError(
				`Class section '${classSectionId}' not found.`,
			);
		}
		if (section.facultyId !== caller.id) {
			throw new RoleAccessForbiddenError(
				"Faculty may only generate AI narratives for their own assigned class section.",
			);
		}
		if (caller.programId && section.course.programId !== caller.programId) {
			throw new UnitScopeError(
				"This class section belongs to another program.",
			);
		}
		if (instructorId && instructorId !== caller.id) {
			throw new RoleAccessForbiddenError(
				"Faculty may not query AI narratives for another instructor.",
			);
		}
		if (programId && programId !== section.course.programId) {
			throw new UnitScopeError(
				"Faculty may not override program scope outside their section.",
			);
		}
		if (courseId && courseId !== section.courseId) {
			throw new RoleAccessForbiddenError(
				"courseId does not match the selected class section.",
			);
		}
		return {
			scopeLevel: "section",
			termId,
			programId: section.course.programId,
			courseId: section.courseId,
			classSectionId: section.id,
			instructorId: caller.id,
			programCode: section.course.program.code,
			programName: section.course.program.name,
			courseCode: section.course.code,
			courseTitle: section.course.title,
			sectionCode: section.sectionCode,
			instructorName: caller.name?.trim() || section.faculty?.name || "Faculty",
		};
	}

	// --- Non-VPAA roles require explicit programId (unscoped stays VPAA-only) -
	if (!INSTITUTION_UNSCOPED_ROLES.has(role) && !programId) {
		throw new RoleAccessForbiddenError(
			role === "program_chair"
				? "Program Chair must specify a programId within their assigned program."
				: "Institution-wide AI narrative synthesis is strictly restricted to VPAA or System Admin; provide a programId.",
		);
	}

	let program: ScopedProgramRecord | null = null;
	if (programId) {
		program = await deps.findProgram(programId);
		if (!program) {
			throw new ScopedNarrativeNotFoundError(
				`Program '${programId}' not found.`,
			);
		}
		if (role === "program_chair") {
			if (unit.kind !== "program" || unit.programId !== program.id) {
				throw new UnitScopeError(
					"Program Chair may only generate narratives for their assigned program.",
				);
			}
		} else if (role === "dean") {
			if (
				unit.kind !== "department" ||
				program.departmentId !== unit.departmentId
			) {
				throw new UnitScopeError(
					"Dean may only generate narratives for programs inside their department.",
				);
			}
		}
	}

	let course: ScopedCourseRecord | null = null;
	if (courseId) {
		course = await deps.findCourse(courseId);
		if (!course) {
			throw new ScopedNarrativeNotFoundError(`Course '${courseId}' not found.`);
		}
		if (programId && course.programId !== programId) {
			throw new UnitScopeError("Selected course belongs to another program.");
		}
		if (!programId) {
			programId = course.programId;
			program = await deps.findProgram(programId);
		}
	}

	let section: ScopedSectionRecord | null = null;
	if (classSectionId) {
		section = await deps.findClassSection(classSectionId);
		if (!section) {
			throw new ScopedNarrativeNotFoundError(
				`Class section '${classSectionId}' not found.`,
			);
		}
		if (programId && section.course.programId !== programId) {
			throw new UnitScopeError(
				"Selected class section belongs to another program.",
			);
		}
		if (courseId && section.courseId !== courseId) {
			throw new RoleAccessForbiddenError(
				"Selected class section does not belong to the specified course.",
			);
		}
		if (!programId) {
			programId = section.course.programId;
			program = section.course.program;
		}
		if (!courseId) {
			courseId = section.courseId;
		}
		if (
			instructorId &&
			section.facultyId &&
			section.facultyId !== instructorId
		) {
			throw new RoleAccessForbiddenError(
				"Selected class section is assigned to a different instructor.",
			);
		}
	}

	let instructorName: string | undefined;
	if (instructorId) {
		const inst = await deps.findInstructorInProgram(instructorId, programId);
		if (!inst) {
			throw new ScopedNarrativeNotFoundError(
				`Instructor '${instructorId}' not found.`,
			);
		}
		if (programId && !inst.teachesInProgram && inst.programId !== programId) {
			throw new UnitScopeError(
				"Selected instructor does not belong to or teach in this program.",
			);
		}
		instructorName = inst.name;
	}

	const scopeLevel: ResolvedScopedNarrativeScope["scopeLevel"] = classSectionId
		? "section"
		: programId
			? "program"
			: "institution";

	return {
		scopeLevel,
		termId,
		programId,
		courseId,
		classSectionId,
		instructorId,
		programCode: program?.code ?? section?.course.program.code,
		programName: program?.name ?? section?.course.program.name,
		courseCode: course?.code ?? section?.course.code,
		courseTitle: course?.title ?? section?.course.title,
		sectionCode: section?.sectionCode,
		instructorName,
	};
}

const prismaDeps: ScopedNarrativeDeps = {
	async findClassSection(id) {
		return prisma.classSection.findUnique({
			where: { id },
			select: {
				id: true,
				termId: true,
				sectionCode: true,
				facultyId: true,
				courseId: true,
				course: {
					select: {
						code: true,
						title: true,
						programId: true,
						program: {
							select: {
								id: true,
								code: true,
								name: true,
								departmentId: true,
							},
						},
					},
				},
				faculty: { select: { id: true, name: true } },
			},
		});
	},
	async findProgram(id) {
		return prisma.program.findUnique({
			where: { id },
			select: { id: true, code: true, name: true, departmentId: true },
		});
	},
	async findCourse(id) {
		return prisma.course.findUnique({
			where: { id },
			select: { id: true, code: true, title: true, programId: true },
		});
	},
	async findInstructorInProgram(instructorId, programId) {
		const user = await prisma.user.findUnique({
			where: { id: instructorId },
			select: { id: true, name: true, programId: true },
		});
		if (!user) return null;
		let teachesInProgram = false;
		if (programId) {
			const match = await prisma.classSection.findFirst({
				where: { facultyId: instructorId, course: { programId } },
				select: { id: true },
			});
			teachesInProgram = Boolean(match);
		}
		return {
			id: user.id,
			name: user.name,
			programId: user.programId,
			teachesInProgram,
		};
	},
};

function finite(value: number | null | undefined): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

function mean(values: number[]): number | null {
	if (values.length === 0) return null;
	return round2(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function modalYear(records: { yearLevel: number | null }[]): number | null {
	const counts = new Map<number, number>();
	for (const record of records) {
		if (record.yearLevel === null) continue;
		counts.set(record.yearLevel, (counts.get(record.yearLevel) ?? 0) + 1);
	}
	let best: number | null = null;
	let bestCount = 0;
	for (const [year, count] of counts) {
		if (count > bestCount) {
			best = year;
			bestCount = count;
		}
	}
	return best;
}

function yTarget(
	row: Record<string, unknown> | undefined,
	yearLevel: number | null,
): number | null {
	if (!row) return null;
	const keys = ["y1TargetPct", "y2TargetPct", "y3TargetPct", "y4TargetPct"];
	const preferred = yearLevel ? keys[yearLevel - 1] : undefined;
	const candidates = [preferred, ...keys].filter(Boolean) as string[];
	for (const key of candidates) {
		const value = row[key];
		if (value !== null && value !== undefined) {
			const numeric = Number(value);
			if (Number.isFinite(numeric)) return numeric;
		}
	}
	return null;
}

function parseAttainmentRows(snapshot: unknown): Record<string, unknown>[] {
	if (!snapshot || typeof snapshot !== "object") return [];
	const attainments = (snapshot as { attainments?: unknown }).attainments;
	return Array.isArray(attainments)
		? (attainments.filter((row) => row && typeof row === "object") as Record<
				string,
				unknown
			>[])
		: [];
}

function loopStatusOf(
	value: string | null | undefined,
): CqiNarrativeEntry["loop_status"] | undefined {
	if (value === "closed") return "CLOSED";
	if (value === "open_not_implemented") return "OPEN_NOT_IMPLEMENTED";
	if (value === "open_reassess") return "OPEN_REASSESS";
	return undefined;
}

/**
 * Build deterministic, PII-free aggregate facts from Prisma for a validated
 * `ResolvedScopedNarrativeScope`. Never queries student names or student IDs
 * into any serialized payload field.
 */
export async function buildScopedNarrativePayloadFromDb(
	scope: ResolvedScopedNarrativeScope,
): Promise<CqiNarrativePayload> {
	const terms = await prisma.academicTerm.findMany({
		orderBy: [
			{ startDate: { sort: "desc", nulls: "last" } },
			{ schoolYear: "desc" },
			{ semester: "desc" },
		],
		select: { id: true, schoolYear: true, semester: true },
	});
	const termIdx = terms.findIndex((t) => t.id === scope.termId);
	if (termIdx < 0) throw new CqiTermNotFoundError(scope.termId);
	const term = terms[termIdx];
	const priorTerm = terms[termIdx + 1] ?? null;

	const sections = await prisma.classSection.findMany({
		where: {
			termId: term.id,
			...(scope.programId ? { course: { programId: scope.programId } } : {}),
			...(scope.courseId ? { courseId: scope.courseId } : {}),
			...(scope.classSectionId ? { id: scope.classSectionId } : {}),
			...(scope.instructorId ? { facultyId: scope.instructorId } : {}),
		},
		select: {
			id: true,
			termId: true,
			sectionCode: true,
			course: {
				select: {
					id: true,
					code: true,
					title: true,
					program: { select: { id: true, code: true, name: true } },
				},
			},
		},
	});
	if (sections.length === 0) {
		throw new CqiReportNoDataError(
			`No class sections match this scope in ${term.schoolYear} ${term.semester}.`,
		);
	}
	const sectionById = new Map(sections.map((s) => [s.id, s]));
	const programIds = [...new Set(sections.map((s) => s.course.program.id))];

	const runs = await prisma.computationRun.findMany({
		where: { scope: { in: sections.map((s) => s.id) } },
		orderBy: { runAt: "desc" },
		select: { id: true, scope: true, etlSnapshotJson: true },
	});
	const latestRun = new Map<string, (typeof runs)[number]>();
	for (const run of runs) {
		if (!latestRun.has(run.scope)) latestRun.set(run.scope, run);
	}
	const runIds = [...latestRun.values()].map((r) => r.id);
	if (runIds.length === 0) {
		throw new CqiReportNoDataError(
			`No persisted class-record runs exist for this scope in ${term.schoolYear} ${term.semester}. Upload and save a class record first.`,
		);
	}

	const sectionCloComplete = new Map<string, boolean>();
	for (const run of latestRun.values()) {
		for (const row of parseAttainmentRows(run.etlSnapshotJson)) {
			const complete =
				row.is_record_complete !== false && row.rule1_met !== false;
			const cloCode = typeof row.clo_code === "string" ? row.clo_code : "";
			if (!cloCode) continue;
			const key = `${run.scope}|${cloCode}`;
			sectionCloComplete.set(
				key,
				(sectionCloComplete.get(key) ?? true) && complete,
			);
		}
	}

	const attainments = await prisma.cloAttainment.findMany({
		where: { computationRunId: { in: runIds } },
		select: {
			classSectionId: true,
			cloId: true,
			studentId: true,
			directScorePct: true,
			indirectScorePct: true,
			compositeScorePct: true,
			clo: { select: { code: true, description: true } },
			student: { select: { yearLevel: true } },
		},
	});
	const enrollments = await prisma.enrollment.findMany({
		where: { classSectionId: { in: sections.map((s) => s.id) } },
		select: { studentId: true },
	});
	const assessedStudentKeys = new Set(attainments.map((a) => a.studentId));
	const enrolledCount =
		new Set(enrollments.map((e) => e.studentId)).size ||
		assessedStudentKeys.size;
	const assessedCount = assessedStudentKeys.size;

	const targetForm = await prisma.formSubmission.findFirst({
		where: {
			formType: { code: "target_setting_matrix" },
			status: "approved",
			...(scope.programId ? { programId: scope.programId } : {}),
		},
		orderBy: { createdAt: "desc" },
		select: { id: true },
	});
	const [ploTargetRows, courseTargetRows] = targetForm
		? await Promise.all([
				prisma.ploTargetRow.findMany({
					where: { targetSettingMatrixId: targetForm.id },
					select: {
						ploId: true,
						ploCode: true,
						y1TargetPct: true,
						y2TargetPct: true,
						y3TargetPct: true,
						y4TargetPct: true,
					},
				}),
				prisma.courseCloTargetRow.findMany({
					where: { targetSettingMatrixId: targetForm.id },
					select: {
						courseCode: true,
						cloCode: true,
						y1TargetPct: true,
						y2TargetPct: true,
						y3TargetPct: true,
						y4TargetPct: true,
					},
				}),
			])
		: [[], []];
	const ploTargetById = new Map<string, Record<string, unknown>>(
		ploTargetRows.map((row) => [
			row.ploId ?? row.ploCode,
			row as unknown as Record<string, unknown>,
		]),
	);
	const ploTargetByCode = new Map<string, Record<string, unknown>>(
		ploTargetRows.map((row) => [
			row.ploCode,
			row as unknown as Record<string, unknown>,
		]),
	);
	const courseTargetByKey = new Map<string, Record<string, unknown>>(
		courseTargetRows.map((row) => [
			`${row.courseCode}|${row.cloCode}`,
			row as unknown as Record<string, unknown>,
		]),
	);

	// Group CLO attainments cleanly into aggregate outcome buckets
	type CloGroup = {
		key: string;
		cloId: string;
		cloCode: string;
		description: string;
		programCode: string;
		courseCode: string;
		records: OutcomeInput["records"];
	};
	const groups = new Map<string, CloGroup>();
	for (const row of attainments) {
		const section = sectionById.get(row.classSectionId);
		if (!section) continue;
		const composite = finite(Number(row.compositeScorePct))
			? Number(row.compositeScorePct)
			: null;
		if (composite === null) continue;
		const key = `${section.course.program.code}/${section.course.code}/${row.clo.code}`;
		let group = groups.get(key);
		if (!group) {
			group = {
				key,
				cloId: row.cloId,
				cloCode: row.clo.code,
				description: row.clo.description,
				programCode: section.course.program.code,
				courseCode: section.course.code,
				records: [],
			};
			groups.set(key, group);
		}
		group.records.push({
			studentKey: row.studentId,
			directPct: finite(Number(row.directScorePct))
				? Number(row.directScorePct)
				: null,
			indirectPct: finite(Number(row.indirectScorePct))
				? Number(row.indirectScorePct)
				: null,
			compositePct: composite,
			yearLevel: row.student?.yearLevel ?? null,
			isComplete:
				sectionCloComplete.get(`${row.classSectionId}|${row.clo.code}`) ?? true,
		});
	}
	if (groups.size === 0) {
		throw new CqiReportNoDataError(
			`No computed CLO attainment records exist for this scope in ${term.schoolYear} ${term.semester}.`,
		);
	}

	const cloOutcomes: { row: OutcomeRow; shortCode: string }[] = [];
	for (const group of groups.values()) {
		const year = modalYear(group.records);
		const targetPct = yTarget(
			courseTargetByKey.get(`${group.courseCode}|${group.cloCode}`),
			year,
		);
		cloOutcomes.push({
			shortCode: group.cloCode,
			row: computeOutcome({
				key: group.key,
				outcomeType: "CLO",
				code: `${group.courseCode}/${group.cloCode}`,
				description: group.description,
				programCode: group.programCode,
				courseCode: group.courseCode,
				targetPct,
				priorCycleCompositePct: null,
				records: group.records,
			}),
		});
	}
	cloOutcomes.sort((a, b) => naturalCompare(a.row.code, b.row.code));

	// Include PLO & CQI entries when not locked to a single course/section,
	// or mapped PLOs for program-wide drills without inflating with unrelated courses
	const ploOutcomeRows: OutcomeRow[] = [];
	const includePlos = scope.scopeLevel !== "section";
	if (includePlos) {
		const isNarrowed = Boolean(scope.courseId || scope.instructorId);
		const cloByCloId = new Map<string, OutcomeRow>();
		for (const group of groups.values()) {
			const match = cloOutcomes.find((c) => c.row.key === group.key);
			if (match) cloByCloId.set(group.cloId, match.row);
		}
		const cloToPloMaps = await prisma.cloToPloMap.findMany({
			where: { plo: { programId: { in: programIds } } },
			select: {
				cloId: true,
				ploId: true,
				plo: {
					select: {
						code: true,
						description: true,
						programId: true,
						program: { select: { code: true } },
					},
				},
			},
		});
		const mappedClosByPloId = new Map<string, OutcomeRow[]>();
		for (const map of cloToPloMaps) {
			const cloOutcome = cloByCloId.get(map.cloId);
			if (!cloOutcome) continue;
			const bucket = mappedClosByPloId.get(map.ploId) ?? [];
			bucket.push(cloOutcome);
			mappedClosByPloId.set(map.ploId, bucket);
		}

		if (!isNarrowed) {
			const ploRows = await prisma.ploAttainment.findMany({
				where: { termId: term.id, programId: { in: programIds } },
				orderBy: { computationRun: { runAt: "desc" } },
				select: {
					ploId: true,
					attainedPct: true,
					plo: {
						select: {
							code: true,
							description: true,
							program: { select: { code: true } },
						},
					},
				},
			});
			const seenPlo = new Set<string>();
			for (const row of ploRows) {
				if (seenPlo.has(row.ploId)) continue;
				seenPlo.add(row.ploId);
				const key = `${row.plo.program.code}/${row.plo.code}`;
				const targetPct = yTarget(
					ploTargetById.get(row.ploId) ?? ploTargetByCode.get(row.plo.code),
					null,
				);
				const mapped = mappedClosByPloId.get(row.ploId) ?? [];
				ploOutcomeRows.push(
					computeDerivedOutcome({
						key,
						outcomeType: "PLO",
						code: row.plo.code,
						description: row.plo.description,
						programCode: row.plo.program.code,
						courseCode: null,
						targetPct,
						compositePct: Number(row.attainedPct),
						directPct: mean(mapped.map((m) => m.directPct).filter(finite)),
						indirectPct: mean(mapped.map((m) => m.indirectPct).filter(finite)),
						priorCycleCompositePct: null,
						values: [Number(row.attainedPct)],
						assessedCount: mapped.length || 1,
						recordCount: mapped.length || 1,
						studentCount: assessedCount,
						countBasis: "mapped_clo",
					}),
				);
			}
		} else {
			for (const [ploId, mapped] of mappedClosByPloId) {
				const sample = cloToPloMaps.find((m) => m.ploId === ploId);
				if (!sample) continue;
				const key = `${sample.plo.program.code}/${sample.plo.code}`;
				const targetPct = yTarget(
					ploTargetById.get(ploId) ?? ploTargetByCode.get(sample.plo.code),
					null,
				);
				const values = mapped.map((m) => m.compositePct).filter(finite);
				ploOutcomeRows.push(
					computeDerivedOutcome({
						key,
						outcomeType: "PLO",
						code: sample.plo.code,
						description: sample.plo.description,
						programCode: sample.plo.program.code,
						courseCode: null,
						targetPct,
						compositePct: mean(values),
						directPct: mean(mapped.map((m) => m.directPct).filter(finite)),
						indirectPct: mean(mapped.map((m) => m.indirectPct).filter(finite)),
						priorCycleCompositePct: null,
						values,
						assessedCount: values.length,
						recordCount: mapped.reduce((sum, m) => sum + m.assessedCount, 0),
						studentCount: assessedCount,
						countBasis: "mapped_clo",
					}),
				);
			}
		}
		ploOutcomeRows.sort((a, b) => naturalCompare(a.key, b.key));
	}

	// Optional prior-cycle comparison for CLO means within scope
	void priorTerm;

	const narrativeOutcomes: CqiNarrativeOutcome[] = [
		...cloOutcomes.map(({ row, shortCode }) => ({
			outcome_type: "CLO" as const,
			program_code: row.programCode,
			course_code: row.courseCode ?? undefined,
			outcome_code: shortCode,
			target_pct: row.effectiveTargetPct,
			direct_pct: row.directPct ?? undefined,
			indirect_pct: row.indirectPct ?? undefined,
			composite_pct: row.compositePct ?? undefined,
			is_complete: row.isComplete,
			prior_cycle_composite_pct: row.priorCycleCompositePct ?? undefined,
			status:
				row.status === "MET" || row.status === "NOT MET"
					? row.status
					: undefined,
		})),
		...ploOutcomeRows.map((row) => ({
			outcome_type: "PLO" as const,
			program_code: row.programCode,
			outcome_code: row.code,
			target_pct: row.effectiveTargetPct,
			direct_pct: row.directPct ?? undefined,
			indirect_pct: row.indirectPct ?? undefined,
			composite_pct: row.compositePct ?? undefined,
			is_complete: row.isComplete,
			prior_cycle_composite_pct: row.priorCycleCompositePct ?? undefined,
			status:
				row.status === "MET" || row.status === "NOT MET"
					? row.status
					: undefined,
		})),
	];

	// Relevant CQI entries within the scoped program(s)
	let cqiEntries: CqiNarrativeEntry[] = [];
	if (includePlos) {
		const rawEntries = await prisma.cqiEntry.findMany({
			where: {
				cqiActionPlan: { termId: term.id },
				plo: { programId: { in: programIds } },
			},
			select: {
				intervention: true,
				ownerRole: true,
				rootCauseCategory: true,
				timelineAndKpi: true,
				plo: {
					select: { code: true, program: { select: { code: true } } },
				},
				ctlRow: { select: { loopStatus: true } },
			},
		});
		const ploByKey = new Map(ploOutcomeRows.map((p) => [p.key, p]));
		// Escalation set
		const ploHistory = await prisma.ploAttainment.findMany({
			where: { programId: { in: programIds } },
			select: {
				ploId: true,
				termId: true,
				attainedPct: true,
				plo: { select: { code: true, program: { select: { code: true } } } },
			},
		});
		const seenSnap = new Set<string>();
		const snapshots = terms.map((t) => ({
			cycle: t.id,
			plos: ploHistory
				.filter((r) => {
					const k = `${r.ploId}|${r.termId}`;
					if (r.termId !== t.id || seenSnap.has(k)) return false;
					seenSnap.add(k);
					return true;
				})
				.map((r) => ({
					ploCode: `${r.plo.program.code}/${r.plo.code}`,
					achieved: Number(r.attainedPct) >= FLOOR_PCT,
				})),
		}));
		const escalated = new Set(findSystemicTriggers(snapshots).ploCodes);

		cqiEntries = rawEntries
			.filter((entry) => {
				if (ploOutcomeRows.length === 0) return false;
				return ploByKey.has(`${entry.plo.program.code}/${entry.plo.code}`);
			})
			.map((entry): CqiNarrativeEntry => {
				const key = `${entry.plo.program.code}/${entry.plo.code}`;
				const outcome = ploByKey.get(key);
				return {
					outcome_code: entry.plo.code,
					program_code: entry.plo.program.code,
					status: outcome?.status === "MET" ? "MET" : "NOT MET",
					loop_status: loopStatusOf(entry.ctlRow?.loopStatus),
					is_escalated: escalated.has(key),
					// NOTE: role title only — never a person's name. Instructor-scoped
					// narratives (e.g. Faculty Term Report) are always Faculty-owned.
					named_owner: scope.instructorId
						? "Faculty"
						: entry.ownerRole.trim() || "Program Chair",
					intervention: entry.intervention.slice(0, 500),
					timeline: entry.timelineAndKpi.slice(0, 200),
					root_cause_category: entry.rootCauseCategory ?? undefined,
				};
			});
	}

	const payload: CqiNarrativePayload = {
		...(scope.programCode ? { program_code: scope.programCode } : {}),
		...(scope.courseCode ? { course_code: scope.courseCode } : {}),
		...(scope.instructorName ? { instructor_name: scope.instructorName } : {}),
		program_term: {
			...(scope.programCode ? { program_code: scope.programCode } : {}),
			...(scope.programName ? { program_name: scope.programName } : {}),
			term_label: `${term.schoolYear} ${term.semester}`,
			academic_year: term.schoolYear,
		},
		counts: {
			enrolled_count: enrolledCount,
			assessed_count: assessedCount,
		},
		outcomes: narrativeOutcomes,
		cqi_entries: cqiEntries,
	};

	assertNoForbiddenStudentKeys(payload);
	return payload;
}

const defaultFetcher: CqiNarrativeFetcher = (payload) =>
	ingestClient.cqiNarrative(payload);

export class ScopedNarrativeService {
	constructor(
		private readonly fetchNarrative: CqiNarrativeFetcher = defaultFetcher,
		private readonly deps: ScopedNarrativeDeps = prismaDeps,
		private readonly buildPayload: (
			scope: ResolvedScopedNarrativeScope,
		) => Promise<CqiNarrativePayload> = buildScopedNarrativePayloadFromDb,
	) {}

	async generate(
		caller: ScopedNarrativeCaller | null | undefined,
		input: ScopedNarrativeRequest,
	): Promise<ScopedNarrativeDto> {
		const scope = await resolveScopedNarrativeScope(caller, input, this.deps);
		const payload = await this.buildPayload(scope);
		assertNoForbiddenStudentKeys(payload);
		const response = await this.fetchNarrative(payload);

		const scopeLabel = formatScopeLabel(scope);
		if (response.status !== "ok" || !response.summary) {
			return {
				status: response.status,
				scopeLevel: scope.scopeLevel,
				scopeLabel,
				narrative: null,
				error: response.error ?? null,
				reason: response.reason ?? null,
			};
		}

		return {
			status: "ok",
			scopeLevel: scope.scopeLevel,
			scopeLabel,
			narrative: {
				generatedAt: new Date().toISOString(),
				humanReviewRequired: true,
				summary: response.summary,
				recommendations: response.recommendations ?? [],
				pattern: response.pattern
					? {
							description: response.pattern.description,
							evidenceFactIds: response.pattern.evidence_fact_ids ?? [],
						}
					: null,
				factors: (response.possible_contributing_factors ?? []).map(
					(factor) => ({
						hypothesis: factor.hypothesis,
						rootCauseCategory: factor.root_cause_category,
						evidenceFactIds: factor.evidence_fact_ids ?? [],
						status: "pending_program_chair_confirmation" as const,
					}),
				),
				dataLimitations: response.data_limitations ?? [],
				missingSections: response.missing_sections ?? [],
				provenance: response.provenance ?? null,
			},
			error: null,
			reason: null,
		};
	}
}

export const scopedNarrativeService = new ScopedNarrativeService();
