// @ts-expect-error -- Bun executes this test; the frontend tsconfig excludes Bun test types.
import { describe, expect, it } from "bun:test";

import {
	dedupeExportRows,
	type ExportContext,
	exportRowScope,
	filterExportsByContext,
	pdfDownloadFilename,
} from "@/components/dashboard/export-pdf-rows";
import type { FormSubmissionRecord } from "@/lib/store/atoms/forms";

function row(overrides: Partial<FormSubmissionRecord>): FormSubmissionRecord {
	return {
		id: "sub-1",
		formTypeId: "ft-clo",
		classSectionId: "sec-1",
		programId: "prog-1",
		termId: "term-1",
		submittedByUserId: "user-1",
		status: "draft",
		currentApproverRole: null,
		formData: {},
		createdAt: "2026-01-01T00:00:00.000Z",
		updatedAt: "2026-01-01T00:00:00.000Z",
		...overrides,
	};
}

describe("dedupeExportRows", () => {
	it("collapses parallel drafts of the same form+section to the newest", () => {
		const newest = row({ id: "new", updatedAt: "2026-01-03T00:00:00.000Z" });
		const older = row({ id: "old", updatedAt: "2026-01-01T00:00:00.000Z" });
		const archived = row({
			id: "arch",
			status: "archived",
			updatedAt: "2025-12-01T00:00:00.000Z",
		});
		expect(
			dedupeExportRows([newest, older, archived]).map((r) => r.id),
		).toEqual(["new"]);
	});

	it("keeps distinct sections and program+term records apart", () => {
		const a = row({ id: "a" });
		const b = row({ id: "b", classSectionId: "sec-2" });
		const plo1 = row({
			id: "p1",
			formTypeId: "ft-plo",
			classSectionId: null,
		});
		const plo2 = row({
			id: "p2",
			formTypeId: "ft-plo",
			classSectionId: null,
			termId: "term-2",
		});
		expect(dedupeExportRows([a, b, plo1, plo2]).map((r) => r.id)).toEqual([
			"a",
			"b",
			"p1",
			"p2",
		]);
	});
});

describe("filterExportsByContext", () => {
	const ctx = (overrides: Partial<ExportContext>): ExportContext => ({
		classSectionId: "",
		programId: "",
		termId: "",
		...overrides,
	});

	it("shows nothing until a context is picked", () => {
		expect(filterExportsByContext([row({})], ctx({}))).toEqual([]);
	});

	it("section context keeps only that section's rows plus matching program forms", () => {
		const mine = row({ id: "mine" });
		const otherSection = row({ id: "other", classSectionId: "sec-2" });
		const plo = row({
			id: "plo",
			formTypeId: "ft-plo",
			classSectionId: null,
		});
		const ploOtherTerm = row({
			id: "plo-old",
			formTypeId: "ft-plo",
			classSectionId: null,
			termId: "term-0",
		});
		const picked = ctx({
			classSectionId: "sec-1",
			programId: "prog-1",
			termId: "term-1",
		});
		expect(
			filterExportsByContext(
				[mine, otherSection, plo, ploOtherTerm],
				picked,
			).map((r) => r.id),
		).toEqual(["mine", "plo"]);
	});

	it("program+term context keeps in-scope sections, drops other terms", () => {
		const inTerm = row({ id: "in" });
		const otherTerm = row({ id: "out", termId: "term-2" });
		const picked = ctx({ programId: "prog-1", termId: "term-1" });
		expect(
			filterExportsByContext([inTerm, otherTerm], picked).map((r) => r.id),
		).toEqual(["in"]);
	});

	it("program-only context drops other programs across all terms", () => {
		const mine = row({ id: "mine", termId: "term-9" });
		const other = row({ id: "other", programId: "prog-2" });
		expect(
			filterExportsByContext([mine, other], ctx({ programId: "prog-1" })).map(
				(r) => r.id,
			),
		).toEqual(["mine"]);
	});

	it("program-less rows match on term alone", () => {
		const inst = row({ id: "inst", classSectionId: null, programId: null });
		const picked = ctx({ programId: "prog-1", termId: "term-1" });
		expect(filterExportsByContext([inst], picked).map((r) => r.id)).toEqual([
			"inst",
		]);
	});
});

describe("pdfDownloadFilename", () => {
	it("uses the report title as the download filename", () => {
		expect(pdfDownloadFilename("Faculty Term Report")).toBe(
			"Faculty Term Report.pdf",
		);
		expect(pdfDownloadFilename("Program Attainment Mini-Report.pdf")).toBe(
			"Program Attainment Mini-Report.pdf",
		);
	});

	it("strips path separators and falls back to document", () => {
		expect(pdfDownloadFilename("BSIT · IT 101/Section 1A: Term?")).toBe(
			"BSIT · IT 101 Section 1A Term.pdf",
		);
		expect(pdfDownloadFilename("  ")).toBe("document.pdf");
	});
});

describe("exportRowScope", () => {
	it("labels CLO rows by course, section, and term", () => {
		const record = row({
			classSection: { sectionCode: "Y1", course: { code: "IT 101" } },
			term: { schoolYear: "2025-2026", semester: "1st Semester" },
		});
		expect(exportRowScope(record)).toBe(
			"IT 101 · Section Y1 · 2025-2026 1st Semester",
		);
	});

	it("falls back to program code when unsectioned", () => {
		const record = row({
			classSection: null,
			program: { code: "BSIT", name: "BS Information Technology" },
			term: { schoolYear: "2025-2026", semester: "2nd Semester" },
		});
		expect(exportRowScope(record)).toBe("BSIT · 2025-2026 2nd Semester");
	});
});
