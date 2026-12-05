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
import {
	APAR_ATTACHMENT_LABELS,
	APAR_NARRATIVE_LABELS,
} from "@/lib/constants/obe";
import { layoutForCode } from "@/lib/forms/layouts";
import { saveWithManualData } from "@/lib/forms/manual-persistence";
import { useAutoGenerate } from "@/lib/hooks/use-auto-generate";
import {
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import { generateApar, saveApar } from "@/server/actions/cqi";

interface AparKpiRow {
	kpiCode: string;
	kpiLabel: string;
	description: string;
	value: number | null;
	target: number;
	status: string;
}

interface AparPayload {
	programId: string;
	formSubmissionId: string | null;
	termId: string | null;
	generatedAt: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string } | null;
	kpis: AparKpiRow[];
	attachments: Record<string, boolean>;
	approvedCohortTrackingId?: string | null;
	narratives: Record<string, string | null>;
	dueDate: string;
}

export function AparForm({
	hideWizardStepper = false,
}: {
	hideWizardStepper?: boolean;
}) {
	const [payload, setPayload] = useState<AparPayload | null>(null);
	// NOTE: program + term come from the dashboard picker, not local state.
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);

	const handleGenerate = useCallback(async () => {
		if (!programId.trim() || !termId.trim()) return;
		setLoading(true);
		try {
			const result = await generateApar({
				programId: programId.trim(),
				termId,
			});
			if (result.ok) {
				const p = result.data.payload as unknown as AparPayload;
				// NOTE: seed every key so the shared record editor can render the full checklists.
				setPayload({
					...p,
					attachments: Object.fromEntries(
						Object.keys(APAR_ATTACHMENT_LABELS).map((key) => [
							key,
							p.attachments?.[key] ?? false,
						]),
					),
					narratives: Object.fromEntries(
						Object.keys(APAR_NARRATIVE_LABELS).map((key) => [
							key,
							p.narratives?.[key] ?? "",
						]),
					),
				});
				toast.create({ title: "APAR generated", type: "success" });
			} else {
				toastError({
					title: "Generate failed",
					description: result.error,
					scope: "apar:generate",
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
				"annual_program_report",
				submissionId,
				payload,
				() =>
					saveApar(submissionId, {
						attachments: payload.attachments ?? {},
						// NOTE: stored narratives may be null, but the save action accepts strings.
						narratives: Object.fromEntries(
							Object.entries(payload.narratives ?? {}).map(([key, value]) => [
								key,
								value ?? "",
							]),
						),
					}),
			);
			if (result.ok) {
				toast.create({ title: "APAR saved", type: "success" });
			} else {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "apar:save",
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
					<FrameTitle>Generate Annual Program Assessment Report</FrameTitle>
					<FrameDescription>
						Compile the APAR with KPIs, attachments checklist, and narrative
						sections.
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

	const layout = layoutForCode("annual_program_report");

	return (
		<div className="space-y-4">
			<SubmissionStatusCard submissionId={payload.formSubmissionId} />
			{payload.approvedCohortTrackingId ? (
				<div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
					<strong>Cohort Tracking Sheet auto-attached:</strong> Verified
					approved Cohort Tracking submission for {payload.program.code}.
				</div>
			) : null}
			{layout ? (
				<FormLayoutEditor
					data={payload}
					editable
					hideWizardStepper={hideWizardStepper}
					layout={layout}
					onChange={(next) => setPayload(next as AparPayload)}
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
