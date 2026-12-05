"use client";

import { useAtomValue } from "jotai";
import { useCallback, useEffect, useState } from "react";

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
	listPeriodicForm,
	savePeriodicForm,
} from "@/server/actions/periodic";

const FORM_CODE: PeriodicFormCode = "capa_plan";

/** The backend caps the action table at 8 rows (`CapaPlanService.save`). */
const MAX_ACTIONS = 8;

interface CapaAction {
	actionId?: string;
	description: string;
	interventionType?: string;
	owner?: string;
	targetCompletionDate?: string;
	progressPct?: number;
	evidenceUrl?: string;
}

interface ProgressReview {
	reviewDate: string;
	ploAttainmentAtReview?: number;
	status?: string;
	actionsCompletedPct?: number;
	aqauNotes?: string;
}

interface Payload {
	id: string;
	status: string;
	header: {
		program?: string;
		ploCodes?: string[];
		cohortCodes?: string[];
		systemicGapReportId?: string;
		startDate?: string;
		seniorLeaderOwner?: string;
		dean?: string;
		expectedResolutionAy?: string;
		aqauMonitoringFrequency?: string;
	};
	actions: CapaAction[];
	progressReviews: ProgressReview[];
	closureDeclaration?: string | null;
	benchmarkSustainedCycles?: number;
}

export default function CapaPlanForm() {
	const [payload, setPayload] = useState<Payload | null>(null);
	const [approvedGaps, setApprovedGaps] = useState<
		Array<{ value: string; label: string }>
	>([]);
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);

	// NOTE: submission requires an approved Systemic Gap Report.
	useEffect(() => {
		if (!programId || !termId) return;
		void (async () => {
			const result = await listPeriodicForm("systemic_gap_report", {
				programId,
				termId,
			});
			if (result.ok) {
				setApprovedGaps(
					result.data
						.filter((item) => item.status === "approved")
						.map((item) => ({
							value: item.id,
							label: `${item.program?.code ?? "Program"} · ${new Date(
								item.updatedAt,
							).toLocaleDateString()}`,
						})),
				);
			}
		})();
	}, [programId, termId]);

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
						actions: payload.actions.map((row) => ({
							actionId: row.actionId,
							description: row.description,
							interventionType: row.interventionType ?? undefined,
							owner: row.owner ?? undefined,
							targetCompletionDate: row.targetCompletionDate ?? undefined,
							progressPct: row.progressPct,
							evidenceUrl: row.evidenceUrl ?? undefined,
						})),
						progressReviews: payload.progressReviews.map((row) => ({
							reviewDate: row.reviewDate,
							ploAttainmentAtReview: row.ploAttainmentAtReview,
							status: row.status ?? undefined,
							actionsCompletedPct: row.actionsCompletedPct,
							aqauNotes: row.aqauNotes ?? undefined,
						})),
						closureDeclaration: payload.closureDeclaration ?? undefined,
						benchmarkSustainedCycles: payload.benchmarkSustainedCycles,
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
					<FrameTitle>Corrective and Preventive Action (CAPA) Plan</FrameTitle>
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
				The Corrective and Preventive Action (CAPA) Plan is the structural fix
				owned by a senior leader. Submission is blocked server-side until the
				referenced <strong>Systemic Gap Report</strong> is approved. Maximum{" "}
				{MAX_ACTIONS} actions.
			</div>

			{layout ? (
				<FormLayoutEditor
					data={payload}
					editable={editable}
					fieldOptions={{ "header.systemicGapReportId": approvedGaps }}
					layout={layout}
					onChange={(next) => setPayload(next as Payload)}
				/>
			) : null}
			{editable && approvedGaps.length === 0 ? (
				<p className="text-muted-foreground text-xs">
					No approved Systemic Gap Report for this program and term yet.
				</p>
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
