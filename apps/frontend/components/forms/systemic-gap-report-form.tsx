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
import { withEditableFormData } from "@/lib/forms/manual-data";
import { saveWithManualData } from "@/lib/forms/manual-persistence";
import { useAutoGenerate } from "@/lib/hooks/use-auto-generate";
import type { PeriodicFormCode } from "@/lib/periodic-slugs";
import {
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import {
	getPeriodicForm,
	initPeriodicForm,
	savePeriodicForm,
} from "@/server/actions/periodic";

const FORM_CODE: PeriodicFormCode = "systemic_gap_report";

interface CycleRow {
	ayCycle: string;
	ploAttainmentPct: number;
	cohort?: string;
	benchmarkPct?: number;
	status?: string;
	interventionsImplemented?: string;
}

interface Payload {
	id: string;
	status: string;
	header: {
		program?: string;
		dean?: string;
		programChair?: string;
		ploCodesWithGap?: string[];
		yearLevelCohorts?: string[];
		cycleCountBelowBenchmark?: number;
		ayFirstFailure?: string;
		aySecondFailure?: string;
		ayThirdFailure?: string;
		dateTriggerIdentified?: string;
		dueDate?: string;
	};
	cycleRows: CycleRow[];
	evidenceNarrative?: string | null;
	rootCauseCategory?: string | null;
	rootCauseAnalysis?: string | null;
	recommendedStructuralResponse?: string | null;
	capaPlanOutline?: string | null;
	signatures?: {
		dean?: string;
		pacChair?: string;
		vpaa?: string;
	};
}

export default function SystemicGapReportForm() {
	const [payload, setPayload] = useState<Payload | null>(null);
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);

	const handleInit = useCallback(async () => {
		setLoading(true);
		try {
			const result = await initPeriodicForm(FORM_CODE, { programId, termId });
			if (result.ok) {
				const payloadResult = await getPeriodicForm<Payload>(
					FORM_CODE,
					result.data.id,
				);
				if (payloadResult.ok) {
					setPayload(payloadResult.data);
					toast.create({ title: "Form initialized", type: "success" });
				} else {
					toastError({
						title: "Load failed",
						description: payloadResult.error,
						scope: "periodic:load",
					});
				}
			} else {
				toastError({
					title: "Init failed",
					description: result.error,
					scope: "periodic:init",
				});
			}
		} finally {
			setLoading(false);
		}
	}, [programId, termId]);

	const auto = useAutoGenerate([programId, termId], handleInit);

	const handleSave = useCallback(async () => {
		if (!payload) return;
		setSaving(true);
		try {
			const result = await saveWithManualData(
				FORM_CODE,
				payload.id,
				payload,
				() =>
					savePeriodicForm<Payload>(FORM_CODE, payload.id, {
						header: payload.header,
						cycleRows: payload.cycleRows.map((row) => ({
							ayCycle: row.ayCycle,
							ploAttainmentPct: row.ploAttainmentPct,
							cohort: row.cohort ?? undefined,
							benchmarkPct: row.benchmarkPct,
							status: row.status ?? undefined,
							interventionsImplemented:
								row.interventionsImplemented ?? undefined,
						})),
						evidenceNarrative: payload.evidenceNarrative ?? undefined,
						rootCauseCategory: payload.rootCauseCategory ?? undefined,
						rootCauseAnalysis: payload.rootCauseAnalysis ?? undefined,
						recommendedStructuralResponse:
							payload.recommendedStructuralResponse ?? undefined,
						capaPlanOutline: payload.capaPlanOutline ?? undefined,
						signatures: payload.signatures,
					}),
			);
			if (result.ok) {
				setPayload(withEditableFormData(FORM_CODE, result.data, payload));
				toast.create({ title: "Saved successfully", type: "success" });
			} else {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "periodic:save",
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
					<FrameTitle>Systemic Gap Report</FrameTitle>
					<FrameDescription>
						Generated automatically for the current Program and Term.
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

	const editable = payload.status === "draft" || payload.status === "returned";
	const layout = layoutForCode(FORM_CODE);

	return (
		<div className="space-y-6">
			<SubmissionStatusCard submissionId={payload.id} />

			<div className="border-border bg-muted/40 text-muted-foreground rounded-2xl border p-4 text-sm">
				The Systemic Gap Report is filed only after a PLO–cohort combination
				fails the ≥70% benchmark for <strong>3 consecutive cycles</strong>.
				Submission is blocked server-side until the Cohort Tracking Sheet shows
				that evidence.
			</div>

			{layout ? (
				<FormLayoutEditor
					data={payload}
					editable={editable}
					layout={layout}
					onChange={(next) => setPayload(next as Payload)}
				/>
			) : null}

			<div className="flex items-center gap-3">
				<Button
					variant="outline"
					onClick={auto.retry}
					disabled={loading || auto.busy}
				>
					Re-generate
				</Button>
				<Button onClick={handleSave} disabled={saving || !editable}>
					{saving ? "Saving..." : "Save Changes"}
				</Button>
				{!editable ? (
					<p className="text-muted-foreground text-xs">
						Locked — editing is only allowed while the form is draft or
						returned.
					</p>
				) : null}
			</div>
		</div>
	);
}
