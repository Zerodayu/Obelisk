"use client";

import { useAtomValue } from "jotai";
import { FileChartColumnIcon, FileTextIcon } from "lucide-react";
import { useState } from "react";

import {
	CQI_FORM_CODES,
	buildCqiFormPdf,
} from "@/components/submissions/cqi-export-button";
import {
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { toast, toastError } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api-client";
import { mergeUnassessedPlos } from "@/lib/forms/merge-unassessed-plos";
import { canAccess } from "@/lib/role-access";
import {
	programsAtom,
	selectedClassSectionAtom,
	selectedClassSectionIdAtom,
	selectedProgramIdAtom,
	selectedTermIdAtom,
	termsAtom,
} from "@/lib/store/atoms/academic";
import {
	FORM_STATUS_LABELS,
	type FormSubmissionRecord,
	allSubmissionsDataAtom,
	mySubmissionsDataAtom,
} from "@/lib/store/atoms/forms";
import {
	scopedInstructorNarrativeKey,
	scopedNarrativeCacheAtom,
	scopedProgramNarrativeKey,
	scopedSectionNarrativeKey,
	toPdfAdvisoryNarrative,
} from "@/lib/store/atoms/scoped-narrative";
import { userAtom } from "@/lib/store/atoms/user";
import { listPlos } from "@/server/actions/plan";
import { getCqiInstitutionalReport } from "@/server/actions/reports";
import {
	generateCloSummary,
	generatePloSummary,
	getScopedAnalyticsSummary,
	type ScopedCloSummary,
} from "@/server/actions/rollup";

import {
	dedupeExportRows,
	exportRowScope,
	filterExportsByContext,
	hasExportContext,
	pdfObjectUrl,
} from "./export-pdf-rows";

/**
 * PDF export menu groups, rendered inside the action bar's Actions dropdown submenu.
 *
 * Preparers get one item per submission from `scope=mine`. The VPAA never
 * prepares submissions, so its menu lists the institution-wide CQI records
 * (`scope=all`, filtered to the manual-format codes) plus the institutional
 * report. The full record is refetched on selection because the list read omits
 * `formMeta` and `approvalSteps`.
 */
export function ExportPdfMenuItems() {
	const user = useAtomValue(userAtom);
	const mySubmissions = useAtomValue(mySubmissionsDataAtom);
	const allSubmissions = useAtomValue(allSubmissionsDataAtom);
	const [busyId, setBusyId] = useState<string | null>(null);
	const scopedCache = useAtomValue(scopedNarrativeCacheAtom);

	const classSectionId = useAtomValue(selectedClassSectionIdAtom);
	const selectedSection = useAtomValue(selectedClassSectionAtom);
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const programs = useAtomValue(programsAtom);
	const terms = useAtomValue(termsAtom);
	const isVpaa = user?.role === "vpaa";
	const isFaculty = user?.role === "faculty";
	const effectiveTermId = termId.trim() || selectedSection?.term.id || "";
	// NOTE: term AI cache key — generation itself lives in AiInsightDialog.
	const facultyTermAiKey =
		isFaculty && user?.id && effectiveTermId
			? scopedInstructorNarrativeKey(user.id, effectiveTermId)
			: "";
	// NOTE: faculty term report is pinned to the program on the user record.
	const facultyProgramId =
		user?.programId?.trim() ||
		(isFaculty ? selectedSection?.course.programId || programId.trim() : "");
	const canViewInstitutionalReport = canAccess(
		user?.role,
		"viewCqiInstitutionalReport",
	);

	// NOTE: effective context — a picked section implies its program when the atom lags.
	const exportContext = {
		classSectionId: classSectionId.trim(),
		programId: programId.trim() || selectedSection?.course.programId || "",
		termId: effectiveTermId,
	};
	const contextPicked = hasExportContext(exportContext);
	// NOTE: newest-first, scoped to the selected context, one row per record.
	const rows = dedupeExportRows(
		filterExportsByContext(
			(isVpaa ? allSubmissions : mySubmissions)
				.filter(
					(row) => !isVpaa || CQI_FORM_CODES.has(row.formType?.code ?? ""),
				)
				.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
			exportContext,
		),
	);

	async function openPdf(
		key: string,
		description: string,
		build: () => Promise<Blob>,
	) {
		if (busyId) return;
		// NOTE: open the tab before any await — after one, browsers block it as a popup.
		const tab = window.open("", "_blank");
		if (!tab) {
			toastError({
				title: "Pop-up blocked",
				description: "Allow pop-ups for this site to view the PDF.",
				scope: "pdf-popup",
			});
			return;
		}
		setBusyId(key);
		try {
			const blob = await build();
			const url = pdfObjectUrl(blob, description);
			tab.location.href = url;
			// NOTE: the new tab still needs the URL — revoke later, not immediately.
			setTimeout(() => URL.revokeObjectURL(url), 60_000);
			toast.success({ title: "PDF opened", description });
		} catch (error) {
			tab.close();
			toastError({
				title: "PDF export failed",
				// NOTE: action failures arrive as plain Errors carrying the server text.
				description:
					error instanceof Error
						? error.message
						: "Could not build the PDF. Try again.",
				status: error instanceof ApiError ? error.status : undefined,
				scope: "pdf-export",
			});
		} finally {
			setBusyId(null);
		}
	}

	function exportSubmission(row: FormSubmissionRecord) {
		return openPdf(row.id, row.formType?.name ?? "Form data", async () => {
			const submission = await api.get<FormSubmissionRecord>(
				`/forms/${row.id}`,
			);
			if (isVpaa) return buildCqiFormPdf(submission);
			// NOTE: react-pdf is browser-only and heavy — load it on demand.
			const [{ pdf }, { SubmissionPdf }] = await Promise.all([
				import("@react-pdf/renderer"),
				import("@/components/pdf/submission-pdf"),
			]);
			return pdf(<SubmissionPdf submission={submission} />).toBlob();
		});
	}

	function exportInstitutionalReport() {
		return openPdf(
			"cqi-institutional-report",
			"CQI Institutional Report",
			async () => {
				const result = await getCqiInstitutionalReport();
				if (!result.ok) throw new Error(result.error);
				const [{ pdf }, { CqiInstitutionalPdf }] = await Promise.all([
					import("@react-pdf/renderer"),
					import("@/components/pdf/cqi-institutional-pdf"),
				]);
				return pdf(<CqiInstitutionalPdf report={result.data} />).toBlob();
			},
		);
	}

	function exportCourseMiniReport() {
		return openPdf(
			"course-attainment-mini-report",
			"Course Attainment Mini-Report",
			async () => {
				if (!classSectionId) throw new Error("Select a class section first.");
				const result = await generateCloSummary({ classSectionId });
				if (!result.ok) throw new Error(result.error);
				const payload = result.data.payload as Record<string, unknown>;
				const [{ pdf }, { CourseAttainmentMiniReport }] = await Promise.all([
					import("@react-pdf/renderer"),
					import("@/components/pdf/course-attainment-mini-report"),
				]);
				const course = payload.course as { code: string; title: string };
				const summary = payload.summary as {
					averagePct: number | null;
					level: string | null;
					belowCount: number;
					totalCount: number;
					cloAttainmentRatePct?: number | null;
					atRiskStudentsCount?: number | null;
					atRiskFlagsCount?: number | null;
				};
				const rows =
					(payload.rows as {
						cloCode: string;
						cloDescription?: string;
						ploCode?: string | null;
						weightedAvgPct: number | null;
						cloAttainmentRatePct?: number;
						level: string | null;
						status: string;
					}[]) ?? [];
				const facultyName =
					(payload.facultyName as string | undefined) ??
					(selectedSection?.id === classSectionId
						? selectedSection.faculty?.name
						: undefined) ??
					selectedSection?.faculty?.name ??
					user?.name ??
					"Faculty";
				return pdf(
					<CourseAttainmentMiniReport
						course={course}
						sectionCode={(payload.sectionCode as string) ?? ""}
						program={payload.program as { code: string; name: string }}
						term={payload.term as { schoolYear: string; semester: string }}
						facultyName={facultyName}
						summary={summary}
						atRiskCount={summary.atRiskStudentsCount ?? 0}
						rows={rows.map((r) => ({
							cloCode: r.cloCode,
							cloDescription: r.cloDescription ?? r.cloCode,
							mappedPlos: r.ploCode ? [r.ploCode] : [],
							weightedAvgPct: r.weightedAvgPct,
							cloAttainmentRatePct: r.cloAttainmentRatePct ?? null,
							level: r.level,
							status: r.status,
						}))}
						advisoryNarrative={toPdfAdvisoryNarrative(
							scopedCache[scopedSectionNarrativeKey(classSectionId)],
						)}
						generatedAt={payload.generatedAt as string}
					/>,
				).toBlob();
			},
		);
	}

	function exportProgramMiniReport() {
		return openPdf(
			"program-attainment-mini-report",
			"Program Attainment Mini-Report",
			async () => {
				if (!programId || !termId)
					throw new Error("Select a program and term first.");
				const result = await generatePloSummary({ programId, termId });
				if (!result.ok) throw new Error(result.error);
				const payload = result.data.payload;
				const [{ pdf }, { ProgramAttainmentMiniReport }, plosRes] =
					await Promise.all([
						import("@react-pdf/renderer"),
						import("@/components/pdf/program-attainment-mini-report"),
						listPlos(programId),
					]);
				const assessedPlos = (
					payload.plos as {
						ploCode: string;
						ploDescription: string;
						targetAttainmentPct: number;
						attainedPct: number | null;
						achieved: boolean;
						completenessPct: number;
						rule3Met: boolean;
						studentsBelowTargetCount: number;
						mappedClos?: { cloCode: string; meanAttainmentPct: number }[];
					}[]
				).map((row) => ({
					ploCode: row.ploCode,
					ploDescription: row.ploDescription,
					targetAttainmentPct: row.targetAttainmentPct,
					attainedPct: row.attainedPct,
					achieved: row.achieved,
					completenessPct: row.completenessPct,
					rule3Met: row.rule3Met,
					studentsBelowTargetCount: row.studentsBelowTargetCount,
					mappedClos: Array.isArray(row.mappedClos) ? row.mappedClos : [],
				}));
				const mergedPlos = plosRes.ok
					? mergeUnassessedPlos(assessedPlos, plosRes.data)
					: assessedPlos;
				const chairName =
					user?.role === "program_chair" ? user.name : "Program Chair";
				return pdf(
					<ProgramAttainmentMiniReport
						program={payload.program as { code: string; name: string }}
						term={payload.term as { schoolYear: string; semester: string }}
						programChairName={chairName}
						feed={payload.feed as { sections: number; fed: number }}
						summary={
							payload.summary as {
								averagePct: number | null;
								belowCount: number;
								cloAttainmentRatePct?: number | null;
							}
						}
						plos={mergedPlos}
						advisoryNarrative={toPdfAdvisoryNarrative(
							scopedCache[scopedProgramNarrativeKey(programId, termId)],
						)}
						generatedAt={payload.generatedAt as string}
					/>,
				).toBlob();
			},
		);
	}

	function exportFacultyTermReport() {
		return openPdf("faculty-term-report", "Faculty Term Report", async () => {
			if (!user?.id) throw new Error("Sign in as faculty first.");
			if (!facultyProgramId || !effectiveTermId)
				throw new Error(
					"Select a term first — the report covers your sections in it.",
				);
			// NOTE: exact instructorId filter; the server locks faculty to self.
			const res = await getScopedAnalyticsSummary({
				programId: facultyProgramId,
				termId: effectiveTermId,
				instructorId: user.id,
			});
			if (!res.ok) throw new Error(res.error);
			const [{ pdf }, { FacultyTermReport }] = await Promise.all([
				import("@react-pdf/renderer"),
				import("@/components/pdf/faculty-term-report"),
			]);
			const summary = res.data;
			// NOTE: the exact filter leaves one instructor bucket; fall back to it.
			const instructorEntries = Object.entries(summary.by_instructor ?? {});
			const mine =
				instructorEntries.find(
					([name]) =>
						name.trim().toLowerCase() === user.name.trim().toLowerCase(),
				) ??
				(instructorEntries.length === 1 ? instructorEntries[0] : undefined);
			const self = mine?.[1];
			// NOTE: Python Formula 2A means are 0–1 fractions; ×100 is display only.
			const fractionToPct = (v: number | null | undefined) =>
				v == null || !Number.isFinite(v) ? null : v <= 1 ? v * 100 : v;
			const courseMeanPct = (clos: Record<string, ScopedCloSummary>) => {
				let records = 0;
				let weighted = 0;
				for (const entry of Object.values(clos)) {
					const pctVal = fractionToPct(entry.mean_attainment_pct);
					if (pctVal === null) continue;
					const count = entry.record_count > 0 ? entry.record_count : 1;
					weighted += pctVal * count;
					records += count;
				}
				return records > 0 ? weighted / records : null;
			};
			const courses = Object.entries(summary.by_course ?? {})
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([code, row]) => ({
					courseCode: code,
					courseTitle: row.course_title ?? null,
					sections: row.sections ?? [],
					meanAttainmentPct: courseMeanPct(row.clos ?? {}),
					cloAttainmentRatePct: row.clo_attainment_rate_pct ?? null,
					atRiskStudentsCount: row.at_risk_students_count ?? 0,
				}));
			const clos = Object.entries(self?.clos ?? {})
				.sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
				.map(([code, row]) => {
					const rate = row.clo_attainment_rate_pct ?? null;
					return {
						cloCode: code,
						meanAttainmentPct: fractionToPct(row.mean_attainment_pct),
						cloAttainmentRatePct: rate,
						assessedCount: row.assessed_students_count ?? row.record_count ?? 0,
						// NOTE: rate is server-computed; the label only mirrors it.
						status:
							rate == null ? "NOT AVAILABLE" : rate >= 70 ? "MET" : "NOT MET",
					};
				});
			const programRow = programs.find((p) => p.id === facultyProgramId);
			const termRow = terms.find((t) => t.id === effectiveTermId);
			const sectionTerm =
				selectedSection?.term.id === effectiveTermId
					? selectedSection.term
					: null;
			return pdf(
				<FacultyTermReport
					facultyName={user.name}
					program={
						programRow
							? { code: programRow.code, name: programRow.name }
							: { code: facultyProgramId, name: facultyProgramId }
					}
					term={
						termRow
							? { schoolYear: termRow.schoolYear, semester: termRow.semester }
							: sectionTerm
								? {
										schoolYear: sectionTerm.schoolYear,
										semester: sectionTerm.semester,
									}
								: { schoolYear: summary.period.label, semester: "" }
					}
					summary={{
						cloAttainmentRatePct:
							summary.clo_attainment_rate_pct ??
							self?.clo_attainment_rate_pct ??
							null,
						meanAttainmentPct: fractionToPct(self?.mean_attainment_pct),
						courseCount: self?.course_count ?? courses.length,
						sectionCount:
							self?.section_count ??
							self?.sections?.length ??
							new Set(courses.flatMap((c) => c.sections)).size,
						atRiskStudentsCount:
							self?.at_risk_students_count ??
							courses.reduce((sum, c) => sum + c.atRiskStudentsCount, 0),
					}}
					courses={courses}
					clos={clos}
					advisoryNarrative={toPdfAdvisoryNarrative(
						facultyTermAiKey ? scopedCache[facultyTermAiKey] : undefined,
					)}
					generatedAt={new Date().toISOString()}
				/>,
			).toBlob();
		});
	}

	return (
		<>
			{canViewInstitutionalReport ? (
				<DropdownMenuGroup>
					<DropdownMenuLabel>Reports</DropdownMenuLabel>
					<DropdownMenuItem
						disabled={busyId !== null}
						onClick={() => void exportInstitutionalReport()}
					>
						<FileChartColumnIcon />
						<span className="min-w-0 flex-1">
							<span className="block truncate">CQI Institutional Report</span>
							<span className="text-muted-foreground block truncate text-xs">
								Latest term · all programs
							</span>
						</span>
					</DropdownMenuItem>
				</DropdownMenuGroup>
			) : null}
			<DropdownMenuGroup>
				<DropdownMenuLabel>Mini-Reports</DropdownMenuLabel>
				<DropdownMenuItem
					disabled={busyId !== null || !classSectionId}
					onClick={() => void exportCourseMiniReport()}
				>
					<FileChartColumnIcon />
					Course Attainment Mini-Report (PDF)
				</DropdownMenuItem>
				<DropdownMenuItem
					disabled={busyId !== null || !programId || !termId}
					onClick={() => void exportProgramMiniReport()}
				>
					<FileChartColumnIcon />
					Program Attainment Mini-Report (PDF)
				</DropdownMenuItem>
				{isFaculty ? (
					<DropdownMenuItem
						disabled={busyId !== null || !facultyProgramId || !effectiveTermId}
						onClick={() => void exportFacultyTermReport()}
					>
						<FileChartColumnIcon />
						Faculty Term Report (PDF)
					</DropdownMenuItem>
				) : null}
			</DropdownMenuGroup>
			<DropdownMenuGroup>
				<DropdownMenuLabel>
					{isVpaa ? "CQI form records" : "Export form data"}
				</DropdownMenuLabel>
				{rows.length === 0 ? (
					<DropdownMenuItem disabled>
						{!contextPicked
							? "Select academic context first"
							: isVpaa
								? "No CQI records for this context"
								: "No exports for this context"}
					</DropdownMenuItem>
				) : (
					rows.map((row) => (
						<DropdownMenuItem
							disabled={busyId !== null}
							key={row.id}
							onClick={() => void exportSubmission(row)}
						>
							<FileTextIcon />
							<span className="min-w-0 flex-1">
								<span className="block truncate">
									{row.formType?.name ?? row.formTypeId}
								</span>
								<span className="text-muted-foreground block truncate text-xs">
									{[
										FORM_STATUS_LABELS[row.status],
										exportRowScope(row),
										new Date(row.updatedAt).toLocaleString(),
									]
										.filter(Boolean)
										.join(" · ")}
								</span>
							</span>
						</DropdownMenuItem>
					))
				)}
			</DropdownMenuGroup>
		</>
	);
}
