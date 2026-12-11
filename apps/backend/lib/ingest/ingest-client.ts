import { env } from "@utils/env";

export type JobStatus = "queued" | "running" | "completed" | "failed";

export interface StructuredError {
	error_type: string;
	message?: string;
	details?: Record<string, unknown>;
}

/** One FastAPI/pydantic 422 issue (`detail` array entry). */
interface PydanticIssue {
	loc?: unknown[];
	msg?: string;
}

export interface EtlSectionInfo {
	code: string | null;
	program: string | null;
	year_level: number | null;
	section_letter: string | null;
	raw: string | null;
}

export type EtlSectionExtractionStatus =
	| "ok"
	| "missing_sheet"
	| "missing_field"
	| "unparseable"
	| (string & {});

export interface EtlSetupInfo {
	course_code?: string | null;
	course_title?: string | null;
	term?: string | null;
	faculty_name?: string | null;
	program?: string | null;
}

export interface SetupCloMappingEntry {
	clo_code: string;
	plo_code: string;
	correlation_strength: number;
	blooms_level?: string | null;
	clo_statement?: string | null;
	target_pct?: number | null;
}

export interface SetupCloDefinition {
	clo_code: string;
	clo_statement?: string | null;
	blooms_level?: string | null;
	mapped_plos: string[];
	target_pct?: number | null;
}

export interface SetupAutomationSummary {
	detected_course_code?: string | null;
	detected_course_title?: string | null;
	detected_section?: string | null;
	detected_program?: string | null;
	detected_instructor_name?: string | null;
	clo_count: number;
	auto_mapped_plo_pairs_count: number;
}

/** Non-blocking `identity_warnings` — same Student ID, name variation across sheets. */
export interface IdentityWarning {
	student_id: string;
	direct_name: string;
	indirect_name: string;
	direct_row?: number;
	indirect_row?: number;
	warning_type?: string;
	message?: string;
}

export interface AutoPreviewResponse {
	status: string;
	received_records: number;
	header: Record<string, unknown>;
	section?: EtlSectionInfo | null;
	section_extraction?: EtlSectionExtractionStatus;
	setup?: EtlSetupInfo | null;
	setup_clos: SetupCloDefinition[];
	clo_plo_mapping: SetupCloMappingEntry[];
	setup_automation_summary: SetupAutomationSummary | null;
	identity_warnings?: IdentityWarning[];
	attainments: Record<string, unknown>[];
}

// This is the actual shape of the data loaded by the python-server
export interface EtlLoadedData {
	header: unknown;
	attainments: unknown[];
	clo_plo_mapping: unknown;
	section?: EtlSectionInfo;
	section_extraction?: EtlSectionExtractionStatus;
	setup?: EtlSetupInfo;
	setup_automation_summary?: SetupAutomationSummary | null;
	setup_clos?: SetupCloDefinition[] | null;
	identity_warnings?: IdentityWarning[];
}

// This is the shape of the 'result' field in a completed job
export interface EtlResultData {
	loaded: EtlLoadedData;
}

export interface ETLJob {
	job_id: string;
	type?: string;
	status: JobStatus;
	payload?: Record<string, unknown>;
	created_at?: string;
	updated_at?: string;
	error?: StructuredError | null;
	result?: EtlResultData | null;
}

export interface IngestResult {
	job_id: string;
	status: "completed";
	result?: EtlResultData | null;
}

// --- Analytics summary (/analytics/summary) --------------------------
// Contract mirrors python-server app/schemas/institutional_summary.py +
// app/analytics/institutional_summary.py — pure sync rollups, no auth.

export type SummaryPeriodType = "semester" | "year" | "custom";

export type SummaryPeriod = {
	type: SummaryPeriodType;
	label: string;
};

export interface AnalyticsCourseSubmission {
	department?: string | null;
	program?: string | null;
	program_code?: string | null;
	avp_group?: string | null;
	course_code?: string | null;
	section?: string | null;
	instructor_name?: string | null;
	header: Record<string, unknown>;
	attainments: Record<string, unknown>[];
	clo_plo_mapping: Record<string, unknown>[];
	clo_targets?: Record<string, number>;
}

export interface AnalyticsSubmissionsPayload {
	period: SummaryPeriod;
	submissions: AnalyticsCourseSubmission[];
	/** Optional scope filters (case-insensitive, trimmed; intersected with caller scope). */
	program_code?: string;
	course_code?: string;
	instructor_name?: string;
}

