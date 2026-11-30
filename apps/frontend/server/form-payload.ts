import { layoutForCode } from "@/lib/forms/layouts";
import { applyManualData } from "@/lib/forms/manual-data";
import {
	type SourceValues,
	buildSourceSeed,
	deletePath,
	signatureSeedPaths,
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
		const [entities, sections, roleNames] = await Promise.all([
			actionApi.get<{
				clos: Array<{ code: string; description: string }>;
				plos: Array<{ code: string; description: string }>;
			}>(
				`/plan/clo-plo-map/entities${submission.programId ? `?programId=${encodeURIComponent(submission.programId)}` : ""}`,
			),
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
		]);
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
		const section = sections.find(
			(item) => item.id === submission.classSectionId,
		);
		if (section) {
			values.section = section.sectionCode;
			values.facultyName = section.faculty?.name ?? undefined;
		}
	} catch {
		// NOTE: reference lookups are best-effort; other carried values still seed.
	}
	return values;
}

/**
 * Build + persist the carried-value snapshot once for any form, from canonical
 * DB values and the newest matching source submissions visible to the caller.
 */
async function seedFormSnapshot(
	submission: SubmissionWithSources,
): Promise<unknown> {
	const code = submission.formType?.code;
	const layout = code ? layoutForCode(code) : undefined;
	if (!code || !layout || submission.formData == null)
		return submission.formData;
	const existing = submission.formData as Record<string, unknown>;
	if (existing.__sourcesSeeded) return submission.formData;

	try {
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

		const values = await sourceValuesFor(submission);
		const seed = buildSourceSeed(layout, values, sourcePayloads);
		const signaturePaths = signatureSeedPaths(layout, values);
		const currentManual =
			existing.__manual && typeof existing.__manual === "object"
				? ({ ...(existing.__manual as Record<string, unknown>) } as Record<
						string,
						unknown
					>)
				: {};
		// NOTE: only names we previously hydrated get replaced — user-typed edits stay.
		const previousPaths = Array.isArray(existing.__sourceSignatureKeys)
			? (existing.__sourceSignatureKeys as string[])
			: [];
		for (const path of previousPaths) deletePath(currentManual, path);
		const formData = {
			...existing,
			__manual: { ...seed, ...currentManual },
			__sourceSignatureKeys: signaturePaths,
			__sourcesSeeded: true,
		};
		await actionApi.put(`/forms/${submission.id}`, { formData });
		return formData;
	} catch {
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
		return applyManualData(payload, formData);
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
