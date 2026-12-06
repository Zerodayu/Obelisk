"use server";

import { ApiError } from "@/lib/api-client";
import { featureRoles } from "@/lib/role-access";
import type { AcademicDepartment } from "@/lib/store/atoms/academic";
import { actionApi } from "@/server/api-client";
import { requireRole } from "@/server/auth";

export type ActionResult<TData = void> =
	| { ok: true; data: TData }
	| { ok: false; error: string };

function errorMessage(err: unknown, fallback: string): string {
	return err instanceof ApiError ? err.message : fallback;
}

export interface AcademicProgram {
	id: string;
	code: string;
	name: string;
	departmentId: string;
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
	course: { id: string; code: string; title: string; programId: string };
	term: { id: string; schoolYear: string; semester: string };
	faculty: { id: string; name: string } | null;
}

export async function listPrograms(): Promise<ActionResult<AcademicProgram[]>> {
	try {
		const data = await actionApi.get<AcademicProgram[]>("/academic/programs");
		return { ok: true, data };
	} catch (err) {
		return {
			ok: false,
			error: errorMessage(err, "Failed to load programs."),
		};
	}
}

/** Departments (`GET /academic/departments`) — the scope a dean request carries. */
export async function listDepartments(): Promise<
	ActionResult<AcademicDepartment[]>
> {
	try {
		const data = await actionApi.get<AcademicDepartment[]>(
			"/academic/departments",
		);
		return { ok: true, data };
	} catch (err) {
		return {
			ok: false,
			error: errorMessage(err, "Failed to load departments."),
		};
	}
}

export async function listTerms(): Promise<ActionResult<AcademicTerm[]>> {
	try {
		const data = await actionApi.get<AcademicTerm[]>("/academic/terms");
		return { ok: true, data };
	} catch (err) {
		return {
			ok: false,
			error: errorMessage(err, "Failed to load terms."),
		};
	}
}

export async function listClassSections(
	programId?: string,
	termId?: string,
): Promise<ActionResult<ClassSection[]>> {
	try {
		const params = new URLSearchParams();
		if (programId) params.set("programId", programId);
		if (termId) params.set("termId", termId);
		const qs = params.toString();
		const data = await actionApi.get<ClassSection[]>(
			`/academic/class-sections${qs ? `?${qs}` : ""}`,
		);
		return { ok: true, data };
	} catch (err) {
		return {
			ok: false,
			error: errorMessage(err, "Failed to load class sections."),
		};
	}
}

// --- Reference-data writes (system admin) ----------------------------------

export type AcademicReferenceRecord = {
	id: string;
	code: string;
	name: string;
};

/** Create a department (`manageReferenceData` — system_admin only). */
export async function createDepartment(input: {
	code: string;
	name: string;
}): Promise<ActionResult<AcademicReferenceRecord>> {
	await requireRole(featureRoles("manageReferenceData"));
	try {
		const data = await actionApi.post<AcademicReferenceRecord>(
			"/academic/departments",
			input,
		);
		return { ok: true, data };
	} catch (err) {
		return {
			ok: false,
			error: errorMessage(err, "Failed to create department."),
		};
	}
}

/** Create a program under a department (`manageReferenceData` — system_admin only). */
export async function createProgram(input: {
	code: string;
	name: string;
	departmentId: string;
}): Promise<ActionResult<AcademicProgram>> {
	await requireRole(featureRoles("manageReferenceData"));
	try {
		const data = await actionApi.post<AcademicProgram>(
			"/academic/programs",
			input,
		);
		return { ok: true, data };
	} catch (err) {
		return { ok: false, error: errorMessage(err, "Failed to create program.") };
	}
}

/** Update a department (`manageReferenceData` — system_admin only). */
export async function updateDepartment(
	id: string,
	input: { code: string; name: string },
): Promise<ActionResult<AcademicReferenceRecord>> {
	await requireRole(featureRoles("manageReferenceData"));
	try {
		const data = await actionApi.put<AcademicReferenceRecord>(
			`/academic/departments/${id}`,
			input,
		);
		return { ok: true, data };
	} catch (err) {
		return {
			ok: false,
			error: errorMessage(err, "Failed to update department."),
		};
	}
}