export interface AnalyticsMappedCloSummary {
	clo_code: string;
	mean_attainment_pct: number;
	rule1_met: boolean;
}

export interface AnalyticsPloSummary {
	plo_attainment_direct_only: number;
	plo_completeness_pct: number;
	plo_rule3_met: boolean;
	mapped_clos: AnalyticsMappedCloSummary[];
	clo_attainment_rate_pct?: number;
}

export interface AnalyticsCloSummary {
	mean_attainment_pct: number;
	record_count: number;
	rule1_met: boolean;
	attaining_students_count?: number;
	assessed_students_count?: number;
	clo_attainment_rate_pct?: number;
}

export interface AnalyticsLevelSummary {
	total_attainment_records: number;
	clos: Record<string, AnalyticsCloSummary>;
	plos: Record<string, AnalyticsPloSummary>;
	clo_attainment_rate_pct?: number;
}

export interface AnalyticsProgramSummary extends AnalyticsLevelSummary {
	program_plo_average: number;
}

export interface AnalyticsWorstPerformer {
	group_name: string;
	key: string;
	clo_code: string;
	mean_attainment_pct: number;
	record_count: number;
}

export interface AnalyticsSummaryResponse {
	period: SummaryPeriod;
	department_summary: Record<string, AnalyticsLevelSummary>;
	program_summary: Record<string, AnalyticsProgramSummary>;
	avp_group_summary: Record<string, AnalyticsLevelSummary>;
	worst_performing_clos: AnalyticsWorstPerformer[];
	/** Dr. Murcia's CLO Attainment Rate (% of Assessed Students Meeting CLO Target (Default >=70%; equals Enrolled at 100% completeness)). */
	clo_attainment_rate_pct?: number;
	/** Per-Subject rollup keyed by course_code. */
	by_course?: Record<string, AnalyticsLevelSummary & Record<string, unknown>>;
	/** Per-Teacher rollup keyed by instructor_name. */
	by_instructor?: Record<
		string,
		AnalyticsLevelSummary & Record<string, unknown>
	>;
	filters?: Record<string, unknown>;
}

/**
 * Response of `POST /analytics/institutional-summary` — the same pure rollups
 * as `/analytics/summary` plus the AI-generated CQI recommendation text
 * (contract: python-server `documentations/INTEGRATION.md`).
 */
export interface InstitutionalSummaryResponse {
	status: "ok" | string;
	summary: AnalyticsSummaryResponse;
	prompt_used: string;
	recommendation: string;
}

// --- CQI report narrative (/analytics/cqi-narrative) -----------------
// Contract mirrors python-server app/schemas/cqi_narrative.py +
// documentations/INTEGRATION.md Endpoint 3. All numbers are percentages.

export interface CqiNarrativeOutcome {
	outcome_type: "CLO" | "PLO";
	outcome_code: string;
	program_code?: string;
	course_code?: string;
	instructor_name?: string;
	target_pct?: number;
	direct_pct?: number;
	indirect_pct?: number;
	composite_pct?: number;
	is_complete?: boolean;
	prior_cycle_composite_pct?: number;
	status?: "MET" | "NOT MET";
}

export interface CqiNarrativeEntry {
	outcome_code: string;
	program_code?: string;
	course_code?: string;
	instructor_name?: string;
	status?: "MET" | "NOT MET";
	loop_status?: "CLOSED" | "OPEN_REASSESS" | "OPEN_NOT_IMPLEMENTED";
	is_escalated?: boolean;
	intervention?: string;
	named_owner?: string;
	timeline?: string;
	deadline?: string;
	kpi?: string;
	root_cause_category?: string;
}

export interface CqiNarrativePayload {
	program_term?: {
		program_code?: string;
		program_name?: string;
		term_label?: string;
		academic_year?: string;
	};
	counts?: { enrolled_count?: number; assessed_count?: number };
	outcomes?: CqiNarrativeOutcome[];
	cqi_entries?: CqiNarrativeEntry[];
	/** Optional scope filters. */
	program_code?: string;
	course_code?: string;
	instructor_name?: string;
}

export interface CqiNarrativeRecommendation {
	problem: string;
	evidence_fact_ids: string[];
	existing_intervention_assessment: string | null;
	proposed_additions: string;
	intervention?: string;
	responsible_role: string;
	timeline: string | null;
	success_indicator: string;
	target: number | null;
	verification_method: string;
}

