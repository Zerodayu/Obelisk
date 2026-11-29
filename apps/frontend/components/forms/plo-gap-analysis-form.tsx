"use client";

import { useAtomValue } from "jotai";
import { useCallback, useState } from "react";

import { ContextRequired } from "@/components/forms/context-required";
import { FormLayoutEditor } from "@/components/forms/form-layout-editor";
import { GeneratingState } from "@/components/forms/generating";
import { SubmissionStatusCard } from "@/components/forms/submission-status-card";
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
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import {
	generatePloGapAnalysis,
	savePloGapAnalysis,
} from "@/server/actions/cqi";

/** `PloCohortSummary.cohorts` entry (backend `src/v1/cqi/compute.ts`). */
interface CohortAttainment {
	cohortYearLevel: number | null;
	attainmentPct: number;
}

/** `PloCohortSummary` (backend `src/v1/cqi/compute.ts`). */
interface PloSummary {
	ploId: string;
	ploCode: string;
	ploDescription: string;
	cohorts: CohortAttainment[];
	programAvgPct: number | null;
	/** `PloStatus` enum — `all_met` | `partial` | `not_met`. */
	status: string;
	notMetCohorts: number;
}

/** `GapRowDto` (backend `src/v1/cqi/model.ts`) — root-cause fields are nullable until filled in. */
interface GapRow {
	id: string;
	ploCode: string;
	ploDescription: string;
	/** `0` (and `null` on older payloads) = cohort year level unknown. */
	cohortYearLevel: number | null;
	attainmentPct: number;
	rootCauseCategory: string | null;
	rootCauseAnalysis: string | null;
	namedOwner: string | null;
	cqiActionPlanEntryId: string | null;
}

interface PloGapPayload {
	programId: string;
	termId: string;
	formSubmissionId: string | null;
	generatedAt: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	plos: PloSummary[];
	gapRows: GapRow[];
	programChairSummary: string | null;
}

export function PloGapAnalysisForm() {
	const [payload, setPayload] = useState<PloGapPayload | null>(null);
	// NOTE: academic context comes from the dashboard picker, not local state.
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);

	const handleGenerate = useCallback(async () => {
		if (!programId.trim() || !termId.trim()) return;
		setLoading(true);
		try {
			const result = await generatePloGapAnalysis({
				programId: programId.trim(),
				termId: termId.trim(),
			});
			if (result.ok) {
				const p = result.data.payload as unknown as PloGapPayload;
				setPayload(p);
				toast.create({ title: "Gap analysis generated", type: "success" });
			} else {
				toastError({
					title: "Generate failed",
					description: result.error,
					scope: "gap:generate",
				});
			}
		} finally {
			setLoading(false);
		}
	}, [programId, termId]);

	const auto = useAutoGenerate([programId, termId], handleGenerate);

	const handleSave = useCallback(async () => {
		if (!payload?.formSubmissionId) return;
		const submissionId = payload.formSubmissionId;
		setSaving(true);
		try {
			const result = await saveWithManualData(
				"plo_gap_analysis",
				submissionId,
				payload,
				() =>
					savePloGapAnalysis(submissionId, {
						gapRows: (payload.gapRows ?? []).map((r) => ({
							id: r.id,
							// NOTE: omit null categories because the backend rejects empty enum values.
							...(r.rootCauseCategory
								? { rootCauseCategory: r.rootCauseCategory }
								: {}),
							rootCauseAnalysis: r.rootCauseAnalysis ?? undefined,
							namedOwner: r.namedOwner ?? undefined,
						})),
						programChairSummary: payload.programChairSummary ?? undefined,
					}),
			);
			if (result.ok) {
				toast.create({ title: "Gap analysis saved", type: "success" });
			} else {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "gap:save",
				});
			}
		} finally {
			setSaving(false);
		}
	}, [payload]);

	if (!payload) {
		return (
			<Frame>
				<FrameHeader>
					<FrameTitle>Generate PLO Gap Analysis</FrameTitle>
					<FrameDescription>
						Identify NOT-MET PLO-cohort combinations and assign root-cause
						categories.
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

	const layout = layoutForCode("plo_gap_analysis");

	return (
		<div className="space-y-4">
			<SubmissionStatusCard submissionId={payload.formSubmissionId} />
			{layout ? (
				<FormLayoutEditor
					data={payload}
					editable
					layout={layout}
					onChange={(next) => setPayload(next as PloGapPayload)}
				/>
			) : null}

			<div className="flex justify-end gap-2">
				<Button
					variant="outline"
					onClick={auto.retry}
					disabled={loading || auto.busy}
				>
					Re-generate
				</Button>
				{(payload.gapRows?.length ?? 0) > 0 && (
					<Button onClick={handleSave} disabled={saving}>
						{saving ? "Saving..." : "Save"}
					</Button>
				)}
			</div>
		</div>
	);
}
