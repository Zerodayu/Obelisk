"use client";

import { useAtomValue, useSetAtom } from "jotai";
import { useCallback, useState } from "react";

import { pdfObjectUrl } from "@/components/dashboard/export-pdf-rows";
import { ContextRequired } from "@/components/forms/context-required";
import { FormLayoutEditor } from "@/components/forms/form-layout-editor";
import { GeneratingState } from "@/components/forms/generating";
import { SubmissionStatusCard } from "@/components/forms/submission-status-card";
import { ScopedAiInsightCard } from "@/components/reports/scoped-ai-insight-card";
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
import { useAutoGenerate } from "@/lib/hooks/use-auto-generate";
import {
	selectedClassSectionAtom,
	selectedClassSectionIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import { refreshCloAttainmentsAtom } from "@/lib/store/atoms/attainments";
import {
	scopedNarrativeCacheAtom,
	scopedSectionNarrativeKey,
	toPdfAdvisoryNarrative,
} from "@/lib/store/atoms/scoped-narrative";
import { userAtom } from "@/lib/store/atoms/user";
import { generateCloSummary } from "@/server/actions/rollup";

interface CloSummaryRow {
	cloCode: string;
	examPct: number | null;
	atPct: number | null;
	tlaPct: number | null;
	outputPct: number | null;
	weightedAvgPct: number | null;
	level: string | null;
	status: string;
	cloAttainmentRatePct?: number;
	cloDescription?: string;
	ploCode?: string | null;
}

interface CloSummaryPayload {
	classSectionId: string;
	computationRunId: string;
	formSubmissionId: string | null;
	generatedAt: string;
	course: { code: string; title: string };
	sectionCode: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	facultyName?: string | null;
	summary: {
		averagePct: number | null;
		level: string | null;
		belowCount: number;
		totalCount: number;
		/** CLO Attainment Rate (% of Assessed Students Meeting CLO Target (Default >=70%; equals Enrolled at 100% completeness)). */
		cloAttainmentRatePct?: number | null;
		atRiskStudentsCount?: number | null;
		atRiskFlagsCount?: number | null;
	};
	rows: CloSummaryRow[];
}

export function CloSummaryForm() {
	const [payload, setPayload] = useState<CloSummaryPayload | null>(null);
	// NOTE: target section comes from the workflow picker, not local state.
	const classSectionId = useAtomValue(selectedClassSectionIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const selectedSection = useAtomValue(selectedClassSectionAtom);
	const user = useAtomValue(userAtom);
	const scopedCache = useAtomValue(scopedNarrativeCacheAtom);
	const [loading, setLoading] = useState(false);
	const [dirty, setDirty] = useState(false);
	const [saving, setSaving] = useState(false);
	const refreshClo = useSetAtom(refreshCloAttainmentsAtom);

	const handleGenerate = useCallback(async () => {
		if (!classSectionId.trim()) return;
		setLoading(true);
		try {
			const result = await generateCloSummary({
				classSectionId: classSectionId.trim(),
			});
			if (result.ok) {
				setPayload(result.data.payload as unknown as CloSummaryPayload);
				setDirty(false);
				refreshClo();
				toast.create({ title: "CLO summary generated", type: "success" });
			} else {
				toastError({
					title: "Generate failed",
					description: result.error,
					scope: "clo-summary:generate",
				});
			}
		} finally {
			setLoading(false);
		}
	}, [classSectionId, refreshClo]);

	const auto = useAutoGenerate([classSectionId], handleGenerate);

	const sectionCacheKey = scopedSectionNarrativeKey(classSectionId);
	const advisoryForPdf = toPdfAdvisoryNarrative(scopedCache[sectionCacheKey]);
	const resolvedTermId = termId.trim() || selectedSection?.term.id || "";

	const exportMiniReport = useCallback(async () => {
		if (!payload) return;
		const resolvedFacultyName =
			payload.facultyName ??
			(selectedSection?.id === payload.classSectionId
				? selectedSection.faculty?.name
				: undefined) ??
			selectedSection?.faculty?.name ??
			user?.name ??
			"Faculty";
		// NOTE: open the tab before any await — after one, browsers block it as a popup.
		const tab = window.open("", "_blank");
		if (!tab) {
			toastError({
				title: "Pop-up blocked",
				description: "Allow pop-ups for this site to view the PDF.",
				scope: "clo-mini-report",
			});
			return;
		}
		try {
			const [{ pdf }, { CourseAttainmentMiniReport }] = await Promise.all([
				import("@react-pdf/renderer"),
				import("@/components/pdf/course-attainment-mini-report"),
			]);
			const blob = await pdf(
				<CourseAttainmentMiniReport
					course={payload.course}
					sectionCode={payload.sectionCode}
					program={payload.program}
					term={payload.term}
					facultyName={resolvedFacultyName}
					summary={{
						averagePct: payload.summary.averagePct,
						level: payload.summary.level,
						belowCount: payload.summary.belowCount,
						totalCount: payload.summary.totalCount,
						cloAttainmentRatePct: payload.summary.cloAttainmentRatePct ?? null,
						atRiskStudentsCount: payload.summary.atRiskStudentsCount ?? null,
						atRiskFlagsCount: payload.summary.atRiskFlagsCount ?? null,
					}}
					atRiskCount={payload.summary.atRiskStudentsCount ?? 0}
					rows={payload.rows.map((row) => ({
						cloCode: row.cloCode,
						cloDescription: row.cloDescription ?? row.cloCode,
						mappedPlos: row.ploCode ? [row.ploCode] : [],
						weightedAvgPct: row.weightedAvgPct,
						cloAttainmentRatePct: row.cloAttainmentRatePct ?? null,
						level: row.level,
						status: row.status,
					}))}
					advisoryNarrative={advisoryForPdf}
					generatedAt={payload.generatedAt}
				/>,
			).toBlob();
			const url = pdfObjectUrl(blob, "Course Attainment Mini-Report");
			tab.location.href = url;
			// NOTE: the new tab still needs the URL — revoke later, not immediately.
			setTimeout(() => URL.revokeObjectURL(url), 60_000);
			toast.success({
				title: "PDF opened",
				description: "Course Attainment Mini-Report",
			});
		} catch (e) {
			tab.close();
			toastError({
				title: "PDF export failed",
				description:
					e instanceof Error ? e.message : "Could not build the PDF.",
				scope: "clo-mini-report",
			});
		}
	}, [advisoryForPdf, payload, selectedSection, user]);

	if (!payload) {
		return (
			<Frame>
				<FrameHeader>
					<FrameTitle>Generate CLO Attainment Summary</FrameTitle>
					<FrameDescription>
						Compute per-CLO attainment for a class section using Direct × 70% +
						Indirect × 30%.
					</FrameDescription>
				</FrameHeader>
				<FramePanel>
					{!classSectionId ? (
						<ContextRequired scope="class-section" />
					) : (
						<GeneratingState busy={loading || auto.busy} retry={auto.retry} />
					)}
				</FramePanel>
			</Frame>
		);
	}

	const layout = layoutForCode("clo_attainment_summary");

	const saveManualFields = async () => {
		setSaving(true);
		try {
			const result = await saveWithManualData(
				"clo_attainment_summary",
				payload.formSubmissionId,
				payload,
				async () => ({ ok: true as const, data: undefined }),
			);
			if (!result.ok) {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "clo-summary:save",
				});
				return;
			}
			setDirty(false);
			toast.create({ title: "Summary annotations saved", type: "success" });
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="space-y-4">
			<SubmissionStatusCard submissionId={payload.formSubmissionId} />
			<div className="border-border bg-card flex flex-wrap gap-6 rounded-2xl border p-3 text-sm">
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
						CLO Attainment Rate — % of Assessed Students Meeting CLO Target
						(Default &gt;=70%; equals Enrolled at 100% completeness)
					</p>
					<p className="text-lg font-semibold">
						{payload.summary.cloAttainmentRatePct != null
							? `${payload.summary.cloAttainmentRatePct}%`
							: "—"}
					</p>
				</div>
				<div>
					<p className="text-muted-foreground text-xs">At-Risk Students</p>
					<p className="text-lg font-semibold">
						{payload.summary.atRiskStudentsCount ?? 0}
					</p>
				</div>
			</div>
			<ScopedAiInsightCard
				cacheKey={sectionCacheKey}
				scopeDescription={`Scoped strictly to ${payload.course.code} — Section ${payload.sectionCode} aggregate outcomes (zero student PII).`}
				disabled={!resolvedTermId || !classSectionId.trim()}
				resolveRequest={async () => ({
					termId: resolvedTermId,
					classSectionId: classSectionId.trim(),
				})}
			/>
			{layout ? (
				<FormLayoutEditor
					data={payload}
					editable={Boolean(payload.formSubmissionId)}
					includeReviewStep
					layout={layout}
					onChange={(next) => {
						setPayload(next as CloSummaryPayload);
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
