"use client";

import { useAtomValue } from "jotai";
import { useCallback, useEffect, useMemo, useState } from "react";

import { ContextRequired } from "@/components/forms/context-required";
import { GeneratingState } from "@/components/forms/generating";
import { SubmissionStatusCard } from "@/components/forms/submission-status-card";
import { Badge } from "@/components/reui/badge";
import {
	Frame,
	FrameDescription,
	FrameHeader,
	FramePanel,
	FrameTitle,
} from "@/components/reui/frame";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { toast, toastError } from "@/components/ui/toast";
import { useAutoGenerate } from "@/lib/hooks/use-auto-generate";
import { selectedClassSectionIdAtom } from "@/lib/store/atoms/academic";
import { cn } from "@/lib/utils";
import type { ActionTakenData, AtRiskFlagRow } from "@/server/actions/at-risk";
import {
	getActionTaken,
	initActionTaken,
	listAtRiskFlags,
	saveActionTaken,
} from "@/server/actions/at-risk";

/**
 * Action-Taken Record (test 9.9) — pick a class section, review its at-risk
 * watchlist, select the students the intervention covered, describe the
 * intervention, then run the normal submit/approve workflow. The backend
 * clears the selected students' `AtRiskFlag` rows when the final approval
 * step lands (never before), so a returned or rejected form leaves every
 * flag in place.
 */

interface Payload {
	id: string;
	status: string;
	formData: Partial<ActionTakenData>;
}

/** One row per flagged student (a student can trip several CLOs). */
interface WatchlistEntry {
	studentId: string;
	name: string;
	studentNumber: string;
	clos: { code: string; scorePct: number | null }[];
	reasons: string[];
}

