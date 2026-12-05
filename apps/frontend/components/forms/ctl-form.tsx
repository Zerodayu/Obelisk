"use client";

import { useAtomValue } from "jotai";
import { AlertCircleIcon } from "lucide-react";
import { useCallback, useState } from "react";

import { ExecutiveKpiStrip } from "@/components/dashboard/executive-kpi-strip";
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
import { computeExecutiveStripFromCtl } from "@/lib/dashboard/executive-kpis";
import { layoutForCode } from "@/lib/forms/layouts";
import { saveWithManualData } from "@/lib/forms/manual-persistence";
import { useAutoGenerate } from "@/lib/hooks/use-auto-generate";
import {
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import { generateCtl, saveCtl } from "@/server/actions/cqi";

interface CtlRow {
	id?: string;
	cqiEntryId?: string;
	ploCode: string;
	ploDescription?: string;
	cohortYearLevel?: number | string;
	rootCauseCategory?: string;
	interventionDescription?: string;
	gapFindingAndEvidence: string;
	interventionImplementedText: string;
	priorAttainmentPct: number | null;
	currentAttainmentPct: number | null;
	changePp?: string | null;
	conditions12Met: boolean;
	condition3Met: boolean;
	condition4Met: boolean;
	condition5Met: boolean;
	loopStatus: string;
}

interface CtlPayload {
	programId: string;
	termId: string;
	formSubmissionId: string | null;
	generatedAt: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	sectionA?: { entriesDue?: number };
	rows: CtlRow[];
	identify: {
		c1PriorCycleKpisAchieved: string | null;
		c2PreviouslyMetDeclining: string | null;
		c3ExternalShifts: string | null;
		c4ProactiveImprovements: string | null;
	};
}

export function CtlForm() {
	const [payload, setPayload] = useState<CtlPayload | null>(null);
	// NOTE: academic context comes from the dashboard picker, not local state.
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);

	const handleGenerate = useCallback(async () => {
		if (!programId.trim() || !termId.trim()) return;
		setLoading(true);
		try {
			const result = await generateCtl({
				programId: programId.trim(),
				termId: termId.trim(),
			});
			if (result.ok) {
				const p = result.data.payload as unknown as CtlPayload;
				setPayload(p);
				toast.create({ title: "CTL report generated", type: "success" });
			} else {
				toastError({
					title: "Generate failed",
					description: result.error,
					scope: "ctl:generate",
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
			const dbRows = (payload.rows ?? []).filter(
				(r): r is CtlRow & { id: string } =>
					typeof r.id === "string" &&
					r.id.length > 0 &&
					!r.id.startsWith("manual-"),
			);
			const result = await saveWithManualData(
				"closing_the_loop",
				submissionId,
				payload,
				() =>
					saveCtl(submissionId, {
						rows: dbRows.map((r) => ({
							id: r.id,
							gapFindingAndEvidence: r.gapFindingAndEvidence || undefined,
							interventionImplementedText:
								r.interventionImplementedText || undefined,
							priorAttainmentPct: r.priorAttainmentPct ?? undefined,
							currentAttainmentPct: r.currentAttainmentPct ?? undefined,
							conditions12Met: r.conditions12Met,
							condition3Met: r.condition3Met,
							condition4Met: r.condition4Met,
							condition5Met: r.condition5Met,
						})),
						identify: {
							c1PriorCycleKpisAchieved:
								payload.identify?.c1PriorCycleKpisAchieved || undefined,
							c2PreviouslyMetDeclining:
								payload.identify?.c2PreviouslyMetDeclining || undefined,
							c3ExternalShifts: payload.identify?.c3ExternalShifts || undefined,
							c4ProactiveImprovements:
								payload.identify?.c4ProactiveImprovements || undefined,
						},
					}),
			);
			if (result.ok) {
				toast.create({ title: "CTL report saved", type: "success" });
			} else {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "ctl:save",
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
					<FrameTitle>Generate Closing-the-Loop Report</FrameTitle>
					<FrameDescription>
						Evaluate whether CQI interventions closed the attainment gap. Loop
						status is computed from 5 conditions.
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

	const layout = layoutForCode("closing_the_loop");

	return (
		<div className="space-y-6">
			<ExecutiveKpiStrip override={computeExecutiveStripFromCtl(payload)} />
			<SubmissionStatusCard submissionId={payload.formSubmissionId} />
			{(payload.rows ?? []).length === 0 ? (
				<div
					className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50/80 p-4 text-sm text-amber-900"
					role="status"
				>
					<AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-amber-600" />
					<p>
						No CQI Action Plan entries found for this term. Create entries in
						the CQI Action Plan first, or click <strong>+ Add Row</strong> below
						to log a manual loop-closure review.
					</p>
				</div>
			) : null}
			{layout ? (
				<FormLayoutEditor
					data={payload}
					editable
					layout={layout}
					onChange={(next) => setPayload(next as CtlPayload)}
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
