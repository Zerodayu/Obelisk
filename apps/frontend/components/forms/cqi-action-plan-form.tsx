"use client";

import { useAtomValue } from "jotai";
import { useCallback, useState } from "react";

import { ContextRequired } from "@/components/forms/context-required";
import { FormLayoutEditor } from "@/components/forms/form-layout-editor";
import { GeneratingState } from "@/components/forms/generating";
import {
	LoopStatusBanner,
	useLoopStatus,
} from "@/components/forms/loop-status-banner";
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
	generateCqiActionPlan,
	saveCqiActionPlan,
	trackCqiEntries,
} from "@/server/actions/cqi";

interface CqiEntry {
	id: string;
	ploCode: string;
	evidenceSource: string;
	priorAttainmentPct: number | null;
	rootCauseCategory: string;
	intervention: string;
	owner: string;
	ownerRole: string;
	timelineAndKpi: string;
	status: "planned" | "tracked";
	interventionImplemented?: "yes" | "partial" | "no";
	currentAttainmentPct?: number | null;
}

interface CqiPlanPayload {
	programId: string;
	termId: string;
	formSubmissionId: string | null;
	generatedAt: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	entries: CqiEntry[];
}

export function CqiActionPlanForm() {
	const [payload, setPayload] = useState<CqiPlanPayload | null>(null);
	// NOTE: academic context comes from the dashboard picker, not local state.
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const loopStatus = useLoopStatus();
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);
	const [tracking, setTracking] = useState(false);

	const handleGenerate = useCallback(async () => {
		if (!programId.trim() || !termId.trim()) return;
		setLoading(true);
		try {
			const result = await generateCqiActionPlan({
				programId: programId.trim(),
				termId: termId.trim(),
			});
			if (result.ok) {
				const p = result.data.payload as unknown as CqiPlanPayload;
				setPayload(p);
				toast.create({ title: "CQI action plan generated", type: "success" });
			} else {
				toastError({
					title: "Generate failed",
					description: result.error,
					scope: "cqi-plan:generate",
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
				"cqi_action_plan",
				submissionId,
				payload,
				() =>
					saveCqiActionPlan(
						submissionId,
						(payload.entries ?? []).map((e) => ({
							id: e.id,
							evidenceSource: e.evidenceSource,
							rootCauseCategory: e.rootCauseCategory,
							intervention: e.intervention,
							owner: e.owner,
							ownerRole: e.ownerRole,
							timelineAndKpi: e.timelineAndKpi,
						})),
					),
			);
			if (result.ok) {
				toast.create({ title: "Action plan saved", type: "success" });
			} else {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "cqi-plan:save",
				});
			}
		} finally {
			setSaving(false);
		}
	}, [payload]);

	const handleTrack = useCallback(async () => {
		if (!payload?.formSubmissionId) return;
		setTracking(true);
		try {
			const result = await trackCqiEntries(
				payload.formSubmissionId,
				(payload.entries ?? []).map((e) => ({
					id: e.id,
					interventionImplemented: e.interventionImplemented || "no",
					currentAttainmentPct: e.currentAttainmentPct ?? undefined,
				})),
			);
			if (result.ok) {
				toast.create({
					title: `Tracked ${result.data.updated} entries`,
					type: "success",
				});
			} else {
				toastError({
					title: "Track failed",
					description: result.error,
					scope: "cqi-plan:track",
				});
			}
		} finally {
			setTracking(false);
		}
	}, [payload]);

	if (!payload) {
		return (
			<Frame>
				<FrameHeader>
					<FrameTitle>Generate CQI Action Plan</FrameTitle>
					<FrameDescription>
						Create intervention entries for NOT-MET PLOs with root causes,
						owners, and KPIs.
					</FrameDescription>
				</FrameHeader>
				<FramePanel className="space-y-3">
					<LoopStatusBanner status={loopStatus} />
					{!programId || !termId ? (
						<ContextRequired scope="program-term" />
					) : (
						<GeneratingState busy={loading || auto.busy} retry={auto.retry} />
					)}
				</FramePanel>
			</Frame>
		);
	}

	const layout = layoutForCode("cqi_action_plan");

	return (
		<div className="space-y-4">
			<LoopStatusBanner status={loopStatus} />
			<SubmissionStatusCard submissionId={payload.formSubmissionId} />
			{layout ? (
				<FormLayoutEditor
					data={payload}
					editable
					layout={layout}
					onChange={(next) => setPayload(next as CqiPlanPayload)}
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
				<Button variant="outline" onClick={handleTrack} disabled={tracking}>
					{tracking ? "Tracking..." : "Track End-of-Cycle"}
				</Button>
				<Button onClick={handleSave} disabled={saving}>
					{saving ? "Saving..." : "Save"}
				</Button>
			</div>
		</div>
	);
}
