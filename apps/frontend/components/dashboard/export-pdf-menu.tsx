"use client";

import { useAtom, useAtomValue } from "jotai";
import {
	DownloadIcon,
	FileChartColumnIcon,
	FileTextIcon,
	SparklesIcon,
} from "lucide-react";
import { useState } from "react";

import {
	CQI_FORM_CODES,
	buildCqiFormPdf,
} from "@/components/submissions/cqi-export-button";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { toast, toastError } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api-client";
import { mergeUnassessedPlos } from "@/lib/forms/merge-unassessed-plos";
import { canAccess } from "@/lib/role-access";
import {
	selectedClassSectionAtom,
	selectedClassSectionIdAtom,
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import {
	FORM_STATUS_LABELS,
	type FormSubmissionRecord,
	allSubmissionsDataAtom,
	mySubmissionsDataAtom,
} from "@/lib/store/atoms/forms";
import {
	scopedNarrativeCacheAtom,
	scopedProgramNarrativeKey,
	scopedSectionNarrativeKey,
	toPdfAdvisoryNarrative,
} from "@/lib/store/atoms/scoped-narrative";
import { userAtom } from "@/lib/store/atoms/user";
import { listPlos } from "@/server/actions/plan";
import {
	generateScopedNarrative,
	getCqiInstitutionalReport,
} from "@/server/actions/reports";
import {
	generateCloSummary,
	generatePloSummary,
} from "@/server/actions/rollup";

import {
	dedupeExportRows,
	exportRowScope,
	filterExportsByContext,
	hasExportContext,
} from "./export-pdf-rows";

/**
 * The app action bar's single PDF export entry point.
 *
 * Preparers get one item per submission from `scope=mine`. The VPAA never
 * prepares submissions, so its menu lists the institution-wide CQI records
 * (`scope=all`, filtered to the manual-format codes) plus the institutional
 * report. The full record is refetched on selection because the list read omits
 * `formMeta` and `approvalSteps`.
 */
export function ExportPdfMenu() {
	const user = useAtomValue(userAtom);
	const mySubmissions = useAtomValue(mySubmissionsDataAtom);
	const allSubmissions = useAtomValue(allSubmissionsDataAtom);
	const [busyId, setBusyId] = useState<string | null>(null);
	const [scopedCache, setScopedCache] = useAtom(scopedNarrativeCacheAtom);

	const classSectionId = useAtomValue(selectedClassSectionIdAtom);
	const selectedSection = useAtomValue(selectedClassSectionAtom);
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const isVpaa = user?.role === "vpaa";
	const isFaculty = user?.role === "faculty";
	const effectiveTermId = termId.trim() || selectedSection?.term.id || "";
	const activeAiKey =
		isFaculty || (classSectionId.trim() && !programId.trim())
			? classSectionId.trim()
				? scopedSectionNarrativeKey(classSectionId)
				: ""
			: programId.trim() && effectiveTermId
				? scopedProgramNarrativeKey(programId, effectiveTermId)
				: "";
	const activeAiEntry = activeAiKey ? scopedCache[activeAiKey] : undefined;
	const canGenerateScopedAi = Boolean(activeAiKey) && Boolean(effectiveTermId);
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
			const url = URL.createObjectURL(blob);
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

	async function handleGenerateScopedAi() {
		if (!activeAiKey || !effectiveTermId || busyId) return;
		setBusyId("scoped-ai-insight");
		try {
			const res = await generateScopedNarrative(
				isFaculty || (classSectionId.trim() && !programId.trim())
					? { termId: effectiveTermId, classSectionId: classSectionId.trim() }
					: { termId: effectiveTermId, programId: programId.trim() },
			);
			if (!res.ok) {
				toastError({
					title: "AI insight failed",
					description: res.error,
					scope: "pdf-scoped-ai",
				});
				return;
			}
			setScopedCache((prev) => ({
				...prev,
				[activeAiKey]: {
					result: res.data,
					includeInPdf: res.data.status === "ok",
				},
			}));
			if (res.data.status === "ok") {
				toast.success({
					title: "AI insight ready",
					description: "Included in next Mini-Report PDF export.",
				});
			} else {
				toast.warning({
					title: "AI insight unavailable",
					description: res.data.error ?? res.data.reason ?? res.data.status,
				});
			}
		} finally {
			setBusyId(null);
		}
	}

	function handleToggleIncludeAi(checked: boolean) {
		if (!activeAiKey || !activeAiEntry) return;
		setScopedCache((prev) => ({
			...prev,
			[activeAiKey]: {
				...activeAiEntry,
				includeInPdf: checked,
			},
		}));
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button disabled={busyId !== null} size="lg" variant="outline" />
				}
			>
				{busyId ? <Spinner /> : <DownloadIcon />}
				Export PDF
			</DropdownMenuTrigger>
			{/* NOTE: side="top" — the trigger lives in the bottom action bar, so the menu must open upward. */}
			<DropdownMenuContent align="center" side="top" className="w-72">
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
						closeOnClick={false}
						disabled={busyId !== null || !canGenerateScopedAi}
						onClick={() => void handleGenerateScopedAi()}
					>
						<SparklesIcon />
						<span className="min-w-0 flex-1">
							<span className="block truncate">
								{busyId === "scoped-ai-insight"
									? "Generating AI Insight…"
									: "Generate AI Pedagogy / CQI Insight"}
							</span>
							<span className="text-muted-foreground block truncate text-xs">
								{activeAiEntry?.result.status === "ok"
									? "Ready for PDF inclusion"
									: isFaculty
										? "Active class section scope"
										: "Active program / section scope"}
							</span>
						</span>
					</DropdownMenuItem>
					<DropdownMenuCheckboxItem
						closeOnClick={false}
						checked={Boolean(
							activeAiEntry?.result.status === "ok" &&
							activeAiEntry.includeInPdf,
						)}
						disabled={!activeAiEntry || activeAiEntry.result.status !== "ok"}
						onCheckedChange={(next) => handleToggleIncludeAi(Boolean(next))}
					>
						Include AI insight in PDF
					</DropdownMenuCheckboxItem>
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
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
