"use client";

import { useAtomValue, useSetAtom } from "jotai";
import { PlusIcon, SparklesIcon, Trash2Icon } from "lucide-react";
import { type ChangeEvent, useEffect, useRef, useState } from "react";

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogBody,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ProgramSelect } from "@/components/ui/program-select";
import { toast, toastError } from "@/components/ui/toast";
import { api, isApiError } from "@/lib/api-client";
import { programsAtom, refreshPrograms } from "@/lib/store/atoms/academic";
import type {
	AutoPreviewResponse,
	SetupAutomationSummary,
} from "@/lib/store/atoms/ingest";
import { userAtom } from "@/lib/store/atoms/user";
import {
	type ClassSection,
	createClassSection,
} from "@/server/actions/academic";

interface CloRow {
	code: string;
	description: string;
	bloomsLevel?: string | null;
	mappedPlos?: string[];
	targetPct?: number | null;
}

/** Prefill from a class-record upload's auto-preview (new section detected). */
export interface AddClassSectionInitialValues {
	sectionCode?: string;
	courseCode?: string;
	courseTitle?: string;
	programCode?: string;
	clos?: { code: string; description: string }[];
}

interface AddClassSectionDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Fires with the created row so the caller can select it immediately. */
	onCreated: (section: ClassSection) => void;
	initialValues?: AddClassSectionInitialValues | null;
}

const emptyClo = (): CloRow => ({ code: "", description: "" });

/**
 * Create a class section from the dashboard's academic-context card.
 *
 * Admin picks the program; a faculty/chair section lands in the caller's own
 * program (the backend derives it and enforces the scope). The backend also
 * decides the term (active term) and creates the course + CLOs when missing.
 */
