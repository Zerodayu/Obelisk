"use client";

import { useAtomValue, useSetAtom } from "jotai";
import { useCallback, useState } from "react";

import { pdfObjectUrl } from "@/components/dashboard/export-pdf-rows";
import { ContextRequired } from "@/components/forms/context-required";
import { FormLayoutEditor } from "@/components/forms/form-layout-editor";
import { GeneratingState } from "@/components/forms/generating";
import { SubmissionStatusCard } from "@/components/forms/submission-status-card";
import {
	EMPTY_REPORT_SCOPE,
	ReportScopeFilterBar,
	type ReportScope,
	scopeToParams,
} from "@/components/reports/report-scope-filter-bar";
import { ScopedAiInsightCard } from "@/components/reports/scoped-ai-insight-card";
import { ScopedRollupTables } from "@/components/reports/scoped-rollup-tables";
import {
	Frame,
	FrameDescription,
	FrameHeader,
	FramePanel,
	FrameTitle,
} from "@/components/reui/frame";
import { Button } from "@/components/ui/button";
import { toast, toastError } from "@/components/ui/toast";
import { layoutForCode } from "@/lib/forms/layouts";
import { saveWithManualData } from "@/lib/forms/manual-persistence";
import { mergeUnassessedPlos } from "@/lib/forms/merge-unassessed-plos";
import { useAutoGenerate } from "@/lib/hooks/use-auto-generate";
import {
	programsAtom,
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import { refreshPloAttainmentsAtom } from "@/lib/store/atoms/attainments";
import {
	scopedNarrativeCacheAtom,
	scopedProgramNarrativeKey,
	toPdfAdvisoryNarrative,
} from "@/lib/store/atoms/scoped-narrative";
import { userAtom } from "@/lib/store/atoms/user";
import { listClassSections } from "@/server/actions/academic";
import { listPlos } from "@/server/actions/plan";
import {
	generatePloSummary,
	getScopedAnalyticsSummary,
	type ScopedAnalyticsSummary,
} from "@/server/actions/rollup";

interface PloSummaryRow {
	ploCode: string;
	ploDescription: string;
	targetPct: number;
	attainedPct: number | null;
	achieved: boolean;
	targetAttainmentPct?: number;
	studentsBelowTargetCount?: number;
	studentsBelow?: number;
	completenessPct?: number;
	completeness?: number;
	rule3Met: boolean;
	mappedClos?: {
		cloCode: string;
		meanAttainmentPct: number;
		rule1Met?: boolean;
	}[];
}

interface PloSummaryPayload {
	programId: string;
	termId: string;
	computationRunId: string;
	formSubmissionId: string | null;
	generatedAt: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	feed: { sections: number; fed: number };
	summary: {
		averagePct: number | null;
		belowCount: number;
		/** CLO Attainment Rate (% of Assessed Students Meeting CLO Target (Default >=70%; equals Enrolled at 100% completeness)). */
		cloAttainmentRatePct?: number | null;
	};
	plos: PloSummaryRow[];
}

export function PloSummaryForm() {
	const [payload, setPayload] = useState<PloSummaryPayload | null>(null);
	const [analyticsSummary, setAnalyticsSummary] =
		useState<ScopedAnalyticsSummary | null>(null);
	const [scopedRateLimited, setScopedRateLimited] = useState(false);
	const [courseOptions, setCourseOptions] = useState<
		{ code: string; title: string }[]
	>([]);
	const [instructorOptions, setInstructorOptions] = useState<string[]>([]);
	// NOTE: academic context comes from the workflow picker, not local state.
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const programs = useAtomValue(programsAtom);
	const user = useAtomValue(userAtom);
	const scopedCache = useAtomValue(scopedNarrativeCacheAtom);
	const setScopedCache = useSetAtom(scopedNarrativeCacheAtom);
	const [loading, setLoading] = useState(false);
	const [dirty, setDirty] = useState(false);
	const [saving, setSaving] = useState(false);
	const [scope, setScope] = useState<ReportScope>(EMPTY_REPORT_SCOPE);
	const refreshPlo = useSetAtom(refreshPloAttainmentsAtom);

	const handleGenerate = useCallback(async () => {
		if (!programId.trim() || !termId.trim()) return;
		setLoading(true);
		try {
			const scopeParams = scopeToParams(scope);

			// Secondary scoped rollups must never fail or overwrite the primary PLO summary.
			const fetchScoped = async () => {
				try {
					const scopedRes = await getScopedAnalyticsSummary({
						programId: programId.trim(),
						termId: termId.trim(),
						...scopeParams,
					});
					if (scopedRes.ok) {
						setScopedRateLimited(false);
						setAnalyticsSummary(scopedRes.data);
						// Keep full datalist options when unfiltered so narrowing doesn't erase choices.
						if (
							!scopeParams.program_code &&
							!scopeParams.course_code &&
							!scopeParams.instructor_name
						) {
							setCourseOptions(
								Object.entries(scopedRes.data.by_course ?? {})
									.map(([code, entry]) => ({
										code,
										title: entry.course_title ?? code,
									}))
									.sort((a, b) => a.code.localeCompare(b.code)),
							);
							setInstructorOptions(
								Object.keys(scopedRes.data.by_instructor ?? {}).sort((a, b) =>
									a.localeCompare(b),
								),
							);
						}
					} else if (scopedRes.rateLimited) {
						setScopedRateLimited(true);
					} else {
						setScopedRateLimited(false);
					}
				} catch (err) {
					const msg = err instanceof Error ? err.message : "";
					if (/\b429\b|rate.?limit/i.test(msg)) {
						setScopedRateLimited(true);
					}
				}
			};

			const [result] = await Promise.all([
				generatePloSummary({
					programId: programId.trim(),
					termId: termId.trim(),
					...scopeParams,
				}),
				fetchScoped(),
			]);
			if (result.ok) {
				setPayload(result.data.payload as unknown as PloSummaryPayload);
				setDirty(false);
				refreshPlo();
				toast.create({ title: "PLO summary generated", type: "success" });
			} else {
				toastError({
					title: "Generate failed",
					description: result.error,
					scope: "plo-summary:generate",
				});
			}
		} finally {
			setLoading(false);
		}
	}, [programId, termId, refreshPlo, scope]);

	const auto = useAutoGenerate([programId, termId], handleGenerate);

	if (!payload) {
		return (
			<Frame>
				<FrameHeader>
					<FrameTitle>Generate PLO Attainment Summary</FrameTitle>
					<FrameDescription>
						Aggregate CLO attainments into per-PLO scores across all sections in
						a program + term.
					</FrameDescription>
				</FrameHeader>
				<FramePanel>
					{!programId || !termId ? (
						<ContextRequired scope="program-term" />
					) : (
						<GeneratingState busy={loading || auto.busy} retry={auto.retry} />
					)}
				</FramePanel>
			</Frame>
		);
	}

	const layout = layoutForCode("plo_attainment_summary");
	const programCacheKey = scopedProgramNarrativeKey(
		programId,
		termId,
		scope.subject,
		scope.instructor,
	);
	const advisoryForPdf = toPdfAdvisoryNarrative(scopedCache[programCacheKey]);

	const resolveProgramInsightRequest = async () => {
		if (!programId.trim() || !termId.trim()) return null;
		let courseId: string | undefined;
		let instructorId: string | undefined;
		if (scope.subject.trim() || scope.instructor.trim()) {
			const secRes = await listClassSections(programId.trim(), termId.trim());
			if (secRes.ok) {
				if (scope.subject.trim()) {
					const targetCode = scope.subject.trim().toLowerCase();
					const matchCourse = secRes.data.find(
						(s) => s.course.code.trim().toLowerCase() === targetCode,
					);
					if (matchCourse) courseId = matchCourse.course.id;
				}
				if (scope.instructor.trim()) {
					const targetInst = scope.instructor.trim().toLowerCase();
					const matchInst = secRes.data.find(
						(s) => s.faculty?.name.trim().toLowerCase() === targetInst,
					);
					if (matchInst?.faculty) instructorId = matchInst.faculty.id;
				}
			}
		}
		return {
			termId: termId.trim(),
			programId: programId.trim(),
			...(courseId ? { courseId } : {}),
			...(instructorId ? { instructorId } : {}),
		};
	};

	const saveManualFields = async () => {
		setSaving(true);
		try {
			const result = await saveWithManualData(
				"plo_attainment_summary",
				payload.formSubmissionId,
				payload,
				async () => ({ ok: true as const, data: undefined }),
			);
			if (!result.ok) {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "plo-summary:save",
				});
				return;
			}
			setDirty(false);
			toast.create({ title: "Summary annotations saved", type: "success" });
		} finally {
			setSaving(false);
		}
	};

	const exportMiniReport = async () => {
		// NOTE: re-exporting turns the AI toggle on whenever a ready narrative exists.
		const cachedEntry = scopedCache[programCacheKey];
		const hasReadyNarrative =
			cachedEntry?.result.status === "ok" && cachedEntry.result.narrative;
		const advisoryForExport = hasReadyNarrative
			? toPdfAdvisoryNarrative({ ...cachedEntry, includeInPdf: true })
			: advisoryForPdf;
		if (hasReadyNarrative && !cachedEntry.includeInPdf) {
			setScopedCache((prev) =>
				prev[programCacheKey]
					? {
							...prev,
							[programCacheKey]: {
								...prev[programCacheKey],
								includeInPdf: true,
							},
						}
					: prev,
			);
		}
		// NOTE: open the tab before any await — after one, browsers block it as a popup.
		const tab = window.open("", "_blank");
		if (!tab) {
			toastError({
				title: "Pop-up blocked",
				description: "Allow pop-ups for this site to view the PDF.",
				scope: "plo-mini-report",
			});
			return;
		}
		try {
			const [{ pdf }, { ProgramAttainmentMiniReport }, plosRes] =
				await Promise.all([
					import("@react-pdf/renderer"),
					import("@/components/pdf/program-attainment-mini-report"),
					listPlos(payload.programId || programId),
				]);
			const assessedRows = payload.plos.map((row) => ({
				ploCode: row.ploCode,
				ploDescription: row.ploDescription,
				targetAttainmentPct: row.targetAttainmentPct ?? row.targetPct ?? 70,
				attainedPct: row.attainedPct,
				achieved: row.achieved,
				completenessPct: row.completenessPct ?? row.completeness ?? 0,
				rule3Met: row.rule3Met,
				studentsBelowTargetCount:
					row.studentsBelowTargetCount ?? row.studentsBelow ?? 0,
				mappedClos: (Array.isArray(row.mappedClos) ? row.mappedClos : []).map(
					(c) => ({
						cloCode: c.cloCode,
						meanAttainmentPct: c.meanAttainmentPct ?? 0,
					}),
				),
			}));
			const mergedPlos = plosRes.ok
				? mergeUnassessedPlos(assessedRows, plosRes.data)
				: assessedRows;
			const chairName =
				user?.role === "program_chair" ? user.name : "Program Chair";
			const blob = await pdf(
				<ProgramAttainmentMiniReport
					program={payload.program}
					term={payload.term}
					programChairName={chairName}
					feed={payload.feed}
					summary={{
						averagePct: payload.summary.averagePct,
						belowCount: payload.summary.belowCount,
						cloAttainmentRatePct: payload.summary.cloAttainmentRatePct ?? null,
					}}
					plos={mergedPlos}
					advisoryNarrative={advisoryForExport}
					generatedAt={payload.generatedAt}
				/>,
			).toBlob();
			const url = pdfObjectUrl(
				blob,
				`${payload.program.code} Program Attainment Mini-Report`,
			);
			tab.location.href = url;
			// NOTE: the new tab still needs the URL — revoke later, not immediately.
			setTimeout(() => URL.revokeObjectURL(url), 60_000);
			toast.create({ title: "Mini-report PDF opened", type: "success" });
		} catch (e) {
			tab.close();
			toastError({
				title: "PDF export failed",
				description:
					e instanceof Error ? e.message : "Could not build the PDF.",
				scope: "plo-mini-report",
			});
		}
	};

	return (
		<div className="space-y-4">
			<SubmissionStatusCard submissionId={payload.formSubmissionId} />

			<ReportScopeFilterBar
				scope={scope}
				onChange={setScope}
				onApply={auto.retry}
				programs={programs.map((p) => ({ code: p.code, name: p.name }))}
				courses={courseOptions}
				instructors={instructorOptions}
			/>

			<div className="border-border bg-card flex flex-wrap gap-3 rounded-2xl border p-3 text-sm">
				<div>
					<p className="text-muted-foreground text-xs">
						Mean Composite Attainment (%)
					</p>
					<p className="text-lg font-semibold">
						{payload.summary.averagePct != null
							? `${payload.summary.averagePct}%`
							: "—"}
					</p>
				</div>
				<div>
					<p className="text-muted-foreground text-xs">
						CLO Attainment Rate (% of Assessed Students Meeting CLO Target
						(Default &gt;=70%; equals Enrolled at 100% completeness))
					</p>
					<p className="text-lg font-semibold">
						{payload.summary.cloAttainmentRatePct != null
							? `${payload.summary.cloAttainmentRatePct}%`
							: "—"}
					</p>
				</div>
			</div>

			<ScopedRollupTables
				summary={analyticsSummary}
				loading={loading}
				rateLimited={scopedRateLimited}
			/>

			<ScopedAiInsightCard
				cacheKey={programCacheKey}
				scopeDescription={`Scoped to ${payload.program.code}${scope.subject.trim() ? ` · ${scope.subject.trim()}` : ""}${scope.instructor.trim() ? " · Instructor filter applied" : ""} aggregate outcomes (zero student PII).`}
				disabled={!programId.trim() || !termId.trim()}
				resolveRequest={resolveProgramInsightRequest}
			/>

			{layout ? (
				<FormLayoutEditor
					data={payload}
					editable={Boolean(payload.formSubmissionId)}
					includeReviewStep
					layout={layout}
					onChange={(next) => {
						setPayload(next as PloSummaryPayload);
						setDirty(true);
					}}
					reviewStepContent={
						<SubmissionStatusCard
							mode="full"
							submissionId={payload.formSubmissionId}
						/>
					}
					wizardFooter={
						<div className="flex flex-wrap items-center gap-2">
							<Button variant="outline" onClick={() => void exportMiniReport()}>
								Export Mini-Report PDF
							</Button>
							<Button
								variant="outline"
								onClick={auto.retry}
								disabled={loading || auto.busy || saving}
							>
								Re-generate
							</Button>
							<Button
								onClick={saveManualFields}
								disabled={!dirty || !payload.formSubmissionId || saving}
							>
								Save annotations
							</Button>
						</div>
					}
				/>
			) : null}
		</div>
	);
}
