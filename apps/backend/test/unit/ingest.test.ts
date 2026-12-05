import { describe, expect, it } from "bun:test";

import { normalizeName, parseStudentName } from "@lib/ingest/name-utils";

describe("parseStudentName", () => {
	it("parses comma-separated `Last, First` names", () => {
		expect(parseStudentName("Dela Cruz, Juan")).toEqual({
			lastName: "Dela Cruz",
			firstName: "Juan",
		});
	});

	it("parses `First Last` names", () => {
		expect(parseStudentName("Juan Dela Cruz")).toEqual({
			lastName: "Cruz",
			firstName: "Juan Dela",
		});
	});

	it("trims surrounding whitespace in comma form", () => {
		expect(parseStudentName("  Reyes,  Maria  ")).toEqual({
			lastName: "Reyes",
			firstName: "Maria",
		});
	});

	it("returns an empty firstName when only a lastName is provided", () => {
		expect(parseStudentName("Reyes,")).toEqual({
			lastName: "Reyes",
			firstName: "",
		});
	});

	it("handles a single-name record with an empty firstName", () => {
		expect(parseStudentName("Reyes")).toEqual({
			lastName: "Reyes",
			firstName: "",
		});
	});
});

describe("normalizeName", () => {
	it("lowercases and strips punctuation for loose matching", () => {
		expect(normalizeName("Dela Cruz, Juan")).toBe("delacruzjuan");
		expect(normalizeName("O'Neil, Mary-Anne")).toBe("oneilmaryanne");
	});

	it("removes whitespace entirely", () => {
		expect(normalizeName("  Juan   Dela  Cruz ")).toBe("juandelacruz");
	});

	it("matches identical normalized names regardless of case", () => {
		expect(normalizeName("Juan Dela Cruz")).toBe(
			normalizeName("JUAN DELA CRUZ"),
		);
	});
});

import { afterEach } from "bun:test";

import { IngestClient } from "@lib/ingest/ingest-client";
import {
	buildCloTargetMap,
	computePreviewCloAttainmentRatePct,
	normalizeEffectiveCloPloMapping,
	summarizePreviewAtRisk,
} from "@lib/ingest/preview-metrics";

describe("IngestClient SETUP automation methods", () => {
	const originalFetch = globalThis.fetch;

	afterEach(() => {
		globalThis.fetch = originalFetch;
	});

	it("uploadAuto posts multipart file to POST /upload/auto and returns job_id", async () => {
		let capturedUrl = "";
		let capturedMethod = "";
		globalThis.fetch = (async (
			input: RequestInfo | URL,
			init?: RequestInit,
		) => {
			capturedUrl = String(input);
			capturedMethod = init?.method ?? "";
			return new Response(
				JSON.stringify({ job_id: "auto-job-42", status: "queued" }),
				{ status: 202, headers: { "Content-Type": "application/json" } },
			);
		}) as typeof fetch;

		const client = new IngestClient("http://localhost:8000");
		const jobId = await client.uploadAuto(new Blob(["dummy"]), "mixed.xlsx");

		expect(capturedUrl).toBe("http://localhost:8000/upload/auto");
		expect(capturedMethod).toBe("POST");
		expect(jobId).toBe("auto-job-42");
	});

	it("autoPreview posts multipart file to POST /etl/auto-preview and parses SETUP payload", async () => {
		let capturedUrl = "";
		const mockPayload = {
			status: "ok",
			received_records: 150,
			header: { course_code: "IT 101" },
			section: { code: "1A", program: "BSIT", raw: "BSIT - 1A" },
			section_extraction: "ok",
			setup: {
				course_code: "IT 101",
				course_title: "Introduction to Computing",
				term: "1st Sem, AY 2026-2027",
				faculty_name: "Prof. Juan Dela Cruz",
				program: "BSIT",
			},
			setup_clos: [
				{
					clo_code: "CLO1",
					clo_statement: "Design data structures",
					blooms_level: "Apply",
					mapped_plos: ["PLO2"],
					target_pct: 70,
				},
			],
			clo_plo_mapping: [
				{
					clo_code: "CLO1",
					plo_code: "PLO2",
					correlation_strength: 1.0,
					blooms_level: "Apply",
					clo_statement: "Design data structures",
					target_pct: 70,
				},
			],
			setup_automation_summary: {
				detected_course_code: "IT 101",
				detected_section: "BSIT - 1A",
				detected_program: "BSIT",
				clo_count: 1,
				auto_mapped_plo_pairs_count: 1,
			},
			attainments: [],
		};

		globalThis.fetch = (async (input: RequestInfo | URL) => {
			capturedUrl = String(input);
			return new Response(JSON.stringify(mockPayload), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			});
		}) as typeof fetch;

		const client = new IngestClient("http://localhost:8000");
		const res = await client.autoPreview(new Blob(["dummy"]), "mixed.xlsx");

		expect(capturedUrl).toBe("http://localhost:8000/etl/auto-preview");
		expect(res.setup_automation_summary?.clo_count).toBe(1);
		expect(res.clo_plo_mapping[0]?.plo_code).toBe("PLO2");
	});
});

