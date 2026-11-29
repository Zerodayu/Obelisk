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
import { selectedClassSectionIdAtom } from "@/lib/store/atoms/academic";
import { refreshCloAttainmentsAtom } from "@/lib/store/atoms/attainments";
import { generateCloSummary } from "@/server/actions/rollup";

interface CloSummaryRow {
	cloCode: string;
	examPct: number | null;
	atPct: number | null;
	tlaPct: number | null;
	outputPct: number | null;
	weightedAvgPct: number | null;
	level: string | null;
	status: string;
}

interface CloSummaryPayload {
	classSectionId: string;
	computationRunId: string;
	formSubmissionId: string | null;
	generatedAt: string;
	course: { code: string; title: string };
	sectionCode: string;
	program: { code: string; name: string };
	term: { schoolYear: string; semester: string };
	summary: {
		averagePct: number | null;
		level: string | null;
		belowCount: number;
		totalCount: number;
	};
	rows: CloSummaryRow[];
}

export function CloSummaryForm() {
	const [payload, setPayload] = useState<CloSummaryPayload | null>(null);
	// NOTE: target section comes from the dashboard picker, not local state.
	const classSectionId = useAtomValue(selectedClassSectionIdAtom);
	const [loading, setLoading] = useState(false);
	const [dirty, setDirty] = useState(false);
	const [saving, setSaving] = useState(false);
	const refreshClo = useSetAtom(refreshCloAttainmentsAtom);

	const handleGenerate = useCallback(async () => {
		if (!classSectionId.trim()) return;
		setLoading(true);
		try {
			const result = await generateCloSummary({
				classSectionId: classSectionId.trim(),
			});
			if (result.ok) {
				setPayload(result.data.payload as unknown as CloSummaryPayload);
				setDirty(false);
				refreshClo();
				toast.create({ title: "CLO summary generated", type: "success" });
			} else {
				toastError({
					title: "Generate failed",
					description: result.error,
					scope: "clo-summary:generate",
				});
			}
		} finally {
			setLoading(false);
		}
	}, [classSectionId, refreshClo]);

	const auto = useAutoGenerate([classSectionId], handleGenerate);

	if (!payload) {
		return (
			<Frame>
				<FrameHeader>
					<FrameTitle>Generate CLO Attainment Summary</FrameTitle>
					<FrameDescription>
						Compute per-CLO attainment for a class section using Direct × 70% +
						Indirect × 30%.
					</FrameDescription>
				</FrameHeader>
				<FramePanel>
					{!classSectionId ? (
						<ContextRequired scope="class-section" />
					) : (
						<GeneratingState busy={loading || auto.busy} retry={auto.retry} />
					)}
				</FramePanel>
			</Frame>
		);
	}

	const layout = layoutForCode("clo_attainment_summary");

	const saveManualFields = async () => {
		setSaving(true);
		try {
			const result = await saveWithManualData(
				"clo_attainment_summary",
				payload.formSubmissionId,
				payload,
				async () => ({ ok: true as const, data: undefined }),
			);
			if (!result.ok) {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "clo-summary:save",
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
						setPayload(next as CloSummaryPayload);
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
