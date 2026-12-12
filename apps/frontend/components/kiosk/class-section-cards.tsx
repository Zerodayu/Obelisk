"use client";

import { ArrowRightIcon, BookOpenIcon, PlusIcon } from "lucide-react";

import { Badge, type BadgeProps } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import type { ClassSection } from "@/lib/store/atoms/academic";
import type { UploadHistoryRecord } from "@/lib/store/atoms/ingest";
import { listClassSections } from "@/server/actions/academic";
import { listAtRiskFlags } from "@/server/actions/at-risk";

export interface SectionCardStatus {
	hasRun: boolean;
	atRiskStudents: number;
	atRiskFlags: number;
}

export function formatSemesterLabel(semester: string): string {
	const clean = semester.trim();
	if (clean === "1") return "1st Sem";
	if (clean === "2") return "2nd Sem";
	if (clean === "3" || clean.toLowerCase().includes("sum")) return "Summer";
	return clean;
}

export function sectionYearHint(sectionCode: string): string {
	const trimmed = sectionCode.trim();
	if (!trimmed) return "Section —";
	return /^y\d/i.test(trimmed) ? trimmed : `Section ${trimmed}`;
}

/**
 * Loads the class-section cards plus each section's attainment status
 * (completed upload / rollup presence / at-risk flags) — shared by the
 * Course Attainment entry gate and the app action bar's Switch Class drawer.
 */
export async function loadSectionCardsData(): Promise<{
	sections: ClassSection[];
	statuses: Record<string, SectionCardStatus>;
}> {
	let loadedSections: ClassSection[] = [];
	const res = await listClassSections();
	if (res.ok && res.data.length > 0) {
		loadedSections = res.data;
	} else {
		loadedSections = await api
			.get<ClassSection[]>("/academic/class-sections")
			.catch(() => []);
	}

	if (loadedSections.length === 0) {
		return { sections: loadedSections, statuses: {} };
	}

	const [flagsRes, historyRes] = await Promise.all([
		listAtRiskFlags().catch(() => null),
		api.get<UploadHistoryRecord[]>("/ingest/history").catch(() => []),
	]);

	const completedFromHistory = new Set(
		(historyRes ?? [])
			.filter((h) => h.status === "completed" && h.computationRunId)
			.map((h) => h.classSectionId),
	);

	const flagsBySection = new Map<
		string,
		{ flags: number; students: Set<string> }
	>();
	if (flagsRes?.ok) {
		for (const flag of flagsRes.data) {
			const sid = flag.cloAttainment?.classSectionId;
			if (!sid) continue;
			const entry = flagsBySection.get(sid) ?? {
				flags: 0,
				students: new Set<string>(),
			};
			entry.flags += 1;
			entry.students.add(flag.studentId);
			flagsBySection.set(sid, entry);
		}
	}

	// NOTE: verify rollup presence for sections without a completed upload row.
	const unverifiedSections = loadedSections.filter(
		(s) => !completedFromHistory.has(s.id) && !flagsBySection.has(s.id),
	);
	const rollupChecks = await Promise.all(
		unverifiedSections.slice(0, 20).map(async (s) => {
			const runCheck = await api
				.get<{ rows?: unknown[] }>("/rollup/clo-attainment", {
					query: { classSectionId: s.id },
				})
				.catch(() => null);
			return [
				s.id,
				Boolean(runCheck?.rows && runCheck.rows.length > 0),
			] as const;
		}),
	);
	const rollupReadySet = new Set(
		rollupChecks.filter(([, ok]) => ok).map(([id]) => id),
	);

	const statuses: Record<string, SectionCardStatus> = {};
	for (const s of loadedSections) {
		const flagEntry = flagsBySection.get(s.id);
		const atRiskCount = flagEntry?.flags ?? 0;
		const hasRun =
			completedFromHistory.has(s.id) ||
			rollupReadySet.has(s.id) ||
			atRiskCount > 0;
		statuses[s.id] = {
			hasRun,
			atRiskFlags: atRiskCount,
			atRiskStudents: flagEntry?.students.size ?? 0,
		};
	}
	return { sections: loadedSections, statuses };
}

