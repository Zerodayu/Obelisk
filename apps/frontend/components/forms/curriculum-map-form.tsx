"use client";

import { useAtomValue } from "jotai";
import { ChevronDownIcon, ChevronRightIcon, FileTextIcon } from "lucide-react";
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
import { normalizeCurriculumMapSaveBody } from "@/lib/forms/curriculum-map-payload";
import { layoutForCode } from "@/lib/forms/layouts";
import { saveWithManualData } from "@/lib/forms/manual-persistence";
import { useAutoGenerate } from "@/lib/hooks/use-auto-generate";
import {
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import { initCurriculumMap, saveCurriculumMap } from "@/server/actions/plan";

import { CloPloMapPanel } from "./clo-plo-map-panel";

interface PloDirectoryRow {
	code: string;
	statement: string;
	evidenceSources: string[];
	dStageCourse: string | null;
	validationStatus: string | null;
}

interface CurriculumCourseRow {
	yearLevel: number;
	courseCode: string;
	courseTitle: string;
	cells: {
		ploCode: string;
		stage: string | null;
		cloCodes: string | string[] | null;
	}[];
}

interface CurriculumMapPayload {
	formSubmissionId: string;
	generatedAt: string;
	header: Record<string, unknown>;
	directoryRows: PloDirectoryRow[];
	courseRows: CurriculumCourseRow[];
	coverageCheck: Record<string, boolean>;
}

export function CurriculumMapForm() {
	const [payload, setPayload] = useState<CurriculumMapPayload | null>(null);
	// NOTE: academic context comes from the dashboard picker, not local state.
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);
	const [showFormalDoc, setShowFormalDoc] = useState(false);

	const handleGenerate = useCallback(async () => {
		if (!programId.trim() || !termId.trim()) return;
		setLoading(true);
		try {
			const result = await initCurriculumMap({
				programId: programId.trim(),
				termId: termId.trim(),
			});
			if (result.ok) {
				const p = result.data.payload as unknown as CurriculumMapPayload;
				setPayload(p);
				toast.create({ title: "Curriculum map initialized", type: "success" });
			} else {
				toastError({
					title: "Init failed",
					description: result.error,
					scope: "cmap:generate",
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
				"curriculum_map",
				payload.formSubmissionId,
				payload,
				() =>
					saveCurriculumMap(
						payload.formSubmissionId,
						normalizeCurriculumMapSaveBody(payload),
					),
			);
			if (result.ok) {
				toast.create({ title: "Curriculum map saved", type: "success" });
			} else {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "cmap:save",
				});
			}
		} finally {
			setSaving(false);
		}
	}, [payload]);

	const layout = layoutForCode("curriculum_map");
	const hasContext = Boolean(programId.trim() && termId.trim());

	return (
		<div className="space-y-6">
			{/* Primary Workspace: Live CLO-PLO Connections */}
			{!hasContext ? (
				<ContextRequired scope="program-term" />
			) : (
				<Frame>
					<FrameHeader>
						<FrameTitle>CLO-PLO Connections</FrameTitle>
						<FrameDescription>
							Manage the live CLO-to-PLO mappings that power pre-filled Excel
							class record templates and PLO attainment rollups.
						</FrameDescription>
					</FrameHeader>
					<FramePanel>
						<CloPloMapPanel programId={programId} termId={termId} />
					</FramePanel>
				</Frame>
			)}

			{/* Secondary: Optional Formal F01 Document & Signatories (collapsed by default) */}
			{hasContext ? (
				<section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
					<button
						type="button"
						aria-expanded={showFormalDoc}
						onClick={() => setShowFormalDoc((prev) => !prev)}
						className="flex w-full items-center justify-between gap-4 bg-slate-50/70 px-5 py-4 text-left transition-colors hover:bg-slate-100/70"
					>
						<div className="flex items-start gap-3">
							<FileTextIcon className="mt-0.5 size-4 shrink-0 text-slate-600" />
							<div>
								<p className="text-sm font-semibold text-slate-900">
									Optional: Formal F01 Document &amp; Signatories (Show / Hide)
								</p>
								<p className="mt-0.5 text-xs text-slate-600">
									Section A Program Identification, Section B PLO Directory,
									Section C CLO-PLO Matrix, and Signatories.
								</p>
							</div>
						</div>
						<span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
							{showFormalDoc ? "Hide" : "Show"}
							{showFormalDoc ? (
								<ChevronDownIcon className="size-3.5" />
							) : (
								<ChevronRightIcon className="size-3.5" />
							)}
						</span>
					</button>

					{showFormalDoc ? (
						<div className="space-y-4 border-t border-slate-200 p-5">
							{!payload ? (
								<Frame>
									<FrameHeader>
										<FrameTitle>Initialize Formal F01 Draft</FrameTitle>
										<FrameDescription>
											Load the PLO directory and I-P-D × course matrix for the
											selected program and term.
										</FrameDescription>
									</FrameHeader>
									<FramePanel>
										<GeneratingState
											busy={loading || auto.busy}
											retry={auto.retry}
										/>
									</FramePanel>
								</Frame>
							) : (
								<>
									<SubmissionStatusCard
										submissionId={payload.formSubmissionId}
									/>
									{layout ? (
										<FormLayoutEditor
											data={payload}
											editable
											layout={layout}
											onChange={(next) =>
												setPayload(next as CurriculumMapPayload)
											}
										/>
									) : null}
									<div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
										<Button
											variant="outline"
											type="button"
											onClick={auto.retry}
											disabled={loading || auto.busy}
										>
											Re-generate
										</Button>
										<Button
											type="button"
											onClick={handleSave}
											disabled={saving}
										>
											{saving ? "Saving..." : "Save"}
										</Button>
									</div>
								</>
							)}
						</div>
					) : null}
				</section>
			) : null}
		</div>
	);
}