/** Delete a department (`manageReferenceData` — system_admin only). */
export async function deleteDepartment(id: string): Promise<ActionResult> {
	await requireRole(featureRoles("manageReferenceData"));
	try {
		await actionApi.delete(`/academic/departments/${id}`);
		return { ok: true, data: undefined };
	} catch (err) {
		return {
			ok: false,
			error: errorMessage(err, "Failed to delete department."),
		};
	}
}

/** Update a program (`manageReferenceData` — system_admin only). */
export async function updateProgram(
	id: string,
	input: { code: string; name: string; departmentId: string },
): Promise<ActionResult<AcademicProgram>> {
	await requireRole(featureRoles("manageReferenceData"));
	try {
		const data = await actionApi.put<AcademicProgram>(
			`/academic/programs/${id}`,
			input,
		);
		return { ok: true, data };
	} catch (err) {
		return { ok: false, error: errorMessage(err, "Failed to update program.") };
	}
}

/** Delete a program (`manageReferenceData` — system_admin only). */
export async function deleteProgram(id: string): Promise<ActionResult> {
	await requireRole(featureRoles("manageReferenceData"));
	try {
		await actionApi.delete(`/academic/programs/${id}`);
		return { ok: true, data: undefined };
	} catch (err) {
		return { ok: false, error: errorMessage(err, "Failed to delete program.") };
	}
}

/**
 * Create a class section (plus its course/CLOs when new) — capture roles only
 * (`manageClassSections`); the backend narrows faculty/chair to their program.
 */
export async function createClassSection(input: {
	sectionCode: string;
	courseCode: string;
	courseTitle?: string;
	programId?: string;
	clos?: { code: string; description: string }[];
}): Promise<ActionResult<ClassSection>> {
	await requireRole(featureRoles("manageClassSections"));
	try {
		const data = await actionApi.post<ClassSection>(
			"/academic/class-sections",
			input,
		);
		return { ok: true, data };
	} catch (err) {
		return {
			ok: false,
			error: errorMessage(err, "Failed to create class section."),
		};
	}
}

// --- CLO management ---------------------------------------------------------

export interface CourseRecord {
	id: string;
	code: string;
	title: string;
	programId: string;
}

/** List the caller's courses (unit-scoped) — the CLO picker's course options. */
export async function listCourses(): Promise<ActionResult<CourseRecord[]>> {
	try {
		const data = await actionApi.get<CourseRecord[]>("/academic/courses");
		return { ok: true, data };
	} catch (err) {
		return { ok: false, error: errorMessage(err, "Failed to load courses.") };
	}
}

export interface CloRecord {
	id: string;
	code: string;
	description: string;
	bloomsLevel: string | null;
	courseId: string;
	course: {
		id: string;
		code: string;
		title: string;
		programId: string;
		program: { id: string; code: string; name: string };
	};
}

export type CloMutationResult = {
	id: string;
	code: string;
	description: string;
	bloomsLevel: string | null;
	courseId: string;
};

/** List CLOs (unit-scoped); `courseId` narrows to one course. */
export async function listClos(
	courseId?: string,
): Promise<ActionResult<CloRecord[]>> {
	try {
		const qs = courseId ? `?courseId=${encodeURIComponent(courseId)}` : "";
		const data = await actionApi.get<CloRecord[]>(`/academic/clos${qs}`);
		return { ok: true, data };
	} catch (err) {
		return { ok: false, error: errorMessage(err, "Failed to load CLOs.") };
	}
}

export async function createClo(input: {
	courseId: string;
	code: string;
	description: string;
	bloomsLevel?: string | null;
}): Promise<ActionResult<CloMutationResult>> {
	try {
		const data = await actionApi.post<CloMutationResult>(
			"/academic/clos",
			input,
		);
		return { ok: true, data };
	} catch (err) {
		return { ok: false, error: errorMessage(err, "Failed to create CLO.") };
	}
}

export async function updateClo(
	id: string,
	input: { code?: string; description?: string; bloomsLevel?: string | null },
): Promise<ActionResult<CloMutationResult>> {
	try {
		const data = await actionApi.put<CloMutationResult>(
			`/academic/clos/${id}`,
			input,
		);
		return { ok: true, data };
	} catch (err) {
		return { ok: false, error: errorMessage(err, "Failed to update CLO.") };
	}
}

export async function deleteClo(id: string): Promise<ActionResult<void>> {
	try {
		await actionApi.delete(`/academic/clos/${id}`);
		return { ok: true, data: undefined };
	} catch (err) {
		return { ok: false, error: errorMessage(err, "Failed to delete CLO.") };
	}
}
