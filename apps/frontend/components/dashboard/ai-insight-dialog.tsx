"use client";

import { useAtom, useAtomValue } from "jotai";
import { SparklesIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Dialog,
	DialogBody,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { toast, toastError } from "@/components/ui/toast";
import {
	programsAtom,
	selectedClassSectionAtom,
	selectedClassSectionIdAtom,
	selectedProgramIdAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import {
	scopedInstructorNarrativeKey,
	scopedNarrativeCacheAtom,
	scopedProgramNarrativeKey,
	scopedSectionNarrativeKey,
	type ScopedNarrativeCacheEntry,
} from "@/lib/store/atoms/scoped-narrative";
import { userAtom } from "@/lib/store/atoms/user";
import { generateScopedNarrative } from "@/server/actions/reports";

/** NOTE: keys mirror export-pdf-menu — section/program/term scopes share one cache. */
function statusText(
	entry: ScopedNarrativeCacheEntry | undefined,
	generating: boolean,
): string {
	if (generating) return "Generating…";
	if (!entry) return "Not generated yet";
	if (entry.result.status === "ok") {
		return entry.includeInPdf
			? "Ready — included in the next PDF export"
			: "Ready — not included in PDF";
	}
	return entry.result.error ?? entry.result.reason ?? "AI insight unavailable";
}

function AiScopeRow({
	title,
	description,
	entry,
	canGenerate,
	generating,
	onGenerate,
	onToggleInclude,
}: {
	title: string;
	description: string;
	entry: ScopedNarrativeCacheEntry | undefined;
	canGenerate: boolean;
	generating: boolean;
	onGenerate: () => void;
	onToggleInclude: (checked: boolean) => void;
}) {
	const ready = entry?.result.status === "ok";
	return (
		<div className="border-border space-y-3 rounded-xl border p-4">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="space-y-1">
					<p className="font-medium">{title}</p>
					<p className="text-muted-foreground text-xs">{description}</p>
					<p className="text-muted-foreground text-xs">
						{statusText(entry, generating)}
					</p>
				</div>
				<Button
					type="button"
					variant="outline"
					disabled={!canGenerate || generating}
					onClick={onGenerate}
				>
					<SparklesIcon className="mr-1.5 size-4" />
					{generating
						? "Generating…"
						: entry
							? "Regenerate"
							: "Generate AI Insight"}
				</Button>
			</div>
			{/* NOTE: nothing to include until a narrative exists — hide the toggle. */}
			{ready ? (
				<label className="flex cursor-pointer items-center gap-2 text-sm select-none">
					<Checkbox
						checked={Boolean(entry?.includeInPdf)}
						onCheckedChange={(next) => onToggleInclude(Boolean(next))}
					/>
					<span>Include AI insight in PDF export</span>
				</label>
			) : null}
		</div>
	);
}

/**
 * AI Insight dialog, opened from the action bar's AI Insight button — one
 * place to generate an advisory narrative per scope and opt it into the
 * next PDF export, independent of the Export PDF menu.
 */
export function AiInsightDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const user = useAtomValue(userAtom);
	const programs = useAtomValue(programsAtom);
	const classSectionId = useAtomValue(selectedClassSectionIdAtom);
	const selectedSection = useAtomValue(selectedClassSectionAtom);
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const [scopedCache, setScopedCache] = useAtom(scopedNarrativeCacheAtom);
	const [busyId, setBusyId] = useState<string | null>(null);

	const isFaculty = user?.role === "faculty";
	const effectiveTermId = termId.trim() || selectedSection?.term.id || "";
	const sectionAiKey =
		classSectionId.trim() && (isFaculty || !programId.trim())
			? scopedSectionNarrativeKey(classSectionId)
			: "";
	const facultyTermAiKey =
		isFaculty && user?.id && effectiveTermId
			? scopedInstructorNarrativeKey(user.id, effectiveTermId)
			: "";
	const programAiKey =
		!sectionAiKey && programId.trim() && effectiveTermId
			? scopedProgramNarrativeKey(programId, effectiveTermId)
			: "";
	const activeAiKey = sectionAiKey || programAiKey;
	const activeAiEntry = activeAiKey ? scopedCache[activeAiKey] : undefined;
	const facultyTermAiEntry = facultyTermAiKey
		? scopedCache[facultyTermAiKey]
		: undefined;
	const programRow = programs.find((p) => p.id === programId.trim());
	const contextTitle = sectionAiKey
		? selectedSection?.id === classSectionId.trim()
			? `${selectedSection.course.code} — Section ${selectedSection.sectionCode}`
			: "Active class section"
		: programRow
			? `${programRow.code} — program`
			: "Active program";

	async function generateFor(
		key: string,
		request: Parameters<typeof generateScopedNarrative>[0],
		busyKey: string,
	) {
		if (!key || busyId) return;
		setBusyId(busyKey);
		try {
			const res = await generateScopedNarrative(request);
			if (!res.ok) {
				toastError({
					title: "AI insight failed",
					description: res.error,
					scope: "pdf-scoped-ai",
				});
				return;
			}
			setScopedCache((prev) => ({
				...prev,
				[key]: {
					result: res.data,
					includeInPdf: res.data.status === "ok",
				},
			}));
			if (res.data.status === "ok") {
				toast.success({
					title: "AI insight ready",
					description: "Included in the next PDF export.",
				});
			} else {
				toast.warning({
					title: "AI insight unavailable",
					description: res.data.error ?? res.data.reason ?? res.data.status,
				});
			}
		} finally {
			setBusyId(null);
		}
	}

	function toggleIncludeFor(key: string, checked: boolean) {
		const entry = scopedCache[key];
		if (!entry) return;
		setScopedCache((prev) => ({
			...prev,
			[key]: { ...entry, includeInPdf: checked },
		}));
	}

	return (
		<Dialog open={open} onOpenChange={(d) => onOpenChange(d.open)}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>AI Insight</DialogTitle>
					<DialogDescription>
						Generate an advisory AI summary from aggregate outcomes (zero
						student PII) and choose whether to include it in the next PDF
						export. Human review required.
					</DialogDescription>
				</DialogHeader>
				<DialogBody>
					<div className="space-y-3">
						<AiScopeRow
							title={contextTitle}
							description={
								sectionAiKey
									? "Per-section Course Mini-Report scope"
									: "Program Mini-Report scope"
							}
							entry={activeAiEntry}
							canGenerate={Boolean(activeAiKey) && Boolean(effectiveTermId)}
							generating={busyId === "scoped-ai-insight"}
							onGenerate={() =>
								void generateFor(
									activeAiKey,
									sectionAiKey
										? {
												termId: effectiveTermId,
												classSectionId: classSectionId.trim(),
											}
										: { termId: effectiveTermId, programId: programId.trim() },
									"scoped-ai-insight",
								)
							}
							onToggleInclude={(checked) =>
								toggleIncludeFor(activeAiKey, checked)
							}
						/>
						{isFaculty ? (
							<AiScopeRow
								title="All my classes this term"
								description="Faculty Term Report scope"
								entry={facultyTermAiEntry}
								canGenerate={Boolean(facultyTermAiKey)}
								generating={busyId === "faculty-term-ai-insight"}
								onGenerate={() =>
									void generateFor(
										facultyTermAiKey,
										{ termId: effectiveTermId },
										"faculty-term-ai-insight",
									)
								}
								onToggleInclude={(checked) =>
									toggleIncludeFor(facultyTermAiKey, checked)
								}
							/>
						) : null}
						{!activeAiKey && !facultyTermAiKey ? (
							<p className="text-muted-foreground text-xs">
								Select a class section or a program and term in the action bar
								first, then generate AI insight for that scope.
							</p>
						) : null}
					</div>
				</DialogBody>
				<DialogFooter>
					<DialogClose asChild>
						<Button type="button" variant="outline">
							Close
						</Button>
					</DialogClose>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
