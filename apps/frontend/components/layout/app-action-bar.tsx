"use client";

import { useAtomValue, useSetAtom } from "jotai";
import {
	ChevronUpIcon,
	DownloadIcon,
	EllipsisVertical,
	FileX,
	Menu,
	PanelBottomClose,
	PanelBottomOpen,
	PlusIcon,
	Printer,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { AddClassSectionDialog } from "@/components/dashboard/add-class-section-dialog";
import { ExportPdfMenuItems } from "@/components/dashboard/export-pdf-menu";
import {
	loadSectionCardsData,
	SectionCardsGrid,
	sectionYearHint,
	type SectionCardStatus,
} from "@/components/kiosk/class-section-cards";
import { Badge } from "@/components/reui/badge";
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
 * shows the selected class (code badge + course title; full details in its
 * hover card) and carries the class switcher, PDF export, and class-section
 * creation, so the selection made anywhere reads the same through all navigation.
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

	// NOTE: same gate as the academic-context picker — a bounded role with no
	// program on file must not be offered a create button (backend refuses it).
	const canAddSection =
		canAccess(user?.role, "manageClassSections") &&
		(user?.role === "system_admin" || !!user?.programId);

	// NOTE: raw selection, unlike the header chip which hides sections on
	// institution-scoped routes — the bar is the user's own context readout.
	const isInstitutionRole = user?.role === "aqau" || user?.role === "vpaa";
	// NOTE: a class section only means something for capture roles — same gate
	// the dashboard picker used for its section select.
	const canSwitchClass = canAccess(user?.role, "captureClassRecords");
	const program =
		programs.find((entry) => entry.id === programId) ??
		(section
			? programs.find((entry) => entry.id === section.course.programId)
			: undefined);
	const term = terms.find((entry) => entry.id === termId);

	// NOTE: Switch Class drawer — the section cards moved here from the
	// Course Attainment strip; data refetches on every open.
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
		if (open) void loadDrawerCards();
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
							Institution-wide scope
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
								No class selected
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
				{canSwitchClass ? (
					<Drawer
						open={switchOpen}
						onOpenChange={handleDrawerOpenChange}
						showSwipeHandle
					>
						<DrawerTrigger
							render={
								<Button type="button" variant="outline">
									<PanelBottomOpen />
									Switch Class
								</Button>
							}
						/>
						{/* NOTE: h-full + internal overflow — full-width sheet, cards scroll, header/footer pinned. */}
						<DrawerContent className="h-full">
							<DrawerHeader>
								<DrawerTitle>Switch class</DrawerTitle>
								<DrawerDescription>
									Pick a class section — the selection applies everywhere.
								</DrawerDescription>
							</DrawerHeader>
							<ScrollArea className="m-4 min-h-0 flex-1">
								<div className="w-full rounded-2xl px-4 pb-4 sm:px-5">
									<SectionCardsGrid
										sections={drawerSections}
										statuses={drawerStatuses}
										loading={drawerLoading}
										canAddSection={canAddSection}
										onSelect={handlePickSection}
										onAddSection={handleAddFromDrawer}
										selectedSectionId={sectionId}
									/>
								</div>
							</ScrollArea>
							{sectionId ? (
								<DrawerFooter className="flex-col justify-center sm:flex-row">
									<Button
										type="button"
										onClick={handleClearClass}
										variant="secondary"
										className="flex-1 p-2"
									>
										<FileX />
										Clear Selected Class
									</Button>
									<DrawerClose
										render={
											<Button type="button" className="flex-3 p-2">
												<PanelBottomClose />
												Close
											</Button>
										}
									/>
								</DrawerFooter>
							) : null}
						</DrawerContent>
					</Drawer>
				) : null}
				{/* NOTE: side="top" — the trigger lives in the bottom bar, so the menu opens upward. */}
				<DropdownMenu>
					<DropdownMenuTrigger
						render={<Button type="button" variant="outline" />}
					>
						More
						<Menu />
					</DropdownMenuTrigger>
					<DropdownMenuContent side="top" align="center" className="w-56">
						<DropdownMenuSub>
							<DropdownMenuSubTrigger>
								<Printer />
								Export PDF
							</DropdownMenuSubTrigger>
							<DropdownMenuSubContent className="w-72">
								<ExportPdfMenuItems />
							</DropdownMenuSubContent>
						</DropdownMenuSub>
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
		</div>
	);
}
