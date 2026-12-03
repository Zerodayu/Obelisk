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
import type { CheckFormCode } from "@/lib/check-slugs";
import { layoutForCode } from "@/lib/forms/layouts";
import { withEditableFormData } from "@/lib/forms/manual-data";
import { saveWithManualData } from "@/lib/forms/manual-persistence";
import { useAutoGenerate } from "@/lib/hooks/use-auto-generate";
import {
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import {
	getCheckForm,
	initCheckForm,
	saveCheckForm,
} from "@/server/actions/check";

const FORM_CODE: CheckFormCode = "mid_cycle_attainment";

interface CohortRow {
	id?: string;
	yearLevel: number;
	cloCode: string;
	cloDescription?: string;
	attainmentPct: number;
	benchmarkPct: number;
	status: string;
	studentCount: number;
	belowTargetCount: number;
}

interface Payload {
	id: string;
	status: string;
	header: {
		courseTitle?: string;
		courseCode?: string;
		academicYear?: string;
		semester?: string;
		section?: string;
		studentCountEnrolled?: number;
		program?: string;
		yearLevelCohort?: string;
		assessmentWeek?: string;
		periodCovered?: string;
		dateAdministered?: string;
		facultyName?: string;
		dateSubmittedToPc?: string;
	};
	cohortRows: CohortRow[];
}

export default function MidCycleAttainmentForm() {
	const [payload, setPayload] = useState<Payload | null>(null);
	// NOTE: academic context comes from the dashboard picker, not local state.
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);

	const handleInit = useCallback(async () => {
		setLoading(true);
		try {
			const result = await initCheckForm(FORM_CODE, { programId, termId });
			if (result.ok) {
				const payloadResult = await getCheckForm<Payload>(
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
						scope: "check:load",
					});
				}
			} else {
				toastError({
					title: "Init failed",
					description: result.error,
					scope: "check:init",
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
					saveCheckForm<Payload>(FORM_CODE, payload.id, {
						header: payload.header,
						cohortRows: payload.cohortRows.map(({ id: _id, ...rest }) => rest),
					}),
			);
			if (result.ok) {
				setPayload(withEditableFormData(FORM_CODE, result.data, payload));
				toast.create({ title: "Saved successfully", type: "success" });
			} else {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "check:save",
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
					<FrameTitle>Mid-Cycle CLO Attainment Summary</FrameTitle>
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

	// NOTE: mirrors backend EDITABLE_STATUSES — saves are rejected outside draft/returned anyway.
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