export interface CqiNarrativeFactor {
	hypothesis: string;
	root_cause_category: string;
	evidence_fact_ids: string[];
}

export interface CqiNarrativeResponse {
	status: "ok" | "error" | "narrative_unavailable";
	summary: string | null;
	recommendations: CqiNarrativeRecommendation[];
	possible_contributing_factors: CqiNarrativeFactor[];
	pattern: { description: string; evidence_fact_ids: string[] } | null;
	data_limitations: string[];
	missing_sections: string[];
	facts_used: unknown[];
	provenance?: Record<string, unknown> | null;
	error: string | null;
	reason: string | null;
	prompt_used?: string | null;
}

/**
 * Shape stored on `ComputationRun.etlSnapshotJson` at persist time — the raw
 * ETL output (header + per-student rows + CLO→PLO map) replayed back to
 * python-server for rollups and AI analysis.
 */
export interface EtlSnapshot {
	header: Record<string, unknown>;
	attainments: Record<string, unknown>[];
	clo_plo_mapping: Record<string, unknown>[];
	effectiveCloPloMapping?: SetupCloMappingEntry[];
	effectiveCloPloMappingScope?: {
		classSectionId: string;
		termId: string;
		facultyId: string | null;
		courseId: string;
		programId: string;
	};
	effectiveCloTargets?: Record<string, number>;
	section?: EtlSectionInfo;
	section_extraction?: EtlSectionExtractionStatus;
	setup?: EtlSetupInfo;
	setup_automation_summary?: SetupAutomationSummary | null;
	setup_clos?: SetupCloDefinition[] | null;
}

export class PythonServerError extends Error {
	public readonly error_type: string;
	public readonly details?: Record<string, unknown>;

	constructor(error: StructuredError) {
		super(error.message ?? error.error_type);
		this.name = "PythonServerError";
		this.error_type = error.error_type;
		this.details = error.details;
	}
}

export class IngestJobFailedError extends Error {
	public readonly error_type: string;
	public readonly details?: Record<string, unknown>;

	constructor(error: StructuredError) {
		super(error.message ?? error.error_type);
		this.name = "IngestJobFailedError";
		this.error_type = error.error_type;
		this.details = error.details;
	}
}

const DEFAULT_POLL_INTERVAL_MS = 1000;
const DEFAULT_MAX_POLLS = 60;

export class IngestClient {
	private readonly baseUrl: string;

	constructor(baseUrl: string) {
		this.baseUrl = baseUrl.replace(/\/+$/, "");
	}

	async upload(file: Blob, filename: string): Promise<string> {
		const form = new FormData();
		form.append("file", file, filename);

		const response = await fetch(`${this.baseUrl}/upload`, {
			method: "POST",
			body: form,
		});

		if (!response.ok) {
			// Try to parse a structured error from the python server
			try {
				const errorBody = (await response.json()) as {
					detail: StructuredError;
				};
				if (errorBody.detail) {
					throw new PythonServerError(errorBody.detail);
				}
			} catch (e) {
				// If parsing fails or it's not the expected shape, throw generic error
				if (e instanceof PythonServerError) throw e;
				throw new Error(`Upload failed with status ${response.status}`);
			}
			// Fallback for non-JSON error responses
			throw new Error(`Upload failed with status ${response.status}`);
		}

		const body = (await response.json()) as { job_id: string };
		return body.job_id;
	}

	/**
	 * Additive zero-typing upload endpoint (`POST /upload/auto`): enqueues an
	 * `etl_auto` job that preserves all Direct/Indirect math while extracting
	 * SETUP header metadata and CLO-to-PLO mappings.
	 */
	async uploadAuto(file: Blob, filename: string): Promise<string> {
		const form = new FormData();
		form.append("file", file, filename);

		const response = await fetch(`${this.baseUrl}/upload/auto`, {
			method: "POST",
			headers: {
				...(env.PYTHON_WEBAPP_SHARED_SECRET
					? { "X-Webapp-Secret": env.PYTHON_WEBAPP_SHARED_SECRET }
					: {}),
			},
			body: form,
		});

		if (!response.ok) {
			try {
				const errorBody = (await response.json()) as {
					detail: StructuredError;
				};
				if (errorBody.detail) {
					throw new PythonServerError(errorBody.detail);
				}
			} catch (e) {
				if (e instanceof PythonServerError) throw e;
				throw new Error(`Auto-upload failed with status ${response.status}`);
			}
			throw new Error(`Auto-upload failed with status ${response.status}`);
		}

		const body = (await response.json()) as { job_id: string };
		return body.job_id;
	}

