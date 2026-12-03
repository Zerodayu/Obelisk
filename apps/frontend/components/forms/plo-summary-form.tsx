"use client";

import { useAtomValue, useSetAtom } from "jotai";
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
import { refreshPloAttainmentsAtom } from "@/lib/store/atoms/attainments";
import { generatePloSummary } from "@/server/actions/rollup";

interface PloSummaryRow {
	ploCode: string;
	ploDescription: string;
	targetPct: number;
	attainedPct: number | null;
	achieved: boolean;
	studentsBelow: number;
	completeness: number;
	rule3Met: boolean;
	mappedClos: string[];
}

interface PloSummaryPayload {
	programId: string;
	termId: string;
	computationRunId: string;
	formSubmissionId: string | null;
	generatedAt: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	feed: { sections: number; fed: number };
	summary: { averagePct: number | null; belowCount: number };
	plos: PloSummaryRow[];
}

export function PloSummaryForm() {
	const [payload, setPayload] = useState<PloSummaryPayload | null>(null);
	// NOTE: academic context comes from the dashboard picker, not local state.
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const [loading, setLoading] = useState(false);
	const [dirty, setDirty] = useState(false);
	const [saving, setSaving] = useState(false);
	const refreshPlo = useSetAtom(refreshPloAttainmentsAtom);

	const handleGenerate = useCallback(async () => {
		if (!programId.trim() || !termId.trim()) return;
		setLoading(true);
		try {
			const result = await generatePloSummary({
				programId: programId.trim(),
				termId: termId.trim(),
			});
			if (result.ok) {
				setPayload(result.data.payload as unknown as PloSummaryPayload);
				setDirty(false);
				refreshPlo();
				toast.create({ title: "PLO summary generated", type: "success" });
			} else {
				toastError({
					title: "Generate failed",
					description: result.error,
					scope: "plo-summary:generate",
				});
			}
		} finally {
			setLoading(false);
		}
	}, [programId, termId, refreshPlo]);

	const auto = useAutoGenerate([programId, termId], handleGenerate);

	if (!payload) {
		return (
			<Frame>
				<FrameHeader>
					<FrameTitle>Generate PLO Attainment Summary</FrameTitle>
					<FrameDescription>
						Aggregate CLO attainments into per-PLO scores across all sections in
						a program + term.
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

	const layout = layoutForCode("plo_attainment_summary");

	const saveManualFields = async () => {
		setSaving(true);
		try {
			const result = await saveWithManualData(
				"plo_attainment_summary",
				payload.formSubmissionId,
				payload,
				async () => ({ ok: true as const, data: undefined }),
			);
			if (!result.ok) {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "plo-summary:save",
				});
				return;
			}
			setDirty(false);
			toast.create({ title: "Summary annotations saved", type: "success" });
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="space-y-4">
			<SubmissionStatusCard submissionId={payload.formSubmissionId} />
			{layout ? (
				<FormLayoutEditor
					data={payload}
					editable={Boolean(payload.formSubmissionId)}
					layout={layout}
					onChange={(next) => {
						setPayload(next as PloSummaryPayload);
						setDirty(true);
					}}
				/>
			) : null}

			<div className="flex justify-end gap-2">
				<Button
					variant="outline"
					onClick={auto.retry}
					disabled={loading || auto.busy || saving}
				>
					Re-generate
				</Button>
				<Button
					onClick={saveManualFields}
					disabled={!dirty || !payload.formSubmissionId || saving}
				>
					Save annotations
				</Button>
			</div>
		</div>
	);
}
