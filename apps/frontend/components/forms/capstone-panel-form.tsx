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
	saveCheckForm,
} from "@/server/actions/check";

const FORM_CODE: CheckFormCode = "capstone_panel_evaluation";

interface PanelistRow {
	id?: string;
	panelistName: string;
	panelistRole: string;
	ploRatings: Record<string, number>;
	overallComments?: string;
}

interface Payload {
	id: string;
	status: string;
	header: {
		studentName?: string;
		studentId?: string;
		program?: string;
		academicYear?: string;
		capstoneTitle?: string;
		panelDate?: string;
		venue?: string;
		sectionCohort?: string;
		type?: string;
		panelMemberCount?: number;
		chair?: string;
		member2?: string;
		industryAssessor?: string;
		additionalPanelist?: string;
	};
	panelistRows: PanelistRow[];
	programReadinessDeclaration: string | null;
	cqiActionRequired: boolean | null;
}

export default function CapstonePanelForm() {
	// NOTE: academic context comes from the dashboard picker, not local state.
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);
	const [payload, setPayload] = useState<Payload | null>(null);
	const layout = layoutForCode(FORM_CODE);

	const handleInit = useCallback(async () => {
		setLoading(true);
		try {
			const result = await initCheckForm(FORM_CODE, { programId, termId });
			if (result.ok) {
				const data = await getCheckForm<Payload>(FORM_CODE, result.data.id);
				if (data.ok) {
					setPayload(data.data);
				} else {
					toastError({
						title: "Load failed",
						description: data.error,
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
					saveCheckForm(FORM_CODE, payload.id, {
						header: payload.header,
						panelistRows: payload.panelistRows,
						programReadinessDeclaration: payload.programReadinessDeclaration,
						cqiActionRequired: payload.cqiActionRequired,
					}),
			);
			if (result.ok) {
				toast.create({ title: "Saved successfully", type: "success" });
			} else {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "check:save",
				});
			}
		} catch {
			toastError({
				title: "Save failed",
				description: "Failed to save form.",
				scope: "check:save",
			});
		} finally {
			setSaving(false);
		}
	}, [payload]);

	if (!payload) {
		return (
			<Frame>
				<FrameHeader>
					<FrameTitle>Capstone Panel Evaluation</FrameTitle>
					<FrameDescription>
						Loaded automatically for the current academic context.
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

	if (!layout) return null;

	// NOTE: mirrors backend EDITABLE_STATUSES — saves are rejected outside draft/returned anyway.
	const editable = payload.status === "draft" || payload.status === "returned";

	return (
		<div className="space-y-6">
			<SubmissionStatusCard submissionId={payload.id} />
			<FormLayoutEditor
				data={payload}
				editable={editable}
				layout={layout}
				onChange={(next) => setPayload(next as Payload)}
			/>
			<div className="flex items-center gap-3">
				<Button
					variant="outline"
					onClick={auto.retry}
					disabled={loading || auto.busy}
				>
					Re-generate
				</Button>
				<Button onClick={handleSave} disabled={saving || !editable}>
					{saving ? "Saving…" : "Save"}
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
