import { codeOrder } from "@lib/code-order";
import {
	ingestClient,
	type GenerateTemplatePayload,
} from "@lib/ingest/ingest-client";
import { prisma } from "@lib/prisma";

/** 404 — the requested class section does not exist. */
export class ClassSectionNotFoundError extends Error {
	constructor(message = "Class section not found") {
		super(message);
		this.name = "ClassSectionNotFoundError";
	}
}

/** Default CLO attainment target when a CLO carries none (matches Python). */
const DEFAULT_TARGET_PCT = 70.0;

/** Python `CLO MASTER LIST` has 10 slots (`A9:E18`). */
const MAX_TEMPLATE_CLOS = 10;

/**
 * Build the Python `GenerateTemplatePayload` for one class section from
 * Prisma F01 data (Course, Term, Program, assigned Faculty, governed
 * `Clo[]` + `CloToPloMap[]`). No student names/IDs are ever attached.
 */
export async function buildClassRecordTemplatePayload(
	classSectionId: string,
	fallbackInstructorName: string,
): Promise<GenerateTemplatePayload> {
	const section = await prisma.classSection.findUnique({
		where: { id: classSectionId },
		select: {
			sectionCode: true,
			course: {
				select: {
					code: true,
					title: true,
					program: { select: { code: true } },
					clos: {
						select: {
							code: true,
							description: true,
							bloomsLevel: true,
							targetAttainmentPct: true,
							cloToPloMaps: { select: { plo: { select: { code: true } } } },
						},
					},
				},
			},
			term: { select: { schoolYear: true, semester: true } },
			faculty: { select: { name: true } },
		},
	});

	if (!section) throw new ClassSectionNotFoundError();

	const programCode = section.course.program.code;

	return {
		course_code: section.course.code,
		course_title: section.course.title,
		section: `${programCode} - ${section.sectionCode}`,
		semester_year: `${section.term.semester}, AY ${section.term.schoolYear}`,
		instructor_name: section.faculty?.name ?? fallbackInstructorName,
		program: programCode,
		// NOTE: natural order before the 10-slot cap so CLO10 can never push out CLO2.
		clos: [...section.course.clos]
			.sort((a, b) => codeOrder(a.code, b.code))
			.slice(0, MAX_TEMPLATE_CLOS)
			.map((clo) => ({
				clo_code: clo.code,
				clo_statement: clo.description,
				blooms_level: clo.bloomsLevel ?? null,
				mapped_plos: clo.cloToPloMaps
					.map((map) => map.plo.code)
					.sort(codeOrder),
				target_pct:
					clo.targetAttainmentPct == null
						? DEFAULT_TARGET_PCT
						: Number(clo.targetAttainmentPct),
			})),
	};
}

/** Fetch the F01 template workbook for a section from python-server. */
export async function generateClassRecordTemplate(
	classSectionId: string,
	fallbackInstructorName: string,
) {
	const payload = await buildClassRecordTemplatePayload(
		classSectionId,
		fallbackInstructorName,
	);
	return ingestClient.generateTemplate(payload);
}