function groupFlags(rows: AtRiskFlagRow[]): WatchlistEntry[] {
	const byStudent = new Map<string, WatchlistEntry>();
	for (const row of rows) {
		const entry = byStudent.get(row.studentId) ?? {
			studentId: row.studentId,
			name: `${row.student.lastName}, ${row.student.firstName}`,
			studentNumber: row.student.studentNumber,
			clos: [],
			reasons: [],
		};
		const cloCode = row.cloAttainment?.clo.code;
		if (cloCode && !entry.clos.some((clo) => clo.code === cloCode)) {
			const rawScore = row.cloAttainment?.compositeScorePct;
			const score = rawScore == null ? null : Number(rawScore);
			entry.clos.push({
				code: cloCode,
				scorePct: score !== null && Number.isFinite(score) ? score : null,
			});
		}
		if (!entry.reasons.includes(row.reason)) entry.reasons.push(row.reason);
		byStudent.set(row.studentId, entry);
	}
	return [...byStudent.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function ActionTakenForm() {
	// NOTE: target section comes from the dashboard picker — the watchlist below
	// reloads automatically whenever it changes.
	const classSectionId = useAtomValue(selectedClassSectionIdAtom);
	const [flags, setFlags] = useState<AtRiskFlagRow[]>([]);
	const [flagsLoading, setFlagsLoading] = useState(false);
	const [payload, setPayload] = useState<Payload | null>(null);
	const [selectedIds, setSelectedIds] = useState<string[]>([]);
	const [actionTaken, setActionTaken] = useState("");
	const [loading, setLoading] = useState(false);
	const [saving, setSaving] = useState(false);

	// Load the watchlist whenever the section changes (before init even).
	useEffect(() => {
		if (!classSectionId) {
			setFlags([]);
			return;
		}
		let cancelled = false;
		setFlagsLoading(true);
		listAtRiskFlags(classSectionId)
			.then((result) => {
				if (cancelled) return;
				if (result.ok) setFlags(result.data);
				else
					toastError({
						title: "Watchlist load failed",
						description: result.error,
						scope: "atrisk:flags",
					});
			})
			.finally(() => {
				if (!cancelled) setFlagsLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [classSectionId]);

	const handleInit = useCallback(async () => {
		setLoading(true);
		try {
			const init = await initActionTaken(classSectionId);
			if (!init.ok) {
				toastError({
					title: "Init failed",
					description: init.error,
					scope: "atrisk:init",
				});
				return;
			}
			const loaded = await getActionTaken<Payload>(init.data.id);
			if (!loaded.ok) {
				toastError({
					title: "Load failed",
					description: loaded.error,
					scope: "atrisk:load",
				});
				return;
			}
			setPayload(loaded.data);
			setSelectedIds(loaded.data.formData.studentIds ?? []);
			setActionTaken(loaded.data.formData.actionTaken ?? "");
			toast.create({ title: "Form opened", type: "success" });
		} finally {
			setLoading(false);
		}
	}, [classSectionId]);

	const auto = useAutoGenerate([classSectionId], handleInit);

	const handleSave = useCallback(async () => {
		if (!payload) return;
		setSaving(true);
		try {
			const result = await saveActionTaken<Payload>(payload.id, {
				studentIds: selectedIds,
				actionTaken,
			});
			if (result.ok) {
				setPayload(result.data);
				toast.create({ title: "Saved successfully", type: "success" });
			} else {
				toastError({
					title: "Save failed",
					description: result.error,
					scope: "atrisk:save",
				});
			}
		} finally {
			setSaving(false);
		}
	}, [payload, selectedIds, actionTaken]);

	const watchlist = useMemo(() => groupFlags(flags), [flags]);

	function toggleStudent(studentId: string) {
		setSelectedIds((prev) =>
			prev.includes(studentId)
				? prev.filter((id) => id !== studentId)
				: [...prev, studentId],
		);
	}

	if (!payload) {
		return (
			<Frame>
				<FrameHeader>
					<FrameTitle>Open Action-Taken Record</FrameTitle>
					<FrameDescription>
						Pick a class section to review its at-risk watchlist — the form
						opens automatically for it.
					</FrameDescription>
				</FrameHeader>
				<FramePanel>
					{!classSectionId ? (
						<ContextRequired scope="class-section" />
					) : (
						<div className="space-y-4">
							<GeneratingState busy={loading || auto.busy} retry={auto.retry} />
							<div className="text-muted-foreground text-sm">
								{flagsLoading
									? "Loading at-risk students..."
									: watchlist.length === 0
										? "No at-risk students in this section."
										: `${watchlist.length} at-risk student(s) in this section.`}
							</div>
						</div>
					)}
				</FramePanel>
			</Frame>
		);
	}

	// NOTE: mirrors backend EDITABLE_STATUSES — saves are rejected outside draft/returned anyway.
	const editable = payload.status === "draft" || payload.status === "returned";

	return (
		<div className="space-y-6">
			<SubmissionStatusCard submissionId={payload.id} />

			<Frame>
				<FrameHeader>
					<FrameTitle>At-Risk Students Covered</FrameTitle>
					<FrameDescription>
						Select every student this intervention covered. Their at-risk flag
						is cleared only once the form is fully approved.
					</FrameDescription>
				</FrameHeader>
				<FramePanel>
					{watchlist.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No at-risk students recorded for this section.
						</p>
					) : (
						<div className="space-y-3">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<p className="text-muted-foreground text-xs">
									<span className="text-foreground font-medium">
										{selectedIds.length}
									</span>{" "}
									of {watchlist.length} selected
								</p>
								{editable ? (
									<div className="flex items-center gap-1">
										<Button
											variant="ghost"
											size="sm"
											onClick={() =>
												setSelectedIds(
													watchlist.map((entry) => entry.studentId),
												)
											}
										>
											Select all
										</Button>
										<Button
											variant="ghost"
											size="sm"
											disabled={selectedIds.length === 0}
											onClick={() => setSelectedIds([])}
										>
											Clear
										</Button>
									</div>
								) : null}
							</div>
							<ul className="space-y-2">
								{watchlist.map((entry) => {
									const selected = selectedIds.includes(entry.studentId);
									return (
										<li key={entry.studentId}>
											{/* NOTE: row click is a convenience target; the Checkbox stays the accessible control. */}
											<div
												onClick={() => {
													if (editable) toggleStudent(entry.studentId);
												}}
												className={cn(
													"flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors",
													selected
														? "border-primary/50 bg-primary/5"
														: "hover:bg-muted/40",
													editable ? "cursor-pointer" : "opacity-70",
												)}
											>
												<Checkbox
													checked={selected}
													onCheckedChange={() => toggleStudent(entry.studentId)}
													disabled={!editable}
													aria-label={`Select ${entry.name}`}
													className="mt-0.5"
													onClick={(event) => event.stopPropagation()}
												/>
												<div className="flex min-w-0 flex-1 flex-col gap-1">
													<div className="flex flex-wrap items-center gap-2">
														<span className="text-sm font-medium">
															{entry.name}
														</span>
														<span className="text-muted-foreground font-mono text-xs">
															{entry.studentNumber}
														</span>
													</div>
													<div className="flex flex-wrap gap-1">
														{entry.clos.map((clo) => (
															<Badge
																key={clo.code}
																variant="warning-light"
																size="sm"
															>
																{clo.code}
																{clo.scorePct !== null
																	? ` · ${clo.scorePct.toFixed(1)}%`
																	: ""}
															</Badge>
														))}
													</div>
													{/* NOTE: the reason text only adds info when a flag has no score. */}
													{entry.clos.some((clo) => clo.scorePct === null) ? (
														<p className="text-muted-foreground text-xs">
															{entry.reasons.join("; ")}
														</p>
													) : null}
												</div>
											</div>
										</li>
									);
								})}
							</ul>
						</div>
					)}
				</FramePanel>
			</Frame>

			<Frame>
				<FrameHeader>
					<FrameTitle>Action Taken</FrameTitle>
					<FrameDescription>
						Describe the intervention performed for the selected students.
					</FrameDescription>
				</FrameHeader>
				<FramePanel>
					<Field>
						<FieldLabel>Intervention</FieldLabel>
						<FieldDescription>
							Applies to every selected student; the flags clear only after
							final approval.
						</FieldDescription>
						<Textarea
							value={actionTaken}
							onChange={(e) => setActionTaken(e.target.value)}
							disabled={!editable}
							rows={5}
							placeholder="e.g. One-on-one coaching sessions held on Sep 8/10/12; supplemental exercises issued; re-assessment scheduled for week 11."
						/>
					</Field>
					<div className="mt-4 flex items-center gap-3">
						<Button
							variant="outline"
							onClick={auto.retry}
							disabled={loading || auto.busy}
						>
							Reload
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
				</FramePanel>
			</Frame>
		</div>
	);
}
