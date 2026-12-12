/**
 * "Latest submission payload" resolver used by the dashboard chart atoms.
 *
 * The backend's rollup / CQI / PLAN read routes are submission-scoped (see
 * `backend/SYSTEM-DESIGN.md` §4 and each `src/v1/<feature>/model.ts`):
 *
 *   GET /<form>        → list of submissions (id, createdAt, status, …)
 *   GET /<form>/:id    → assembled payload (the actual chart data)
 *
 * There is no "latest payload" route, so a dashboard resolves the newest
 * submission itself and then fetches that submission's payload.
 *
 * Returns `null` when nothing has been submitted yet, so callers can seed an
 * honest empty chart (`[]`) instead of fabricated numbers.
 */

import type { Getter } from "jotai";

import { api } from "@/lib/api-client";
import {
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";

/** List-filter query for the picked program+term context; empty picks stay unfiltered. */
export function contextListQuery(
	get: Getter,
): Record<string, string> | undefined {
	const programId = get(selectedProgramIdAtom).trim();
	const termId = get(selectedTermIdAtom).trim();
	const query: Record<string, string> = {};
	if (programId) query.programId = programId;
	if (termId) query.termId = termId;
	return Object.keys(query).length > 0 ? query : undefined;
}

/** Fields the resolver reads off every `*SubmissionListItem`. */
interface SubmissionListItem {
	id: string;
	/** ISO string in JSON — `Date` in the backend type. */
	createdAt: string;
}

/**
 * Fetch the payload of the newest submission in `listPath`.
 *
 * @param listPath   route returning the submission list (e.g. `/rollup/clo-attainment-summary`)
 * @param payloadPath builds the payload route for a submission id
 * @param signal     abort signal forwarded from the atom fetcher
 */
export async function fetchLatestPayload<TPayload>(
	listPath: string,
	payloadPath: (id: string) => string,
	signal?: AbortSignal,
	// NOTE: context filter (program/term/class) — without it the newest submission in the unit wins regardless of the picked context.
	query?: Record<string, string>,
): Promise<TPayload | null> {
	const list = await api.get<SubmissionListItem[]>(listPath, { signal, query });

	let newest: SubmissionListItem | undefined;
	for (const item of list) {
		if (!newest || Date.parse(item.createdAt) > Date.parse(newest.createdAt)) {
			newest = item;
		}
	}
	if (!newest) return null;

	return api.get<TPayload>(payloadPath(newest.id), { signal });
}

/**
 * Strip the backend's `N-` numeric prefix from a 6-category root-cause value
 * (`1-Curriculum Design` → `Curriculum Design`), falling back to the raw string
 * when it carries no prefix. Mirrors `backend/lib/validators/root-cause.ts`.
 */
export function stripRootCausePrefix(category: string): string {
	return category.replace(/^\d+-/, "");
}
