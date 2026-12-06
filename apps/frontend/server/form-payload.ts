import { layoutForCode, type FormLayout } from "@/lib/forms/layouts";
import { applyManualData } from "@/lib/forms/manual-data";
import {
	type SourceValues,
	buildSignatureNames,
	buildSourceSeed,
	deletePath,
	getPath,
	signatureNamePaths,
} from "@/lib/forms/source-hydration";
import type { FormSubmissionRecord } from "@/lib/store/atoms/forms";
import { actionApi } from "@/server/api-client";

interface SubmissionWithSources extends FormSubmissionRecord {
	program?: {
		code: string;
		name: string;
		departmentId?: string | null;
		programChair?: { name: string } | null;
	} | null;
	term?: { schoolYear: string; semester: string } | null;
	formData: unknown;
}

/** Build the canonical values available for a submission's carried fields. */
async function sourceValuesFor(
	submission: SubmissionWithSources,
): Promise<SourceValues> {
	const values: SourceValues = {
		programName: submission.program?.name,
		programCode: submission.program?.code,
		programChair: submission.program?.programChair?.name ?? undefined,
		schoolYear: submission.term?.schoolYear,
		semester: submission.term?.semester,
		preparedBy: submission.submittedBy?.name ?? undefined,
		preparedDate: new Date().toISOString().slice(0, 10),
	};

	try {
		const [entities, sections, roleNames, departments] = await Promise.all([
			submission.programId
				? actionApi.get<{
						clos: Array<{ code: string; description: string }>;
						plos: Array<{ code: string; description: string }>;
						peos?: Array<{ code: string; description: string }>;
					}>(
						`/plan/clo-plo-map/entities?programId=${encodeURIComponent(submission.programId)}`,
					)
				: Promise.resolve({ clos: [], plos: [], peos: [] }),
			submission.classSectionId
				? actionApi.get<
						Array<{
							id: string;
							sectionCode: string;
							faculty: { name: string } | null;
						}>
					>(
						`/academic/class-sections?classSectionId=${encodeURIComponent(submission.classSectionId)}`,
					)
				: Promise.resolve([]),
			actionApi.get<{
				programChairs: Array<{ programId: string; name: string }>;
				deans: Array<{ departmentId: string; name: string }>;
				aqau: string[];
				vpaa: string[];
			}>("/auth/role-names"),
			submission.program?.departmentId
				? actionApi.get<Array<{ id: string; name: string }>>(
						"/academic/departments",
					)
				: Promise.resolve([]),
		]);
		const department = departments.find(
			(item) => item.id === submission.program?.departmentId,
		)?.name;
		values.department = department;
		values.college = department;
		// TODO: counts have no canonical endpoint; carried columns stay blank until a source form supplies them.
		values.dean =
			roleNames.deans.find(
				(item) => item.departmentId === submission.program?.departmentId,
			)?.name ?? undefined;
		values.aqau = roleNames.aqau[0];
		values.vpaa = roleNames.vpaa[0];
		if (!values.programChair) {
			values.programChair = roleNames.programChairs.find(
				(item) => item.programId === submission.programId,
			)?.name;
		}
		values.plos = entities.plos;
		values.clos = entities.clos;
		values.peos = entities.peos ?? [];
		const section = sections.find(
			(item) => item.id === submission.classSectionId,
		);
		if (section) {
			values.section = section.sectionCode;
			values.facultyName = section.faculty?.name ?? undefined;
		}
	} catch (error) {
		// NOTE: reference lookups are best-effort; other carried values still seed.
		console.warn(
			`form hydration: reference lookup failed for ${submission.id}`,
			error,
		);
	}
	return values;
}

/** One-shot carried snapshot from source submissions visible to the caller. */
async function carriedSeed(
	submission: SubmissionWithSources,
	layout: FormLayout,
	values: SourceValues,
): Promise<Record<string, unknown>> {
	const rows = await actionApi.get<
		Array<{
			formType?: { code?: string };
			programId?: string | null;
			termId?: string | null;
			formData?: unknown;
		}>
	>("/forms?scope=visible");
	const sourcePayloads: Record<string, unknown> = {};
	for (const row of rows) {
		const sourceCode = row.formType?.code;
		if (!sourceCode) continue;
		if (
			submission.programId &&
			row.programId &&
			row.programId !== submission.programId
		)
			continue;
		if (submission.termId && row.termId && row.termId !== submission.termId)
			continue;
		if (!sourcePayloads[sourceCode])
			sourcePayloads[sourceCode] = row.formData ?? {};
	}
	return buildSourceSeed(layout, values, sourcePayloads);
}

