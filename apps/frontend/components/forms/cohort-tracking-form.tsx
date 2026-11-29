"use client";

import { useAtomValue, useSetAtom } from "jotai";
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
	refreshCohortStudentsAtom,
	refreshCohortTrendsAtom,
} from "@/lib/store/atoms/attainments";
import {
	generateCohortTracking,
	saveCohortAnnotations,
} from "@/server/actions/rollup";

// NOTE: types mirror `apps/backend/src/v1/rollup/compute.ts` + `model.ts` —
// one CLO/PLO column per code, one row per year-level cohort, one term at a time.
interface CohortCloRow {
	cloCode: string;
	cloDescription: string;
	attainmentPct: number;
	status: "MET" | "NOT MET";
}

interface CohortPloRow {
	ploCode: string;
	ploDescription: string;
	attainmentPct: number;
	achieved: boolean;
}

interface CohortTerm {
	termId: string;
	schoolYear: string;
	semester: string;
	rows: CohortCloRow[];
	plos: CohortPloRow[];
	averagePct: number | null;
}

interface CohortLine {
	yearLevel: number | null;
	terms: CohortTerm[];
	trend: "UP" | "DOWN" | "FLAT";
	cqiTriggered: boolean;
}

interface CohortAnnotation {
	yearLevel: number | null;
	termId: string;
	cloCode: string;
	cqiFlag?: boolean;
	followUp: string;
}

interface CohortPayload {
	programId: string;
	formSubmissionId: string | null;
	generatedAt: string;
	program: { code: string; name: string };
	lines: CohortLine[];
	annotations: CohortAnnotation[];
	// NOTE: program-level rollup kept on the payload for dashboards — the table
	// reads the per-cohort `terms[].plos` instead.
	plos: {
		termId: string;
		ploCode: string;
		ploDescription: string;
		attainmentPct: number;
		achieved: boolean;
	}[];
}

export function CohortTrackingForm() {
	const [payload, setPayload] = useState<CohortPayload | null>(null);
	const [annotations, setAnnotations] = useState<CohortAnnotation[]>([]);
	// NOTE: academic context comes from the dashboard picker, not local state.
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const refreshCohort = useSetAtom(refreshCohortTrendsAtom);
	const refreshStudents = useSetAtom(refreshCohortStudentsAtom);
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);

	const handleGenerate = useCallback(async () => {
		if (!programId.trim()) return;
		setLoading(true);
		try {
			const result = await generateCohortTracking({
				programId: programId.trim(),
				termId: termId.trim() || undefined,
			});
			if (result.ok) {
				const p = result.data.payload as unknown as CohortPayload;
				setPayload(p);
				setAnnotations(p.annotations || []);
				refreshCohort();
				refreshStudents();
				toast.create({ title: "Cohort tracking generated", type: "success" });
			} else {
				toastError({
					title: "Generate failed",
					description: result.error,
					scope: "cohort:generate",
				});
			}
		} finally {
			setLoading(false);
		}
	}, [programId, termId, refreshCohort]);

	// NOTE: term is optional here — the "*"" sentinel keeps the key complete
	// when no term is picked, so an empty term still auto-generates.
	const auto = useAutoGenerate([programId, termId || "*"], handleGenerate);

	const handleSaveAnnotations = useCallback(async () => {
		if (!payload?.formSubmissionId) return;
		const submissionId = payload.formSubmissionId;
		setSaving(true);
		try {
			const result = await saveWithManualData(
				"cohort_tracking",
				submissionId,
				{ ...payload, annotations },
				() => saveCohortAnnotations(submissionId, annotations),
			);
			if (result.ok) {
				toast.create({ title: "Annotations saved", type: "success" });
			} else {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "cohort:save",
				});
			}
		} finally {
			setSaving(false);
		}
	}, [payload, annotations]);

	if (!payload) {
		return (
			<Frame>
				<FrameHeader>
					<FrameTitle>Generate Cohort Tracking Sheet</FrameTitle>
					<FrameDescription>
						Track longitudinal CLO/PLO attainment across year-level cohorts and
						terms.
					</FrameDescription>
				</FrameHeader>
				<FramePanel>
					{/* NOTE: term is optional for cohort tracking — program gates the form. */}
					{!programId ? (
						<ContextRequired scope="program" />
					) : (
						<GeneratingState busy={loading || auto.busy} retry={auto.retry} />
					)}
				</FramePanel>
			</Frame>
		);
	}

	const layout = layoutForCode("cohort_tracking");
	const hasRows = payload.lines.some((line) => line.terms.length > 0);

	return (
		<div className="space-y-4">
			<SubmissionStatusCard submissionId={payload.formSubmissionId} />
			{hasRows || annotations.length > 0 ? (
				layout ? (
					<FormLayoutEditor
						data={{ ...payload, annotations }}
						editable
						layout={layout}
						onChange={(next) => {
							const updated = next as CohortPayload;
							setPayload(updated);
							// NOTE: annotation saves use the dedicated endpoint payload.
							setAnnotations(updated.annotations ?? []);
						}}
					/>
				) : null
			) : (
				<Frame>
					<FrameHeader>
						<FrameTitle>{payload.program.name}</FrameTitle>
						<FrameDescription>
							Cohort tracking · Generated{" "}
							{new Date(payload.generatedAt).toLocaleString()}
						</FrameDescription>
					</FrameHeader>
					<FramePanel>
						<p className="text-muted-foreground text-sm">
							No cohort data for this program yet — ingest a class record first.
						</p>
					</FramePanel>
				</Frame>
			)}

			<div className="flex justify-end gap-2">
				<Button
					variant="outline"
					onClick={auto.retry}
					disabled={loading || auto.busy}
				>
					Re-generate
				</Button>
				{annotations.length > 0 && (
					<Button onClick={handleSaveAnnotations} disabled={saving}>
						{saving ? "Saving..." : "Save Annotations"}
					</Button>
				)}
			</div>
		</div>
	);
}