export function AddClassSectionDialog({
	open,
	onOpenChange,
	onCreated,
	initialValues,
}: AddClassSectionDialogProps) {
	const user = useAtomValue(userAtom);
	const programs = useAtomValue(programsAtom);
	const refreshProgramList = useSetAtom(refreshPrograms);
	const isAdmin = user?.role === "system_admin";

	const [programId, setProgramId] = useState("");
	const [sectionCode, setSectionCode] = useState("");
	const [courseCode, setCourseCode] = useState("");
	const [courseTitle, setCourseTitle] = useState("");
	const [clos, setClos] = useState<CloRow[]>([emptyClo()]);
	const [submitting, setSubmitting] = useState(false);
	const [autoDetecting, setAutoDetecting] = useState(false);
	const [autoSummary, setAutoSummary] = useState<SetupAutomationSummary | null>(
		null,
	);
	const setupFileInputRef = useRef<HTMLInputElement | null>(null);

	// NOTE: prefill is applied once per open; the ref keeps later parent
	// re-renders from wiping user edits.
	const appliedInitialRef = useRef(false);

	// NOTE: reset on every open; admins may have just created a program in the
	// panel above, so refresh the atom-backed picker.
	useEffect(() => {
		if (!open) {
			appliedInitialRef.current = false;
			return;
		}
		if (isAdmin) void refreshProgramList();
		if (appliedInitialRef.current) return;
		appliedInitialRef.current = true;
		setProgramId("");
		setSectionCode(initialValues?.sectionCode ?? "");
		setCourseCode(initialValues?.courseCode ?? "");
		setCourseTitle(initialValues?.courseTitle ?? "");
		setClos(
			initialValues?.clos?.length
				? initialValues.clos.map((clo) => ({
						code: clo.code,
						description: clo.description,
					}))
				: [emptyClo()],
		);
		setAutoSummary(null);
	}, [open, isAdmin, refreshProgramList, initialValues]);

	// NOTE: programs load async; bind the detected program once it is available.
	useEffect(() => {
		if (!open || !isAdmin || programId || !initialValues?.programCode) return;
		const normalized = initialValues.programCode.trim().toUpperCase();
		const matched = programs.find(
			(program) => program.code.trim().toUpperCase() === normalized,
		);
		if (matched) setProgramId(matched.id);
	}, [open, isAdmin, programId, initialValues, programs]);

	async function handleSetupFileChange(event: ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file) return;

		setAutoDetecting(true);
		try {
			const preview = await api.upload<AutoPreviewResponse>(
				"/ingest/auto-preview",
				file,
				{},
			);
			const summary = preview.setup_automation_summary;
			const detectedSection =
				preview.section?.code ?? summary?.detected_section ?? "";
			const detectedCourse =
				summary?.detected_course_code ??
				preview.setup?.course_code ??
				preview.header.course ??
				"";
			const detectedTitle = preview.setup?.course_title ?? "";
			const detectedProgram =
				summary?.detected_program ?? preview.section?.program ?? "";

			if (detectedSection) setSectionCode(detectedSection);
			if (detectedCourse) setCourseCode(detectedCourse);
			if (detectedTitle) setCourseTitle(detectedTitle);
			if (isAdmin && detectedProgram) {
				const normalized = detectedProgram.trim().toUpperCase();
				const matchedProg = programs.find(
					(p) => p.code.trim().toUpperCase() === normalized,
				);
				if (matchedProg) setProgramId(matchedProg.id);
			}

			if (preview.setup_clos.length > 0) {
				setClos(
					preview.setup_clos.map((clo) => ({
						code: clo.clo_code,
						description: clo.clo_statement || clo.clo_code,
						bloomsLevel: clo.blooms_level ?? null,
						mappedPlos: clo.mapped_plos,
						targetPct: clo.target_pct ?? null,
					})),
				);
			}
			setAutoSummary(summary);
			toast.success({
				title: "Auto-filled from SETUP sheet",
				description: summary
					? `${summary.detected_course_code ?? "Course"} · ${summary.clo_count} CLOs · ${summary.auto_mapped_plo_pairs_count} CLO-PLO mappings`
					: "Loaded workbook metadata",
			});
		} catch (error) {
			const message = isApiError(error)
				? error.payload?.error || error.payload?.message || error.message
				: "Could not read SETUP sheet from workbook.";
			toastError({
				status: isApiError(error) ? error.status : undefined,
				scope: "class-section:auto-detect",
				title: "Auto-Detect Failed",
				description: message,
			});
		} finally {
			setAutoDetecting(false);
		}
	}

	async function handleCreate() {
		const section = sectionCode.trim();
		const course = courseCode.trim();
		if (!section || !course) {
			toast.create({
				title: "Section code and course code are required",
				type: "error",
			});
			return;
		}
		if (isAdmin && !programId) {
			toast.create({ title: "Select a program", type: "error" });
			return;
		}

		// NOTE: drop fully blank rows, but refuse half-filled ones — a CLO with a
		// code and no description would be persisted as a blank outcome.
		const cloRows = clos
			.map((clo) => ({
				code: clo.code.trim(),
				description: clo.description.trim(),
			}))
			.filter((clo) => clo.code || clo.description);
		if (cloRows.some((clo) => !clo.code || !clo.description)) {
			toast.create({
				title: "Every CLO needs a code and a description",
				type: "error",
			});
			return;
		}

		setSubmitting(true);
		try {
			const result = await createClassSection({
				sectionCode: section,
				courseCode: course,
				courseTitle: courseTitle.trim() || undefined,
				programId: isAdmin ? programId : undefined,
				clos: cloRows.length > 0 ? cloRows : undefined,
			});
			if (!result.ok) {
				toastError({
					title: "Could not add class section",
					description: result.error,
					scope: "class-section:create",
				});
				return;
			}
			toast.create({
				title: `Section ${result.data.sectionCode} added`,
				type: "success",
			});
			onCreated(result.data);
			onOpenChange(false);
		} finally {
			setSubmitting(false);
		}
	}

	return (
		<AlertDialog
			open={open}
			onOpenChange={(details) => onOpenChange(details.open)}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Add class section</AlertDialogTitle>
					<AlertDialogDescription>
						Added to the active academic term. A new course needs a title. CLOs
						are optional — uploads create missing ones.
					</AlertDialogDescription>
				</AlertDialogHeader>

				<AlertDialogBody>
					<div className="space-y-4">
						<div className="border-primary/30 bg-primary/5 flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
							<div className="space-y-0.5">
								<p className="text-xs font-medium">
									Zero-Typing SETUP Automation
								</p>
								<p className="text-muted-foreground text-xs">
									{autoSummary
										? `Detected ${autoSummary.detected_course_code ?? "course"} (${autoSummary.detected_section ?? "section"}) · ${autoSummary.clo_count} CLOs · ${autoSummary.auto_mapped_plo_pairs_count} CLO–PLO pairs`
										: "Pre-fill course, section, CLOs, Bloom's levels, and PLO mappings from an .xlsx class record."}
								</p>
							</div>
							<input
								ref={setupFileInputRef}
								type="file"
								accept=".xlsx,.xls"
								className="hidden"
								onChange={(event) => void handleSetupFileChange(event)}
							/>
							<Button
								variant="outline"
								size="sm"
								isLoading={autoDetecting}
								onClick={() => setupFileInputRef.current?.click()}
							>
								<SparklesIcon className="mr-1.5 size-3.5" />
								Auto-Detect from SETUP Sheet
							</Button>
						</div>
						{isAdmin && (
							<Field>
								<FieldLabel>Program</FieldLabel>
								<ProgramSelect
									value={programId}
									onValueChange={setProgramId}
									placeholder="Select program"
								/>
							</Field>
						)}

						<div className="grid gap-3 sm:grid-cols-2">
							<Field>
								<FieldLabel>Section code</FieldLabel>
								<Input
									value={sectionCode}
									onChange={(event) => setSectionCode(event.target.value)}
									placeholder="1A"
								/>
							</Field>
							<Field>
								<FieldLabel>Course code</FieldLabel>
								<Input
									value={courseCode}
									onChange={(event) => setCourseCode(event.target.value)}
									placeholder="IT 101"
								/>
							</Field>
						</div>

						<Field>
							<FieldLabel>Course title</FieldLabel>
							<FieldDescription>
								Only used when the course code is new; an existing course keeps
								its title.
							</FieldDescription>
							<Input
								value={courseTitle}
								onChange={(event) => setCourseTitle(event.target.value)}
								placeholder="Introduction to Computing"
							/>
						</Field>

						<div className="space-y-2 pt-4">
							<div className="flex items-center justify-between gap-2">
								<p className="text-sm font-medium">Course outcomes (CLOs)</p>
								<Button
									variant="outline"
									onClick={() => setClos((prev) => [...prev, emptyClo()])}
								>
									<PlusIcon /> Add CLO
								</Button>
							</div>
							<p className="text-muted-foreground text-xs">
								Optional. Add outcomes for a new course; uploads create missing
								CLOs. Existing codes are left unchanged.
							</p>

							{clos.map((clo, index) => (
								<div key={index} className="space-y-1">
									<div className="flex items-end justify-center gap-2">
										<Field className="flex-1">
											<FieldLabel>Code</FieldLabel>
											<Input
												value={clo.code}
												onChange={(event) =>
													setClos((prev) =>
														prev.map((row, i) =>
															i === index
																? { ...row, code: event.target.value }
																: row,
														),
													)
												}
												placeholder="CLO1"
											/>
										</Field>
										<Field className="flex-1/2">
											<FieldLabel>Description</FieldLabel>
											<Input
												value={clo.description}
												onChange={(event) =>
													setClos((prev) =>
														prev.map((row, i) =>
															i === index
																? { ...row, description: event.target.value }
																: row,
														),
													)
												}
												placeholder="Apply computing fundamentals"
											/>
										</Field>
										<Button
											variant="ghost"
											size="icon-lg"
											aria-label={`Remove CLO row ${index + 1}`}
											onClick={() =>
												setClos((prev) => prev.filter((_, i) => i !== index))
											}
										>
											<Trash2Icon />
										</Button>
									</div>
									{(clo.bloomsLevel ||
										(clo.mappedPlos && clo.mappedPlos.length > 0) ||
										clo.targetPct != null) && (
										<p className="text-muted-foreground pl-1 text-xs">
											{[
												clo.bloomsLevel ? `Bloom's: ${clo.bloomsLevel}` : null,
												clo.mappedPlos && clo.mappedPlos.length > 0
													? `PLOs: ${clo.mappedPlos.join(", ")}`
													: null,
												clo.targetPct != null
													? `Target: ${clo.targetPct}%`
													: null,
											]
												.filter(Boolean)
												.join(" · ")}
										</p>
									)}
								</div>
							))}
							{clos.length === 0 && (
								<p className="text-muted-foreground text-xs">
									No CLOs — optional. Add them now or let an upload create them.
								</p>
							)}
						</div>
					</div>
				</AlertDialogBody>

				<AlertDialogFooter>
					<AlertDialogCancel>Cancel</AlertDialogCancel>
					<AlertDialogAction
						isLoading={submitting}
						onClick={() => void handleCreate()}
					>
						Create
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