/**
 * Seed carried values once, then refresh role-name signatures on every load.
 * Only paths this module wrote are replaced; user-typed edits stay.
 */
async function seedFormSnapshot(
	submission: SubmissionWithSources,
): Promise<unknown> {
	const code = submission.formType?.code;
	const layout = code ? layoutForCode(code) : undefined;
	if (!code || !layout || submission.formData == null)
		return submission.formData;
	const existing = submission.formData as Record<string, unknown>;

	try {
		const values = await sourceValuesFor(submission);
		const namePaths = signatureNamePaths(layout);
		const nameSeed = buildSignatureNames(layout, values);
		const nameValues: Record<string, unknown> = {};
		for (const path of namePaths) {
			const value = getPath(nameSeed, path);
			if (value !== undefined) nameValues[path] = value;
		}
		const previousPaths = Array.isArray(existing.__sourceSignatureKeys)
			? (existing.__sourceSignatureKeys as string[])
			: [];
		const previousValues =
			existing.__sourceSignatureNames &&
			typeof existing.__sourceSignatureNames === "object"
				? (existing.__sourceSignatureNames as Record<string, unknown>)
				: {};
		const currentManual =
			existing.__manual && typeof existing.__manual === "object"
				? ({ ...(existing.__manual as Record<string, unknown>) } as Record<
						string,
						unknown
					>)
				: {};
		// NOTE: refresh only names still holding the value we wrote — a typed
		// edit wins. Old key lists also carry dates/designations; leave those.
		for (const path of previousPaths) {
			if (
				namePaths.includes(path) &&
				Object.hasOwn(previousValues, path) &&
				getPath(currentManual, path) === previousValues[path]
			)
				deletePath(currentManual, path);
		}
		let seed = nameSeed;
		if (!existing.__sourcesSeeded) {
			seed = { ...(await carriedSeed(submission, layout, values)), ...seed };
		}
		const manual = { ...seed, ...currentManual };
		const unchanged =
			existing.__sourcesSeeded === true &&
			JSON.stringify(manual) === JSON.stringify(existing.__manual ?? {}) &&
			JSON.stringify(namePaths) === JSON.stringify(previousPaths) &&
			JSON.stringify(nameValues) === JSON.stringify(previousValues);
		if (unchanged) return submission.formData;
		const formData = {
			...existing,
			__manual: manual,
			__sourceSignatureKeys: namePaths,
			__sourceSignatureNames: nameValues,
			__sourcesSeeded: true,
		};
		// NOTE: persistence is best-effort; the current render still uses the
		// computed formData even when `PUT` is rejected (e.g. not the owner).
		try {
			await actionApi.put(`/forms/${submission.id}`, { formData });
		} catch (persistError) {
			console.warn(
				`form hydration persistence skipped for ${submission.id}`,
				persistError,
			);
		}
		return formData;
	} catch (error) {
		console.warn(`form hydration failed for ${submission.id}`, error);
		return submission.formData;
	}
}

/** Restore manual-only fields and seed carried values for bespoke assemblers. */
export async function hydrateFormPayload<T>(
	id: string,
	payload: T,
): Promise<T> {
	try {
		const submission = await actionApi.get<SubmissionWithSources>(
			`/forms/${id}`,
		);
		const formData = await seedFormSnapshot(submission);
		const layout = layoutForCode(submission.formType?.code);
		return applyManualData(payload, formData, layout);
	} catch {
		return payload;
	}
}

export async function hydrateGeneratedFormPayload<
	T extends { draft: { id: string }; payload: Record<string, unknown> },
>(data: T): Promise<T> {
	return {
		...data,
		payload: await hydrateFormPayload(data.draft.id, data.payload),
	};
}