describe("computePreviewCloAttainmentRatePct", () => {
	it("returns 0 when attainments list is empty", () => {
		expect(computePreviewCloAttainmentRatePct([])).toBe(0);
	});

	it("averages per-CLO student pass rates across CLOs", () => {
		const rate = computePreviewCloAttainmentRatePct([
			// CLO1: 2 of 2 pass (100%)
			{ clo_code: "CLO1", met_threshold: true },
			{ clo_code: "CLO1", met_threshold: true },
			// CLO2: 1 of 2 pass (50%)
			{ clo_code: "CLO2", met_threshold: true },
			{ clo_code: "CLO2", met_threshold: false },
		]);
		expect(rate).toBe(75);
	});

	it("evaluates composite score against CLO F01 targetAttainmentPct (defaulting to 70)", () => {
		const targets = buildCloTargetMap(
			[{ clo_code: "CLO1", target_pct: 85 }],
			[
				{ code: "CLO1", targetAttainmentPct: 70 },
				{ code: "CLO2", targetAttainmentPct: null },
			],
		);
		expect(targets).toEqual({ CLO1: 85, CLO2: 70 });

		const rate = computePreviewCloAttainmentRatePct(
			[
				// CLO1 target is 85: only 90 passes, 80 fails -> 50%
				{
					clo_code: "CLO1",
					composite_clo_attainment_pct: 80,
					met_threshold: true,
				},
				{
					clo_code: "CLO1",
					composite_clo_attainment_pct: 90,
					met_threshold: true,
				},
				// CLO2 defaults to 70: both pass -> 100%
				{
					clo_code: "CLO2",
					composite_clo_attainment_pct: 72,
					met_threshold: true,
				},
				{
					clo_code: "CLO2",
					composite_clo_attainment_pct: 75,
					met_threshold: true,
				},
			],
			targets,
		);
		expect(rate).toBe(75);
	});
});

describe("normalizeEffectiveCloPloMapping", () => {
	it("deduplicates entries and fills mapped_plos from setup_clos", () => {
		const normalized = normalizeEffectiveCloPloMapping(
			[
				{
					clo_code: "CLO6",
					clo_statement: "Analyze advanced datasets",
					blooms_level: "Analyze",
					mapped_plos: ["PLO3", "PLO4"],
					target_pct: 75,
				},
			],
			[
				{
					clo_code: "CLO6",
					plo_code: "PLO3",
					correlation_strength: 0.8,
				},
			],
		);
		expect(normalized).toEqual([
			{
				clo_code: "CLO6",
				plo_code: "PLO3",
				correlation_strength: 0.8,
				blooms_level: "Analyze",
				clo_statement: "Analyze advanced datasets",
				target_pct: 75,
			},
			{
				clo_code: "CLO6",
				plo_code: "PLO4",
				correlation_strength: 1,
				blooms_level: "Analyze",
				clo_statement: "Analyze advanced datasets",
				target_pct: 75,
			},
		]);
	});
});

describe("summarizePreviewAtRisk", () => {
	it("distinguishes distinct at-risk students from total flagged CLO rows", () => {
		const summary = summarizePreviewAtRisk([
			{ student_id: "2024-001", student_name: "Alice", met_threshold: false },
			{ student_id: "2024-001", student_name: "Alice", met_threshold: false },
			{ student_id: "2024-002", student_name: "Bob", met_threshold: false },
			{ student_id: "2024-003", student_name: "Cara", met_threshold: true },
		]);
		expect(summary).toEqual({
			atRiskStudentsCount: 2,
			atRiskFlagsCount: 3,
		});
	});
});
