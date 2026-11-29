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

const FORM_CODE: PeriodicFormCode = "institutional_review";

interface ProgramReviewRow {
	programCode: string;
	programName?: string;
	overallPloAttainmentPct?: number;
	ctlSubmitted?: boolean;
	aparComplete?: boolean;
	systemicGapReported?: boolean;
	priorityNotes?: string;
}

interface CqiCompletionRow {
	programCode: string;
	programName?: string;
	totalPlanned?: number;
	completed?: number;
	completionRatePct?: number;
	notes?: string;
}

interface Decisions {
	institutionalPriorities?: string;
	capaStatusUpdates?: string;
	resourceAllocations?: string;
	policyUpdates?: string;
	nonCompliantPrograms?: string;
}

interface Payload {
	id: string;
	status: string;
	header: {
		meetingDate?: string;
		venueMode?: string;
		presidedBy?: string;
		qaDirector?: string;
		deansPresent?: string[];
		deansAbsent?: string[];
	};
	programReviews: ProgramReviewRow[];
	cqiCompletions: CqiCompletionRow[];
	decisions: Decisions;
	signatures?: {
		qaDirector?: string;
		president?: string;
	};
}

export default function InstitutionalReviewForm() {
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
						programReviews: payload.programReviews.map((row) => ({
							programCode: row.programCode,
							programName: row.programName ?? undefined,
							overallPloAttainmentPct: row.overallPloAttainmentPct,
							ctlSubmitted: row.ctlSubmitted ?? false,
							aparComplete: row.aparComplete ?? false,
							systemicGapReported: row.systemicGapReported ?? false,
							priorityNotes: row.priorityNotes ?? undefined,
						})),
						cqiCompletions: payload.cqiCompletions.map((row) => ({
							programCode: row.programCode,
							programName: row.programName ?? undefined,
							totalPlanned: row.totalPlanned,
							completed: row.completed,
							completionRatePct: row.completionRatePct,
							notes: row.notes ?? undefined,
						})),
						decisions: payload.decisions,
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
					<FrameTitle>Institutional Management Review Records</FrameTitle>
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
