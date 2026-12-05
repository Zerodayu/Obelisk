import type { AtRiskFlagRow } from "@/server/actions/at-risk";

export interface CachedCourseWorkflowStatus {
	cloCount: number | null;
	mapCount: number | null;
	hasComputationRun: boolean;
	atRiskFlags: AtRiskFlagRow[];
	fetchedAt: number;
}

const CACHE_TTL_MS = 60_000;

const courseStatusCache = new Map<string, CachedCourseWorkflowStatus>();
const courseInflight = new Map<string, Promise<CachedCourseWorkflowStatus>>();

const programRunsCache = new Map<
	string,
	{ hasComputationRun: boolean; fetchedAt: number }
>();
const programInflight = new Map<string, Promise<boolean>>();

export function getCachedCourseStatus(
	key: string,
): CachedCourseWorkflowStatus | null {
	const entry = courseStatusCache.get(key);
	if (!entry) return null;
	if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
		courseStatusCache.delete(key);
		return null;
	}
	return entry;
}

export function setCachedCourseStatus(
	key: string,
	value: Omit<CachedCourseWorkflowStatus, "fetchedAt">,
): CachedCourseWorkflowStatus {
	const entry = { ...value, fetchedAt: Date.now() };
	courseStatusCache.set(key, entry);
	return entry;
}

export function invalidateCourseStatus(key?: string) {
	if (key) courseStatusCache.delete(key);
	else courseStatusCache.clear();
}

export function getOrFetchCourseStatus(
	key: string,
	fetcher: () => Promise<Omit<CachedCourseWorkflowStatus, "fetchedAt">>,
): Promise<CachedCourseWorkflowStatus> {
	const cached = getCachedCourseStatus(key);
	if (cached) return Promise.resolve(cached);
	const existing = courseInflight.get(key);
	if (existing) return existing;
	const pending = fetcher()
		.then((res) => setCachedCourseStatus(key, res))
		.finally(() => {
			courseInflight.delete(key);
		});
	courseInflight.set(key, pending);
	return pending;
}

export function getCachedProgramRuns(key: string): boolean | null {
	const entry = programRunsCache.get(key);
	if (!entry) return null;
	if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
		programRunsCache.delete(key);
		return null;
	}
	return entry.hasComputationRun;
}

export function invalidateProgramRuns(key?: string) {
	if (key) programRunsCache.delete(key);
	else programRunsCache.clear();
}

export function getOrFetchProgramRuns(
	key: string,
	fetcher: () => Promise<boolean>,
): Promise<boolean> {
	const cached = getCachedProgramRuns(key);
	if (cached !== null) return Promise.resolve(cached);
	const existing = programInflight.get(key);
	if (existing) return existing;
	const pending = fetcher()
		.then((hasComputationRun) => {
			programRunsCache.set(key, {
				hasComputationRun,
				fetchedAt: Date.now(),
			});
			return hasComputationRun;
		})
		.finally(() => {
			programInflight.delete(key);
		});
	programInflight.set(key, pending);
	return pending;
}
