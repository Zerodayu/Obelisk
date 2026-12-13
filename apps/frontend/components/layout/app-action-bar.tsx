"use client";

import { useAtomValue, useSetAtom } from "jotai";
import {
	BookOpenIcon,
	CalendarIcon,
	FileX,
	GraduationCapIcon,
	ListFilterIcon,
	Menu,
	PanelBottomClose,
	PanelBottomOpen,
	PlusIcon,
	Printer,
	SparklesIcon,
	UsersIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { AddClassSectionDialog } from "@/components/dashboard/add-class-section-dialog";
import { AiInsightDialog } from "@/components/dashboard/ai-insight-dialog";
import { ExportPdfMenuItems } from "@/components/dashboard/export-pdf-menu";
import { StudentBreakdownDialog } from "@/components/forms/cohort-tracking-grid";
import {
	loadSectionCardsData,
	SectionCardsGrid,
	sectionYearHint,
	type SectionCardStatus,
} from "@/components/kiosk/class-section-cards";
import { Badge } from "@/components/reui/badge";
import {
	type Filter,
	type FilterFieldConfig,
	Filters,
} from "@/components/reui/filters";
import { Button } from "@/components/ui/button";
import {
	Drawer,
	DrawerClose,
	DrawerContent,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
	DrawerTrigger,
} from "@/components/ui/drawer";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@/components/ui/hover-card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { canAccess } from "@/lib/role-access";
import {
	type ClassSection,
	programsAtom,
	refreshPrograms,
	refreshTerms,
	selectedClassSectionAtom,
	selectedClassSectionIdAtom,
	selectedProgramIdAtom,
	selectedTermIdAtom,
	setClassSectionContextAtom,
	termsAtom,
} from "@/lib/store/atoms/academic";
import { resetIngestAtom, sectionAtUploadAtom } from "@/lib/store/atoms/ingest";
import { userAtom } from "@/lib/store/atoms/user";

/** Compact term label, e.g. "2025-2026 · 1st Sem". */
function termLabel(term: { schoolYear: string; semester: string }): string {
	const semester =
		term.semester === "1"
			? "1st Sem"
			: term.semester === "2"
				? "2nd Sem"
				: `Sem ${term.semester}`;
	return `${term.schoolYear} · ${semester}`;
}

// NOTE: context atoms are single-valued — lock the filter operator to "is" (negations/empty have no atom mapping).
const IS_OPERATOR = [{ value: "is", label: "is" }];

/** One label/value row inside the context hover card. */
function DetailRow({
	label,
	children,
}: {
	label: string;
	children: React.ReactNode;
}) {
	return (
		<div className="flex gap-2">
			<span className="text-muted-foreground w-16 shrink-0">{label}</span>
			<span className="min-w-0 font-medium break-words">{children}</span>
		</div>
	);
}

/**
 * Always-visible floating action bar at the bottom center of every app page:
 * the app's single academic-context control — its drawer sets program + term
 * for every role and the class section for capture roles, and the badge shows
 * the selected class (full details in its hover card). Also carries PDF export
 * and class-section creation, so the selection made anywhere reads the same
 * through all navigation.
 */
export function AppActionBar() {
	const user = useAtomValue(userAtom);
	const programs = useAtomValue(programsAtom);
	const terms = useAtomValue(termsAtom);
	const programId = useAtomValue(selectedProgramIdAtom);
	const termId = useAtomValue(selectedTermIdAtom);
	const sectionId = useAtomValue(selectedClassSectionIdAtom);
	const section = useAtomValue(selectedClassSectionAtom);
	const setSectionContext = useSetAtom(setClassSectionContextAtom);
	const setProgramId = useSetAtom(selectedProgramIdAtom);
	const setTermId = useSetAtom(selectedTermIdAtom);
	const sectionAtUpload = useAtomValue(sectionAtUploadAtom);
	const resetIngest = useSetAtom(resetIngestAtom);
	const refreshTermList = useSetAtom(refreshTerms);
	const refreshProgramList = useSetAtom(refreshPrograms);

	// NOTE: atoms are localStorage-backed — render the badges after mount only.
	const [isMounted, setIsMounted] = useState(false);
	useEffect(() => {
		setIsMounted(true);
	}, []);

	// NOTE: reference lists are module-scoped/cached — fetch once at shell mount.
	useEffect(() => {
		refreshProgramList();
		refreshTermList();
	}, [refreshProgramList, refreshTermList]);

	const [addSectionOpen, setAddSectionOpen] = useState(false);
	const [studentBreakdownOpen, setStudentBreakdownOpen] = useState(false);
	const [aiInsightOpen, setAiInsightOpen] = useState(false);

	// NOTE: same gate as the academic-context picker — a bounded role with no
	// program on file must not be offered a create button (backend refuses it).
	const canAddSection =
		canAccess(user?.role, "manageClassSections") &&
		(user?.role === "system_admin" || !!user?.programId);

	// NOTE: raw selection, unlike the header chip which hides sections on
	// institution-scoped routes — the bar is the user's own context readout.
	const isInstitutionRole = user?.role === "aqau" || user?.role === "vpaa";
	// NOTE: class cards only mean something for capture roles; program+term in the same drawer serve every role.
	const canSwitchClass = canAccess(user?.role, "captureClassRecords");
	const program =
		programs.find((entry) => entry.id === programId) ??
		(section
			? programs.find((entry) => entry.id === section.course.programId)
			: undefined);
	const term = terms.find((entry) => entry.id === termId);

	// NOTE: context drawer — program/term selects plus the class cards moved here from the Course Attainment strip; card data refetches on every open.
	const [switchOpen, setSwitchOpen] = useState(false);
	const [drawerSections, setDrawerSections] = useState<ClassSection[]>([]);
	const [drawerStatuses, setDrawerStatuses] = useState<
		Record<string, SectionCardStatus>
	>({});
	const [drawerLoading, setDrawerLoading] = useState(false);

	const loadDrawerCards = useCallback(async () => {
		setDrawerLoading(true);
		try {
			const { sections: loaded, statuses } = await loadSectionCardsData();
			setDrawerSections(loaded);
			setDrawerStatuses(statuses);
		} finally {
			setDrawerLoading(false);
		}
	}, []);

	const handleDrawerOpenChange = (open: boolean) => {
		setSwitchOpen(open);
		// NOTE: class cards refetch on every open; non-capture roles have no cards to load.
		if (open && canSwitchClass) void loadDrawerCards();
	};

	const handlePickSection = (picked: ClassSection) => {
		// NOTE: parity with the kiosk's handleSelectSection — drop a stale upload draft.
		if (sectionAtUpload && sectionAtUpload !== picked.id) resetIngest();
		setSectionContext(picked);
		setSwitchOpen(false);
	};

	const handleClearClass = () => {
		setSectionContext(null);
		setSwitchOpen(false);
	};

	const handleAddFromDrawer = () => {
		// NOTE: close first — the dialog would otherwise stack over the open drawer.
		setSwitchOpen(false);
		setAddSectionOpen(true);
	};

	// NOTE: fixed ids — createFilter mints random ids per call, which would remount chips on every atom change.
	const contextFilters = useMemo<Filter<string>[]>(() => {
		const filters: Filter<string>[] = [];
		if (programId)
			filters.push({
				id: "ctx-program",
				field: "program",
				operator: "is",
				values: [programId],
			});
		if (termId)
			filters.push({
				id: "ctx-term",
				field: "term",
				operator: "is",
				values: [termId],
			});
		if (canSwitchClass && sectionId)
			filters.push({
				id: "ctx-class",
				field: "class",
				operator: "is",
				values: [sectionId],
			});
		return filters;
	}, [programId, termId, sectionId, canSwitchClass]);

	// NOTE: cards + class options follow the program/term filters — the loaded list itself is unfiltered.
	const visibleSections = useMemo(
		() =>
			drawerSections.filter(
				(entry) =>
					(!programId || entry.course.programId === programId) &&
					(!termId || entry.term.id === termId),
			),
		[drawerSections, programId, termId],
	);

	const contextFields = useMemo<FilterFieldConfig<string>[]>(() => {
		const fields: FilterFieldConfig<string>[] = [
			{
				key: "program",
				label: "Program",
				icon: <GraduationCapIcon />,
				type: "select",
				defaultOperator: "is",
				operators: IS_OPERATOR,
				options: programs.map((entry) => ({
					value: entry.id,
					label:
						entry.name && entry.name !== entry.code
							? `${entry.code} — ${entry.name}`
							: entry.code,
				})),
			},
			{
				key: "term",
				label: "Term",
				icon: <CalendarIcon />,
				type: "select",
				// NOTE: term labels are short — let the options popover fit content instead of the default 200px.
				className: "w-fit",
				defaultOperator: "is",
				operators: IS_OPERATOR,
				options: terms.map((entry) => ({
					value: entry.id,
					label: termLabel(entry),
				})),
			},
		];
		if (canSwitchClass) {
			fields.push({
				key: "class",
				label: "Class section",
				icon: <BookOpenIcon />,
				type: "select",
				searchable: true,
				defaultOperator: "is",
				operators: IS_OPERATOR,
				options: visibleSections.map((entry) => ({
					value: entry.id,
					label: `${entry.course.code} · ${sectionYearHint(entry.sectionCode)} — ${entry.course.title}`,
				})),
			});
		}
		return [{ group: "Academic context", fields }];
	}, [programs, terms, visibleSections, canSwitchClass]);

	const handleContextFiltersChange = useCallback(
		(next: Filter<string>[]) => {
			const valueOf = (field: string) =>
				next.find((filter) => filter.field === field)?.values[0] ?? "";
			const nextProgramId = valueOf("program");
			if (nextProgramId !== programId) {
				// NOTE: cascade matches the old selects — a new program invalidates term + class.
				setProgramId(nextProgramId);
				setTermId("");
				setSectionContext(null);
				return;
			}
			const nextTermId = valueOf("term");
			if (nextTermId !== termId) {
				setTermId(nextTermId);
				setSectionContext(null);
				return;
			}
			const nextSectionId = valueOf("class");
			if (nextSectionId !== sectionId) {
				if (!nextSectionId) {
					setSectionContext(null);
					return;
				}
				const picked = drawerSections.find(
					(entry) => entry.id === nextSectionId,
				);
				// NOTE: options come from the loaded cards; an unloaded id cannot become a context.
				if (!picked) return;
				if (sectionAtUpload && sectionAtUpload !== picked.id) resetIngest();
				setSectionContext(picked);
			}
		},
		[
			programId,
			termId,
			sectionId,
			drawerSections,
			sectionAtUpload,
			resetIngest,
			setProgramId,
			setTermId,
			setSectionContext,
		],
	);

	// NOTE: inline padding — env(safe-area-inset-bottom) has no scale utility.
	return (
		<div
			className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4"
			style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
		>
			<nav
				aria-label="App actions"
				className="bg-background/85 border-primary/50 pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full border-2 p-2 shadow-lg supports-backdrop-filter:backdrop-blur-md"
			>
				{/* NOTE: bar shows badge + title only — full details live in the hover card. */}
				{isMounted ? (
					isInstitutionRole ? (
						<p className="text-foreground px-1 text-sm font-semibold">
							{/* NOTE: aqau/vpaa pick program+term in the drawer; empty still means institution-wide. */}
							{program || term
								? [program?.code, term ? termLabel(term) : null]
										.filter(Boolean)
										.join(" · ")
								: "Institution-wide scope"}
						</p>
					) : section && sectionId ? (
						<HoverCard>
							<HoverCardTrigger
								delay={100}
								closeDelay={100}
								className="flex items-center gap-2 px-1 outline-none"
							>
								<Badge>{section.course.code}</Badge>
								<span className="text-foreground max-w-36 truncate text-sm font-semibold sm:max-w-52">
									{section.course.title}
								</span>
							</HoverCardTrigger>
							<HoverCardContent
								side="top"
								className="flex w-auto flex-col gap-3"
							>
								<div className="flex items-center gap-2">
									<Badge>{section.course.code}</Badge>
									<span className="min-w-0 font-semibold">
										{section.course.title}
									</span>
								</div>
								<div className="flex flex-col gap-1.5">
									<DetailRow label="Section">
										{sectionYearHint(section.sectionCode)}
									</DetailRow>
									{program ? (
										<DetailRow label="Program">
											{program.name
												? `${program.code} — ${program.name}`
												: program.code}
										</DetailRow>
									) : null}
									<DetailRow label="Term">{termLabel(section.term)}</DetailRow>
									{section.faculty?.name ? (
										<DetailRow label="Faculty">
											{section.faculty.name}
										</DetailRow>
									) : null}
								</div>
							</HoverCardContent>
						</HoverCard>
					) : program || term ? (
						<HoverCard>
							<HoverCardTrigger
								delay={100}
								closeDelay={100}
								className="text-foreground px-1 text-sm font-semibold outline-none"
							>
								{/* NOTE: non-capture roles (dean) never pick a class — badge shows their program+term context instead. */}
								{canSwitchClass
									? "No class selected"
									: [program?.code, term ? termLabel(term) : null]
											.filter(Boolean)
											.join(" · ")}
							</HoverCardTrigger>
							<HoverCardContent
								side="top"
								className="flex w-auto flex-col gap-1.5"
							>
								{program ? (
									<DetailRow label="Program">
										{program.name
											? `${program.code} — ${program.name}`
											: program.code}
									</DetailRow>
								) : null}
								{term ? (
									<DetailRow label="Term">{termLabel(term)}</DetailRow>
								) : null}
							</HoverCardContent>
						</HoverCard>
					) : (
						<p className="text-foreground px-1 text-sm font-semibold">
							No context selected
						</p>
					)
				) : null}
				<Drawer
					open={switchOpen}
					onOpenChange={handleDrawerOpenChange}
					showSwipeHandle
				>
					<DrawerTrigger
						render={
							<Button type="button" variant="outline">
								<PanelBottomOpen />
								Switch context
							</Button>
						}
					/>
					{/* NOTE: fit-content drawer capped by popup max-height; ScrollArea min-h-0 flex-1 scrolls past it, header/footer pinned. */}
					<DrawerContent>
						<DrawerHeader>
							<DrawerTitle>Switch context</DrawerTitle>
							<DrawerDescription>
								Filter by program and term
								{canSwitchClass ? " and class section" : ""} — the selection
								applies everywhere.
							</DrawerDescription>
						</DrawerHeader>
						<div className="m-4 flex-1 overflow-y-auto rounded-2xl sm:px-5">
							<ScrollArea className="m-4 min-h-0">
								{/* NOTE: same Filters builder as the student/cohort table; chips are controlled derivations of the context atoms. */}
								<div className="pb-4">
									<Filters
										filters={contextFilters}
										fields={contextFields}
										onChange={handleContextFiltersChange}
										allowMultiple={false}
										trigger={
											<Button type="button" variant="outline">
												<ListFilterIcon />
												Add filter
											</Button>
										}
									/>
								</div>
								{canSwitchClass ? (
									<SectionCardsGrid
										sections={visibleSections}
										statuses={drawerStatuses}
										loading={drawerLoading}
										canAddSection={canAddSection}
										onSelect={handlePickSection}
										onAddSection={handleAddFromDrawer}
										selectedSectionId={sectionId}
									/>
								) : null}
							</ScrollArea>
						</div>
						<DrawerFooter className="flex-col justify-center sm:flex-row">
							{canSwitchClass && sectionId ? (
								<Button
									type="button"
									onClick={handleClearClass}
									variant="secondary"
									className="flex-1 p-2"
								>
									<FileX />
									Clear Selected Class
								</Button>
							) : null}
							<DrawerClose
								render={
									<Button type="button" className="flex-3 p-2">
										<PanelBottomClose />
										Close
									</Button>
								}
							/>
						</DrawerFooter>
					</DrawerContent>
				</Drawer>
				{/* NOTE: side="top" — the trigger lives in the bottom bar, so the menu opens upward. */}
				<DropdownMenu>
					<DropdownMenuTrigger
						render={<Button type="button" variant="outline" />}
					>
						More
						<Menu />
					</DropdownMenuTrigger>
					<DropdownMenuContent side="top" align="center" className={"w-auto"}>
						<DropdownMenuSub>
							<DropdownMenuSubTrigger>
								<Printer />
								Export PDF
							</DropdownMenuSubTrigger>
							<DropdownMenuSubContent className="w-72">
								<ExportPdfMenuItems />
							</DropdownMenuSubContent>
						</DropdownMenuSub>
						{/* NOTE: AI Insight opens its dialog from here — generation never needs the Export PDF submenu open. */}
						<DropdownMenuItem onClick={() => setAiInsightOpen(true)}>
							<SparklesIcon />
							AI Insight
						</DropdownMenuItem>
						{/* NOTE: breakdown endpoint is unit-scoped server-side — offered to every role, no gate here. */}
						<DropdownMenuItem onClick={() => setStudentBreakdownOpen(true)}>
							<UsersIcon />
							View student breakdown
						</DropdownMenuItem>
						{canAddSection ? (
							<>
								<DropdownMenuSeparator />
								<DropdownMenuItem onClick={() => setAddSectionOpen(true)}>
									<PlusIcon />
									Add class section
								</DropdownMenuItem>
							</>
						) : null}
					</DropdownMenuContent>
				</DropdownMenu>
			</nav>
			{canAddSection ? (
				<AddClassSectionDialog
					open={addSectionOpen}
					onOpenChange={setAddSectionOpen}
					onCreated={(created) => {
						// NOTE: the new section's term may have just been bootstrapped.
						void refreshTermList();
						setSectionContext(created);
					}}
				/>
			) : null}
			<StudentBreakdownDialog
				open={studentBreakdownOpen}
				onOpenChange={setStudentBreakdownOpen}
			/>
			{/* NOTE: hosted here, outside the dropdown — menu close must not kill an in-flight generation. */}
			<AiInsightDialog open={aiInsightOpen} onOpenChange={setAiInsightOpen} />
		</div>
	);
}