	/**
	 * Synchronous SETUP sheet inspection (`POST /etl/auto-preview`) — extracts
	 * header metadata, CLO definitions, Bloom's levels, and CLO-to-PLO mappings
	 * without enqueuing a job.
	 */
	async autoPreview(
		file: Blob,
		filename: string,
	): Promise<AutoPreviewResponse> {
		const form = new FormData();
		form.append("file", file, filename);

		const response = await fetch(`${this.baseUrl}/etl/auto-preview`, {
			method: "POST",
			headers: {
				...(env.PYTHON_WEBAPP_SHARED_SECRET
					? { "X-Webapp-Secret": env.PYTHON_WEBAPP_SHARED_SECRET }
					: {}),
			},
			body: form,
		});

		if (!response.ok) {
			try {
				const errorBody = (await response.json()) as {
					detail: StructuredError | string;
				};
				if (typeof errorBody.detail === "string") {
					throw new Error(errorBody.detail);
				}
				if (errorBody.detail) {
					throw new PythonServerError(errorBody.detail);
				}
			} catch (e) {
				if (e instanceof PythonServerError) throw e;
				if (e instanceof Error && e.message) throw e;
				throw new Error(`Auto-preview failed with status ${response.status}`);
			}
			throw new Error(`Auto-preview failed with status ${response.status}`);
		}

		return (await response.json()) as AutoPreviewResponse;
	}

	async getJob(jobId: string): Promise<ETLJob> {
		const response = await fetch(`${this.baseUrl}/jobs/${jobId}`, {
			method: "GET",
		});

		if (response.status === 404) {
			throw new Error(`Job ${jobId} not found`);
		}

		if (!response.ok) {
			throw new Error(`Failed to get job ${jobId}, status: ${response.status}`);
		}

		const body = (await response.json()) as ETLJob;
		return body;
	}

	async waitForCompletion(
		jobId: string,
		opts: { intervalMs?: number; maxPolls?: number } = {},
	): Promise<IngestResult> {
		const intervalMs = opts.intervalMs ?? DEFAULT_POLL_INTERVAL_MS;
		const maxPolls = opts.maxPolls ?? DEFAULT_MAX_POLLS;

		for (let attempt = 0; attempt < maxPolls; attempt += 1) {
			const job = await this.getJob(jobId);

			if (job.status === "completed") {
				return { job_id: job.job_id, status: "completed", result: job.result };
			}

			if (job.status === "failed") {
				const error = job.error ?? { error_type: "UnknownError" };
				throw new IngestJobFailedError(error);
			}

			await Bun.sleep(intervalMs);
		}

		throw new Error(`Timed out polling job ${jobId} after ${maxPolls} polls`);
	}

	async ingest(file: Blob, filename: string): Promise<IngestResult> {
		const jobId = await this.upload(file, filename);
		return this.waitForCompletion(jobId);
	}

