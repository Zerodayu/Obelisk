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
import { saveWithManualData } from "@/lib/forms/manual-persistence";
import { useAutoGenerate } from "@/lib/hooks/use-auto-generate";
import {
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import {
	getCheckForm,
	initCheckForm,
	pullCheckUpstream,
	saveCheckForm,
} from "@/server/actions/check";

const FORM_CODE: CheckFormCode = "student_exit_survey";

interface PloRow {
	ploCode: string;
	description?: string;
	y1AvgRating?: number;
	y2AvgRating?: number;
	y3AvgRating?: number;
	y4AvgRating?: number;
}

interface Payload {
	id: string;
	status: string;
	header: {
		program?: string;
		semesterAcademicYear?: string;
		dateAdministered?: string;
		totalEnrolled?: number;
		totalRespondents?: number;
		responseRatePct?: number;
		year1Respondents?: number;
		year2Respondents?: number;
		year3Respondents?: number;
		year4Respondents?: number;
		surveyMode?: string;
	};
	ploRows: PloRow[];
	divergenceInvestigationNotes: string | null;
	qualitativeThemes: string | null;
}

export function StudentExitSurveyForm() {
	const [payload, setPayload] = useState<Payload | null>(null);
	// NOTE: academic context comes from the dashboard picker, not local state.
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);
	const [pulling, setPulling] = useState(false);

	const handleInit = useCallback(async () => {
		if (!programId.trim() || !termId.trim()) return;
		setLoading(true);
		try {
			const initResult = await initCheckForm(FORM_CODE, {
				programId: programId.trim(),
				termId: termId.trim(),
			});
			if (!initResult.ok) {
				toastError({
					title: "Init failed",
					description: initResult.error,
					scope: "student-exit:init",
				});
				return;
			}
			const getResult = await getCheckForm<Payload>(
				FORM_CODE,
				initResult.data.id,
			);
			if (!getResult.ok) {
				toastError({
					title: "Load failed",
					description: getResult.error,
					scope: "student-exit:get",
				});
				return;
			}
			setPayload(getResult.data);
			toast.create({
				title: "Student Exit Survey initialized",
				type: "success",
			});
		} finally {
			setLoading(false);
		}
	}, [programId, termId]);

	const handleSave = useCallback(async () => {
		if (!payload) return;
		setSaving(true);
		try {
			const result = await saveWithManualData(
				FORM_CODE,
				payload.id,
				payload,
				() =>
					saveCheckForm(FORM_CODE, payload.id, {
						header: payload.header,
						ploRows: payload.ploRows,
						divergenceInvestigationNotes: payload.divergenceInvestigationNotes,
						qualitativeThemes: payload.qualitativeThemes,
					}),
			);
			if (result.ok) {
				toast.create({ title: "Student Exit Survey saved", type: "success" });
			} else {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "student-exit:save",
				});
			}
		} finally {
			setSaving(false);
		}
	}, [payload]);

	const auto = useAutoGenerate([programId, termId], handleInit);

	const handlePullUpstream = useCallback(async () => {
		if (!payload) return;
		setPulling(true);
		try {
			const res = await pullCheckUpstream<Payload>(FORM_CODE, payload.id);
			if (!res.ok) {
				toastError({
					title: "Pull failed",
					description: res.error,
					scope: "student-exit:pull",
				});
				return;
			}
			setPayload(res.data);
			toast.create({
				title:
					(res.data.sourceCount ?? 0) > 0
						? `Pulled ${res.data.sourceCount} exit questionnaire(s)`
						: "No submitted student exit questionnaires found yet",
				type: (res.data.sourceCount ?? 0) > 0 ? "success" : "info",
			});
		} finally {
			setPulling(false);
		}
	}, [payload]);

	if (!payload) {
		return (
			<Frame>
				<FrameHeader>
					<FrameTitle>Initialize Student Exit Survey</FrameTitle>
					<FrameDescription>
						Set up a Student Exit Survey for a given program and term.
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
		<div className="space-y-4">
			<SubmissionStatusCard submissionId={payload.id} />
			{layout ? (
				<FormLayoutEditor
					data={payload}
					layout={layout}
					editable={editable}
					onChange={(next) => setPayload(next as Payload)}
				/>
			) : null}

			<div className="flex items-center gap-3">
				{!editable ? (
					<p className="text-muted-foreground text-xs">
						Locked — editing is only allowed while the form is draft or
						returned.
					</p>
				) : null}
				<div className="ml-auto flex gap-2">
					<Button
						variant="outline"
						onClick={handlePullUpstream}
						disabled={pulling || saving || !editable}
					>
						{pulling ? "Pulling..." : "Pull Exit Questionnaires"}
					</Button>
					<Button
						variant="outline"
						onClick={auto.retry}
						disabled={loading || auto.busy}
					>
						Re-generate
					</Button>
					<Button onClick={handleSave} disabled={saving || !editable}>
						{saving ? "Saving..." : "Save"}
					</Button>
				</div>
			</div>
		</div>
	);
}