/**
 * Section card grid (skeletons / empty state / cards) shared by the Course
 * Attainment entry gate and the app action bar's Switch Class drawer.
 * `selectedSectionId` only highlights in the drawer — the gate renders with
 * no selection by definition.
 */
export function SectionCardsGrid({
	sections,
	statuses,
	loading,
	canAddSection,
	onSelect,
	onAddSection,
	selectedSectionId,
}: {
	sections: ClassSection[];
	statuses: Record<string, SectionCardStatus>;
	loading: boolean;
	canAddSection: boolean;
	onSelect: (section: ClassSection) => void;
	onAddSection: () => void;
	selectedSectionId?: string;
}) {
	if (loading) {
		return (
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{[1, 2, 3].map((slot) => (
					<div
						key={slot}
						className="bg-muted/40 border-border h-36 animate-pulse rounded-xl border"
					/>
				))}
			</div>
		);
	}

	if (sections.length === 0) {
		return (
			<div className="border-border bg-muted/20 flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center">
				<BookOpenIcon className="text-muted-foreground size-8" />
				<div className="space-y-1">
					<p className="text-foreground text-sm font-semibold">
						No Assigned Class Sections Found
					</p>
					<p className="text-muted-foreground text-xs">
						Create a class section to initialize your Course Outcomes and class
						record template.
					</p>
				</div>
				{canAddSection ? (
					<Button type="button" variant="outline" onClick={onAddSection}>
						<PlusIcon className="mr-1.5 size-3.5" />
						Add Class Section
					</Button>
				) : null}
			</div>
		);
	}

	return (
		<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{sections.map((section) => {
				const cardStatus = statuses[section.id];
				const flags = cardStatus?.atRiskFlags ?? 0;
				const ready = cardStatus?.hasRun ?? false;
				const isCurrent = selectedSectionId === section.id;

				const badgeLabel =
					flags > 0
						? "At-Risk Action Needed"
						: ready
							? "Attainment Ready"
							: "Needs Upload";
				// NOTE: semantic badge variants (globals) — no raw palette classes.
				const badgeVariant: BadgeProps["variant"] =
					flags > 0 ? "warning-light" : ready ? "success-light" : "info-light";

				return (
					<button
						key={section.id}
						type="button"
						onClick={() => onSelect(section)}
						className={`bg-background hover:bg-card group flex h-full flex-col justify-between gap-4 rounded-xl border p-4 text-left shadow-xs transition-all hover:shadow-md ${isCurrent ? "border-success ring-success/50 ring-2" : ""}`}
					>
						<div className="space-y-2.5">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<Badge variant="primary-light">{section.course.code}</Badge>
								<Badge variant={badgeVariant}>{badgeLabel}</Badge>
								{isCurrent ? <Badge variant="success">Current</Badge> : null}
							</div>
							<p className="text-foreground line-clamp-2 text-sm font-semibold">
								{section.course.title}
							</p>
							<p className="text-muted-foreground text-xs">
								{sectionYearHint(section.sectionCode)} ·{" "}
								{section.term.schoolYear}{" "}
								{formatSemesterLabel(section.term.semester)}
							</p>
						</div>

						<div className="flex items-center justify-between border-t pt-2.5 text-xs">
							<span className="text-muted-foreground">
								{flags > 0
									? `${cardStatus.atRiskStudents} flagged student${cardStatus.atRiskStudents === 1 ? "" : "s"}`
									: ready
										? "CAR & CLO ready"
										: "Pending workbook"}
							</span>
							<span className="text-primary inline-flex items-center gap-1 font-semibold group-hover:underline">
								Open
								<ArrowRightIcon className="size-3.5" />
							</span>
						</div>
					</button>
				);
			})}
		</div>
	);
}
