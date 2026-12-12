/**
 * Academic reference data atoms — programs, terms, class sections.
 *
 * Auto-fetches on first subscription and caches for the session.
 * Used by ProgramSelect, TermSelect, and ClassSectionSelect components.
 *
 * Every list comes from the backend database — a failed or pending fetch
 * renders an empty select, never fabricated programs/terms/sections.
 */

import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";

import { api } from "@/lib/api-client";
import { atomWithAsyncData } from "@/lib/store/async-atom";

export interface AcademicProgram {
	id: string;
	code: string;
	name: string;
	departmentId?: string | null;
}

/** A college/department row (`GET /academic/departments`) — dean scope. */
export interface AcademicDepartment {
	id: string;
	code: string;
	name: string;
}

export interface AcademicTerm {
	id: string;
	schoolYear: string;
	semester: string;
	isActive: boolean;
	startDate: string | null;
	endDate: string | null;
}

export interface ClassSection {
	id: string;
	sectionCode: string;
	// NOTE: programId rides on the course so picking a section can back-fill the
	// program in the global context (see setClassSectionContextAtom).
	course: { id: string; code: string; title: string; programId: string };
	term: { id: string; schoolYear: string; semester: string };
	faculty: { id: string; name: string } | null;
}

export const { dataAtom: programsAtom, refreshAtom: refreshPrograms } =
	atomWithAsyncData<AcademicProgram[]>([], (_get, signal) =>
		api.get<AcademicProgram[]>("/academic/programs", {
			signal,
			credentials: true,
		}),
	);

export const { dataAtom: termsAtom, refreshAtom: refreshTerms } =
	atomWithAsyncData<AcademicTerm[]>([], (_get, signal) =>
		api.get<AcademicTerm[]>("/academic/terms", {
			signal,
			credentials: true,
		}),
	);

// ---------------------------------------------------------------------------
// Global academic context — one selection shared by every form in the app
// ---------------------------------------------------------------------------

/**
 * App-wide academic context, picked once in the app action bar
 * (`AppActionBar` drawer) and consumed by every form instead of per-form
 * selectors. Persisted in localStorage so the selection survives reloads.
 */
export const selectedProgramIdAtom = atomWithStorage<string>(
	"obelisk.ctx.programId",
	"",
);

export const selectedTermIdAtom = atomWithStorage<string>(
	"obelisk.ctx.termId",
	"",
);

/**
 * Target class section of the global context — also binds the class-record
 * upload and the `clo_raw_data` workflow strip (`GET/POST /ingest/clo-raw-data/*`).
 * Was `selectedClassSectionIdAtom` in `atoms/ingest.ts`; re-exported there.
 */
export const selectedClassSectionIdAtom = atomWithStorage<string>(
	"obelisk.ctx.classSectionId",
	"",
);

/**
 * The full picked section (course + term + faculty) — the shared header's
 * context status reads this so it never re-fetches sections on every page.
 * Kept in sync with `selectedClassSectionIdAtom` by `setClassSectionContextAtom`.
 */
export const selectedClassSectionAtom = atomWithStorage<ClassSection | null>(
	"obelisk.ctx.classSection",
	null,
);

/**
 * Set the whole context from one picked class section — the section implies
 * its program (via course) and term, so the workflow picker back-fills all
 * three atoms in one write.
 */
export const setClassSectionContextAtom = atom(
	null,
	(_get, set, section: ClassSection | null) => {
		if (!section) {
			set(selectedClassSectionIdAtom, "");
			set(selectedClassSectionAtom, null);
			return;
		}
		set(selectedProgramIdAtom, section.course.programId);
		set(selectedTermIdAtom, section.term.id);
		set(selectedClassSectionIdAtom, section.id);
		set(selectedClassSectionAtom, section);
	},
);
