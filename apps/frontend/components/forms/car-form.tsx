"use client";

import { useAtom, useAtomValue } from "jotai";
import { useCallback, useEffect, useRef, useState } from "react";

import { ContextRequired } from "@/components/forms/context-required";
import { FormLayoutEditor } from "@/components/forms/form-layout-editor";
import { GeneratingState } from "@/components/forms/generating";
import { SubmissionStatusCard } from "@/components/forms/submission-status-card";
import { Badge } from "@/components/reui/badge";
import {
	Frame,
	FrameDescription,
	FrameFooter,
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
import {
	type CarPayload,
	carDirtyAtom,
	carPayloadAtom,
} from "@/lib/store/atoms/car";
import { generateCar, saveCar } from "@/server/actions/car";

export function CarForm() {
	const [payload, setPayload] = useAtom(carPayloadAtom);
	const [dirty, setDirty] = useAtom(carDirtyAtom);
	// NOTE: target section comes from the dashboard picker, not local state.
	const classSectionId = useAtomValue(selectedClassSectionIdAtom);
	// NOTE: a slow generation must not install a payload after the context moved.
	const sectionRef = useRef(classSectionId);
	sectionRef.current = classSectionId;
	const [generating, setGenerating] = useState(false);
	const [saving, setSaving] = useState(false);

	// NOTE: changing the global section drops a CAR loaded for another section
	// (was inline in the section select's onChange before the dashboard picker).
	useEffect(() => {
		if (payload && classSectionId !== payload.classSectionId) {
			setPayload(null);
			setDirty(false);
		}
	}, [classSectionId, payload, setPayload, setDirty]);

	const handleGenerate = useCallback(async () => {
		const requestedSectionId = classSectionId.trim();
		if (!requestedSectionId) return;
		setGenerating(true);
		try {
			const result = await generateCar({ classSectionId: requestedSectionId });
			if (result.ok && sectionRef.current !== requestedSectionId) return;
			if (result.ok) {
				setPayload(result.data.payload as unknown as CarPayload);
				setDirty(false);
				toast.create({ title: "CAR generated successfully", type: "success" });
			} else {
				toastError({
					title: "Generate failed",
					description: result.error,
					scope: "car:generate",
				});
			}
		} finally {
			setGenerating(false);
		}
	}, [classSectionId, setPayload, setDirty]);

	// NOTE: auto-generate on open, but skip when this section's CAR is already
	// loaded — regenerating would wipe unsaved edits; the Re-generate button in
	// the bar does that on demand.
	const auto = useAutoGenerate([classSectionId], () => {
		if (payload?.classSectionId === classSectionId) return;
		return handleGenerate();
	});

	const handleSave = useCallback(async () => {
		if (!payload?.formSubmissionId) return;
		const submissionId = payload.formSubmissionId;
		setSaving(true);
		try {
			const result = await saveWithManualData(
				"course_assessment_report",
				submissionId,
				payload,
				() =>
					saveCar(submissionId, {
						part1: payload.part1 as unknown as Record<string, unknown>,
						part4: payload.part4 as unknown as Record<string, unknown>,
						part5: payload.part5 as unknown as Record<string, unknown>[],
						part6: payload.part6 as unknown as Record<string, unknown>,
						part7: payload.part7 as unknown as Record<string, unknown>,
					}),
			);
			if (result.ok) {
				setDirty(false);
				toast.create({ title: "CAR saved successfully", type: "success" });
			} else {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "car:save",
				});
			}
		} finally {
			setSaving(false);
		}
	}, [payload, setDirty]);

	const courseTitleDisplay =
		payload?.part1?.courseCode && payload?.part1?.courseTitle
			? `${payload.part1.courseCode} — ${payload.part1.courseTitle}`
			: payload?.part1?.courseCode ||
				payload?.part1?.courseTitle ||
				"Course Assessment Report";
	const layout = layoutForCode("course_assessment_report");
	// NOTE: CAR has no top-level status; an existing submission gates editing.
	const editable = Boolean(payload?.formSubmissionId);

	return (
		<div className="space-y-4">
			{/* Top Status Bar — the CAR pre-generates for the picked section. */}
			<Frame>
				<FrameHeader>
					<FrameTitle>Course Assessment Report</FrameTitle>
					<FrameDescription>
						The 7-part CAR is generated automatically from ingest data for the
						selected class section.
					</FrameDescription>
				</FrameHeader>
				<FramePanel>
					{!classSectionId ? (
						<ContextRequired scope="class-section" />
					) : payload?.classSectionId === classSectionId ? (
						<div>
							<Button
								variant="outline"
								onClick={() => void handleGenerate()}
								disabled={generating}
							>
								{generating ? "Generating..." : "Re-generate"}
							</Button>
						</div>
					) : (
						<GeneratingState
							busy={generating || auto.busy}
							retry={auto.retry}
						/>
					)}
				</FramePanel>
			</Frame>

			{/* Payload Loaded View */}
			{payload && (
				<div className="space-y-4">
					<SubmissionStatusCard submissionId={payload.formSubmissionId} />

					{/* Header bar */}
					<div className="flex items-center justify-between">
						<div className="space-y-1">
							<div className="flex flex-wrap items-center gap-2">
								<h3 className="text-sm font-semibold">{courseTitleDisplay}</h3>
								{payload.part1?.sectionCode && (
									<Badge variant="outline">{payload.part1.sectionCode}</Badge>
								)}
								{(payload.part1?.schoolYear || payload.part1?.semester) && (
									<Badge variant="outline">
										{payload.part1.schoolYear} {payload.part1.semester}
									</Badge>
								)}
								{payload.part1?.term && (
									<Badge variant="outline">{payload.part1.term}</Badge>
								)}
							</div>
							<p className="text-muted-foreground text-xs">
								Generated {new Date(payload.generatedAt).toLocaleString()}
							</p>
						</div>
						<div className="flex items-center gap-2">
							{dirty && <Badge variant="warning">Unsaved</Badge>}
							<Button
								variant="outline"
								onClick={handleSave}
								disabled={!dirty || saving}
							>
								{saving ? "Saving..." : "Save"}
							</Button>
						</div>
					</div>

					<Frame>
						<FramePanel>
							{layout ? (
								<FormLayoutEditor
									data={payload}
									editable={editable}
									fieldOptions={(() => {
										// NOTE: Part 5 `cloCode` / Part 6 `cloPloCode` pick from this section's CLOs, not PLOs.
										const cloOptions = (payload.part1?.cloPloMapping ?? [])
											.map((m) => m.cloCode?.trim())
											.filter((c): c is string => Boolean(c))
											.map((code) => ({ value: code, label: code }));
										return { cloCode: cloOptions, cloPloCode: cloOptions };
									})()}
									layout={layout}
									onChange={(next) => {
										setPayload(next as CarPayload);
										setDirty(true);
									}}
								/>
							) : null}
						</FramePanel>
						{dirty && (
							<FrameFooter>
								<div className="flex items-center justify-end gap-2">
									<Button variant="outline" onClick={() => setDirty(false)}>
										Discard
									</Button>
									<Button onClick={handleSave} disabled={saving}>
										{saving ? "Saving..." : "Save Changes"}
									</Button>
								</div>
							</FrameFooter>
						)}
					</Frame>
				</div>
			)}
		</div>
	);
}
