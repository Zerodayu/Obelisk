import type { FormSubmissionRecord } from "@/lib/store/atoms/forms";

/**
 * One exportable row per logical record: parallel drafts of the same
 * form+section (or form+program+term) collapse to the newest. Input must
 * already be sorted newest-first — the first row per key wins.
 */
// NOTE: archived cycles of the same record collapse into the newest here.
export function dedupeExportRows(
	rows: FormSubmissionRecord[],
): FormSubmissionRecord[] {
	const seen = new Set<string>();
	return rows.filter((row) => {
		const key = [
			row.formTypeId,
			row.classSectionId ?? "",
			row.programId ?? "",
			row.termId ?? "",
		].join("|");
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

export interface ExportContext {
	classSectionId: string;
	programId: string;
	termId: string;
}

/** True once any level of the Program → Term → Section cascade is picked. */
export function hasExportContext(ctx: ExportContext): boolean {
	return Boolean(ctx.classSectionId || ctx.programId || ctx.termId);
}

/**
 * Rows matching the selected academic context, matched on the dimensions
 * each row carries: unset context fields and unbound row fields never
 * exclude. No context picked → nothing is exportable from the menu.
 */
export function filterExportsByContext(
	rows: FormSubmissionRecord[],
	ctx: ExportContext,
): FormSubmissionRecord[] {
	if (!hasExportContext(ctx)) return [];
	return rows.filter(
		(row) =>
			(!ctx.classSectionId ||
				!row.classSectionId ||
				row.classSectionId === ctx.classSectionId) &&
			(!ctx.programId || !row.programId || row.programId === ctx.programId) &&
			(!ctx.termId || row.termId === ctx.termId),
	);
}

/** Scope text that tells same-named forms apart: course/section, program, term. */
export function exportRowScope(row: FormSubmissionRecord): string {
	const parts: string[] = [];
	if (row.classSection) {
		parts.push(
			`${row.classSection.course.code} · Section ${row.classSection.sectionCode}`,
		);
	} else if (row.program?.code) {
		parts.push(row.program.code);
	}
	if (row.term) parts.push(`${row.term.schoolYear} ${row.term.semester}`);
	return parts.join(" · ");
}
