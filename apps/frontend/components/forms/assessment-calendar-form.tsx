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
	initAssessmentCalendar,
	saveAssessmentCalendar,
} from "@/server/actions/plan";

interface CalendarEvent {
	id: string;
	section: string;
	templateKey: string;
	periodWeeks: string;
	activity: string;
	cohortYears: number[];
	responsibleParty: string;
	outputForms: string[];
	isTemplate: boolean;
}

interface AssessmentCalendarPayload {
	formSubmissionId: string;
	generatedAt: string;
	header: Record<string, unknown>;
	events: CalendarEvent[];
}

export function AssessmentCalendarForm() {
	const [payload, setPayload] = useState<AssessmentCalendarPayload | null>(
		null,
	);
	// NOTE: academic context comes from the dashboard picker, not local state.
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);

	const handleGenerate = useCallback(async () => {
		if (!programId.trim() || !termId.trim()) return;
		setLoading(true);
		try {
			const result = await initAssessmentCalendar({
				programId: programId.trim(),
				termId: termId.trim(),
			});
			if (result.ok) {
				const p = result.data.payload as unknown as AssessmentCalendarPayload;
				setPayload(p);
				toast.create({
					title: "Assessment calendar initialized",
					type: "success",
				});
			} else {
				toastError({
					title: "Init failed",
					description: result.error,
					scope: "acal:generate",
				});
			}
		} finally {
			setLoading(false);
		}
	}, [programId, termId]);

	const auto = useAutoGenerate([programId, termId], handleGenerate);

	const handleSave = useCallback(async () => {
		if (!payload?.formSubmissionId) return;
		setSaving(true);
		try {
			const result = await saveWithManualData(
				"assessment_calendar",
				payload.formSubmissionId,
				payload,
				() =>
					saveAssessmentCalendar(payload.formSubmissionId, {
						header: payload.header,
						events: (payload.events ?? []).map((e) => ({
							id: e.isTemplate ? undefined : e.id,
							section: e.section,
							templateKey: e.templateKey,
							periodWeeks: e.periodWeeks,
							activity: e.activity,
							cohortYears: e.cohortYears,
							responsibleParty: e.responsibleParty,
							outputForms: e.outputForms,
						})),
					}),
			);
			if (result.ok) {
				toast.create({ title: "Calendar saved", type: "success" });
			} else {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "acal:save",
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
					<FrameTitle>Initialize Assessment Calendar</FrameTitle>
					<FrameDescription>
						Set up the assessment calendar with 17 template events and add
						program-specific items.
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

	const layout = layoutForCode("assessment_calendar");

	return (
		<div className="space-y-4">
			<SubmissionStatusCard submissionId={payload.formSubmissionId} />
			{layout ? (
				<FormLayoutEditor
					data={payload}
					editable
					layout={layout}
					onChange={(next) => {
						const nextPayload = next as AssessmentCalendarPayload;
						// NOTE: shared blank rows need custom-event defaults and numeric cohort years.
						setPayload({
							...nextPayload,
							events: (nextPayload.events ?? []).map((event) => ({
								...event,
								section: event.section || "program_specific",
								templateKey: event.templateKey ?? "",
								cohortYears: Array.isArray(event.cohortYears)
									? event.cohortYears.map(Number)
									: [],
								outputForms: Array.isArray(event.outputForms)
									? event.outputForms
									: [],
								isTemplate: event.isTemplate ?? false,
							})),
						});
					}}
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
				<Button onClick={handleSave} disabled={saving}>
					{saving ? "Saving..." : "Save"}
				</Button>
			</div>
		</div>
	);
}
