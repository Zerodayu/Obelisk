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
					saveCurriculumMap(payload.formSubmissionId, {
						header: payload.header,
						// NOTE: reads return PLO codes as `code`; saves expect `ploCode`.
						plos: (payload.directoryRows || []).map((p) => ({
							ploCode: p.code,
							statement: p.statement,
							evidenceSources: p.evidenceSources,
							dStageCourse: p.dStageCourse ?? undefined,
							validationStatus: p.validationStatus ?? undefined,
						})),
						courses: (payload.courseRows || []).map((c) => ({
							yearLevel: c.yearLevel,
							courseCode: c.courseCode,
							courseTitle: c.courseTitle,
							cells: c.cells.map((cell) => ({
								ploCode: cell.ploCode,
								stage: cell.stage ?? undefined,
								// NOTE: current payloads store CLO codes as a comma-separated string.
								cloCodes: Array.isArray(cell.cloCodes)
									? cell.cloCodes.join(", ") || undefined
									: cell.cloCodes || undefined,
							})),
						})),
					}),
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

	if (!payload) {
		return (
			<div className="space-y-6">
				<Frame>
					<FrameHeader>
						<FrameTitle>Initialize Curriculum Map</FrameTitle>
						<FrameDescription>
							Set up the PLO directory and I-P-D × course matrix for a program +
							term.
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

				{/* NOTE: the map is term-scoped, so hide connections without a term. */}
				{programId.trim() && termId.trim() && (
					<Frame>
						<FrameHeader>
							<FrameTitle>CLO-PLO Connections</FrameTitle>
							<FrameDescription>
								Explicitly map Course Learning Outcomes to Program Learning
								Outcomes. These connections are used by the attainment
								computation chain.
							</FrameDescription>
						</FrameHeader>
						<FramePanel>
							<CloPloMapPanel programId={programId} termId={termId} />
						</FramePanel>
					</Frame>
				)}
			</div>
		);
	}

	const layout = layoutForCode("curriculum_map");

	return (
		<div className="space-y-4">
			<SubmissionStatusCard submissionId={payload.formSubmissionId} />
			{layout ? (
				<FormLayoutEditor
					data={payload}
					editable
					layout={layout}
					onChange={(next) => setPayload(next as CurriculumMapPayload)}
				/>
			) : null}

			{/* CLO-PLO Connections */}
			<Frame>
				<FrameHeader>
					<FrameTitle>CLO-PLO Connections</FrameTitle>
					<FrameDescription>
						Explicitly map Course Learning Outcomes to Program Learning
						Outcomes. These connections are used by the attainment computation
						chain.
					</FrameDescription>
				</FrameHeader>
				<FramePanel>
					<CloPloMapPanel programId={programId} termId={termId} />
				</FramePanel>
			</Frame>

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
