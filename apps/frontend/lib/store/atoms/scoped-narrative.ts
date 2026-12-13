import { atomWithStorage, createJSONStorage } from "jotai/utils";

import type { MiniReportAdvisoryNarrative } from "@/components/pdf/advisory-narrative-section";
import type { ScopedNarrativeResponse } from "@/server/actions/reports";

export interface ScopedNarrativeCacheEntry {
	result: ScopedNarrativeResponse;
	includeInPdf: boolean;
}

type ScopedNarrativeCache = Record<string, ScopedNarrativeCacheEntry>;

/**
 * Session-scoped store of generated advisory narratives keyed by report scope,
 * so CloSummaryForm / PloSummaryForm, workflow exports, and ExportPdfMenu share
 * the generated insight and PDF-inclusion toggle.
 * NOTE: sessionStorage-backed so a refresh keeps the generated insight, but
 * closing the tab (or browser) drops it — narratives are never persisted server-side.
 */
export const scopedNarrativeCacheAtom = atomWithStorage<ScopedNarrativeCache>(
	"obelisk.scopedNarrative",
	{},
	// NOTE: undefined on the server — Jotai treats a missing storage as a no-op.
	createJSONStorage<ScopedNarrativeCache>(
		() =>
			(typeof window === "undefined"
				? undefined
				: window.sessionStorage) as unknown as Storage,
	),
);

export function scopedSectionNarrativeKey(classSectionId: string): string {
	return `section:${classSectionId.trim()}`;
}

/** NOTE: whole-faculty term cache key — one AI insight per faculty per term. */
export function scopedInstructorNarrativeKey(
	userId: string,
	termId: string,
): string {
	return `instructor:${userId.trim()}|${termId.trim()}`;
}

export function scopedProgramNarrativeKey(
	programId: string,
	termId: string,
	courseCode?: string,
	instructorName?: string,
): string {
	return `program:${programId.trim()}|${termId.trim()}|${courseCode?.trim() ?? ""}|${instructorName?.trim() ?? ""}`;
}

export function toPdfAdvisoryNarrative(
	entry: ScopedNarrativeCacheEntry | undefined | null,
): MiniReportAdvisoryNarrative | null {
	if (!entry?.includeInPdf) return null;
	if (entry.result.status !== "ok" || !entry.result.narrative) return null;
	const n = entry.result.narrative;
	return {
		summary: n.summary,
		recommendations: (n.recommendations ?? []).slice(0, 3).map((rec) => ({
			problem: rec.problem,
			proposed_additions: rec.proposed_additions,
			responsible_role: rec.responsible_role,
			timeline: rec.timeline,
			success_indicator: rec.success_indicator,
		})),
		possibleContributingFactors: (n.factors ?? []).slice(0, 2).map((f) => ({
			hypothesis: f.hypothesis,
			rootCauseCategory: f.rootCauseCategory,
		})),
		generatedAt: n.generatedAt,
	};
}
