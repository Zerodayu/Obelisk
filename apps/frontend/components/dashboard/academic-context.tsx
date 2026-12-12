"use client";

import { useAtomValue, useSetAtom } from "jotai";
import { PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { AddClassSectionDialog } from "@/components/dashboard/add-class-section-dialog";
import { Button } from "@/components/ui/button";
import { ClassSectionSelect } from "@/components/ui/class-section-select";
import { ProgramSelect } from "@/components/ui/program-select";
import { TermSelect } from "@/components/ui/term-select";
import { canAccess } from "@/lib/role-access";
import {
	refreshPrograms,
	refreshTerms,
	selectedClassSectionAtom,
	selectedClassSectionIdAtom,
	selectedProgramIdAtom,
	setClassSectionContextAtom,
	selectedTermIdAtom,
} from "@/lib/store/atoms/academic";
import { userAtom } from "@/lib/store/atoms/user";

/**
 * The app's single academic-context picker, rendered by the workflow shells: one
 * Program → Term → Class-section chain bound to the global atoms that every
 * form reads in place of its own selectors. Picking a class section back-fills
 * program + term (the section implies both), so "select one file, it applies
 * everywhere" works — the class-record upload binds to the same section atom.
 */
export function AcademicContextPicker({
	hideSectionSelector = false,
}: {
	hideSectionSelector?: boolean;
} = {}) {
	// NOTE: the atoms are localStorage-backed — SSR renders the empty state, so
	// the selects mount client-side only (same pattern as ClassRecordUpload).
	const [isMounted, setIsMounted] = useState(false);
	useEffect(() => {
		setIsMounted(true);
	}, []);

	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const classSectionId = useAtomValue(selectedClassSectionIdAtom);
	const selectedClassSection = useAtomValue(selectedClassSectionAtom);
	const user = useAtomValue(userAtom);

	const setProgramId = useSetAtom(selectedProgramIdAtom);
	const setTermId = useSetAtom(selectedTermIdAtom);
	const setClassSectionId = useSetAtom(selectedClassSectionIdAtom);
	const setSelectedClassSection = useSetAtom(selectedClassSectionAtom);
	const setSectionContext = useSetAtom(setClassSectionContextAtom);
	const refreshTermList = useSetAtom(refreshTerms);
	const refreshProgramList = useSetAtom(refreshPrograms);

	// NOTE: the reference lists are module-scoped and cached, so a soft
	// navigation (or an earlier failed fetch) leaves them stale/empty. Re-fetch
	// on every workflow visit so the picker always reflects the live data.
	useEffect(() => {
		refreshProgramList();
		refreshTermList();
	}, [refreshProgramList, refreshTermList]);

	const [addSectionOpen, setAddSectionOpen] = useState(false);
	// NOTE: bumping this key remounts the section select, which is the only way
	// it refetches after a section is created (it fetches on mount/filter change).
	const [sectionsVersion, setSectionsVersion] = useState(0);

	// A bounded role with no program on file sees no sections and must not be
	// offered a create button — the backend refuses it (own scope).
	const canAddSection =
		!hideSectionSelector &&
		canAccess(user?.role, "manageClassSections") &&
		(user?.role === "system_admin" || !!user?.programId);

	useEffect(() => {
		if (!isMounted) return;
		if (!classSectionId && selectedClassSection) {
			setSelectedClassSection(null);
			return;
		}
		if (
			classSectionId &&
			selectedClassSection &&
			selectedClassSection.id === classSectionId
		) {
			if (!programId) setProgramId(selectedClassSection.course.programId);
			if (!termId) setTermId(selectedClassSection.term.id);
		}
	}, [
		isMounted,
		classSectionId,
		selectedClassSection,
		programId,
		termId,
		setProgramId,
		setTermId,
		setSelectedClassSection,
	]);

	if (!isMounted) return null;

	return (
		<section className="bg-card space-y-3 rounded-xl border p-4 shadow-sm">
			<div className="flex flex-wrap items-start justify-between gap-2">
				<div>
					<h3 className="text-sm font-semibold">Academic Context</h3>
					<p className="text-muted-foreground text-xs">
						Shared by every form — pick once and all forms inherit it.
					</p>
				</div>
				{canAddSection && (
					<Button variant="outline" onClick={() => setAddSectionOpen(true)}>
						<PlusIcon /> Add class section
					</Button>
				)}
			</div>
			<div
				className={`grid gap-3 ${hideSectionSelector ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}
			>
				<ProgramSelect
					className="w-full"
					value={programId}
					onValueChange={(value) => {
						// NOTE: cascading clears — a new program/term invalidates the previously picked section.
						setProgramId(value);
						setTermId("");
						setSectionContext(null);
					}}
					placeholder="Program"
				/>
				<TermSelect
					className="w-full"
					value={termId}
					onValueChange={(value) => {
						setTermId(value);
						setSectionContext(null);
					}}
					placeholder="Term"
				/>
				{!hideSectionSelector ? (
					<ClassSectionSelect
						key={sectionsVersion}
						className="w-full"
						value={classSectionId}
						selectedSection={selectedClassSection}
						onValueChange={(next) => {
							if (!next) setSectionContext(null);
							else setClassSectionId(next);
						}}
						onSectionChange={setSectionContext}
						programId={programId || undefined}
						termId={termId || undefined}
						// No filters yet → show every unit-scoped section so a single pick can set the whole context.
						loadAll={!programId && !termId}
						placeholder="Class section"
					/>
				) : null}
			</div>

			{!hideSectionSelector ? (
				<AddClassSectionDialog
					open={addSectionOpen}
					onOpenChange={setAddSectionOpen}
					onCreated={(section) => {
						// The new section's term may be the one the backend just
						// bootstrapped — refresh the list before selecting it.
						void refreshTermList();
						setSectionContext(section);
						setSectionsVersion((version) => version + 1);
					}}
				/>
			) : null}
		</section>
	);
}
