import { layoutForCode } from "@/lib/forms/layouts";
import { editableFormData, MANUAL_DATA_KEY } from "@/lib/forms/manual-data";
import { saveGenericFormAction } from "@/server/actions/forms";

/** Persist the editable subset after a bespoke service saves its relational rows. */
export async function persistManualFormData(
	code: string,
	submissionId: string | null | undefined,
	data: unknown,
) {
	const layout = layoutForCode(code);
	if (!layout || !submissionId) return { ok: true as const, data: undefined };
	const manual = editableFormData(layout, data);
	if (!Object.keys(manual).length)
		return { ok: true as const, data: undefined };
	return saveGenericFormAction(submissionId, { [MANUAL_DATA_KEY]: manual });
}

/** Keep a bespoke save atomic from the editor's perspective. */
export async function saveWithManualData<
	TResult extends { ok: true } | { ok: false; error: string },
>(
	code: string,
	submissionId: string | null | undefined,
	data: unknown,
	save: () => Promise<TResult>,
): Promise<TResult | { ok: false; error: string }> {
	const result = await save();
	if (!result.ok || !submissionId) return result;
	const manual = await persistManualFormData(code, submissionId, data);
	if (!manual.ok) return { ok: false, error: manual.error };
	return result;
}