	/**
	 * POST JSON to the python-server, mapping its structured FastAPI error
	 * body (`{ detail: StructuredError }`) onto `PythonServerError`.
	 */
	private async postJson<T>(
		payload: unknown,
		path: string,
		label: string,
		timeoutMs?: number,
	): Promise<T> {
		const response = await fetch(`${this.baseUrl}${path}`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				// NOTE: optional caller secret — python-server ignores it when
				// OBELISK_WEBAPP_SHARED_SECRET is unset.
				...(env.PYTHON_WEBAPP_SHARED_SECRET
					? { "X-Webapp-Secret": env.PYTHON_WEBAPP_SHARED_SECRET }
					: {}),
			},
			body: JSON.stringify(payload),
			...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
		});

		if (!response.ok) {
			try {
				const errorBody = (await response.json()) as {
					detail: StructuredError | PydanticIssue[];
				};
				// FastAPI 422s arrive as a pydantic issue array rather than the
				// structured OBELISKError shape — compose a readable message so
				// downstream502s (e.g. the AI drawer toast) aren't blank.
				if (Array.isArray(errorBody.detail)) {
					const issues = errorBody.detail
						.slice(0, 5)
						.map(
							(issue) =>
								`${(issue.loc ?? []).slice(1).join(".")}: ${issue.msg ?? "invalid"}`,
						)
						.join("; ");
					const overflow =
						errorBody.detail.length > 5
							? ` (+${errorBody.detail.length - 5} more)`
							: "";
					throw new PythonServerError({
						error_type: "request_validation_error",
						message: `${label} rejected by python-server: ${issues}${overflow}`,
					});
				}
				if (errorBody.detail) {
					throw new PythonServerError(errorBody.detail);
				}
			} catch (error) {
				if (error instanceof PythonServerError) throw error;
				throw new Error(`${label} failed with status ${response.status}`);
			}
			throw new Error(`${label} failed with status ${response.status}`);
		}

		return (await response.json()) as T;
	}

	/**
	 * Requests Python-Formula 2A/7A/7C rollups from the python-server's
	 * synchronous `/analytics/summary` endpoint. The payload's per-student CLO
	 * records are the raw ETL `StudentCLOAttainment` rows (0–1 fraction scale);
	 * the webapp assembles them from its persisted `etlSnapshotJson``.
	 */
	async analyticsSummary(
		payload: AnalyticsSubmissionsPayload,
	): Promise<AnalyticsSummaryResponse> {
		return this.postJson<AnalyticsSummaryResponse>(
			payload,
			"/analytics/summary",
			"Analytics summary",
		);
	}

	/**
	 * Requests the institution-wide CQI summary **with** an AI recommendation
	 * from `/analytics/institutional-summary`. This triggers an LLM call on
	 * the python-server — per `INTEGRATION.md` the webapp must verify the
	 * requester's role before calling it (vpaa/system_admin gate lives in
	 * `src/v1/ai/controller.ts`).
	 */
	async institutionalSummary(
		payload: AnalyticsSubmissionsPayload,
	): Promise<InstitutionalSummaryResponse> {
		return this.postJson<InstitutionalSummaryResponse>(
			payload,
			"/analytics/institutional-summary",
			"Institutional summary",
		);
	}

	/**
	 * Requests a grounded CQI report narrative from
	 * `/analytics/cqi-narrative`. Payload numbers must already be the display
	 * percentages; the endpoint never recalculates them. Allows up to two LLM
	 * calls (one validation retry), hence the generous timeout.
	 */
	async cqiNarrative(
		payload: CqiNarrativePayload,
	): Promise<CqiNarrativeResponse> {
		return this.postJson<CqiNarrativeResponse>(
			payload,
			"/analytics/cqi-narrative",
			"CQI narrative",
			45_000,
		);
	}

	/**
	 * Stateless F01-to-Excel class-record template (`POST /etl/generate-template`).
	 * No student data is sent; returns the raw `.xlsx` bytes + response headers.
	 */
	async generateTemplate(payload: GenerateTemplatePayload): Promise<{
		body: ArrayBuffer;
		contentType: string;
		contentDisposition: string | null;
	}> {
		const response = await fetch(`${this.baseUrl}/etl/generate-template`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				// NOTE: optional caller secret — python-server ignores it when
				// OBELISK_WEBAPP_SHARED_SECRET is unset.
				...(env.PYTHON_WEBAPP_SHARED_SECRET
					? { "X-Webapp-Secret": env.PYTHON_WEBAPP_SHARED_SECRET }
					: {}),
			},
			body: JSON.stringify(payload),
		});

		if (!response.ok) {
			try {
				const errorBody = (await response.json()) as {
					detail: StructuredError | string;
				};
				if (typeof errorBody.detail === "string") {
					throw new PythonServerError({
						error_type: "request_validation_error",
						message: errorBody.detail,
					});
				}
				if (errorBody.detail) {
					throw new PythonServerError(errorBody.detail);
				}
			} catch (e) {
				if (e instanceof PythonServerError) throw e;
			}
			throw new PythonServerError({
				error_type: "TemplateGenerationFailed",
				message: `Template generation failed with status ${response.status}`,
			});
		}

		return {
			body: await response.arrayBuffer(),
			contentType:
				response.headers.get("Content-Type") ??
				"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
			contentDisposition: response.headers.get("Content-Disposition"),
		};
	}
}

/** Python `GenerateTemplatePayload` (`extra="forbid"`, `max 10 CLOs`, no student PII). */
export interface GenerateTemplatePayload {
	course_code: string;
	course_title: string;
	section: string;
	semester_year: string;
	instructor_name: string;
	program: string;
	clos: GenerateTemplateClo[];
}

export interface GenerateTemplateClo {
	clo_code: string;
	clo_statement: string;
	blooms_level?: string | null;
	mapped_plos: string[];
	target_pct?: number;
}

export const ingestClient = new IngestClient(env.PYTHON_SERVER_URL);
