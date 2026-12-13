/**
 * Rollup server actions — CLO attainment summary, PLO attainment summary,
 * and cohort tracking generation + annotation saves.
 */

"use server";

import { ApiError } from "@/lib/api-client";
import { actionApi } from "@/server/api-client";
import { hydrateGeneratedFormPayload } from "@/server/form-payload";

export type ActionResult<TData = void> =
	| { ok: true; data: TData }
	| { ok: false; error: string };

function errorMessage(err: unknown, fallback: string): string {
	return err instanceof ApiError ? err.message : fallback;
}

// ---------------------------------------------------------------------------
// CLO Attainment Summary
// ---------------------------------------------------------------------------

export async function generateCloSummary(params: {
	classSectionId: string;
	computationRunId?: string;
}): Promise<
	ActionResult<{ draft: { id: string }; payload: Record<string, unknown> }>
> {
	try {
		const data = await actionApi.post<{
			draft: { id: string };
			payload: Record<string, unknown>;
		}>("/rollup/clo-attainment-summary/generate", params);
		return { ok: true, data: await hydrateGeneratedFormPayload(data) };
	} catch (err) {
		return {
			ok: false,
			error: errorMessage(
				err,
				"Failed to generate CLO summary. Please try again.",
			),
		};
	}
}

// ---------------------------------------------------------------------------
// PLO Attainment Summary
// ---------------------------------------------------------------------------

export async function generatePloSummary(params: {
	programId: string;
	termId: string;
	/** Optional Report Scope filters. */
	program_code?: string;
	course_code?: string;
	instructor_name?: string;
}): Promise<
	ActionResult<{ draft: { id: string }; payload: Record<string, unknown> }>
> {
	try {
		const data = await actionApi.post<{
			draft: { id: string };
			payload: Record<string, unknown>;
		}>("/rollup/plo-attainment-summary/generate", params);
		return { ok: true, data: await hydrateGeneratedFormPayload(data) };
	} catch (err) {
		return {
			ok: false,
			error: errorMessage(
				err,
				"Failed to generate PLO summary. Please try again.",
			),
		};
	}
}

// ---------------------------------------------------------------------------
// Scoped Analytics Rollups (by_course / by_instructor + clo_attainment_rate_pct)
// ---------------------------------------------------------------------------

export interface ScopedCloSummary {
	mean_attainment_pct: number;
	record_count: number;
	rule1_met: boolean;
	attaining_students_count?: number;
	assessed_students_count?: number;
	clo_attainment_rate_pct?: number;
}

export interface ScopedCourseRollup {
	course_title?: string | null;
	sections?: string[];
	instructors?: string[];
	section_count?: number;
	total_attainment_records: number;
	clos: Record<string, ScopedCloSummary>;
	clo_attainment_rate_pct?: number;
	at_risk_records_count?: number;
	at_risk_students_count?: number;
}

export interface ScopedInstructorRollup {
	courses?: string[];
	sections?: string[];
	course_count?: number;
	section_count?: number;
	total_attainment_records: number;
	clos: Record<string, ScopedCloSummary>;
	/** 0–1 fraction returned by Python Formula 2A. */
	mean_attainment_pct?: number;
	clo_attainment_rate_pct?: number;
	at_risk_records_count?: number;
	at_risk_students_count?: number;
}

export interface ScopedAnalyticsSummary {
	period: { type: string; label: string };
	clo_attainment_rate_pct?: number;
	by_course?: Record<string, ScopedCourseRollup>;
	by_instructor?: Record<string, ScopedInstructorRollup>;
	filters?: Record<string, unknown>;
}

export async function getScopedAnalyticsSummary(params: {
	programId: string;
	termId: string;
	program_code?: string;
	course_code?: string;
	instructor_name?: string;
	// NOTE: exact filter by assigned faculty user; faculty are locked to self server-side.
	instructorId?: string;
}): Promise<
	| { ok: true; data: ScopedAnalyticsSummary }
	| { ok: false; error: string; rateLimited?: boolean }
> {
	try {
		const data = await actionApi.post<ScopedAnalyticsSummary>(
			"/rollup/analytics-summary",
			params,
		);
		return { ok: true, data };
	} catch (err) {
		const message = errorMessage(
			err,
			"Failed to load per-subject and per-teacher rollups.",
		);
		const rateLimited =
			(err instanceof ApiError && err.status === 429) ||
			/\b429\b|rate.?limit/i.test(message);
		return {
			ok: false,
			error: message,
			rateLimited,
		};
	}
}

// ---------------------------------------------------------------------------
// Cohort Tracking
// ---------------------------------------------------------------------------

export async function generateCohortTracking(params: {
	programId: string;
	termId?: string;
}): Promise<
	ActionResult<{ draft: { id: string }; payload: Record<string, unknown> }>
> {
	try {
		const data = await actionApi.post<{
			draft: { id: string };
			payload: Record<string, unknown>;
		}>("/rollup/cohort-tracking/generate", params);
		return { ok: true, data: await hydrateGeneratedFormPayload(data) };
	} catch (err) {
		return {
			ok: false,
			error: errorMessage(
				err,
				"Failed to generate cohort tracking. Please try again.",
			),
		};
	}
}

export async function saveCohortAnnotations(
	id: string,
	annotations: {
		yearLevel: number | null;
		termId: string;
		cloCode: string;
		cqiFlag?: boolean;
		followUp: string;
	}[],
): Promise<
	ActionResult<{ id: string; annotations: Record<string, unknown>[] }>
> {
	try {
		const data = await actionApi.put<{
			id: string;
			annotations: Record<string, unknown>[];
		}>(`/rollup/cohort-tracking/${id}`, { annotations });
		return { ok: true, data };
	} catch (err) {
		return {
			ok: false,
			error: errorMessage(err, "Failed to save annotations. Please try again."),
		};
	}
}
