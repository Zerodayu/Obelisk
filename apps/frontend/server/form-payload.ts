import { applyManualData } from "@/lib/forms/manual-data";
import { actionApi } from "@/server/api-client";

/** Restore manual-only fields that a bespoke assembler does not own. */
export async function hydrateFormPayload<T>(
	id: string,
	payload: T,
): Promise<T> {
	try {
		const submission = await actionApi.get<{ formData: unknown }>(
			`/forms/${id}`,
		);
		return applyManualData(payload, submission.formData);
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
